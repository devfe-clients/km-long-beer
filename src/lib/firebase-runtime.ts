import { getFunctions, httpsCallable } from 'firebase/functions';
import { collection, doc, getDoc, onSnapshot, query, where, limit, orderBy, type Unsubscribe } from 'firebase/firestore';
import { firebaseApp, firebaseDb } from './firebase';
import { dadosVazios, type DadosLoja, type Loja, type Usuario } from './domain';

export type Comando = {id:string;lojaId:string;acao:string;payload:unknown};
export async function chamar<T>(name:string,payload:unknown):Promise<T>{
  const call=httpsCallable<unknown,T>(getFunctions(firebaseApp(),'southamerica-east1'),name);
  return (await call(payload)).data;
}
export async function carregarPerfil(uid:string):Promise<{usuario:Usuario;lojas:Loja[]}>{
  const db=firebaseDb();
  const [profile,role]=await Promise.all([getDoc(doc(db,'usuarios',uid)),getDoc(doc(db,'papeis',uid))]);
  if(!profile.exists()||!role.exists()||!profile.data()['ativo'])throw Error('Acesso não configurado ou desativado.');
  const r=role.data();
  const usuario={id:uid,...profile.data(),papel:r['papel']} as Usuario;
  const ids=r['lojas'] as string[];
  const shops=await Promise.all(ids.map(async id=>{const s=await getDoc(doc(db,'lojas',id));return s.exists()?{id,...s.data()} as Loja:null;}));
  return {usuario,lojas:shops.filter((l):l is Loja=>l!==null)};
}
export function observarDados(lojaId:string,u:Usuario,callback:(data:DadosLoja)=>void,error:(e:Error)=>void):()=>void{
  const db=firebaseDb();const data=dadosVazios();const stops:Unsubscribe[]=[];
  const names:Record<keyof DadosLoja,string>={produtos:'produtos',vendas:'vendas',clientes:'clientes',pagamentosFiado:'pagamentosFiado',caixas:'caixas',fornecedores:'fornecedores',compras:'compras',lancamentos:'financeiro',movimentos:'movimentos',auditoria:'auditoria',comandas:'comandas'};
  let costs:Record<string,number>={};let finances:Record<string,Record<string,unknown>>={};
  const send=()=>{
    const result=structuredClone(data);
    result.produtos=result.produtos.map(p=>({...p,custo:costs[p.id]??0}));
    result.vendas=result.vendas.map(v=>({...v,taxa:0,lucro:0,liquido:0,...finances[v.id],itens:(finances[v.id]?.['itens']??v.itens) as typeof v.itens}));
    callback(result);
  };
  for(const [field,name] of Object.entries(names)){
    if(u.papel!=='dona'&&['compras','lancamentos','auditoria'].includes(field))continue;
    const ref=collection(db,'lojas',lojaId,name);
    const filters=u.papel!=='dona'&&['vendas','caixas','pagamentosFiado'].includes(field)?[where('operadorId','==',u.id)]:[];
    const dateField=['vendas','pagamentosFiado','compras','movimentos','auditoria'].includes(field)?'data':field==='caixas'?'abertoEm':null;
    const q=query(ref,...filters,...(dateField?[orderBy(dateField,'desc')]:[]),limit(1000));
    stops.push(onSnapshot(q,s=>{
      const records=s.docs.map(d=>({id:d.id,...d.data()}));
      records.sort((a,b)=>String((b as Record<string,unknown>)['data']??'').localeCompare(String((a as Record<string,unknown>)['data']??'')));
      Object.assign(data,{[field]:records});send();
    },error));
  }
  if(u.papel==='dona'){
    stops.push(onSnapshot(query(collection(db,'lojas',lojaId,'custosProdutos'),limit(1000)),s=>{costs=Object.fromEntries(s.docs.map(d=>[d.id,d.data()['custo'] as number]));send();},error));
    stops.push(onSnapshot(query(collection(db,'lojas',lojaId,'vendasFinanceiro'),orderBy('atualizadoEm','desc'),limit(1000)),s=>{finances=Object.fromEntries(s.docs.map(d=>[d.id,d.data()]));send();},error));
  }
  return ()=>stops.forEach(stop=>stop());
}

// Fila por UID. Não contém senha, token ou dados privados do financeiro.
function abrirFila():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{
  const req=indexedDB.open('km-long-pending',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('commands',{keyPath:'id'});
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(Error('Não foi possível salvar a fila offline.'));
});}
export async function enfileirar(uid:string,command:Comando){const db=await abrirFila();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction('commands','readwrite');tx.objectStore('commands').put({...command,uid});tx.oncomplete=()=>resolve();tx.onerror=()=>reject(Error('Não foi possível salvar offline.'));});}finally{db.close();}}
export async function sincronizarFila(uid:string,onResult:(message:string)=>void){
  const db=await abrirFila();
  try{
    const commands=await new Promise<(Comando&{uid:string})[]>((resolve,reject)=>{const req=db.transaction('commands').objectStore('commands').getAll();req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    for(const c of commands.filter(c=>c.uid===uid)){
      try{await chamar('operar',{id:c.id,lojaId:c.lojaId,acao:c.acao,payload:c.payload});
        await new Promise<void>((resolve,reject)=>{const tx=db.transaction('commands','readwrite');tx.objectStore('commands').delete(c.id);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});
        onResult('Operação offline sincronizada.');
      }catch(e){onResult(`Operação pendente: ${e instanceof Error?e.message:'confira estoque e permissões.'}`);break;}
    }
  }finally{db.close();}
}

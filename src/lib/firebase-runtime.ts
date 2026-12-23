import { collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, where, type Query, type QueryConstraint, type Unsubscribe } from 'firebase/firestore';
import { firebaseAuth, firebaseDb } from './firebase';
import { CONFIGURACAO_PADRAO, dadosVazios, hojeISO, intervaloDias, type ConfiguracaoLoja, type DadosLoja, type Intervalo, type Loja, type Movimento, type Usuario } from './domain';

export type Comando = {id:string;lojaId:string;acao:string;payload:unknown};
export class ErroServidor extends Error {
  constructor(message:string,readonly codigo?:string){super(message);}
}
/** Chama a API do próprio app (`/api/*`), que valida sessão, papel e dados antes de gravar. */
export async function chamar<T>(nome:string,payload:unknown):Promise<T>{
  const user=firebaseAuth().currentUser;
  if(!user)throw new ErroServidor('Entre no sistema.');
  let resposta:Response;
  try{resposta=await fetch(`/api/${nome}`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${await user.getIdToken()}`},body:JSON.stringify(payload)});}
  catch{throw new ErroServidor('Sem conexão com o servidor. Confira a internet e o histórico antes de repetir.');}
  const corpo=await resposta.json().catch(()=>null) as (T&{erro?:string;codigo?:string})|null;
  if(!resposta.ok||!corpo)throw new ErroServidor(corpo?.erro??'Não foi possível concluir. Tente novamente.',corpo?.codigo);
  return corpo;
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

type Registro={id:string}&Record<string,unknown>;
type Lista=Exclude<keyof DadosLoja,'configuracao'>;

/**
 * Tempo real apenas do que o balcão usa: cadastros completos, o dia de hoje e o turno aberto.
 * Histórico, movimentações e auditoria são lidos sob demanda (`buscarPeriodo`, `observarMovimentos`).
 */
export function observarDados(lojaId:string,u:Pick<Usuario,'id'|'papel'>,callback:(data:DadosLoja)=>void,error:(e:Error)=>void):()=>void{
  const db=firebaseDb();const dona=u.papel==='dona';const hoje=hojeISO();
  const inicioHoje=intervaloDias(hoje,hoje).inicio;
  const col=(nome:string)=>collection(db,'lojas',lojaId,nome);
  // Cada campo pode ter mais de uma consulta (ex.: contas em aberto + pagas hoje).
  const fontes=new Map<Lista,Map<string,Registro[]>>();
  let custos:Record<string,number>={};let configuracao:ConfiguracaoLoja=CONFIGURACAO_PADRAO;
  let encerrado=false;let agendado=false;
  const stops=new Map<string,Unsubscribe>();
  const enviar=()=>{
    // Uma operação altera várias coleções; agrupa os avisos em uma só renderização.
    if(agendado)return;agendado=true;
    queueMicrotask(()=>{
      agendado=false;if(encerrado)return;
      const data:DadosLoja={...dadosVazios(),configuracao};
      for(const [campo,partes] of fontes){
        const unicos=new Map<string,Registro>();for(const lista of partes.values())for(const r of lista)unicos.set(r.id,r);
        Object.assign(data,{[campo]:[...unicos.values()].sort((a,b)=>String(b['data']??'').localeCompare(String(a['data']??'')))});
      }
      data.produtos=data.produtos.map(p=>({...p,custo:custos[p.id]??0}));
      data.vendas=data.vendas.map(completarVenda);
      callback(data);
    });
  };
  const observar=(campo:Lista,chave:string,q:Query,depois?:(r:Registro[])=>void)=>{
    stops.get(`${campo}:${chave}`)?.();
    stops.set(`${campo}:${chave}`,onSnapshot(q,s=>{
      const registros=s.docs.map(d=>({...d.data(),id:d.id}));
      if(!fontes.has(campo))fontes.set(campo,new Map());
      fontes.get(campo)!.set(chave,registros);
      depois?.(registros);enviar();
    },error));
  };
  for(const campo of ['produtos','clientes','comandas','fornecedores'] as const)observar(campo,'todos',query(col(campo)));

  // Um turno que começou antes da meia-noite amplia a janela; abrir ou fechar caixa hoje não relê nada.
  let desde='';
  const observarTurno=(inicio:string)=>{
    if(desde&&inicio>=desde)return;
    desde=inicio;
    const meus:QueryConstraint[]=dona?[]:[where('operadorId','==',u.id)];
    const janela=[...meus,where('data','>=',inicio),orderBy('data','desc')];
    // A cópia completa da venda (custos e lucro) só é legível pela proprietária.
    observar('vendas','dia',query(col(dona?'vendasFinanceiro':'vendas'),...janela));
    observar('pagamentosFiado','dia',query(col('pagamentosFiado'),...janela));
  };
  observar('caixas','aberto',query(col('caixas'),where('operadorId','==',u.id),where('status','==','aberto')),registros=>{
    const aberto=registros[0]?.['abertoEm'] as string|undefined;
    observarTurno(aberto&&aberto<inicioHoje?aberto:inicioHoje);
  });
stops.set('custos',onSnapshot(col('custosProdutos'),s=>{custos=Object.fromEntries(s.docs.map(d=>[d.id,d.data()['custo'] as number]));enviar();},error));

if(dona){
  stops.set('config',onSnapshot(doc(db,'lojas',lojaId,'configuracoes','pdv'),s=>{
    const c=s.data() as Partial<ConfiguracaoLoja>|undefined;
    configuracao={...CONFIGURACAO_PADRAO,...c,taxas:{...CONFIGURACAO_PADRAO.taxas,...c?.taxas}};enviar();
  },error));
  observar('caixas','hoje',query(col('caixas'),where('abertoEm','>=',inicioHoje)));
  observar('lancamentos','abertos',query(col('financeiro'),where('status','==','aberto')));
  observar('lancamentos','hoje',query(col('financeiro'),where('dataPagamento','>=',inicioHoje)));
  observar('compras','pendentes',query(col('compras'),where('status','==','a_pagar')));
  observar('compras','hoje',query(col('compras'),where('data','>=',inicioHoje)));
}

  return ()=>{encerrado=true;stops.forEach(stop=>stop());};
}
// Funcionários não recebem custo, taxa nem lucro; zera para a interface não lidar com ausência.
function completarVenda(v:DadosLoja['vendas'][number]):DadosLoja['vendas'][number]{return {...v,taxa:v.taxa??0,liquido:v.liquido??0,lucro:v.lucro??0};}

/** Últimas movimentações, lidas só enquanto a tela de bipagem está aberta. */
export function observarMovimentos(lojaId:string,quantidade:number,callback:(m:Movimento[])=>void,error:(e:Error)=>void){
  return onSnapshot(query(collection(firebaseDb(),'lojas',lojaId,'movimentos'),orderBy('data','desc'),limit(quantidade)),s=>callback(s.docs.map(d=>({...d.data(),id:d.id} as Movimento))),error);
}

export type CampoHistorico='vendas'|'caixas'|'pagamentosFiado'|'compras'|'lancamentos'|'auditoria';
const HISTORICO:Record<CampoHistorico,{colecao:string;data:string}>={
  vendas:{colecao:'vendasFinanceiro',data:'data'},caixas:{colecao:'caixas',data:'abertoEm'},pagamentosFiado:{colecao:'pagamentosFiado',data:'data'},compras:{colecao:'compras',data:'data'},
  lancamentos:{colecao:'financeiro',data:'dataPagamento'},auditoria:{colecao:'auditoria',data:'data'},
};
const VALIDADE_CACHE=10*60_000;
const cache=new Map<string,{em:number;registros:Promise<Registro[]>}>();
export function limparHistorico(){cache.clear();}
/** Todos os registros do período, sem corte. Resultado reaproveitado entre telas por 10 minutos. */
export function buscarPeriodo(lojaId:string,campo:CampoHistorico,{inicio,fim}:Intervalo):Promise<Registro[]>{
  const chave=[lojaId,campo,inicio,fim].join('|');
  const salvo=cache.get(chave);
  if(salvo&&Date.now()-salvo.em<VALIDADE_CACHE)return salvo.registros;
  const {colecao,data}=HISTORICO[campo];
  const registros=getDocs(query(collection(firebaseDb(),'lojas',lojaId,colecao),where(data,'>=',inicio),where(data,'<=',fim),orderBy(data,'desc'))).then(s=>s.docs.map(d=>({...d.data(),id:d.id})));
  cache.set(chave,{em:Date.now(),registros});
  registros.catch(()=>cache.delete(chave));
  return registros;
}
/** Parte do período anterior a hoje; o dia corrente já está em tempo real. */
export function trechoPassado(intervalo:Intervalo,hoje=hojeISO()):Intervalo|null{
  const inicioHoje=intervaloDias(hoje,hoje).inicio;
  if(intervalo.inicio>=inicioHoje)return null;
  return {inicio:intervalo.inicio,fim:intervalo.fim<inicioHoje?intervalo.fim:new Date(Date.parse(inicioHoje)-1).toISOString()};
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

import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { applyOperation, envelope } from './operations.mjs';
initializeApp();
const db=getFirestore();
const opts={region:'southamerica-east1',maxInstances:10};
const collections={produtos:'produtos',vendas:'vendas',clientes:'clientes',pagamentosFiado:'pagamentosFiado',caixas:'caixas',fornecedores:'fornecedores',compras:'compras',lancamentos:'financeiro',movimentos:'movimentos',auditoria:'auditoria',comandas:'comandas'};
async function actor(request,tx){
  if(!request.auth)throw new HttpsError('unauthenticated','Entre no sistema.');
  const uid=request.auth.uid;
  const [profile,role]=await Promise.all([tx.get(db.doc(`usuarios/${uid}`)),tx.get(db.doc(`papeis/${uid}`))]);
  if(!profile.exists||!role.exists||!profile.data().ativo)throw new HttpsError('permission-denied','Acesso desativado ou não configurado.');
  return {id:uid,...profile.data(),papel:role.data().papel,lojas:role.data().lojas};
}
function clean(record){return Object.fromEntries(Object.entries(record).filter(([k,v])=>k!=='id'&&v!==undefined));}
function publicRecord(collection,r){
  if(collection==='produtos'){const {custo,...rest}=r;return rest;}
  if(collection==='vendas'){const {taxa,liquido,lucro,...rest}=r;return {...rest,itens:rest.itens.map(({custoUnitario,...i})=>i)};}
  if(collection==='comandas')return {...r,itens:r.itens.map(({custoUnitario,...i})=>i)};
  if(collection==='fornecedores'){const {totalCompras,...rest}=r;return rest;}
  return r;
}
export const operar=onCall(opts,async request=>{
  try{
    const input=envelope.parse(request.data);
    return await db.runTransaction(async tx=>{
      const user=await actor(request,tx);
      if(!user.lojas.includes(input.lojaId))throw new HttpsError('permission-denied','Sem acesso a esta loja.');
      const opRef=db.doc(`lojas/${input.lojaId}/operacoes/${input.id}`);
      const done=await tx.get(opRef);
      if(done.exists){if(done.data().usuarioId!==user.id)throw new HttpsError('permission-denied','Operação de outro usuário.');return done.data().resultado;}
      const state={};
      for(const [field,col] of Object.entries(collections)){
        const snapshot=await tx.get(db.collection(`lojas/${input.lojaId}/${col}`));
        state[field]=snapshot.docs.map(doc=>({id:doc.id,...doc.data()}));
      }
      const costs=await tx.get(db.collection(`lojas/${input.lojaId}/custosProdutos`));const financial=await tx.get(db.collection(`lojas/${input.lojaId}/vendasFinanceiro`));
      const costMap=new Map(costs.docs.map(d=>[d.id,d.data()]));const financialMap=new Map(financial.docs.map(d=>[d.id,d.data()]));
      state.produtos=state.produtos.map(p=>({...p,custo:costMap.get(p.id)?.custo??0}));
      state.vendas=state.vendas.map(v=>({...v,...financialMap.get(v.id)}));
      for(const field of ['vendas','compras','movimentos','auditoria','pagamentosFiado'])state[field].sort((a,b)=>b.data.localeCompare(a.data));
      const now=new Date().toISOString();const {dados,result}=applyOperation(input,state,user,now);
      let writes=1;
      for(const [field,col] of Object.entries(collections)){
        const old=new Map(state[field].map(r=>[r.id,r]));const next=new Map(dados[field].map(r=>[r.id,r]));
        for(const r of dados[field]){
          if(JSON.stringify(old.get(r.id))===JSON.stringify(r))continue;
          const stamp={atualizadoPor:user.id,atualizadoEm:now};
          tx.set(db.doc(`lojas/${input.lojaId}/${col}/${r.id}`),{...clean(publicRecord(field,r)),...stamp});writes++;
          if(field==='produtos'){tx.set(db.doc(`lojas/${input.lojaId}/custosProdutos/${r.id}`),{custo:r.custo,...stamp});writes++;}
          if(field==='vendas'){tx.set(db.doc(`lojas/${input.lojaId}/vendasFinanceiro/${r.id}`),{taxa:r.taxa,liquido:r.liquido,lucro:r.lucro,itens:r.itens,...stamp});writes++;}
        }
        for(const oldId of old.keys())if(!next.has(oldId)){tx.delete(db.doc(`lojas/${input.lojaId}/${col}/${oldId}`));writes++;}
      }
      if(writes>450)throw new HttpsError('resource-exhausted','Divida esta operação em partes menores.');
      tx.set(opRef,{usuarioId:user.id,data:now,resultado:result});
      return result;
    });
  }catch(error){
    if(error instanceof HttpsError)throw error;
    throw new HttpsError('failed-precondition',error instanceof z.ZodError?'Dados inválidos. Confira os campos.':error.message||'Não foi possível concluir.');
  }
});
const userSchema=z.object({nome:z.string().trim().min(2).max(80),email:z.email().max(160),papel:z.enum(['dona','funcionario']),senha:z.string().min(8).max(128)});
export const criarUsuario=onCall(opts,async request=>{
  const u=await db.runTransaction(tx=>actor(request,tx));
  if(u.papel!=='dona')throw new HttpsError('permission-denied','Somente a proprietária cadastra usuários.');
  const parsed=userSchema.safeParse(request.data);if(!parsed.success)throw new HttpsError('invalid-argument','Confira nome, e-mail e senha (mínimo 8 caracteres).');
  const p=parsed.data;const authUser=await getAuth().createUser({email:p.email,password:p.senha,displayName:p.nome});
  try{
    const batch=db.batch();const stamp={atualizadoPor:u.id,atualizadoEm:new Date().toISOString()};
    batch.set(db.doc(`usuarios/${authUser.uid}`),{nome:p.nome,email:p.email,ativo:true,ultimoAcesso:'',...stamp});
    batch.set(db.doc(`papeis/${authUser.uid}`),{papel:p.papel,lojas:u.lojas,...stamp});await batch.commit();return {ok:true};
  }catch(error){await getAuth().deleteUser(authUser.uid);throw new HttpsError('internal','Não foi possível cadastrar o acesso. Tente novamente.');}
});
export const alterarUsuario=onCall(opts,async request=>{
  const p=z.object({uid:z.string().regex(/^[\w-]+$/),ativo:z.boolean()}).parse(request.data);
  return db.runTransaction(async tx=>{
    const u=await actor(request,tx);if(u.papel!=='dona'||p.uid===u.id)throw new HttpsError('permission-denied','Ação não permitida.');
    const target=await tx.get(db.doc(`papeis/${p.uid}`));
    if(!target.exists||!target.data().lojas.every(l=>u.lojas.includes(l)))throw new HttpsError('permission-denied','Usuário de outra loja.');
    tx.update(db.doc(`usuarios/${p.uid}`),{ativo:p.ativo,atualizadoPor:u.id,atualizadoEm:new Date().toISOString()});return {ok:true};
  });
});
export const criarLoja=onCall(opts,async request=>{
  const p=z.object({nome:z.string().trim().min(2).max(100),apelido:z.string().trim().min(2).max(100),id:z.string().regex(/^[\w-]+$/)}).parse(request.data);
  return db.runTransaction(async tx=>{
    const u=await actor(request,tx);if(u.papel!=='dona')throw new HttpsError('permission-denied','Somente a proprietária cria lojas.');
    tx.create(db.doc(`lojas/${p.id}`),{nome:p.nome,apelido:p.apelido,atualizadoPor:u.id});tx.update(db.doc(`papeis/${u.id}`),{lojas:[...u.lojas,p.id]});return {ok:true};
  });
});

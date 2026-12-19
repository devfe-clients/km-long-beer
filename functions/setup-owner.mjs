import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { lerCredenciais } from './credenciais.mjs';
const conta=lerCredenciais();
initializeApp({credential:cert(conta),projectId:conta.projectId});
const {KM_OWNER_EMAIL:email,KM_OWNER_PASSWORD:password,KM_OWNER_NAME:nome}=process.env;
if(!email||!password||!nome)throw Error('Defina KM_OWNER_EMAIL, KM_OWNER_PASSWORD e KM_OWNER_NAME no ambiente local, sem publicar as credenciais.');
const db=getFirestore();const installation=db.doc('sistema/instalacao');
if((await installation.get()).exists)throw Error('A proprietária já foi configurada.');
let u;try{u=await getAuth().getUserByEmail(email);}catch(e){if(e.code!=='auth/user-not-found')throw e;u=await getAuth().createUser({email,password,displayName:nome});}
await db.runTransaction(async tx=>{
  if((await tx.get(installation)).exists)throw Error('Instalação já concluída.');
  const stamp={atualizadoPor:u.uid,atualizadoEm:new Date().toISOString()};
  tx.set(db.doc(`usuarios/${u.uid}`),{nome,email,ativo:true,ultimoAcesso:'',...stamp});
  tx.set(db.doc(`papeis/${u.uid}`),{papel:'dona',lojas:['loja-1'],...stamp});
  tx.set(db.doc('lojas/loja-1'),{nome:'Km Long Beer',apelido:'Loja principal',...stamp});
  tx.create(installation,{proprietariaId:u.uid,...stamp});
});
console.log('Proprietária e loja principal configuradas.');

// Credenciais do Firebase Admin. Somente servidor: nunca use variáveis VITE_* aqui para segredos.
import { readFileSync } from 'node:fs';
function analisar(texto,origem){
  let conta;
  try{conta=JSON.parse(texto.trim().startsWith('{')?texto:Buffer.from(texto,'base64').toString('utf8'));}
  catch{throw Error(`${origem} não contém um JSON de conta de serviço válido.`);}
  const {project_id:projectId,client_email:clientEmail,private_key:privateKey}=conta;
  if(!projectId||!clientEmail||!privateKey)throw Error(`${origem} está incompleta.`);
  return {projectId,clientEmail,privateKey:privateKey.replace(/\\n/g,'\n')};
}
// Ordem: JSON na variável, par chave/e-mail, arquivo local.
export function lerCredenciais(env=process.env){
  const projetoWeb=env.FIREBASE_PROJECT_ID||env.VITE_FIREBASE_PROJECT_ID;
  const caminho=env.FIREBASE_SERVICE_ACCOUNT_PATH||env.GOOGLE_APPLICATION_CREDENTIALS;
  let conta;
  if(env.FIREBASE_SERVICE_ACCOUNT_KEY)conta=analisar(env.FIREBASE_SERVICE_ACCOUNT_KEY,'FIREBASE_SERVICE_ACCOUNT_KEY');
  else if(env.FIREBASE_PRIVATE_KEY&&env.FIREBASE_CLIENT_EMAIL){
    if(!projetoWeb)throw Error('Defina FIREBASE_PROJECT_ID.');
    conta={projectId:projetoWeb,clientEmail:env.FIREBASE_CLIENT_EMAIL,privateKey:env.FIREBASE_PRIVATE_KEY.replace(/^"|"$/g,'').replace(/\\n/g,'\n')};
  }else if(caminho)conta=analisar(readFileSync(caminho,'utf8'),'O arquivo da conta de serviço');
  else throw Error('Configure a conta de serviço do Firebase no servidor (veja .env.example).');
  if(projetoWeb&&conta.projectId!==projetoWeb)throw Error('A conta de serviço pertence a outro projeto Firebase.');
  return conta;
}

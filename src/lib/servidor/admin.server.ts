import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { lerCredenciais } from "../../../functions/credenciais.mjs";
import { ErroApi } from "./erros.server";

const NOME = "km-long-beer";

function app(): App {
  const existente = getApps().find((a) => a.name === NOME);
  if (existente) return existente;
  let conta;
  try {
    conta = lerCredenciais();
  } catch (e) {
    console.error("Credenciais do Firebase Admin:", e instanceof Error ? e.message : "inválidas");
    throw new ErroApi(503, "Servidor sem a conta de serviço do Firebase. Veja o guia de configuração.");
  }
  return initializeApp({ credential: cert(conta), projectId: conta.projectId }, NOME);
}

export const adminAuth = () => getAuth(app());
export const adminDb = () => getFirestore(app());

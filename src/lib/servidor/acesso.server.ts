import type { DocumentSnapshot, Firestore, Transaction } from "firebase-admin/firestore";
import type { Papel, Usuario } from "../domain";
import { ErroApi } from "./erros.server";

export type Ator = Usuario & { lojas: string[] };

/** Papel e situação sempre vêm do banco, nunca do navegador. */
export async function carregarAtor(db: Firestore, tx: Transaction, uid: string): Promise<Ator> {
  const [perfil, papel] = (await tx.getAll(db.doc(`usuarios/${uid}`), db.doc(`papeis/${uid}`))) as [DocumentSnapshot, DocumentSnapshot];
  if (!perfil.exists || !papel.exists || perfil.get("ativo") !== true) throw new ErroApi(403, "Acesso desativado ou não configurado.");
  const tipo = papel.get("papel") as Papel;
  if (tipo !== "dona" && tipo !== "funcionario") throw new ErroApi(403, "Acesso não configurado.");
  return { ...(perfil.data() as Omit<Usuario, "id" | "papel">), id: uid, papel: tipo, lojas: (papel.get("lojas") as string[] | undefined) ?? [] };
}

export function exigirLoja(ator: Ator, lojaId: string) {
  if (!ator.lojas.includes(lojaId)) throw new ErroApi(403, "Sem acesso a esta loja.");
}

export function exigirDona(ator: Ator) {
  if (ator.papel !== "dona") throw new ErroApi(403, "Esta operação é exclusiva da proprietária.");
}

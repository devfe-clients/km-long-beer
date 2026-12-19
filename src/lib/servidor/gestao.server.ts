import type { Auth } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import { z } from "zod";
import { schemaConfiguracao } from "../../../functions/operations.mjs";
import { carregarAtor, exigirDona, exigirLoja } from "./acesso.server";
import { ErroApi } from "./erros.server";

const id = z.string().regex(/^[\w-]{1,100}$/);

export async function configurarLoja(db: Firestore, uid: string, entrada: unknown) {
  const { lojaId } = z.object({ lojaId: id }).parse(entrada);
  const config = schemaConfiguracao.parse(entrada);
  return db.runTransaction(async (tx) => {
    const ator = await carregarAtor(db, tx, uid);
    exigirDona(ator);
    exigirLoja(ator, lojaId);
    const agora = new Date().toISOString();
    const { pix, debito, credito, creditoParcelado } = config.taxas;
    tx.set(db.doc(`lojas/${lojaId}/configuracoes/pdv`), { ...config, atualizadoPor: uid, atualizadoEm: agora }, { merge: true });
    tx.create(db.collection(`lojas/${lojaId}/auditoria`).doc(), { data: agora, usuarioId: uid, usuarioNome: ator.nome, acao: "Configuração", detalhe: `Taxas: PIX ${pix}% · débito ${debito}% · crédito ${credito}% · parcelado ${creditoParcelado}% · sangria com PIN a partir de R$ ${config.limiteSangriaSemPin}` });
    return { ok: true };
  });
}

const novoUsuario = z.object({ nome: z.string().trim().min(2).max(80), email: z.email().max(160), papel: z.enum(["dona", "funcionario"]), senha: z.string().min(8).max(128) });

export async function criarUsuario(db: Firestore, auth: Auth, uid: string, entrada: unknown) {
  const ator = await db.runTransaction((tx) => carregarAtor(db, tx, uid));
  exigirDona(ator);
  const lido = novoUsuario.safeParse(entrada);
  if (!lido.success) throw new ErroApi(400, "Confira nome, e-mail e senha (mínimo 8 caracteres).");
  const { nome, email, papel, senha } = lido.data;
  const conta = await auth.createUser({ email, password: senha, displayName: nome }).catch((e: { code?: string }) => {
    throw e.code === "auth/email-already-exists" ? new ErroApi(409, "E-mail já cadastrado.") : e;
  });
  try {
    const lote = db.batch();
    const carimbo = { atualizadoPor: uid, atualizadoEm: new Date().toISOString() };
    lote.set(db.doc(`usuarios/${conta.uid}`), { nome, email, ativo: true, ultimoAcesso: "", ...carimbo });
    lote.set(db.doc(`papeis/${conta.uid}`), { papel, lojas: ator.lojas, ...carimbo });
    await lote.commit();
    return { ok: true };
  } catch (e) {
    await auth.deleteUser(conta.uid);
    throw e;
  }
}

export async function alterarUsuario(db: Firestore, uid: string, entrada: unknown) {
  const p = z.object({ uid: id, ativo: z.boolean() }).parse(entrada);
  return db.runTransaction(async (tx) => {
    const ator = await carregarAtor(db, tx, uid);
    exigirDona(ator);
    if (p.uid === uid) throw new ErroApi(403, "Ação não permitida.");
    const alvo = await tx.get(db.doc(`papeis/${p.uid}`));
    if (!alvo.exists || !(alvo.get("lojas") as string[]).every((l) => ator.lojas.includes(l))) throw new ErroApi(403, "Usuário de outra loja.");
    tx.update(db.doc(`usuarios/${p.uid}`), { ativo: p.ativo, atualizadoPor: uid, atualizadoEm: new Date().toISOString() });
    return { ok: true };
  });
}

export async function registrarAcesso(db: Firestore, uid: string) {
  const agora = new Date().toISOString();
  await db.doc(`usuarios/${uid}`).update({ ultimoAcesso: agora, atualizadoEm: agora }).catch(() => null);
  return { ok: true };
}

export async function excluirUsuario(db: Firestore, auth: Auth, uid: string, entrada: unknown) {
  const p = z.object({ uid: id }).parse(entrada);
  const ator = await db.runTransaction((tx) => carregarAtor(db, tx, uid));
  exigirDona(ator);
  if (p.uid === uid) throw new ErroApi(403, "Você não pode excluir seu próprio usuário.");
  const alvo = await db.doc(`papeis/${p.uid}`).get();
  if (!alvo.exists || !(alvo.get("lojas") as string[]).every((l) => ator.lojas.includes(l))) throw new ErroApi(403, "Usuário de outra loja.");
  await auth.deleteUser(p.uid).catch(() => null);
  const lote = db.batch();
  lote.delete(db.doc(`usuarios/${p.uid}`));
  lote.delete(db.doc(`papeis/${p.uid}`));
  await lote.commit();
  return { ok: true };
}

export async function criarLoja(db: Firestore, uid: string, entrada: unknown) {
  const nome = z.string().trim().min(2).max(100);
  const p = z.object({ nome, apelido: nome, id }).parse(entrada);
  return db.runTransaction(async (tx) => {
    const ator = await carregarAtor(db, tx, uid);
    exigirDona(ator);
    tx.create(db.doc(`lojas/${p.id}`), { nome: p.nome, apelido: p.apelido, atualizadoPor: uid });
    tx.update(db.doc(`papeis/${uid}`), { lojas: [...ator.lojas, p.id] });
    return { ok: true };
  });
}

import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { z } from "zod";
import { schemaPin } from "../../../functions/operations.mjs";
import { carregarAtor, exigirDona, exigirLoja } from "./acesso.server";
import { ErroApi } from "./erros.server";

const ERROS_POR_BLOQUEIO = 5;
// Um PIN de 4 dígitos só resiste se o ritmo de tentativas for mínimo: o bloqueio cresce a cada 5 erros.
const BLOQUEIOS_MS = [15 * 60_000, 60 * 60_000, 24 * 60 * 60_000];

function derivar(pin: string, sal: string) {
  return new Promise<Buffer>((resolve, reject) => scrypt(pin, Buffer.from(sal, "hex"), 32, { N: 16384, r: 8, p: 1 }, (e, chave) => (e ? reject(e) : resolve(chave))));
}

export async function definirPin(db: Firestore, uid: string, entrada: unknown) {
  const { lojaId, pin } = z.object({ lojaId: z.string().regex(/^[\w-]{1,100}$/), pin: schemaPin }).parse(entrada);
  const sal = randomBytes(16).toString("hex");
  const hash = (await derivar(pin, sal)).toString("hex");
  return db.runTransaction(async (tx) => {
    const ator = await carregarAtor(db, tx, uid);
    exigirDona(ator);
    exigirLoja(ator, lojaId);
    const agora = new Date().toISOString();
    const carimbo = { atualizadoPor: uid, atualizadoEm: agora };
    tx.set(db.doc(`lojas/${lojaId}/seguranca/pin`), { algoritmo: "scrypt", sal, hash, ...carimbo });
    tx.set(db.doc(`lojas/${lojaId}/configuracoes/pdv`), { pinDefinido: true, ...carimbo }, { merge: true });
    tx.create(db.collection(`lojas/${lojaId}/auditoria`).doc(), { data: agora, usuarioId: uid, usuarioNome: ator.nome, acao: "PIN", detalhe: "PIN de autorização alterado" });
    return { ok: true };
  });
}

/**
 * Confere o PIN em transação própria, para que o erro fique contado mesmo com a operação recusada.
 * O contador é por usuário: quem erra não bloqueia as autorizações dos colegas.
 */
export async function validarPin(db: Firestore, uid: string, lojaId: string, pin: string, agoraMs = Date.now()) {
  const erro = await db.runTransaction(async (tx): Promise<ErroApi | null> => {
    const ator = await carregarAtor(db, tx, uid);
    exigirLoja(ator, lojaId);
    if (ator.papel === "dona") return null;
    const refTentativas = db.doc(`lojas/${lojaId}/seguranca/tentativas-${uid}`);
    const [segredo, tentativas] = await tx.getAll(db.doc(`lojas/${lojaId}/seguranca/pin`), refTentativas);
    if (!segredo?.exists) return new ErroApi(412, "A proprietária ainda não cadastrou o PIN de autorização.");
    if (((tentativas?.get("bloqueadoAte") as number | undefined) ?? 0) > agoraMs) return new ErroApi(429, "Muitas tentativas incorretas. Aguarde ou chame a proprietária.", "PIN_BLOQUEADO");

    const esperado = Buffer.from(segredo.get("hash") as string, "hex");
    const informado = /^\d{4}(\d{2})?$/.test(pin) ? await derivar(pin, segredo.get("sal") as string) : Buffer.alloc(0);
    if (informado.length === esperado.length && timingSafeEqual(informado, esperado)) {
      if (tentativas?.exists) tx.delete(refTentativas);
      return null;
    }
    const erros = ((tentativas?.get("erros") as number | undefined) ?? 0) + 1;
    const bloqueia = erros % ERROS_POR_BLOQUEIO === 0;
    const espera = BLOQUEIOS_MS[Math.min(erros / ERROS_POR_BLOQUEIO - 1, BLOQUEIOS_MS.length - 1)] ?? 0;
    const data = new Date(agoraMs).toISOString();
    tx.set(refTentativas, { erros, bloqueadoAte: bloqueia ? agoraMs + espera : 0, atualizadoEm: data });
    tx.create(db.collection(`lojas/${lojaId}/auditoria`).doc(), { data, usuarioId: uid, usuarioNome: ator.nome, acao: "PIN incorreto", detalhe: bloqueia ? `${erros} erros · autorização bloqueada temporariamente` : `Tentativa ${erros}` });
    return bloqueia ? new ErroApi(429, "Muitas tentativas incorretas. Aguarde ou chame a proprietária.", "PIN_BLOQUEADO") : new ErroApi(403, "PIN incorreto.", "PIN_INCORRETO");
  });
  if (erro) throw erro;
}

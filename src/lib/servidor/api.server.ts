import { z } from "zod";
import { adminAuth, adminDb } from "./admin.server";
import { ErroApi } from "./erros.server";
import { alterarUsuario, configurarLoja, criarLoja, criarUsuario, excluirUsuario, registrarAcesso } from "./gestao.server";
import { operar } from "./operar.server";
import { definirPin } from "./pin.server";

const TAMANHO_MAXIMO = 100_000;
const ACOES: Record<string, (uid: string, entrada: unknown) => Promise<unknown>> = {
  operar: (uid, e) => operar(adminDb(), uid, e),
  definirPin: (uid, e) => definirPin(adminDb(), uid, e),
  configurarLoja: (uid, e) => configurarLoja(adminDb(), uid, e),
  criarUsuario: (uid, e) => criarUsuario(adminDb(), adminAuth(), uid, e),
  alterarUsuario: (uid, e) => alterarUsuario(adminDb(), uid, e),
  excluirUsuario: (uid, e) => excluirUsuario(adminDb(), adminAuth(), uid, e),
  registrarAcesso: (uid) => registrarAcesso(adminDb(), uid),
  criarLoja: (uid, e) => criarLoja(adminDb(), uid, e),
};

const resposta = (corpo: unknown, status = 200) => Response.json(corpo, { status, headers: { "cache-control": "no-store" } });

async function autenticar(request: Request) {
  const token = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) throw new ErroApi(401, "Entre no sistema.");
  const auth = adminAuth();
  try {
    return (await auth.verifyIdToken(token)).uid;
  } catch {
    throw new ErroApi(401, "Sessão expirada. Entre novamente.");
  }
}

export async function atenderApi(request: Request, nome: string) {
  try {
    const acao = Object.hasOwn(ACOES, nome) ? ACOES[nome] : undefined;
    if (!acao) throw new ErroApi(404, "Ação desconhecida.");
    const uid = await autenticar(request);
    const texto = await request.text();
    if (texto.length > TAMANHO_MAXIMO) throw new ErroApi(413, "Operação grande demais.");
    let entrada: unknown;
    try { entrada = JSON.parse(texto); } catch { throw new ErroApi(400, "Dados inválidos."); }
    return resposta(await acao(uid, entrada));
  } catch (e) {
    return respostaErro(e);
  }
}

export function respostaErro(e: unknown) {
  if (e instanceof ErroApi) return resposta({ erro: e.message, codigo: e.codigo }, e.status);
  if (e instanceof z.ZodError) return resposta({ erro: "Dados inválidos. Confira os campos." }, 400);
  // Recusas das regras de negócio são `Error` puro; falhas de SDK/rede têm `code` ou outra classe.
  if (e instanceof Error && "codigo" in e) return resposta({ erro: e.message, codigo: e.codigo }, 403);
  if (e instanceof Error && e.constructor === Error && !("code" in e)) return resposta({ erro: e.message }, 422);
  console.error("Falha na API", e);
  return resposta({ erro: "Não foi possível concluir. Tente novamente." }, 503);
}

import type { DocumentData, Firestore, Query } from "firebase-admin/firestore";
import { z } from "zod";
import { ACOES_COM_PIN, CONFIGURACAO_PADRAO, applyOperation, envelope, type ResultadoOperacao } from "../../../functions/operations.mjs";
import type { ConfiguracaoLoja, DadosLoja } from "../domain";
import { carregarAtor, exigirLoja } from "./acesso.server";
import { ErroApi } from "./erros.server";
import { validarPin } from "./pin.server";

const COLECOES = { produtos: "produtos", vendas: "vendas", clientes: "clientes", pagamentosFiado: "pagamentosFiado", caixas: "caixas", fornecedores: "fornecedores", compras: "compras", lancamentos: "financeiro", movimentos: "movimentos", auditoria: "auditoria", comandas: "comandas" } as const;
type Campo = keyof typeof COLECOES;
// O estado parcial é heterogêneo; o formato é garantido por applyOperation, único autor das gravações.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Registro = { id: string } & Record<string, any>;
type Estado = Record<Campo, Registro[]>;
const LIMITE_TURNO = 2000;

function limpar(registro: Registro): DocumentData {
  return Object.fromEntries(Object.entries(registro).filter(([k, v]) => k !== "id" && v !== undefined));
}

/** Remove custo, lucro e taxas do que funcionários podem ler. */
function publico(campo: Campo, r: Registro): Registro {
  const semCusto = (itens: Registro[]) => itens.map(({ custoUnitario: _custo, ...i }) => i);
  if (campo === "produtos") { const { custo: _custo, ...resto } = r; return resto; }
  if (campo === "vendas") { const { taxa: _taxa, liquido: _liquido, lucro: _lucro, ...resto } = r; return { ...resto, id: r.id, itens: semCusto(r["itens"]) }; }
  if (campo === "comandas") return { ...r, itens: semCusto(r["itens"]) };
  if (campo === "fornecedores") { const { totalCompras: _total, ...resto } = r; return resto; }
  return r;
}

export async function operar(db: Firestore, uid: string, entrada: unknown): Promise<ResultadoOperacao> {
  const { pin } = z.object({ pin: z.string().max(12).optional() }).parse(entrada);
  const input = envelope.parse(entrada);
  const base = `lojas/${input.lojaId}`;
  const pinValidado = pin !== undefined && ACOES_COM_PIN.has(input.acao);
  if (pinValidado) await validarPin(db, uid, input.lojaId, pin);

  return db.runTransaction(async (tx) => {
    const user = await carregarAtor(db, tx, uid);
    exigirLoja(user, input.lojaId);
    const opRef = db.doc(`${base}/operacoes/${input.id}`);
    const feita = await tx.get(opRef);
    if (feita.exists) {
      if (feita.get("usuarioId") !== user.id) throw new ErroApi(403, "Operação de outro usuário.");
      return feita.get("resultado") as ResultadoOperacao;
    }

    const estado = Object.fromEntries(Object.keys(COLECOES).map((k) => [k, []])) as unknown as Estado;
    const payload = (input.payload && typeof input.payload === "object" ? input.payload : {}) as Record<string, unknown>;
    const ler = async (campo: Campo, ids: unknown[]) => {
      const presentes = new Set(estado[campo].map((r) => r.id));
      const validos = [...new Set(ids)].filter((x): x is string => typeof x === "string" && /^[\w-]{1,100}$/.test(x) && !presentes.has(x));
      if (!validos.length) return;
      for (const s of await tx.getAll(...validos.map((i) => db.doc(`${base}/${COLECOES[campo]}/${i}`)))) if (s.exists) estado[campo].push({ ...s.data(), id: s.id });
    };
    const buscar = async (campo: Campo, consulta: Query) => {
      estado[campo] = (await tx.get(consulta)).docs.map((d) => ({ ...d.data(), id: d.id }));
    };

    const acao = input.acao;
    const idsProdutos: unknown[] = Array.isArray(payload["itens"]) ? payload["itens"].slice(0, 100).map((i) => i?.produtoId) : [payload["produtoId"]];
    if (acao === "cancelarVenda") {
      await ler("vendas", [payload["vendaId"]]);
      const venda = estado.vendas[0];
      if (venda) {
        Object.assign(venda, (await tx.get(db.doc(`${base}/vendasFinanceiro/${venda.id}`))).data() ?? {});
        idsProdutos.push(...venda["itens"].map((i: Registro) => i["produtoId"]));
        await ler("clientes", [venda["clienteId"]]);
      }
    }
    if ((acao === "bipar" || acao === "adicionarProduto") && typeof payload["codigo"] === "string")
      await buscar("produtos", db.collection(`${base}/produtos`).where("codigo", "==", payload["codigo"]).limit(2));
    // Reúne o produto editado e o eventual dono do novo código, para recusar duplicidade.
    if (acao === "editarProduto" && typeof payload["codigo"] === "string") {
      for (const d of (await tx.get(db.collection(`${base}/produtos`).where("codigo", "==", payload["codigo"]).limit(2))).docs) estado.produtos.push({ ...d.data(), id: d.id });
    }
    await ler("produtos", idsProdutos);
    if (estado.produtos.length) {
      const custos = await tx.getAll(...estado.produtos.map((p) => db.doc(`${base}/custosProdutos/${p.id}`)));
      estado.produtos.forEach((p, i) => { p["custo"] = custos[i]?.get("custo") ?? 0; });
    }
    await ler("clientes", [payload["clienteId"]]);
    await ler("fornecedores", [payload["fornecedorId"]]);
    await ler("lancamentos", [payload["idLancamento"]]);
    await ler("comandas", [payload["comandaId"]]);
    if (["finalizarVenda", "abrirCaixa", "fecharCaixa", "registrarSangria", "receberFiado"].includes(acao))
      await buscar("caixas", db.collection(`${base}/caixas`).where("operadorId", "==", user.id).where("status", "==", "aberto").limit(2));
    if (["fecharCaixa", "registrarSangria"].includes(acao) && estado.caixas[0]) {
      const desde = estado.caixas[0]["abertoEm"];
      // Excedente é recusado, nunca ignorado: a conferência do caixa não pode sair com valor parcial.
      for (const campo of ["vendas", "pagamentosFiado"] as const) {
        await buscar(campo, db.collection(`${base}/${campo}`).where("operadorId", "==", user.id).where("data", ">=", desde).orderBy("data", "desc").limit(LIMITE_TURNO + 1));
        if (estado[campo].length > LIMITE_TURNO) throw new ErroApi(409, "Este turno excedeu 2.000 operações. Contate a proprietária para conferência assistida.");
      }
    }
    const precisaConfig = acao === "finalizarVenda" || acao === "registrarSangria";
    const config = precisaConfig ? (await tx.get(db.doc(`${base}/configuracoes/pdv`))).data() as Partial<ConfiguracaoLoja> | undefined : undefined;
    const configuracao: ConfiguracaoLoja = { ...CONFIGURACAO_PADRAO, ...config, taxas: { ...CONFIGURACAO_PADRAO.taxas, ...config?.taxas } };

    const agora = new Date().toISOString();
    const refContador = db.doc(`${base}/sistema/contadorVendas`);
    const numero = acao === "finalizarVenda" ? ((await tx.get(refContador)).get("numero") ?? 0) + 1 : 0;

    const { dados, result } = applyOperation({ ...input, payload: input.payload }, estado as unknown as DadosLoja, user, agora, { configuracao, pinValidado });
    const final = dados as unknown as Estado;
    if (numero) {
      const rotulo = `V${String(numero).padStart(5, "0")}`;
      const provisorio = final.vendas[0]!["numero"] as string;
      final.vendas[0]!["numero"] = rotulo;
      if (result.venda) result.venda.numero = rotulo;
      //o histórico também precisa citar o número definitivo.
      for (const m of final.movimentos) m["origem"] = String(m["origem"]).replace(provisorio, rotulo);
      for (const a of final.auditoria) a["detalhe"] = String(a["detalhe"]).replace(provisorio, rotulo);
      tx.set(refContador, { numero });
    }

    let gravacoes = 2;
    const carimbo = { atualizadoPor: user.id, atualizadoEm: agora };
    for (const campo of Object.keys(COLECOES) as Campo[]) {
      const antes = new Map(estado[campo].map((r) => [r.id, r]));
      const depois = new Set(final[campo].map((r) => r.id));
      for (const r of final[campo]) {
        const anterior = antes.get(r.id);
        if (JSON.stringify(anterior) === JSON.stringify(r)) continue;
        tx.set(db.doc(`${base}/${COLECOES[campo]}/${r.id}`), { ...limpar(publico(campo, r)), ...carimbo });
        gravacoes++;
        if (campo === "produtos" && anterior?.["custo"] !== r["custo"]) { tx.set(db.doc(`${base}/custosProdutos/${r.id}`), { custo: r["custo"], ...carimbo }); gravacoes++; }
        //cópia completa da venda: a proprietária lê só esta coleção, metade das leituras.
        if (campo === "vendas") { tx.set(db.doc(`${base}/vendasFinanceiro/${r.id}`), { ...limpar(r), ...carimbo }); gravacoes++; }
      }
      for (const id of antes.keys()) if (!depois.has(id)) {
        tx.delete(db.doc(`${base}/${COLECOES[campo]}/${id}`)); gravacoes++;
        if (campo === "produtos") { tx.delete(db.doc(`${base}/custosProdutos/${id}`)); gravacoes++; }
      }
    }
    if (gravacoes > 450) throw new ErroApi(409, "Divida esta operação em partes menores.");
    tx.set(opRef, { usuarioId: user.id, data: agora, resultado: JSON.parse(JSON.stringify(result)) });
    return result;
  });
}

import { CONFIGURACAO_PADRAO, LIMITE_DESCONTO, percentualTaxa } from '../../functions/operations.mjs';

export type Papel = "dona" | "funcionario";
export type Pagamento = "Dinheiro" | "PIX" | "Crédito" | "Débito" | "Fiado";
export type Unidade = "unidade" | "fardo" | "caixa" | "dose" | "pack";

export type Usuario = {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  ativo: boolean;
  ultimoAcesso: string;
};

export type Embalagem = { nome: Unidade; fator: number; preco: number };
export type Produto = {
  id: string;
  nome: string;
  categoria: string;
  codigo: string;
  preco: number;
  custo: number;
  estoque: number;
  estoqueMinimo: number;
  unidadeBase: Unidade;
  embalagens: Embalagem[];
  validade: string;
  ativo: boolean;
  ultimaVenda: string;
};

export type ItemVenda = {
  produtoId: string;
  nome: string;
  quantidade: number;
  unidade: Unidade;
  fator: number;
  precoUnitario: number;
  custoUnitario: number;
};

export type Venda = {
  id: string;
  numero: string;
  data: string;
  operadorId: string;
  operadorNome: string;
  itens: ItemVenda[];
  subtotal: number;
  desconto: number;
  total: number;
  taxa: number;
  liquido: number;
  lucro: number;
  pagamento: Pagamento;
  parcelas?: number;
  caixaId?: string;
  clienteId?: string;
  clienteNome?: string;
  status: "concluida" | "cancelada";
};

export type Cliente = {
  id: string;
  nome: string;
  telefone: string;
  divida: number;
  limite: number;
  atualizadoEm: string;
};

export type PagamentoFiado = {
  id: string;
  clienteId: string;
  valor: number;
  data: string;
  forma: Exclude<Pagamento, "Fiado">;
  operadorNome: string;
  operadorId?: string;
};

export type Caixa = {
  id: string;
  operadorId: string;
  operadorNome: string;
  abertoEm: string;
  trocoInicial: number;
  sangrias: { id: string; valor: number; motivo: string; data: string; autorizada?: boolean }[];
  status: "aberto" | "fechado";
  fechadoEm?: string;
  valorContado?: number;
  diferenca?: number;
};

export type Fornecedor = {
  id: string;
  nome: string;
  contato: string;
  telefone: string;
  totalCompras: number;
};

export type Compra = {
  id: string;
  fornecedorId: string;
  fornecedorNome: string;
  data: string;
  total: number;
  pagamento: Exclude<Pagamento, "Fiado">;
  status: "paga" | "a_pagar";
  itens: { produtoId: string; nome: string; quantidade: number; unidade: Unidade; fator: number; custoTotal: number }[];
};

export type Lancamento = {
  id: string;
  tipo: "pagar" | "receber";
  descricao: string;
  categoria: string;
  valor: number;
  vencimento: string;
  status: "aberto" | "pago";
  dataPagamento?: string;
  forma?: Exclude<Pagamento, "Fiado">;
};

export type Movimento = {
  id: string;
  produtoId: string;
  produtoNome: string;
  tipo: "entrada" | "saida" | "ajuste";
  quantidade: number;
  saldoAnterior: number;
  saldoApos: number;
  origem: string;
  data: string;
  operadorNome: string;
  operadorId?: string;
};

export type EventoAuditoria = {
  id: string;
  data: string;
  usuarioId: string;
  usuarioNome: string;
  acao: string;
  detalhe: string;
};

export type Comanda = {
  id: string;
  nome: string;
  itens: ItemVenda[];
  abertaEm: string;
};

/** Percentuais cobrados pela maquininha (3.49 = 3,49%). */
export type Taxas = { pix: number; debito: number; credito: number; creditoParcelado: number };
export type ConfiguracaoLoja = { taxas: Taxas; limiteSangriaSemPin: number; pinDefinido: boolean };

export type DadosLoja = {
  produtos: Produto[];
  vendas: Venda[];
  clientes: Cliente[];
  pagamentosFiado: PagamentoFiado[];
  caixas: Caixa[];
  fornecedores: Fornecedor[];
  compras: Compra[];
  lancamentos: Lancamento[];
  movimentos: Movimento[];
  auditoria: EventoAuditoria[];
  comandas: Comanda[];
  configuracao: ConfiguracaoLoja;
};

export type Loja = { id: string; nome: string; apelido: string };
export type EstadoApp = {
  lojas: Loja[];
  lojaAtivaId: string;
  usuarios: Usuario[];
  dadosPorLoja: Record<string, DadosLoja>;
};

export { CONFIGURACAO_PADRAO, LIMITE_DESCONTO, percentualTaxa };

export function moeda(valor: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);
}

export function dataCurta(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));
}

export function horaCurta(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

/** Dia corrente em São Paulo (em UTC o dia viraria às 21h, no meio do expediente). */
export function hojeISO(agora = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
}

export type Periodo = "hoje" | "7" | "15" | "30" | "mes" | "personalizado";
/** Limites inclusivos, em ISO/UTC, prontos para `where('data', '>=' / '<=')`. */
export type Intervalo = { inicio: string; fim: string };

export function somarDias(dia: string, dias: number) {
  return new Date(Date.parse(`${dia}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
}

export function intervaloDias(de: string, ate: string): Intervalo {
  return { inicio: new Date(`${de}T00:00:00.000-03:00`).toISOString(), fim: new Date(`${ate}T23:59:59.999-03:00`).toISOString() };
}

export function intervaloPeriodo(periodo: Periodo, personalizado?: { de: string; ate: string }, hoje = hojeISO()): Intervalo {
  if (periodo === "personalizado" && personalizado?.de && personalizado.ate) {
    const { de, ate } = personalizado;
    return de <= ate ? intervaloDias(de, ate) : intervaloDias(ate, de);
  }
  if (periodo === "mes") return intervaloDias(`${hoje.slice(0, 7)}-01`, hoje);
  const dias = periodo === "7" || periodo === "15" || periodo === "30" ? Number(periodo) : 1;
  return intervaloDias(somarDias(hoje, 1 - dias), hoje);
}

export function dentroDe(data: string | undefined, { inicio, fim }: Intervalo) {
  return Boolean(data) && data! >= inicio && data! <= fim;
}

/** Recorta o histórico; cadastros e contas em aberto permanecem inteiros. */
export function filtrarPeriodo(dados: DadosLoja, intervalo: Intervalo): DadosLoja {
  return {
    ...dados,
    vendas: dados.vendas.filter((v) => dentroDe(v.data, intervalo)),
    caixas: dados.caixas.filter((c) => dentroDe(c.abertoEm, intervalo)),
    pagamentosFiado: dados.pagamentosFiado.filter((p) => dentroDe(p.data, intervalo)),
    compras: dados.compras.filter((c) => dentroDe(c.data, intervalo)),
    lancamentos: dados.lancamentos.filter((l) => l.status === "aberto" || dentroDe(l.dataPagamento, intervalo)),
    auditoria: dados.auditoria.filter((a) => dentroDe(a.data, intervalo)),
  };
}

export function arredondar(valor: number) {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

/* ---------- Código de barras interno ---------- */
// Faixa iniciada em 2 é reservada pelo GS1 a uso interno da loja: não colide com código de fabricante.
export const PREFIXO_CODIGO_INTERNO = "2";

export function digitoVerificadorEAN13(doze: string) {
  let soma = 0;
  for (let i = 0; i < 12; i++) soma += Number(doze[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - (soma % 10)) % 10;
}

export function eanValido(codigo: string) {
  return /^\d{13}$/.test(codigo) && digitoVerificadorEAN13(codigo.slice(0, 12)) === Number(codigo[12]);
}

export function gerarCodigoInterno(existentes: Iterable<string>, aleatorio: () => number = Math.random) {
  const usados = new Set(existentes);
  for (let tentativa = 0; tentativa < 50; tentativa++) {
    const corpo = PREFIXO_CODIGO_INTERNO + Array.from({ length: 11 }, () => Math.floor(aleatorio() * 10)).join("");
    const codigo = corpo + digitoVerificadorEAN13(corpo);
    if (!usados.has(codigo)) return codigo;
  }
  throw new Error("Não foi possível gerar um código único. Tente novamente.");
}

/* ---------- Margem e markup ---------- */
/** Margem = lucro / preço; markup = lucro / custo. Sem custo informado, não há como calcular. */
export function margemMarkup(preco: number, custo: number) {
  if (!Number.isFinite(preco) || !Number.isFinite(custo) || preco <= 0 || custo <= 0) return null;
  const lucro = preco - custo;
  return { lucro: arredondar(lucro), margem: lucro / preco * 100, markup: lucro / custo * 100 };
}

export function faixaMargem(margem: number): { tom: "danger" | "warning" | "gold" | "success"; rotulo: string } {
  if (margem < 0) return { tom: "danger", rotulo: "Prejuízo" };
  if (margem < 15) return { tom: "warning", rotulo: "Margem baixa" };
  if (margem < 30) return { tom: "gold", rotulo: "Margem boa" };
  return { tom: "success", rotulo: "Margem ótima" };
}

/* ---------- Sugestão de reposição ---------- */
export type Urgencia = "Crítico" | "Baixo" | "Estável";
export type SugestaoReposicao = {
  produto: Produto;
  vendido: number;
  vdm: number;
  cobertura: number | null;
  sugerido: number;
  urgencia: Urgencia;
  embalagem: { nome: Unidade; fator: number; quantidade: number } | null;
};
/** Abaixo disso o produto acaba antes de um pedido normal chegar. */
export const DIAS_CRITICO = 3;
const ORDEM_URGENCIA: Record<Urgencia, number> = { Crítico: 0, Baixo: 1, Estável: 2 };

/**
 * VDM = unidades vendidas / dias do histórico; cobertura = estoque / VDM;
 * pedido = VDM × dias desejados − estoque, sempre arredondado para cima. Tudo na unidade base.
 */
export function sugerirReposicao(produtos: Produto[], vendas: Venda[], diasHistorico: number, diasCobertura: number): SugestaoReposicao[] {
  const vendidos = new Map<string, number>();
  for (const venda of vendas) {
    if (venda.status !== "concluida") continue;
    for (const item of venda.itens) vendidos.set(item.produtoId, (vendidos.get(item.produtoId) ?? 0) + item.quantidade * item.fator);
  }
  return produtos.filter((p) => p.ativo).map((produto): SugestaoReposicao => {
    const vendido = vendidos.get(produto.id) ?? 0;
    const vdm = diasHistorico > 0 ? vendido / diasHistorico : 0;
    const cobertura = vdm > 0 ? produto.estoque / vdm : null;
    // Arredonda antes do teto: 0,3 × 10 não pode virar 4 por erro de ponto flutuante.
    const sugerido = vdm > 0 ? Math.max(0, Math.ceil(Math.round((vdm * diasCobertura - produto.estoque) * 1e6) / 1e6)) : 0;
    const urgencia: Urgencia = cobertura === null ? "Estável" : cobertura < DIAS_CRITICO ? "Crítico" : cobertura < diasCobertura ? "Baixo" : "Estável";
    const menor = [...produto.embalagens].filter((e) => e.fator > 1).sort((a, b) => a.fator - b.fator)[0];
    return { produto, vendido, vdm, cobertura, sugerido, urgencia, embalagem: menor && sugerido > 0 ? { nome: menor.nome, fator: menor.fator, quantidade: Math.ceil(sugerido / menor.fator) } : null };
  }).sort((a, b) => ORDEM_URGENCIA[a.urgencia] - ORDEM_URGENCIA[b.urgencia] || (a.cobertura ?? Infinity) - (b.cobertura ?? Infinity) || a.produto.nome.localeCompare(b.produto.nome, "pt-BR"));
}

/** Célula CSV segura: neutraliza fórmulas (=, +, -, @) que o Excel executaria ao abrir. */
export function celulaCsv(valor: string | number) {
  const texto = String(valor);
  const seguro = typeof valor === "string" && /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
  return `"${seguro.replaceAll('"', '""')}"`;
}

export function montarCsv(linhas: (string | number)[][]) {
  return `\uFEFF${linhas.map((linha) => linha.map(celulaCsv).join(";")).join("\n")}`;
}

function descreverQuantidade(s: SugestaoReposicao) {
  const base = `${s.sugerido} ${s.produto.unidadeBase}(s)`;
  return s.embalagem ? `${base} (≈ ${s.embalagem.quantidade} ${s.embalagem.nome}(s) de ${s.embalagem.fator})` : base;
}

/** Lista para o fornecedor: sem custos nem margens. */
export function listaCompraCsv(itens: SugestaoReposicao[]) {
  return montarCsv([["Produto", "Código", "Estoque atual", "Venda diária média", "Cobertura (dias)", "Urgência", "Quantidade sugerida", "Embalagem sugerida"],
    ...itens.map((s) => [s.produto.nome, s.produto.codigo, s.produto.estoque, Number(s.vdm.toFixed(2)), s.cobertura === null ? "" : Number(s.cobertura.toFixed(1)), s.urgencia, s.sugerido, s.embalagem ? `${s.embalagem.quantidade} ${s.embalagem.nome}(s) de ${s.embalagem.fator}` : ""])]);
}

const MAX_ITENS_WHATSAPP = 40;
export function mensagemReposicao(itens: SugestaoReposicao[], fornecedor?: string) {
  const linhas = itens.slice(0, MAX_ITENS_WHATSAPP).map((s) => `• ${s.produto.nome}: ${descreverQuantidade(s)}`);
  const resto = itens.length - MAX_ITENS_WHATSAPP;
  return [`Olá${fornecedor ? `, ${fornecedor}` : ""}! Pedido da Km Long Beer:`, "", ...linhas, ...(resto > 0 ? [`… e mais ${resto} itens (envio a lista completa).`] : []), "", "Pode confirmar disponibilidade e prazo?"].join("\n");
}

export function linkWhatsApp(telefone: string | undefined, texto: string) {
  const digitos = (telefone ?? "").replace(/\D/g, "");
  const numero = digitos.length === 10 || digitos.length === 11 ? `55${digitos}` : digitos.startsWith("55") && digitos.length >= 12 ? digitos : "";
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

/* ---------- Analytics do PDV ---------- */
const FORMAS: Pagamento[] = ["Dinheiro", "PIX", "Débito", "Crédito", "Fiado"];
export function analisarVendas(vendas: Venda[]) {
  const concluidas = vendas.filter((v) => v.status === "concluida");
  const total = arredondar(concluidas.reduce((s, v) => s + v.total, 0));
  const bruto = concluidas.reduce((s, v) => s + v.subtotal, 0);
  const descontoTotal = arredondar(concluidas.reduce((s, v) => s + v.desconto, 0));
  const grupo = (chave: (v: Venda) => string) => {
    const mapa = new Map<string, { chave: string; vendas: number; total: number; desconto: number; operador: string; inicio: string }>();
    for (const v of concluidas) {
      const k = chave(v);
      const g = mapa.get(k) ?? { chave: k, vendas: 0, total: 0, desconto: 0, operador: v.operadorNome, inicio: v.data };
      g.vendas++; g.total += v.total; g.desconto += v.desconto; if (v.data < g.inicio) g.inicio = v.data;
      mapa.set(k, g);
    }
    return [...mapa.values()].map((g) => ({ ...g, total: arredondar(g.total), desconto: arredondar(g.desconto), ticket: arredondar(g.total / g.vendas) }));
  };
  return {
    vendas: concluidas.length,
    total,
    ticketMedio: concluidas.length ? arredondar(total / concluidas.length) : 0,
    descontoTotal,
    vendasComDesconto: concluidas.filter((v) => v.desconto > 0).length,
    percentualDesconto: bruto > 0 ? descontoTotal / bruto * 100 : 0,
    porOperador: grupo((v) => v.operadorId).sort((a, b) => b.total - a.total),
    // Vendas antigas não têm `caixaId`: ficam agrupadas por operador e identificadas como "sem turno".
    porTurno: grupo((v) => v.caixaId ?? `sem-turno-${v.operadorId}`).map((g) => ({ ...g, semTurno: g.chave.startsWith("sem-turno-") })).sort((a, b) => b.inicio.localeCompare(a.inicio)),
    pagamentos: FORMAS.map((forma) => {
      const doGrupo = concluidas.filter((v) => v.pagamento === forma);
      const soma = arredondar(doGrupo.reduce((s, v) => s + v.total, 0));
      return { forma, vendas: doGrupo.length, total: soma, percentual: total > 0 ? soma / total * 100 : 0 };
    }),
  };
}

/* ---------- Extrato do funcionário ---------- */
export type ProdutoRanking = { chave: string; produtoId: string; nome: string; unidade: Unidade; quantidade: number; total: number };

/**
 * Avulso e caixa/fardo do mesmo produto contam em linhas separadas.
 * `total` é o bruto (antes do desconto da venda); custo e lucro ficam de fora.
 */
export function rankingProdutos(vendas: Venda[]): ProdutoRanking[] {
  const mapa = new Map<string, ProdutoRanking>();
  for (const venda of vendas) {
    if (venda.status !== "concluida") continue;
    for (const item of venda.itens) {
      const chave = `${item.produtoId}:${item.unidade}`;
      const linha = mapa.get(chave) ?? { chave, produtoId: item.produtoId, nome: item.nome, unidade: item.unidade, quantidade: 0, total: 0 };
      linha.quantidade += item.quantidade;
      linha.total += item.precoUnitario * item.quantidade;
      mapa.set(chave, linha);
    }
  }
  return [...mapa.values()]
    .map((l) => ({ ...l, quantidade: arredondar(l.quantidade), total: arredondar(l.total) }))
    .sort((a, b) => b.quantidade - a.quantidade || b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Saldo de quebra (negativo) ou sobra (positivo) dos caixas já fechados. */
export function diferencaAcumulada(caixas: Caixa[]) {
  const fechados = caixas.filter((c) => c.status === "fechado" && c.diferenca !== undefined);
  // `|| 0` evita o -0, que seria exibido como "-R$ 0,00".
  const valor = arredondar(fechados.reduce((s, c) => s + c.diferenca!, 0)) || 0;
  return { valor, caixas: fechados.length };
}

export function resumirRecebimentos(pagamentos: PagamentoFiado[], clientes: Cliente[]) {
  const nomes = new Map(clientes.map((c) => [c.id, c.nome]));
  return {
    itens: pagamentos.map((p) => ({ ...p, clienteNome: nomes.get(p.clienteId) ?? "Cliente não informado" })),
    total: arredondar(pagamentos.reduce((s, p) => s + p.valor, 0)),
  };
}

export function calcularVenda(itens: ItemVenda[], descontoPercentual: number, pagamento: Pagamento, taxas: Taxas = CONFIGURACAO_PADRAO.taxas, parcelas = 1) {
  const subtotal = arredondar(itens.reduce((total, item) => total + item.precoUnitario * item.quantidade, 0));
  const desconto = arredondar(subtotal * Math.max(0, descontoPercentual) / 100);
  const total = arredondar(subtotal - desconto);
  const taxa = arredondar(total * percentualTaxa(taxas, pagamento, parcelas) / 100);
  const liquido = arredondar(total - taxa);
  const custo = arredondar(itens.reduce((sum, item) => sum + (item.custoUnitario ?? 0) * item.fator * item.quantidade, 0));
  return { subtotal, desconto, total, taxa, liquido, lucro: arredondar(liquido - custo) };
}

export function descontoPermitido(percentual: number, papel: Papel) {
  return percentual <= LIMITE_DESCONTO || papel === "dona";
}

export function converterParaBase(quantidade: number, fator: number) {
  if (!Number.isFinite(quantidade) || !Number.isFinite(fator) || quantidade <= 0 || fator <= 0) {
    throw new Error("Quantidade e fator devem ser maiores que zero.");
  }
  return quantidade * fator;
}

export function totalRecebido(dados: DadosLoja) {
  const vendas = dados.vendas.filter((v) => v.status === "concluida" && v.pagamento !== "Fiado").reduce((s, v) => s + v.total, 0);
  const fiado = dados.pagamentosFiado.reduce((s, p) => s + p.valor, 0);
  const outros = dados.lancamentos.filter((l) => l.tipo === "receber" && l.status === "pago").reduce((s, l) => s + l.valor, 0);
  return arredondar(vendas + fiado + outros);
}

export function totalSaidas(dados: DadosLoja) {
  const compras = dados.compras.filter((c) => c.status === "paga").reduce((s, c) => s + c.total, 0);
  const contas = dados.lancamentos.filter((l) => l.tipo === "pagar" && l.status === "pago").reduce((s, l) => s + l.valor, 0);
  return arredondar(compras + contas);
}

export function lucroEstimado(dados: DadosLoja) {
  const lucroVendas = dados.vendas.filter((v) => v.status === "concluida").reduce((s, v) => s + v.lucro, 0);
  const despesas = dados.lancamentos.filter((l) => l.tipo === "pagar" && l.status === "pago").reduce((s, l) => s + l.valor, 0);
  return arredondar(lucroVendas - despesas);
}

export function id(prefixo = "KM") {
  return `${prefixo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function vendaDemo(numero: number, hora: string, produto: Produto, quantidade: number, pagamento: Pagamento, operadorNome = "Marina"): Venda {
  const item: ItemVenda = {
    produtoId: produto.id,
    nome: produto.nome,
    quantidade,
    unidade: "unidade",
    fator: 1,
    precoUnitario: produto.preco,
    custoUnitario: produto.custo,
  };
  const calculo = calcularVenda([item], 0, pagamento);
  return {
    id: `V-${numero}`, numero: `V${String(numero).padStart(5, "0")}`, data: `${hojeISO()}T${hora}:00`,
    operadorId: operadorNome === "Marina" ? "dona" : "func-1", operadorNome, itens: [item], ...calculo,
    ...(operadorNome === "Marina" ? { caixaId: "CX-1" } : {}),
    pagamento, status: "concluida", ...(pagamento === "Fiado" ? { clienteId: "CLI-1", clienteNome: "Carlos Silva" } : {}),
  };
}

export function criarDadosDemo(): DadosLoja {
  const hoje = hojeISO();
  const produtos: Produto[] = [
    { id: "P-1", nome: "Heineken Long Neck 330ml", categoria: "Cervejas", codigo: "7891149100017", preco: 8.5, custo: 5.1, estoque: 38, estoqueMinimo: 24, unidadeBase: "unidade", embalagens: [{ nome: "fardo", fator: 6, preco: 45 }], validade: "2027-03-20", ativo: true, ultimaVenda: `${hoje}T18:30:00` },
    { id: "P-2", nome: "Skol Lata 350ml", categoria: "Cervejas", codigo: "7891149100024", preco: 4.5, custo: 2.65, estoque: 92, estoqueMinimo: 36, unidadeBase: "unidade", embalagens: [{ nome: "fardo", fator: 12, preco: 47.9 }, { nome: "caixa", fator: 24, preco: 89.9 }], validade: "2027-05-10", ativo: true, ultimaVenda: `${hoje}T19:10:00` },
    { id: "P-3", nome: "Brahma Duplo Malte 350ml", categoria: "Cervejas", codigo: "7891149100031", preco: 4.75, custo: 2.8, estoque: 18, estoqueMinimo: 24, unidadeBase: "unidade", embalagens: [{ nome: "fardo", fator: 12, preco: 49.9 }], validade: "2027-02-15", ativo: true, ultimaVenda: `${hoje}T17:45:00` },
    { id: "P-4", nome: "Corona Extra 330ml", categoria: "Cervejas", codigo: "7891149100048", preco: 9.9, custo: 6.2, estoque: 12, estoqueMinimo: 12, unidadeBase: "unidade", embalagens: [{ nome: "fardo", fator: 6, preco: 52.9 }], validade: "2027-01-22", ativo: true, ultimaVenda: `${hoje}T16:20:00` },
    { id: "P-5", nome: "Cigarro Vermelho (unidade)", categoria: "Cigarros", codigo: "7891149100055", preco: 0.75, custo: 0.42, estoque: 126, estoqueMinimo: 40, unidadeBase: "unidade", embalagens: [{ nome: "caixa", fator: 20, preco: 13.5 }], validade: "2027-12-01", ativo: true, ultimaVenda: `${hoje}T18:55:00` },
    { id: "P-6", nome: "Gelo Filtrado 5kg", categoria: "Conveniência", codigo: "7891149100062", preco: 15, custo: 8.4, estoque: 8, estoqueMinimo: 10, unidadeBase: "unidade", embalagens: [], validade: "2027-01-05", ativo: true, ultimaVenda: `${hoje}T15:10:00` },
    { id: "P-7", nome: "Água Mineral 500ml", categoria: "Bebidas", codigo: "7891149100079", preco: 3, custo: 1.2, estoque: 46, estoqueMinimo: 24, unidadeBase: "unidade", embalagens: [{ nome: "fardo", fator: 12, preco: 30 }], validade: "2027-08-15", ativo: true, ultimaVenda: `${hoje}T14:40:00` },
    { id: "P-8", nome: "Energético Lata 473ml", categoria: "Bebidas", codigo: "7891149100086", preco: 12, custo: 7.5, estoque: 21, estoqueMinimo: 12, unidadeBase: "unidade", embalagens: [{ nome: "fardo", fator: 6, preco: 66 }], validade: "2027-06-30", ativo: true, ultimaVenda: `${hoje}T19:25:00` },
    { id: "P-9", nome: "Whisky Dose 50ml", categoria: "Destilados", codigo: "7891149100093", preco: 14, custo: 7.8, estoque: 34, estoqueMinimo: 10, unidadeBase: "dose", embalagens: [], validade: "2028-01-10", ativo: true, ultimaVenda: `${hoje}T18:05:00` },
    { id: "P-10", nome: "Salgadinho 80g", categoria: "Conveniência", codigo: "7891149100109", preco: 8, custo: 4.2, estoque: 15, estoqueMinimo: 10, unidadeBase: "unidade", embalagens: [], validade: "2026-12-28", ativo: true, ultimaVenda: `${hoje}T13:15:00` },
  ];
  const porId = (indice: number) => produtos[indice] ?? produtos[0]!;
  const vendas = [
    vendaDemo(9, "19:25", porId(7), 2, "Crédito", "João"),
    vendaDemo(8, "19:10", porId(1), 6, "PIX", "João"),
    vendaDemo(7, "18:55", porId(4), 4, "Dinheiro"),
    vendaDemo(6, "18:30", porId(0), 3, "Débito"),
    vendaDemo(5, "18:05", porId(8), 2, "Fiado"),
    vendaDemo(4, "17:45", porId(2), 4, "PIX"),
    vendaDemo(3, "16:20", porId(3), 2, "Crédito"),
    vendaDemo(2, "15:10", porId(5), 2, "Dinheiro"),
    vendaDemo(1, "14:40", porId(6), 3, "PIX"),
  ];
  return {
    produtos,
    vendas,
    clientes: [
      { id: "CLI-1", nome: "Carlos Silva", telefone: "(11) 98888-1020", divida: 78, limite: 200, atualizadoEm: `${hoje}T18:05:00` },
      { id: "CLI-2", nome: "Fernanda Lima", telefone: "(11) 97777-3040", divida: 42.5, limite: 150, atualizadoEm: `${hoje}T12:30:00` },
      { id: "CLI-3", nome: "Ricardo Alves", telefone: "(11) 96666-8090", divida: 0, limite: 100, atualizadoEm: `${hoje}T10:00:00` },
    ],
    pagamentosFiado: [{ id: "PG-1", clienteId: "CLI-3", valor: 35, data: `${hoje}T11:20:00`, forma: "PIX", operadorNome: "Marina" }],
    caixas: [{ id: "CX-1", operadorId: "dona", operadorNome: "Marina", abertoEm: `${hoje}T08:00:00`, trocoInicial: 150, sangrias: [{ id: "S-1", valor: 100, motivo: "Retirada para cofre", data: `${hoje}T16:00:00` }], status: "aberto" }],
    fornecedores: [
      { id: "F-1", nome: "Distribuidora Central", contato: "Paulo", telefone: "(11) 3333-1200", totalCompras: 2860 },
      { id: "F-2", nome: "Bebidas São Lucas", contato: "Ana", telefone: "(11) 3333-4500", totalCompras: 1740 },
      { id: "F-3", nome: "Conveniência Atacado", contato: "Rafa", telefone: "(11) 3333-7800", totalCompras: 620 },
    ],
    compras: [{ id: "C-1", fornecedorId: "F-2", fornecedorNome: "Bebidas São Lucas", data: `${hoje}T09:30:00`, total: 478, pagamento: "PIX", status: "paga", itens: [{ produtoId: "P-2", nome: "Skol Lata 350ml", quantidade: 4, unidade: "fardo", fator: 12, custoTotal: 478 }] }],
    lancamentos: [
      { id: "L-1", tipo: "pagar", descricao: "Energia elétrica", categoria: "Contas da loja", valor: 320, vencimento: hoje, status: "pago", dataPagamento: `${hoje}T10:00:00`, forma: "PIX" },
      { id: "L-2", tipo: "pagar", descricao: "Entregador", categoria: "Despesas operacionais", valor: 180, vencimento: hoje, status: "aberto" },
      { id: "L-3", tipo: "receber", descricao: "Aluguel do freezer", categoria: "Outras receitas", valor: 250, vencimento: hoje, status: "pago", dataPagamento: `${hoje}T09:00:00`, forma: "PIX" },
    ],
    movimentos: [
      { id: "M-1", produtoId: "P-2", produtoNome: "Skol Lata 350ml", tipo: "entrada", quantidade: 48, saldoAnterior: 44, saldoApos: 92, origem: "Compra C-1", data: `${hoje}T09:30:00`, operadorNome: "Marina" },
      { id: "M-2", produtoId: "P-1", produtoNome: "Heineken Long Neck 330ml", tipo: "saida", quantidade: 3, saldoAnterior: 41, saldoApos: 38, origem: "Venda V00006", data: `${hoje}T18:30:00`, operadorNome: "Marina" },
    ],
    auditoria: [
      { id: "A-1", data: `${hoje}T19:25:00`, usuarioId: "func-1", usuarioNome: "João", acao: "Venda", detalhe: "Finalizou V00009 no crédito" },
      { id: "A-2", data: `${hoje}T16:00:00`, usuarioId: "dona", usuarioNome: "Marina", acao: "Sangria", detalhe: "Retirada de R$ 100,00 para cofre" },
      { id: "A-3", data: `${hoje}T09:30:00`, usuarioId: "dona", usuarioNome: "Marina", acao: "Compra", detalhe: "Entrada de 48 unidades de Skol Lata 350ml" },
    ],
    comandas: [],
    configuracao: { ...CONFIGURACAO_PADRAO, pinDefinido: true },
  };
}

export const USUARIOS_DEMO: Usuario[] = [
  { id: "dona", nome: "Marina", email: "dona@kmlongbeer.demo", papel: "dona", ativo: true, ultimoAcesso: `${hojeISO()}T08:00:00` },
  { id: "func-1", nome: "João", email: "joao@kmlongbeer.demo", papel: "funcionario", ativo: true, ultimoAcesso: `${hojeISO()}T12:00:00` },
  { id: "func-2", nome: "Camila", email: "camila@kmlongbeer.demo", papel: "funcionario", ativo: false, ultimoAcesso: "2026-12-10T18:00:00" },
];

export function dadosVazios(): DadosLoja {
  return { produtos: [], vendas: [], clientes: [], pagamentosFiado: [], caixas: [], fornecedores: [], compras: [], lancamentos: [], movimentos: [], auditoria: [], comandas: [], configuracao: CONFIGURACAO_PADRAO };
}

export function criarEstadoInicial(): EstadoApp {
  return { lojas: [{ id: "loja-1", nome: "Km Long Beer", apelido: "Loja principal" }], lojaAtivaId: "loja-1", usuarios: USUARIOS_DEMO, dadosPorLoja: { "loja-1": criarDadosDemo() } };
}

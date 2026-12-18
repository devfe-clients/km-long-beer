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
};

export type Caixa = {
  id: string;
  operadorId: string;
  operadorNome: string;
  abertoEm: string;
  trocoInicial: number;
  sangrias: { id: string; valor: number; motivo: string; data: string }[];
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
};

export type Loja = { id: string; nome: string; apelido: string };
export type EstadoApp = {
  lojas: Loja[];
  lojaAtivaId: string;
  usuarios: Usuario[];
  dadosPorLoja: Record<string, DadosLoja>;
};

export const TAXAS = { Dinheiro: 0, PIX: 0, Crédito: 0.0349, Débito: 0.0199, Fiado: 0 } as const;
export const LIMITE_DESCONTO = 10;

export function moeda(valor: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);
}

export function dataCurta(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));
}

export function horaCurta(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export function hojeISO() {
  return new Date().toISOString().slice(0, 10);
}

export function arredondar(valor: number) {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

export function calcularVenda(itens: ItemVenda[], descontoPercentual: number, pagamento: Pagamento) {
  const subtotal = arredondar(itens.reduce((total, item) => total + item.precoUnitario * item.quantidade, 0));
  const desconto = arredondar(subtotal * Math.max(0, descontoPercentual) / 100);
  const total = arredondar(subtotal - desconto);
  const taxa = arredondar(total * TAXAS[pagamento]);
  const liquido = arredondar(total - taxa);
  const custo = arredondar(itens.reduce((sum, item) => sum + item.custoUnitario * item.fator * item.quantidade, 0));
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
  };
}

export const USUARIOS_DEMO: Usuario[] = [
  { id: "dona", nome: "Marina", email: "dona@kmlongbeer.demo", papel: "dona", ativo: true, ultimoAcesso: `${hojeISO()}T08:00:00` },
  { id: "func-1", nome: "João", email: "joao@kmlongbeer.demo", papel: "funcionario", ativo: true, ultimoAcesso: `${hojeISO()}T12:00:00` },
  { id: "func-2", nome: "Camila", email: "camila@kmlongbeer.demo", papel: "funcionario", ativo: false, ultimoAcesso: "2026-12-10T18:00:00" },
];

export function dadosVazios(): DadosLoja {
  return { produtos: [], vendas: [], clientes: [], pagamentosFiado: [], caixas: [], fornecedores: [], compras: [], lancamentos: [], movimentos: [], auditoria: [], comandas: [] };
}

export function criarEstadoInicial(): EstadoApp {
  return { lojas: [{ id: "loja-1", nome: "Km Long Beer", apelido: "Loja principal" }], lojaAtivaId: "loja-1", usuarios: USUARIOS_DEMO, dadosPorLoja: { "loja-1": criarDadosDemo() } };
}

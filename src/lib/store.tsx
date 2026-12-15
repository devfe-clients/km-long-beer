import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  calcularVenda, converterParaBase, criarDadosDemo, criarEstadoInicial, dadosVazios, descontoPermitido, id,
  type Caixa, type Comanda, type DadosLoja, type EstadoApp, type EventoAuditoria, type Fornecedor,
  type ItemVenda, type Lancamento, type Loja, type Pagamento, type Papel, type Produto, type Usuario, type Venda,
} from "./domain";
import { firebaseConfigurado } from "./firebase";

const CHAVE = "km-long-beer:gestao:v1";
const CHAVE_SESSAO = "km-long-beer:sessao:v1";
type Resultado = { ok: boolean; erro?: string; venda?: Venda };
type EntradaVenda = { itens: ItemVenda[]; descontoPercentual: number; pagamento: Pagamento; clienteId?: string; comandaId?: string };
type NovaCompra = { fornecedorId: string; pagamento: Exclude<Pagamento, "Fiado">; status: "paga" | "a_pagar"; itens: { produtoId: string; quantidade: number; unidade: "unidade" | "fardo" | "caixa" | "dose" | "pack"; fator: number; custoTotal: number }[] };

type Contexto = {
  estado: EstadoApp;
  dados: DadosLoja;
  usuario: Usuario | null;
  lojaAtual: Loja;
  online: boolean;
  carregando: boolean;
  entrarDemo: (papel: Papel) => void;
  sair: () => void;
  trocarLoja: (lojaId: string) => void;
  adicionarLoja: (nome: string, apelido: string) => void;
  finalizarVenda: (entrada: EntradaVenda) => Resultado;
  cancelarVenda: (vendaId: string) => Resultado;
  salvarComanda: (nome: string, itens: ItemVenda[]) => Resultado;
  removerComanda: (comandaId: string) => void;
  abrirCaixa: (troco: number) => Resultado;
  fecharCaixa: (valorContado: number) => Resultado;
  registrarSangria: (valor: number, motivo: string) => Resultado;
  adicionarProduto: (produto: Omit<Produto, "id" | "ativo" | "ultimaVenda">) => Resultado;
  ajustarEstoque: (produtoId: string, saldo: number, motivo: string) => Resultado;
  bipar: (codigo: string, quantidade: number, fator: number, tipo: "entrada" | "saida") => Resultado;
  adicionarFornecedor: (dados: Omit<Fornecedor, "id" | "totalCompras">) => Resultado;
  registrarCompra: (compra: NovaCompra) => Resultado;
  adicionarLancamento: (lancamento: Omit<Lancamento, "id" | "status">) => Resultado;
  quitarLancamento: (idLancamento: string, forma: Exclude<Pagamento, "Fiado">) => void;
  receberFiado: (clienteId: string, valor: number, forma: Exclude<Pagamento, "Fiado">) => Resultado;
  adicionarUsuario: (dados: Pick<Usuario, "nome" | "email" | "papel">) => Resultado;
  alternarUsuario: (idUsuario: string) => void;
  restaurarDemonstracao: () => void;
};

const StoreContext = createContext<Contexto | null>(null);

function audit(usuario: Usuario, acao: string, detalhe: string): EventoAuditoria {
  return { id: id("AUD"), data: new Date().toISOString(), usuarioId: usuario.id, usuarioNome: usuario.nome, acao, detalhe };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<EstadoApp>(criarEstadoInicial);
  const [usuario, setUsuario] = useState<Usuario | null>(() => criarEstadoInicial().usuarios[0] ?? null);
  const [carregando, setCarregando] = useState(true);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    try {
      const salvo = window.localStorage.getItem(CHAVE);
      if (salvo) setEstado(JSON.parse(salvo) as EstadoApp);
      const sessao = window.localStorage.getItem(CHAVE_SESSAO);
      if (sessao === "sair") setUsuario(null);
      if (sessao === "funcionario") setUsuario(criarEstadoInicial().usuarios[1] ?? null);
    } catch {
      window.localStorage.removeItem(CHAVE);
    }
    setOnline(navigator.onLine);
    setCarregando(false);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  useEffect(() => {
    if (!carregando) window.localStorage.setItem(CHAVE, JSON.stringify(estado));
  }, [estado, carregando]);

  const lojaAtual = estado.lojas.find((l) => l.id === estado.lojaAtivaId) ?? estado.lojas[0]!;
  const dados = estado.dadosPorLoja[lojaAtual.id] ?? dadosVazios();

  const valor = useMemo<Contexto>(() => {
    const atualizar = (novos: DadosLoja) => setEstado((atual) => ({ ...atual, dadosPorLoja: { ...atual.dadosPorLoja, [lojaAtual.id]: novos } }));
    const exigirUsuario = (): Usuario | null => usuario;
    const caixaAberto = () => dados.caixas.find((c) => c.operadorId === usuario?.id && c.status === "aberto");

    return {
      estado, dados, usuario, lojaAtual, online, carregando,
      entrarDemo(papel) {
        const u = estado.usuarios.find((item) => item.papel === papel && item.ativo);
        if (!u) return;
        setUsuario(u);
        window.localStorage.setItem(CHAVE_SESSAO, papel);
      },
      sair() { setUsuario(null); window.localStorage.setItem(CHAVE_SESSAO, "sair"); },
      trocarLoja(lojaId) { if (estado.lojas.some((l) => l.id === lojaId)) setEstado((atual) => ({ ...atual, lojaAtivaId: lojaId })); },
      adicionarLoja(nome, apelido) {
        if (usuario?.papel !== "dona" || !nome.trim()) return;
        const loja: Loja = { id: id("LOJA"), nome: nome.trim(), apelido: apelido.trim() || "Nova loja" };
        setEstado((atual) => ({ ...atual, lojas: [...atual.lojas, loja], lojaAtivaId: loja.id, dadosPorLoja: { ...atual.dadosPorLoja, [loja.id]: dadosVazios() } }));
        toast.success("Loja criada. Você já pode abrir o caixa e cadastrar produtos.");
      },
      finalizarVenda({ itens, descontoPercentual, pagamento, clienteId, comandaId }) {
        const u = exigirUsuario();
        if (!u) return { ok: false, erro: "Entre no sistema para vender." };
        if (!itens.length) return { ok: false, erro: "Adicione pelo menos um produto." };
        if (!descontoPermitido(descontoPercentual, u.papel)) return { ok: false, erro: "Desconto acima de 10% deve ser finalizado com o acesso da dona." };
        if (!caixaAberto()) return { ok: false, erro: "Abra o seu caixa antes de vender." };
        if (pagamento === "Fiado" && !clienteId) return { ok: false, erro: "Escolha o cliente para vender no fiado." };
        for (const item of itens) {
          const produto = dados.produtos.find((p) => p.id === item.produtoId);
          const saida = converterParaBase(item.quantidade, item.fator);
          if (!produto || produto.estoque < saida) return { ok: false, erro: `Estoque insuficiente de ${item.nome}.` };
        }
        const calculo = calcularVenda(itens, descontoPercentual, pagamento);
        const agora = new Date().toISOString();
        const numero = `V${String(dados.vendas.length + 1).padStart(5, "0")}`;
        const cliente = dados.clientes.find((c) => c.id === clienteId);
        const venda: Venda = {
          id: id("V"), numero, data: agora, operadorId: u.id, operadorNome: u.nome, itens, ...calculo, pagamento,
          status: "concluida", ...(cliente ? { clienteId: cliente.id, clienteNome: cliente.nome } : {}),
        };
        const movimentos = itens.map((item) => {
          const produto = dados.produtos.find((p) => p.id === item.produtoId)!;
          const quantidade = converterParaBase(item.quantidade, item.fator);
          return { id: id("MOV"), produtoId: item.produtoId, produtoNome: item.nome, tipo: "saida" as const, quantidade, saldoAnterior: produto.estoque, saldoApos: produto.estoque - quantidade, origem: `Venda ${numero}`, data: agora, operadorNome: u.nome };
        });
        const produtos = dados.produtos.map((p) => {
          const item = itens.find((i) => i.produtoId === p.id);
          return item ? { ...p, estoque: p.estoque - converterParaBase(item.quantidade, item.fator), ultimaVenda: agora } : p;
        });
        const clientes = dados.clientes.map((c) => c.id === clienteId && pagamento === "Fiado" ? { ...c, divida: c.divida + calculo.total, atualizadoEm: agora } : c);
        atualizar({ ...dados, produtos, clientes, vendas: [venda, ...dados.vendas], movimentos: [...movimentos, ...dados.movimentos], comandas: dados.comandas.filter((c) => c.id !== comandaId), auditoria: [audit(u, "Venda", `${numero} · ${pagamento} · R$ ${calculo.total.toFixed(2)}${calculo.desconto ? ` · desconto R$ ${calculo.desconto.toFixed(2)}` : ""}`), ...dados.auditoria] });
        return { ok: true, venda };
      },
      cancelarVenda(vendaId) {
        const u = exigirUsuario();
        if (u?.papel !== "dona") return { ok: false, erro: "O cancelamento exige o acesso da dona." };
        const venda = dados.vendas.find((v) => v.id === vendaId && v.status === "concluida");
        if (!venda) return { ok: false, erro: "Venda não encontrada." };
        const produtos = dados.produtos.map((p) => {
          const quantidade = venda.itens.filter((i) => i.produtoId === p.id).reduce((s, i) => s + converterParaBase(i.quantidade, i.fator), 0);
          return { ...p, estoque: p.estoque + quantidade };
        });
        const clientes = dados.clientes.map((c) => c.id === venda.clienteId ? { ...c, divida: Math.max(0, c.divida - venda.total) } : c);
        atualizar({ ...dados, produtos, clientes, vendas: dados.vendas.map((v) => v.id === vendaId ? { ...v, status: "cancelada" } : v), auditoria: [audit(u, "Cancelamento", `${venda.numero} cancelada e estoque estornado`), ...dados.auditoria] });
        return { ok: true };
      },
      salvarComanda(nome, itens) {
        if (!usuario || !nome.trim() || !itens.length) return { ok: false, erro: "Informe o nome e adicione produtos." };
        const comanda: Comanda = { id: id("COM"), nome: nome.trim(), itens, abertaEm: new Date().toISOString() };
        atualizar({ ...dados, comandas: [comanda, ...dados.comandas], auditoria: [audit(usuario, "Comanda", `Comanda ${nome} salva`), ...dados.auditoria] });
        return { ok: true };
      },
      removerComanda(comandaId) { atualizar({ ...dados, comandas: dados.comandas.filter((c) => c.id !== comandaId) }); },
      abrirCaixa(troco) {
        if (!usuario || troco < 0) return { ok: false, erro: "Informe um troco válido." };
        if (caixaAberto()) return { ok: false, erro: "Seu caixa já está aberto." };
        const caixa: Caixa = { id: id("CX"), operadorId: usuario.id, operadorNome: usuario.nome, abertoEm: new Date().toISOString(), trocoInicial: troco, sangrias: [], status: "aberto" };
        atualizar({ ...dados, caixas: [caixa, ...dados.caixas], auditoria: [audit(usuario, "Abertura de caixa", `Troco inicial de R$ ${troco.toFixed(2)}`), ...dados.auditoria] });
        return { ok: true };
      },
      fecharCaixa(valorContado) {
        if (!usuario || valorContado < 0) return { ok: false, erro: "Informe o valor contado." };
        const caixa = caixaAberto();
        if (!caixa) return { ok: false, erro: "Nenhum caixa aberto." };
        const vendasDinheiro = dados.vendas.filter((v) => v.operadorId === usuario.id && v.status === "concluida" && v.pagamento === "Dinheiro" && v.data >= caixa.abertoEm).reduce((s, v) => s + v.total, 0);
        const recebimentos = dados.pagamentosFiado.filter((p) => p.operadorNome === usuario.nome && p.forma === "Dinheiro" && p.data >= caixa.abertoEm).reduce((s, p) => s + p.valor, 0);
        const sangrias = caixa.sangrias.reduce((s, item) => s + item.valor, 0);
        const esperado = caixa.trocoInicial + vendasDinheiro + recebimentos - sangrias;
        atualizar({ ...dados, caixas: dados.caixas.map((c) => c.id === caixa.id ? { ...c, status: "fechado", fechadoEm: new Date().toISOString(), valorContado, diferenca: valorContado - esperado } : c), auditoria: [audit(usuario, "Fechamento de caixa", `Diferença de R$ ${(valorContado - esperado).toFixed(2)}`), ...dados.auditoria] });
        return { ok: true };
      },
      registrarSangria(valor, motivo) {
        const caixa = caixaAberto();
        if (!usuario || !caixa || valor <= 0 || !motivo.trim()) return { ok: false, erro: "Informe valor e motivo com o caixa aberto." };
        const sangria = { id: id("SAN"), valor, motivo: motivo.trim(), data: new Date().toISOString() };
        atualizar({ ...dados, caixas: dados.caixas.map((c) => c.id === caixa.id ? { ...c, sangrias: [...c.sangrias, sangria] } : c), auditoria: [audit(usuario, "Sangria", `R$ ${valor.toFixed(2)} · ${motivo}`), ...dados.auditoria] });
        return { ok: true };
      },
      adicionarProduto(produto) {
        if (!usuario || !produto.nome.trim() || produto.preco <= 0) return { ok: false, erro: "Preencha nome e preço corretamente." };
        if (dados.produtos.some((p) => p.codigo === produto.codigo)) return { ok: false, erro: "Este código de barras já está cadastrado." };
        const novo: Produto = { ...produto, id: id("PROD"), ativo: true, ultimaVenda: "" };
        atualizar({ ...dados, produtos: [novo, ...dados.produtos], auditoria: [audit(usuario, "Produto", `${novo.nome} cadastrado`), ...dados.auditoria] });
        return { ok: true };
      },
      ajustarEstoque(produtoId, saldo, motivo) {
        const produto = dados.produtos.find((p) => p.id === produtoId);
        if (!usuario || !produto || saldo < 0 || !motivo.trim()) return { ok: false, erro: "Informe o novo saldo e o motivo." };
        const movimento = { id: id("MOV"), produtoId, produtoNome: produto.nome, tipo: "ajuste" as const, quantidade: Math.abs(saldo - produto.estoque), saldoAnterior: produto.estoque, saldoApos: saldo, origem: motivo, data: new Date().toISOString(), operadorNome: usuario.nome };
        atualizar({ ...dados, produtos: dados.produtos.map((p) => p.id === produtoId ? { ...p, estoque: saldo } : p), movimentos: [movimento, ...dados.movimentos], auditoria: [audit(usuario, "Ajuste de estoque", `${produto.nome}: ${produto.estoque} → ${saldo} · ${motivo}`), ...dados.auditoria] });
        return { ok: true };
      },
      bipar(codigo, quantidade, fator, tipo) {
        const produto = dados.produtos.find((p) => p.codigo === codigo);
        if (!usuario || !produto) return { ok: false, erro: "Produto não encontrado. Cadastre-o no estoque." };
        const delta = converterParaBase(quantidade, fator) * (tipo === "entrada" ? 1 : -1);
        if (produto.estoque + delta < 0) return { ok: false, erro: "A saída deixaria o estoque negativo." };
        const saldo = produto.estoque + delta;
        const movimento = { id: id("MOV"), produtoId: produto.id, produtoNome: produto.nome, tipo, quantidade: Math.abs(delta), saldoAnterior: produto.estoque, saldoApos: saldo, origem: "Bipagem", data: new Date().toISOString(), operadorNome: usuario.nome };
        atualizar({ ...dados, produtos: dados.produtos.map((p) => p.id === produto.id ? { ...p, estoque: saldo } : p), movimentos: [movimento, ...dados.movimentos], auditoria: [audit(usuario, "Bipagem", `${produto.nome}: ${produto.estoque} → ${saldo}`), ...dados.auditoria] });
        return { ok: true };
      },
      adicionarFornecedor(novo) {
        if (!usuario || !novo.nome.trim()) return { ok: false, erro: "Informe o nome do fornecedor." };
        atualizar({ ...dados, fornecedores: [{ ...novo, id: id("FOR"), totalCompras: 0 }, ...dados.fornecedores], auditoria: [audit(usuario, "Fornecedor", `${novo.nome} cadastrado`), ...dados.auditoria] });
        return { ok: true };
      },
      registrarCompra(compra) {
        const fornecedor = dados.fornecedores.find((f) => f.id === compra.fornecedorId);
        if (!usuario || !fornecedor || !compra.itens.length) return { ok: false, erro: "Escolha o fornecedor e os produtos." };
        const total = compra.itens.reduce((s, i) => s + i.custoTotal, 0);
        if (total <= 0) return { ok: false, erro: "Informe o custo da compra." };
        const agora = new Date().toISOString();
        const compraId = id("COMPRA");
        const produtos = dados.produtos.map((p) => {
          const item = compra.itens.find((i) => i.produtoId === p.id);
          return item ? { ...p, estoque: p.estoque + converterParaBase(item.quantidade, item.fator), custo: item.custoTotal / converterParaBase(item.quantidade, item.fator) } : p;
        });
        const movimentos = compra.itens.map((item) => {
          const p = dados.produtos.find((prod) => prod.id === item.produtoId)!;
          const quantidade = converterParaBase(item.quantidade, item.fator);
          return { id: id("MOV"), produtoId: p.id, produtoNome: p.nome, tipo: "entrada" as const, quantidade, saldoAnterior: p.estoque, saldoApos: p.estoque + quantidade, origem: `Compra ${compraId}`, data: agora, operadorNome: usuario.nome };
        });
        atualizar({ ...dados, produtos, compras: [{ ...compra, id: compraId, fornecedorNome: fornecedor.nome, data: agora, total, itens: compra.itens.map((i) => ({ ...i, nome: dados.produtos.find((p) => p.id === i.produtoId)?.nome ?? "Produto" })) }, ...dados.compras], fornecedores: dados.fornecedores.map((f) => f.id === fornecedor.id ? { ...f, totalCompras: f.totalCompras + total } : f), movimentos: [...movimentos, ...dados.movimentos], auditoria: [audit(usuario, "Compra", `${fornecedor.nome} · R$ ${total.toFixed(2)}`), ...dados.auditoria] });
        return { ok: true };
      },
      adicionarLancamento(lancamento) {
        if (!usuario || usuario.papel !== "dona" || !lancamento.descricao.trim() || lancamento.valor <= 0) return { ok: false, erro: "Preencha descrição e valor." };
        atualizar({ ...dados, lancamentos: [{ ...lancamento, id: id("LAN"), status: "aberto" }, ...dados.lancamentos], auditoria: [audit(usuario, "Financeiro", `${lancamento.descricao} · R$ ${lancamento.valor.toFixed(2)}`), ...dados.auditoria] });
        return { ok: true };
      },
      quitarLancamento(idLancamento, forma) {
        if (!usuario || usuario.papel !== "dona") return;
        atualizar({ ...dados, lancamentos: dados.lancamentos.map((l) => l.id === idLancamento ? { ...l, status: "pago", dataPagamento: new Date().toISOString(), forma } : l), auditoria: [audit(usuario, "Pagamento", `Lançamento ${idLancamento} quitado via ${forma}`), ...dados.auditoria] });
      },
      receberFiado(clienteId, valor, forma) {
        const cliente = dados.clientes.find((c) => c.id === clienteId);
        if (!usuario || !cliente || valor <= 0 || valor > cliente.divida) return { ok: false, erro: "O valor deve ser maior que zero e não passar da dívida." };
        const pagamento = { id: id("PG"), clienteId, valor, data: new Date().toISOString(), forma, operadorNome: usuario.nome };
        atualizar({ ...dados, clientes: dados.clientes.map((c) => c.id === clienteId ? { ...c, divida: c.divida - valor, atualizadoEm: pagamento.data } : c), pagamentosFiado: [pagamento, ...dados.pagamentosFiado], auditoria: [audit(usuario, "Fiado recebido", `${cliente.nome} · R$ ${valor.toFixed(2)} via ${forma}`), ...dados.auditoria] });
        return { ok: true };
      },
      adicionarUsuario(novo) {
        if (usuario?.papel !== "dona") return { ok: false, erro: "Apenas a dona cadastra funcionários." };
        if (!novo.nome.trim() || !/^\S+@\S+\.\S+$/.test(novo.email)) return { ok: false, erro: "Informe nome e e-mail válidos." };
        if (estado.usuarios.some((u) => u.email.toLowerCase() === novo.email.toLowerCase())) return { ok: false, erro: "Este e-mail já está cadastrado." };
        const novoUsuario: Usuario = { ...novo, id: id("USER"), ativo: true, ultimoAcesso: "" };
        setEstado((atual) => ({ ...atual, usuarios: [...atual.usuarios, novoUsuario] }));
        return { ok: true };
      },
      alternarUsuario(idUsuario) {
        if (usuario?.papel !== "dona" || idUsuario === usuario.id) return;
        setEstado((atual) => ({ ...atual, usuarios: atual.usuarios.map((u) => u.id === idUsuario ? { ...u, ativo: !u.ativo } : u) }));
      },
      restaurarDemonstracao() {
        if (usuario?.papel !== "dona") return;
        setEstado(criarEstadoInicial());
        toast.success("Dados de demonstração restaurados.");
      },
    };
  }, [estado, dados, usuario, lojaAtual, online, carregando]);

  return <StoreContext.Provider value={valor}>{children}</StoreContext.Provider>;
}

export function useApp() {
  const contexto = useContext(StoreContext);
  if (!contexto) throw new Error("useApp precisa estar dentro de AppProvider");
  return contexto;
}

export function useCaixaAtual() {
  const { dados, usuario } = useApp();
  return dados.caixas.find((c) => c.operadorId === usuario?.id && c.status === "aberto");
}

export function useResumoCaixa(caixa?: Caixa) {
  const { dados, usuario } = useApp();
  if (!caixa || !usuario) return { Dinheiro: 0, PIX: 0, Crédito: 0, Débito: 0, Fiado: 0, sangrias: 0, esperado: caixa?.trocoInicial ?? 0 };
  const valores = { Dinheiro: 0, PIX: 0, Crédito: 0, Débito: 0, Fiado: 0 };
  for (const venda of dados.vendas.filter((v) => v.operadorId === usuario.id && v.status === "concluida" && v.data >= caixa.abertoEm)) valores[venda.pagamento] += venda.total;
  const sangrias = caixa.sangrias.reduce((s, item) => s + item.valor, 0);
  return { ...valores, sangrias, esperado: caixa.trocoInicial + valores.Dinheiro - sangrias };
}

export { criarDadosDemo, firebaseConfigurado };

import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Banknote, Check, Plus, ReceiptText, Settings2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, Field, Input, Modal, PageHeader, Select, StatCard } from "@/components/app/ui";
import { criarHead } from "@/lib/meta";
import { dataCurta, hojeISO, horaCurta, moeda, totalRecebido, totalSaidas, type Pagamento } from "@/lib/domain";
import { useApp, usePeriodo } from "@/lib/store";
import { ConfiguracaoPdv } from "@/components/app/ConfiguracaoPdv";
import { SeletorPeriodo, useSeletorPeriodo } from "@/components/app/Periodo";

export const Route = createFileRoute("/financeiro")({ head: () => criarHead("Financeiro", "Entradas, saídas, taxas, fornecedores e contas a pagar e receber."), component: Financeiro });

const CAMPOS = ["vendas", "pagamentosFiado", "compras", "lancamentos"] as const;
type Linha = { id: string; data: string; descricao: string; categoria: string; forma: string; entrada: number; saida: number };

function Financeiro() {
  const { adicionarLancamento, quitarLancamento } = useApp();
  const seletor = useSeletorPeriodo();
  const { dados, carregando, atualizar } = usePeriodo(seletor.intervalo, CAMPOS);
  const [configurando, setConfigurando] = useState(false);
  const [aba, setAba] = useState<"extrato" | "pagar" | "receber">("extrato");
  const [modal, setModal] = useState(false);
  const [quitar, setQuitar] = useState<string | null>(null);
  const [forma, setForma] = useState<Exclude<Pagamento, "Fiado">>("PIX");
  const [form, setForm] = useState({ tipo: "pagar" as "pagar" | "receber", descricao: "", categoria: "Despesas operacionais", valor: "", vencimento: hojeISO() });
  const recebido = totalRecebido(dados);
  const saidas = totalSaidas(dados);
  const taxas = dados.vendas.filter((v) => v.status === "concluida").reduce((s, v) => s + v.taxa, 0);
  const linhas: Linha[] = [
    ...dados.vendas.filter((v) => v.status === "concluida").map((v): Linha => ({ id: v.id, data: v.data, descricao: `${v.numero} · ${v.operadorNome}`, categoria: v.pagamento === "Fiado" ? "Venda no fiado" : "Venda PDV", forma: v.pagamento, entrada: v.pagamento === "Fiado" ? 0 : v.total, saida: 0 })),
    ...dados.compras.filter((c) => c.status === "paga").map((c): Linha => ({ id: c.id, data: c.data, descricao: c.fornecedorNome, categoria: "Compra de mercadorias", forma: c.pagamento, entrada: 0, saida: c.total })),
    ...dados.lancamentos.filter((l) => l.status === "pago" && l.dataPagamento).map((l): Linha => ({ id: l.id, data: l.dataPagamento!, descricao: l.descricao, categoria: l.categoria, forma: l.forma ?? "—", entrada: l.tipo === "receber" ? l.valor : 0, saida: l.tipo === "pagar" ? l.valor : 0 })),
    ...dados.pagamentosFiado.map((p): Linha => ({ id: p.id, data: p.data, descricao: dados.clientes.find((c) => c.id === p.clienteId)?.nome ?? "Cliente", categoria: "Recebimento de fiado", forma: p.forma, entrada: p.valor, saida: 0 })),
  ].sort((a, b) => b.data.localeCompare(a.data));
  const contas = dados.lancamentos.filter((l) => l.tipo === aba);

  return <>
    <PageHeader eyebrow="Dinheiro da empresa" title="Financeiro" description="Cada entrada e saída com origem, pagamento, vencimento e responsável." action={<><SeletorPeriodo seletor={seletor} carregando={carregando} atualizar={atualizar} /><Button variant="secondary" onClick={() => setConfigurando(true)}><Settings2 className="size-4" />Taxas e segurança</Button><Button onClick={() => setModal(true)}><Plus className="size-4" />Novo lançamento</Button></>} />
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><StatCard label="Entradas" value={moeda(recebido)} detail="Vendas, fiado e outras receitas" icon={<ArrowUpRight className="size-5" />} tone="green" /><StatCard label="Saídas" value={moeda(saidas)} detail="Compras e despesas pagas" icon={<ArrowDownLeft className="size-5" />} tone="red" /><StatCard label="Saldo" value={moeda(recebido - saidas)} detail="Entradas menos saídas realizadas" icon={<Wallet className="size-5" />} tone="blue" /><StatCard label="Taxas da maquininha" value={moeda(taxas)} detail="Já descontadas do lucro" icon={<Banknote className="size-5" />} /></div>
    <div className="mt-6 flex gap-2 border-b">{(["extrato", "pagar", "receber"] as const).map((item) => <button key={item} onClick={() => setAba(item)} className={`min-h-12 px-4 text-sm font-bold capitalize ${aba === item ? "border-b-2 border-primary text-primary" : "text-muted-foreground"}`}>{item === "extrato" ? "Extrato" : item === "pagar" ? `Contas a pagar (${dados.lancamentos.filter((l) => l.tipo === "pagar" && l.status === "aberto").length})` : "Contas a receber"}</button>)}</div>
    {aba === "extrato" ? <Card className="mt-4 overflow-hidden"><div className="hidden grid-cols-[100px_minmax(0,2fr)_1fr_100px_120px] gap-4 border-b bg-secondary/35 px-5 py-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground md:grid"><span>Data</span><span>Descrição</span><span>Categoria</span><span>Forma</span><span className="text-right">Valor</span></div><div className="divide-y">{linhas.map((l) => <div key={`${l.categoria}-${l.id}`} className="grid gap-2 p-4 md:grid-cols-[100px_minmax(0,2fr)_1fr_100px_120px] md:items-center md:gap-4 md:px-5"><p className="text-xs text-muted-foreground">{dataCurta(l.data)} <span className="hidden md:inline">· {horaCurta(l.data)}</span></p><p className="truncate text-sm font-bold">{l.descricao}</p><p className="text-xs text-muted-foreground">{l.categoria}</p><Badge className="w-fit">{l.forma}</Badge><p className={`text-sm font-extrabold md:text-right ${l.entrada ? "text-success" : "text-destructive"}`}>{l.entrada ? "+" : "−"}{moeda(l.entrada || l.saida)}</p></div>)}{!linhas.length && <p className="py-10 text-center text-sm text-muted-foreground">{carregando ? "Consultando o período…" : "Nenhuma movimentação neste período."}</p>}</div></Card> : <div className="mt-4 grid gap-3">{contas.map((l) => <Card key={l.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-bold">{l.descricao}</p><Badge tone={l.status === "pago" ? "success" : "warning"}>{l.status === "pago" ? "Pago" : "Em aberto"}</Badge></div><p className="mt-1 text-xs text-muted-foreground">{l.categoria} · Vencimento {new Date(`${l.vencimento}T12:00:00`).toLocaleDateString("pt-BR")}</p></div><strong className="text-xl">{moeda(l.valor)}</strong>{l.status === "aberto" && <Button size="sm" onClick={() => setQuitar(l.id)}><Check className="size-4" />{l.tipo === "pagar" ? "Pagar" : "Receber"}</Button>}</Card>)}</div>}

    {configurando && <ConfiguracaoPdv onClose={() => setConfigurando(false)} />}
    <Modal open={modal} onClose={() => setModal(false)} title="Novo lançamento"><div className="space-y-4"><Field label="Tipo"><div className="grid grid-cols-2 gap-2"><button onClick={() => setForm({ ...form, tipo: "pagar" })} className={`min-h-12 rounded-xl text-sm font-bold ${form.tipo === "pagar" ? "bg-destructive text-destructive-foreground" : "bg-secondary"}`}>Conta a pagar</button><button onClick={() => setForm({ ...form, tipo: "receber" })} className={`min-h-12 rounded-xl text-sm font-bold ${form.tipo === "receber" ? "bg-success text-success-foreground" : "bg-secondary"}`}>Conta a receber</button></div></Field><Field label="Descrição"><Input value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} placeholder="Ex.: Conta de água" /></Field><Field label="Categoria"><Select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}><option>Despesas operacionais</option><option>Contas da loja</option><option>Funcionários</option><option>Outras receitas</option></Select></Field><div className="grid grid-cols-2 gap-3"><Field label="Valor (R$)"><Input type="number" min="0.01" step="0.01" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} /></Field><Field label="Vencimento"><Input type="date" value={form.vencimento} onChange={(e) => setForm({ ...form, vencimento: e.target.value })} /></Field></div><Button size="lg" className="w-full" onClick={async () => { const r = await adicionarLancamento({ ...form, valor: Number(form.valor) }); if (!r.ok) toast.error(r.erro); else { toast.success("Lançamento criado."); setModal(false); setForm({ ...form, descricao: "", valor: "" }); } }}>Salvar lançamento</Button></div></Modal>
    <Modal open={quitar !== null} onClose={() => setQuitar(null)} title="Confirmar quitação"><div className="space-y-4"><Field label="Forma de pagamento"><Select value={forma} onChange={(e) => setForma(e.target.value as Exclude<Pagamento, "Fiado">)}><option>PIX</option><option>Dinheiro</option><option>Débito</option><option>Crédito</option></Select></Field><Button size="lg" className="w-full" onClick={async () => { if (!quitar) return; const r = await quitarLancamento(quitar, forma); if (!r.ok) { toast.error(r.erro); return; } toast.success("Pagamento registrado no extrato."); setQuitar(null); }}><ReceiptText className="size-5" />Confirmar</Button></div></Modal>
  </>;
}

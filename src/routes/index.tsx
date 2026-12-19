import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, Banknote, CircleDollarSign, Clock3, CreditCard, Package, Plus, ScanBarcode, ShoppingCart, TrendingUp, WalletCards } from "lucide-react";
import { Badge, Button, Card, PageHeader, Progress, StatCard } from "@/components/app/ui";
import { criarHead } from "@/lib/meta";
import { filtrarPeriodo, horaCurta, intervaloPeriodo, lucroEstimado, moeda, totalSaidas } from "@/lib/domain";
import { useApp, useCaixaAtual, useResumoCaixa } from "@/lib/store";

export const Route = createFileRoute("/")({
  head: () => criarHead("Visão geral", "Resumo completo das vendas, caixa, estoque e clientes da Km Long Beer."),
  component: VisaoGeral,
});

function VisaoGeral() {
  const { dados: todos, usuario } = useApp();
  const dados = filtrarPeriodo(todos, intervaloPeriodo("hoje"));
  const caixa = useCaixaAtual();
  const resumo = useResumoCaixa(caixa);
  const vendas = dados.vendas.filter((v) => v.status === "concluida");
  const faturamento = vendas.reduce((s, v) => s + v.total, 0);
  const recebido = vendas.filter((v) => v.pagamento !== "Fiado").reduce((s, v) => s + v.total, 0) + dados.pagamentosFiado.reduce((s, p) => s + p.valor, 0);
  const lucroVendas = vendas.reduce((s, v) => s + v.lucro, 0);
  const fiado = dados.clientes.reduce((s, c) => s + c.divida, 0);
  const alertas = dados.produtos.filter((p) => p.estoque <= p.estoqueMinimo);
  const validades = dados.produtos.filter((p) => p.validade && new Date(`${p.validade}T23:59:59`).getTime() - Date.now() < 1000 * 60 * 60 * 24 * 45);
  const ranking = dados.produtos.map((p) => ({ ...p, vendidos: vendas.flatMap((v) => v.itens).filter((i) => i.produtoId === p.id).reduce((s, i) => s + i.quantidade * i.fator, 0) })).sort((a, b) => b.vendidos - a.vendidos).slice(0, 5);
  const maxVendidos = Math.max(1, ...ranking.map((p) => p.vendidos));
  const porHora = [14, 15, 16, 17, 18, 19].map((hora) => ({ hora, total: vendas.filter((v) => new Date(v.data).getHours() === hora).reduce((s, v) => s + v.total, 0) }));
  const maxHora = Math.max(1, ...porHora.map((h) => h.total));

  return <>
    <PageHeader eyebrow={new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "long" }).format(new Date())} title={`Olá, ${usuario?.nome}`} description="Aqui está o pulso da sua adega hoje. Venda, reponha e acompanhe sem procurar em várias telas." action={<><Link to="/bipagem"><Button variant="secondary"><ScanBarcode className="size-4" />Bipar produto</Button></Link><Link to="/pdv"><Button size="lg"><ShoppingCart className="size-5" />Nova venda</Button></Link></>} />
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <StatCard label="Vendas de hoje" value={moeda(faturamento)} detail={`${vendas.length} vendas concluídas`} icon={<TrendingUp className="size-5" />} />
      <StatCard label="Recebido" value={moeda(recebido)} detail="Dinheiro, PIX, cartões e fiado pago" icon={<Banknote className="size-5" />} tone="green" />
      {usuario?.papel === "dona" ? <StatCard label="Lucro das vendas" value={moeda(lucroVendas)} detail="Depois dos custos e taxas dos cartões" icon={<CircleDollarSign className="size-5" />} tone="blue" /> : <StatCard label="Seu caixa" value={caixa ? "Aberto" : "Fechado"} detail={caixa ? `Desde ${horaCurta(caixa.abertoEm)}` : "Abra o caixa para começar"} icon={<WalletCards className="size-5" />} tone="blue" />}
      <StatCard label="Fiado em aberto" value={moeda(fiado)} detail={`${dados.clientes.filter((c) => c.divida > 0).length} clientes com valores a receber`} icon={<WalletCards className="size-5" />} tone="red" />
    </div>

    <div className="mt-5 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
      <Card className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-wider text-primary">Movimento de hoje</p><h2 className="mt-1 text-2xl font-semibold uppercase">Vendas por horário</h2></div><Badge tone="success">Ao vivo</Badge></div>
        <div className="mt-8 flex h-52 items-end gap-3 sm:gap-5">
          {porHora.map((item) => <div key={item.hora} className="flex h-full flex-1 flex-col justify-end gap-2 text-center"><p className="truncate text-[10px] font-bold text-muted-foreground">{item.total ? moeda(item.total) : "—"}</p><div className="relative mx-auto w-full max-w-14 flex-1 rounded-t-lg bg-secondary/60"><div className="absolute inset-x-0 bottom-0 min-h-1 rounded-t-lg bg-linear-to-t from-primary/60 to-primary transition-all" style={{ height: `${Math.max(3, item.total / maxHora * 100)}%` }} /></div><p className="text-xs font-bold text-muted-foreground">{item.hora}h</p></div>)}
        </div>
      </Card>
      <Card className="p-5 sm:p-6">
        <div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-primary">Turno atual</p><h2 className="mt-1 text-2xl font-semibold uppercase">Meu caixa</h2></div><Badge tone={caixa ? "success" : "neutral"}>{caixa ? "Aberto" : "Fechado"}</Badge></div>
        {caixa ? <><div className="mt-5 grid grid-cols-2 gap-3">
          {([["Dinheiro", resumo.Dinheiro], ["PIX", resumo.PIX], ["Crédito", resumo.Crédito], ["Débito", resumo.Débito]] as const).map(([nome, valor]) => <div key={nome} className="rounded-xl bg-secondary/70 p-3"><p className="text-[11px] text-muted-foreground">{nome}</p><p className="mt-1 text-lg font-extrabold">{moeda(valor)}</p></div>)}
        </div><div className="mt-4 flex items-center justify-between border-t pt-4 text-sm"><span className="text-muted-foreground">Dinheiro esperado + troco</span><strong>{moeda(resumo.esperado)}</strong></div><Link to="/pdv" className="mt-4 flex items-center justify-center gap-2 text-xs font-bold text-primary hover:underline">Conferir ou fechar caixa <ArrowRight className="size-3" /></Link></> : <div className="py-10 text-center"><Clock3 className="mx-auto size-8 text-muted-foreground" /><p className="mt-3 text-sm text-muted-foreground">Abra seu caixa no PDV para iniciar as vendas.</p><Link to="/pdv" className="mt-4 inline-flex rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground">Abrir caixa</Link></div>}
      </Card>
    </div>

    <div className="mt-5 grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
      <Card className="p-5 sm:p-6 xl:col-span-1">
        <div className="flex items-center justify-between"><h2 className="text-2xl font-semibold uppercase">Mais vendidos</h2><Package className="size-5 text-primary" /></div>
        <div className="mt-5 space-y-4">{ranking.map((p, index) => <div key={p.id}><div className="mb-2 flex items-center gap-3 text-sm"><span className="font-display text-lg font-bold text-primary">{String(index + 1).padStart(2, "0")}</span><span className="min-w-0 flex-1 truncate font-semibold">{p.nome}</span><span className="shrink-0 text-xs text-muted-foreground">{p.vendidos} un.</span></div><Progress value={p.vendidos / maxVendidos * 100} /></div>)}</div>
      </Card>
      <Card className="p-5 sm:p-6">
        <div className="flex items-center justify-between"><h2 className="text-2xl font-semibold uppercase">Precisa de atenção</h2><AlertTriangle className="size-5 text-warning" /></div>
        <div className="mt-4 space-y-2">{[...alertas.map((p) => ({ id: p.id, nome: p.nome, texto: `${p.estoque} ${p.unidadeBase}(s) em estoque`, tipo: "Estoque baixo" })), ...validades.map((p) => ({ id: `val-${p.id}`, nome: p.nome, texto: `Validade ${new Date(`${p.validade}T12:00:00`).toLocaleDateString("pt-BR")}`, tipo: "Validade próxima" }))].slice(0, 5).map((item) => <Link to="/estoque" key={item.id} className="flex items-center gap-3 rounded-xl bg-secondary/50 p-3 hover:bg-secondary"><div className="rounded-lg bg-warning/10 p-2 text-warning"><AlertTriangle className="size-4" /></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{item.nome}</p><p className="text-[11px] text-muted-foreground">{item.texto}</p></div><Badge tone="warning">{item.tipo}</Badge></Link>)}{!alertas.length && !validades.length && <p className="py-8 text-center text-sm text-muted-foreground">Tudo sob controle por aqui.</p>}</div>
      </Card>
      <Card className="p-5 sm:p-6 lg:col-span-2 xl:col-span-1">
        <div className="flex items-center justify-between"><h2 className="text-2xl font-semibold uppercase">Últimas vendas</h2><CreditCard className="size-5 text-primary" /></div>
        <div className="mt-4 space-y-1">{vendas.slice(0, 5).map((v) => <div key={v.id} className="flex items-center gap-3 border-b border-border/60 py-3 last:border-0"><div className="min-w-0 flex-1"><p className="text-sm font-bold">{v.numero}</p><p className="text-[11px] text-muted-foreground">{horaCurta(v.data)} · {v.operadorNome} · {v.pagamento}</p></div><p className="font-extrabold">{moeda(v.total)}</p></div>)}</div>
      </Card>
    </div>

    {usuario?.papel === "dona" && <Card className="mt-5 flex flex-col gap-4 border-primary/20 bg-primary/5 p-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-primary">Resultado de hoje depois das despesas</p><p className="mt-1 text-sm text-muted-foreground">Lucro das vendas menos despesas pagas (custos já descontados): <strong className="text-foreground">{moeda(lucroEstimado(dados))}</strong> · Saídas: {moeda(totalSaidas(dados))}</p></div><Link to="/relatorio"><Button variant="outline">Ver relatório completo<ArrowRight className="size-4" /></Button></Link></Card>}
  </>;
}

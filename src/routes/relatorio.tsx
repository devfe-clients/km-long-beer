import { createFileRoute } from "@tanstack/react-router";
import { BarChart3, Download, PackageX, Percent, Receipt, TrendingUp, Trophy, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, PageHeader, Progress, StatCard } from "@/components/app/ui";
import { criarHead } from "@/lib/meta";
import { analisarVendas, dataCurta, hojeISO, horaCurta, moeda, montarCsv } from "@/lib/domain";
import { usePeriodo } from "@/lib/store";
import { SeletorPeriodo, useSeletorPeriodo } from "@/components/app/Periodo";

export const Route = createFileRoute("/relatorio")({ head: () => criarHead("Relatórios", "Vendas, lucro, formas de pagamento e ranking de produtos da adega."), component: Relatorio });

function Relatorio() {
  const seletor = useSeletorPeriodo();
  const { dados, carregando, atualizar } = usePeriodo(seletor.intervalo, ["vendas"]);
  const vendas = dados.vendas.filter((v) => v.status === "concluida");
  const total = vendas.reduce((s, v) => s + v.total, 0);
  const taxas = vendas.reduce((s, v) => s + v.taxa, 0);
  const lucro = vendas.reduce((s, v) => s + v.lucro, 0);
  const ticket = vendas.length ? total / vendas.length : 0;
  const itens = vendas.flatMap((v) => v.itens);
  const ranking = dados.produtos.map((p) => {
    const vendidos = itens.filter((i) => i.produtoId === p.id);
    const quantidade = vendidos.reduce((s, i) => s + i.quantidade * i.fator, 0);
    const receita = vendidos.reduce((s, i) => s + i.quantidade * i.precoUnitario, 0);
    const lucroItem = vendas.reduce((sum, v) => { const receitaProduto = v.itens.filter((i) => i.produtoId === p.id).reduce((s, i) => s + i.quantidade * i.precoUnitario, 0); const custoProduto = v.itens.filter((i) => i.produtoId === p.id).reduce((s, i) => s + i.quantidade * i.fator * i.custoUnitario, 0); return sum + (v.subtotal ? receitaProduto / v.subtotal * v.liquido : 0) - custoProduto; }, 0);
    return { ...p, quantidade, receita, lucroItem, parado: !vendidos.length };
  });
  const maisVendidos = [...ranking].sort((a, b) => b.quantidade - a.quantidade).slice(0, 6);
  const maisLucro = [...ranking].sort((a, b) => b.lucroItem - a.lucroItem).slice(0, 5);
  const parados = ranking.filter((p) => p.parado);
  const maxQtd = Math.max(1, ...maisVendidos.map((p) => p.quantidade));
  const analise = analisarVendas(vendas);
  const maxTicket = Math.max(1, ...analise.porOperador.map((o) => o.ticket), ...analise.porTurno.map((t) => t.ticket));

  function exportar() {
    const csv = montarCsv([["Venda", "Data", "Operador", "Pagamento", "Subtotal", "Desconto", "Taxa", "Total", "Lucro"], ...vendas.map((v) => [v.numero, v.data, v.operadorNome, v.pagamento, v.subtotal, v.desconto, v.taxa, v.total, v.lucro])]);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `km-long-beer-vendas-${hojeISO()}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30_000);
    toast.success("Relatório CSV exportado.");
  }

  return <>
    <PageHeader eyebrow="Decisões com números" title="Relatórios" description="O que mais vende, o que dá lucro e o que está parado no estoque." action={<><SeletorPeriodo seletor={seletor} carregando={carregando} atualizar={atualizar} /><Button variant="secondary" disabled={carregando} onClick={exportar}><Download className="size-4" />Exportar CSV</Button></>} />
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><StatCard label="Faturamento" value={moeda(total)} detail={carregando ? "Consultando o período…" : `${vendas.length} vendas no período`} icon={<BarChart3 className="size-5" />} /><StatCard label="Lucro bruto" value={moeda(lucro)} detail="Após custo dos produtos e taxas" icon={<TrendingUp className="size-5" />} tone="green" /><StatCard label="Ticket médio" value={moeda(ticket)} detail="Média por venda concluída" icon={<Trophy className="size-5" />} tone="blue" /><StatCard label="Taxas da maquininha" value={moeda(taxas)} detail="Custo das maquininhas no período" icon={<BarChart3 className="size-5" />} tone="red" /></div>
    <div className="mt-5 grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
      <Card className="p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-primary">Ranking</p><h2 className="mt-1 text-2xl font-semibold uppercase">Produtos mais vendidos</h2></div><Trophy className="size-6 text-primary" /></div><div className="mt-6 space-y-5">{maisVendidos.map((p, index) => <div key={p.id}><div className="mb-2 flex items-center gap-3"><span className="w-6 font-display text-xl font-bold text-primary">{index + 1}º</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{p.nome}</p><p className="text-[10px] text-muted-foreground">{moeda(p.receita)} em vendas</p></div><span className="text-sm font-extrabold">{p.quantidade} un.</span></div><Progress value={p.quantidade / maxQtd * 100} /></div>)}</div></Card>
      <Card className="p-5 sm:p-6"><h2 className="text-2xl font-semibold uppercase">Formas de pagamento</h2><div className="mt-5 space-y-3">{analise.pagamentos.map((p) => <div key={p.forma} className="rounded-xl bg-secondary/50 p-4"><div className="flex items-center gap-3"><span className="flex-1 text-sm font-bold">{p.forma}</span><span className="text-xs text-muted-foreground">{p.vendas} {p.vendas === 1 ? "venda" : "vendas"} · {p.percentual.toFixed(0)}%</span><strong>{moeda(p.total)}</strong></div><Progress className="mt-3" value={p.percentual} /></div>)}</div><div className="mt-5 rounded-2xl border border-primary/20 bg-primary/5 p-4"><p className="text-xs text-muted-foreground">Margem sobre o faturamento</p><p className="mt-1 text-3xl font-extrabold text-primary">{total ? (lucro / total * 100).toFixed(1) : "0,0"}%</p></div></Card>
    </div>
    <div className="mt-5 grid gap-3 sm:grid-cols-2"><StatCard label="Vendas concluídas" value={String(analise.vendas)} detail="Canceladas não entram" icon={<Receipt className="size-5" />} /><StatCard label="Descontos concedidos" value={moeda(analise.descontoTotal)} detail={`${analise.vendasComDesconto} vendas · ${analise.percentualDesconto.toFixed(1)}% do bruto`} icon={<Percent className="size-5" />} tone="red" /></div>
    <div className="mt-5 grid gap-5 lg:grid-cols-2">
      <Card className="p-5 sm:p-6"><div className="flex items-center justify-between"><h2 className="text-2xl font-semibold uppercase">Ticket médio por operador</h2><Users className="size-5 text-primary" /></div><div className="mt-4 space-y-4">{analise.porOperador.map((o) => <div key={o.chave}><div className="mb-2 flex items-center gap-3 text-sm"><span className="min-w-0 flex-1 truncate font-bold">{o.operador}</span><span className="text-xs text-muted-foreground">{o.vendas} vendas · descontos {moeda(o.desconto)}</span><strong>{moeda(o.ticket)}</strong></div><Progress value={o.ticket / maxTicket * 100} /></div>)}{!analise.porOperador.length && <p className="py-6 text-center text-sm text-muted-foreground">Sem vendas no período.</p>}</div></Card>
      <Card className="p-5 sm:p-6"><div className="flex items-center justify-between"><h2 className="text-2xl font-semibold uppercase">Ticket médio por turno</h2><Receipt className="size-5 text-primary" /></div><div className="scrollbar-subtle mt-4 max-h-72 space-y-4 overflow-y-auto pr-1">{analise.porTurno.map((t) => <div key={t.chave}><div className="mb-2 flex items-center gap-3 text-sm"><span className="min-w-0 flex-1 truncate font-bold">{t.operador} · {t.semTurno ? "vendas sem turno registrado" : `${dataCurta(t.inicio)} ${horaCurta(t.inicio)}`}</span><span className="text-xs text-muted-foreground">{t.vendas} vendas</span><strong>{moeda(t.ticket)}</strong></div><Progress value={t.ticket / maxTicket * 100} /></div>)}{!analise.porTurno.length && <p className="py-6 text-center text-sm text-muted-foreground">Sem vendas no período.</p>}</div></Card>
    </div>
    <div className="mt-5 grid gap-5 lg:grid-cols-2"><Card className="p-5 sm:p-6"><h2 className="text-2xl font-semibold uppercase">Que mais dão lucro</h2><div className="mt-4 divide-y">{maisLucro.map((p, i) => <div key={p.id} className="flex items-center gap-3 py-3"><Badge tone="gold">{i + 1}º</Badge><span className="min-w-0 flex-1 truncate text-sm font-bold">{p.nome}</span><strong className="text-success">{moeda(p.lucroItem)}</strong></div>)}</div></Card><Card className="p-5 sm:p-6"><div className="flex items-center justify-between"><h2 className="text-2xl font-semibold uppercase">Produtos parados</h2><PackageX className="size-5 text-warning" /></div><p className="mt-1 text-xs text-muted-foreground">Sem vendas no período selecionado.</p><div className="mt-4 space-y-2">{parados.map((p) => <div key={p.id} className="flex items-center gap-3 rounded-xl bg-secondary/50 p-3"><span className="min-w-0 flex-1 truncate text-sm font-bold">{p.nome}</span><span className="text-xs text-muted-foreground">{p.estoque} em estoque</span></div>)}{!parados.length && <p className="py-8 text-center text-sm text-muted-foreground">Todos os produtos venderam no período.</p>}</div></Card></div>
  </>;
}

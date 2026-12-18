import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { BarChart3, Download, PackageX, TrendingUp, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, PageHeader, Progress, Select, StatCard } from "@/components/app/ui";
import { criarHead } from "@/lib/meta";
import { hojeISO, moeda, type ItemVenda } from "@/lib/domain";
import { useApp } from "@/lib/store";

export const Route = createFileRoute("/relatorio")({ head: () => criarHead("Relatórios", "Vendas, lucro, formas de pagamento e ranking de produtos da adega."), component: Relatorio });

function Relatorio() {
  const { dados } = useApp();
  const [periodo, setPeriodo] = useState("hoje");
  const limite = periodo === "hoje" ? hojeISO() : periodo === "7" ? new Date(Date.now() - 7 * 86400000).toISOString() : periodo === "30" ? new Date(Date.now() - 30 * 86400000).toISOString() : "";
  const vendas = dados.vendas.filter((v) => v.status === "concluida" && v.data >= limite);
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
  const pagamentos = (["Dinheiro", "PIX", "Crédito", "Débito", "Fiado"] as const).map((p) => ({ nome: p, total: vendas.filter((v) => v.pagamento === p).reduce((s, v) => s + v.total, 0) }));

  function exportar() {
    const linhas = [["Venda", "Data", "Operador", "Pagamento", "Subtotal", "Desconto", "Taxa", "Total", "Lucro"], ...vendas.map((v) => [v.numero, v.data, v.operadorNome, v.pagamento, v.subtotal, v.desconto, v.taxa, v.total, v.lucro])];
    const csv = `\uFEFF${linhas.map((l) => l.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(";")).join("\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `km-long-beer-vendas-${hojeISO()}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30_000);
    toast.success("Relatório CSV exportado.");
  }

  return <>
    <PageHeader eyebrow="Decisões com números" title="Relatórios" description="O que mais vende, o que dá lucro e o que está parado no estoque." action={<><Select value={periodo} onChange={(e) => setPeriodo(e.target.value)} className="w-40" aria-label="Período do relatório"><option value="hoje">Hoje</option><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option><option value="">Todo o período</option></Select><Button variant="secondary" onClick={exportar}><Download className="size-4" />Exportar CSV</Button></>} />
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><StatCard label="Faturamento" value={moeda(total)} detail={`${vendas.length} vendas no período`} icon={<BarChart3 className="size-5" />} /><StatCard label="Lucro bruto" value={moeda(lucro)} detail="Após custo dos produtos e taxas" icon={<TrendingUp className="size-5" />} tone="green" /><StatCard label="Ticket médio" value={moeda(ticket)} detail="Média por venda concluída" icon={<Trophy className="size-5" />} tone="blue" /><StatCard label="Taxas de cartão" value={moeda(taxas)} detail="Custo das maquininhas no período" icon={<BarChart3 className="size-5" />} tone="red" /></div>
    <div className="mt-5 grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
      <Card className="p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-primary">Ranking</p><h2 className="mt-1 text-2xl font-semibold uppercase">Produtos mais vendidos</h2></div><Trophy className="size-6 text-primary" /></div><div className="mt-6 space-y-5">{maisVendidos.map((p, index) => <div key={p.id}><div className="mb-2 flex items-center gap-3"><span className="w-6 font-display text-xl font-bold text-primary">{index + 1}º</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{p.nome}</p><p className="text-[10px] text-muted-foreground">{moeda(p.receita)} em vendas</p></div><span className="text-sm font-extrabold">{p.quantidade} un.</span></div><Progress value={p.quantidade / maxQtd * 100} /></div>)}</div></Card>
      <Card className="p-5 sm:p-6"><h2 className="text-2xl font-semibold uppercase">Por pagamento</h2><div className="mt-5 space-y-3">{pagamentos.map((p) => <div key={p.nome} className="flex items-center gap-3 rounded-xl bg-secondary/50 p-4"><span className="flex-1 text-sm font-bold">{p.nome}</span><span className="text-sm text-muted-foreground">{total ? (p.total / total * 100).toFixed(0) : 0}%</span><strong>{moeda(p.total)}</strong></div>)}</div><div className="mt-5 rounded-2xl border border-primary/20 bg-primary/5 p-4"><p className="text-xs text-muted-foreground">Margem sobre o faturamento</p><p className="mt-1 text-3xl font-extrabold text-primary">{total ? (lucro / total * 100).toFixed(1) : "0,0"}%</p></div></Card>
    </div>
    <div className="mt-5 grid gap-5 lg:grid-cols-2"><Card className="p-5 sm:p-6"><h2 className="text-2xl font-semibold uppercase">Que mais dão lucro</h2><div className="mt-4 divide-y">{maisLucro.map((p, i) => <div key={p.id} className="flex items-center gap-3 py-3"><Badge tone="gold">{i + 1}º</Badge><span className="min-w-0 flex-1 truncate text-sm font-bold">{p.nome}</span><strong className="text-success">{moeda(p.lucroItem)}</strong></div>)}</div></Card><Card className="p-5 sm:p-6"><div className="flex items-center justify-between"><h2 className="text-2xl font-semibold uppercase">Produtos parados</h2><PackageX className="size-5 text-warning" /></div><p className="mt-1 text-xs text-muted-foreground">Sem vendas no período selecionado.</p><div className="mt-4 space-y-2">{parados.map((p) => <div key={p.id} className="flex items-center gap-3 rounded-xl bg-secondary/50 p-3"><span className="min-w-0 flex-1 truncate text-sm font-bold">{p.nome}</span><span className="text-xs text-muted-foreground">{p.estoque} em estoque</span></div>)}{!parados.length && <p className="py-8 text-center text-sm text-muted-foreground">Todos os produtos venderam no período.</p>}</div></Card></div>
  </>;
}

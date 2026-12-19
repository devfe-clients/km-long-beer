import { dataCurta, moeda } from "@/lib/domain";
import { useApp, usePeriodo } from "@/lib/store";
import { SeletorPeriodo, useSeletorPeriodo } from "./Periodo";
import { Badge, Card } from "./ui";

/** Compras do período e todas as pendentes. Montado só para a proprietária. */
export function HistoricoCompras() {
  const { dados } = useApp();
  const seletor = useSeletorPeriodo("30");
  const { dados: historico, carregando, atualizar } = usePeriodo(seletor.intervalo, ["compras"]);
  const compras = [...new Map([...dados.compras.filter((c) => c.status === "a_pagar"), ...historico.compras].map((c) => [c.id, c])).values()].sort((a, b) => b.data.localeCompare(a.data));
  return <Card className="p-5"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-semibold uppercase">Compras</h2><SeletorPeriodo seletor={seletor} carregando={carregando} atualizar={atualizar} /></div><div className="mt-4 space-y-2">{compras.map((c) => <div key={c.id} className="rounded-xl border p-4"><div className="flex items-start gap-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{c.fornecedorNome}</p><p className="mt-1 text-xs text-muted-foreground">{dataCurta(c.data)} · {c.itens.map((i) => `${i.quantidade} ${i.unidade}(s) de ${i.nome}`).join(", ")}</p></div><strong>{moeda(c.total)}</strong><Badge tone={c.status === "paga" ? "success" : "warning"}>{c.status === "paga" ? "Paga" : "A pagar"}</Badge></div></div>)}{!compras.length && <p className="py-10 text-center text-sm text-muted-foreground">{carregando ? "Consultando o período…" : "Nenhuma compra neste período."}</p>}</div></Card>;
}

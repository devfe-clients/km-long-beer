import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Activity, Search, ShieldCheck } from "lucide-react";
import { Badge, Card, Input, PageHeader } from "@/components/app/ui";
import { criarHead } from "@/lib/meta";
import { dataCurta, horaCurta } from "@/lib/domain";
import { usePeriodo } from "@/lib/store";
import { SeletorPeriodo, useSeletorPeriodo } from "@/components/app/Periodo";

export const Route = createFileRoute("/auditoria")({ head: () => criarHead("Registro de atividades", "Histórico exclusivo da proprietária com autoria e horário das ações."), component: Auditoria });

function Auditoria() {
  const seletor = useSeletorPeriodo();
  const { dados, carregando, atualizar } = usePeriodo(seletor.intervalo, ["auditoria"]);
  const [busca, setBusca] = useState("");
  const eventos = dados.auditoria.filter((a) => `${a.usuarioNome} ${a.acao} ${a.detalhe}`.toLowerCase().includes(busca.toLowerCase()));
  return <><PageHeader eyebrow="Somente proprietária" title="Registro de atividades" description="Quem vendeu, cancelou, descontou, ajustou estoque, comprou ou movimentou o caixa." action={<SeletorPeriodo seletor={seletor} carregando={carregando} atualizar={atualizar} />} />
    <Card className="mb-5 flex items-center gap-3 border-primary/20 bg-primary/5 p-4"><ShieldCheck className="size-5 shrink-0 text-primary" /><p className="text-xs leading-relaxed text-muted-foreground">Este histórico não pode ser editado pelas regras do Firestore. Em produção, a leitura é liberada apenas para o papel de proprietária.</p></Card>
    <div className="relative max-w-xl"><Search className="absolute left-4 top-4 size-4 text-muted-foreground" /><Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar pessoa, ação ou detalhe" className="pl-11" /></div>
    <Card className="mt-5 p-4 sm:p-6"><div className="relative ml-2 border-l border-border pl-6">{eventos.map((a) => <div key={a.id} className="relative pb-7 last:pb-0"><span className="absolute -left-[31px] top-1 size-2.5 rounded-full bg-primary ring-4 ring-primary/10" /><div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between"><div><div className="flex flex-wrap items-center gap-2"><Badge tone="gold">{a.acao}</Badge><p className="text-sm font-bold">{a.usuarioNome}</p></div><p className="mt-2 text-sm text-muted-foreground">{a.detalhe}</p></div><p className="shrink-0 text-xs text-muted-foreground">{dataCurta(a.data)} · {horaCurta(a.data)}</p></div></div>)}{!eventos.length && <div className="py-10 text-center"><Activity className="mx-auto size-7 text-muted-foreground" /><p className="mt-3 text-sm text-muted-foreground">{carregando ? "Consultando o período…" : "Nenhuma atividade encontrada."}</p></div>}</div></Card>
  </>;
}

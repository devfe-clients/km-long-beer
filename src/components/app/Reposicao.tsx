import { useMemo, useState } from "react";
import { Download, MessageCircle, PackageCheck } from "lucide-react";
import { toast } from "sonner";
import { hojeISO, intervaloPeriodo, linkWhatsApp, listaCompraCsv, mensagemReposicao, moeda, sugerirReposicao, type Periodo, type Urgencia } from "@/lib/domain";
import { useApp, usePeriodo } from "@/lib/store";
import { Badge, Button, Card, EmptyState, Field, Select, StatCard } from "./ui";

const TONS: Record<Urgencia, "danger" | "warning" | "success"> = { Crítico: "danger", Baixo: "warning", Estável: "success" };

/** Montada só quando a aba abre: o histórico de vendas só é lido por quem pede. */
export function Reposicao() {
  const { dados: loja } = useApp();
  const [historico, setHistorico] = useState<"7" | "15" | "30">("15");
  const [cobertura, setCobertura] = useState(7);
  const [fornecedorId, setFornecedorId] = useState("");
  const [mostrarEstaveis, setMostrarEstaveis] = useState(false);
  const hoje = hojeISO();
  const intervalo = useMemo(() => intervaloPeriodo(historico as Periodo, undefined, hoje), [historico, hoje]);
  const { dados, carregando, atualizar } = usePeriodo(intervalo, ["vendas"]);
  const dias = Number(historico);
  const sugestoes = useMemo(() => sugerirReposicao(loja.produtos, dados.vendas, dias, cobertura), [loja.produtos, dados.vendas, dias, cobertura]);
  const pedido = sugestoes.filter((s) => s.sugerido > 0);
  const visiveis = mostrarEstaveis ? sugestoes : pedido;
  const fornecedor = loja.fornecedores.find((f) => f.id === fornecedorId);
  const contar = (u: Urgencia) => pedido.filter((s) => s.urgencia === u).length;
  const investimento = pedido.reduce((s, x) => s + x.sugerido * x.produto.custo, 0);

  function exportar() {
    if (!pedido.length) { toast.info("Nada a repor com estes parâmetros."); return; }
    const url = URL.createObjectURL(new Blob([listaCompraCsv(pedido)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `km-long-beer-lista-de-compras-${hoje}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30_000);
    toast.success("Lista de compras exportada.");
  }
  function whatsapp() {
    if (!pedido.length) { toast.info("Nada a repor com estes parâmetros."); return; }
    const link = linkWhatsApp(fornecedor?.telefone, mensagemReposicao(pedido, fornecedor?.contato || fornecedor?.nome));
    window.open(link, "_blank", "noopener,noreferrer");
    if (fornecedor && !/\d{10}/.test(fornecedor.telefone.replace(/\D/g, ""))) toast.info("Telefone do fornecedor incompleto: escolha o contato no WhatsApp.");
  }

  return <>
    <Card className="mt-5 p-4"><div className="grid gap-3 md:grid-cols-4">
      <Field label="Histórico de vendas"><Select value={historico} onChange={(e) => setHistorico(e.target.value as "7" | "15" | "30")}><option value="7">Últimos 7 dias</option><option value="15">Últimos 15 dias</option><option value="30">Últimos 30 dias</option></Select></Field>
      <Field label="Estoque para quantos dias?"><Select value={cobertura} onChange={(e) => setCobertura(Number(e.target.value))}><option value={7}>7 dias</option><option value={14}>14 dias</option><option value={21}>21 dias</option><option value={30}>30 dias</option></Select></Field>
      <Field label="Fornecedor (WhatsApp)"><Select value={fornecedorId} onChange={(e) => setFornecedorId(e.target.value)}><option value="">Escolher no WhatsApp</option>{loja.fornecedores.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</Select></Field>
      <div className="flex items-end gap-2"><Button variant="secondary" className="flex-1" onClick={exportar} disabled={carregando}><Download className="size-4" />CSV</Button><Button className="flex-1" onClick={whatsapp} disabled={carregando}><MessageCircle className="size-4" />WhatsApp</Button></div>
    </div>
    <p className="mt-3 text-xs text-muted-foreground">Média diária = unidades vendidas ÷ {dias} dias (conta o dia de hoje inteiro). Pedido = média × {cobertura} dias − estoque atual. Crítico: menos de 3 dias de estoque. Vendas canceladas não entram. <button className="font-bold text-primary hover:underline" onClick={atualizar}>Atualizar vendas</button></p></Card>

    <div className="mt-4 grid gap-3 sm:grid-cols-4"><StatCard label="Críticos" value={String(contar("Crítico"))} detail="Acabam em menos de 3 dias" icon={<PackageCheck className="size-5" />} tone="red" /><StatCard label="Estoque baixo" value={String(contar("Baixo"))} detail={`Não cobrem ${cobertura} dias`} icon={<PackageCheck className="size-5" />} /><StatCard label="Itens a pedir" value={String(pedido.length)} detail={carregando ? "Consultando vendas…" : "Com quantidade sugerida"} icon={<PackageCheck className="size-5" />} tone="blue" /><StatCard label="Investimento estimado" value={moeda(investimento)} detail="Pelo último custo de compra" icon={<PackageCheck className="size-5" />} tone="green" /></div>

    <Card className="mt-4 overflow-hidden">
      <div className="flex items-center justify-between border-b px-5 py-3"><p className="text-sm font-bold">{visiveis.length} {visiveis.length === 1 ? "produto" : "produtos"}</p><label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground"><input type="checkbox" className="size-4 accent-primary" checked={mostrarEstaveis} onChange={(e) => setMostrarEstaveis(e.target.checked)} />Mostrar também os que não precisam de pedido</label></div>
      {visiveis.length ? <div className="divide-y">
        <div className="hidden grid-cols-[minmax(0,2fr)_90px_90px_110px_minmax(0,1.3fr)_90px] gap-4 bg-secondary/35 px-5 py-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground lg:grid"><span>Produto</span><span>Estoque</span><span>Venda/dia</span><span>Cobertura</span><span>Pedido sugerido</span><span>Urgência</span></div>
        {visiveis.map((s) => <div key={s.produto.id} className="grid gap-2 p-4 lg:grid-cols-[minmax(0,2fr)_90px_90px_110px_minmax(0,1.3fr)_90px] lg:items-center lg:gap-4 lg:px-5">
          <p className="truncate text-sm font-bold">{s.produto.nome}</p>
          <p className="text-sm"><span className="text-xs text-muted-foreground lg:hidden">Estoque: </span>{s.produto.estoque}</p>
          <p className="text-sm"><span className="text-xs text-muted-foreground lg:hidden">Venda/dia: </span>{s.vdm.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</p>
          <p className="text-sm"><span className="text-xs text-muted-foreground lg:hidden">Cobertura: </span>{s.cobertura === null ? "sem vendas" : `${s.cobertura.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dias`}</p>
          <p className="text-sm font-extrabold">{s.sugerido > 0 ? <>{s.sugerido} un.{s.embalagem && <span className="ml-1 text-xs font-normal text-muted-foreground">≈ {s.embalagem.quantidade} {s.embalagem.nome}(s)</span>}</> : "—"}</p>
          <Badge tone={TONS[s.urgencia]} className="w-fit">{s.urgencia}</Badge>
        </div>)}
      </div> : <EmptyState title={carregando ? "Consultando vendas" : "Tudo coberto"} description={carregando ? "Buscando o histórico do período." : "Com estes parâmetros, nenhum produto precisa de pedido."} icon={<PackageCheck className="size-7" />} />}
    </Card>
  </>;
}

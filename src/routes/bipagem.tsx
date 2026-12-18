import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, PackageSearch, ScanBarcode, X } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, Field, Input, PageHeader, Select } from "@/components/app/ui";
import { criarHead } from "@/lib/meta";
import { horaCurta } from "@/lib/domain";
import { useApp } from "@/lib/store";

export const Route = createFileRoute("/bipagem")({ head: () => criarHead("Bipagem", "Entrada e saída de produtos por leitor de código de barras ou câmera."), component: Bipagem });

function Bipagem() {
  const { dados, bipar } = useApp();
  const [codigo, setCodigo] = useState("");
  const [quantidade, setQuantidade] = useState(1);
  const [tipo, setTipo] = useState<"entrada" | "saida">("entrada");
  const [camera, setCamera] = useState(false);
  const [lendo, setLendo] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const controles = useRef<{ stop: () => void } | null>(null);
  const produto = dados.produtos.find((p) => p.codigo === codigo);

  useEffect(() => () => controles.current?.stop(), []);
  useEffect(() => {
    if (!camera || !video.current) return;
    let ativo = true;
    setLendo(true);
    void import("@zxing/browser").then(({ BrowserMultiFormatReader }) => {
      if (!ativo || !video.current) return;
      const reader = new BrowserMultiFormatReader();
      void reader.decodeFromVideoDevice(undefined, video.current, (result) => {
        if (result) {
          setCodigo(result.getText());
          setCamera(false);
          controles.current?.stop();
          toast.success("Código lido pela câmera.");
        }
      }).then((c) => { if (!ativo) c.stop(); else controles.current = c; }).catch(() => { toast.error("Não foi possível acessar a câmera. Confira a permissão do navegador."); setCamera(false); });
    }).finally(() => { if (ativo) setLendo(false); });
    return () => { ativo = false; controles.current?.stop(); };
  }, [camera]);

  async function confirmar() {
    const r = await bipar(codigo, quantidade, 1, tipo);
    if (!r.ok) toast.error(r.erro); else { toast.success(`${tipo === "entrada" ? "Entrada" : "Saída"} registrada.`); setCodigo(""); setQuantidade(1); }
  }

  return <>
    <PageHeader eyebrow="Entrada e saída" title="Bipagem" description="Use a pistola leitora ou a câmera do celular. O código aparece e você confirma a movimentação." />
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_0.85fr]">
      <Card className="p-5 sm:p-6">
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-secondary/60 p-1.5"><button onClick={() => setTipo("entrada")} className={`min-h-12 rounded-xl text-sm font-bold ${tipo === "entrada" ? "bg-success text-success-foreground" : "text-muted-foreground"}`}>Entrada no estoque</button><button onClick={() => setTipo("saida")} className={`min-h-12 rounded-xl text-sm font-bold ${tipo === "saida" ? "bg-destructive text-destructive-foreground" : "text-muted-foreground"}`}>Saída do estoque</button></div>
        <div className="mt-6 space-y-4"><Field label="Código de barras"><div className="flex gap-2"><Input autoFocus inputMode="numeric" value={codigo} onChange={(e) => setCodigo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && produto) confirmar(); }} placeholder="Bipe ou digite o código" className="font-mono text-lg tracking-wider" /><Button size="icon" variant="secondary" className="size-12" onClick={() => setCamera(true)} aria-label="Ler com a câmera"><Camera className="size-5" /></Button></div></Field>
          {produto && <div className="flex items-center gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-4"><CheckCircle2 className="size-6 shrink-0 text-primary" /><div className="min-w-0 flex-1"><p className="truncate font-bold">{produto.nome}</p><p className="text-xs text-muted-foreground">Saldo atual: {produto.estoque} {produto.unidadeBase}(s)</p></div></div>}
          <Field label={`Quantidade em ${produto?.unidadeBase ?? "unidades"}`}><Input type="number" min="1" step="1" value={quantidade} onChange={(e) => setQuantidade(Number(e.target.value))} /></Field>
          <Button size="lg" className="w-full" disabled={!produto} onClick={confirmar}><ScanBarcode className="size-5" />Confirmar {tipo}</Button>
        </div>
      </Card>
      <Card className="p-5 sm:p-6"><div className="flex items-center justify-between"><h2 className="text-2xl font-semibold uppercase">Últimas movimentações</h2><Badge>{dados.movimentos.length}</Badge></div><div className="mt-4 space-y-1">{dados.movimentos.slice(0, 12).map((m) => <div key={m.id} className="flex items-center gap-3 border-b py-3 last:border-0"><div className={`rounded-lg p-2 ${m.tipo === "entrada" ? "bg-success/10 text-success" : m.tipo === "saida" ? "bg-destructive/10 text-destructive" : "bg-info/10 text-info"}`}><PackageSearch className="size-4" /></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{m.produtoNome}</p><p className="text-[11px] text-muted-foreground">{m.origem} · {m.operadorNome} · {horaCurta(m.data)}</p></div><div className="text-right"><p className="text-sm font-extrabold">{m.tipo === "entrada" ? "+" : m.tipo === "saida" ? "−" : "±"}{m.quantidade}</p><p className="text-[10px] text-muted-foreground">saldo {m.saldoApos}</p></div></div>)}</div></Card>
    </div>
    {camera && <div className="fixed inset-0 z-[90] flex items-center justify-center bg-sidebar p-4"><div className="w-full max-w-lg"><div className="mb-4 flex items-center justify-between text-foreground"><div><p className="font-bold">Aponte para o código</p><p className="text-xs text-muted-foreground">{lendo ? "Abrindo câmera…" : "A leitura é automática"}</p></div><Button variant="secondary" size="icon" onClick={() => setCamera(false)} aria-label="Fechar câmera"><X /></Button></div><video ref={video} className="aspect-[4/3] w-full rounded-3xl object-cover" muted playsInline /><p className="mt-4 text-center text-xs text-muted-foreground">No iPhone, o navegador pode pedir permissão para usar a câmera.</p></div></div>}
  </>;
}

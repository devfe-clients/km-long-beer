import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, PackageSearch, ScanBarcode, X } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, Field, Input, PageHeader, Select } from "@/components/app/ui";
import { criarHead } from "@/lib/meta";
import { horaCurta } from "@/lib/domain";
import { useApp, useMovimentos } from "@/lib/store";

export const Route = createFileRoute("/bipagem")({ head: () => criarHead("Bipagem", "Entrada e saída de produtos por leitor de código de barras ou câmera."), component: Bipagem });

function Bipagem() {
  const { dados, bipar } = useApp();
  const movimentos = useMovimentos(12);
  const [busca, setBusca] = useState("");
  const [produtoSelecionado, setProdutoSelecionado] = useState<(typeof dados.produtos)[0] | null>(null);
  const [quantidade, setQuantidade] = useState("");
  const [tipo, setTipo] = useState<"entrada" | "saida">("entrada");
  const [motivoSaida, setMotivoSaida] = useState("Consumo interno / Degustação");
  const [motivoDetalhado, setMotivoDetalhado] = useState("");
  const [camera, setCamera] = useState(false);
  const [lendo, setLendo] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const controles = useRef<{ stop: () => void } | null>(null);

  const produtoExato = dados.produtos.find((p) => p.codigo.trim().toLowerCase() === busca.trim().toLowerCase());
  const produto = produtoSelecionado || produtoExato;

  const sugestoes = !produto && busca.trim().length >= 2
    ? dados.produtos.filter((p) => p.ativo && `${p.nome} ${p.codigo}`.toLowerCase().includes(busca.toLowerCase())).slice(0, 5)
    : [];

  const qtdNum = Number(quantidade);
  const qtdValida = Boolean(quantidade && !isNaN(qtdNum) && qtdNum > 0);
  const motivoFinal = motivoSaida === "Outro motivo" ? motivoDetalhado.trim() : motivoSaida;
  const motivoValido = tipo === "entrada" || Boolean(motivoFinal);
  const podeConfirmar = Boolean(produto && qtdValida && motivoValido);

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
          const lido = result.getText();
          setBusca(lido);
          setProdutoSelecionado(null);
          setCamera(false);
          controles.current?.stop();
          toast.success("Código lido pela câmera.");
        }
      }).then((c) => { if (!ativo) c.stop(); else controles.current = c; }).catch(() => { toast.error("Não foi possível acessar a câmera. Confira a permissão do navegador."); setCamera(false); });
    }).finally(() => { if (ativo) setLendo(false); });
    return () => { ativo = false; controles.current?.stop(); };
  }, [camera]);

  async function confirmar() {
    if (!produto || !podeConfirmar) return;
    const r = await bipar(produto.codigo, qtdNum, 1, tipo, tipo === "saida" ? motivoFinal : undefined);
    if (!r.ok) toast.error(r.erro);
    else {
      toast.success(`${tipo === "entrada" ? "Entrada" : "Saída"} registrada.`);
      setBusca("");
      setProdutoSelecionado(null);
      setQuantidade("");
      setMotivoDetalhado("");
    }
  }

  return <>
    <PageHeader eyebrow="Entrada e saída" title="Bipagem" description="Use a pistola leitora ou a câmera do celular. O código aparece e você confirma a movimentação." />
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_0.85fr]">
      <Card className="p-5 sm:p-6">
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-secondary/60 p-1.5"><button onClick={() => setTipo("entrada")} className={`min-h-12 rounded-xl text-sm font-bold ${tipo === "entrada" ? "bg-success text-success-foreground" : "text-muted-foreground"}`}>Entrada no estoque</button><button onClick={() => setTipo("saida")} className={`min-h-12 rounded-xl text-sm font-bold ${tipo === "saida" ? "bg-destructive text-destructive-foreground" : "text-muted-foreground"}`}>Saída do estoque</button></div>
        <div className="mt-6 space-y-4">
          <Field label="Código de barras ou nome do produto">
            <div className="flex gap-2">
              <Input
                autoFocus
                value={busca}
                onChange={(e) => {
                  setBusca(e.target.value);
                  setProdutoSelecionado(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && podeConfirmar) confirmar();
                }}
                placeholder="Bipe o código ou digite o nome"
                className="text-base"
              />
              <Button size="icon" variant="secondary" className="size-12" onClick={() => setCamera(true)} aria-label="Ler com a câmera">
                <Camera className="size-5" />
              </Button>
            </div>
          </Field>

          {sugestoes.length > 0 && (
            <div className="rounded-2xl border bg-card p-2 shadow-lg">
              <p className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Selecione o produto:</p>
              <div className="divide-y">
                {sugestoes.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setProdutoSelecionado(p);
                      setBusca(p.nome);
                    }}
                    className="flex w-full items-center justify-between p-3 text-left transition-colors hover:bg-secondary/60 rounded-xl"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{p.nome}</p>
                      <p className="text-xs text-muted-foreground font-mono">{p.codigo} · {p.categoria}</p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-primary">{p.estoque} {p.unidadeBase}(s)</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {produto && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-4">
              <div className="flex items-center gap-3 min-w-0">
                <CheckCircle2 className="size-6 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{produto.nome}</p>
                  <p className="text-xs text-muted-foreground">
                    Código: <span className="font-mono">{produto.codigo}</span> · Saldo: {produto.estoque} {produto.unidadeBase}(s)
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setProdutoSelecionado(null);
                  setBusca("");
                }}
              >
                Trocar
              </Button>
            </div>
          )}

          <Field label={`Quantidade em ${produto?.unidadeBase ?? "unidades"}`}>
            <Input
              type="number"
              min="1"
              step="1"
              placeholder="Digite a quantidade"
              value={quantidade}
              onChange={(e) => setQuantidade(e.target.value)}
            />
          </Field>

          {tipo === "saida" && (
            <div className="space-y-3 rounded-2xl border border-destructive/20 bg-destructive/5 p-4">
              <Field label="Motivo da saída" hint="Obrigatório para funcionários e proprietária">
                <Select value={motivoSaida} onChange={(e) => setMotivoSaida(e.target.value)}>
                  <option value="Consumo interno / Degustação">Consumo no balcão / degustação</option>
                  <option value="Uso da proprietária / Retirada">Uso da proprietária / retirada pessoal</option>
                  <option value="Avaria / Quebra de garrafa">Avaria / quebra de garrafa ou lata</option>
                  <option value="Produto vencido / Descarte">Produto vencido ou estragado</option>
                  <option value="Brinde / Cortesia">Brinde / cortesia para cliente</option>
                  <option value="Ajuste de contagem / Conferência">Ajuste de contagem / conferência</option>
                  <option value="Outro motivo">Outro motivo (digitar)</option>
                </Select>
              </Field>
              {motivoSaida === "Outro motivo" && (
                <Field label="Especifique o motivo">
                  <Input
                    placeholder="Ex: garrafa quebrou no freezer"
                    value={motivoDetalhado}
                    onChange={(e) => setMotivoDetalhado(e.target.value)}
                  />
                </Field>
              )}
            </div>
          )}

          <Button size="lg" className="w-full" disabled={!podeConfirmar} onClick={confirmar}>
            <ScanBarcode className="size-5" />
            Confirmar {tipo}
          </Button>
        </div>
      </Card>
      <Card className="p-5 sm:p-6"><div className="flex items-center justify-between"><h2 className="text-2xl font-semibold uppercase">Últimas movimentações</h2></div><div className="mt-4 space-y-1">{movimentos.map((m) => <div key={m.id} className="flex items-center gap-3 border-b py-3 last:border-0"><div className={`rounded-lg p-2 ${m.tipo === "entrada" ? "bg-success/10 text-success" : m.tipo === "saida" ? "bg-destructive/10 text-destructive" : "bg-info/10 text-info"}`}><PackageSearch className="size-4" /></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{m.produtoNome}</p><p className="text-[11px] text-muted-foreground">{m.origem} · {m.operadorNome} · {horaCurta(m.data)}</p></div><div className="text-right"><p className="text-sm font-extrabold">{m.tipo === "entrada" ? "+" : m.tipo === "saida" ? "−" : "±"}{m.quantidade}</p><p className="text-[10px] text-muted-foreground">saldo {m.saldoApos}</p></div></div>)}</div></Card>
    </div>
    {camera && <div className="fixed inset-0 z-[90] flex items-center justify-center bg-sidebar p-4"><div className="w-full max-w-lg"><div className="mb-4 flex items-center justify-between text-foreground"><div><p className="font-bold">Aponte para o código</p><p className="text-xs text-muted-foreground">{lendo ? "Abrindo câmera…" : "A leitura é automática"}</p></div><Button variant="secondary" size="icon" onClick={() => setCamera(false)} aria-label="Fechar câmera"><X /></Button></div><video ref={video} className="aspect-[4/3] w-full rounded-3xl object-cover" muted playsInline /><p className="mt-4 text-center text-xs text-muted-foreground">No iPhone, o navegador pode pedir permissão para usar a câmera.</p></div></div>}
  </>;
}

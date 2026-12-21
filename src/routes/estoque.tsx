import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, Boxes, CalendarClock, Camera, Edit3, Package, PackagePlus, Save, Search, SlidersHorizontal, Trash2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { Reposicao } from "@/components/app/Reposicao";
import { Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, StatCard } from "@/components/app/ui";
import { criarHead } from "@/lib/meta";
import { faixaMargem, gerarCodigoInterno, hojeISO, margemMarkup, moeda, type Produto, type Unidade } from "@/lib/domain";
import { useApp } from "@/lib/store";

export const Route = createFileRoute("/estoque")({ head: () => criarHead("Estoque", "Produtos, unidades de compra e venda, validade, custos e ajustes de estoque."), component: Estoque });

const vazio = { nome: "", codigo: "", categoria: "Cervejas", preco: "", custo: "", estoque: "", minimo: "", validade: "", unidade: "unidade" as Unidade, embalagemTipo: "caixa" as "caixa" | "fardo" | "pack", embalagemFator: "", embalagemPreco: "", ativo: true };
const CATEGORIAS = ["Cervejas", "Bebidas", "Destilados", "Cigarros", "Conveniência"];
const pct = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** Margem bruta e markup recalculados a cada tecla; só aparece quando há custo (exclusivo da proprietária). */
function IndicadorMargem({ preco, custo, rotulo = "" }: { preco: number; custo: number; rotulo?: string }) {
  const m = margemMarkup(preco, custo);
  if (!m) return <p className="text-xs text-muted-foreground">{rotulo}Informe preço e custo para ver a margem.</p>;
  const faixa = faixaMargem(m.margem);
  return <div className="flex flex-wrap items-center gap-2" aria-live="polite">
    {rotulo && <span className="text-xs font-bold text-muted-foreground">{rotulo}</span>}
    <Badge tone={faixa.tom}>{faixa.rotulo}</Badge>
    <Badge tone={faixa.tom}>Margem {pct(m.margem)}</Badge>
    <Badge tone={faixa.tom}>Markup {pct(m.markup)}</Badge>
    <span className="text-xs text-muted-foreground">Lucro bruto {moeda(m.lucro)}</span>
  </div>;
}

function Estoque() {
  const { dados, usuario, adicionarProduto, editarProduto, ajustarEstoque, excluirProduto } = useApp();
  const dona = usuario?.papel === "dona";
  const [aba, setAba] = useState<"produtos" | "reposicao">("produtos");
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState("Todos");
  const [formAberto, setFormAberto] = useState(false);
  const [produtoEditado, setProdutoEditado] = useState<Produto | null>(null);
  const [form, setForm] = useState(vazio);
  const [criandoCategoria, setCriandoCategoria] = useState(false);
  const [ajustando, setAjustando] = useState<Produto | null>(null);
  const [saldo, setSaldo] = useState("");
  const [motivo, setMotivo] = useState("");
  const [produtoExcluindo, setProdutoExcluindo] = useState<Produto | null>(null);
  const [motivoExclusao, setMotivoExclusao] = useState("Erro de digitação no cadastro");
  const [motivoDetalhado, setMotivoDetalhado] = useState("");
  const [excluindo, setExcluindo] = useState(false);
  const [cameraAberta, setCameraAberta] = useState(false);
  const [lendoCamera, setLendoCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlesCamera = useRef<{ stop: () => void } | null>(null);

  useEffect(() => () => controlesCamera.current?.stop(), []);
  useEffect(() => {
    if (!cameraAberta || !videoRef.current) return;
    let ativo = true;
    setLendoCamera(true);
    void import("@zxing/browser").then(({ BrowserMultiFormatReader }) => {
      if (!ativo || !videoRef.current) return;
      const reader = new BrowserMultiFormatReader();
      void reader.decodeFromVideoDevice(undefined, videoRef.current, (result) => {
        if (result) {
          const lido = result.getText();
          setForm((f) => ({ ...f, codigo: lido }));
          setCameraAberta(false);
          controlesCamera.current?.stop();
          toast.success("Código lido com sucesso!");
        }
      }).then((c) => { if (!ativo) c.stop(); else controlesCamera.current = c; }).catch(() => {
        toast.error("Não foi possível acessar a câmera. Confira a permissão do navegador.");
        setCameraAberta(false);
      });
    }).finally(() => { if (ativo) setLendoCamera(false); });
    return () => { ativo = false; controlesCamera.current?.stop(); };
  }, [cameraAberta]);

  const produtos = dados.produtos.filter((p) => (filtro === "Todos" || filtro === "Baixo" && p.estoque <= p.estoqueMinimo || filtro === "Validade" && p.validade) && `${p.nome} ${p.codigo}`.toLowerCase().includes(busca.toLowerCase()));
  const investimento = dados.produtos.reduce((s, p) => s + p.estoque * p.custo, 0);
  const categorias = Array.from(new Set([...CATEGORIAS, ...dados.produtos.map((p) => p.categoria).filter(Boolean)]));
  const campo = (chave: keyof typeof vazio) => (e: { target: { value: string } }) => setForm({ ...form, [chave]: e.target.value });

  function abrirNovo() { setCriandoCategoria(false); setProdutoEditado(null); setForm(vazio); setFormAberto(true); }
  function abrirEdicao(p: Produto) {
    const emb = p.embalagens.find((e) => e.nome === "caixa" || e.nome === "fardo" || e.nome === "pack");
    setCriandoCategoria(false);
    setProdutoEditado(p);
    setForm({ nome: p.nome, codigo: p.codigo, categoria: p.categoria, preco: String(p.preco), custo: String(p.custo), estoque: String(p.estoque), minimo: String(p.estoqueMinimo), validade: p.validade, unidade: p.unidadeBase, embalagemTipo: (emb?.nome as "caixa" | "fardo" | "pack") || "caixa", embalagemFator: emb ? String(emb.fator) : "", embalagemPreco: emb ? String(emb.preco) : "", ativo: p.ativo });
    setFormAberto(true);
  }
  function gerarCodigo() {
    try { setForm({ ...form, codigo: gerarCodigoInterno(dados.produtos.map((p) => p.codigo)) }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível gerar o código."); }
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    const outras = produtoEditado?.embalagens.filter((emb) => emb.nome !== form.embalagemTipo) ?? [];
    const novaEmb = Number(form.embalagemFator) > 0 && Number(form.embalagemPreco) > 0 ? [{ nome: form.embalagemTipo, fator: Number(form.embalagemFator), preco: Number(form.embalagemPreco) }] : [];
    const embalagens = [...outras, ...novaEmb];
    const comum = { nome: form.nome, codigo: form.codigo.trim(), categoria: form.categoria, preco: Number(form.preco), estoqueMinimo: Number(form.minimo), validade: form.validade, embalagens };
const r = produtoEditado
  ? await editarProduto(produtoEditado.id, { ...comum, custo: Number(form.custo), ativo: form.ativo })
  : await adicionarProduto({ ...comum, custo: Number(form.custo), estoque: Number(form.estoque), unidadeBase: form.unidade });
    if (!r.ok) { toast.error(r.erro); return; }
    toast.success(produtoEditado ? "Produto atualizado." : "Produto cadastrado.");
    setFormAberto(false); setProdutoEditado(null); setForm(vazio);
  }

  return <>
    <PageHeader eyebrow="Controle de mercadorias" title="Estoque" description="Quantidades, validade e unidades que se convertem sozinhas na compra e na venda." action={<Button size="lg" onClick={abrirNovo}><PackagePlus className="size-5" />Novo produto</Button>} />
    <div className="grid gap-3 sm:grid-cols-3"><StatCard label="Produtos ativos" value={String(dados.produtos.filter((p) => p.ativo).length)} detail={`${dados.produtos.reduce((s, p) => s + p.estoque, 0)} itens na unidade base`} icon={<Boxes className="size-5" />} /><StatCard label="Estoque baixo" value={String(dados.produtos.filter((p) => p.estoque <= p.estoqueMinimo).length)} detail="Produtos no limite ou abaixo dele" icon={<AlertTriangle className="size-5" />} tone="red" />{dona ? <StatCard label="Valor em estoque" value={moeda(investimento)} detail="Calculado pelo custo de compra" icon={<Package className="size-5" />} tone="green" /> : <StatCard label="Validades" value={String(dados.produtos.filter((p) => p.validade).length)} detail="Produtos com data acompanhada" icon={<CalendarClock className="size-5" />} tone="green" />}</div>
    {dona && <div className="mt-6 flex gap-2 border-b">{([["produtos", "Produtos"], ["reposicao", "Sugestão de reposição"]] as const).map(([chave, nome]) => <button key={chave} onClick={() => setAba(chave)} className={`min-h-12 px-4 text-sm font-bold ${aba === chave ? "border-b-2 border-primary text-primary" : "text-muted-foreground"}`}>{nome}</button>)}</div>}

    {dona && aba === "reposicao" ? <Reposicao /> : <>
      <Card className="mt-5 p-4"><div className="flex flex-col gap-3 md:flex-row"><div className="relative flex-1"><Search className="absolute left-4 top-4 size-4 text-muted-foreground" /><Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome ou código" className="pl-11" /></div><Select value={filtro} onChange={(e) => setFiltro(e.target.value)} className="md:w-56" aria-label="Filtrar estoque"><option>Todos</option><option value="Baixo">Estoque baixo</option><option value="Validade">Com validade</option></Select></div></Card>
      {produtos.length ? <Card className="mt-4 overflow-hidden"><div className="hidden grid-cols-[minmax(0,2fr)_110px_110px_120px_110px_120px] gap-4 border-b bg-secondary/35 px-5 py-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground lg:grid"><span>Produto</span><span>Preço</span><span>Custo</span><span>Saldo</span><span>Validade</span><span className="text-right">Ações</span></div><div className="divide-y">{produtos.map((p) => <div key={p.id} className={`grid gap-3 p-4 lg:grid-cols-[minmax(0,2fr)_110px_110px_120px_110px_120px] lg:items-center lg:gap-4 lg:px-5 lg:py-4 ${p.ativo ? "" : "opacity-55"}`}><div className="flex min-w-0 items-center gap-3"><div className="hidden size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:flex"><Package className="size-5" /></div><div className="min-w-0"><p className="truncate text-sm font-bold">{p.nome}{!p.ativo && <Badge tone="neutral" className="ml-2">Inativo</Badge>}</p><p className="mt-1 truncate text-[11px] text-muted-foreground">{p.categoria} · {p.codigo}</p><div className="mt-2 flex gap-2 lg:hidden">{p.estoque <= p.estoqueMinimo && <Badge tone="warning">Estoque baixo</Badge>}<span className="text-xs font-bold text-primary">{moeda(p.preco)}</span></div></div></div><p className="hidden text-sm font-bold lg:block">{moeda(p.preco)}</p><p className="hidden text-sm text-muted-foreground lg:block">{moeda(p.custo)}</p><div className="flex items-center justify-between gap-2 lg:block"><span className="text-xs text-muted-foreground lg:hidden">Saldo</span><div><p className={`text-sm font-extrabold ${p.estoque <= p.estoqueMinimo ? "text-warning" : ""}`}>{p.estoque} <span className="text-[10px] font-normal capitalize text-muted-foreground">{p.unidadeBase}(s)</span></p><p className="text-[10px] text-muted-foreground">Mínimo {p.estoqueMinimo}</p></div></div><p className="hidden text-xs text-muted-foreground lg:block">{p.validade ? new Date(`${p.validade}T12:00:00`).toLocaleDateString("pt-BR") : "—"}</p>
      <div className="flex items-center justify-end gap-1">
  <Button size="icon" variant="ghost" className="size-9" onClick={() => { setAjustando(p); setSaldo(String(p.estoque)); setMotivo(""); }} aria-label={`Ajustar saldo de ${p.nome}`}><SlidersHorizontal className="size-4" /></Button>
  <Button size="icon" variant="ghost" className="size-9" onClick={() => abrirEdicao(p)} aria-label={`Editar ${p.nome}`}><Edit3 className="size-4" /></Button>
  <Button size="icon" variant="ghost" className="size-9 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => { setProdutoExcluindo(p); setMotivoExclusao("Erro de digitação no cadastro"); setMotivoDetalhado(""); }} aria-label={`Excluir ${p.nome}`}><Trash2 className="size-4" /></Button></div></div>)}</div></Card> : <Card className="mt-4"><EmptyState title="Nada por aqui" description="Cadastre um produto ou mude os filtros." icon={<Package className="size-7" />} /></Card>}
    </>}
    <Modal open={formAberto} onClose={() => setFormAberto(false)} title={produtoEditado ? "Editar produto" : "Novo produto"} description={produtoEditado ? "O saldo do estoque não muda aqui: use o ajuste de saldo." : "Cadastre uma vez e use no PDV, bipagem e compras."} wide>
      <form onSubmit={salvar} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome do produto"><Input required value={form.nome} onChange={campo("nome")} placeholder="Ex.: Cerveja Lata 350ml" /></Field>
        <Field label="Código de barras" {...(/^2\d{12}$/.test(form.codigo) ? { hint: "Código interno da loja (EAN-13 válido)." } : {})}>
          <div className="flex gap-2">
            <Input required minLength={3} maxLength={40} value={form.codigo} onChange={campo("codigo")} placeholder="Bipe, digite ou gere" className="min-w-0 flex-1 font-mono" />
            <Button type="button" variant="secondary" onClick={() => setCameraAberta(true)} className="shrink-0"><Camera className="size-4" />Bipar</Button>
            <Button type="button" variant="secondary" onClick={gerarCodigo} className="shrink-0"><Wand2 className="size-4" />Gerar</Button>
          </div>
        </Field>
        <Field label={criandoCategoria ? "Nova categoria" : "Categoria"}>
          {criandoCategoria ? (
            <div className="flex gap-2">
              <Input autoFocus required placeholder="Ex.: Vinhos, Tabacaria, Carvão" value={form.categoria} onChange={campo("categoria")} />
              <Button type="button" variant="ghost" onClick={() => { setCriandoCategoria(false); setForm({ ...form, categoria: categorias[0] || "Cervejas" }); }} className="shrink-0">Cancelar</Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Select value={form.categoria} onChange={campo("categoria")} className="flex-1">{categorias.map((c) => <option key={c} value={c}>{c}</option>)}</Select>
              <Button type="button" variant="secondary" onClick={() => { setCriandoCategoria(true); setForm({ ...form, categoria: "" }); }} className="shrink-0">+ Nova</Button>
            </div>
          )}
        </Field>
        <Field label="Unidade base">
          <Select value={form.unidade} onChange={campo("unidade")} disabled={produtoEditado !== null}>
            <option value="unidade">Unidade / Solto (cigarro avulso, lata, garrafa, doce)</option>
            <option value="fardo">Fardo fechado (apenas fardos que nunca são abertos)</option>
            <option value="caixa">Caixa fechada (apenas caixas que nunca são abertas)</option>
            <option value="dose">Dose (destilados)</option>
          </Select>
        </Field>
        <Field label={form.unidade === "unidade" ? "Preço do solto / unidade (R$)" : "Preço de venda (R$)"}><Input required min="0.01" step="0.01" type="number" inputMode="decimal" placeholder="0,00" value={form.preco} onChange={campo("preco")} /></Field>
        <Field label={`Custo por ${form.unidade} (R$)`}><Input min="0" step="0.01" type="number" inputMode="decimal" placeholder="0,00" value={form.custo} onChange={campo("custo")} /></Field>
        {dona && <div className="rounded-2xl border border-border bg-secondary/40 p-3 sm:col-span-2"><IndicadorMargem preco={Number(form.preco)} custo={Number(form.custo)} />{form.unidade === "unidade" && Number(form.embalagemFator) > 0 && Number(form.embalagemPreco) > 0 && <div className="mt-2"><IndicadorMargem rotulo={`${form.embalagemTipo === "caixa" ? "Caixa / Maço" : form.embalagemTipo === "fardo" ? "Fardo" : "Pack"}:`} preco={Number(form.embalagemPreco)} custo={Number(form.custo) * Number(form.embalagemFator)} /></div>}</div>}

        {!produtoEditado && <Field label="Estoque inicial (em unidades soltas)"><Input required min="0" type="number" placeholder="0" value={form.estoque} onChange={campo("estoque")} /></Field>}
        <Field label="Estoque mínimo"><Input required min="0" type="number" placeholder="0" value={form.minimo} onChange={campo("minimo")} /></Field>
        <Field label="Validade (opcional)" hint="Deixe em branco se não controlar validade.">
          <div className="flex gap-2">
            <Input type="date" value={form.validade} onChange={campo("validade")} className="flex-1" />
            {form.validade && <Button type="button" variant="ghost" size="sm" onClick={() => setForm({ ...form, validade: "" })} className="shrink-0 text-xs text-muted-foreground hover:text-foreground">Limpar</Button>}
          </div>
        </Field>
        {form.unidade === "unidade" && (
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:col-span-2">
            <p className="mb-1 text-sm font-bold text-primary">Vender também em Caixa / Maço ou Fardo fechado (opcional)</p>
            <p className="mb-3 text-xs text-muted-foreground">Preencha se o produto também pode ser vendido fechado (ex.: maço de cigarro com 20, fardo de cerveja com 12). No PDV aparecerão os botões de vender solto e fechado.</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Tipo de embalagem">
                <Select value={form.embalagemTipo} onChange={campo("embalagemTipo")}>
                  <option value="caixa">Caixa / Maço</option>
                  <option value="fardo">Fardo</option>
                  <option value="pack">Pack</option>
                </Select>
              </Field>
              <Field label="Quantas unidades vêm?"><Input type="number" min="0" value={form.embalagemFator} onChange={campo("embalagemFator")} placeholder="Ex.: 20" /></Field>
              <Field label="Preço fechado (R$)"><Input type="number" min="0" step="0.01" value={form.embalagemPreco} onChange={campo("embalagemPreco")} placeholder="0,00" /></Field>
            </div>
            {!produtoEditado && Number(form.embalagemFator) > 0 && (
              <p className="mt-3 text-xs text-muted-foreground">
                Dica de estoque: se você tem caixas fechadas, multiplique o total de caixas por {form.embalagemFator} e coloque no campo Estoque inicial (ex.: 20 caixas × {form.embalagemFator} = {20 * Number(form.embalagemFator)} unidades).
              </p>
            )}
          </div>
        )}

        {produtoEditado && <label className="flex min-h-12 items-center gap-3 rounded-xl border border-border bg-secondary/40 px-4 text-sm font-semibold sm:col-span-2"><input type="checkbox" className="size-5 accent-primary" checked={form.ativo} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} />Produto ativo (aparece no PDV e nas compras)</label>}
        <Button size="lg" type="submit" className="sm:col-span-2">{produtoEditado ? <Save className="size-5" /> : <PackagePlus className="size-5" />}{produtoEditado ? "Salvar alterações" : "Cadastrar produto"}</Button>
      </form>
    </Modal>
    <Modal open={ajustando !== null} onClose={() => setAjustando(null)} title="Ajustar estoque" description={ajustando?.nome}><div className="space-y-4"><Field label={`Novo saldo em ${ajustando?.unidadeBase ?? "unidades"}`} hint={`Saldo atual: ${ajustando?.estoque ?? 0}`}><Input autoFocus type="number" min="0" value={saldo} onChange={(e) => setSaldo(e.target.value)} /></Field><Field label="Motivo do ajuste"><Input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: contagem física ou avaria" /></Field><Button size="lg" className="w-full" onClick={async () => { if (!ajustando) return; const r = await ajustarEstoque(ajustando.id, Number(saldo), motivo); if (!r.ok) toast.error(r.erro); else { toast.success("Estoque ajustado e atividade registrada."); setAjustando(null); } }}><SlidersHorizontal className="size-5" />Salvar ajuste</Button></div></Modal>
    <Modal open={produtoExcluindo !== null} onClose={() => !excluindo && setProdutoExcluindo(null)} title="Excluir produto" description={`Remover "${produtoExcluindo?.nome}" do estoque.`}>
      <div className="space-y-4">
        {produtoExcluindo && produtoExcluindo.estoque > 0 && (
          <div className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs font-semibold text-warning">
            Atenção: este produto ainda possui {produtoExcluindo.estoque} {produtoExcluindo.unidadeBase}(s) registradas em estoque.
          </div>
        )}
        <Field label="Motivo da exclusão (obrigatório)" hint="Ficará gravado no registro de auditoria para conferência da proprietária">
          <Select value={motivoExclusao} onChange={(e) => setMotivoExclusao(e.target.value)}>
            <option value="Erro de digitação no cadastro">Erro de digitação no cadastro</option>
            <option value="Valores ou preços incorretos">Valores ou preços incorretos</option>
            <option value="Cadastro duplicado">Cadastro duplicado</option>
            <option value="Produto descontinuado">Produto descontinuado / não trabalha mais</option>
            <option value="Produto avariado ou vencido">Produto avariado ou vencido</option>
            <option value="Outro motivo">Outro motivo</option>
          </Select>
        </Field>
        {motivoExclusao === "Outro motivo" && (
          <Field label="Especifique o motivo">
            <Input autoFocus placeholder="Explique por que o produto está sendo removido..." value={motivoDetalhado} onChange={(e) => setMotivoDetalhado(e.target.value)} />
          </Field>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => setProdutoExcluindo(null)} disabled={excluindo}>Cancelar</Button>
          <Button
            variant="danger"
            disabled={excluindo || (motivoExclusao === "Outro motivo" && !motivoDetalhado.trim())}
            onClick={async () => {
              if (!produtoExcluindo) return;
              const motivoFinal = motivoExclusao === "Outro motivo" ? motivoDetalhado.trim() : (motivoDetalhado.trim() ? `${motivoExclusao} (${motivoDetalhado.trim()})` : motivoExclusao);
              setExcluindo(true);
              const r = await excluirProduto(produtoExcluindo.id, motivoFinal);
              setExcluindo(false);
              if (!r.ok) toast.error(r.erro);
              else {
                toast.success(`"${produtoExcluindo.nome}" foi removido do estoque.`);
                setProdutoExcluindo(null);
              }
            }}
          >
            <Trash2 className="size-4" />
            {excluindo ? "Excluindo..." : "Confirmar exclusão"}
          </Button>
        </div>
      </div>
    </Modal>
    {cameraAberta && (
      <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
        <div className="w-full max-w-lg rounded-3xl border border-border bg-popover p-5 shadow-2xl">
          <div className="mb-4 flex items-center justify-between text-foreground">
            <div>
              <p className="font-bold">Aponte para o código de barras</p>
              <p className="text-xs text-muted-foreground">{lendoCamera ? "Abrindo câmera…" : "A leitura é automática"}</p>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setCameraAberta(false)} aria-label="Fechar câmera"><X className="size-5" /></Button>
          </div>
          <video ref={videoRef} className="aspect-[4/3] w-full rounded-2xl bg-black object-cover" muted playsInline />
          <p className="mt-4 text-center text-xs text-muted-foreground">Posicione o código de barras do produto na área visível.</p>
        </div>
      </div>
    )}
  </>;
}

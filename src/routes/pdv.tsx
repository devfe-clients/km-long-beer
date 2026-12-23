import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Banknote, Check, ChevronDown, Minus, Plus, ReceiptText, Search, ShoppingCart, Trash2, UserRound, WalletCards, X } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select } from "@/components/app/ui";
import { criarHead } from "@/lib/meta";
import { analisarVendas, calcularVenda, horaCurta, moeda, percentualTaxa, type ItemVenda, type Pagamento, type Produto } from "@/lib/domain";
import { useApp, useCaixaAtual, useResumoCaixa } from "@/lib/store";
import { useAutorizacao } from "@/components/app/PinModal";

export const Route = createFileRoute("/pdv")({ head: () => criarHead("PDV e Caixa", "Venda rápida, comandas, pagamentos, descontos e caixa por turno."), component: PDV });

function PDV() {
  const { dados, usuario, finalizarVenda, salvarComanda, removerComanda, abrirCaixa, fecharCaixa, registrarSangria, cancelarVenda } = useApp();
  const caixa = useCaixaAtual();
  const resumo = useResumoCaixa(caixa);
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("Todos");
  const [carrinho, setCarrinho] = useState<ItemVenda[]>([]);
  const [pagamento, setPagamento] = useState<Pagamento>("Dinheiro");
  const [parcelas, setParcelas] = useState(1);
  const [desconto, setDesconto] = useState(0);
  const { comAutorizacao, modalPin } = useAutorizacao();
  const [clienteId, setClienteId] = useState("");
  const [finalizando, setFinalizando] = useState(false);
  const [itemReajuste, setItemReajuste] = useState<ItemVenda | null>(null);
  const [precoReajuste, setPrecoReajuste] = useState("");
  const [modalCaixa, setModalCaixa] = useState<"abrir" | "fechar" | "sangria" | null>(null);
  const [valorCaixa, setValorCaixa] = useState("");
  const [motivo, setMotivo] = useState("");
  const [nomeComanda, setNomeComanda] = useState("");
  const [modalComanda, setModalComanda] = useState(false);
  const [comandaAtiva, setComandaAtiva] = useState<string>();
  const comandaEditando = comandaAtiva ? dados.comandas.find((c) => c.id === comandaAtiva) : undefined;
  const categorias = ["Todos", ...new Set(dados.produtos.map((p) => p.categoria))];
  const produtos = dados.produtos.filter((p) => p.ativo && (categoria === "Todos" || p.categoria === categoria) && `${p.nome} ${p.codigo}`.toLowerCase().includes(busca.toLowerCase()));
  const { taxas } = dados.configuracao;
  // Só o turno aberto deste operador: já está em tempo real, sem ler nada a mais.
  const turno = useMemo(() => analisarVendas(caixa ? dados.vendas.filter((v) => v.operadorId === usuario?.id && v.data >= caixa.abertoEm) : []), [dados.vendas, caixa, usuario?.id]);
  const calculo = useMemo(() => calcularVenda(carrinho, desconto, pagamento, taxas, parcelas), [carrinho, desconto, pagamento, taxas, parcelas]);
  const taxa = percentualTaxa(taxas, pagamento, parcelas);

  function adicionar(p: Produto, embalagem?: Produto["embalagens"][number]) {
    const unidade = embalagem?.nome ?? p.unidadeBase;
    const fator = embalagem?.fator ?? 1;
    const precoUnitario = embalagem?.preco ?? p.preco;
    setCarrinho((atual) => {
      const existente = atual.find((i) => i.produtoId === p.id && i.unidade === unidade);
      if (existente) return atual.map((i) => i === existente ? { ...i, quantidade: i.quantidade + 1 } : i);
      return [...atual, { produtoId: p.id, nome: p.nome, quantidade: 1, unidade, fator, precoUnitario, custoUnitario: p.custo }];
    });
  }
  function quantidade(item: ItemVenda, delta: number) {
    setCarrinho((atual) => atual.map((i) => i === item ? { ...i, quantidade: i.quantidade + delta } : i).filter((i) => i.quantidade > 0));
  }
  async function concluir() {
    const entrada = { itens: carrinho, descontoPercentual: desconto, pagamento, ...(pagamento === "Crédito" ? { parcelas } : {}), ...(clienteId ? { clienteId } : {}), ...(comandaAtiva ? { comandaId: comandaAtiva } : {}) };
    const r = await comAutorizacao((pin) => finalizarVenda(entrada, pin));
    if (!r.ok) { toast.error(r.erro); return; }
    if (!r.pendente) toast.success(`Venda ${r.venda?.numero} concluída: ${moeda(r.venda?.total ?? 0)}`);
    setCarrinho([]); setDesconto(0); setParcelas(1); setClienteId(""); setComandaAtiva(undefined); setNomeComanda(""); setFinalizando(false);
  }
  async function atualizarComanda() {
    if (!comandaAtiva || !carrinho.length) return;
    const nome = (nomeComanda || comandaEditando?.nome || "").trim();
    if (!nome) { toast.error("Informe o nome da comanda."); return; }
    const r = await salvarComanda(nome, carrinho, comandaAtiva);
    if (!r.ok) { toast.error(r.erro); return; }
    toast.success(`Comanda "${nome}" atualizada.`);
    setCarrinho([]); setComandaAtiva(undefined); setNomeComanda("");
  }
  async function acaoCaixa() {
    const valor = Number(valorCaixa.replace(",", "."));
    const r = modalCaixa === "abrir" ? await abrirCaixa(valor) : modalCaixa === "fechar" ? await fecharCaixa(valor) : await comAutorizacao((pin) => registrarSangria(valor, motivo, pin));
    if (!r.ok) toast.error(r.erro); else { toast.success(modalCaixa === "abrir" ? "Caixa aberto." : modalCaixa === "fechar" ? "Caixa fechado e conferência registrada." : "Sangria registrada."); setModalCaixa(null); setValorCaixa(""); setMotivo(""); }
  }

  return <>
    <PageHeader eyebrow="Frente de loja" title="PDV / Caixa" description="Toque nos produtos, confira o carrinho e receba. Venda em poucos passos." action={<Button variant={caixa ? "secondary" : "primary"} onClick={() => setModalCaixa(caixa ? "fechar" : "abrir")}><WalletCards className="size-4" />{caixa ? "Fechar meu caixa" : "Abrir meu caixa"}</Button>} />
    <Card className="mb-5 flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3"><div className={`rounded-xl p-3 ${caixa ? "bg-success/10 text-success" : "bg-warning/10 text-warning"}`}><WalletCards className="size-5" /></div><div><p className="text-sm font-bold">{caixa ? `Caixa aberto às ${horaCurta(caixa.abertoEm)}` : "Seu caixa está fechado"}</p><p className="text-xs text-muted-foreground">{caixa ? `Troco inicial ${moeda(caixa.trocoInicial)} · Dinheiro esperado ${moeda(resumo.esperado)}` : "Abra o caixa para liberar as vendas."}</p></div></div>
      {caixa && <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => setModalCaixa("sangria")}><Banknote className="size-4" />Sangria</Button><Badge tone="success">Turno de {usuario?.nome}</Badge></div>}
    </Card>

    {caixa && <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{([["Vendas no turno", String(turno.vendas)], ["Vendido", moeda(turno.total)], ["Ticket médio", moeda(turno.ticketMedio)], ["Descontos", `${moeda(turno.descontoTotal)} (${turno.vendasComDesconto})`]] as const).map(([rotulo, valor]) => <Card key={rotulo} className="p-3 sm:p-4"><p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{rotulo}</p><p className="mt-1 truncate text-lg font-extrabold">{valor}</p></Card>)}</div>}

    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
      <div className="min-w-0">
        <div className="flex flex-col gap-3 sm:flex-row"><div className="relative flex-1"><Search className="absolute left-4 top-4 size-4 text-muted-foreground" /><Input value={busca} onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { const p = dados.produtos.find((item) => item.codigo === busca.trim()); if (p) { adicionar(p); setBusca(""); } } }} placeholder="Buscar ou bipar código de barras" className="pl-11" aria-label="Buscar produto ou código" /></div><Button variant="secondary" onClick={() => setModalComanda(true)}><ReceiptText className="size-4" />Comandas ({dados.comandas.length})</Button></div>
        <div className="scrollbar-subtle mt-4 flex gap-2 overflow-x-auto pb-2">{categorias.map((c) => <button key={c} onClick={() => setCategoria(c)} className={`min-h-10 shrink-0 rounded-xl px-4 text-xs font-bold ${categoria === c ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}>{c}</button>)}</div>
        {produtos.length ? <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-3 2xl:grid-cols-4">{produtos.map((p) => <Card key={p.id} className="group overflow-hidden">
          <button className="flex min-h-40 w-full flex-col items-start p-4 text-left transition-colors hover:bg-secondary/40" onClick={() => adicionar(p)}>
            <div className="flex w-full items-start justify-between gap-2"><span className="rounded-lg bg-primary/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-primary">{p.categoria}</span><Plus className="size-5 text-primary" /></div>
            <p className="mt-3 line-clamp-2 min-h-10 text-sm font-bold leading-snug">{p.nome}</p>
            <div className="mt-2 flex items-baseline gap-1">
              <p className="text-xl font-extrabold text-primary">{moeda(p.preco)}</p>
              {p.embalagens.length > 0 && <span className="text-[10px] font-bold uppercase text-muted-foreground">/ solto</span>}
            </div>
            <p className={`mt-1 text-[10px] ${p.estoque <= p.estoqueMinimo ? "text-warning" : "text-muted-foreground"}`}>{p.estoque} {p.unidadeBase}(s) disponíveis</p>
          </button>
          {p.embalagens.length > 0 && <div className="flex gap-1 border-t p-2">{p.embalagens.slice(0, 2).map((e) => <button key={e.nome} onClick={() => adicionar(p, e)} className="min-h-8 flex-1 rounded-lg bg-secondary px-2 text-[10px] font-bold capitalize hover:bg-accent hover:text-primary">{e.nome} · {moeda(e.preco)}</button>)}</div>}
        </Card>)}</div> : <Card className="mt-3"><EmptyState title="Nenhum produto" description="Tente outro nome ou categoria." icon={<Search className="size-7" />} /></Card>}
      </div>

      <Card className="sticky top-[86px] overflow-hidden">
        <div className="flex items-center justify-between border-b p-4"><div><h2 className="text-2xl font-semibold uppercase">Carrinho</h2><p className="text-xs text-muted-foreground">{carrinho.reduce((s, i) => s + i.quantidade, 0)} itens</p></div>{(carrinho.length > 0 || comandaAtiva) && <Button variant="ghost" size="icon" onClick={() => { setCarrinho([]); setComandaAtiva(undefined); setNomeComanda(""); }} aria-label="Limpar carrinho"><Trash2 className="size-4" /></Button>}</div>
        {comandaAtiva && (
          <div className="flex items-center justify-between gap-2 border-b bg-primary/10 px-4 py-2 text-xs">
            <span className="truncate font-bold text-primary">Editando comanda: {nomeComanda || comandaEditando?.nome || "Aberta"}</span>
            <button type="button" onClick={() => { setComandaAtiva(undefined); setNomeComanda(""); setCarrinho([]); }} className="shrink-0 font-semibold text-muted-foreground hover:text-foreground">Sair</button>
          </div>
        )}
        <div className="max-h-[38vh] min-h-32 overflow-y-auto p-3 scrollbar-subtle">
          {!carrinho.length ? <div className="py-10 text-center"><ShoppingCart className="mx-auto size-8 text-muted-foreground/50" /><p className="mt-3 text-sm text-muted-foreground">Toque em um produto para começar.</p></div> : carrinho.map((item) => <div key={`${item.produtoId}-${item.unidade}`} className="mb-2 rounded-xl bg-secondary/55 p-3">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold">{item.nome}</p>
                <div className="mt-1 flex items-center gap-2">
                  <p className="text-[10px] capitalize text-muted-foreground">{item.unidade} · {moeda(item.precoUnitario)}</p>
                  <button type="button" onClick={() => { setItemReajuste(item); setPrecoReajuste(String(item.precoUnitario)); }} className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary hover:bg-primary/20">Reajuste</button>
                </div>
              </div>
              <button aria-label={`Remover ${item.nome}`} onClick={() => setCarrinho((a) => a.filter((i) => i !== item))} className="text-muted-foreground hover:text-destructive"><X className="size-4" /></button>
            </div>
            <div className="mt-3 flex items-center justify-between"><div className="flex items-center gap-1"><Button size="icon" variant="secondary" className="size-8 min-h-8" onClick={() => quantidade(item, -1)} aria-label="Diminuir quantidade"><Minus className="size-3" /></Button><span className="w-9 text-center text-sm font-bold">{item.quantidade}</span><Button size="icon" variant="secondary" className="size-8 min-h-8" onClick={() => quantidade(item, 1)} aria-label="Aumentar quantidade"><Plus className="size-3" /></Button></div><strong className="text-sm">{moeda(item.precoUnitario * item.quantidade)}</strong></div>
          </div>)}
        </div>
        <div className="border-t bg-secondary/25 p-4"><div className="space-y-2 text-sm"><div className="flex justify-between text-muted-foreground"><span>Subtotal</span><span>{moeda(calculo.subtotal)}</span></div>{desconto > 0 && <div className="flex justify-between text-warning"><span>Desconto</span><span>− {moeda(calculo.desconto)}</span></div>}<div className="flex items-end justify-between pt-2"><span className="font-bold">Total</span><span className="text-3xl font-extrabold text-primary">{moeda(calculo.total)}</span></div></div><Button size="lg" className="mt-4 w-full" disabled={!carrinho.length || !caixa} onClick={() => setFinalizando(true)}><Check className="size-5" />Receber {moeda(calculo.total)}</Button>{carrinho.length > 0 && (comandaAtiva ? <Button variant="secondary" className="mt-2 w-full" onClick={atualizarComanda}>Salvar na comanda</Button> : <Button variant="ghost" className="mt-2 w-full" onClick={() => { setNomeComanda(""); setModalComanda(true); }}>Salvar como comanda</Button>)}</div>
      </Card>
    </div>

    <Card className="mt-5 p-5"><h2 className="text-2xl font-semibold uppercase">Vendas recentes</h2><div className="mt-3 divide-y">{dados.vendas.slice(0, 6).map((v) => <div key={v.id} className="flex items-center gap-3 py-3"><div className="min-w-0 flex-1"><p className="text-sm font-bold">{v.numero} · {v.pagamento}</p><p className="text-xs text-muted-foreground">{horaCurta(v.data)} · {v.operadorNome}{v.status === "cancelada" ? " · Cancelada" : ""}</p></div><strong className={v.status === "cancelada" ? "text-muted-foreground line-through" : ""}>{moeda(v.total)}</strong>{v.status === "concluida" && <Button size="sm" variant="ghost" onClick={async () => { const r = await comAutorizacao((pin) => cancelarVenda(v.id, pin)); if (r.ok) toast.success("Venda cancelada e estoque estornado."); else toast.error(r.erro); }}>Cancelar</Button>}</div>)}</div></Card>

    <Modal open={finalizando} onClose={() => setFinalizando(false)} title="Receber venda" description="Confira a forma de pagamento e o desconto.">
      <div className="space-y-4"><Field label="Forma de pagamento"><div className="grid grid-cols-2 gap-2">{(["Dinheiro", "PIX", "Débito", "Crédito", "Fiado"] as Pagamento[]).map((p) => <button key={p} onClick={() => setPagamento(p)} className={`min-h-12 rounded-xl border text-sm font-bold ${pagamento === p ? "border-primary bg-primary/10 text-primary" : "bg-secondary text-muted-foreground"}`}>{p}</button>)}</div></Field>
        {pagamento === "Crédito" && <Field label="Parcelas"><Select value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))}><option value={1}>À vista</option>{Array.from({ length: 11 }, (_, i) => i + 2).map((n) => <option key={n} value={n}>{n}x de {moeda(calculo.total / n)}</option>)}</Select></Field>}
        {pagamento === "Fiado" && <Field label="Cliente"><Select value={clienteId} onChange={(e) => setClienteId(e.target.value)}><option value="">Selecione o cliente</option>{dados.clientes.map((c) => <option key={c.id} value={c.id}>{c.nome} · limite {moeda(c.limite)}</option>)}</Select></Field>}
        <Field label="Desconto (%)" hint={usuario?.papel === "dona" ? "Acima de 10%, o sistema registra sua autorização de proprietária." : "Até 10%. Acima disso, o sistema pede o PIN da proprietária."}><Input type="number" min="0" max="100" step="0.5" value={desconto} onChange={(e) => setDesconto(Number(e.target.value))} /></Field>
        <div className="rounded-2xl bg-secondary/70 p-4 text-sm"><div className="flex justify-between"><span className="text-muted-foreground">Total da venda</span><strong className="text-xl text-primary">{moeda(calculo.total)}</strong></div>{usuario?.papel === "dona" && taxa > 0 && <div className="mt-2 flex justify-between text-xs text-muted-foreground"><span>Taxa da maquininha ({taxa.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%)</span><span>{moeda(calculo.taxa)}</span></div>}{usuario?.papel === "dona" && <div className="mt-2 flex justify-between text-xs text-muted-foreground"><span>Líquido após taxa</span><span>{moeda(calculo.liquido)}</span></div>}</div>
        <Button size="lg" className="w-full" onClick={concluir}><Check className="size-5" />Confirmar {pagamento}</Button>
      </div>
    </Modal>

    <Modal open={modalCaixa !== null} onClose={() => setModalCaixa(null)} title={modalCaixa === "abrir" ? "Abrir caixa" : modalCaixa === "fechar" ? "Fechar e conferir" : "Registrar sangria"} description={modalCaixa === "fechar" ? `Dinheiro esperado na gaveta: ${moeda(resumo.esperado)}` : "O registro fica associado ao seu turno."}>
      <div className="space-y-4"><Field label={modalCaixa === "abrir" ? "Troco inicial (R$)" : modalCaixa === "fechar" ? "Dinheiro contado (R$)" : "Valor retirado (R$)"}><Input autoFocus type="number" min="0" step="0.01" value={valorCaixa} onChange={(e) => setValorCaixa(e.target.value)} placeholder="0,00" /></Field>{modalCaixa === "sangria" && <Field label="Motivo"><Input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: retirada para o cofre" /></Field>}<Button size="lg" className="w-full" onClick={acaoCaixa}>Confirmar</Button></div>
    </Modal>

    <Modal open={modalComanda} onClose={() => setModalComanda(false)} title="Comandas" description="Opcional: guarde uma conta para adicionar itens depois ou cobrar." wide>
      {carrinho.length > 0 && !comandaAtiva && <div className="mb-5 rounded-2xl bg-secondary/60 p-4"><Field label="Nome da mesa ou cliente"><div className="flex gap-2"><Input value={nomeComanda} onChange={(e) => setNomeComanda(e.target.value)} placeholder="Ex.: Mesa 3" /><Button onClick={async () => { const r = await salvarComanda(nomeComanda, carrinho); if (!r.ok) toast.error(r.erro); else { toast.success("Comanda salva."); setCarrinho([]); setNomeComanda(""); setModalComanda(false); } }}>Salvar</Button></div></Field></div>}
      <div className="space-y-3">{dados.comandas.map((c) => <div key={c.id} className="flex flex-wrap items-center gap-2 rounded-xl border p-4"><div className="min-w-0 flex-1"><p className="font-bold">{c.nome}</p><p className="text-xs text-muted-foreground">{c.itens.reduce((s, i) => s + i.quantidade, 0)} item(ns) · {moeda(c.itens.reduce((s, i) => s + i.precoUnitario * i.quantidade, 0))}</p></div><Button size="sm" variant="secondary" onClick={() => { setCarrinho(c.itens); setComandaAtiva(c.id); setNomeComanda(c.nome); setModalComanda(false); }}>Adicionar itens</Button><Button size="sm" onClick={() => { setCarrinho(c.itens); setComandaAtiva(c.id); setNomeComanda(c.nome); setModalComanda(false); setFinalizando(true); }}>Cobrar</Button><Button size="icon" variant="ghost" aria-label={`Excluir comanda ${c.nome}`} onClick={() => removerComanda(c.id)}><Trash2 className="size-4" /></Button></div>)}{!dados.comandas.length && <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma comanda aberta.</p>}</div>
    </Modal>

    <Modal open={itemReajuste !== null} onClose={() => setItemReajuste(null)} title="Reajuste de preço" description={itemReajuste ? `${itemReajuste.nome} · ${itemReajuste.unidade}` : undefined}>
      <div className="space-y-4">
        <Field label="Preço unitário para esta venda (R$)" hint="Você pode vender mais barato ou mais caro do que o valor cadastrado.">
          <Input autoFocus type="number" min="0.01" step="0.01" value={precoReajuste} onChange={(e) => setPrecoReajuste(e.target.value)} placeholder="0,00" />
        </Field>
        <div className="flex gap-2">
          {itemReajuste && (() => {
            const pOriginal = dados.produtos.find((p) => p.id === itemReajuste.produtoId);
            const precoBase = itemReajuste.unidade === pOriginal?.unidadeBase ? pOriginal?.preco : pOriginal?.embalagens.find((e) => e.nome === itemReajuste.unidade)?.preco;
            return precoBase ? <Button type="button" variant="outline" className="flex-1" onClick={() => setPrecoReajuste(String(precoBase))}>Restaurar ({moeda(precoBase)})</Button> : null;
          })()}
          <Button type="button" className="flex-1" onClick={() => {
            if (!itemReajuste) return;
            const novo = Number(precoReajuste.replace(",", "."));
            if (!novo || novo <= 0) { toast.error("Informe um preço maior que zero."); return; }
            setCarrinho((atual) => atual.map((i) => i === itemReajuste ? { ...i, precoUnitario: novo } : i));
            toast.success("Preço reajustado no carrinho.");
            setItemReajuste(null);
          }}>Confirmar</Button>
        </div>
      </div>
    </Modal>
    {modalPin}
  </>;
}

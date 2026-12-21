import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CircleDollarSign, Phone, ReceiptText, Search, UserPlus, WalletCards } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, Field, Input, Modal, PageHeader, Progress, Select, StatCard } from "@/components/app/ui";
import { criarHead } from "@/lib/meta";
import { dataCurta, filtrarPeriodo, intervaloPeriodo, moeda, type Cliente, type Pagamento } from "@/lib/domain";
import { useApp } from "@/lib/store";

export const Route = createFileRoute("/fiado")({ head: () => criarHead("Fiado e clientes", "Contas a receber, limites e histórico de pagamentos dos clientes."), component: Fiado });

function Fiado() {
  const { dados, receberFiado, adicionarCliente } = useApp();
  const [busca, setBusca] = useState("");
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [valor, setValor] = useState("");
  const [forma, setForma] = useState<Exclude<Pagamento, "Fiado">>("PIX");
  const [modalNovo, setModalNovo] = useState(false);
  const [formNovo, setFormNovo] = useState({ nome: "", telefone: "", limite: "100" });
  const [salvando, setSalvando] = useState(false);
  const clientes = dados.clientes.filter((c) => c.nome.toLowerCase().includes(busca.toLowerCase()));
  const total = dados.clientes.reduce((s, c) => s + c.divida, 0);
  return <>
    <PageHeader
      eyebrow="Contas a receber"
      title="Fiado"
      description="Veja quem deve, quanto pode comprar e receba sem perder o histórico."
      action={<Button onClick={() => setModalNovo(true)}><UserPlus className="size-4" />Novo cliente</Button>}
    />
    <div className="grid gap-3 sm:grid-cols-3"><StatCard label="Total a receber" value={moeda(total)} detail="Soma de todas as contas abertas" icon={<CircleDollarSign className="size-5" />} tone="red" /><StatCard label="Clientes em aberto" value={String(dados.clientes.filter((c) => c.divida > 0).length)} detail={`${dados.clientes.length} clientes cadastrados`} icon={<WalletCards className="size-5" />} tone="gold" /><StatCard label="Fiado recebido hoje" value={moeda(filtrarPeriodo(dados, intervaloPeriodo("hoje")).pagamentosFiado.reduce((s, p) => s + p.valor, 0))} detail="Pagamentos registrados nesta loja" icon={<ReceiptText className="size-5" />} tone="green" /></div>
    <div className="relative mt-6 max-w-xl"><Search className="absolute left-4 top-4 size-4 text-muted-foreground" /><Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cliente" className="pl-11" /></div>
    <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{clientes.map((c) => <Card key={c.id} className="p-5"><div className="flex items-start gap-3"><div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 font-display text-xl font-bold text-primary">{c.nome.slice(0, 1)}</div><div className="min-w-0 flex-1"><h2 className="truncate font-display text-2xl font-semibold uppercase">{c.nome}</h2><p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Phone className="size-3" />{c.telefone}</p></div><Badge tone={c.divida > 0 ? "warning" : "success"}>{c.divida > 0 ? "Em aberto" : "Em dia"}</Badge></div><div className="mt-6 flex items-end justify-between"><div><p className="text-xs text-muted-foreground">Saldo devedor</p><p className="mt-1 text-3xl font-extrabold">{moeda(c.divida)}</p></div><p className="text-xs text-muted-foreground">Limite {moeda(c.limite)}</p></div><Progress className="mt-3" value={c.divida / c.limite * 100} /><div className="mt-4 flex items-center justify-between gap-2"><p className="text-[10px] text-muted-foreground">Atualizado em {dataCurta(c.atualizadoEm)}</p><Button size="sm" disabled={c.divida <= 0} onClick={() => { setCliente(c); setValor(c.divida.toFixed(2)); }}>Receber</Button></div></Card>)}</div>
    <Modal open={cliente !== null} onClose={() => setCliente(null)} title="Receber fiado" description={cliente ? `${cliente.nome} · dívida atual ${moeda(cliente.divida)}` : undefined}>
      <div className="space-y-4"><Field label="Valor recebido (R$)"><Input autoFocus type="number" min="0.01" max={cliente?.divida} step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} /></Field><Field label="Forma de pagamento"><Select value={forma} onChange={(e) => setForma(e.target.value as Exclude<Pagamento, "Fiado">)}><option>PIX</option><option>Dinheiro</option><option>Débito</option><option>Crédito</option></Select></Field><Button size="lg" className="w-full" onClick={async () => { if (!cliente) return; const r = await receberFiado(cliente.id, Number(valor), forma); if (!r.ok) toast.error(r.erro); else { toast.success("Recebimento registrado."); setCliente(null); } }}>Confirmar recebimento</Button></div>
    </Modal>

    <Modal open={modalNovo} onClose={() => setModalNovo(false)} title="Novo cliente" description="Cadastre o cliente com nome, telefone e limite para compras no fiado.">
      <div className="space-y-4">
        <Field label="Nome do cliente">
          <Input autoFocus value={formNovo.nome} onChange={(e) => setFormNovo((f) => ({ ...f, nome: e.target.value }))} placeholder="Ex.: Marcos Paulo" />
        </Field>
        <Field label="Telefone / WhatsApp">
          <Input value={formNovo.telefone} onChange={(e) => setFormNovo((f) => ({ ...f, telefone: e.target.value }))} placeholder="Ex.: (11) 98765-4321" />
        </Field>
        <Field label="Limite de fiado (R$)" hint="Valor máximo permitido em conta aberta.">
          <Input type="number" min="0" step="10" value={formNovo.limite} onChange={(e) => setFormNovo((f) => ({ ...f, limite: e.target.value }))} placeholder="100" />
        </Field>
        <Button size="lg" className="w-full" disabled={salvando || !formNovo.nome.trim()} onClick={async () => {
          setSalvando(true);
          const r = await adicionarCliente(formNovo.nome.trim(), formNovo.telefone.trim(), Number(formNovo.limite) || 0);
          setSalvando(false);
          if (!r.ok) toast.error(r.erro);
          else {
            toast.success(`Cliente ${formNovo.nome.trim()} cadastrado.`);
            setFormNovo({ nome: "", telefone: "", limite: "100" });
            setModalNovo(false);
          }
        }}>Cadastrar cliente</Button>
      </div>
    </Modal>
  </>;
}

import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Check, Eye, EyeOff, KeyRound, Plus, ReceiptText, ShieldCheck, Trash2, UserRound, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, Field, Input, Modal, PageHeader, Select, StatCard } from "@/components/app/ui";
import { SeletorPeriodo, useSeletorPeriodo } from "@/components/app/Periodo";
import { criarHead } from "@/lib/meta";
import { dataCurta, diferencaAcumulada, horaCurta, moeda, rankingProdutos, resumirRecebimentos, type Pagamento } from "@/lib/domain";
import { useApp, usePeriodo } from "@/lib/store";
import { firebaseConfigurado } from "@/lib/firebase";

export const Route = createFileRoute("/funcionarios")({ head: () => criarHead("Funcionários", "Usuários, acessos individuais e permissões da equipe."), component: Funcionarios });

const FORMAS: Pagamento[] = ["Dinheiro", "PIX", "Débito", "Crédito", "Fiado"];

function Funcionarios() {
  const { estado, usuario, adicionarUsuario, alternarUsuario, excluirUsuario } = useApp();
  const [modal, setModal] = useState(false);
  const [excluindoId, setExcluindoId] = useState<string | null>(null);
  const [extratoUid, setExtratoUid] = useState<string | null>(null);
  const seletor = useSeletorPeriodo("hoje");
  const { dados: periodoDados, carregando, atualizar } = usePeriodo(seletor.intervalo, ["vendas", "caixas", "pagamentosFiado"]);
  const [form, setForm] = useState({ nome: "", email: "", papel: "funcionario" as "dona" | "funcionario", senha: "" });

  const selecionado = extratoUid ? estado.usuarios.find((u) => u.id === extratoUid) ?? null : null;
  const resumoExtrato = useMemo(() => {
    if (!selecionado) return null;
    const vendas = periodoDados.vendas.filter((v) => v.operadorId === selecionado.id);
    const concluidas = vendas.filter((v) => v.status === "concluida");
    const canceladas = vendas.filter((v) => v.status === "cancelada");
    const porForma = FORMAS.map((forma) => {
      const lista = concluidas.filter((v) => v.pagamento === forma);
      return { forma, quantidade: lista.length, total: lista.reduce((s, v) => s + v.total, 0) };
    });
    const fiados = concluidas.filter((v) => v.pagamento === "Fiado");
    const recebimentosFiado = resumirRecebimentos(periodoDados.pagamentosFiado.filter((p) => p.operadorId ? p.operadorId === selecionado.id : p.operadorNome === selecionado.nome), periodoDados.clientes);
    const caixas = periodoDados.caixas.filter((c) => c.operadorId === selecionado.id);
    const totalVendido = concluidas.reduce((s, v) => s + v.total, 0);
    const totalDescontos = concluidas.reduce((s, v) => s + v.desconto, 0);
    const totalSangrias = caixas.reduce((s, c) => s + c.sangrias.reduce((acc, sg) => acc + sg.valor, 0), 0);
    const ranking = rankingProdutos(vendas);
    const diferenca = diferencaAcumulada(caixas);
    return { vendas, concluidas, canceladas, porForma, fiados, recebimentosFiado, caixas, totalVendido, totalDescontos, totalSangrias, ranking, diferenca };
  }, [selecionado, periodoDados]);

  const saldo = resumoExtrato?.diferenca;
  const saldoRotulo = saldo && saldo.valor < 0 ? "Quebra acumulada" : saldo && saldo.valor > 0 ? "Sobra acumulada" : "Diferença de caixa";
  const saldoCor = !saldo?.caixas ? "text-muted-foreground" : saldo.valor < 0 ? "text-destructive" : saldo.valor > 0 ? "text-warning" : "text-success";

  return <>
    <PageHeader eyebrow="Equipe e segurança" title="Funcionários" description="Cada pessoa entra com seu acesso. A equipe trabalha sem enxergar os dados sensíveis da empresa." action={<Button onClick={() => setModal(true)}><Plus className="size-4" />Novo usuário</Button>} />
    <div className="grid gap-3 sm:grid-cols-3"><StatCard label="Pessoas cadastradas" value={String(estado.usuarios.length)} detail={`${estado.usuarios.filter((u) => u.ativo).length} acessos ativos`} icon={<Users className="size-5" />} /><StatCard label="Acesso de funcionário" value="Limitado" detail="PDV, estoque, bipagem e fiado" icon={<UserRound className="size-5" />} tone="blue" /><StatCard label="Dados sensíveis" value="Bloqueados" detail="Financeiro, lucro, relatórios e auditoria" icon={<ShieldCheck className="size-5" />} tone="green" /></div>
    <div className="mt-6 grid gap-4 lg:grid-cols-2">{estado.usuarios.map((u) => <Card key={u.id} className="p-5"><div className="flex items-start gap-4"><div className={`flex size-12 shrink-0 items-center justify-center rounded-full font-display text-xl font-bold ${u.papel === "dona" ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground"}`}>{u.nome.slice(0, 1)}</div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="truncate font-display text-2xl font-semibold uppercase">{u.nome}</h2><Badge tone={u.papel === "dona" ? "gold" : "neutral"}>{u.papel === "dona" ? "Proprietária" : "Funcionário"}</Badge></div><p className="mt-1 truncate text-xs text-muted-foreground">{u.email}</p></div><Badge tone={u.ativo ? "success" : "danger"}>{u.ativo ? "Ativo" : "Inativo"}</Badge></div><div className="mt-5 grid grid-cols-2 gap-2 text-xs"><span className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3"><Check className="size-4 text-success" />Vender e abrir caixa</span><span className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3"><Check className="size-4 text-success" />Consultar estoque</span>{u.papel === "dona" ? <><span className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3"><Check className="size-4 text-success" />Ver lucro e financeiro</span><span className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3"><Check className="size-4 text-success" />Autorizar e cancelar</span></> : <><span className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3 text-muted-foreground"><X className="size-4 text-destructive" />Sem lucro e financeiro</span><span className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3 text-muted-foreground"><X className="size-4 text-destructive" />Sem relatórios e auditoria</span></>}</div><div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-4"><p className="text-[11px] text-muted-foreground">{u.ultimoAcesso ? `Último acesso ${dataCurta(u.ultimoAcesso)}` : "Ainda não acessou"}</p><div className="flex flex-wrap gap-1"><Button variant="secondary" size="sm" onClick={() => setExtratoUid(u.id)}><ReceiptText className="size-4" />Ver extrato</Button>{u.id !== usuario?.id && <><Button variant="ghost" size="sm" onClick={() => { void alternarUsuario(u.id); }}>{u.ativo ? <EyeOff className="size-4" /> : <Eye className="size-4" />}{u.ativo ? "Desativar" : "Reativar"}</Button>{!u.ativo && <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setExcluindoId(u.id)} aria-label={`Excluir ${u.nome}`}><Trash2 className="size-4" />Excluir</Button>}</>}</div></div></Card>)}</div>

    <Card className="mt-5 border-primary/20 bg-primary/5 p-5"><div className="flex gap-3"><KeyRound className="mt-1 size-5 shrink-0 text-primary" /><div><p className="font-bold">Descontos e cancelamentos protegidos</p><p className="mt-1 text-sm leading-relaxed text-muted-foreground">Funcionários aplicam até 10% de desconto. Acima disso, para cancelar uma venda ou fazer uma sangria alta, o caixa pede o PIN da proprietária. Cadastre o PIN em Financeiro → Taxas e segurança.</p></div></div></Card>

    <Modal open={modal} onClose={() => setModal(false)} title="Novo usuário" description={firebaseConfigurado ? "A conta será criada no Firebase Authentication pelo servidor do aplicativo." : "Na demonstração, o cadastro é apenas ilustrativo e local."}><div className="space-y-4"><Field label="Nome"><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></Field><Field label="E-mail de acesso"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field><Field label="Perfil"><Select value={form.papel} onChange={(e) => setForm({ ...form, papel: e.target.value as "dona" | "funcionario" })}><option value="funcionario">Funcionário — acesso limitado</option><option value="dona">Proprietária — acesso total</option></Select></Field>{firebaseConfigurado && <Field label="Senha temporária" hint="Peça para a pessoa trocar a senha no primeiro acesso."><Input type="password" minLength={8} autoComplete="new-password" value={form.senha} onChange={(e) => setForm({ ...form, senha: e.target.value })} /></Field>}<Button size="lg" className="w-full" onClick={async () => { const r = await adicionarUsuario({ nome: form.nome, email: form.email, papel: form.papel, ...(firebaseConfigurado ? { senha: form.senha } : {}) }); if (!r.ok) toast.error(r.erro); else { toast.success("Usuário cadastrado."); setModal(false); setForm({ nome: "", email: "", papel: "funcionario", senha: "" }); } }}><Plus className="size-5" />Cadastrar usuário</Button></div></Modal>

        <Modal open={excluindoId !== null} onClose={() => setExcluindoId(null)} title="Excluir usuário" description="Tem certeza que deseja apagar permanentemente este usuário?">
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">A conta será removida e o acesso cancelado em definitivo.</p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setExcluindoId(null)}>Cancelar</Button>
          <Button variant="danger" onClick={async () => { if (!excluindoId) return; await excluirUsuario(excluindoId); setExcluindoId(null); }}><Trash2 className="size-4" />Confirmar exclusão</Button>
        </div>
      </div>
    </Modal>

    <Modal open={selecionado !== null} onClose={() => setExtratoUid(null)} title={selecionado ? `Extrato de ${selecionado.nome}` : "Extrato"} description="Vendas, produtos, caixa e fiados no período selecionado." wide>
      {resumoExtrato && (
        <div className="space-y-5">
          <SeletorPeriodo seletor={seletor} carregando={carregando} atualizar={atualizar} />

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-xl bg-secondary/60 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Vendido</p><p className="mt-1 text-lg font-extrabold text-primary">{moeda(resumoExtrato.totalVendido)}</p><p className="text-[10px] text-muted-foreground">{resumoExtrato.concluidas.length} concluída(s)</p></div>
            <div className="rounded-xl bg-secondary/60 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Descontos</p><p className="mt-1 text-lg font-extrabold">{moeda(resumoExtrato.totalDescontos)}</p><p className="text-[10px] text-muted-foreground">{resumoExtrato.concluidas.filter((v) => v.desconto > 0).length} venda(s)</p></div>
            <div className="rounded-xl bg-secondary/60 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Cancelamentos</p><p className="mt-1 text-lg font-extrabold">{resumoExtrato.canceladas.length}</p><p className="text-[10px] text-muted-foreground">No período</p></div>
            <div className="rounded-xl bg-secondary/60 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Sangrias</p><p className="mt-1 text-lg font-extrabold">{moeda(resumoExtrato.totalSangrias)}</p><p className="text-[10px] text-muted-foreground">Retiradas do caixa</p></div>
            <div className="col-span-2 rounded-xl bg-secondary/60 p-3 sm:col-span-1"><p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{saldoRotulo}</p><p className={`mt-1 text-lg font-extrabold ${saldoCor}`}>{moeda(resumoExtrato.diferenca.valor)}</p><p className="text-[10px] text-muted-foreground">{resumoExtrato.diferenca.caixas} caixa(s) fechado(s)</p></div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Recebido por forma de pagamento</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {resumoExtrato.porForma.map((f) => (
                <div key={f.forma} className="rounded-xl border bg-card p-3">
                  <p className="text-[11px] font-bold">{f.forma}</p>
                  <p className="mt-1 text-base font-extrabold text-primary">{moeda(f.total)}</p>
                  <p className="text-[10px] text-muted-foreground">{f.quantidade} venda(s)</p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Caixas (abertura e fechamento)</h3>
            {resumoExtrato.caixas.length ? (
              <div className="space-y-2">
                {resumoExtrato.caixas.map((c) => (
                  <div key={c.id} className="rounded-xl border p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold">{dataCurta(c.abertoEm)} · {horaCurta(c.abertoEm)}{c.fechadoEm ? ` às ${horaCurta(c.fechadoEm)}` : ""}</p>
                      <Badge tone={c.status === "aberto" ? "success" : "neutral"}>{c.status === "aberto" ? "Aberto" : "Fechado"}</Badge>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                      <div><span className="text-muted-foreground">Iniciou com</span><p className="font-bold">{moeda(c.trocoInicial)}</p></div>
                      <div><span className="text-muted-foreground">Fechou com</span><p className="font-bold">{c.valorContado !== undefined ? moeda(c.valorContado) : "—"}</p></div>
                      <div><span className="text-muted-foreground">Diferença</span><p className={`font-bold ${c.diferenca && c.diferenca < 0 ? "text-destructive" : c.diferenca && c.diferenca > 0 ? "text-warning" : ""}`}>{c.diferenca !== undefined ? moeda(c.diferenca) : "—"}</p></div>
                      <div><span className="text-muted-foreground">Sangrias</span><p className="font-bold">{moeda(c.sangrias.reduce((s, sg) => s + sg.valor, 0))}</p></div>
                    </div>
                    {c.sangrias.length > 0 && (
                      <ul className="mt-2 space-y-1.5 border-t pt-2 text-xs">
                        {c.sangrias.map((sg) => (
                          <li key={sg.id} className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <span className="text-muted-foreground">{horaCurta(sg.data)}</span>
                              <span className="break-words">{sg.motivo}</span>
                              {sg.autorizada && selecionado?.papel !== "dona" && <Badge tone="gold">Com PIN</Badge>}
                            </div>
                            <strong className="shrink-0">{moeda(sg.valor)}</strong>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            ) : <p className="rounded-xl border p-4 text-center text-xs text-muted-foreground">Nenhum caixa registrado neste período.</p>}
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Fiados feitos ({resumoExtrato.fiados.length})</h3>
            {resumoExtrato.fiados.length ? (
              <div className="divide-y rounded-xl border">
                {resumoExtrato.fiados.map((v) => (
                  <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                    <div>
                      <p className="font-bold">{v.clienteNome ?? "Cliente não informado"}</p>
                      <p className="text-xs text-muted-foreground">{v.numero} · {dataCurta(v.data)} às {horaCurta(v.data)}</p>
                    </div>
                    <strong className="text-warning">{moeda(v.total)}</strong>
                  </div>
                ))}
              </div>
            ) : <p className="rounded-xl border p-4 text-center text-xs text-muted-foreground">Nenhum fiado realizado neste período.</p>}
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Recebimentos de fiado ({resumoExtrato.recebimentosFiado.itens.length}) · {moeda(resumoExtrato.recebimentosFiado.total)}</h3>
            {resumoExtrato.recebimentosFiado.itens.length ? (
              <div className="divide-y rounded-xl border">
                {resumoExtrato.recebimentosFiado.itens.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                    <div>
                      <p className="font-bold">{p.clienteNome}</p>
                      <p className="text-xs text-muted-foreground">{p.forma} · {dataCurta(p.data)} às {horaCurta(p.data)}</p>
                    </div>
                    <strong className="text-success">{moeda(p.valor)}</strong>
                  </div>
                ))}
              </div>
            ) : <p className="rounded-xl border p-4 text-center text-xs text-muted-foreground">Nenhum recebimento de fiado neste período.</p>}
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Ranking de produtos vendidos</h3>
            {resumoExtrato.ranking.length ? (
              <>
                <ol className="divide-y rounded-xl border">
                  {resumoExtrato.ranking.map((r, posicao) => (
                    <li key={r.chave} className="p-3 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="w-7 shrink-0 font-display text-lg font-bold text-primary">{posicao + 1}º</span>
                          <p className="min-w-0 truncate font-bold">{r.nome} <span className="font-normal text-muted-foreground">· {r.unidade}</span></p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-bold">{r.quantidade.toLocaleString("pt-BR")}×</p>
                          <p className="text-xs text-muted-foreground">{moeda(r.total)}</p>
                        </div>
                      </div>
                      <div className="mt-2 h-1 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${(r.quantidade / resumoExtrato.ranking[0]!.quantidade) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ol>
                <p className="mt-1.5 text-[10px] text-muted-foreground">Vendas concluídas, por quantidade. Valores antes dos descontos.</p>
              </>
            ) : <p className="rounded-xl border p-4 text-center text-xs text-muted-foreground">Nenhuma venda concluída neste período.</p>}
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Extrato de vendas e produtos ({resumoExtrato.vendas.length})</h3>
            {resumoExtrato.vendas.length ? (
              <div className="space-y-2">
                {resumoExtrato.vendas.map((v) => (
                  <div key={v.id} className="rounded-xl border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold">{v.numero} · {v.pagamento}{v.clienteNome ? ` (${v.clienteNome})` : ""}</p>
                        <p className="text-[11px] text-muted-foreground">{dataCurta(v.data)} às {horaCurta(v.data)}{v.desconto > 0 ? ` · Desconto ${moeda(v.desconto)}` : ""}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {v.status === "cancelada" && <Badge tone="danger">Cancelada</Badge>}
                        <strong className={v.status === "cancelada" ? "text-muted-foreground line-through" : "text-primary"}>{moeda(v.total)}</strong>
                      </div>
                    </div>
                    <ul className="mt-2 space-y-1 border-t pt-2 text-xs">
                      {v.itens.map((item, idx) => (
                        <li key={`${v.id}-${item.produtoId}-${idx}`} className="flex items-center justify-between gap-2">
                          <span className="truncate"><strong className="text-foreground">{item.quantidade}×</strong> {item.nome} <span className="capitalize text-muted-foreground">({item.unidade})</span></span>
                          <span className="shrink-0 text-muted-foreground">{moeda(item.precoUnitario * item.quantidade)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : <p className="rounded-xl border p-4 text-center text-xs text-muted-foreground">Nenhuma venda registrada neste período.</p>}
          </div>
        </div>
      )}
    </Modal>

  </>;
}

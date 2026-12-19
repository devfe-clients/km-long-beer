import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Check, Eye, EyeOff, KeyRound, Plus, ShieldCheck, Trash2, UserRound, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, Field, Input, Modal, PageHeader, Select, StatCard } from "@/components/app/ui";
import { criarHead } from "@/lib/meta";
import { dataCurta } from "@/lib/domain";
import { useApp } from "@/lib/store";
import { firebaseConfigurado } from "@/lib/firebase";

export const Route = createFileRoute("/funcionarios")({ head: () => criarHead("Funcionários", "Usuários, acessos individuais e permissões da equipe."), component: Funcionarios });

function Funcionarios() {
  const { estado, usuario, adicionarUsuario, alternarUsuario, excluirUsuario } = useApp();
  const [modal, setModal] = useState(false);
  const [excluindoId, setExcluindoId] = useState<string | null>(null);
  const [form, setForm] = useState({ nome: "", email: "", papel: "funcionario" as "dona" | "funcionario", senha: "" });
  return <>
    <PageHeader eyebrow="Equipe e segurança" title="Funcionários" description="Cada pessoa entra com seu acesso. A equipe trabalha sem enxergar os dados sensíveis da empresa." action={<Button onClick={() => setModal(true)}><Plus className="size-4" />Novo usuário</Button>} />
    <div className="grid gap-3 sm:grid-cols-3"><StatCard label="Pessoas cadastradas" value={String(estado.usuarios.length)} detail={`${estado.usuarios.filter((u) => u.ativo).length} acessos ativos`} icon={<Users className="size-5" />} /><StatCard label="Acesso de funcionário" value="Limitado" detail="PDV, estoque, bipagem e fiado" icon={<UserRound className="size-5" />} tone="blue" /><StatCard label="Dados sensíveis" value="Bloqueados" detail="Financeiro, lucro, relatórios e auditoria" icon={<ShieldCheck className="size-5" />} tone="green" /></div>
    <div className="mt-6 grid gap-4 lg:grid-cols-2">{estado.usuarios.map((u) => <Card key={u.id} className="p-5"><div className="flex items-start gap-4"><div className={`flex size-12 shrink-0 items-center justify-center rounded-full font-display text-xl font-bold ${u.papel === "dona" ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground"}`}>{u.nome.slice(0, 1)}</div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="truncate font-display text-2xl font-semibold uppercase">{u.nome}</h2><Badge tone={u.papel === "dona" ? "gold" : "neutral"}>{u.papel === "dona" ? "Proprietária" : "Funcionário"}</Badge></div><p className="mt-1 truncate text-xs text-muted-foreground">{u.email}</p></div><Badge tone={u.ativo ? "success" : "danger"}>{u.ativo ? "Ativo" : "Inativo"}</Badge></div><div className="mt-5 grid grid-cols-2 gap-2 text-xs"><span className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3"><Check className="size-4 text-success" />Vender e abrir caixa</span><span className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3"><Check className="size-4 text-success" />Consultar estoque</span>{u.papel === "dona" ? <><span className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3"><Check className="size-4 text-success" />Ver lucro e financeiro</span><span className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3"><Check className="size-4 text-success" />Autorizar e cancelar</span></> : <><span className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3 text-muted-foreground"><X className="size-4 text-destructive" />Sem lucro e financeiro</span><span className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3 text-muted-foreground"><X className="size-4 text-destructive" />Sem relatórios e auditoria</span></>}</div><div className="mt-4 flex items-center justify-between border-t pt-4"><p className="text-[11px] text-muted-foreground">{u.ultimoAcesso ? `Último acesso ${dataCurta(u.ultimoAcesso)}` : "Ainda não acessou"}</p>{u.id !== usuario?.id && <div className="flex gap-1"><Button variant="ghost" size="sm" onClick={() => { void alternarUsuario(u.id); }}>{u.ativo ? <EyeOff className="size-4" /> : <Eye className="size-4" />}{u.ativo ? "Desativar" : "Reativar"}</Button>{!u.ativo && <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setExcluindoId(u.id)} aria-label={`Excluir ${u.nome}`}><Trash2 className="size-4" />Excluir</Button>}</div>}</div></Card>)}</div>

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

  </>;
}

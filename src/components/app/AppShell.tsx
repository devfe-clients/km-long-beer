import { Link, useRouterState } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import {
  Activity, BarChart3, Beer, Bell, ChevronDown, CircleDollarSign, CloudOff, LayoutDashboard, LogOut,
  Menu, Package, Plus, ScanBarcode, ShieldCheck, ShoppingCart, Store, Users, Wallet, Wifi, X,
} from "lucide-react";
import { toast } from "sonner";
const logo = { url: "/android-chrome-512x512.png" };
import { cn } from "@/lib/utils";
import { useApp } from "@/lib/store";
import { firebaseConfigurado } from "@/lib/firebase";
import { Button } from "./ui";
import { LoginScreen } from "./LoginScreen";

type Item = { to: string; label: string; icon: typeof Package; dona?: boolean };
const grupos: { titulo: string; itens: Item[] }[] = [
  { titulo: "Trabalho", itens: [
    { to: "/", label: "Visão geral", icon: LayoutDashboard },
    { to: "/pdv", label: "PDV / Caixa", icon: ShoppingCart },
    { to: "/fiado", label: "Fiado", icon: CircleDollarSign },
  ] },
  { titulo: "Produtos", itens: [
    { to: "/estoque", label: "Estoque", icon: Package },
    { to: "/bipagem", label: "Bipagem", icon: ScanBarcode },
    { to: "/fornecedores", label: "Fornecedores", icon: Beer },
  ] },
  { titulo: "Administração", itens: [
    { to: "/financeiro", label: "Financeiro", icon: Wallet, dona: true },
    { to: "/relatorio", label: "Relatórios", icon: BarChart3, dona: true },
    { to: "/funcionarios", label: "Funcionários", icon: Users, dona: true },
    { to: "/auditoria", label: "Registro de atividades", icon: Activity, dona: true },
  ] },
];
const itens = grupos.flatMap((g) => g.itens);

function Marca({ compacta = false }: { compacta?: boolean }) {
  return <div className="flex items-center gap-3">
    <img src={logo.url} width={64} height={64} fetchPriority="high" alt="Km Long Beer — Adega e Conveniência" className={cn("shrink-0 rounded-full border border-primary/25 object-cover", compacta ? "size-10" : "size-14")} />
    <div className="min-w-0 leading-none"><p className="truncate font-display text-xl font-bold uppercase tracking-[0.08em] text-foreground">Km Long Beer</p><p className="mt-1 text-[9px] font-bold uppercase tracking-[0.24em] text-primary">Adega e conveniência</p></div>
  </div>;
}

function Navegacao({ fechar }: { fechar?: (() => void) | undefined }) {
  const { usuario } = useApp();
  const path = useRouterState({ select: (s) => s.location.pathname });
  return <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5 scrollbar-subtle">
    {grupos.map((grupo) => {
      const permitidos = grupo.itens.filter((i) => !i.dona || usuario?.papel === "dona");
      if (!permitidos.length) return null;
      return <div key={grupo.titulo}>
        <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">{grupo.titulo}</p>
        <div className="space-y-1">{permitidos.map((item) => {
          const ativo = item.to === "/" ? path === "/" : path.startsWith(item.to);
          return <Link key={item.to} to={item.to} onClick={fechar} className={cn("flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors", ativo ? "bg-primary text-primary-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground")}>
            <item.icon className="size-[18px]" strokeWidth={ativo ? 2.4 : 1.8} />{item.label}
          </Link>;
        })}</div>
      </div>;
    })}
  </nav>;
}

function Lateral({ fechar }: { fechar?: (() => void) | undefined }) {
  const { usuario, sair, restaurarDemonstracao } = useApp();
  return <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
    <div className="border-b border-sidebar-border px-5 py-5"><Marca /></div>
    <Navegacao fechar={fechar} />
    <div className="border-t border-sidebar-border p-3">
      <div className="mb-2 flex items-center gap-3 rounded-xl bg-sidebar-accent/60 p-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-display text-lg font-bold text-primary-foreground">{usuario?.nome.slice(0, 1)}</div>
        <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{usuario?.nome}</p><p className="text-[11px] text-muted-foreground">{usuario?.papel === "dona" ? "Proprietária" : "Funcionário"}</p></div>
        <Button variant="ghost" size="icon" className="size-9" onClick={sair} aria-label="Sair do sistema"><LogOut className="size-4" /></Button>
      </div>
      {!firebaseConfigurado && <button onClick={restaurarDemonstracao} className="w-full rounded-lg px-3 py-2 text-left text-[10px] text-muted-foreground hover:text-foreground">Restaurar dados de demonstração</button>}
    </div>
  </div>;
}

function SeletorLoja() {
  const { estado, lojaAtual, trocarLoja, adicionarLoja, usuario } = useApp();
  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState("");
  return <div className="relative flex items-center gap-2">
    <Store className="size-4 shrink-0 text-primary" />
    <select aria-label="Loja atual" value={lojaAtual.id} onChange={(e) => { if (e.target.value === "nova") setCriando(true); else trocarLoja(e.target.value); }} className="max-w-40 appearance-none truncate rounded-lg bg-transparent py-2 pr-6 text-sm font-bold outline-none">
      {estado.lojas.map((l) => <option key={l.id} value={l.id} className="bg-popover">{l.apelido}</option>)}
      {usuario?.papel === "dona" && <option value="nova" className="bg-popover">+ Adicionar loja</option>}
    </select>
    <ChevronDown className="pointer-events-none -ml-7 size-4 text-muted-foreground" />
    {criando && <div className="absolute left-0 top-12 z-50 w-80 rounded-2xl border bg-popover p-4 shadow-2xl">
      <div className="mb-3 flex items-center justify-between"><p className="font-bold">Adicionar uma loja</p><button aria-label="Fechar" onClick={() => setCriando(false)}><X className="size-4" /></button></div>
      <input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Km Long Beer — Centro" aria-label="Nome da nova loja" className="min-h-11 w-full rounded-xl border bg-background px-3 text-sm" />
      <Button className="mt-3 w-full" onClick={() => { if (nome.trim()) { adicionarLoja(nome, nome); setNome(""); setCriando(false); } }}><Plus className="size-4" />Criar loja</Button>
    </div>}
  </div>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { usuario, carregando, online, dados } = useApp();
  const [menu, setMenu] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });
  if (carregando) return <div className="flex min-h-screen items-center justify-center bg-background"><img src={logo.url} width={88} height={88} alt="Km Long Beer" className="animate-pulse rounded-full" /></div>;
  if (!usuario) return <LoginScreen />;
  const atual = itens.find((i) => i.to !== "/" && path.startsWith(i.to)) ?? itens[0];
  const bloqueado = atual?.dona && usuario.papel !== "dona";
  const alertas = dados.produtos.filter((p) => p.estoque <= p.estoqueMinimo).length;

  return <div className="min-h-screen w-full overflow-x-hidden bg-background">
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-sidebar-border lg:block"><Lateral /></aside>
    {menu && <div className="fixed inset-0 z-[70] bg-black/70 lg:hidden" onMouseDown={(e) => { if (e.target === e.currentTarget) setMenu(false); }}><aside className="h-full w-[86vw] max-w-72 border-r border-sidebar-border"><div className="absolute left-[min(74vw,15rem)] top-4"><Button variant="secondary" size="icon" onClick={() => setMenu(false)} aria-label="Fechar menu"><X /></Button></div><Lateral fechar={() => setMenu(false)} /></aside></div>}
    <div className="lg:pl-64">
      <header className="sticky top-0 z-30 flex h-[70px] items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMenu(true)} aria-label="Abrir menu"><Menu /></Button>
        <div className="hidden md:block"><SeletorLoja /></div>
        <div className="md:hidden"><Marca compacta /></div>
        <div className="ml-auto flex items-center gap-2">
          <div className={cn("hidden items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-bold sm:flex", online ? "bg-success/10 text-success" : "bg-warning/10 text-warning")}>
            {online ? <Wifi className="size-3.5" /> : <CloudOff className="size-3.5" />}{online ? (firebaseConfigurado ? "Sincronizado" : "Prévia local") : "Offline · salvando aqui"}
          </div>
          <Button variant="ghost" size="icon" className="relative" aria-label={`${alertas} alertas de estoque`} onClick={() => toast.info(alertas ? `${alertas} produtos precisam de reposição. Veja o Estoque.` : "Nenhum alerta no momento.")}><Bell className="size-5" />{alertas > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-destructive" />}</Button>
          <Link to="/pdv" className="hidden min-h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground sm:inline-flex"><ShoppingCart className="size-4" />Vender</Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1600px] p-4 pb-28 sm:p-6 sm:pb-28 lg:p-8 lg:pb-10">
        {bloqueado ? <div className="mx-auto mt-20 max-w-md text-center"><ShieldCheck className="mx-auto size-12 text-primary" /><h1 className="mt-5 text-3xl font-semibold uppercase">Área da proprietária</h1><p className="mt-3 text-sm leading-relaxed text-muted-foreground">Este acesso protege informações sensíveis. No Firebase, o bloqueio também acontece no banco de dados.</p><Link to="/" className="mt-6 inline-flex rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground">Voltar ao início</Link></div> : children}
      </main>
    </div>
    <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-sidebar/98 px-1 pb-[env(safe-area-inset-bottom)] lg:hidden">
      {[{ to: "/", label: "Início", icon: LayoutDashboard }, { to: "/pdv", label: "Vender", icon: ShoppingCart }, { to: "/estoque", label: "Estoque", icon: Package }, { to: "/fiado", label: "Fiado", icon: CircleDollarSign }].map((item) => <Link key={item.to} to={item.to} className={cn("flex min-h-[66px] flex-col items-center justify-center gap-1 text-[10px] font-bold", (item.to === "/" ? path === "/" : path.startsWith(item.to)) ? "text-primary" : "text-muted-foreground")}><item.icon className="size-5" />{item.label}</Link>)}
      <button onClick={() => setMenu(true)} className="flex min-h-[66px] flex-col items-center justify-center gap-1 text-[10px] font-bold text-muted-foreground"><Menu className="size-5" />Menu</button>
    </nav>
  </div>;
}

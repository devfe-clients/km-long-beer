import { toast } from "sonner";
import { useState } from "react";
import { LockKeyhole, ShieldCheck, ShoppingCart, WifiOff } from "lucide-react";
import logo from "@/assets/km-long-beer-logo.png.asset.json";
import { useApp } from "@/lib/store";
import { firebaseConfigurado } from "@/lib/firebase";
import { Button, Field, Input } from "./ui";

export function LoginScreen() {
  const { entrarDemo, entrar, redefinirSenha } = useApp();
  const [enviando, setEnviando] = useState(false);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  return <main className="grid min-h-screen bg-background lg:grid-cols-[1.05fr_0.95fr]">
    <section className="relative hidden overflow-hidden border-r border-border bg-sidebar p-12 lg:flex lg:flex-col lg:justify-between">
      <div className="absolute -right-28 -top-28 size-96 rounded-full border-[60px] border-primary/5" />
      <div className="flex items-center gap-4"><img src={logo.url} width={86} height={86} fetchPriority="high" alt="Km Long Beer" className="rounded-full" /><div><p className="font-display text-4xl font-bold uppercase tracking-wide">Km Long Beer</p><p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Adega e conveniência</p></div></div>
      <div className="relative max-w-xl"><p className="mb-4 text-xs font-bold uppercase tracking-[0.24em] text-primary">Sua operação, sem complicação</p><h1 className="font-display text-6xl font-semibold uppercase leading-[0.95]">Venda rápida.<br />Gestão completa.</h1><p className="mt-6 max-w-md text-base leading-relaxed text-muted-foreground">Caixa, estoque, fiado e resultados em um só lugar — no computador, tablet ou celular.</p></div>
      <div className="flex gap-6 text-xs font-semibold text-muted-foreground"><span className="flex items-center gap-2"><ShoppingCart className="size-4 text-primary" />PDV ágil</span><span className="flex items-center gap-2"><WifiOff className="size-4 text-primary" />Funciona offline</span><span className="flex items-center gap-2"><ShieldCheck className="size-4 text-primary" />Dados protegidos</span></div>
    </section>
    <section className="flex items-center justify-center p-5 sm:p-10">
      <div className="w-full max-w-md">
        <img src={logo.url} width={92} height={92} fetchPriority="high" alt="Km Long Beer" className="mx-auto mb-6 rounded-full lg:hidden" />
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Bem-vinda de volta</p><h2 className="mt-2 text-4xl font-semibold uppercase">Entrar no sistema</h2><p className="mt-2 text-sm text-muted-foreground">Use seu acesso para abrir o turno de trabalho.</p>
        {firebaseConfigurado ? <form className="mt-8 space-y-4" onSubmit={async (e) => { e.preventDefault(); setEnviando(true); try { await entrar(email, senha); } catch { toast.error("Não foi possível entrar. Confira seu e-mail, senha e acesso."); } finally { setEnviando(false); } }}>
          <Field label="E-mail"><Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@exemplo.com" /></Field>
          <Field label="Senha"><Input type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Sua senha" /></Field>
          <Button size="lg" className="w-full" type="submit" disabled={enviando}><LockKeyhole className="size-5" />Entrar com Firebase</Button>
          <Button variant="ghost" className="w-full" type="button" onClick={async () => { if (!email) { toast.error("Informe seu e-mail para recuperar a senha."); return; } try { await redefinirSenha(email); toast.success("Confira seu e-mail para redefinir a senha."); } catch { toast.error("Não foi possível enviar. Confira o e-mail e a conexão."); } }}>Esqueci minha senha</Button>
        </form> : <div className="mt-8 space-y-4">
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-xs leading-relaxed text-muted-foreground"><strong className="text-primary">Modo demonstração:</strong> os nomes, produtos e valores são fictícios e ficam somente neste aparelho.</div>
          <Button size="lg" className="w-full" onClick={() => entrarDemo("dona")}><ShieldCheck className="size-5" />Entrar como proprietária</Button>
          <Button size="lg" variant="secondary" className="w-full" onClick={() => entrarDemo("funcionario")}><ShoppingCart className="size-5" />Entrar como funcionário</Button>
        </div>}
        <p className="mt-8 text-center text-[11px] leading-relaxed text-muted-foreground">Acesso individual. Atividades importantes ficam registradas para a proprietária.</p>
      </div>
    </section>
  </main>;
}

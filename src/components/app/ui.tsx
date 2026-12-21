import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { AlertCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";

export function Button({ className, variant = "primary", size = "md", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "outline";
  size?: "sm" | "md" | "lg" | "icon";
}) {
  return <button className={cn(
    "inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-45",
    variant === "primary" && "bg-primary text-primary-foreground shadow-[0_8px_24px_-12px_var(--color-primary)] hover:brightness-105 active:scale-[0.98]",
    variant === "secondary" && "bg-secondary text-secondary-foreground hover:bg-accent",
    variant === "ghost" && "text-muted-foreground hover:bg-secondary hover:text-foreground",
    variant === "danger" && "bg-destructive text-destructive-foreground hover:brightness-110",
    variant === "outline" && "border border-border bg-transparent text-foreground hover:bg-secondary",
    size === "sm" && "min-h-9 px-3 text-xs",
    size === "md" && "min-h-11 px-4 text-sm",
    size === "lg" && "min-h-14 px-6 text-base",
    size === "icon" && "size-11 p-0",
    className,
  )} {...props} />;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("rounded-2xl border border-border bg-card text-card-foreground shadow-[0_18px_45px_-30px_oklch(0_0_0/70%)]", className)}>{children}</section>;
}

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "success" | "warning" | "danger" | "gold" | "info"; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold leading-none",
    tone === "neutral" && "bg-secondary text-secondary-foreground",
    tone === "success" && "bg-success/15 text-success",
    tone === "warning" && "bg-warning/15 text-warning",
    tone === "danger" && "bg-destructive/15 text-destructive",
    tone === "gold" && "bg-primary/15 text-primary",
    tone === "info" && "bg-info/15 text-info", className)}>{children}</span>;
}

export function PageHeader({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description: string; action?: ReactNode }) {
  return <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      {eyebrow && <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.2em] text-primary">{eyebrow}</p>}
      <h1 className="text-3xl font-semibold uppercase leading-none tracking-tight sm:text-4xl">{title}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
    </div>
    {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
  </div>;
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("min-h-12 w-full rounded-xl border border-input bg-background px-3.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/15", className)} {...props} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn("min-h-12 w-full rounded-xl border border-input bg-background px-3.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15", className)} {...props}>{children}</select>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="block space-y-2 text-sm font-semibold text-foreground"><span>{label}</span>{children}{hint && <span className="block text-xs font-normal text-muted-foreground">{hint}</span>}</label>;
}

export function Modal({ open, onClose, title, description, children, wide = false }: { open: boolean; onClose: () => void; title: string; description?: string | undefined; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const scrollOriginal = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = scrollOriginal;
    };
  }, [open]);

  if (!open) return null;
  return <div className="fixed inset-0 z-80 flex items-end justify-center overscroll-contain bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-5" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div role="dialog" aria-modal="true" aria-label={title} className={cn("max-h-[92dvh] w-full overscroll-contain overflow-y-auto rounded-t-3xl border border-border bg-popover p-5 shadow-2xl sm:rounded-3xl sm:p-6", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}>
      <div className="mb-5 flex items-start justify-between gap-4">
        <div><h2 className="text-2xl font-semibold uppercase tracking-wide">{title}</h2>{description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}</div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar janela"><X className="size-5" /></Button>
      </div>
      {children}
    </div>
  </div>;
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description: string; action?: ReactNode }) {
  return <div className="flex min-h-56 flex-col items-center justify-center px-6 py-10 text-center">
    <div className="mb-4 rounded-2xl bg-secondary p-4 text-muted-foreground">{icon ?? <AlertCircle className="size-7" />}</div>
    <h3 className="text-xl font-semibold uppercase">{title}</h3><p className="mt-2 max-w-sm text-sm text-muted-foreground">{description}</p>{action && <div className="mt-5">{action}</div>}
  </div>;
}

export function StatCard({ label, value, detail, icon, tone = "gold" }: { label: string; value: string; detail: string; icon: ReactNode; tone?: "gold" | "green" | "red" | "blue" }) {
  return <Card className="relative overflow-hidden p-3 sm:p-5">
    <div className={cn("absolute inset-y-0 left-0 w-1", tone === "gold" && "bg-primary", tone === "green" && "bg-success", tone === "red" && "bg-destructive", tone === "blue" && "bg-info")} />
    <div className="flex items-start justify-between gap-3"><p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p><span className={cn("rounded-xl p-2", tone === "gold" && "bg-primary/10 text-primary", tone === "green" && "bg-success/10 text-success", tone === "red" && "bg-destructive/10 text-destructive", tone === "blue" && "bg-info/10 text-info")}>{icon}</span></div>
    <p className="mt-4 truncate text-lg font-extrabold tracking-tight sm:text-[1.7rem]">{value}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p>
  </Card>;
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return <div className={cn("h-2 overflow-hidden rounded-full bg-secondary", className)}><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>;
}

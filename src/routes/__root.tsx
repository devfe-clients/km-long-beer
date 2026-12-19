import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Outlet, Link, createRootRouteWithContext, useRouter, HeadContent, Scripts, type ErrorComponentProps } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "sonner";
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { AppProvider } from "../lib/store";
import { AppShell } from "../components/app/AppShell";
import { configurarPWA } from "../lib/pwa";

function NotFoundComponent() {
  return <div className="flex min-h-[70vh] items-center justify-center px-4"><div className="max-w-md text-center"><h1 className="font-display text-7xl font-bold text-primary">404</h1><h2 className="mt-4 text-3xl font-semibold uppercase">Página não encontrada</h2><p className="mt-2 text-sm text-muted-foreground">Este endereço não existe ou foi movido.</p><Link to="/" className="mt-6 inline-flex rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground">Voltar ao início</Link></div></div>;
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => { reportLovableError(error, { boundary: "tanstack_root_error_component" }); }, [error]);
  return <div className="flex min-h-screen items-center justify-center bg-background px-4"><div className="max-w-md text-center"><h1 className="text-3xl font-semibold uppercase">Não foi possível carregar</h1><p className="mt-3 text-sm text-muted-foreground">Tente novamente. Seus lançamentos locais continuam salvos neste aparelho.</p><div className="mt-6 flex justify-center gap-2"><button onClick={() => { router.invalidate(); reset(); }} className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground">Tentar novamente</button><Link to="/" className="rounded-xl border px-5 py-3 text-sm font-bold">Ir ao início</Link></div></div></div>;
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" }, { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Km Long Beer | Gestão da Adega" }, { name: "description", content: "Vendas, caixa, estoque, fiado e gestão completa da Km Long Beer." },
      { name: "theme-color", content: "#171510" }, { name: "apple-mobile-web-app-capable", content: "yes" },
      { property: "og:title", content: "Km Long Beer | Gestão da Adega" }, { property: "og:description", content: "Venda rápida e gestão completa da sua adega." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", sizes: "any" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32x32.png" },
      { rel: "icon", type: "image/png", sizes: "16x16", href: "/favicon-16x16.png" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" }, { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700;800&family=Manrope:wght@400;500;600;700;800&display=swap" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return <html lang="pt-BR" className="dark"><head><HeadContent /></head><body>{children}<Scripts /></body></html>;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useEffect(() => { void configurarPWA(); }, []);
  return <QueryClientProvider client={queryClient}><AppProvider><AppShell><Outlet /></AppShell><Toaster position="top-center" richColors closeButton /></AppProvider></QueryClientProvider>;
}

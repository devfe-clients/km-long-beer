import { registerSW } from "virtual:pwa-register";

function contextoRecusado() {
  const hostname = window.location.hostname.toLowerCase();
  const previewLovable = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(hostname.split(".")[0] ?? "");
  const dominioPlataforma = hostname.endsWith(".lovable.app") || hostname.endsWith(".gpt-eng.com") || hostname.endsWith(".gptengineer.run");
  return !import.meta.env.PROD
    || window.self !== window.top
    || (dominioPlataforma && previewLovable)
    || hostname === "project--c9341110-8c16-477c-83cb-1a190eeb630c-dev.lovable.app"
    || hostname === "lovableproject.com" || hostname.endsWith(".lovableproject.com")
    || hostname === "lovableproject-dev.com" || hostname.endsWith(".lovableproject-dev.com")
    || hostname === "beta.lovable.dev" || hostname.endsWith(".beta.lovable.dev")
    || new URLSearchParams(window.location.search).get("sw") === "off";
}

async function removerWorkerLocal() {
  if (!("serviceWorker" in navigator)) return;
  const registros = await navigator.serviceWorker.getRegistrations();
  await Promise.all(registros.filter((r) => r.active?.scriptURL.endsWith("/sw.js") || r.waiting?.scriptURL.endsWith("/sw.js") || r.installing?.scriptURL.endsWith("/sw.js")).map((r) => r.unregister()));
}

export async function configurarPWA() {
  if (contextoRecusado()) {
    await removerWorkerLocal();
    return;
  }
  registerSW({ immediate: true });
  try {
    const registration = await navigator.serviceWorker.ready;
    const cache = await caches.open(`workbox-runtime-${registration.scope}`);
    await cache.add(window.location.pathname);
  } catch {
    // A navegação já fica protegida pelo runtime do Workbox; esta adição é apenas antecipada.
  }
}

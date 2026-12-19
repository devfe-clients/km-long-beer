// A configuração Lovable já inclui React, TanStack Start, Tailwind e aliases.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";
import { loadEnv } from "vite";

// Tudo que começa com VITE_ vai para o navegador: interrompe o build se uma credencial cair aí.
const ambiente = loadEnv(process.env["NODE_ENV"] ?? "development", process.cwd(), "");
for (const [nome, valor] of Object.entries(ambiente)) {
  if (nome.startsWith("VITE_") && (/PRIVATE_KEY|SERVICE_ACCOUNT|CLIENT_EMAIL/.test(nome) || /PRIVATE KEY|"private_key"/.test(valor)))
    throw new Error(`${nome} exporia uma credencial do servidor. Remova o prefixo VITE_.`);
}
// Em desenvolvimento o Vite só expõe VITE_*; a API local precisa das variáveis do servidor.
for (const [nome, valor] of Object.entries(ambiente)) if (/^(FIREBASE_|GOOGLE_APPLICATION_CREDENTIALS$)/.test(nome)) process.env[nome] ??= valor;

export default defineConfig({
  tanstackStart: { server: { entry: "server" } },
  // São Paulo, ao lado do Firestore (southamerica-east1): cada operação faz várias idas ao banco.
  // O tipo do wrapper não declara `vercel`, mas repassa a opção ao Nitro.
  // firebase-admin usa gRPC/CommonJS e quebra se for empacotado; vai copiado em node_modules.
  nitro: { preset: "vercel", traceDeps: ["firebase-admin", "@google-cloud/firestore"], vercel: { functions: { regions: ["gru1"] } } } as { preset: string },
  vite: {
    plugins: [
      VitePWA({
        strategies: "generateSW",
        registerType: "autoUpdate",
        injectRegister: null,
        devOptions: { enabled: false },
        outDir: "dist/client",
        filename: "sw.js",
        manifest: false,
        includeAssets: ["favicon.ico", "favicon-16x16.png", "favicon-32x32.png", "android-chrome-192x192.png", "android-chrome-512x512.png", "apple-touch-icon.png"],
        workbox: {
          navigateFallback: null,
          runtimeCaching: [
            {
              urlPattern: ({ request, url }) => request.mode === "navigate" && !url.pathname.startsWith("/~oauth"),
              handler: "NetworkFirst",
            },
            {
              urlPattern: ({ request, url }) => url.origin === location.origin && ["script", "style", "worker", "font"].includes(request.destination) && /\/assets\/.+-[A-Za-z0-9_-]{8,}\./.test(url.pathname),
              handler: "CacheFirst",
              options: { cacheName: "km-long-assets", expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 30 } },
            },
          ],
        },
      }),
    ],
  },
});

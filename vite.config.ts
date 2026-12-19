// A configuração Lovable já inclui React, TanStack Start, Tailwind e aliases.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  tanstackStart: { server: { entry: "server" } },
  nitro: { preset: "vercel" },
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
        includeAssets: ["favicon.png", "icon-192.png", "icon-512.png", "apple-touch-icon.png"],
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

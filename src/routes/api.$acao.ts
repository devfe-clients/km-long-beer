import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/$acao")({
  server: {
    handlers: {
      // Carregado sob demanda: as páginas não pagam o custo do firebase-admin na partida.
      POST: async ({ request, params }) => (await import("@/lib/servidor/api.server")).atenderApi(request, params.acao),
    },
  },
});

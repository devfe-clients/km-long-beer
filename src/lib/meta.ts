export function criarHead(titulo: string, descricao: string) {
  return {
    meta: [
      { title: `${titulo} | Km Long Beer` },
      { name: "description", content: descricao },
      { property: "og:title", content: `${titulo} | Km Long Beer` },
      { property: "og:description", content: descricao },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  };
}

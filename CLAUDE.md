# CLAUDE.md — Diretrizes para Claude Code (Km Long Beer)

## Visão Geral do Projeto
Sistema de gestão e PDV para a adega e conveniência **Km Long Beer**.
- **Frontend / Full-stack:** TanStack Start v1 (React 19, Vite, Tailwind CSS v4, shadcn/ui customizado).
- **Backend / Banco de Dados:** Firebase Authentication e Cloud Firestore (região `southamerica-east1`).
- **API do servidor:** rota `/api/$acao` (TanStack Start) com `firebase-admin`, em `src/lib/servidor/*.server.ts`. Regras de negócio compartilhadas em `functions/operations.mjs`. Sem Cloud Functions: o projeto fica no plano Spark.
- **Hospedagem:** Vercel (preset Nitro `vercel`).
- **NUNCA UTILIZAR:** Supabase ou Lovable Cloud. O projeto é estritamente Firebase.

## Comandos Principais
- Instalar dependências: `bun install` (ou `npm install`)
- Executar em desenvolvimento: `bun run dev` (porta local 8080)
- Executar testes: `bun test`
- Build de produção: `bun run build`

## Arquitetura de Segurança e Permissões
1. **Papeis de Usuário:** `dona` e `funcionario`.
2. **Separação de Dados Sensíveis:**
   - Custos de produtos ficam em `lojas/{lojaId}/custosProdutos/{produtoId}` (bloqueado para funcionários via Firestore Rules).
   - Métricas de lucro e taxas de vendas ficam em `lojas/{lojaId}/vendasFinanceiro/{vendaId}` (somente dona).
   - Compras, fornecedores, movimentações de auditoria e relatórios financeiros completos são restritos à `dona`.
3. **Mutações Críticas:** Toda operação financeira e de estoque passa pela ação `operar` da API com transação atômica, validação Zod e checagem de papel no servidor.

## Convenções de Código
- Rotas TanStack em `src/routes/`. Cada rota de conteúdo possui sua função `head()` para metadados.
- Cores e design: Usar variáveis semânticas do Tailwind v4 definidas em `src/styles.css` (tema escuro com detalhes dourados `#D4AF37`, fontes Barlow Condensed e Manrope). Nunca aplicar classes fixas como `bg-black` ou `text-white` sem semântica.
- Não gerar novas imagens para a marca; utilizar sempre o ativo oficial em `src/assets/km-long-beer-logo.png.asset.json` ou `/android-chrome-512x512.png`.
- Manter compatibilidade com o modo demonstração local (`src/lib/store.tsx`) quando as chaves do Firebase ainda não estiverem preenchidas no `.env`.

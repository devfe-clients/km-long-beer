# Km Long Beer — aplicação das chaves

## 1. Firebase

1. Crie um projeto Firebase exclusivo para a Km Long Beer. Não reutilize o projeto do Adriano Auto Som.
2. Em **Authentication → Sign-in method**, ative **E-mail/senha**.
3. Crie um banco **Cloud Firestore** em modo de produção.
4. Em **Configurações do projeto → Seus aplicativos → Web**, registre o app e copie os seis valores para as variáveis `VITE_FIREBASE_*` descritas em `.env.example`. Essas chaves identificam o app web; a proteção dos dados está em `firestore.rules`.
5. Publique as regras com `npx firebase-tools deploy --only firestore:rules` após escolher o projeto com `npx firebase-tools use <project-id>`.
6. Crie a conta da proprietária em Authentication. Depois crie os documentos `usuarios/{uid}`, `papeis/{uid}` e `sistema/instalacao` no mesmo lote, usando o UID real. O papel fica somente em `papeis/{uid}`, separado do perfil.
7. Cadastre funcionários pela tela **Funcionários**. Nunca salve senhas no Firestore.

## 2. Vercel

1. Importe o repositório na Vercel e mantenha `bun run build` como comando de build.
2. O arquivo `vite.config.ts` usa o preset Nitro `vercel`; o resultado é emitido em `.vercel/output`.
3. Cadastre as variáveis `VITE_FIREBASE_*` nos ambientes Production e Preview.
4. Faça o deploy. O domínio público da Vercel fica apto a registrar o service worker; a prévia do Lovable não registra cache offline.
5. Confirme no Firebase em **Authentication → Settings → Authorized domains** o domínio final da Vercel.

## 3. Checklist de segurança

- Funcionário não lista vendas, financeiro, custos, compras, recebimentos de fiado nem auditoria.
- Funcionário lê somente o próprio caixa e a própria venda pelo documento direto.
- Custos e o resultado financeiro das vendas ficam em coleções separadas, legíveis somente pela dona.
- Desconto acima de 10% e cancelamento exigem sessão com papel `dona` validado pelo Firestore.
- Auditoria e movimentações não podem ser editadas após criadas.
- Todas as demais rotas do banco são negadas por padrão.

A conexão real e as regras precisam ser testadas com o Firebase próprio depois que as chaves forem aplicadas. A prévia sem configuração usa dados locais fictícios.

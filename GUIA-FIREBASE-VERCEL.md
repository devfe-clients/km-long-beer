# Km Long Beer — aplicação das chaves

## 1. Firebase

1. Crie um projeto Firebase exclusivo para a Km Long Beer. Não reutilize o projeto do Adriano Auto Som.
2. Em **Authentication → Sign-in method**, ative **E-mail/senha**.
3. Crie um banco **Cloud Firestore** em modo de produção.
4. Em **Configurações do projeto → Seus aplicativos → Web**, registre o app e copie os seis valores para as variáveis `VITE_FIREBASE_*` descritas em `.env.example`. Essas chaves identificam o app web; a proteção dos dados está em `firestore.rules`.
5. Instale as dependências de `functions/` com `bun install --cwd functions`. Publique as funções, regras e índices com `npx firebase-tools deploy --only functions,firestore` após escolher o projeto com `npx firebase-tools use <project-id>`.
6. Execute `functions/setup-owner.mjs` localmente com uma conta de serviço via `GOOGLE_APPLICATION_CREDENTIALS` e as variáveis `KM_OWNER_EMAIL`, `KM_OWNER_PASSWORD` e `KM_OWNER_NAME`. Nunca coloque a conta de serviço ou a senha no repositório. O script cria a conta, o perfil, o papel separado e a loja principal de forma segura.
7. Cadastre funcionários pela tela **Funcionários**. Nunca salve senhas no Firestore.

## 2. Vercel

1. Importe o repositório na Vercel e mantenha `bun run build` como comando de build.
2. O arquivo `vite.config.ts` usa o preset Nitro `vercel`; o resultado é emitido em `.vercel/output`.
3. Cadastre as variáveis `VITE_FIREBASE_*` nos ambientes Production e Preview.
4. Faça o deploy. O domínio público da Vercel fica apto a registrar o service worker; a prévia do Lovable não registra cache offline.
5. Confirme no Firebase em **Authentication → Settings → Authorized domains** o domínio final da Vercel.

## 3. Checklist de segurança

- Funcionário consulta somente suas próprias vendas, caixas e recebimentos; não lê financeiro, custos, compras nem auditoria.
- Todas as gravações diretas são negadas. As funções validam a sessão, o papel, a loja e os dados antes de gravar.
- Custos e o resultado financeiro das vendas ficam em coleções separadas, legíveis somente pela dona.
- Desconto acima de 10% e cancelamento exigem sessão com papel `dona` validado nas Cloud Functions.
- Auditoria e movimentações não podem ser editadas após criadas.
- Todas as demais rotas do banco são negadas por padrão.

A conexão real e as regras precisam ser testadas com o Firebase próprio depois que as chaves forem aplicadas. A prévia sem configuração usa dados locais fictícios.

## Operação e limites

As Cloud Functions exigem um plano Firebase que permita implantação de funções (verifique o plano e cobrança no Firebase antes do deploy). A Vercel hospeda o aplicativo; as funções rodam no Firebase, em `southamerica-east1`.

Sem internet, vendas e comandas são guardadas em uma fila por UID, sem tokens nem senhas. São **pendentes**, não confirmadas: ao reconectar o servidor verifica estoque, caixa, permissões e limite de fiado. Conflitos ficam na fila e aparecem como aviso. Abrir/fechar caixa, compras e ajustes exigem internet.

As consultas visíveis são limitadas aos 1.000 registros mais recentes; os relatórios refletem os registros carregados, não um histórico ilimitado. A conferência de turno suporta até 2.000 vendas/recebimentos por funcionário. Antes de uso em grande volume, adicionar paginação e agregações históricas.

Taxas de demonstração: crédito 3,49%, débito 1,99%; limite de desconto sem proprietária: 10%. Substituir pelas taxas e política reais. Cancelamento e desconto alto atualmente exigem sessão da proprietária, não um PIN compartilhado.

A logo usa `/icon-512.png`, derivada do arquivo enviado e servida pelo próprio aplicativo, compatível com a Vercel.

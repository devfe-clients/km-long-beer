# Km Long Beer — aplicação das chaves

## 1. Firebase

1. Crie um projeto Firebase exclusivo para a Km Long Beer. Não reutilize o projeto do Adriano Auto Som.
2. Em **Authentication → Sign-in method**, ative **E-mail/senha**.
3. Crie um banco **Cloud Firestore** em modo de produção.
4. Em **Configurações do projeto → Seus aplicativos → Web**, registre o app e copie os seis valores para as variáveis `VITE_FIREBASE_*` descritas em `.env.example`. Essas chaves identificam o app web; a proteção dos dados está em `firestore.rules`.
5. Publique regras e índices: `npx firebase-tools use <project-id>` e `npx firebase-tools deploy --only firestore`. Funciona no plano Spark. Não há Cloud Functions.
6. Em **Configurações do projeto → Contas de serviço**, gere uma chave privada e guarde o arquivo **fora** desta pasta. Aponte `FIREBASE_SERVICE_ACCOUNT_PATH` para ele no `.env`. Essa chave dá acesso total ao banco: nunca a envie por mensagem, ao repositório ou a uma variável `VITE_*`.
7. Crie a proprietária: defina `KM_OWNER_EMAIL`, `KM_OWNER_PASSWORD` e `KM_OWNER_NAME` só na sessão do terminal e execute `node --env-file=.env functions/setup-owner.mjs`.
8. Entre como proprietária e, em **Financeiro → Taxas e segurança**, cadastre as taxas reais e o PIN.
9. Cadastre funcionários pela tela **Funcionários**. Nunca salve senhas no Firestore.

## 2. Vercel

1. Importe o repositório na Vercel e mantenha `bun run build` como comando de build.
2. O arquivo `vite.config.ts` usa o preset Nitro `vercel`; o resultado é emitido em `.vercel/output`.
3. Cadastre as variáveis `VITE_FIREBASE_*` e `FIREBASE_SERVICE_ACCOUNT_KEY` (conteúdo do JSON; marque como **Sensitive**). Se usar Preview, lembre que ele acessa o mesmo banco.
4. Faça o deploy. O domínio público da Vercel fica apto a registrar o service worker; a prévia do Lovable não registra cache offline.
5. Confirme no Firebase em **Authentication → Settings → Authorized domains** o domínio final da Vercel.

## 3. Checklist de segurança

- Funcionário consulta somente suas próprias vendas, caixas e recebimentos; não lê financeiro, custos, compras nem auditoria.
- Todas as gravações diretas são negadas. A API do aplicativo (`/api/*`) valida a sessão, o papel, a loja e os dados antes de gravar.
- Custos e o resultado financeiro das vendas ficam em coleções separadas, legíveis somente pela dona.
- Desconto acima de 10%, cancelamento e sangria alta (soma do turno) exigem a proprietária ou o PIN dela, conferido no servidor. O hash (scrypt) não é legível por nenhum cliente, e erros repetidos bloqueiam o usuário por 15 min, 1 h e 24 h.
- Auditoria e movimentações não podem ser editadas após criadas.
- Todas as demais rotas do banco são negadas por padrão.

A conexão real e as regras precisam ser testadas com o Firebase próprio depois que as chaves forem aplicadas. A prévia sem configuração usa dados locais fictícios.

## Operação e limites

Todas as gravações passam pela API do próprio aplicativo, na Vercel (região `gru1`), com o Firebase Admin. O plano Spark é suficiente enquanto o uso couber nas cotas diárias (50 mil leituras e 20 mil gravações). O plano Hobby da Vercel é destinado a uso não comercial.

Sem internet, vendas e comandas são guardadas em uma fila por UID, sem tokens nem senhas. São **pendentes**, não confirmadas: ao reconectar o servidor verifica estoque, caixa, permissões e limite de fiado. Conflitos ficam na fila e aparecem como aviso. Abrir/fechar caixa, compras e ajustes exigem internet.

Em tempo real ficam só os cadastros, o dia de hoje e o turno aberto. Relatórios, extrato, compras e auditoria consultam o período escolhido, sem corte, e reaproveitam o resultado por 10 minutos. Períodos longos custam mais leituras: uma por registro. A conferência de turno suporta até 2.000 vendas por funcionário.

Até a proprietária cadastrar as taxas reais valem os exemplos: crédito 3,49% (à vista e parcelado), débito 1,99%, PIX 0%.

A logo usa `/android-chrome-512x512.png`, derivada do arquivo enviado e servida pelo próprio aplicativo, compatível com a Vercel.

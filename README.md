# Website white-label para networks de Minecraft

<p>
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Node.js-22.13%2B-339933?logo=node.js&logoColor=white" alt="Node.js 22.13+" />
  <img src="https://img.shields.io/badge/licen%C3%A7a-MIT-green" alt="MIT" />
</p>

Site institucional, loja com checkout e fórum para a sua network de Minecraft — pronto para ser personalizado com a sua marca. A aparência padrão usa a identidade **FADE** apenas como exemplo: nome, textos, imagens, cores, fontes, cargos e catálogo são definidos em dois arquivos de configuração.

- Frontend: SPA em **React 19 + TypeScript** com **Vite 6** e CSS próprio.
- Backend: servidor **Node.js 22.13+** com API HTTP nativa (sem framework), que em produção também entrega o `dist/`.
- Sem banco obrigatório: **SQLite** funciona sem instalação; MySQL, PostgreSQL, Supabase e Firebase são suportados via configuração.

## Funcionalidades

### Personalização white-label

- `brand.config.json`: nome, tagline, descrição, assets (wordmark, marca, fundo, loading), tema (cores, fontes) e cargos (rótulos, cores, staff e moderador).
- `catalog.config.json`: catálogo de produtos com preço em centavos, categoria (`ranks`, `chaos`, `tags`), cores, duração, benefícios e preço antigo opcional.
- O checkout recalcula todos os preços no servidor a partir de `catalog.config.json` — o carrinho do navegador só envia os ids dos produtos.
- Nome do site também pode ser alterado em **Admin → Configurações do site** (`brandName`), usado em pedidos, e-mails, título da aba e textos dinâmicos.

### Site, conta e perfis

- Página inicial com destaque, IP do servidor, Discord/X e modos de jogo.
- Cadastro e login por nickname ou e-mail, com senha derivada por `scrypt` e salt aleatório.
- Sessão em cookie `HttpOnly` `SameSite=Lax`, token armazenado apenas em hash no banco.
- Recuperação de senha por e-mail (SMTP) com token de uso único (30 minutos).
- Perfis públicos com cabeça do Minecraft, cargo, biografia, pronomes e mural de recados.
- Página de equipe com staff real, leaderboard e ajuda.

### Loja e checkout

- Catálogo comparativo com abas Ranks/Chaos/Tags, carrinho local por destinatário e checkout próprio em `/checkout`.
- Visitante informa nickname e e-mail; conta autenticada usa o próprio nickname.
- Preço, moeda e descrição do pedido são definidos no servidor; pedidos ficam salvos em `order:<uuid>`.
- Provedores prontos (ative apenas com as credenciais no `.env`):

| Provedor | Chave | Tipo de pagamento | Credenciais principais |
|---|---|---|---|
| PIX manual | `manual` | Instruções + chave PIX (confirmação pelo admin) | `MANUAL_PAYMENT_ENABLED=1`, `MANUAL_PAYMENT_PIX_KEY` ou `MANUAL_PAYMENT_INSTRUCTIONS` |
| Mercado Pago | `mercadopago` | Checkout Pro com redirecionamento ou PIX (QR/copia-e-cola) | `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_METHOD=checkout\|pix`, `MERCADOPAGO_WEBHOOK_SECRET` |
| Efí | `efi` | PIX (QR/copia-e-cola via API mTLS) | `EFI_CLIENT_ID`, `EFI_CLIENT_SECRET`, `EFI_PIX_KEY`, certificado/chave PEM |
| PayPal | `paypal` | Checkout com redirecionamento | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID` |
| Stripe | `stripe` | Checkout Session com redirecionamento | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| Asaas | `asaas` | PIX (QR/copia-e-cola) | `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN` |

- Envs gerais de pagamento: `PAYMENT_CURRENCY` (padrão `BRL`), `PAYMENT_PROVIDERS` (lista opcional de provedores permitidos), `PAYMENT_WEBHOOK_URL` (base pública para webhooks; padrão `FADE_PUBLIC_URL`), `PAYMENT_TIMEOUT_MS` (padrão 12000).
- `FADE_PUBLIC_URL` é obrigatória para provedores que criam links de retorno/QR ou cobranças PIX (em produção use HTTPS público). Cada provedor tem flags `*_SANDBOX` para testes.
- Status do pedido: `pending`, `paid`, `failed`, `cancelled`.
- Webhooks em `POST /api/payments/webhook/:provider`:
  - Stripe: valida o HMAC do header `stripe-signature` com `STRIPE_WEBHOOK_SECRET`.
  - Mercado Pago: valida `x-signature` quando `MERCADOPAGO_WEBHOOK_SECRET` está definido e reconsulta o pagamento na API.
  - PayPal: valida o evento via `verify-webhook-signature` usando `PAYPAL_WEBHOOK_ID`.
  - Efí e Asaas: reconsultam a cobrança/pagamento na API do provedor.
  - Eventos são deduplicados (`payment_event:<provider>:<eventId>`), conferidos contra pedido e valor antes de marcar como pago; falha só altera pedidos ainda pendentes.
- A página de checkout consulta `POST /api/checkout/order/:id/confirm` periodicamente enquanto o pedido está pendente; em provedores com redirecionamento o retorno usa `/checkout?order=<id>`.
- **Admin → Pedidos** lista os pedidos e permite confirmar pagamento manualmente ou cancelar pedidos pendentes (ações registradas na auditoria).
- **A entrega do produto no servidor de Minecraft não é automática**: após `paid`, entregue o cargo/tag/benefício manualmente ou integre RCON/plugin por conta própria.

### Fórum

- Categorias, subcategorias e grupos com níveis de acesso por cargo; categorias privadas (autor + moderação).
- Tópicos com respostas, busca, contadores, formatação Markdown básica com prévia e edição.
- Moderação: fixar, resolver, fechar, reabrir, mover e excluir tópicos; excluir respostas.
- Denúncias, revisões e aplicações privadas por padrão; equipe online baseada em atividade nos últimos 2 minutos.

### Administração e moderação

| Painel | Acesso | Recursos |
|---|---|---|
| `/admin` | Admin | Configurações do site (incluindo nome e links), categorias do fórum, usuários e cargos, pedidos, tópicos e registro de ações |
| `/mod` | Admin e Moderadores | Usuários e punições (suspensão temporária/permanente e revogação), tópicos e registro de ações |

Nenhum moderador pode punir conta de cargo igual ou superior, nem a própria conta. Suspender uma conta revoga todas as sessões dela. O cargo **Admin** só é atribuído pelo CLI.

## Stack

| Camada | Tecnologia |
|---|---|
| Frontend | React 19, TypeScript 5.8, Vite 6, CSS próprio |
| Backend | Node.js 22.13+, `node:http`, `node:sqlite` |
| Bancos | SQLite (padrão), MySQL, PostgreSQL, Supabase (Postgres) e Firebase (Firestore) |
| E-mail | Nodemailer (SMTP) |
| Pagamentos | HTTP nativo (`fetch`/`https`), sem SDKs específicos |

## Estrutura

```text
├─ brand.config.json      # marca, tema, assets e cargos
├─ catalog.config.json    # produtos e preços (em centavos)
├─ src/                   # SPA React + TypeScript
│  ├─ components/         # Auth, Store, Checkout, Community, Roles, Pages...
│  ├─ brand.ts            # marca e tema em runtime
│  ├─ data.ts / store.ts  # catálogo, carrinho e textos
│  └─ styles.css
├─ server/                # API, banco, sessões, e-mail, comunidade e checkout
│  ├─ checkout.mjs        # pedidos, confirmação e eventos de pagamento
│  ├─ payments/           # adaptadores: mercadopago, efi, paypal, stripe, asaas, manual
│  ├─ brand.mjs / catalog.mjs / roles.mjs
│  └─ index.mjs
├─ scripts/               # dev, CLI de cargos e migração
├─ tests/                 # testes de integração e unitários (node:test)
├─ public/assets/         # imagens, ícones, wordmark
├─ .github/workflows/ci.yml
├─ .env.example
└─ package.json
```

## Como rodar

Requisitos: **Node.js 22.13 ou superior** e npm.

```bash
git clone https://github.com/mowssin/fade-web.git
cd fade-web
npm install
cp .env.example .env   # Windows: Copy-Item .env.example .env
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:3001
- SQLite padrão: `data/accounts.sqlite`.

Produção:

```bash
npm run build
npm start
```

O servidor entrega `dist/` e a API na mesma origem (porta `3000` por padrão). Atrás de proxy reverso HTTPS, defina `FADE_PUBLIC_URL`, `FADE_ORIGIN` e `FADE_SECURE_COOKIE=1`, e opcionalmente `FADE_PORT` e `FADE_HOST`.

### Primeiro administrador

Crie a conta pelo site e promova pelo CLI, usando a mesma configuração de banco:

```bash
npm run admin -- SeuNick
npm run role -- moderador_primario SeuNick
npm run role -- moderador_secundario SeuNick
npm run role -- trial SeuNick
npm run role -- helper SeuNick
npm run role -- membro SeuNick
```

## Configuração

Copie `.env.example` para `.env`. Segredos ficam apenas no servidor; nunca use prefixo `VITE_`.

| Variável | Descrição | Padrão |
|---|---|---|
| `DB_PROVIDER` | `sqlite`, `mysql`, `postgres`, `supabase` ou `firebase` | `sqlite` |
| `SQLITE_PATH` | Caminho do arquivo SQLite | `data/accounts.sqlite` |
| `DATABASE_URL` | Conexão MySQL/PostgreSQL/Supabase | — |
| `FIREBASE_PROJECT_ID` | ID do projeto Firebase | — |
| `GOOGLE_APPLICATION_CREDENTIALS` | Caminho da credencial de serviço | — |
| `FIREBASE_COLLECTION` | Coleção do Firestore | `fade_auth` |
| `FADE_PUBLIC_URL` | URL pública do site (links de e-mail, retorno de pagamento e webhooks) | `http://localhost:5173` |
| `FADE_ORIGIN` | Origem pública exata em produção (proteção CSRF) | — |
| `FADE_SECURE_COOKIE` | `1` para cookies `Secure` | `0` |
| `FADE_PORT` / `FADE_HOST` | Porta e host do servidor | `3000` / `127.0.0.1` |
| `SMTP_HOST` / `SMTP_FROM` | Servidor e remetente de e-mail | — |
| `SMTP_PORT` / `SMTP_SECURE` | Porta (587 STARTTLS, 465 TLS) e TLS implícito | `587` / `0` |
| `SMTP_USER` / `SMTP_PASS` | Credenciais SMTP | — |
| `PAYMENT_CURRENCY` | Moeda ISO usada no checkout | `BRL` |
| `PAYMENT_PROVIDERS` | CSV opcional de provedores permitidos | — (todos configurados) |
| `PAYMENT_WEBHOOK_URL` | Base pública alternativa para webhooks | `FADE_PUBLIC_URL` |
| `PAYMENT_TIMEOUT_MS` | Timeout das chamadas aos provedores | `12000` |
| `MANUAL_PAYMENT_*` | `ENABLED`, `PIX_KEY`, `HOLDER`, `INSTRUCTIONS` | — |
| `MERCADOPAGO_*` | `ACCESS_TOKEN`, `WEBHOOK_SECRET`, `METHOD`, `SANDBOX` | `checkout` |
| `EFI_*` | `CLIENT_ID`, `CLIENT_SECRET`, `PIX_KEY`, `CERT_PATH`, `KEY_PATH`, `SANDBOX` | — |
| `PAYPAL_*` | `CLIENT_ID`, `CLIENT_SECRET`, `WEBHOOK_ID`, `SANDBOX` | — |
| `STRIPE_*` | `SECRET_KEY`, `WEBHOOK_SECRET` | — |
| `ASAAS_*` | `API_KEY`, `WEBHOOK_TOKEN`, `SANDBOX` | — |

Os nomes `FADE_*` de ambiente foram mantidos por compatibilidade com instalações existentes; a marca exibida vem de `brand.config.json` (e do `brandName` salvo no painel).

Webhooks a configurar no painel de cada provedor: `https://seu-dominio.com.br/api/payments/webhook/<provider>` (ex.: `stripe`, `mercadopago`, `paypal`, `efi`, `asaas`).

Sem SMTP configurado, a recuperação de senha exibe um aviso e não envia e-mail.

### Bancos de dados

| Provedor | Configuração |
|---|---|
| SQLite | `DB_PROVIDER=sqlite` e `SQLITE_PATH` |
| MySQL | `DB_PROVIDER=mysql` e `DATABASE_URL=mysql://...` |
| PostgreSQL | `DB_PROVIDER=postgres` e `DATABASE_URL=postgresql://...` |
| Supabase | `DB_PROVIDER=supabase` e string PostgreSQL direta ou pooler de sessão |
| Firebase | `DB_PROVIDER=firebase`, `FIREBASE_PROJECT_ID` e credencial de serviço |

A tabela `fade_auth` é criada automaticamente (o usuário do banco precisa de permissão DDL). A tabela/coleção guarda todos os registros, inclusive pedidos (`order:<uuid>`) e eventos de pagamento. Mudar de provedor não transfere dados. Para migrar o JSON da v3:

```bash
npm run db:migrate -- /caminho/para/accounts.json
```

## Personalização

### `brand.config.json`

| Campo | Uso |
|---|---|
| `name`, `tagline`, `description` | Nome da marca, frase de destaque e meta description |
| `assets.wordmark`, `assets.mark`, `assets.background`, `assets.loading` | Nomes de arquivos em `public/assets/` |
| `theme.*` | Cores (`accent`, `accentDark`, `accentDarker`, `accentSoft`, `success`, `text`, `background`, `panelTop`, `panelBottom`, `shadow`, `glow`) e fontes (`font`, `displayFont`), aplicadas como CSS variables |
| `roles` | Cargos na ordem hierárquica (do maior para o menor). Cada um precisa de `label`, `tone` e `dark`; opcionais `staff` (aparece na equipe) e `moderator` (acessa moderação). As chaves `admin` e `membro` são obrigatórias |

Trocar os assets: substitua os arquivos em `public/assets/` e ajuste os nomes em `brand.config.json`. O nome salvo em **Admin → Configurações do site** sobrescreve `brand.config.json` em textos dinâmicos (pedidos, e-mails, título da aba); para mudar a identidade visual completa, edite `brand.config.json` e gere novo build.

### `catalog.config.json`

Array `products`; cada produto tem:

- `id` (único, usado no carrinho e como referência no pedido);
- `category`: `ranks`, `chaos` ou `tags` (abas da loja);
- `name`, `priceCents` (inteiro em centavos, obrigatório), `tone`, `dark`;
- opcionais: `duration`, `benefits` (lista de textos) e `oldPriceCents`.

Os preços exibidos e cobrados vêm desse arquivo; o servidor ignora qualquer preço enviado pelo cliente. Depois de editar, rode `npm run build` (o catálogo é embutido no frontend e lido pelo servidor em tempo de execução).

## Cargos

A hierarquia vem da ordem das chaves em `brand.config.json` (padrão: `admin`, `moderador_primario`, `moderador_secundario`, `trial`, `helper`, `membro`). O cadastro atribui `membro` no servidor, independentemente do que o cliente envie. A interface e a API leem o cargo real da sessão, nunca o armazenamento local.

## Scripts

| Comando | Função |
|---|---|
| `npm run dev` | Frontend Vite + API local com recarga |
| `npm run build` | Checagem de tipos e build de produção |
| `npm start` / `npm run preview` | Servidor de produção (API + `dist/`) |
| `npm run typecheck` | Apenas checagem de tipos |
| `npm run admin -- Nick` | Promove conta a Admin |
| `npm run role -- cargo Nick` | Altera o cargo de uma conta |
| `npm run db:migrate -- arquivo.json` | Migra contas da v3 |
| `npm test` | Executa todos os testes |
| `npm run test:auth` / `test:profile` / `test:community` / `test:checkout` | Testes por área |

## API

| Grupo | Exemplos |
|---|---|
| Autenticação | `/api/auth/register`, `/login`, `/logout`, `/me`, `/forgot`, `/reset` |
| Site | `/api/site/settings` |
| Perfis | `/api/profiles/:nickname`, `/api/profile/me`, mural de recados |
| Fórum | `/api/forum/index`, `/topic`, respostas, edição e moderação |
| Checkout | `GET /api/checkout/config`, `POST /api/checkout/order`, `GET /api/checkout/order/:id`, `POST /api/checkout/order/:id/confirm` |
| Webhooks | `POST /api/payments/webhook/:provider` |
| Admin | `/api/admin/settings`, `/categories`, `/role`, `/orders`, usuários e auditoria |
| Moderação | `/api/mod/users`, `/ban`, `/log`, `/topics` |

Rotas de admin e moderação exigem cargo compatível validado no servidor. Rotas de escrita conferem origem e têm limite básico de requisições por IP (inclusive criação e consulta de pedidos).

## Segurança

- Senhas com `scrypt` e salt aleatório; tokens de sessão e recuperação armazenados apenas em hash.
- Cookies `HttpOnly`, `SameSite=Lax` e `Secure` opcional; logout invalida a sessão atual e nova senha/suspensão revoga todas.
- Respostas genéricas na recuperação de senha; limites por IP e por conta.
- Hierarquia de cargos validada no backend; Admin só via CLI.
- Preços, descrição e propriedade do pedido definidos no servidor; webhooks validam assinatura/origem, provedor, pedido e valor antes de confirmar pagamento.
- Cabeçalhos `X-Content-Type-Options`, `X-Frame-Options` e `Referrer-Policy`.
- Credenciais de banco, SMTP e pagamentos ficam apenas no `.env`; nunca são expostas no painel.

## Testes

```bash
npm test
```

A suíte usa SQLite temporário e cobre autenticação, perfis, mural, fórum, permissões, cargos, suspensões, checkout (configuração, preço recalculado no servidor, validações de carrinho/cliente, PIX manual, confirmação/cancelamento no admin e auditoria, eventos de pagamento com deduplicação/valor/provedor, assinaturas Stripe e Mercado Pago e rota HTTP de webhook). Também há um workflow de CI em `.github/workflows/ci.yml` rodando `npm ci`, `npm run build` e `npm test`.

Os testes não fazem chamadas reais aos provedores de pagamento nem enviam e-mail; fluxos de ponta a ponta com Mercado Pago, Efí, PayPal, Stripe e Asaas exigem credenciais sandbox/homologação e devem ser validados em ambiente de teste antes da produção. MySQL, PostgreSQL, Supabase e Firebase também exigem instâncias reais para validação.

## Limitações

- Entrega de produtos no Minecraft é manual (não há integração RCON/plugin).
- Sem credenciais sandbox no CI, os fluxos externos dos provedores são validados apenas por assinatura/eventos e pelo PIX manual.
- Editor do fórum com Markdown básico e prévia, sem upload de arquivos.
- Sem chat em tempo real nem notificações por assinatura de tópico.
- Confirmação de cadastro por e-mail não implementada.
- O contador online reflete atividade no site, não presença no servidor Minecraft.
- O fórum não substitui a integração de punições do servidor de jogo.

## Licença

[MIT](LICENSE)

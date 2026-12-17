<div align="center">

<img src="public/assets/wordmark.webp" alt="FADE" width="240" />

<p>Plataforma web da network <strong>FADE</strong> — site institucional, loja, fórum, perfis, autenticação e gestão de equipe.</p>

<p>
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Node.js-22.13%2B-339933?logo=node.js&logoColor=white" alt="Node.js 22.13+" />
  <img src="https://img.shields.io/badge/SQLite-padr%C3%A3o-003B57?logo=sqlite&logoColor=white" alt="SQLite padrão" />
</p>

</div>

---

## Sobre

O **FADE** é o site oficial da network de Minecraft FADE. A aplicação reúne em um só lugar a presença pública da network, uma loja com carrinho, um fórum completo, perfis de jogadores com mural de recados e painéis de administração e moderação.

O frontend é uma SPA em **React + TypeScript** construída com **Vite**. O backend é um servidor **Node.js** com API HTTP própria que, em produção, entrega o build do frontend e a API na mesma origem.

## Funcionalidades

### Site e conta

- Página inicial com mensagem de destaque, IP do servidor, links de Discord/X e modos de jogo.
- Cadastro e login por nickname ou e-mail, com senha derivada por `scrypt` e salt aleatório.
- Sessão por cookie `HttpOnly` `SameSite=Lax`, com token armazenado apenas em hash no banco.
- Recuperação de senha por e-mail (SMTP) com token de uso único e expiração de 30 minutos.
- Perfis públicos com cabeça do Minecraft, cargo, biografia, pronomes e mural de recados.
- Página de equipe alimentada pela API, com apenas staff real, e páginas de leaderboard e ajuda.

### Loja

- Catálogo comparativo de produtos, carrinho local por destinatário e cabeças via `mc-heads.net` com fallback local.
- Visitantes informam o nickname de entrega; contas autenticadas usam o próprio nick.
- Checkout, pagamentos e entrega in-game ainda são demonstrativos.

### Fórum

- Categorias, subcategorias e grupos com níveis de acesso por cargo.
- Tópicos com respostas, busca, contadores, formatação básica e prévia.
- Moderadores podem fixar, resolver, fechar, reabrir, mover e excluir tópicos conforme a hierarquia.
- Denúncias, revisões e aplicações são privadas por padrão (autor e moderação).
- Equipe online exibida com base na atividade no site nos últimos 2 minutos.

### Administração e moderação

| Painel | Acesso | Principais recursos |
|---|---|---|
| `/admin` | Admin | Mensagem inicial, IP do servidor, links, e-mail do rodapé, fórum, registros, categorias, usuários, cargos e auditoria |
| `/mod` | Admin e Moderadores | Busca de usuários, suspensão temporária ou permanente, revogação com motivo, gestão de tópicos e registro de ações |

Nenhum moderador pode punir conta de cargo igual ou superior, nem a própria conta. Suspender uma conta revoga todas as sessões dela.

## Stack

| Camada | Tecnologia |
|---|---|
| Frontend | React 19, TypeScript 5.8, Vite 6, CSS próprio |
| Backend | Node.js 22.13+, servidor HTTP nativo, sem framework |
| Banco de dados | SQLite (padrão), MySQL, PostgreSQL, Supabase e Firebase |
| E-mail | Nodemailer (SMTP) para recuperação de senha |
| Assets | Cabeças via mc-heads.net com fallback local, Google Fonts |

## Estrutura do projeto

```text
fade-web/
├─ src/                 # SPA React + TypeScript
│  ├─ components/       # Telas: Auth, Store, Community, Roles, Profile...
│  ├─ App.tsx           # Rotas e navegação
│  └─ styles.css        # Identidade visual
├─ server/              # API Node.js, banco, sessões, e-mail e comunidade
├─ scripts/             # dev, CLI de cargos e migração
├─ tests/               # Testes de integração com SQLite
├─ public/assets/       # Imagens, ícones e wordmark
├─ data/                # Banco SQLite local (não versionado)
├─ .env.example         # Modelo de configuração
└─ package.json
```

## Como rodar

### Requisitos

- **Node.js 22.13 ou superior** (SQLite nativo).
- npm.

### Desenvolvimento

```bash
npm install
cp .env.example .env   # Windows: Copy-Item .env.example .env
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:3001

O SQLite é o padrão e funciona sem configuração extra. O arquivo fica em `data/accounts.sqlite`.

### Produção

```bash
npm run build
npm start
```

O servidor entrega `dist/` e a API na mesma origem, na porta 3000 por padrão. Use proxy reverso HTTPS, defina `FADE_ORIGIN`, `FADE_PUBLIC_URL` e `FADE_SECURE_COOKIE=1`, e opcionalmente `FADE_PORT` e `FADE_HOST`.

### Primeiro administrador

Crie a conta pelo site e promova via CLI, no ambiente de confiança com a mesma configuração de banco:

```bash
npm run admin -- SeuNick
npm run role -- moderador_primario SeuNick
npm run role -- moderador_secundario SeuNick
npm run role -- trial SeuNick
npm run role -- helper SeuNick
npm run role -- membro SeuNick
```

O cargo **Admin** só pode ser atribuído pelo CLI. Demais cargos podem ser alterados no painel, respeitando a hierarquia.

## Configuração

Copie `.env.example` para `.env`. Todas as variáveis são do servidor; nunca use prefixo `VITE_` para segredos.

| Variável | Descrição | Padrão |
|---|---|---|
| `DB_PROVIDER` | `sqlite`, `mysql`, `postgres`, `supabase` ou `firebase` | `sqlite` |
| `SQLITE_PATH` | Caminho do arquivo SQLite | `data/accounts.sqlite` |
| `DATABASE_URL` | String de conexão para MySQL/PostgreSQL/Supabase | — |
| `FIREBASE_PROJECT_ID` | ID do projeto Firebase | — |
| `GOOGLE_APPLICATION_CREDENTIALS` | Caminho absoluto da credencial de serviço | — |
| `FIREBASE_COLLECTION` | Coleção do Firestore | `fade_auth` |
| `FADE_PUBLIC_URL` | URL pública usada nos links de e-mail | `http://localhost:5173` |
| `FADE_ORIGIN` | Origem pública exata em produção | — |
| `FADE_SECURE_COOKIE` | `1` para cookies `Secure` | `0` |
| `FADE_PORT` / `FADE_HOST` | Porta e host do servidor | `3000` / — |
| `SMTP_HOST` | Servidor SMTP | — |
| `SMTP_PORT` | Porta SMTP (587 STARTTLS, 465 TLS) | `587` |
| `SMTP_SECURE` | `1` para TLS implícito | `0` |
| `SMTP_USER` / `SMTP_PASS` | Credenciais SMTP | — |
| `SMTP_FROM` | Remetente, ex. `FADE <contato@dominio.com>` | — |

Sem SMTP configurado, a recuperação de senha exibe um aviso e não envia e-mail.

## Bancos de dados

Selecione **um** banco por instalação via `DB_PROVIDER`. O mesmo adaptador é usado pela API, CLI e migração.

| Provedor | Configuração |
|---|---|
| SQLite | `DB_PROVIDER=sqlite` e `SQLITE_PATH` |
| MySQL | `DB_PROVIDER=mysql` e `DATABASE_URL=mysql://...` |
| PostgreSQL | `DB_PROVIDER=postgres` e `DATABASE_URL=postgresql://...` |
| Supabase | `DB_PROVIDER=supabase` e a string PostgreSQL direta ou pooler de sessão |
| Firebase | `DB_PROVIDER=firebase`, `FIREBASE_PROJECT_ID` e credencial de serviço |

A tabela `fade_auth` é criada automaticamente (o usuário do banco precisa de permissão DDL). Supabase usa PostgreSQL no servidor, não Supabase Auth; Firebase usa Cloud Firestore via Admin SDK, não Firebase Authentication. Mudar de provedor troca o banco usado, mas não transfere dados.

Para migrar o arquivo JSON da v3 (não automático):

```bash
npm run db:migrate -- /caminho/para/accounts.json
```

## Cargos

Hierarquia decrescente, aplicada no servidor:

| Cargo | Chave |
|---|---|
| Admin | `admin` |
| Moderador Primário | `moderador_primario` |
| Moderador Secundário | `moderador_secundario` |
| Trial | `trial` |
| Helper | `helper` |
| Membro | `membro` |

O cadastro atribui **Membro** no backend, mesmo que o cliente envie outro cargo. A interface e a API leem o cargo real da sessão, nunca do armazenamento do navegador.

## Scripts

| Comando | Função |
|---|---|
| `npm run dev` | Frontend Vite + API local com recarga |
| `npm run build` | Checagem de tipos e build de produção |
| `npm start` | Servidor de produção (API + `dist/`) |
| `npm run preview` | Igual a `npm start` |
| `npm run typecheck` | Apenas checagem de tipos |
| `npm run admin -- Nick` | Promove conta a Admin |
| `npm run role -- cargo Nick` | Altera o cargo de uma conta |
| `npm run db:migrate -- arquivo.json` | Migra contas da v3 |
| `npm test` | Executa todos os testes de integração |
| `npm run test:auth` / `test:profile` / `test:community` | Testes por área |

## API

Resumo dos grupos de rotas:

| Grupo | Exemplos |
|---|---|
| Autenticação | `/api/auth/register`, `/login`, `/logout`, `/me`, `/forgot`, `/reset` |
| Site | `/api/site/settings` |
| Perfis | `/api/profiles/:nickname`, `/api/profile/me`, mural de recados |
| Fórum | `/api/forum/index`, `/topic`, respostas, edição e moderação |
| Admin | `/api/admin/settings`, `/categories`, `/role`, usuários e auditoria |
| Moderação | `/api/mod/users`, `/ban`, `/log`, `/topics` |

As rotas de admin e moderação exigem cargo compatível validado no servidor.

## Segurança

- Senhas derivadas com `scrypt` e salt aleatório; tokens de sessão e de recuperação armazenados apenas em hash.
- Cookies `HttpOnly`, `SameSite=Lax` e opcionalmente `Secure`; logout invalida a sessão atual.
- Nova senha revoga todas as sessões da conta; suspensão também revoga sessões.
- Respostas genéricas na recuperação de senha, com limites básicos por IP e por conta.
- Hierarquia de cargos validada no backend para punições e alteração de cargos.
- Cabeçalhos `X-Content-Type-Options`, `X-Frame-Options` e `Referrer-Policy`.
- Credenciais, SMTP e conexões de banco ficam apenas no `.env`, nunca no painel público.

## Testes

```bash
npm test
```

Os testes de integração usam SQLite e cobrem autenticação, permissões, alteração de cargos, edição de perfil, dados privados, mural de recados, fórum, suspensões e revogação de sessões. Não enviam e-mail real. MySQL, PostgreSQL, Supabase e Firebase exigem credenciais e instâncias reais para validação.

## Limitações

- Checkout, pagamentos e entrega automática de produtos ainda não estão integrados.
- Editor do fórum com formatação e prévia, sem upload de arquivos ou WYSIWYG completo.
- Suporte via tópicos, sem chat em tempo real nem notificações por assinatura.
- Confirmação de cadastro por e-mail não implementada.
- O contador online reflete atividade no site, não presença no servidor Minecraft.
- O fórum não substitui a integração de punições do servidor de jogo.

---

<div align="center">
  <sub>Projeto privado da network FADE.</sub>
</div>

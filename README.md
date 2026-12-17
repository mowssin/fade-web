# FADE V6 — Administração, moderação e fórum

## Novidades

- Menu ao clicar na cabeça/nickname: Perfil, Configurações, Admin (Admin), Moderação (Admin e Moderadores Primário/Secundário), Sair. Trial e Helper não recebem acesso aos painéis por padrão.
- `/admin`: configuração da mensagem inicial, IP do servidor, links Discord/X e e-mail do rodapé, habilitar/desabilitar fórum e novos registros, categorias/subcategorias e seus níveis de acesso, usuários, cargos, tópicos e auditoria. Somente Admin pode entrar.
- `/mod`: busca de usuários, suspensão temporária (dias) ou permanente (0), revogação com motivo, gestão de tópicos e registro das ações. Nenhum moderador pode punir conta de cargo igual ou superior, nem a própria conta. Suspender uma conta revoga as sessões; o acesso às páginas públicas como visitante continua possível.
- `/forum`: categorias, grupos, subcategorias, busca, contadores, equipe online (atividade no site nos últimos 2 minutos), destaques e suporte. O visitante não recebe categorias nem tópicos da API: apenas tela para entrar/cadastrar.
- `/forum/<categoria>`, `/forum/topico/<id>`, `/forum/novo`: listagem e ordenação, filtros, leitura, respostas, edição, formatação básica e prévia. Moderadores podem fixar, resolver, fechar, reabrir, mover e excluir tópicos de autores inferiores e remover respostas conforme hierarquia. Anúncios são publicados apenas por administradores.
- Denúncias, revisões e aplicações são privadas por padrão (autor e moderação); administradores podem configurar outras categorias. Tópicos privados existentes não podem ser movidos para categorias públicas ou tornados públicos pela edição da categoria.
- `/configuracoes`: biografia, pronomes, e-mail da conta e acesso à recuperação de senha.
- Todas as novas telas preservam as fontes, botões em relevo e loading com GIF. Configurações e fórum persistem pelo mesmo adaptador de banco da V5, sem precisar trocar tabelas.

## Como executar / atualizar

Preserve seu `.env` e o banco da versão anterior (SQLite: `data/accounts.sqlite`, faça backup antes). Requer Node.js 22.13 ou superior.

```bash
npm install
npm run dev
npm run admin -- SeuNick
npm test
```

Crie a conta antes de executar o comando de promoção. Admin só pode ser atribuído pelo CLI; outras promoções podem ser feitas no painel. A interface e API leem o cargo real da sessão, não do armazenamento do navegador.

**Validação desta versão:** os três testes de integração SQLite (autenticação, perfis e comunidade) passaram. A transpilação de todos os arquivos TypeScript/TSX não apresentou diagnósticos sintáticos. Instalação offline não encontrou as dependências, portanto `npm run build`, checagem completa de tipos e teste visual não foram realizados aqui. Os bancos externos precisam de credenciais e ainda não foram testados.

**Limites:** editor de texto com formatação e prévia (sem upload de arquivos, vídeo embutido ou editor WYSIWYG completo); suporte via tópicos, sem chat em tempo real; sem notificações por assinatura. Preços e benefícios do catálogo permanecem no código; pagamentos e entrega in-game ainda não integrados. Configuração de SMTP e bancos continua no `.env`, nunca no painel público. O contador online refere-se à atividade web, não à presença no Minecraft. O fórum não é um substituto para integração de punições do servidor Minecraft.

---

## Referência das versões anteriores

### V5 — perfis e comunidade

## Novidades da V5

- `/conta`: perfil do jogador autenticado, com edição de biografia (500 caracteres) e pronomes (40 caracteres), cargo, data de cadastro, e-mail privado e saída da sessão.
- `/perfil/<nickname>`: perfil público de qualquer conta registrada, incluindo a equipe. Link compartilhável, cabeça Minecraft, nickname na cor do cargo, badge e mural de recados.
- `/equipe`: lista dinâmica dos cargos definidos pelo CLI, sem membros comuns, sem nomes de demonstração; cards na ordem Admin, Moderador Primário, Moderador Secundário, Trial e Helper. Cada jogador tem um link para o perfil. Atualização ao retornar à aba e a cada 15 segundos.
- Mural público em todos os perfis; apenas contas autenticadas publicam. O autor, o dono do mural e admins podem excluir recados. Intervalo de 5 segundos por autor. Até 500 caracteres por mensagem; a interface apresenta os 100 recados mais recentes.
- Dados persistidos no mesmo banco configurado (`DB_PROVIDER`), incluindo perfil e recados. Não precisa criar tabelas novas ou migrar o banco V4; preserve o `.env` e o banco atual ao atualizar. Para SQLite, mantenha `data/accounts.sqlite` e faça backup antes de substituir o projeto. Contas antigas sem data original exibem “Não registrada”, sem atribuir uma data fictícia.
- O e-mail, ID interno, credenciais e tokens não são retornados na API de perfis públicos. Biografia, pronomes e recados são públicos. O cargo não pode ser alterado pelo formulário do perfil. A V6 também permite a gestão de cargos inferiores pelo painel Admin.

### Executar e testar

```bash
npm install
npm run dev
npm test
```

Testes automatizados SQLite incluem autenticação, permissões, alteração de cargos, edição de perfil, dados privados, autoria de recados, exclusão e proteção contra spam. O build e a revisão visual dependem da instalação dos pacotes npm. Os adaptadores externos e SMTP dependem de credenciais e não foram testados nesta versão.

### API de comunidade

- `GET /api/profiles/:nickname` — perfil e mural (público).
- `POST /api/profile/me` — altera `bio` e `pronouns` do usuário da sessão.
- `POST /api/profiles/:nickname/wall` — publica `text` usando o autor da sessão.
- `POST /api/profiles/:nickname/wall/:id` — exclui recado após autorização no servidor.

---

# FADE — React + TypeScript v4

Frontend React, TypeScript e Vite; backend Node.js. Requer Node.js 22.13+ (SQLite nativo). Use uma versão LTS atualizada. O site mantém a navegação, GIF da espada, assets, fontes, loja comparativa, carrinho de visitante, formulários e estilo em relevo da v3.

## Desenvolvimento

```bash
npm install
npm run dev
```

Acesse http://localhost:5173. A API local roda na porta 3001. O SQLite é o padrão e funciona sem configuração extra. Copie `.env.example` para `.env` para trocar banco, configurar SMTP ou produção. Todas as variáveis são do servidor (não use prefixo VITE_ para segredos).

## Bancos de dados

Selecione **um** banco por instalação usando `DB_PROVIDER`. O mesmo adaptador é usado pela API, CLI e migração. Os registros de usuários, índices únicos de nickname/e-mail, sessões e tokens são persistidos em registros individuais com transações; o aplicativo não envia segredos do banco ao navegador.

| Banco | Configuração |
|---|---|
| SQLite (padrão) | `DB_PROVIDER=sqlite`, `SQLITE_PATH=data/accounts.sqlite` |
| MySQL | `DB_PROVIDER=mysql`, `DATABASE_URL=mysql://usuario:senha@localhost:3306/fade` |
| PostgreSQL | `DB_PROVIDER=postgres`, `DATABASE_URL=postgresql://usuario:senha@localhost:5432/fade` |
| Supabase | `DB_PROVIDER=supabase`, `DATABASE_URL` com a string PostgreSQL direta ou pooler de sessão do projeto, SSL conforme o provedor |
| Firebase | `DB_PROVIDER=firebase`, `FIREBASE_PROJECT_ID`, `GOOGLE_APPLICATION_CREDENTIALS` com caminho absoluto para credenciais de serviço privadas; opcional `FIREBASE_COLLECTION` |

MySQL/PostgreSQL/Supabase: crie o banco antes de iniciar; a tabela `fade_auth` é criada automaticamente com usuário que possa executar DDL. Supabase usa PostgreSQL no servidor, não Supabase Auth; a tabela tem RLS habilitado e acesso revogado para roles `anon` e `authenticated`. Firebase usa Cloud Firestore com Firebase Admin SDK (não Firebase Authentication). Configure regras negando leitura e escrita de clientes na coleção de autenticação; somente o servidor deve acessá-la. Nunca publique credenciais. O SQLite usa WAL e a API/CLI veem mudanças imediatamente. A implementação relacional serializa transações por um lock global, adequada para uma instalação pequena; para escala alta, use estratégia de concorrência e limpeza de sessões expiradas mais granular, além de rate limit distribuído.

Para migrar o arquivo JSON da v3 (não é automático), faça backup e execute:

```bash
npm run db:migrate -- /caminho/para/accounts.json
```

Usuários e hashes antigos são preservados, recebem Membro; sessões antigas não migram. O comando ignora contas já existentes. Não há migração automática entre os novos provedores; mudar `DB_PROVIDER` troca o banco usado, não transfere dados.

## Cargos e administração

Hierarquia decrescente: Admin (vermelho), Moderador Primário (roxo), Moderador Secundário (roxo), Trial (roxo), Helper (azul), Membro (cinza). Cadastro atribui Membro no backend, mesmo se o cliente enviar outro cargo. A página `/equipe` é alimentada pela API e exibe apenas staff real, sem nomes demonstrativos. O cargo aparece na navbar, conta e equipe. A sessão é reconsultada a cada navegação e ao voltar o foco para a aba. A CLI altera a conta existente diretamente no banco, sem rota pública de promoção.

```bash
npm run admin -- miaar
npm run role -- moderador_primario miaar
npm run role -- moderador_secundario miaar
npm run role -- trial miaar
npm run role -- helper miaar
npm run role -- membro miaar
```

A CLI precisa ser executada no ambiente de confiança com a mesma configuração de banco da API. Confirme pessoalmente a identidade antes de promover: o site ainda não verifica a posse do nickname Minecraft nem o e-mail no cadastro. Não conceda acesso ao terminal ou credenciais do banco a usuários comuns. Cargos são uma hierarquia persistida, exibida na UI; ainda não há painel de moderação nem ações privilegiadas de jogo.

## Login e recuperação

Registro (nickname, e-mail, senha e confirmação), login por e-mail ou nick. Sessão individual por navegador/dispositivo usando cookie HttpOnly, SameSite=Lax, persistente por até 30 dias; token aleatório armazenado somente em hash no banco. Senhas derivadas com scrypt e salt aleatório; logout invalida a sessão atual. Use senhas próprias do site, nunca senha da Microsoft/Minecraft.

Rotas: `/inicio`, `/loja`, `/equipe`, `/leaderboard`, `/ajuda`, `/login`, `/registro`, `/conta`, `/esqueci-senha`, `/redefinir-senha`. O fluxo de recuperação gera token de uso único (30 minutos, armazenado em hash); nova senha invalida todas as sessões da conta. A resposta para contas existentes e inexistentes é genérica; há limites básicos por IP e por conta. O link é criado com `FADE_PUBLIC_URL`, nunca com o Host do visitante. Sem SMTP configurado a recuperação exibe aviso.

Preencha no `.env`, por exemplo:

```dotenv
FADE_PUBLIC_URL=https://seu-dominio.com.br
SMTP_HOST=smtp.seu-provedor.com
SMTP_PORT=587
SMTP_SECURE=0
SMTP_USER=seu-usuario
SMTP_PASS=sua-senha-ou-chave-smtp
SMTP_FROM="FADE <contato@seu-dominio.com.br>"
```

Porta 587 usa STARTTLS; 465 usa TLS implícito (`SMTP_SECURE=1`). O provedor deve autorizar o remetente. Configure SPF/DKIM/DMARC quando necessário. A confirmação de cadastro por e-mail não está implementada; a recuperação depende do e-mail informado e da entrega SMTP.

## Produção

```bash
npm run build
npm start
```

Servidor Node entrega `dist/` e API na mesma origem, porta 3000 por padrão. Use proxy reverso HTTPS; defina `FADE_ORIGIN` e `FADE_PUBLIC_URL` para a origem pública exata, `FADE_SECURE_COOKIE=1`, e opcionalmente `FADE_PORT`, `FADE_HOST`. Não exponha arquivos `.env`, credenciais ou dados. Para múltiplas instâncias, adote rate limit compartilhado (o limite atual é local ao processo). Se estiver atrás de proxy, o limitador atual usa o IP da conexão e pode agrupar visitantes; ajuste no proxy de confiança antes de produção. Backups e monitoramento de banco/SMTP são responsabilidade da implantação.

## Loja

Visitantes informam nickname de entrega sem cadastro; contas autenticadas usam o próprio nick. Carrinho local por destinatário. Catálogo, preços e tabelas anteriores preservados. Checkout, entrega automática, ranks adquiridos e ranking seguem demonstrativos. Cabeças consultadas no mc-heads.net, com fallback local. Fontes via Google Fonts.

## Testes

`npm run test:auth` executa teste de integração SQLite com API e CLI: registro, duplicatas, cargo padrão, promoção/rebaixamento, sessão persistente, login, equipe, logout, aviso SMTP não configurado, redefinição (token de teste inserido diretamente), uso único e revogação de sessões. Não envia e-mail real. MySQL, PostgreSQL, Supabase e Firebase requerem credenciais/instâncias reais para validação. Execute `npm run build` após instalar dependências para validar o frontend completo.

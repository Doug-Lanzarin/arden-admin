# Arden — Painel de Gestão de Clã (Champions of Regnum)

Painel administrativo privado para gerenciar membros, personagens e o baú compartilhado do clã
(empréstimos, devoluções e histórico). Acesso exclusivamente por **chave de acesso** — sem cadastro público e sem e-mail/senha.

## Arquitetura e decisões

| Camada | Escolha | Por quê |
|---|---|---|
| App | **Next.js (App Router) + React + TypeScript** | Frontend e API em um único projeto e um único deploy gratuito (Vercel). Alternativa justificada ao NestJS: menos peças para manter num sistema pequeno. |
| Banco | **PostgreSQL + Prisma** | Integridade referencial, transações e *check constraints*. Camada gratuita em Neon ou Supabase. |
| UI | **Tailwind CSS v4 + Radix UI (modais) + componentes próprios no estilo shadcn/ui** | Tema dark de fantasia, responsivo, sem dependências pagas. |
| Imagens | **Cloudinary** (plano gratuito) | Upload assinado feito pelo servidor via REST (sem SDK). O banco guarda só a URL (e o `public_id`, necessário para apagar/substituir a imagem). |
| Validação | **zod** | Mesmas regras no servidor; o frontend exibe os erros por campo e valida tipo/tamanho da imagem antes de enviar. |

```
src/
  app/(app)/…        páginas autenticadas (dashboard, membros, baú, histórico, configurações)
  app/login/         tela de login (campo único)
  app/api/…          Route Handlers (todos exigem sessão)
  components/        UI reutilizável (ui/, members/, vault/)
  lib/               auth, sessão, validação, cloudinary, erros
  proxy.ts           barreira de sessão para páginas e /api
prisma/              schema e migrations
scripts/setup.ts     geração única da chave de acesso
tests/api.test.ts    testes de integração da API
```

### Segurança

- **Chave de acesso** (`arden_…`, 256 bits aleatórios) gerada **uma única vez** por `npm run setup`, exibida somente naquele terminal. No banco fica apenas o **hash SHA-256** (adequado porque o token tem alta entropia; comparação em tempo constante). Não existe endpoint para gerar ou exibir tokens.
- **Sessão**: JWT assinado (HS256) em cookie `HttpOnly`, `SameSite=Lax`, `Secure` em produção, com expiração (`SESSION_TTL_HOURS`, padrão 12 h). A sessão é revalidada no banco; se a chave for substituída, as sessões antigas deixam de valer.
- **Todas** as rotas e páginas exigem sessão (`proxy.ts` + `requireAuth` em cada handler). Mutações com `Origin` de outro site são recusadas (CSRF).
- Limite de tentativas de login (8 por 15 min por IP). É em memória: em ambiente serverless vale por instância, ou seja, é uma proteção de melhor esforço; a chave de 256 bits já inviabiliza força bruta.
- Upload: valida tipo, tamanho (5 MB) e os **bytes reais** do arquivo (não confia no Content-Type).
- Headers de segurança (`X-Frame-Options`, `nosniff`, `noindex`).

### Regras de negócio (garantidas no banco e na API)

- Empréstimo e devolução são **transações** com atualização condicional; 6 empréstimos simultâneos do mesmo item resultam em exatamente 1 sucesso (testado).
- *Check constraint* no banco: item `LOANED` ⇔ tem personagem e data; `AVAILABLE` ⇔ não tem.
- **App no celular (PWA)**: o site pode ser instalado como app (manifesto + ícones do brasão, tela cheia, tela "sem conexão"). No Android/Chrome aparece o convite "Instalar"; no iPhone, Safari → Compartilhar → "Adicionar à Tela de Início". O service worker (`public/sw.js`) só guarda arquivos estáticos e a página offline: **nunca** guarda `/api` nem páginas do painel, então nenhum dado do clã fica em cache no aparelho.
- **Tudo é editável depois de aceito**: nome/telefone/observações do membro, nome, subclasse, conta e até o **membro dono** de cada personagem (aba Personagens ou detalhe do membro), apelido de cada conta, além de adicionar contas e personagens novos. O histórico do baú guarda o personagem pelo vínculo, então renomear/mover não quebra registros.
- O histórico é **imutável**: FKs com `ON DELETE RESTRICT`. Não é possível excluir membro ou personagem que tenha movimentações, nem membro/personagem com item emprestado. **Itens** podem ser excluídos mesmo com histórico (as movimentações do item somem com ele, FK em cascata), exceto enquanto emprestados. A mensagem explica o motivo.
- Cada membro tem uma ou mais **contas** de jogo (Conta 1, Conta 2…) e cada personagem pertence a uma conta. Todo membro nasce com a Conta 1; só é possível excluir uma conta vazia, e nunca a única do membro. O dashboard mostra o total de contas.
- Itens não têm campo de nome: o nome é gerado, como **Arma de Guerreiro (Cavaleiro) - Level 50**. Itens antigos com nome próprio o mantêm. O **level** (1 a 60) e a **classe** são obrigatórios.
- Cada item tem **classe** (obrigatória: Guerreiro, Arqueiro ou Feiticeiro) e **subclasse** opcional. Item sem subclasse vale para toda a classe e aparece no filtro de qualquer subclasse dela. Filtrar só pela classe mostra apenas os itens gerais da classe (um item de Cavaleiro não serve para Bárbaro); o banco garante que a subclasse pertence à classe.
- **Inscrição pública com aprovação**: o link `/inscricao` (mostrado em Configurações) permite que o pessoal informe nome, telefone, contas e personagens. O envio **nunca cria membro**: vira uma inscrição *pendente* em **Inscrições**, onde a liderança pode **editar** tudo, **aprovar** (cria o membro, as contas e os personagens, de forma transacional; aprovações simultâneas geram um único membro) ou **recusar**. Inscrições já analisadas não podem mais ser editadas. Há aviso quando o telefone já pertence a um membro.
- Proteções do formulário público: campo-armadilha (honeypot), limite por IP (`SUBMISSION_RATE_MAX`, padrão 5/hora), corpo máximo de 20 KB, no máximo 300 pendentes e, opcionalmente, um **código do clã** (`SUBMISSION_CODE`) que o usuário precisa digitar.
- **Link público de item**: o botão de compartilhar no baú gera um link (`/i/<token>`, 192 bits aleatórios) que mostra só a imagem, o nome, a classe, o level e a descrição, sem empréstimos, membros ou histórico. O link pode ser desativado a qualquer momento (o endereço deixa de funcionar) e a página não é indexada por buscadores.
- **Catálogo público e pedidos de empréstimo**: `/itens` (link em Configurações) lista só os itens *disponíveis* (sem dados de empréstimo) e permite pedir emprestado informando o **nome exato do personagem**, conferido no envio (sem diferenciar maiúsculas) e de novo na aprovação. O pedido **não empresta**: fica em **Pedidos** até a liderança aprovar, o que registra o empréstimo pela mesma transação do baú (e no histórico). Se houver personagens homônimos em membros diferentes, a liderança escolhe qual. Proteções: honeypot, limite por IP (`LOAN_REQUEST_RATE_MAX`, padrão 10/hora), corpo máximo de 5 KB, até 300 pendentes e o `SUBMISSION_CODE` opcional.
- **Discord (opcional)**: com `DISCORD_VAULT_WEBHOOK_URL`, o app mantém no canal do baú **uma mensagem de vitrine** (um embed por classe, disponíveis primeiro, depois emprestados, level decrescente) que é *editada* a cada mudança, e posta no **feed** cada novo item, empréstimo, devolução e remoção (editar item só atualiza a vitrine). As chamadas rodam depois da resposta ao usuário, com timeout de 3 s, e uma falha do Discord nunca quebra a ação. No Discord aparece só o nome do personagem (nunca telefone, notas ou dados do membro). `DISCORD_ROLE_GUERREIRO/ARQUEIRO/FEITICEIRO` (opcionais) mencionam o cargo quando um item da classe fica disponível. Com `DISCORD_VAULT_LOG_THREAD_ID`, o feed e os alertas vão para um **tópico** (a vitrine continua no canal); se o tópico estiver arquivado ou apagado, o evento é reenviado ao canal. Uma rotina diária (`/api/cron/discord-vault`, protegida por `CRON_SECRET`, agendada em `vercel.json`) reconstrói a vitrine e avisa empréstimos com mais de `LOAN_ALERT_DAYS` dias (padrão 14; no máximo um aviso por item a cada 7 dias). Configurações tem o botão **Ressincronizar Discord**.
- **Recorte automático de prints**: ao enviar um print de tela inteira do jogo (lado maior que 700 px), abre a tela *Recortar imagem*, que sugere o quadro do item (fundo azul-marinho) e permite arrastar para ajustar; prints pequenos (já recortados) e GIFs seguem direto. A detecção é feita no navegador, sem dependências; no quadro translúcido de hover pode ser necessário marcar a área à mão.
- **Leitura automática do item**: depois do recorte, o navegador lê o texto do quadro (OCR em português, `tesseract.js`, carregado sob demanda de CDN, sem enviar a imagem a nenhum serviço) e preenche o **nome do item na descrição**, o **tipo** (Arma/Armadura), **classe/subclasse** (pelo "Requisito …") e **level** ("Nível do item"), só nos campos ainda vazios. Os campos continuam editáveis. A subclasse só vem quando o requisito a cita (ex.: Conjurador, Warlock); com "Requisito Arqueiro" fica só a classe.
- **Importar vários itens**: em *Baú do Clã → Importar vários* é possível enviar até 20 prints de uma vez. Cada um é recortado automaticamente (o quadro é achado pela cor do fundo e pela moldura fina do jogo, inclusive o tooltip translúcido de hover) e lido por OCR; você confere classe, subclasse, tipo, level e descrição de cada linha, ajusta o recorte se precisar e cadastra todos juntos. No cadastro individual o recorte também é automático, com o botão *Ajustar recorte*.
- Telefone é normalizado para o formato internacional (`+5511999998888`) e exibido formatado.

## Rodando localmente

Requisitos: Node 20+ e PostgreSQL 14+ (local ou Neon/Supabase).

```bash
npm install
cp .env.example .env     # edite DATABASE_URL, DIRECT_URL e SESSION_SECRET
```

Gere um `SESSION_SECRET` forte:

```bash
openssl rand -base64 48
```

Crie as tabelas e a chave de acesso:

```bash
npx prisma migrate deploy
npm run setup
```

Copie a chave exibida e guarde-a (um gerenciador de senhas é ideal). Ela **não** é mostrada de novo. Depois:

```bash
npm run dev     # http://localhost:3000
```

Para o upload de imagens, preencha `CLOUDINARY_*` no `.env` (veja abaixo). Sem isso o sistema funciona normalmente, apenas sem upload (a tela avisa).

### Testes

Os testes de integração criam dados reais, e o histórico é imutável. **Use um banco de teste** e recrie-o a cada execução.

```bash
# servidor de teste (CLOUDINARY_* pode ter qualquer valor; a API aponta para o mock do teste)
npm run build
CLOUDINARY_CLOUD_NAME=x CLOUDINARY_API_KEY=x CLOUDINARY_API_SECRET=x \
CLOUDINARY_API_BASE=http://127.0.0.1:4010 npm start -- -p 3100
```

Em outro terminal:

```bash
TEST_TOKEN=<chave> BASE_URL=http://localhost:3100 npm test
npm run lint     # checagem de tipos
```

O teste sobe um mock do Cloudinary na porta 4010, por isso o servidor precisa ser iniciado com `CLOUDINARY_API_BASE` apontando para ele. Para testar o Discord, inicie também com `DISCORD_VAULT_WEBHOOK_URL=http://127.0.0.1:4011/api/webhooks/1/tok` (o teste sobe o mock na 4011; sem isso, esses testes são pulados) e, opcionalmente, `CRON_SECRET=x` com `TEST_CRON_SECRET=x`.

## Publicando em produção (gratuito para um clã pequeno)

### 1. Banco — Neon (ou Supabase)
1. Crie um projeto PostgreSQL em [neon.tech](https://neon.tech).
2. Copie duas URLs: a **pooled** (`DATABASE_URL`, com `?pgbouncer=true&connect_timeout=15` se usar pooler) e a **direta** (`DIRECT_URL`).

### 2. Imagens — Cloudinary
1. Crie uma conta gratuita em [cloudinary.com](https://cloudinary.com).
2. No *Console*, copie `Cloud name`, `API Key` e `API Secret`.

### 3. Deploy — Vercel
1. Suba o repositório no GitHub e importe na [Vercel](https://vercel.com).
2. Em *Environment Variables*, defina: `DATABASE_URL`, `DIRECT_URL`, `SESSION_SECRET` (novo, ≥ 32 caracteres), `SESSION_TTL_HOURS` (opcional), `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. Opcionais do formulário público: `SUBMISSION_CODE`, `SUBMISSION_RATE_MAX`.
3. Faça o deploy. Em produção, o build aplica as migrações pendentes do banco (`prisma migrate deploy`) e compila (`scripts/build.mjs`); por isso `DIRECT_URL` precisa estar definida na Vercel.

### 4. Migrations e chave de acesso (do seu computador, uma vez)
Aponte o `.env` local para o banco de **produção** e execute:

```bash
npx prisma migrate deploy
npm run setup
```

Guarde a chave exibida. Pronto: acesse a URL da Vercel e entre com ela. Depois volte o `.env` local para o banco de desenvolvimento.

> Nunca rode `npm test` contra o banco de produção.

### Perdi a chave. E agora?
Por desenho, a chave não pode ser exibida nem regenerada pela aplicação. Quem tem acesso ao banco pode remover o registro e gerar outra chave:

```sql
DELETE FROM "Authentication";
```

Depois rode `npm run setup` novamente. As sessões abertas são encerradas automaticamente.

### Backups
O plano gratuito do Neon mantém um histórico de restauração curto. Considere um `pg_dump` periódico:
`pg_dump "$DIRECT_URL" > backup.sql`.

## Limites e observações

- Cloudinary gratuito: créditos mensais suficientes para centenas de imagens pequenas.
- `npm audit` aponta avisos apenas na CLI do Prisma (ferramenta de build, não executa em produção).
- Membros e personagens com histórico não podem ser excluídos (decisão deliberada para preservar o histórico). Itens podem, e levam o próprio histórico junto.

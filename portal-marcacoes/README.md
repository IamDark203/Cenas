# Portal de Marcações — Massagens e Consultas Médicas

Aplicação web para os colaboradores da Atlas Copco marcarem **massagens** (Lagoas Park, Edifício 15) e **consultas médicas** (Leça do Balio), com área de administração em `/admin`.

- **Stack:** Next.js 15 (App Router) + TypeScript + Tailwind CSS 4 + componentes ao estilo shadcn/ui, Supabase (PostgreSQL, Auth, RLS), emails por SMTP (Microsoft 365) ou Resend, e deploy na Vercel.
- **Fuso horário:** `Europe/Lisbon`. Os instantes são guardados em UTC (`timestamptz`) e as horas aparecem sempre na hora de Lisboa, com a mudança de hora tratada.
- **Guia do administrador:** [docs/GUIA-ADMINISTRADOR.md](docs/GUIA-ADMINISTRADOR.md)

## Arquitetura

```
Browser ──► Next.js (Server Components + Server Actions) ──► Supabase
              │  leituras do próprio utilizador: cliente com sessão → RLS
              │  escritas: valida sessão + perfil → regras (src/lib/rules)
              │            → funções SQL atómicas (book_slot, cancel_booking) com service_role
              └─ emails (.ics) · Vercel Cron (lembretes, anonimização)
```

| Pasta | Conteúdo |
|---|---|
| `src/lib/rules/` | **Regras de negócio partilhadas** por servidor e cliente: dias úteis e feriados (`businessDays.ts`, `holidays.ts`), prazos, janela e rotação (`policy.ts`), vagas (`slots.ts`) e fuso horário (`time.ts`) |
| `src/lib/services/` | Casos de uso (marcar, desmarcar, gerir datas, lembretes) com dependências injetadas |
| `src/lib/email/` | Modelos de email em PT-PT, ficheiro `.ics` e envio (SMTP, Resend ou consola) |
| `src/app/` | Páginas, Server Actions e rotas de API |
| `supabase/migrations/` | Esquema, RLS e funções SQL |
| `supabase/seed.sql` | Dados de exemplo |
| `tests/` | Testes unitários e de integração (Postgres real) |

### Garantias na base de dados
- `book_slot` bloqueia o **colaborador** (advisory lock) e o **dia** (`SELECT … FOR UPDATE`) na mesma transação e só depois valida a capacidade, as vagas bloqueadas e a **regra de rotação**. Dois pedidos simultâneos para a última vaga resultam numa marcação e num erro "ocupado".
- Só a chave de serviço pode executar as funções de escrita. O browser apenas lê, e a RLS garante que cada colaborador vê só as suas marcações e que as **consultas médicas** só ficam visíveis para o admin de consultas e para o super-admin.
- As marcações nunca são apagadas, só mudam de estado (`confirmed`, `cancelled`, `done`, `no_show`). Remover uma data é um *soft delete*.
- O limite de pedidos (login, código e marcações) é guardado na tabela `rate_limits`, por isso é partilhado entre instâncias serverless.
- Um trigger em `auth.users` recusa domínios não autorizados, como defesa em profundidade.

## Correr localmente

Requisitos: Node 20+ e um projeto Supabase (na cloud ou local com a [Supabase CLI](https://supabase.com/docs/guides/local-development)).

```bash
npm install
```

```bash
cp .env.example .env.local
```

Preenche `.env.local` (ver a tabela abaixo) e aplica a migração.

**Supabase local (CLI + Docker):**

```bash
npx supabase init
```

```bash
npx supabase start
```

```bash
npx supabase db reset
```

O comando `db reset` aplica `supabase/migrations/*` e `supabase/seed.sql`. Copia o `API URL` e as chaves que o `supabase start` mostra para o `.env.local`. Os emails de login aparecem no Inbucket/Mailpit (`http://localhost:54324`).

**Supabase na cloud:** abre *SQL Editor*, cola e corre `supabase/migrations/20261127000000_init.sql`. Também podes usar `npx supabase link` seguido de `npx supabase db push`.

Depois arranca a aplicação:

```bash
npm run dev
```

Abre http://localhost:3000.

### Variáveis de ambiente

| Variável | Descrição |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Chave pública (ou `NEXT_PUBLIC_SUPABASE_ANON_KEY`) |
| `SUPABASE_SECRET_KEY` | Chave secreta (ou `SUPABASE_SERVICE_ROLE_KEY`). **Só no servidor.** |
| `NEXT_PUBLIC_APP_URL` | URL pública da aplicação (links nos emails) |
| `COMPANY_NAME` | Nome da empresa (por defeito: Atlas Copco) |
| `ALLOWED_EMAIL_DOMAINS` | Domínios autorizados, separados por `;` |
| `INITIAL_ADMIN_EMAILS` | Emails que recebem o perfil super-admin no primeiro login |
| `CONTACT_EMAIL` / `EMAIL_FROM` | Email de contacto e remetente das notificações |
| `MASSAGE_LOCATION` / `MEDICAL_LOCATION` | Locais |
| `EMAIL_PROVIDER` | `smtp`, `resend` ou `console` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | Microsoft 365: `smtp.office365.com`, porta 587, `SMTP_SECURE=false` (STARTTLS) |
| `RESEND_API_KEY` | Se usares a Resend |
| `CRON_SECRET` | Segredo dos cron jobs da Vercel |

> **Variáveis de ambiente vs. backoffice:** as variáveis de ambiente são os valores por defeito. Quando um super-admin grava as **Configurações** no backoffice, os valores gravados na tabela `app_settings` passam a ter prioridade. Recomendação: depois do primeiro deploy, abre *Administração → Configurações* e grava uma vez. Assim os domínios autorizados ficam também protegidos ao nível da base de dados.

## Testes

```bash
npm test
```

- **Unitários** (`tests/unit`): dias úteis e feriados (Páscoa móvel, 7 de junho), prazos de 4 dias úteis e de 2 dias, janela de 3 meses, rotação mensal, mudança de hora, domínios e serviços (remover uma data cancela as marcações e envia emails, lembretes, etc.).
- **Integração** (`tests/integration`): corre num **Postgres real**, com as migrações e um stub mínimo do Supabase. Cobre a concorrência na última vaga, a rotação atómica, o cancelamento que liberta o mês, a RLS (colaborador e admin de massagens vs. consultas), o trigger de domínios, a mudança de hora e a anonimização. Precisa de `TEST_DATABASE_URL`. Sem essa variável, os testes de integração são ignorados.

```bash
TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54322/postgres npm test
```

(54322 é a porta do Postgres do `supabase start`. Os testes criam e apagam bases de dados próprias, `portal_test_*`.)

| Critério de aceitação | Teste |
|---|---|
| 1. Dias úteis com e sem feriados, Páscoa e 7 de junho | `tests/unit/businessDays.test.ts` |
| 2–3. Marcar e desmarcar com menos de 4 dias úteis | `tests/unit/policy.test.ts`, `tests/unit/services.test.ts` |
| 4. Mais de 3 meses | `tests/unit/policy.test.ts` |
| 5–6. Rotação mensal e cancelamento | `tests/unit/policy.test.ts`, `tests/integration/booking.test.ts` |
| 7. Pedidos simultâneos na última vaga | `tests/integration/booking.test.ts` |
| 8. Consultas com menos de 2 dias | `tests/unit/policy.test.ts` |
| 9. Privacidade entre colaboradores e domínio recusado | `tests/integration/rls.test.ts`, `tests/unit/timeAndSlots.test.ts` |
| 10. Admin de massagens sem acesso a consultas | `tests/integration/rls.test.ts`, `tests/unit/services.test.ts` |
| 11. Remover uma data cancela as marcações e envia emails | `tests/unit/services.test.ts` |
| 12. Mudança de hora (março e outubro) | `tests/unit/timeAndSlots.test.ts`, `tests/integration/booking.test.ts` |

## Deploy

### 1. Supabase
1. Cria um projeto numa **região da UE** (por exemplo Frankfurt), por causa do RGPD.
2. Aplica a migração em `supabase/migrations/` (SQL Editor ou `npx supabase db push`). **Não** corras o `seed.sql` em produção.
3. Em **Authentication → Sign In / Providers → Email**:
   - ativa o provider Email e desativa *Confirm email* (o OTP já confirma o email);
   - define o tamanho do código (*Email OTP Length*) como **6**.
4. Em **Authentication → URL Configuration**: define o *Site URL* como `https://<o-teu-dominio>` e acrescenta `https://<o-teu-dominio>/auth/confirm` aos *Redirect URLs*.
5. Em **Authentication → Email Templates → Magic Link**: cola o conteúdo de `supabase/templates/magic_link.html`, que inclui o código `{{ .Token }}` e o link para `/auth/confirm`.
6. Em **Authentication → SMTP Settings**: configura o SMTP do Microsoft 365. O servidor de email por defeito do Supabase tem limites muito baixos e não serve para produção.
7. Em **Project Settings → API Keys**: copia a chave pública e a chave secreta.

### 2. Vercel
1. Importa o repositório e define o **Root Directory** como `portal-marcacoes`.
2. Acrescenta as variáveis de ambiente da tabela, incluindo `CRON_SECRET` (um valor aleatório longo) e `NEXT_PUBLIC_APP_URL` com o domínio final.
3. Faz o deploy. Os cron jobs em `vercel.json` correm automaticamente:
   - `/api/cron/reminders`: todos os dias às 08:00 UTC (lembretes 1 dia útil antes);
   - `/api/cron/retention`: todos os dias às 03:30 UTC (anonimização após 12 meses, configurável).

### 3. Microsoft 365 (SMTP)
- Usa uma caixa de correio (ou caixa partilhada com licença) com **SMTP AUTH** ativo: Exchange Admin → Mailboxes → *Manage email apps* → *Authenticated SMTP*.
- `EMAIL_FROM` tem de ser essa caixa, ou uma em que essa caixa tenha permissão *Send As*.

## Criar o primeiro super-admin

Há duas formas:

1. **Automática (recomendada):** coloca o email em `INITIAL_ADMIN_EMAILS` (por defeito `diogo.pereira@external.atlascopco.com`). No primeiro login, a pessoa recebe o perfil de super-admin.
2. **Manual (SQL Editor):**
   ```sql
   insert into public.admin_roles (email, role, created_by)
   values ('nome.apelido@atlascopco.com', 'super_admin', 'manual');
   ```

Os restantes administradores são geridos em **Administração → Administradores**.

## Segurança e privacidade (resumo)
- Sem palavras-passe: entrada por OTP de 6 dígitos ou link mágico, só para os domínios autorizados.
- RLS em todas as tabelas, e o browser não tem permissões de escrita.
- Nas consultas não é recolhida informação clínica e os colegas só veem "Disponível" ou "Ocupado".
- Auditoria de todas as criações, alterações, cancelamentos, exceções e alterações de configuração.
- Anonimização automática dos dados pessoais após o período de retenção.
- Exportação CSV protegida contra injeção de fórmulas.

## Fora do âmbito (preparado para o futuro)
Lista de espera, SSO com Microsoft Entra ID, integrações com Outlook/Teams além do `.ics` e estatísticas. O desenho atual não impede nenhuma destas funcionalidades: por exemplo, o SSO pode ser acrescentado como provider do Supabase Auth sem alterar o modelo de dados.

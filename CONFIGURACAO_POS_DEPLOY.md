# Configuração Pós-Deploy — Aposento Alto (Mercado Pago + Segurança)

Este guia ativa **(1)** a blindagem do painel interno com Supabase Auth + RLS e **(2)** o Pix dinâmico com QR Code via Mercado Pago usando a **mesma chave (`MP_ACCESS_TOKEN`)** do `MeuZapWrapped` — **sem nunca expor a chave no GitHub**.

> Enquanto você não concluir os passos do Mercado Pago abaixo, o site continua funcionando 100% normalmente com a chave Pix direta (CNPJ `53.315.364/0001-27`) na aba padrão de `semeadores.html`.

---

## 1. Rodar a migration SQL no Supabase

1. Abra o painel do projeto Supabase **`usecyyevfegavaxughbk`**.
2. Vá em **SQL Editor** → **New query**.
3. Cole o conteúdo de [supabase/migrations/20261217_security_and_mercadopago.sql](supabase/migrations/20261217_security_and_mercadopago.sql) e clique em **Run**.

O que isso faz:
- Cria `public.admin_users` e `public.is_aposento_admin()`
- Cria `public.doacoes_semeadores` (protegida por RLS)
- Mantém `INSERT` público em `eventos_analytics` e `newsletter_leads` (para analytics e captura de e-mails), mas restringe `SELECT` apenas a administradores autenticados.

---

## 2. Criar seu usuário admin no Painel Interno

1. No Supabase Dashboard, vá em **Authentication** → **Users** → **Add user** → **Create new user**.
2. Informe seu e-mail e uma **senha nova e forte** (não reutilize a senha antiga que estava exposta no histórico do GitHub).
3. Marque **Auto Confirm User**.
4. Volte ao **SQL Editor** e execute (trocando pelo seu e-mail):

```sql
insert into public.admin_users (user_id, email)
select id, email from auth.users where email = 'SEU-EMAIL@DOMINIO.COM'
on conflict (user_id) do nothing;
```

5. Agora acesse `https://aposentoalto.com.br/painel-interno-aa73.html` e entre com esse e-mail e senha.

---

## 3. Ativar o Mercado Pago (reutilizando a chave do MeuZapWrapped)

### 3.1. Onde pegar sua chave
A chave `MP_ACCESS_TOKEN` não fica no PC nem no GitHub: pegue em um dos dois lugares abaixo:
- **Painel do Render** → serviço `meuzapwrapped` → **Environment** → `MP_ACCESS_TOKEN`
- Ou no **Mercado Pago Developers** → **Suas integrações** → app `MeuZapWrapped` (AppID `2721161192142629`) → **Credenciais de produção** → **Access Token**

### 3.2. Configurar os secrets e publicar as Edge Functions
Com o CLI do Supabase instalado e logado (`npx supabase login`):

```bash
cd "C:\Projetos\Pixel\Landing Pages\Aposento Alto"
npx supabase link --project-ref usecyyevfegavaxughbk

npx supabase secrets set \
  MP_ACCESS_TOKEN="COLE_SUA_CHAVE_AQUI" \
  MP_WEBHOOK_SECRET="COLE_SUA_ASSINATURA_SECRETA_AQUI" \
  MP_DEFAULT_PAYER_EMAIL="semeador@aposentoalto.com.br" \
  ALLOWED_ORIGINS="https://aposentoalto.com.br,https://www.aposentoalto.com.br"

npx supabase functions deploy mp-pix --no-verify-jwt
npx supabase functions deploy mp-webhook --no-verify-jwt
```

> **Importante:** `MP_DEFAULT_PAYER_EMAIL` não pode ser o mesmo e-mail da sua conta vendedora do Mercado Pago.

### 3.3. Isolamento multi-projeto (MeuZapWrapped x Aposento Alto)
As funções `mp-pix` e `mp-webhook` marcam cada cobrança com `metadata.project = "aposento-alto"`.
- O `mp-webhook` **ignora automaticamente** pagamentos do `MeuZapWrapped`.
- O `GET /mp-pix?id=...` **não retorna** dados de pagamentos de outros projetos.

Assim você pode usar a mesma conta/chave do Mercado Pago nos dois projetos sem misturar dados.

### 3.4. Configurar o Webhook no Mercado Pago
1. No painel Developers do Mercado Pago → app `MeuZapWrapped` → **Webhooks** → **Configurar notificações**.
2. URL de produção:
   ```
   https://usecyyevfegavaxughbk.supabase.co/functions/v1/mp-webhook
   ```
   *(Se o Webhook principal já apontar para o Render do `MeuZapWrapped`, não precisa remover: o próprio `mp-pix` já envia `notification_url` individual em cada pagamento criado pelo Aposento Alto!)*
3. Evento marcado: **Pagamentos (`payment`)**.

### 3.5. Teste rápido de saúde
Abra no navegador (deve retornar `{"ok":true,"configured":true,"project":"aposento-alto"}`):
```
https://usecyyevfegavaxughbk.supabase.co/functions/v1/mp-pix?health=1
```

---

## 4. Opção extra (sem servidor): Link de Pagamento / Cartão
Se quiser aceitar cartão ou assinatura mensal sem configurar nada extra, crie um **Link de Pagamento** no painel do Mercado Pago e cole a URL em `APOSENTO_CONFIG.mpPaymentLinkUrl` no topo de [script.js](script.js). O botão `"Ou apoiar com cartão via Mercado Pago"` aparece automaticamente em `semeadores.html`.

---

## 5. Checklist de segurança recomendada
- [ ] Rodar a migration SQL e ativar RLS
- [ ] Criar usuário admin novo no Supabase Auth
- [ ] **Nunca** commitar `.env` ou `MP_ACCESS_TOKEN` no repositório
- [ ] Trocar/ignorar definitivamente a senha antiga que ficou no histórico de commits do GitHub (como o novo painel usa Supabase Auth, ela não tem mais efeito)

# Aposento Alto

**Portal de Oração e Espiritualidade Cristã**

Um lugar de encontro com Deus — gratuito, sereno, sem anúncios invasivos e instalável como PWA.

## Funcionalidades

- **Versículo do Dia** — dezenas de passagens filtráveis por estado do coração, envio direto no WhatsApp, compartilhamento com UTM e gerador de Card 9:16 para Stories (com share nativo no celular)
- **Sala de Oração & Silêncio** — temporizador devocional (3 a 30 min) com faixas instrumentais em loop contínuo e opção de silêncio absoluto
- **Momento no Aposento** — experiência guiada de 3 etapas (respiração contemplativa, Palavra e oração)
- **Jornadas Devocionais** — trilhas bíblicas guiadas de 3 e 7 dias com progresso salvo localmente
- **Diário Espiritual** — registro privado no navegador com exportação para PDF
- **Comunidade & Intercessão** — mural de pedidos de oração e testemunhos em tempo real via Supabase
- **Palavra da Manhã** — captura de e-mails para retenção orgânica (`newsletter_leads`)
- **Semeadores & Livraria Devocional** — apoio voluntário via **Pix direto (CNPJ)** e checkout **Pix QR Code (Mercado Pago via Supabase Edge Functions)**, além de curadoria de Bíblias e livros na Amazon
- **Painel Interno Protegido** (`painel-interno-aa73.html`) — autenticado via Supabase Auth + RLS, com KPIs orgânicos, doações confirmadas, exportação CSV e gerador de links UTM

## Tecnologia

- Frontend: HTML5 + CSS3 + JavaScript puro + PWA Offline (`service-worker.js` v2.1)
- Banco / Realtime / Auth: Supabase
- Pagamentos (opcional e seguro): Supabase Edge Functions (`mp-pix`, `mp-webhook`) integradas à API Pix do Mercado Pago

## Guias do Projeto

- [DOCUMENTACAO_PROJETO.md](DOCUMENTACAO_PROJETO.md) — visão, design system e arquitetura
- [CONFIGURACAO_POS_DEPLOY.md](CONFIGURACAO_POS_DEPLOY.md) — passo a passo para ativar Auth/RLS e Mercado Pago (sem expor chaves no GitHub)
- [DIVULGACAO_ORGANICA.md](DIVULGACAO_ORGANICA.md) — kit pronto de legendas, roteiros e links UTM para espalhar organicamente

## Versículo

> "E estando todos juntos no mesmo lugar, de repente veio do céu um som,
> como de um vento veemente e impetuoso." — Atos 2:1-2

---

*Feito com fé e propósito, para a glória de Deus.*

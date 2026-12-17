import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import {
  isValidEmail,
  PROJECT_TAG,
  sanitizeText,
  supabaseRest,
} from '../_shared/mercadopago.ts';

const MP_API = 'https://api.mercadopago.com';
const MIN_AMOUNT = 1.0;
const MAX_AMOUNT = 50000.0;

function getNotificationUrl(): string | null {
  const override = (Deno.env.get('MP_WEBHOOK_URL') || '').trim();
  if (/^https:\/\/.+/i.test(override)) return override;
  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
  if (/^https:\/\/.+/i.test(supabaseUrl)) {
    return `${supabaseUrl}/functions/v1/mp-webhook`;
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: getCorsHeaders(req) });
  }

  const accessToken = (Deno.env.get('MP_ACCESS_TOKEN') || '').trim();
  const url = new URL(req.url);

  // Healthcheck público para o frontend saber se o Mercado Pago está ativo
  if (req.method === 'GET' && url.searchParams.get('health') === '1') {
    return jsonResponse(req, {
      ok: true,
      configured: Boolean(accessToken),
      project: PROJECT_TAG,
    });
  }

  if (!accessToken) {
    return jsonResponse(
      req,
      {
        error: 'MERCADOPAGO_NOT_CONFIGURED',
        message: 'Pagamento automático aguardando configuração de MP_ACCESS_TOKEN no Supabase.',
      },
      503,
    );
  }

  // Consulta de status de pagamento Pix (isolada para o projeto aposento-alto)
  if (req.method === 'GET') {
    const paymentId = (url.searchParams.get('id') || '').trim();
    if (!paymentId || !/^[a-zA-Z0-9_-]{1,64}$/.test(paymentId)) {
      return jsonResponse(req, { error: 'INVALID_PAYMENT_ID', message: 'ID de pagamento inválido.' }, 400);
    }

    try {
      const mpRes = await fetch(`${MP_API}/v1/payments/${encodeURIComponent(paymentId)}`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (!mpRes.ok) {
        return jsonResponse(req, { error: 'PAYMENT_NOT_FOUND', message: 'Pagamento não encontrado.' }, 404);
      }

      const mpData = await mpRes.json();
      if (mpData?.metadata?.project !== PROJECT_TAG) {
        return jsonResponse(req, { error: 'PAYMENT_NOT_FOUND', message: 'Pagamento não encontrado.' }, 404);
      }

      const status = String(mpData.status || 'pending');
      const paid = status === 'approved';

      // Sincroniza status na tabela de doações (falha silenciosa caso migration pendente)
      try {
        await supabaseRest(`doacoes_semeadores?mp_payment_id=eq.${encodeURIComponent(paymentId)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            status,
            paid_at: paid ? new Date().toISOString() : null,
            updated_at: new Date().toISOString(),
          }),
        });
      } catch (_) {}

      return jsonResponse(req, {
        id: String(mpData.id),
        status,
        paid,
        amount: Number(mpData.transaction_amount || 0),
      });
    } catch (_) {
      return jsonResponse(req, { error: 'MP_LOOKUP_FAILED', message: 'Não foi possível consultar o pagamento.' }, 502);
    }
  }

  // Criação de cobrança Pix de apoio voluntário
  if (req.method === 'POST') {
    let payload: Record<string, unknown>;
    try {
      payload = await req.json();
    } catch (_) {
      return jsonResponse(req, { error: 'INVALID_JSON', message: 'Corpo da requisição inválido.' }, 400);
    }

    const rawAmount = Number(String(payload.amount ?? '').replace(',', '.'));
    if (!Number.isFinite(rawAmount) || rawAmount < MIN_AMOUNT || rawAmount > MAX_AMOUNT) {
      return jsonResponse(
        req,
        {
          error: 'INVALID_AMOUNT',
          message: `Informe um valor entre R$ ${MIN_AMOUNT.toFixed(2)} e R$ ${MAX_AMOUNT.toFixed(2)}.`,
        },
        400,
      );
    }

    const amount = Number(rawAmount.toFixed(2));
    const donorName = sanitizeText(payload.name, 80);
    const rawEmail = sanitizeText(payload.email, 160).toLowerCase();
    const donorMessage = sanitizeText(payload.message, 280);
    const visitorId = sanitizeText(payload.visitor_id, 80) || 'vis_anonymous';
    const source = sanitizeText(payload.source, 60) || 'direto';
    const campaign = sanitizeText(payload.campaign, 80) || 'nenhuma';

    const fallbackEmail = (Deno.env.get('MP_DEFAULT_PAYER_EMAIL') || 'semeador@aposentoalto.com.br').trim();
    const payerEmail = rawEmail && isValidEmail(rawEmail) ? rawEmail : fallbackEmail;
    const sessionId = crypto.randomUUID();
    const notificationUrl = getNotificationUrl();

    const mpBody: Record<string, unknown> = {
      transaction_amount: amount,
      description: 'Apoio Voluntário — Aposento Alto (Semeadores)',
      payment_method_id: 'pix',
      external_reference: sessionId,
      payer: {
        email: payerEmail,
        ...(donorName ? { first_name: donorName.split(' ')[0].slice(0, 40) } : {}),
      },
      metadata: {
        project: PROJECT_TAG,
        session_id: sessionId,
        visitor_id: visitorId,
        source,
        campaign,
      },
    };

    if (notificationUrl) {
      mpBody.notification_url = notificationUrl;
    }

    try {
      const mpRes = await fetch(`${MP_API}/v1/payments`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify(mpBody),
      });

      const mpData = await mpRes.json();
      if (!mpRes.ok) {
        console.error('Mercado Pago create error:', mpRes.status, mpData?.message || mpData?.error);
        return jsonResponse(
          req,
          {
            error: 'MP_CREATE_FAILED',
            message: 'Não foi possível gerar o Pix no momento. Tente novamente ou use a chave CNPJ direta.',
          },
          502,
        );
      }

      const paymentId = String(mpData.id);
      const txData = mpData.point_of_interaction?.transaction_data || {};
      const status = String(mpData.status || 'pending');

      // Registra doação e evento de analytics (sem interromper o retorno se DB ainda não tiver a tabela)
      try {
        await supabaseRest('doacoes_semeadores', {
          method: 'POST',
          prefer: 'return=minimal',
          body: JSON.stringify({
            mp_payment_id: paymentId,
            session_id: sessionId,
            amount,
            status,
            donor_name: donorName || null,
            donor_email: rawEmail && isValidEmail(rawEmail) ? rawEmail : null,
            donor_message: donorMessage || null,
            visitor_id: visitorId,
            source,
            campaign,
          }),
        });
      } catch (_) {}

      try {
        await supabaseRest('eventos_analytics', {
          method: 'POST',
          prefer: 'return=minimal',
          body: JSON.stringify({
            visitor_id: visitorId,
            event_name: 'pix_donation_created',
            page: 'semeadores.html',
            details: { amount, payment_id: paymentId },
            source,
            campaign,
            is_mobile: Boolean(payload.is_mobile),
          }),
        });
      } catch (_) {}

      return jsonResponse(req, {
        id: paymentId,
        session_id: sessionId,
        status,
        amount,
        qr_code: txData.qr_code || '',
        qr_code_base64: txData.qr_code_base64 || '',
        ticket_url: txData.ticket_url || '',
      });
    } catch (err) {
      console.error('mp-pix unexpected error:', err);
      return jsonResponse(
        req,
        { error: 'MP_INTERNAL_ERROR', message: 'Falha ao comunicar com o Mercado Pago.' },
        502,
      );
    }
  }

  return jsonResponse(req, { error: 'METHOD_NOT_ALLOWED', message: 'Método não suportado.' }, 405);
});

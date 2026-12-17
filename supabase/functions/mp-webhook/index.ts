import {
  PROJECT_TAG,
  supabaseRest,
  verifyWebhookSignature,
} from '../_shared/mercadopago.ts';

const MP_API = 'https://api.mercadopago.com';

function reply(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'GET') {
    return reply({ ok: true, service: 'aposento-alto-mp-webhook' });
  }
  if (req.method !== 'POST') {
    return reply({ error: 'METHOD_NOT_ALLOWED' }, 405);
  }

  const url = new URL(req.url);
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch (_) {
    // Alguns pings de webhook chegam apenas via query string
  }

  const topic = String(body.type || body.topic || url.searchParams.get('type') || url.searchParams.get('topic') || '');
  const action = String(body.action || '');
  const dataObj = (body.data && typeof body.data === 'object') ? (body.data as Record<string, unknown>) : {};
  const dataId = String(
    dataObj.id || url.searchParams.get('data.id') || url.searchParams.get('id') || '',
  ).trim();

  const webhookSecret = (Deno.env.get('MP_WEBHOOK_SECRET') || '').trim();
  if (webhookSecret && dataId) {
    const valid = await verifyWebhookSignature({
      xSignature: req.headers.get('x-signature'),
      xRequestId: req.headers.get('x-request-id'),
      dataId,
      secret: webhookSecret,
    });
    if (!valid) {
      return reply({ error: 'INVALID_SIGNATURE' }, 401);
    }
  }

  const isPaymentEvent = topic === 'payment' || action.startsWith('payment.');
  if (!isPaymentEvent || !dataId) {
    return reply({ ignored: true });
  }

  const accessToken = (Deno.env.get('MP_ACCESS_TOKEN') || '').trim();
  if (!accessToken) {
    return reply({ ignored: false, status: 'unconfigured' }, 503);
  }

  try {
    const mpRes = await fetch(`${MP_API}/v1/payments/${encodeURIComponent(dataId)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!mpRes.ok) {
      return reply({ error: 'MP_LOOKUP_FAILED' }, 502);
    }

    const mpData = await mpRes.json();
    // Isolamento multi-projeto: ignora pagamentos de outros apps (ex.: MeuZapWrapped)
    if (mpData?.metadata?.project !== PROJECT_TAG) {
      return reply({ ignored: true, reason: 'other_project' });
    }

    const paymentId = String(mpData.id);
    const status = String(mpData.status || 'pending');
    const amount = Number(mpData.transaction_amount || 0);
    const visitorId = String(mpData?.metadata?.visitor_id || 'vis_anonymous');
    const source = String(mpData?.metadata?.source || 'direto');
    const campaign = String(mpData?.metadata?.campaign || 'nenhuma');

    // Descobre status anterior para evitar evento duplicado de aprovação
    let previousStatus = '';
    try {
      const existingRes = await supabaseRest(
        `doacoes_semeadores?mp_payment_id=eq.${encodeURIComponent(paymentId)}&select=status`,
      );
      if (existingRes && existingRes.ok) {
        const rows = await existingRes.json();
        if (Array.isArray(rows) && rows.length > 0) {
          previousStatus = String(rows[0].status || '');
        }
      }
    } catch (_) {}

    const patchRes = await supabaseRest(`doacoes_semeadores?mp_payment_id=eq.${encodeURIComponent(paymentId)}`, {
      method: 'PATCH',
      prefer: 'return=representation',
      body: JSON.stringify({
        status,
        paid_at: status === 'approved' ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      }),
    });

    // Caso a cobrança não exista ainda localmente, cria o registro
    if (patchRes && patchRes.ok) {
      const updatedRows = await patchRes.json();
      if (Array.isArray(updatedRows) && updatedRows.length === 0) {
        await supabaseRest('doacoes_semeadores', {
          method: 'POST',
          prefer: 'return=minimal',
          body: JSON.stringify({
            mp_payment_id: paymentId,
            session_id: String(mpData.external_reference || ''),
            amount,
            status,
            visitor_id: visitorId,
            source,
            campaign,
            paid_at: status === 'approved' ? new Date().toISOString() : null,
          }),
        });
      }
    }

    if (status === 'approved' && previousStatus !== 'approved') {
      await supabaseRest('eventos_analytics', {
        method: 'POST',
        prefer: 'return=minimal',
        body: JSON.stringify({
          visitor_id: visitorId,
          event_name: 'pix_donation_approved',
          page: 'semeadores.html',
          details: { amount, payment_id: paymentId },
          source,
          campaign,
          is_mobile: false,
        }),
      });
    }

    return reply({ ok: true, paymentId, status });
  } catch (err) {
    console.error('mp-webhook error:', err);
    return reply({ error: 'INTERNAL_ERROR' }, 500);
  }
});

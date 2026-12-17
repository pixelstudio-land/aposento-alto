// Edge Function isolada para o projeto Morada da Paz
// Reutiliza o mesmo MP_ACCESS_TOKEN já salvo no Supabase sem misturar com o Aposento Alto
// nem com o MeuZapWrapped (metadata.project = "morada-da-paz").

const MP_API = 'https://api.mercadopago.com';
const PROJECT_TAG = 'morada-da-paz';

function corsHeaders(req: Request): Record<string, string> {
  const origin = (req.headers.get('origin') || '').replace(/\/+$/, '');
  const allowed = (Deno.env.get('MORADA_ALLOWED_ORIGINS') || 'https://aposentoalto.com.br,https://www.aposentoalto.com.br,https://morada.aposentoalto.com.br,http://localhost:5500,http://127.0.0.1:5500')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Vary': 'Origin',
  };
}

function json(req: Request, body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(req) });

  const token = (Deno.env.get('MP_ACCESS_TOKEN') || '').trim();
  const url = new URL(req.url);

  if (req.method === 'GET' && url.searchParams.get('health') === '1') {
    return json(req, { ok: true, configured: Boolean(token), project: PROJECT_TAG });
  }
  if (!token) {
    return json(req, { error: 'NOT_CONFIGURED', message: 'MP_ACCESS_TOKEN não configurado.' }, 503);
  }

  if (req.method === 'GET') {
    const id = (url.searchParams.get('id') || '').trim();
    if (!id || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) return json(req, { error: 'INVALID_ID' }, 400);
    const mpRes = await fetch(`${MP_API}/v1/payments/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!mpRes.ok) return json(req, { error: 'NOT_FOUND' }, 404);
    const data = await mpRes.json();
    if (data?.metadata?.project !== PROJECT_TAG) return json(req, { error: 'NOT_FOUND' }, 404);
    const status = String(data.status || 'pending');
    return json(req, { id: String(data.id), status, paid: status === 'approved', amount: Number(data.transaction_amount || 0) });
  }

  if (req.method === 'POST') {
    const payload = await req.json().catch(() => ({} as Record<string, unknown>));
    const amount = Number(String(payload.amount ?? '').replace(',', '.'));
    if (!Number.isFinite(amount) || amount < 1 || amount > 50000) {
      return json(req, { error: 'INVALID_AMOUNT', message: 'Informe um valor entre R$ 1,00 e R$ 50.000,00.' }, 400);
    }

    const tradition = String(payload.tradition || 'espiritualidade').slice(0, 40);
    const name = String(payload.name || '').trim().slice(0, 80);
    const payerEmail = (Deno.env.get('MP_DEFAULT_PAYER_EMAIL') || 'apoio@aposentoalto.com.br').trim();

    const mpRes = await fetch(`${MP_API}/v1/payments`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify({
        transaction_amount: Number(amount.toFixed(2)),
        description: `Apoio Voluntário — Morada da Paz (${tradition})`,
        payment_method_id: 'pix',
        external_reference: crypto.randomUUID(),
        payer: {
          email: payerEmail,
          ...(name ? { first_name: name.split(' ')[0].slice(0, 40) } : {}),
        },
        metadata: { project: PROJECT_TAG, tradition },
      }),
    });

    const data = await mpRes.json();
    if (!mpRes.ok) {
      return json(req, { error: 'MP_CREATE_FAILED', message: 'Não foi possível gerar o Pix agora.' }, 502);
    }
    const tx = data.point_of_interaction?.transaction_data || {};
    return json(req, {
      id: String(data.id),
      status: String(data.status || 'pending'),
      amount: Number(data.transaction_amount || amount),
      qr_code: tx.qr_code || '',
      qr_code_base64: tx.qr_code_base64 || '',
    });
  }

  return json(req, { error: 'METHOD_NOT_ALLOWED' }, 405);
});

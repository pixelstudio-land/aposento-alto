export const PROJECT_TAG = 'aposento-alto';

export function parseXSignature(header: string | null): { ts: string; v1: string } | null {
  if (!header) return null;
  let ts = '';
  let v1 = '';
  for (const part of header.split(',')) {
    const [k, ...rest] = part.split('=');
    const key = (k || '').trim().toLowerCase();
    const val = rest.join('=').trim();
    if (key === 'ts') ts = val;
    if (key === 'v1') v1 = val.toLowerCase();
  }
  if (!ts || !v1) return null;
  return { ts, v1 };
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyWebhookSignature(params: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string;
  secret: string;
}): Promise<boolean> {
  const parsed = parseXSignature(params.xSignature);
  if (!parsed) return false;

  const manifestParts: string[] = [];
  if (params.dataId) {
    manifestParts.push(`id:${String(params.dataId).toLowerCase()};`);
  }
  if (params.xRequestId) {
    manifestParts.push(`request-id:${params.xRequestId};`);
  }
  manifestParts.push(`ts:${parsed.ts};`);
  const manifest = manifestParts.join('');

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(params.secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(manifest));
  const computedHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return constantTimeEqualHex(computedHex, parsed.v1);
}

export async function supabaseRest(
  path: string,
  options: RequestInit & { prefer?: string } = {},
): Promise<Response | null> {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return null;

  const headers: Record<string, string> = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.prefer) {
    headers.Prefer = options.prefer;
  }

  return fetch(`${url.replace(/\/+$/, '')}/rest/v1/${path}`, {
    ...options,
    headers,
  });
}

export function sanitizeText(value: unknown, maxLen: number): string {
  return String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) && value.length <= 160;
}

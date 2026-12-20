import { createHmac, timingSafeEqual } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const cookieName = 'chunkford_nlt_access';
const route = '/api/bible-nlt';
const sessionSeconds = 8 * 60 * 60;
const codePattern = /^[0-9]{4}$/;

function getConfig() {
  const code = process.env.BIBLE_NLT_ACCESS_CODE;
  const secret = process.env.BIBLE_NLT_SESSION_SECRET;
  const url = process.env.BIBLE_NLT_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.BIBLE_NLT_SUPABASE_KEY;
  if (!codePattern.test(code ?? '') || !secret || secret.length < 32 || !url || !key) return null;
  const base = new URL(url);
  if (base.protocol !== 'https:' || base.username || base.password) return null;
  const headers = { apikey: key };
  if (key.startsWith('eyJ')) headers.authorization = `Bearer ${key}`;
  return { code, secret, base, headers };
}

function equal(first, second) {
  const a = Buffer.from(first);
  const b = Buffer.from(second);
  return a.length === b.length && timingSafeEqual(a, b);
}

function sign(value, config) {
  return createHmac('sha256', config.secret).update(value).digest('base64url');
}

function sessionSignature(expires, config) {
  return sign(`bible-nlt:session:${expires}:${config.code}`, config);
}

function validSession(req, config) {
  const cookies = (req.headers.cookie ?? '').split(';').map(part => part.trim());
  const session = cookies.find(part => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  if (!session || !/^\d{10}\.[a-zA-Z0-9_-]{43}$/.test(session)) return false;
  const [expires, signature] = session.split('.');
  return Number(expires) > Math.floor(Date.now() / 1000) && equal(signature, sessionSignature(expires, config));
}

async function unlock(req, res, config) {
  if (req.headers['sec-fetch-site'] === 'cross-site') {
    return res.status(403).json({ error: 'Access denied.' });
  }
  const code = req.body?.code;
  if (typeof code !== 'string' || !codePattern.test(code)) {
    return res.status(400).json({ error: 'Enter four digits.' });
  }

  const ip = process.env.VERCEL === '1'
    ? req.headers['x-forwarded-for']?.split(',')[0].trim()
    : req.socket.remoteAddress;
  if (!ip) return res.status(503).json({ error: 'NLT access is temporarily unavailable.' });

  const response = await fetch(new URL('/rest/v1/rpc/bible_nlt_allow_attempt', config.base), {
    method: 'POST',
    headers: { ...config.headers, 'content-type': 'application/json' },
    body: JSON.stringify({ p_client: sign(`bible-nlt:client:${ip}`, config) }),
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return res.status(503).json({ error: 'NLT access is temporarily unavailable.' });
  if (await response.json() !== true) {
    res.setHeader('Retry-After', '900');
    return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
  }
  if (!equal(code, config.code)) return res.status(403).json({ error: 'That code is incorrect.' });

  const expires = Math.floor(Date.now() / 1000) + sessionSeconds;
  const value = `${expires}.${sessionSignature(expires, config)}`;
  res.setHeader('Set-Cookie', `${cookieName}=${value}; Path=${route}; Max-Age=${sessionSeconds}; Secure; HttpOnly; SameSite=Strict`);
  return res.status(204).end();
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).end();
  }

  try {
    const config = getConfig();
    if (!config) return res.status(503).json({ error: 'NLT access is not configured.' });
    if (req.method === 'POST') return await unlock(req, res, config);
    if (!validSession(req, config)) return res.status(401).json({ error: 'Enter your NLT access code.' });

    const response = await fetch(new URL('/storage/v1/object/authenticated/bible-licensed/nlt.json', config.base), {
      headers: config.headers,
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok || !response.body) return res.status(503).json({ error: 'The NLT text is temporarily unavailable.' });
    res.status(200);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    await pipeline(Readable.fromWeb(response.body), res);
  } catch {
    if (res.headersSent || res.destroyed) return res.destroy();
    return res.status(503).json({ error: 'NLT access is temporarily unavailable.' });
  }
}

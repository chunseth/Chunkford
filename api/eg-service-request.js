// Set EG_SERVICE_TO to the shop's confirmed inbox and EG_SERVICE_FROM to a verified Resend sender.
const { createHash } = require('node:crypto');

const services = {
  brakes: 'Brake service',
  diagnostics: 'Engine diagnostics',
  maintenance: 'Oil & maintenance',
  'starting-charging': 'Starting & charging',
  other: 'Something else / unsure'
};

function boundedText(text, max) {
  return typeof text === 'string' && text.trim().length > 0 && text.length <= max;
}

module.exports = async function handler(req, res) {
  const { RESEND_API_KEY, EG_SERVICE_TO, EG_SERVICE_FROM } = process.env;
  const available = Boolean(RESEND_API_KEY && EG_SERVICE_FROM && EG_SERVICE_TO);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ available });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).end();
  }
  if (!available) return res.status(503).json({ error: 'unavailable' });
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return res.status(415).end();

  const { year, make, model, name, phone, service, details } = req.body || {};
  if (!Number.isInteger(year) || year < 1886 || year > new Date().getFullYear() + 1 ||
      !boundedText(make, 60) || !boundedText(model, 70) || !boundedText(name, 90) ||
      !boundedText(phone, 26) || !/^[\d() .+-]+$/.test(phone) || phone.replace(/\D/g, '').length < 7 ||
      !boundedText(details, 1800) || typeof service !== 'string' || !Object.hasOwn(services, service)) {
    return res.status(400).json({ error: 'details' });
  }

  const payload = JSON.stringify({
    from: EG_SERVICE_FROM, to: [EG_SERVICE_TO], subject: 'EG service request · ' + services[service],
    text: ['Name: ' + name.trim(), 'Callback: ' + phone.trim(), 'Vehicle: ' + [year, make.trim(), model.trim()].join(' '),
      'Service: ' + services[service], '', details.trim()].join('\n')
  });
  try {
    const delivery = await fetch('https://api.resend.com/emails', {
      method: 'POST', body: payload, signal: AbortSignal.timeout(12000),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + RESEND_API_KEY,
        'Idempotency-Key': createHash('sha256').update(payload).digest('hex') }
    });
    if (delivery.ok && (await delivery.json()).id) return res.status(200).json({ accepted: true });
  } catch {
    // Retry the same request with the same delivery key.
  }
  return res.status(502).json({ error: 'delivery' });
};

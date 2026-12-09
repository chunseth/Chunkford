// Configure RESEND_API_KEY, MI_CASITA_MAIL_FROM and MI_CASITA_MAIL_TO in Vercel.
const { createHash } = require('node:crypto');

const cakeDesigns = new Set([
  '', 'Cherry buttercream', 'Berries & blossoms',
  'Roses and butterflies', 'Birthday dachshund',
  'Mother’s Day fruit cake', 'Father’s Day strawberries', 'Fruit and swirls'
]);

function textField(value, max) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}

function validDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + 'T12:00:00Z');
  const today = new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Chicago'}).format(new Date());
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().startsWith(date) && date >= today;
}

function readAttachments(photos) {
  if (!Array.isArray(photos) || photos.length > 3) return null;
  let total = 0;
  const attachments = [];
  for (const content of photos) {
    if (typeof content !== 'string' || content.length > 4000000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(content)) return null;
    const buffer = Buffer.from(content, 'base64');
    total += buffer.length;
    if (total > 3000000 || buffer.toString('base64') !== content) return null;
    let extension;
    if (buffer.subarray(0, 3).toString('hex') === 'ffd8ff') extension = 'jpg';
    if (buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') extension = 'png';
    if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') extension = 'webp';
    if (!extension) return null;
    attachments.push({ filename: 'reference-' + (attachments.length + 1) + '.' + extension, content });
  }
  return attachments;
}

module.exports = async function handler(req, res) {
  const { RESEND_API_KEY, MI_CASITA_MAIL_FROM, MI_CASITA_MAIL_TO } = process.env;
  const available = Boolean(RESEND_API_KEY && MI_CASITA_MAIL_FROM && MI_CASITA_MAIL_TO);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({available});
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).end();
  }
  if (!available) return res.status(503).json({error: 'unavailable'});
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return res.status(415).end();
  const {name, email, date, servings, details, design, photos, language} = req.body || {};
  if (!textField(name, 100) || !textField(email, 254) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || !validDate(date) || !Number.isInteger(servings) || servings < 1 || servings > 9999
      || !textField(details, 2000) || !cakeDesigns.has(design)) {
    return res.status(400).json({error: 'details'});
  }
  const attachments = readAttachments(photos);
  if (!attachments) return res.status(400).json({error: 'photos'});
  const message = {
    from: MI_CASITA_MAIL_FROM, to: [MI_CASITA_MAIL_TO], reply_to: email,
    subject: 'Mi Casita cake inquiry · ' + date,
    text: ['Name: ' + name.trim(), 'Email: ' + email, 'Event: ' + date, 'Servings: ' + servings,
      'Language: ' + (language === 'es' ? 'Español' : 'English'), 'Design: ' + (design || 'Custom idea'), '', details.trim()].join('\n'),
    attachments
  };
  const payload = JSON.stringify(message);
  const key = createHash('sha256').update(payload).digest('hex');
  try {
    const delivery = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(12000), body: payload,
      headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + RESEND_API_KEY, 'Idempotency-Key': key}
    });
    if (delivery.ok && (await delivery.json()).id) return res.status(200).json({accepted: true});
  } catch {
    // The visitor may retry the same payload without sending a duplicate.
  }
  return res.status(502).json({error: 'delivery'});
};

const nodemailer = require('nodemailer');
const mailbox = 'info@uppvis.is';
// Best-effort throttling within each warm function instance.
const recent = new Map();
const limits = {email: 254, name: 128, company: 128, message: 5000, verify: 2};

module.exports = async function contact(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const reply = (status, result) => res.status(status).json({result});
  if (req.method !== 'POST') return reply(405, 'method');
  if (req.headers.origin !== 'https://' + req.headers.host ||
      req.headers['content-type']?.split(';')[0] !== 'application/json') {
    return reply(403, 'forbidden');
  }
  const body = req.body;
  if (!body || body.website) return reply(400, 'invalid');
  const fields = {};
  for (const [key, max] of Object.entries(limits)) {
    const value = typeof body[key] === 'string' ? body[key].trim() : '';
    if ((!value && key !== 'company') || value.length > max ||
        (key !== 'message' && /[\r\n]/.test(value))) return reply(400, 'invalid');
    fields[key] = value;
  }
  const {email, name, company, message, verify} = fields;
  if (!/^[^@\s<>,;:"\\]+@(?:[a-z0-9-]+\.)+[a-z]{2,63}$/i.test(email) ||
      email.slice(0, 2) !== verify) return reply(400, 'invalid');
  if (!process.env.ZOHO_APP_PASSWORD) return reply(503, 'unavailable');
  const now = Date.now();
  const ip = req.headers['x-real-ip'] || 'unknown';
  for (const [key, bucket] of recent) if (bucket.until <= now) recent.delete(key);
  const bucket = recent.get(ip) || {until: now + 60000, count: 0};
  if (++bucket.count > 4 || recent.size >= 1000) return reply(429, 'slow_down');
  recent.set(ip, bucket);
  const smtp = nodemailer.createTransport({
    host: 'smtp.zoho.com', port: 465, secure: true,
    auth: {user: mailbox, pass: process.env.ZOHO_APP_PASSWORD},
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 15000,
    disableFileAccess: true, disableUrlAccess: true
  });
  try {
    const sent = await smtp.sendMail({
      from: mailbox, to: mailbox, replyTo: {address: email, name},
      subject: 'Message from uppvis.is',
      text: `Sender: ${name}<${email}>\nCompany: ${company || 'N/A'}\n\n\n${message}`
    });
    if (sent.accepted.includes(mailbox)) return reply(202, 'submitted');
    return reply(502, 'unconfirmed');
  } catch (error) {
    console.error('Contact SMTP', error.code, error.responseCode);
    return reply(502, 'unconfirmed');
  }
};

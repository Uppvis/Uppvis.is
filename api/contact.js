// Keep the existing Django form as the sole mail sender. Each submission
// uses a fresh anonymous form session, never the visitor's cookies.
const site = 'https://uppvis.is/';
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
  const fields = new URLSearchParams();
  for (const [key, max] of Object.entries(limits)) {
    const value = typeof body[key] === 'string' ? body[key].trim() : '';
    if ((!value && key !== 'company') || value.length > max ||
        (key !== 'message' && /[\r\n]/.test(value))) return reply(400, 'invalid');
    fields.set(key, value);
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(fields.get('email')) ||
      fields.get('email').slice(0, 2) !== fields.get('verify')) return reply(400, 'invalid');

  const options = {redirect: 'manual', signal: AbortSignal.timeout(15000)};
  try {
    const page = await fetch(site, options);
    if (!page.ok) return reply(503, 'unavailable');
    const html = await page.text();
    const token = html.match(/name="csrfmiddlewaretoken"\s+value="([a-zA-Z0-9]+)"/)?.[1];
    const cookie = page.headers.getSetCookie().find(s => s.startsWith('csrftoken='))?.split(';')[0];
    if (!cookie || !token || !html.includes('action="/contact/"')) return reply(503, 'unavailable');
    fields.set('csrfmiddlewaretoken', token);
    const sent = await fetch(site + 'contact/', {
      ...options, method: 'POST', body: fields, headers: {Cookie: cookie, Referer: site}
    });
    if (sent.status === 302 && sent.headers.get('location') === '/') return reply(202, 'submitted');
    return reply(502, 'unconfirmed');
  } catch {
    return reply(502, 'unconfirmed');
  }
};

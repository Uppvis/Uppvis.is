const test = require('node:test');
const assert = require('node:assert/strict');
const mail = require('nodemailer');
const handler = require('../api/contact');
const host = 'uppvis-is.vercel.app';
const headers = {host, origin: 'https://' + host, 'content-type': 'application/json'};
const body = {name: 'Prófun', email: 'test@example.org', message: 'Takk!', verify: 'te'};

async function submit(changes = {}) {
  let status;
  await handler({method:'POST', headers, body, ...changes}, {
    setHeader() {}, status(value) {status = value; return {json() {}};}
  });
  return status;
}

test('contact form accepts only validated submissions to the company mailbox', async t => {
  delete process.env.ZOHO_APP_PASSWORD;
  assert.equal(await submit(), 503);
  process.env.ZOHO_APP_PASSWORD = 'mock';
  const sent = [];
  t.mock.method(mail, 'createTransport', () => ({
    async sendMail(message) {
      sent.push(message);
      return {accepted: [message.to]};
    }
  }));
  assert.equal(await submit({method:'GET'}), 405);
  assert.equal(await submit({headers:{...headers,origin:'https://example.org'}}), 403);
  for (const invalid of [{website:'bot'}, {verify:'xy'}, {email:'test@example.org,b@example.org'}, {name:'a\r\nb'}, {message:''}]) {
    assert.equal(await submit({body:{...body,...invalid}}), 400);
  }
  assert.equal(sent.length, 0);
  assert.equal(await submit({body:{...body,to:'other@example.org'}}), 202);
  assert.equal(sent[0].to,'info@uppvis.is');
  assert.equal(sent[0].replyTo.address,body.email);
  assert.equal(sent[0].text,'Sender: Prófun<test@example.org>\nCompany: N/A\n\n\nTakk!');
  for (let i=0;i<3;i++) assert.equal(await submit(),202);
  assert.equal(await submit(),429);
});

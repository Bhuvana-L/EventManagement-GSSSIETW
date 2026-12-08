const https = require('https');

/**
 * Send email via Brevo Transactional Email API v3
 * No SMTP needed — uses the API key directly over HTTPS
 */
const sendEmail = async ({ to, subject, html, text }) => {
  const apiKey     = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL || 'anumpamaks209@gmail.com';
  const senderName  = process.env.BREVO_SENDER_NAME  || 'GSSSIETW Event Portal';

  if (!apiKey || apiKey.includes('your_')) {
    // Simulation mode
    console.log('\n════════════ [EMAIL LOG - No API Key] ════════════');
    console.log(`To      : ${to}`);
    console.log(`Subject : ${subject}`);
    console.log(`Body    : ${(text || (html || '').replace(/<[^>]*>?/gm, '')).substring(0, 300)}`);
    console.log('══════════════════════════════════════════════════\n');
    return { simulated: true };
  }

  const payload = JSON.stringify({
    sender: { name: senderName, email: senderEmail },
    to: [{ email: to }],
    subject,
    htmlContent: html || `<p>${text || ''}</p>`,
    textContent: text || (html || '').replace(/<[^>]*>?/gm, '')
  });

  return new Promise((resolve) => {
    const options = {
      hostname: 'api.brevo.com',
      path: '/v3/smtp/email',
      method: 'POST',
      headers: {
        'accept':       'application/json',
        'api-key':      apiKey,
        'content-type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        if (res.statusCode === 201) {
          const result = JSON.parse(body);
          console.log(`✔ Email sent via Brevo API → ${to} | messageId: ${result.messageId}`);
          resolve({ messageId: result.messageId });
        } else {
          console.error(`✘ Brevo API error (${res.statusCode}) → ${to}: ${body}`);
          resolve({ error: body });
        }
      });
    });

    req.on('error', (e) => {
      console.error(`✘ Brevo API request failed → ${to}: ${e.message}`);
      resolve({ error: e.message });
    });

    req.write(payload);
    req.end();
  });
};

module.exports = { sendEmail };

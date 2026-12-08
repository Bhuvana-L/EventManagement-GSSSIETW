require('dotenv').config();
const https = require('https');

const req = https.request({
  hostname: 'api.brevo.com',
  path: '/v3/smtp/statistics/events?limit=3&sort=desc',
  method: 'GET',
  headers: { 'accept': 'application/json', 'api-key': process.env.BREVO_API_KEY }
}, (res) => {
  let body = '';
  res.on('data', c => body += c);
  res.on('end', () => {
    const data = JSON.parse(body);
    console.log('\nLatest delivery events:');
    (data.events || []).forEach(e => {
      console.log(`  To: ${e.email} | Event: ${e.event} | Date: ${e.date}`);
      if (e.reason) console.log(`    ✘ Reason: ${e.reason}`);
    });
    process.exit(0);
  });
});
req.on('error', e => { console.log('Error:', e.message); process.exit(1); });
req.end();

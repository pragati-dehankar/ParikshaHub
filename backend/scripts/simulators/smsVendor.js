import express from 'express';

const app = express();
app.use(express.json());

let failAll = false;
const sent = [];

app.post('/mode', (req, res) => {
  failAll = Boolean(req.body?.fail);
  res.json({ failAll });
});

app.post('/send', (req, res) => {
  if (failAll || req.body?.payload?.forceSmsFail) {
    return res.status(503).json({ ok: false, error: 'SMS vendor unavailable' });
  }
  sent.push({ receivedAt: new Date().toISOString(), ...req.body });
  res.status(200).json({ ok: true });
});

app.get('/messages', (_req, res) => res.json({ count: sent.length, messages: sent }));

app.listen(4002, () => console.log('sms vendor simulator :4002'));

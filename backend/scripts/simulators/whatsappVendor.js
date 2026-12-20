import express from 'express';

const app = express();
app.use(express.json());

const sent = [];

app.post('/send', (req, res) => {
  sent.push({ receivedAt: new Date().toISOString(), ...req.body });
  res.status(200).json({ ok: true });
});

app.get('/messages', (_req, res) => res.json({ count: sent.length, messages: sent }));

app.listen(4003, () => console.log('whatsapp vendor simulator :4003'));

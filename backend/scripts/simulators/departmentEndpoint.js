import express from 'express';

const app = express();
app.use(express.json());

const received = new Map();

app.post('/notifications', (req, res) => {
  const evt = req.body;
  if (evt?.eventId && !received.has(evt.eventId)) {
    received.set(evt.eventId, { receivedAt: new Date().toISOString(), ...evt });
  }
  res.status(200).json({ ok: true, count: received.size });
});

app.get('/notifications', (_req, res) =>
  res.json({ count: received.size, notifications: Array.from(received.values()) }),
);

app.listen(4004, () => console.log('department endpoint simulator :4004'));

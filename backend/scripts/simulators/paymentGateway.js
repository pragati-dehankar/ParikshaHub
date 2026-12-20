import express from 'express';

const app = express();
app.use(express.json());

app.post('/orders', (req, res) => {
  const { gatewayTxnId, callbackUrl, status = 'SUCCESS', duplicates = 3 } = req.body;
  res.status(202).json({ accepted: true });
  for (let i = 0; i < duplicates; i++) {
    setTimeout(() => {
      fetch(callbackUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ gatewayTxnId, status }),
      }).catch((e) => console.error('callback failed', e.message));
    }, 300 + Math.random() * 800);
  }
});

app.listen(4001, () => console.log('payment gateway simulator :4001'));

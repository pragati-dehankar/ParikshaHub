const [base = 'http://localhost:3004/api', hubId = 'HUB-01', shift = 'S1', ...barcodes] = process.argv.slice(2);

const answers = () =>
  Array.from({ length: 150 }, () => ['A', 'B', 'C', 'D', null][Math.floor(Math.random() * 5)]);

async function upload(barcode) {
  const body = JSON.stringify({
    barcode,
    shift,
    unreadable: barcode.endsWith('-bad'),
    answers: answers(),
  });
  const send = () => {
    const fd = new FormData();
    fd.append('hubId', hubId);
    fd.append('barcode', barcode);
    fd.append('sheet', new Blob([body]), `${barcode}.json`);
    return fetch(`${base}/scans`, { method: 'POST', body: fd }).then((r) => r.status);
  };
  console.log(barcode, await Promise.all([send(), send()]));
}

(async () => {
  for (const b of barcodes) await upload(b);
})();

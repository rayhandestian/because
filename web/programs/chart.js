// Ice cream sold per month. One bar has left the chart.
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;

const csv = `month,sold
Mar,31
Apr,48
May,77
Jun,98
Jul,142
Aug,89
Sep,52`;

const rows = csv.split('\n').slice(1).map(line => {
  const [month, sold] = line.split(',');
  return { month, sold };
});

let most = rows[0].sold;
for (const row of rows) {
  if (row.sold > most) most = row.sold;
}

const left = 56, bottom = H - 48, tall = 270;
const step = (W - left - 24) / rows.length;

ctx.fillStyle = '#fbf7ef';
ctx.fillRect(0, 0, W, H);

ctx.strokeStyle = '#d9d2c3';
ctx.fillStyle = '#6b6558';
ctx.font = '14px sans-serif';
ctx.textAlign = 'right';
for (let i = 0; i <= 4; i++) {
  const y = bottom - (i / 4) * tall;
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(W - 24, y);
  ctx.stroke();
  ctx.fillText(Math.round((i / 4) * most), left - 10, y + 5);
}

ctx.textAlign = 'center';
rows.forEach((row, i) => {
  const height = (row.sold / most) * tall;
  const x = left + i * step + 10;
  ctx.fillStyle = row.sold === most ? '#e8590c' : '#4c9f9a';
  ctx.fillRect(x, bottom - height, step - 20, height);
  ctx.fillStyle = '#6b6558';
  ctx.fillText(row.month, x + step / 2 - 10, bottom + 24);
});

ctx.font = 'bold 18px sans-serif';
ctx.textAlign = 'left';
ctx.fillStyle = '#2f2b24';
ctx.fillText(`Best month: ${most} sold`, left, 34);

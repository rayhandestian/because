// Write or paste your own program here, or drop a .js or .html
// file on this page. It gets a canvas of 640 by 420 if it asks for one.
// The link in the address bar always holds the whole program.
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');

ctx.fillStyle = '#f7f1e3';
ctx.fillRect(0, 0, 640, 420);

function branch(x, y, length, angle, depth) {
  if (depth === 0) return;
  const x2 = x + Math.cos(angle) * length;
  const y2 = y + Math.sin(angle) * length;
  ctx.strokeStyle = depth > 2 ? '#6b4f3a' : '#5a9e58';
  ctx.lineWidth = depth * 1.4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  branch(x2, y2, length * 0.78, angle - 0.42, depth - 1);
  branch(x2, y2, length * 0.74, angle + 0.36, depth - 1);
}
branch(320, 410, 92, -Math.PI / 2, 9);

// A meadow at dusk, drawn again sixty times a second.
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;

const dusk = ['#171a45', '#4b3a7c', '#c9637a', '#ffb27d'];
const flowers = [
  { x: 92, height: 128, petals: 7, hue: 338 },
  { x: 205, height: 168, petals: 9, hue: 42 },
  { x: 318, height: 112, petals: 6, hue: 12 },
  { x: 430, height: 150, petals: 8, hue: 286 },
  { x: 548, height: 122, petals: 7, hue: 196 },
];

// The same "random" numbers every time.
function random(seed) {
  const x = Math.sin(seed * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.8);
  dusk.forEach((color, i) => g.addColorStop(i / 3, color));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (let i = 1; i <= 40; i++) {
    ctx.fillStyle = `rgba(255, 255, 255, ${random(i) * 0.9})`;
    const size = 1 + random(i + 50) * 2;
    ctx.fillRect(random(i + 100) * W, random(i + 200) * H * 0.5, size, size);
  }
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.arc(505, 82, 34, 0, Math.PI * 2);
  ctx.fill();
}

function drawHill(top, bumps, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 20) {
    ctx.lineTo(x, top + Math.sin(x / bumps) * 18);
  }
  ctx.lineTo(W, H);
  ctx.fill();
}

function drawFlower({ x, height, petals, hue }, wind) {
  const headX = x + wind, headY = H - 24 - height;
  ctx.strokeStyle = '#3f9a63';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x, H);
  ctx.quadraticCurveTo(x, H - height / 2, headX, headY);
  ctx.stroke();
  for (let i = 0; i < petals; i++) {
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate((i / petals) * Math.PI * 2 + wind / 60);
    ctx.fillStyle = `hsl(${hue + i * 5} 88% ${70 - i * 2}%)`;
    ctx.beginPath();
    ctx.ellipse(25, 0, 21, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath();
  ctx.arc(headX, headY, 11, 0, Math.PI * 2);
  ctx.fill();
}

function draw(time) {
  drawSky();
  drawHill(300, 90, '#2b3566');
  drawHill(345, 60, '#1f4b4f');
  for (const f of flowers) {
    drawFlower(f, Math.sin(time / 900 + f.x) * 14);
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);

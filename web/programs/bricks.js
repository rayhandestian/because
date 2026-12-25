// Two things are wrong with this game: the score, and one brick
// that never breaks. (Arrow keys to play; until then it plays itself.)
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;

const saved = JSON.parse('{ "player": "Ada", "score": "0" }');
let score = saved.score;

// How often each brick must be hit
const level = [
  '1121121',
  '21l1211',
  '1111111',
];
const colors = ['#ff6b6b', '#ffa94d', '#ffd43b'];

const bricks = [];
level.forEach((row, y) => {
  for (let x = 0; x < row.length; x++) {
    bricks.push({
      x: 26 + x * 85, y: 60 + y * 34,
      color: colors[y], hits: parseInt(row[x]),
    });
  }
});

const ball = { x: 320, y: 300, dx: 3.1, dy: -4.2 };
const paddle = { x: 270, width: 100 };
const keys = {};
let human = false;
addEventListener('keydown', e => { keys[e.key] = true; human = true; });
addEventListener('keyup', e => { keys[e.key] = false; });

function movePaddle() {
  if (human) {
    if (keys.ArrowLeft) paddle.x -= 7;
    if (keys.ArrowRight) paddle.x += 7;
  } else {
    paddle.x += (ball.x - paddle.x - 50 + ball.dy * 4) * 0.2;
  }
  paddle.x = Math.max(0, Math.min(W - paddle.width, paddle.x));
}

function moveBall() {
  ball.x += ball.dx;
  ball.y += ball.dy;
  if (ball.x < 8 || ball.x > W - 8) ball.dx = -ball.dx;
  if (ball.y < 8) ball.dy = -ball.dy;
  const onPaddle = ball.x > paddle.x && ball.x < paddle.x + paddle.width;
  if (ball.y > H - 40 && ball.dy > 0 && onPaddle) ball.dy = -ball.dy;
  if (ball.y > H + 20) Object.assign(ball, { x: 320, y: 300, dy: -4.2 });
  for (const b of bricks) {
    if (b.hits <= 0) continue;
    if (ball.x > b.x && ball.x < b.x + 77 && ball.y > b.y && ball.y < b.y + 26) {
      b.hits -= 1;
      score = score + 10;
      ball.dy = -ball.dy;
    }
  }
}

function draw() {
  movePaddle();
  moveBall();
  ctx.fillStyle = '#182040';
  ctx.fillRect(0, 0, W, H);
  for (const b of bricks) {
    if (b.hits <= 0) continue;
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, b.y, 77, 26);
  }
  ctx.fillStyle = '#7ee0c3';
  ctx.fillRect(paddle.x, H - 32, paddle.width, 12);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '22px sans-serif';
  ctx.fillText(`${saved.player}: ${score}`, 26, 38);
  requestAnimationFrame(draw);
}
draw();

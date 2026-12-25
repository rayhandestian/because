var z=[{id:"meadow",name:"A meadow",file:"meadow.js",kind:"canvas",hint:"Point at a petal, a star or the moon. It works the other way round too: point at a number in the code, and see what it had a part in.",code:`// A meadow at dusk, drawn again sixty times a second.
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
    ctx.fillStyle = \`rgba(255, 255, 255, \${random(i) * 0.9})\`;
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
    ctx.fillStyle = \`hsl(\${hue + i * 5} 88% \${70 - i * 2}%)\`;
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
`},{id:"receipt",name:"A till with a bug",file:"receipt.js",kind:"text",hint:"Click on the NaN.",code:`// A till that cannot add up.
const basket = [
  { name: 'Lamp', price: 40, quantity: 1 },
  { name: 'Desk', prise: 128.5, quantity: 1 },
  { name: 'Mug', price: 7.5, quantity: 4 },
  { name: 'Poster', price: 12, quantity: 2 },
];
const discounts = { Mug: 0.2, Poster: 0.1 };

function priceOf(item) {
  const discount = discounts[item.name] || 0;
  return item.price * item.quantity * (1 - discount);
}

function money(amount) {
  return amount.toFixed(2).padStart(8);
}

let total = 0;
console.log('CORNER SHOP');
console.log('-'.repeat(24));
for (const item of basket) {
  const price = priceOf(item);
  total += price;
  console.log(\`\${item.quantity} \${item.name.padEnd(10)}  \${money(price)}\`);
}
console.log('-'.repeat(24));
console.log(\`Total         \${money(total)}\`);

if (total > 1000) {
  console.log('You get a free mug!');
}
`},{id:"bricks",name:"A game with two bugs",file:"bricks.js",kind:"canvas",hint:"Two things are wrong here: the score, and one brick that never breaks. Click on them.",use:"Play with the arrow keys. Press Escape to ask again.",code:`// Two things are wrong with this game: the score, and one brick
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
  ctx.fillText(\`\${saved.player}: \${score}\`, 26, 38);
  requestAnimationFrame(draw);
}
draw();
`},{id:"chart",name:"A chart with a bug",file:"chart.js",kind:"canvas",hint:"July has left the chart, and \u201CBest month\u201D is wrong. Click on the number, or drag the slider to see the chart being painted.",code:`// Ice cream sold per month. One bar has left the chart.
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;

const csv = \`month,sold
Mar,31
Apr,48
May,77
Jun,98
Jul,142
Aug,89
Sep,52\`;

const rows = csv.split('\\n').slice(1).map(line => {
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
ctx.fillText(\`Best month: \${most} sold\`, left, 34);
`},{id:"letter",name:"A page with bugs",file:"orders.html",kind:"html",size:[640,400],hint:"Click on a word that looks wrong.",code:`<!doctype html>
<title>Orders</title>
<style>
  body { font: 17px/1.5 system-ui, sans-serif; margin: 0; background: #eef1f6; color: #23304a; }
  main { max-width: 520px; margin: 28px auto; background: white; border-radius: 6px; padding: 24px 28px; }
  h1 { font-size: 24px; margin: 0 0 4px; }
  ul { list-style: none; padding: 0; }
  li { display: flex; justify-content: space-between; border-top: 1px solid #dde3ee; padding: 9px 0; }
  .late b { color: #c92a2a; }
</style>
<main>
  <h1 id="hello"></h1>
  <p id="summary"></p>
  <ul id="orders"></ul>
</main>
<script>
const customer = { firstName: 'Mina', lastName: 'Okafor' };
const today = new Date('2026-06-15');
const orders = [
  { what: 'Rain jacket', due: '2026-06-18', to: { city: 'Lagos' } },
  { what: 'Tent, two people', due: '2026-06-09', to: { city: 'Lagos' } },
  { what: 'Head torch', due: '15/06/2026', to: { city: 'Accra' } },
];

const $ = id => document.getElementById(id);

function daysLeft(order) {
  return Math.round((new Date(order.due) - today) / 86400000);
}

function row(order) {
  const days = daysLeft(order);
  return \`<li class="\${days < 0 ? 'late' : ''}">
    <span>\${order.what}, to \${order.to}</span>
    <b>\${days < 0 ? 'late' : \`in \${days} days\`}</b>
  </li>\`;
}

$('hello').textContent = \`Hello \${customer.name}\`;
$('summary').textContent = \`You have \${orders.length} orders on the way.\`;
$('orders').innerHTML = orders.map(row).join('');
$('summary').style.color = '#5b6a86';
<\/script>
`},{id:"shop",name:"A React app with a bug",file:"shop.html",kind:"html",size:[640,400],hint:"The sum is wrong. Click on it: the answer goes straight through React, to the line in the shop that is to blame.",code:`<!doctype html>
<title>Shop</title>
<style>
  body { font: 17px/1.5 system-ui, sans-serif; margin: 0; background: #fff7ec; color: #3a2a1a; }
  main { max-width: 440px; margin: 26px auto; }
  h1 { font-size: 26px; margin: 0 0 10px; }
  li { display: flex; gap: 12px; align-items: center; padding: 7px 0; border-top: 1px solid #ecd9c0; }
  ul { list-style: none; padding: 0; margin: 0; }
  li span { flex: 1; }
  button { font: inherit; border: 0; border-radius: 5px; background: #b5541c; color: white; padding: 4px 14px; }
  .sum { font-size: 20px; font-weight: 700; }
</style>
<div id="root"></div>
<script src="lib/react.js"><\/script>
<script>
const h = React.createElement;

const products = [
  { name: 'Rye bread', price: '3.20' },
  { name: 'Butter', price: '2.10' },
  { name: 'Honey', price: '6.50' },
];

function Product({ name, price, onAdd }) {
  return h('li', null,
    h('span', null, name),
    \`\u20AC \${price}\`,
    h('button', { onClick: () => onAdd(price) }, 'Add'));
}

function Shop() {
  const [sum, setSum] = React.useState(0);
  const add = price => setSum(sum + price);
  return h('main', null,
    h('h1', null, 'Breakfast'),
    h('ul', null, products.map(p =>
      h(Product, { key: p.name, onAdd: add, ...p }))),
    h('p', { className: 'sum' }, \`To pay: \u20AC \${sum}\`));
}

ReactDOM.createRoot(document.getElementById('root')).render(h(Shop));

// Somebody buys bread and honey
setTimeout(() => {
  const buttons = document.querySelectorAll('button');
  buttons[0].click();
  setTimeout(() => buttons[2].click(), 300);
}, 300);
<\/script>
`},{id:"yours",name:"Your program",file:"program.js",kind:"canvas",hint:"Change the code, and the program starts again.",code:`// Write or paste your own program here, or drop a .js or .html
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
`}];var ze=e=>String(e).replace(/[&<>]/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;"})[t]),de=e=>ze(e).replace(/`([^`]+)`/g,"<code>$1</code>"),Fe=new Set(["literal","object","outside","empty","function","lost"]),ce=new Map;function De(e){let t=ce.get(e);if(t)return t;let a=[0];for(let n=e.indexOf(`
`);n>=0;n=e.indexOf(`
`,n+1))a.push(n+1);return t={starts:a,lineOf(n){let o=0,s=a.length-1;for(;o<s;){let r=o+s+1>>1;a[r]<=n?o=r:s=r-1}return o},lineText:n=>e.slice(a[n],n+1<a.length?a[n+1]-1:e.length)},ce.size>60&&ce.clear(),ce.set(e,t),t}function Me(e,t,a){let n=e[t],o=e[t-1],s=a.doc,r=(p,h,u)=>{let l=s.createElement(p);return h&&(l.className=h),u!==void 0&&(l.textContent=u),l},c=r("li",`stepx${Fe.has(n.kind)&&t===e.length-1?" end":""}${/^(missing|error|not|omitted)$/.test(n.kind)?" wrong":""}`),m=r("h3");if(m.innerHTML=de(n.title),c.append(m),n.file!==null&&(c.append(r("p","where",`${a.names?n.name.split("/").pop()+", ":""}line ${n.line}${n.when?", "+n.when:""}`)),o&&o.from===n.from&&o.to===n.to&&o.file===n.file&&n.marks.every(h=>h.literal||o.marks.some(u=>u.start===h.start))||c.append(Ye(n,t,a,r)),a.enter&&(c.addEventListener("pointerenter",()=>a.enter(n,c)),c.addEventListener("pointerleave",()=>a.leave()))),n.way&&n.way.length){let p=r("p","way","by way of ");n.way.forEach((h,u)=>{u&&p.append(", ");let l=r("code","",h.text);l.title=`line ${h.line}`,p.append(l)}),c.append(p)}if(n.pieces&&n.pieces.length>1){let p=r("div","pieces");p.append(...n.pieces.map(h=>{let u=r("button","",h.text);return u.type="button",u.onclick=()=>a.follow(t,h.id),u})),c.append(p)}if(n.note){let p=r("p","note");p.innerHTML=de(n.note),c.append(p)}if(n.more)for(let p of n.more)c.append(r("p","where",p.text));return c}function Ye(e,t,a,n){let{starts:o,lineOf:s,lineText:r}=De(a.source(e.file)),c=e.marks.filter(f=>!f.literal||e.marks.length===1),m=c.length?c:[{start:e.start,end:e.end,text:"",none:!0}],p=[...new Set([s(e.start),...m.map(f=>s(f.start))])].sort((f,b)=>f-b).slice(0,4),h=n("div","ex"),u=Math.min(...p.map(f=>/^\s*/.exec(r(f))[0].length)),l=Math.max(28,a.columns());for(let f of p){let b=r(f),L=m.filter(d=>s(d.start)===f).map(d=>({...d,a:d.start-o[f],b:Math.min(b.length,Math.max(d.start-o[f]+1,d.end-o[f]))})).sort((d,M)=>d.a-M.a||M.b-d.b),$=u,O=L.length?L[0].a:u,G=L.length?Math.max(...L.map(d=>Math.max(d.a+d.text.length,Math.min(d.b,d.a+30)))):b.length;b.length-u>l&&($=Math.max(u,Math.min(O-10,b.length-l)),G>$+l&&($=Math.max(u,Math.min(O-2,G-l))));let C=b.slice($,$+l);$>u&&(C="\u2026"+C.slice(1)),$+l<b.length&&(C=C.slice(0,-1)+"\u2026");let pe=n("div","src"),U=new Array(C.length).fill(null);for(let d of L)for(let M=d.a;M<d.b;M++)M-$>=0&&M-$<C.length&&(U[M-$]=d);let j=0;for(;j<C.length;){let d=j;for(;d<C.length&&U[d]===U[j];)d++;let M=C.slice(j,d);if(U[j]){let Q=n("u","",M);Q.className=U[j].odd?"odd":U[j].none?"plain":"",pe.append(Q)}else pe.append(M);j=d}h.append(pe);let le=L.filter(d=>d.text);for(;le.length;){let d=[],M=[];for(let T=le.length-1;T>=0;T--){let v=le[T],me=d.length?d[0].a:1/0,re=v.text.length+(v.color?2:0);v.a+re+1<me||!d.length?d.unshift(v):M.unshift(v)}let Q=n("div","vals");for(let T of d){let v=n("button");v.type="button";let me=Math.max(0,Math.min(T.a-$,l-T.text.length));if(v.style.left=`${me}ch`,T.color){let re=n("i");re.style.background=T.color,v.append(re)}v.append(T.text),v.className=`${T.odd?"odd ":""}${e.followed===T.id&&T.id?"on":""}`,T.id?(v.title="Where did this come from?",v.onclick=()=>a.follow(t,T.id)):v.disabled=!0,Q.append(v)}h.append(Q),le=M}}return h}var i=e=>document.getElementById(e),B=i("code"),Re=i("base"),He=i("lit"),R=i("edit"),K=i("gutter"),be=i("stage"),Te=i("status"),V=21,Pe=12,Ue=58,te=8.7,w=null,y="",k=[0],E=null,J=new Map,Xe=0,X=0,q=0,A=!0,Y=!1,x=null,I=[];function g(e,...t){if(!E)return Promise.resolve(null);let a=++Xe;return E.contentWindow.postMessage({call:a,m:e,a:t},"*"),new Promise((n,o)=>J.set(a,{yes:n,no:o}))}addEventListener("message",e=>{if(!E||e.source!==E.contentWindow)return;let t=e.data;if(t.ret!==void 0){let n=J.get(t.ret);J.delete(t.ret),t.error?(console.error(t.error),n.no(new Error(t.error))):n.yes(t.v);return}let a=Ke[t.ev];a&&a(t)});var Ce=`html{background:#fdfcf8}body{margin:0}canvas{display:block;max-width:100%;height:auto;width:100%}
.because-console{font:16px/1.6 'Rec Code',ui-monospace,Menlo,Consolas,monospace;color:#23302d;background:#fdfcf8;padding:20px 26px;white-space:pre-wrap;overflow-wrap:anywhere;font-variant-ligatures:none;max-height:460px;overflow:auto}
canvas~.because-console{border-top:1px solid #ddd8ca;max-height:150px;padding:10px 20px;font-size:14px}
.because-line{min-height:1.6em}.because-line .odd{color:#c92a2a}.because-line.crash{color:#c92a2a;font-weight:700}.because-line.warn{color:#935d00}.because-line.error{color:#c92a2a}
.because-lit{background:#ffe89a}`,Se=null,_e=()=>Se||(Se=fetch("because.js").then(e=>e.text()).then(e=>e.replace(/<\/(script)/gi,"<\\/$1").replace(/<!--/g,"<\\!--")));async function We(){let e=++X,t=y,a=await _e();if(e!==X)return;let n=document.createElement("iframe");n.setAttribute("sandbox","allow-scripts"),n.title="What the program made";let o=new URL(".",location.href).href;n.srcdoc=`<!doctype html><meta charset="utf-8"><style>@font-face{font-family:'Rec Code';src:url(${o}fonts/recursive-code.woff2) format('woff2');font-weight:300 800}${w.kind==="html"?Ce.replace("html{background:#fdfcf8}",""):Ce}</style><body><script>${a}<\/script><script>document.querySelectorAll('script').forEach(s => s.remove()); Because.serveFrame(window)<\/script>`;let s=w.size||[640,420];n.style.aspectRatio=w.kind==="text"?"auto":`${s[0]} / ${s[1]}`,w.kind==="text"&&(n.style.height="420px");let r=E;r&&(n.style.position="absolute",n.style.visibility="hidden");let c=new Promise(u=>{n.onready=u});Je.set(n,c);let m={frame:r,calls:J};if(be.append(n),E=n,J=new Map,await c,e!==X){n.remove();return}let p=setTimeout(()=>{e===X&&fe("Still busy \u2026")},700),h=await g("start",{code:t,kind:w.kind==="html"?"html":"js",name:w.file,size:s,base:o});if(clearTimeout(p),e!==X){n.remove();return}if(!h.ok){n.remove(),E=m.frame,J=m.calls,fe(`${h.bad.message}${h.bad.line?`, line ${h.bad.line}`:""}`,!0,h.bad.line);return}q=h.main,r&&r.remove(),n.style.position="",n.style.visibility="",A=h.busy,Y=!1,x=null,I=[],ie=!1,se(),fe(""),D(),A||(i("scrub").max=1e3,i("scrub").value=1e3,i("timelabel").textContent="Rewind"),i("scrub").disabled=!h.canvas,i("step").disabled=!h.canvas||!h.busy,i("play").disabled=!h.busy,setTimeout(()=>{e===X&&g("coverage",q).then(Ge)},h.busy?900:0)}var Je=new Map,Ke={ready(){E.onready()},size({h:e}){w.kind==="text"&&(E.style.height=`${e}px`)},held(){A=!1,D()},hover(e){if(W=e,!e.light){H();return}N(e.light),S(e,e.light),ye(e.light,260)},move(e){W={...W,...e},P&&S(W,P)},leave(e){A=e.playing,D(),x?(N(x.light),S(null)):H()},drop(){x=null,I=[],se(),H()},escape(){Y?ve(!1):g("drop")},crash({message:e,index:t}){fe(e,!0)},async pick(e){if(!e.light.length){let t=e.steps.find(a=>a.file===q);t&&(e.light=[{file:q,start:t.start,end:t.end,w:1}])}x=e,A=!1,D(),N(e.light),S(e,e.light),ye(e.light,0),qe(e.questions,e.key,e.steps)}},W=null,Ve=/\b(?:async|await|break|case|catch|class|const|continue|default|delete|do|else|export|extends|finally|for|from|function|get|if|import|in|instanceof|let|new|of|return|set|static|super|switch|this|throw|try|typeof|var|void|while|with|yield|null|true|false|undefined|NaN)\b/,xe=new RegExp(`(//[^\\n]*|/\\*[^]*?\\*/|<!--[^]*?-->)|('(?:[^'\\\\\\n]|\\\\[^])*'|"(?:[^"\\\\\\n]|\\\\[^])*"|\`(?:[^\`\\\\]|\\\\[^])*\`)|(\\b\\d[\\w.]*)|(${Ve.source})`,"g"),Z=e=>e.replace(/[&<>]/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;"})[t]);function Ne(){Re.innerHTML=Z(y).length>2e5?Z(y):(()=>{let e="",t=0,a;for(xe.lastIndex=0;a=xe.exec(y);)e+=Z(y.slice(t,a.index))+`<span class="${a[1]?"c":a[2]?"s":a[3]?"n":"k"}">${Z(a[0])}</span>`,t=xe.lastIndex;return e+Z(y.slice(t))})()+`
`,k=[0];for(let e=y.indexOf(`
`);e>=0;e=y.indexOf(`
`,e+1))k.push(e+1);K.innerHTML=k.map((e,t)=>`<button type="button" tabindex="-1" data-line="${t+1}" title="What did line ${t+1} do?">${t+1}</button>`).join("")}function Ge(e){if(e){K.querySelectorAll(".never").forEach(t=>{t.className="",t.title=`What did line ${t.dataset.line} do?`});for(let[t,a]of e)for(let n=F(t);n<=F(Math.max(t,a-1));n++){let o=K.children[n],s=k[n]+ne(n).search(/\S/);o&&ne(n).trim()&&s>=t&&s<a&&(o.className="never",o.title=`Line ${n+1} has not run. Why not?`)}}}var F=e=>{let t=0,a=k.length-1;for(;t<a;){let n=t+a+1>>1;k[n]<=e?t=n:a=n-1}return t};function Qe(e){y=e,R.value=e,Ne(),H()}var P=null;function N(e){P=e,document.body.classList.add("asking");let t=document.createDocumentFragment(),a=Math.max(...e.map(o=>o.w),0),n=new Set;for(let o of e){if(o.file!==q||o.end<=o.start)continue;o.w>=a-.001&&n.add(F(o.start));let s=o.start;for(let r=F(s);s<o.end&&r<k.length;r++){let c=Math.min(o.end,r+1<k.length?k[r+1]-1:y.length);if(c>s){let m=document.createElement("span");m.textContent=y.slice(s,c),m.style.left=`${(s-k[r])*te}px`,m.style.top=`${r*V}px`,m.style.opacity=Math.max(.3,Math.min(1,o.w**2.2)).toFixed(2),o.w>.9&&(m.className="bright"),t.append(m)}if(s=c+1,r-F(o.start)>30)break}}for(let o of n){let s=document.createElement("span");s.className="line",s.style.left="-8px",s.style.top=`${o*V}px`,s.style.width=`${(ne(o).length+2)*te}px`,t.prepend(s)}He.replaceChildren(t)}var ne=e=>y.slice(k[e],e+1<k.length?k[e+1]-1:y.length);function H(){P=null,document.body.classList.remove("asking"),He.replaceChildren(),S(null)}var Ee=0;function ye(e,t){clearTimeout(Ee);let a=e.filter(o=>o.file===q).sort((o,s)=>s.w-o.w)[0];if(!a)return;let n=()=>{let o=Pe+F(a.start)*V,s=B.clientHeight;if(o>B.scrollTop+40&&o<B.scrollTop+s-60)return;B.classList.add("glide"),B.scrollTo({top:Math.max(0,o-s*.4),left:0});let r=0,c=()=>{P&&W&&S(x&&!ae?null:W,P),r++<40?requestAnimationFrame(c):B.classList.remove("glide")};c()};t?Ee=setTimeout(n,t):n()}var ae=!1;be.addEventListener("pointerenter",()=>{ae=!0});be.addEventListener("pointerleave",()=>{ae=!1});var Ze=(e,t)=>t-12+(e-t)*.3;function S(e,t,a){let n=i("lines");if(!e&&!a){n.replaceChildren();return}let o,s;if(a)o=a.x,s=a.y;else{let l=E.getBoundingClientRect(),f=e.edge||e;o=l.left+f.x,s=l.top+f.y}let r=B.getBoundingClientRect(),c=i("sheet").getBoundingClientRect(),m=[],p=new Set;for(let l of t.filter(f=>f.file===q).sort((f,b)=>b.w-f.w)){let f=F(l.start);if(p.has(f))continue;p.add(f);let b=c.left+Ue+ne(f).trimEnd().length*te+6,L=c.top+Pe+f*V+V/2;if(!(L<r.top+4||L>r.bottom-4)&&(m.push({x:Math.min(b,r.right-6),y:L,w:l.w}),m.length>=5))break}let h="http://www.w3.org/2000/svg",u=[];if(m.forEach((l,f)=>{let b=document.createElementNS(h,"path"),L=matchMedia("(max-width: 900px)").matches,$=(o-l.x)*.45,O=r.right+16,G=i("stage").getBoundingClientRect().bottom,C=!a&&l.y>G&&Ze(l.y,G);b.setAttribute("d",L?`M${o} ${s} C${o} ${(s+l.y)/2} ${l.x} ${(s+l.y)/2} ${l.x} ${l.y}`:C?`M${o} ${s} C${o-(o-O)*.5} ${s} ${O} ${s+(C-s)*.35} ${O} ${C} S${Math.min(O,l.x+(O-l.x)*.9)} ${l.y} ${l.x} ${l.y}`:`M${o} ${s} C${o-$} ${s} ${l.x+$} ${l.y} ${l.x} ${l.y}`),b.setAttribute("stroke-width",f===0?2.6:1.7),b.setAttribute("opacity",f===0?1:(.75*l.w).toFixed(2)),u.push(b)}),m.length){let l=document.createElementNS(h,"circle");l.setAttribute("cx",o),l.setAttribute("cy",s),l.setAttribute("r",4),u.push(l)}n.replaceChildren(...u)}var _=null,ge=0;R.addEventListener("pointermove",e=>{if(e.buttons)return;let t=R.getBoundingClientRect(),a=Math.floor((e.clientY-t.top)/V),n=Math.floor((e.clientX-t.left)/te),o=a>=0&&a<k.length&&n>=0&&n<ne(a).length?k[a]+n:null,s=o===null||/\s/.test(y[o])?null:o;s!==_&&(_=s,clearTimeout(ge),ge=setTimeout(async()=>{if(_===null||document.activeElement===R&&ue){g("unreach"),x?N(x.light):H();return}let r=_,c=await g("reach",q,r);if(r===_){if(!c){x?N(x.light):H();return}N([{file:q,start:c.node.start,end:c.node.end,w:1}]),S(null),x||oe(et(c))}},40))});R.addEventListener("pointerleave",()=>{_=null,clearTimeout(ge),g("unreach"),x?N(x.light):(H(),oe())});function et(e){let t=e.layers,a=[];t&&a.push(`${t} ${t===1?"shape":"shapes"} in the picture`),e.prints&&a.push(`${e.prints} printed ${e.prints===1?"line":"lines"}`);let n=y.slice(e.node.start,e.node.end).split(`
`)[0].slice(0,40);return a.length?e.how==="inside"?`\`${n}\` made ${a.join(" and ")}.`:`\`${n}\` had a part in ${a.join(" and ")}.`:`\`${n}\` has not reached anything you can see.`}K.addEventListener("click",async e=>{let t=e.target.closest("button");if(!t)return;let a=await g("line",q,+t.dataset.line);a&&(x={light:tt(a.steps),questions:[],key:null},N(x.light),S(null),we(a.steps,a.title))});function oe(e){i("hint").innerHTML=de(e||w.hint),i("hint").hidden=!1}function se(){i("questions").replaceChildren(),i("story").replaceChildren(),oe()}function qe(e,t,a){i("hint").hidden=!0,i("questions").replaceChildren(...e.map(n=>{let o=document.createElement("button");return o.type="button",o.textContent=n.q,o.setAttribute("aria-pressed",n.key===t),o.onclick=async()=>{qe(e,n.key,await g("answer",n.key))},o})),we(a)}var tt=e=>{let t=e[0];return t&&t.start!==void 0?[{file:t.file,start:t.start,end:Math.min(t.end,t.start+200),w:1}]:[]};function we(e,t){I=e||[],i("hint").hidden=!t,t&&(i("hint").textContent=t,i("questions").replaceChildren()),i("story").replaceChildren(...I.map((a,n)=>Me(I,n,{doc:document,source:()=>y,follow:at,columns:()=>Math.floor((i("right").clientWidth-26-24)/ot()),enter:(o,s)=>{N([{file:o.file,start:o.start,end:o.end,w:1},...o.marks.map(r=>({file:o.file,start:r.start,end:r.end,w:.95}))]),ye(P,0),nt(s,o)},leave:()=>{x&&N(x.light),S(null)}})))}function nt(e,t){let a=e.getBoundingClientRect();requestAnimationFrame(()=>S(null,[{file:t.file,start:t.start,end:t.end,w:1}],{x:a.left+9,y:a.top+14}))}async function at(e,t){if(!t)return;let a=await g("story",t);I[e].followed=t,we([...I.slice(0,e+1),...a])}var he=0;function ot(){if(he)return he;let e=document.createElement("span");return e.style.cssText="font:14px var(--mono);position:absolute;visibility:hidden;white-space:pre",e.textContent="x".repeat(100),document.body.append(e),he=e.getBoundingClientRect().width/100,e.remove(),he||8.4}function D(){i("play").textContent=A?"Pause":"Play",i("use").setAttribute("aria-pressed",Y),i("use").textContent=Y?"Back to asking":"Use the program",A&&(ie=!1,i("scrub").max=1e3,i("scrub").value=1e3,i("timelabel").textContent="Rewind")}i("play").onclick=()=>{A?(A=!1,g("pause"),ke()):(A=!0,x=null,se(),H(),g("play")),D()};i("step").onclick=async()=>{A=!1,D(),await g("step"),ie=!1,i("scrub").value=i("scrub").max,i("timelabel").textContent="Rewind",ke()};i("use").onclick=()=>ve(!Y);function ve(e){Y=e,x=null,se(),H(),g("mode",e?"use":"ask"),e&&(A=!0,E.focus(),oe(w.use||"The pointer and the keys belong to the program now. Press Escape to ask again.")),D()}var Be="pictures",ie=!1,ee=null;function ke(){return ee||(ee=g("moments").then(e=>{if(ee=null,!e||!e.n)return;let t=+i("scrub").value/Math.max(1,+i("scrub").max);Be=e.how,ie=!0,i("scrub").max=e.n-1,i("scrub").value=Math.round(t*(e.n-1))}),ee)}i("scrub").addEventListener("input",async()=>{ie||(A=!1,i("play").textContent="Play",await g("pause"),await ke());let e=+i("scrub").value;x=null,se(),H(),i("timelabel").textContent=`${Be==="strokes"?"stroke":"picture"} ${e+1}`,g("seek",e)});function fe(e,t,a){Te.textContent=e,Te.className=t?"bad":"",K.querySelectorAll(".bad").forEach(n=>n.classList.remove("bad")),a&&K.children[a-1]?.classList.add("bad")}var ue=!1,Ae=0;R.addEventListener("input",()=>{ue=!0,y=R.value,Ne(),H(),clearTimeout(Ae),Ae=setTimeout(()=>{ue=!1,w={...w,name:w.name},lt(),We()},500)});R.addEventListener("keydown",e=>{e.key==="Tab"&&!e.shiftKey&&(e.preventDefault(),document.execCommand("insertText",!1,"  ")),e.key==="Escape"&&R.blur()});R.addEventListener("focus",()=>{ue=!1});addEventListener("scroll",()=>{P&&W&&ae?S(W,P):S(null)},{passive:!0});B.addEventListener("scroll",()=>{P&&W&&ae&&S(W,P)});addEventListener("resize",Oe);addEventListener("keydown",e=>{e.key==="Escape"&&document.activeElement!==R&&(Y?ve(!1):g("drop"))});function Oe(){let e=document.createElement("span");e.textContent="x".repeat(200),e.style.cssText="position:absolute;visibility:hidden",Re.append(e),te=e.getBoundingClientRect().width/200,e.remove()}async function st(e){let t=new Response(new Blob([e]).stream().pipeThrough(new CompressionStream("deflate-raw"))),a=new Uint8Array(await t.arrayBuffer()),n="";for(let o of a)n+=String.fromCharCode(o);return btoa(n).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}async function it(e){let t=Uint8Array.from(atob(e.replace(/-/g,"+").replace(/_/g,"/")),a=>a.charCodeAt(0));return new Response(new Blob([t]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()}async function lt(){let e=z.find(t=>t.id===w.id&&t.code===y);history.replaceState(null,"",e?`#${w.id}`:`#${w.id}:${await st(y)}`)}function rt(){i("tabs").replaceChildren(...z.map(e=>{let t=document.createElement("button");return t.type="button",t.textContent=e.name,e.id===w.id&&t.setAttribute("aria-current","true"),t.onclick=()=>{$e(e,e.code),history.replaceState(null,"",`#${e.id}`)},t}))}function $e(e,t){w=e,rt(),Qe(t),B.scrollTo(0,0),oe(),i("questions").replaceChildren(),i("story").replaceChildren(),E&&e.kind,We()}document.querySelectorAll(".term").forEach(e=>{e.innerHTML=window.TERMS?.[e.id]||e.innerHTML});var[ct,Le]=decodeURIComponent(location.hash.slice(1)).split(":"),je=z.find(e=>e.id===ct)||z[0];await document.fonts.ready.catch(()=>{});try{await document.fonts.load('14px "Rec Code"')}catch{}var Ie=je.code;if(Le)try{Ie=await it(Le)}catch{}$e(je,Ie);Oe();addEventListener("drop",async e=>{e.preventDefault();let t=e.dataTransfer?.files[0];if(t){let a=await t.text();$e({...z.at(-1),kind:/\.html?$/i.test(t.name)?"html":z.at(-1).kind,file:t.name},a)}});addEventListener("dragover",e=>e.preventDefault());window.because={call:g,get frame(){return E},get story(){return I}};

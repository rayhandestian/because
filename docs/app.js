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
`}];var ze=e=>String(e).replace(/[&<>]/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;"})[t]),ae=e=>ze(e).replace(/`([^`]+)`/g,"<code>$1</code>"),Fe=new Set(["literal","object","outside","empty","function","lost"]),oe=new Map;function De(e){let t=oe.get(e);if(t)return t;let n=[0];for(let o=e.indexOf(`
`);o>=0;o=e.indexOf(`
`,o+1))n.push(o+1);return t={starts:n,lineOf(o){let a=0,s=n.length-1;for(;a<s;){let l=a+s+1>>1;n[l]<=o?a=l:s=l-1}return a},lineText:o=>e.slice(n[o],o+1<n.length?n[o+1]-1:e.length)},oe.size>60&&oe.clear(),oe.set(e,t),t}function Me(e,t,n){let o=e[t],a=e[t-1],s=n.doc,l=(u,g,p)=>{let r=s.createElement(u);return g&&(r.className=g),p!==void 0&&(r.textContent=p),r},c=l("li",`stepx${Fe.has(o.kind)&&t===e.length-1?" end":""}${/^(missing|error|not|omitted)$/.test(o.kind)?" wrong":""}`),h=l("h3");if(h.innerHTML=ae(o.title),c.append(h),o.file!==null&&(c.append(l("p","where",`${n.names?o.name.split("/").pop()+", ":""}line ${o.line}${o.when?", "+o.when:""}`)),a&&a.from===o.from&&a.to===o.to&&a.file===o.file&&o.marks.every(g=>g.literal||a.marks.some(p=>p.start===g.start))||c.append(Ye(o,t,n,l)),n.enter&&(c.addEventListener("pointerenter",()=>n.enter(o,c)),c.addEventListener("pointerleave",()=>n.leave()))),o.way&&o.way.length){let u=l("p","way","by way of ");o.way.forEach((g,p)=>{p&&u.append(", ");let r=l("code","",g.text);r.title=`line ${g.line}`,u.append(r)}),c.append(u)}if(o.pieces&&o.pieces.length>1){let u=l("div","pieces");u.append(...o.pieces.map(g=>{let p=l("button","",g.text);return p.type="button",p.onclick=()=>n.follow(t,g.id),p})),c.append(u)}if(o.note){let u=l("p","note");u.innerHTML=ae(o.note),c.append(u)}if(o.more)for(let u of o.more)c.append(l("p","where",u.text));return c}function Ye(e,t,n,o){let{starts:a,lineOf:s,lineText:l}=De(n.source(e.file)),c=e.marks.filter(f=>!f.literal||e.marks.length===1),h=c.length?c:[{start:e.start,end:e.end,text:"",none:!0}],u=[...new Set([s(e.start),...h.map(f=>s(f.start))])].sort((f,w)=>f-w).slice(0,4),g=o("div","ex"),p=Math.min(...u.map(f=>/^\s*/.exec(l(f))[0].length)),r=Math.max(28,n.columns());for(let f of u){let w=l(f),L=h.filter(d=>s(d.start)===f).map(d=>({...d,a:d.start-a[f],b:Math.min(w.length,Math.max(d.start-a[f]+1,d.end-a[f]))})).sort((d,M)=>d.a-M.a||M.b-d.b),$=p,ke=L.length?L[0].a:p,$e=L.length?Math.max(...L.map(d=>Math.max(d.a+d.text.length,Math.min(d.b,d.a+30)))):w.length;w.length-p>r&&($=Math.max(p,Math.min(ke-10,w.length-r)),$e>$+r&&($=Math.max(p,Math.min(ke-2,$e-r))));let O=w.slice($,$+r);$>p&&(O="\u2026"+O.slice(1)),$+r<w.length&&(O=O.slice(0,-1)+"\u2026");let ce=o("div","src"),Y=new Array(O.length).fill(null);for(let d of L)for(let M=d.a;M<d.b;M++)M-$>=0&&M-$<O.length&&(Y[M-$]=d);let B=0;for(;B<O.length;){let d=B;for(;d<O.length&&Y[d]===Y[B];)d++;let M=O.slice(B,d);if(Y[B]){let K=o("u","",M);K.className=Y[B].odd?"odd":Y[B].none?"plain":"",ce.append(K)}else ce.append(M);B=d}g.append(ce);let te=L.filter(d=>d.text);for(;te.length;){let d=[],M=[];for(let T=te.length-1;T>=0;T--){let k=te[T],de=d.length?d[0].a:1/0,ne=k.text.length+(k.color?2:0);k.a+ne+1<de||!d.length?d.unshift(k):M.unshift(k)}let K=o("div","vals");for(let T of d){let k=o("button");k.type="button";let de=Math.max(0,Math.min(T.a-$,r-T.text.length));if(k.style.left=`${de}ch`,T.color){let ne=o("i");ne.style.background=T.color,k.append(ne)}k.append(T.text),k.className=`${T.odd?"odd ":""}${e.followed===T.id&&T.id?"on":""}`,T.id?(k.title="Where did this come from?",k.onclick=()=>n.follow(t,T.id)):k.disabled=!0,K.append(k)}g.append(K),te=M}}return g}var i=e=>document.getElementById(e),q=i("code"),Ae=i("base"),Re=i("lit"),A=i("edit"),_=i("gutter"),xe=i("stage"),Te=i("status"),J=21,He=12,Ue=58,G=8.7,v=null,m="",y=[0],C=null,X=new Map,Xe=0,se=0,N=0,S=!0,D=!1,x=null,j=[];function b(e,...t){if(!C)return Promise.resolve(null);let n=++Xe;return C.contentWindow.postMessage({call:n,m:e,a:t},"*"),new Promise((o,a)=>X.set(n,{yes:o,no:a}))}addEventListener("message",e=>{if(!C||e.source!==C.contentWindow)return;let t=e.data;if(t.ret!==void 0){let o=X.get(t.ret);X.delete(t.ret),t.error?(console.error(t.error),o.no(new Error(t.error))):o.yes(t.v);return}let n=Je[t.ev];n&&n(t)});var Ee=`html{background:#fdfcf8}body{margin:0}canvas{display:block;max-width:100%;height:auto;width:100%}
.because-console{font:16px/1.6 'Rec Code',ui-monospace,Menlo,Consolas,monospace;color:#23302d;background:#fdfcf8;padding:20px 26px;white-space:pre-wrap;overflow-wrap:anywhere;font-variant-ligatures:none;max-height:460px;overflow:auto}
canvas~.because-console{border-top:1px solid #ddd8ca;max-height:150px;padding:10px 20px;font-size:14px}
.because-line{min-height:1.6em}.because-line .odd{color:#c92a2a}.because-line.crash{color:#c92a2a;font-weight:700}.because-line.warn{color:#935d00}.because-line.error{color:#c92a2a}
.because-lit{background:#ffe89a}`;async function Pe(){let e=++se,t=m,n=document.createElement("iframe");n.setAttribute("sandbox","allow-scripts"),n.title="What the program made";let o=new URL(".",location.href).href;n.srcdoc=`<!doctype html><meta charset="utf-8"><style>@font-face{font-family:'Rec Code';src:url(${o}fonts/recursive-code.woff2) format('woff2');font-weight:300 800}${v.kind==="html"?Ee.replace("html{background:#fdfcf8}",""):Ee}</style><body><script src="${o}because.js"><\/script><script>Because.serveFrame(window)<\/script>`;let a=v.size||[640,420];n.style.aspectRatio=v.kind==="text"?"auto":`${a[0]} / ${a[1]}`,v.kind==="text"&&(n.style.height="420px");let s=C;s&&(n.style.position="absolute",n.style.visibility="hidden");let l=new Promise(u=>{n.onready=u});_e.set(n,l);let c={frame:s,calls:X};if(xe.append(n),C=n,X=new Map,await l,e!==se){n.remove();return}let h=await b("start",{code:t,kind:v.kind==="html"?"html":"js",name:v.file,size:a,base:o});if(e!==se){n.remove();return}if(!h.ok){n.remove(),C=c.frame,X=c.calls,me(`${h.bad.message}${h.bad.line?`, line ${h.bad.line}`:""}`,!0,h.bad.line);return}N=h.main,s&&s.remove(),n.style.position="",n.style.visibility="",S=!0,D=!1,x=null,j=[],ee(),me(""),I(),i("step").disabled=i("scrub").disabled=!h.canvas,i("play").disabled=!h.busy,setTimeout(()=>{e===se&&b("coverage",N).then(Ve)},h.busy?900:0)}var _e=new Map,Je={ready(){C.onready()},size({h:e}){v.kind==="text"&&(C.style.height=`${e}px`)},held(){S=!1,I()},hover(e){if(P=e,!e.light){R();return}W(e.light),E(e,e.light),fe(e.light,260)},move(e){P={...P,...e},H&&E(P,H)},leave(e){S=e.playing,I(),x?(W(x.light),E(null)):R()},drop(){x=null,j=[],ee(),R()},escape(){D?be(!1):b("drop")},crash({message:e,index:t}){me(e,!0)},async pick(e){if(!e.light.length){let t=e.steps.find(n=>n.file===N);t&&(e.light=[{file:N,start:t.start,end:t.end,w:1}])}x=e,S=!1,I(),W(e.light),E(e,e.light),fe(e.light,0),Ne(e.questions,e.key,e.steps)}},P=null,Ke=/\b(?:async|await|break|case|catch|class|const|continue|default|delete|do|else|export|extends|finally|for|from|function|get|if|import|in|instanceof|let|new|of|return|set|static|super|switch|this|throw|try|typeof|var|void|while|with|yield|null|true|false|undefined|NaN)\b/,he=new RegExp(`(//[^\\n]*|/\\*[^]*?\\*/|<!--[^]*?-->)|('(?:[^'\\\\\\n]|\\\\[^])*'|"(?:[^"\\\\\\n]|\\\\[^])*"|\`(?:[^\`\\\\]|\\\\[^])*\`)|(\\b\\d[\\w.]*)|(${Ke.source})`,"g"),V=e=>e.replace(/[&<>]/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;"})[t]);function We(){Ae.innerHTML=V(m).length>2e5?V(m):(()=>{let e="",t=0,n;for(he.lastIndex=0;n=he.exec(m);)e+=V(m.slice(t,n.index))+`<span class="${n[1]?"c":n[2]?"s":n[3]?"n":"k"}">${V(n[0])}</span>`,t=he.lastIndex;return e+V(m.slice(t))})()+`
`,y=[0];for(let e=m.indexOf(`
`);e>=0;e=m.indexOf(`
`,e+1))y.push(e+1);_.innerHTML=y.map((e,t)=>`<button type="button" tabindex="-1" data-line="${t+1}" title="What did line ${t+1} do?">${t+1}</button>`).join("")}function Ve(e){if(e){_.querySelectorAll(".never").forEach(t=>{t.className="",t.title=`What did line ${t.dataset.line} do?`});for(let[t,n]of e)for(let o=F(t);o<=F(Math.max(t,n-1));o++){let a=_.children[o];a&&m.slice(y[o],y[o+1]).trim()&&(a.className="never",a.title=`Line ${o+1} has not run. Why not?`)}}}var F=e=>{let t=0,n=y.length-1;for(;t<n;){let o=t+n+1>>1;y[o]<=e?t=o:n=o-1}return t};function Ge(e){m=e,A.value=e,We(),R()}var H=null;function W(e){H=e,document.body.classList.add("asking");let t=document.createDocumentFragment(),n=Math.max(...e.map(a=>a.w),0),o=new Set;for(let a of e){if(a.file!==N||a.end<=a.start)continue;a.w>=n-.001&&o.add(F(a.start));let s=a.start;for(let l=F(s);s<a.end&&l<y.length;l++){let c=Math.min(a.end,l+1<y.length?y[l+1]-1:m.length);if(c>s){let h=document.createElement("span");h.textContent=m.slice(s,c),h.style.left=`${(s-y[l])*G}px`,h.style.top=`${l*J}px`,h.style.opacity=Math.max(.3,Math.min(1,a.w**2.2)).toFixed(2),a.w>.9&&(h.className="bright"),t.append(h)}if(s=c+1,l-F(a.start)>30)break}}for(let a of o){let s=document.createElement("span");s.className="line",s.style.left="-8px",s.style.top=`${a*J}px`,s.style.width=`${(ge(a).length+2)*G}px`,t.prepend(s)}Re.replaceChildren(t)}var ge=e=>m.slice(y[e],e+1<y.length?y[e+1]-1:m.length);function R(){H=null,document.body.classList.remove("asking"),Re.replaceChildren(),E(null)}var Ce=0;function fe(e,t){clearTimeout(Ce);let n=e.filter(a=>a.file===N).sort((a,s)=>s.w-a.w)[0];if(!n)return;let o=()=>{let a=He+F(n.start)*J,s=q.clientHeight;if(a>q.scrollTop+40&&a<q.scrollTop+s-60)return;q.classList.add("glide"),q.scrollTo({top:Math.max(0,a-s*.4),left:0});let l=0,c=()=>{H&&P&&E(x&&!Q?null:P,H),l++<40?requestAnimationFrame(c):q.classList.remove("glide")};c()};t?Ce=setTimeout(o,t):o()}var Q=!1;xe.addEventListener("pointerenter",()=>{Q=!0});xe.addEventListener("pointerleave",()=>{Q=!1});function E(e,t,n){let o=i("lines");if(!e&&!n){o.replaceChildren();return}let a,s;if(n)a=n.x,s=n.y;else{let r=C.getBoundingClientRect();a=r.left+e.x,s=r.top+e.y}let l=q.getBoundingClientRect(),c=i("sheet").getBoundingClientRect(),h=[],u=new Set;for(let r of t.filter(f=>f.file===N).sort((f,w)=>w.w-f.w)){let f=F(r.start);if(u.has(f))continue;u.add(f);let w=c.left+Ue+(Math.min(r.end,y[f]+ge(f).length)-y[f])*G+3,L=c.top+He+f*J+J/2;if(!(L<l.top+4||L>l.bottom-4)&&(h.push({x:Math.min(w,l.right-6),y:L,w:r.w}),h.length>=5))break}let g="http://www.w3.org/2000/svg",p=[];if(h.forEach((r,f)=>{let w=document.createElementNS(g,"path"),L=matchMedia("(max-width: 900px)").matches,$=(a-r.x)*.45;w.setAttribute("d",L?`M${a} ${s} C${a} ${(s+r.y)/2} ${r.x} ${(s+r.y)/2} ${r.x} ${r.y}`:`M${a} ${s} C${a-$} ${s} ${r.x+$} ${r.y} ${r.x} ${r.y}`),w.setAttribute("stroke-width",f===0?2.6:1.7),w.setAttribute("opacity",f===0?1:(.75*r.w).toFixed(2)),p.push(w)}),h.length){let r=document.createElementNS(g,"circle");r.setAttribute("cx",a),r.setAttribute("cy",s),r.setAttribute("r",4),p.push(r)}o.replaceChildren(...p)}var U=null,ue=0;A.addEventListener("pointermove",e=>{if(e.buttons)return;let t=A.getBoundingClientRect(),n=Math.floor((e.clientY-t.top)/J),o=Math.floor((e.clientX-t.left)/G),a=n>=0&&n<y.length&&o>=0&&o<ge(n).length?y[n]+o:null,s=a===null||/\s/.test(m[a])?null:a;s!==U&&(U=s,clearTimeout(ue),ue=setTimeout(async()=>{if(U===null||document.activeElement===A&&re){b("unreach"),x?W(x.light):R();return}let l=U,c=await b("reach",N,l);if(l===U){if(!c){x?W(x.light):R();return}W([{file:N,start:c.node.start,end:c.node.end,w:1}]),E(null),x||Z(Qe(c))}},40))});A.addEventListener("pointerleave",()=>{U=null,clearTimeout(ue),b("unreach"),x?W(x.light):(R(),Z())});function Qe(e){let t=e.layers,n=[];t&&n.push(`${t} ${t===1?"shape":"shapes"} in the picture`),e.prints&&n.push(`${e.prints} printed ${e.prints===1?"line":"lines"}`);let o=m.slice(e.node.start,e.node.end).split(`
`)[0].slice(0,40);return n.length?e.how==="inside"?`\`${o}\` made ${n.join(" and ")}.`:`\`${o}\` had a part in ${n.join(" and ")}.`:`\`${o}\` has not reached anything you can see.`}_.addEventListener("click",async e=>{let t=e.target.closest("button");if(!t)return;let n=await b("line",N,+t.dataset.line);n&&(x={light:Ze(n.steps),questions:[],key:null},W(x.light),E(null),ye(n.steps,n.title))});function Z(e){i("hint").innerHTML=ae(e||v.hint),i("hint").hidden=!1}function ee(){i("questions").replaceChildren(),i("story").replaceChildren(),Z()}function Ne(e,t,n){i("hint").hidden=!0,i("questions").replaceChildren(...e.map(o=>{let a=document.createElement("button");return a.type="button",a.textContent=o.q,a.setAttribute("aria-pressed",o.key===t),a.onclick=async()=>{Ne(e,o.key,await b("answer",o.key))},a})),ye(n)}var Ze=e=>{let t=e[0];return t&&t.start!==void 0?[{file:t.file,start:t.start,end:Math.min(t.end,t.start+200),w:1}]:[]};function ye(e,t){j=e||[],i("hint").hidden=!t,t&&(i("hint").textContent=t,i("questions").replaceChildren()),i("story").replaceChildren(...j.map((n,o)=>Me(j,o,{doc:document,source:()=>m,follow:tt,columns:()=>Math.floor((i("right").clientWidth-26-24)/nt()),enter:(a,s)=>{W([{file:a.file,start:a.start,end:a.end,w:1},...a.marks.map(l=>({file:a.file,start:l.start,end:l.end,w:.95}))]),fe(H,0),et(s,a)},leave:()=>{x&&W(x.light),E(null)}})))}function et(e,t){let n=e.getBoundingClientRect();requestAnimationFrame(()=>E(null,[{file:t.file,start:t.start,end:t.end,w:1}],{x:n.left+9,y:n.top+14}))}async function tt(e,t){if(!t)return;let n=await b("story",t);j[e].followed=t,ye([...j.slice(0,e+1),...n])}var ie=0;function nt(){if(ie)return ie;let e=document.createElement("span");return e.style.cssText="font:14px var(--mono);position:absolute;visibility:hidden;white-space:pre",e.textContent="x".repeat(100),document.body.append(e),ie=e.getBoundingClientRect().width/100,e.remove(),ie||8.4}function I(){i("play").textContent=S?"Pause":"Play",i("use").setAttribute("aria-pressed",D),i("use").textContent=D?"Back to asking":"Use the program",S&&(i("scrub").max=1,i("scrub").value=1,i("timelabel").textContent="Rewind")}i("play").onclick=()=>{S?(S=!1,b("pause"),we()):(S=!0,x=null,ee(),R(),b("play")),I()};i("step").onclick=async()=>{S=!1,I(),await b("step"),we()};i("use").onclick=()=>be(!D);function be(e){D=e,x=null,ee(),R(),b("mode",e?"use":"ask"),e&&(S=!0,C.focus(),Z(v.use||"The pointer and the keys belong to the program now. Press Escape to ask again.")),I()}var Oe="pictures",pe=0;async function we(){let e=await b("moments");!e||!e.n||(pe=e.n,Oe=e.how,i("scrub").max=e.n-1,i("scrub").value=e.n-1)}var le=null;i("scrub").addEventListener("pointerdown",()=>{qe()});i("scrub").addEventListener("keydown",()=>{qe()});function qe(){if(!S&&pe)return;let e=+i("scrub").value/Math.max(1,+i("scrub").max);S=!1,I(),b("pause"),le=we().then(()=>{le=null,i("scrub").value=Math.round(e*(pe-1))})}i("scrub").addEventListener("input",async()=>{le&&await le;let e=+i("scrub").value;x=null,ee(),R(),i("timelabel").textContent=`${Oe==="strokes"?"stroke":"picture"} ${e+1}`,b("seek",e)});function me(e,t,n){Te.textContent=e,Te.className=t?"bad":"",_.querySelectorAll(".bad").forEach(o=>o.classList.remove("bad")),n&&_.children[n-1]?.classList.add("bad")}var re=!1,Se=0;A.addEventListener("input",()=>{re=!0,m=A.value,We(),R(),clearTimeout(Se),Se=setTimeout(()=>{re=!1,v={...v,name:v.name},st(),Pe()},500)});A.addEventListener("keydown",e=>{e.key==="Tab"&&!e.shiftKey&&(e.preventDefault(),document.execCommand("insertText",!1,"  ")),e.key==="Escape"&&A.blur()});A.addEventListener("focus",()=>{re=!1});addEventListener("scroll",()=>{H&&P&&Q?E(P,H):E(null)},{passive:!0});q.addEventListener("scroll",()=>{H&&P&&Q&&E(P,H)});addEventListener("resize",Be);addEventListener("keydown",e=>{e.key==="Escape"&&document.activeElement!==A&&(D?be(!1):b("drop"))});function Be(){let e=document.createElement("span");e.textContent="x".repeat(200),e.style.cssText="position:absolute;visibility:hidden",Ae.append(e),G=e.getBoundingClientRect().width/200,e.remove()}async function ot(e){let t=new Response(new Blob([e]).stream().pipeThrough(new CompressionStream("deflate-raw"))),n=new Uint8Array(await t.arrayBuffer()),o="";for(let a of n)o+=String.fromCharCode(a);return btoa(o).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}async function at(e){let t=Uint8Array.from(atob(e.replace(/-/g,"+").replace(/_/g,"/")),n=>n.charCodeAt(0));return new Response(new Blob([t]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()}async function st(){let e=z.find(t=>t.id===v.id&&t.code===m);history.replaceState(null,"",e?`#${v.id}`:`#${v.id}:${await ot(m)}`)}function it(){i("tabs").replaceChildren(...z.map(e=>{let t=document.createElement("button");return t.type="button",t.textContent=e.name,e.id===v.id&&t.setAttribute("aria-current","true"),t.onclick=()=>{ve(e,e.code),history.replaceState(null,"",`#${e.id}`)},t}))}function ve(e,t){v=e,it(),Ge(t),q.scrollTo(0,0),Z(),i("questions").replaceChildren(),i("story").replaceChildren(),C&&e.kind,Pe()}document.querySelectorAll(".term").forEach(e=>{e.innerHTML=window.TERMS?.[e.id]||e.innerHTML});var[lt,Le]=decodeURIComponent(location.hash.slice(1)).split(":"),je=z.find(e=>e.id===lt)||z[0];await document.fonts.ready.catch(()=>{});try{await document.fonts.load('14px "Rec Code"')}catch{}var Ie=je.code;if(Le)try{Ie=await at(Le)}catch{}ve(je,Ie);Be();addEventListener("drop",async e=>{e.preventDefault();let t=e.dataTransfer?.files[0];if(t){let n=await t.text();ve({...z.at(-1),kind:/\.html?$/i.test(t.name)?"html":z.at(-1).kind,file:t.name},n)}});addEventListener("dragover",e=>e.preventDefault());window.because={call:b,get frame(){return C},get story(){return j}};

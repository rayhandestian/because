var I=[{id:"meadow",name:"A meadow",file:"meadow.js",kind:"canvas",hint:"Point at a petal, a star or the moon. It works the other way round too: point at a number in the code, and see what it had a part in.",code:`// A meadow at dusk, drawn again sixty times a second.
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
`}];var Ie=e=>String(e).replace(/[&<>]/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;"})[t]),le=e=>Ie(e).replace(/`([^`]+)`/g,"<code>$1</code>"),ze=new Set(["literal","object","outside","empty","function","lost"]),ie=new Map;function Fe(e){let t=ie.get(e);if(t)return t;let n=[0];for(let a=e.indexOf(`
`);a>=0;a=e.indexOf(`
`,a+1))n.push(a+1);return t={starts:n,lineOf(a){let o=0,s=n.length-1;for(;o<s;){let l=o+s+1>>1;n[l]<=a?o=l:s=l-1}return o},lineText:a=>e.slice(n[a],a+1<n.length?n[a+1]-1:e.length)},ie.size>60&&ie.clear(),ie.set(e,t),t}function Me(e,t,n){let a=e[t],o=e[t-1],s=n.doc,l=(u,y,p)=>{let r=s.createElement(u);return y&&(r.className=y),p!==void 0&&(r.textContent=p),r},c=l("li",`stepx${ze.has(a.kind)&&t===e.length-1?" end":""}${/^(missing|error|not|omitted)$/.test(a.kind)?" wrong":""}`),h=l("h3");if(h.innerHTML=le(a.title),c.append(h),a.file!==null&&(c.append(l("p","where",`${n.names?a.name.split("/").pop()+", ":""}line ${a.line}${a.when?", "+a.when:""}`)),o&&o.from===a.from&&o.to===a.to&&o.file===a.file&&a.marks.every(y=>y.literal||o.marks.some(p=>p.start===y.start))||c.append(De(a,t,n,l)),n.enter&&(c.addEventListener("pointerenter",()=>n.enter(a,c)),c.addEventListener("pointerleave",()=>n.leave()))),a.way&&a.way.length){let u=l("p","way","by way of ");a.way.forEach((y,p)=>{p&&u.append(", ");let r=l("code","",y.text);r.title=`line ${y.line}`,u.append(r)}),c.append(u)}if(a.pieces&&a.pieces.length>1){let u=l("div","pieces");u.append(...a.pieces.map(y=>{let p=l("button","",y.text);return p.type="button",p.onclick=()=>n.follow(t,y.id),p})),c.append(u)}if(a.note){let u=l("p","note");u.innerHTML=le(a.note),c.append(u)}if(a.more)for(let u of a.more)c.append(l("p","where",u.text));return c}function De(e,t,n,a){let{starts:o,lineOf:s,lineText:l}=Fe(n.source(e.file)),c=e.marks.filter(f=>!f.literal||e.marks.length===1),h=c.length?c:[{start:e.start,end:e.end,text:"",none:!0}],u=[...new Set([s(e.start),...h.map(f=>s(f.start))])].sort((f,b)=>f-b).slice(0,4),y=a("div","ex"),p=Math.min(...u.map(f=>/^\s*/.exec(l(f))[0].length)),r=Math.max(28,n.columns());for(let f of u){let b=l(f),A=h.filter(d=>s(d.start)===f).map(d=>({...d,a:d.start-o[f],b:Math.min(b.length,Math.max(d.start-o[f]+1,d.end-o[f]))})).sort((d,M)=>d.a-M.a||M.b-d.b),$=p,ke=A.length?A[0].a:p,$e=A.length?Math.max(...A.map(d=>Math.max(d.a+d.text.length,Math.min(d.b,d.a+30)))):b.length;b.length-p>r&&($=Math.max(p,Math.min(ke-10,b.length-r)),$e>$+r&&($=Math.max(p,Math.min(ke-2,$e-r))));let O=b.slice($,$+r);$>p&&(O="\u2026"+O.slice(1)),$+r<b.length&&(O=O.slice(0,-1)+"\u2026");let he=a("div","src"),Y=new Array(O.length).fill(null);for(let d of A)for(let M=d.a;M<d.b;M++)M-$>=0&&M-$<O.length&&(Y[M-$]=d);let B=0;for(;B<O.length;){let d=B;for(;d<O.length&&Y[d]===Y[B];)d++;let M=O.slice(B,d);if(Y[B]){let K=a("u","",M);K.className=Y[B].odd?"odd":Y[B].none?"plain":"",he.append(K)}else he.append(M);B=d}y.append(he);let oe=A.filter(d=>d.text);for(;oe.length;){let d=[],M=[];for(let T=oe.length-1;T>=0;T--){let k=oe[T],fe=d.length?d[0].a:1/0,se=k.text.length+(k.color?2:0);k.a+se+1<fe||!d.length?d.unshift(k):M.unshift(k)}let K=a("div","vals");for(let T of d){let k=a("button");k.type="button";let fe=Math.max(0,Math.min(T.a-$,r-T.text.length));if(k.style.left=`${fe}ch`,T.color){let se=a("i");se.style.background=T.color,k.append(se)}k.append(T.text),k.className=`${T.odd?"odd ":""}${e.followed===T.id&&T.id?"on":""}`,T.id?(k.title="Where did this come from?",k.onclick=()=>n.follow(t,T.id)):k.disabled=!0,K.append(k)}y.append(K),oe=M}}return y}var i=e=>document.getElementById(e),q=i("code"),Le=i("base"),Re=i("lit"),L=i("edit"),_=i("gutter"),ye=i("stage"),Te=i("status"),J=21,He=12,Ye=58,Q=8.7,w=null,x="",v=[0],S=null,X=new Map,Ue=0,re=0,N=0,E=!0,D=!1,m=null,j=[];function g(e,...t){if(!S)return Promise.resolve(null);let n=++Ue;return S.contentWindow.postMessage({call:n,m:e,a:t},"*"),new Promise((a,o)=>X.set(n,{yes:a,no:o}))}addEventListener("message",e=>{if(!S||e.source!==S.contentWindow)return;let t=e.data;if(t.ret!==void 0){let a=X.get(t.ret);X.delete(t.ret),t.error?(console.error(t.error),a.no(new Error(t.error))):a.yes(t.v);return}let n=_e[t.ev];n&&n(t)});var Ce=`html{background:#fdfcf8}body{margin:0}canvas{display:block;max-width:100%;height:auto;width:100%}
.because-console{font:16px/1.6 'Rec Code',ui-monospace,Menlo,Consolas,monospace;color:#23302d;background:#fdfcf8;padding:20px 26px;white-space:pre-wrap;overflow-wrap:anywhere;font-variant-ligatures:none;max-height:460px;overflow:auto}
canvas~.because-console{border-top:1px solid #ddd8ca;max-height:150px;padding:10px 20px;font-size:14px}
.because-line{min-height:1.6em}.because-line .odd{color:#c92a2a}.because-line.crash{color:#c92a2a;font-weight:700}.because-line.warn{color:#935d00}.because-line.error{color:#c92a2a}
.because-lit{background:#ffe89a}`;async function Pe(){let e=++re,t=x,n=document.createElement("iframe");n.setAttribute("sandbox","allow-scripts"),n.title="What the program made";let a=new URL(".",location.href).href;n.srcdoc=`<!doctype html><meta charset="utf-8"><style>@font-face{font-family:'Rec Code';src:url(${a}fonts/recursive-code.woff2) format('woff2');font-weight:300 800}${w.kind==="html"?Ce.replace("html{background:#fdfcf8}",""):Ce}</style><body><script src="${a}because.js"><\/script><script>Because.serveFrame(window)<\/script>`;let o=w.size||[640,420];n.style.aspectRatio=w.kind==="text"?"auto":`${o[0]} / ${o[1]}`,w.kind==="text"&&(n.style.height="420px");let s=S;s&&(n.style.position="absolute",n.style.visibility="hidden");let l=new Promise(u=>{n.onready=u});Xe.set(n,l);let c={frame:s,calls:X};if(ye.append(n),S=n,X=new Map,await l,e!==re){n.remove();return}let h=await g("start",{code:t,kind:w.kind==="html"?"html":"js",name:w.file,size:o,base:a});if(e!==re){n.remove();return}if(!h.ok){n.remove(),S=c.frame,X=c.calls,xe(`${h.bad.message}${h.bad.line?`, line ${h.bad.line}`:""}`,!0,h.bad.line);return}N=h.main,s&&s.remove(),n.style.position="",n.style.visibility="",E=h.busy,D=!1,m=null,j=[],ae=!1,ne(),xe(""),F(),E||(i("scrub").max=1e3,i("scrub").value=1e3,i("timelabel").textContent="Rewind"),i("scrub").disabled=!h.canvas,i("step").disabled=!h.canvas||!h.busy,i("play").disabled=!h.busy,setTimeout(()=>{e===re&&g("coverage",N).then(Ke)},h.busy?900:0)}var Xe=new Map,_e={ready(){S.onready()},size({h:e}){w.kind==="text"&&(S.style.height=`${e}px`)},held(){E=!1,F()},hover(e){if(P=e,!e.light){R();return}W(e.light),C(e,e.light),pe(e.light,260)},move(e){P={...P,...e},H&&C(P,H)},leave(e){E=e.playing,F(),m?(W(m.light),C(null)):R()},drop(){m=null,j=[],ne(),R()},escape(){D?be(!1):g("drop")},crash({message:e,index:t}){xe(e,!0)},async pick(e){if(!e.light.length){let t=e.steps.find(n=>n.file===N);t&&(e.light=[{file:N,start:t.start,end:t.end,w:1}])}m=e,E=!1,F(),W(e.light),C(e,e.light),pe(e.light,0),Ne(e.questions,e.key,e.steps)}},P=null,Je=/\b(?:async|await|break|case|catch|class|const|continue|default|delete|do|else|export|extends|finally|for|from|function|get|if|import|in|instanceof|let|new|of|return|set|static|super|switch|this|throw|try|typeof|var|void|while|with|yield|null|true|false|undefined|NaN)\b/,ue=new RegExp(`(//[^\\n]*|/\\*[^]*?\\*/|<!--[^]*?-->)|('(?:[^'\\\\\\n]|\\\\[^])*'|"(?:[^"\\\\\\n]|\\\\[^])*"|\`(?:[^\`\\\\]|\\\\[^])*\`)|(\\b\\d[\\w.]*)|(${Je.source})`,"g"),V=e=>e.replace(/[&<>]/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;"})[t]);function We(){Le.innerHTML=V(x).length>2e5?V(x):(()=>{let e="",t=0,n;for(ue.lastIndex=0;n=ue.exec(x);)e+=V(x.slice(t,n.index))+`<span class="${n[1]?"c":n[2]?"s":n[3]?"n":"k"}">${V(n[0])}</span>`,t=ue.lastIndex;return e+V(x.slice(t))})()+`
`,v=[0];for(let e=x.indexOf(`
`);e>=0;e=x.indexOf(`
`,e+1))v.push(e+1);_.innerHTML=v.map((e,t)=>`<button type="button" tabindex="-1" data-line="${t+1}" title="What did line ${t+1} do?">${t+1}</button>`).join("")}function Ke(e){if(e){_.querySelectorAll(".never").forEach(t=>{t.className="",t.title=`What did line ${t.dataset.line} do?`});for(let[t,n]of e)for(let a=z(t);a<=z(Math.max(t,n-1));a++){let o=_.children[a],s=v[a]+Z(a).search(/\S/);o&&Z(a).trim()&&s>=t&&s<n&&(o.className="never",o.title=`Line ${a+1} has not run. Why not?`)}}}var z=e=>{let t=0,n=v.length-1;for(;t<n;){let a=t+n+1>>1;v[a]<=e?t=a:n=a-1}return t};function Ve(e){x=e,L.value=e,We(),R()}var H=null;function W(e){H=e,document.body.classList.add("asking");let t=document.createDocumentFragment(),n=Math.max(...e.map(o=>o.w),0),a=new Set;for(let o of e){if(o.file!==N||o.end<=o.start)continue;o.w>=n-.001&&a.add(z(o.start));let s=o.start;for(let l=z(s);s<o.end&&l<v.length;l++){let c=Math.min(o.end,l+1<v.length?v[l+1]-1:x.length);if(c>s){let h=document.createElement("span");h.textContent=x.slice(s,c),h.style.left=`${(s-v[l])*Q}px`,h.style.top=`${l*J}px`,h.style.opacity=Math.max(.3,Math.min(1,o.w**2.2)).toFixed(2),o.w>.9&&(h.className="bright"),t.append(h)}if(s=c+1,l-z(o.start)>30)break}}for(let o of a){let s=document.createElement("span");s.className="line",s.style.left="-8px",s.style.top=`${o*J}px`,s.style.width=`${(Z(o).length+2)*Q}px`,t.prepend(s)}Re.replaceChildren(t)}var Z=e=>x.slice(v[e],e+1<v.length?v[e+1]-1:x.length);function R(){H=null,document.body.classList.remove("asking"),Re.replaceChildren(),C(null)}var Se=0;function pe(e,t){clearTimeout(Se);let n=e.filter(o=>o.file===N).sort((o,s)=>s.w-o.w)[0];if(!n)return;let a=()=>{let o=He+z(n.start)*J,s=q.clientHeight;if(o>q.scrollTop+40&&o<q.scrollTop+s-60)return;q.classList.add("glide"),q.scrollTo({top:Math.max(0,o-s*.4),left:0});let l=0,c=()=>{H&&P&&C(m&&!ee?null:P,H),l++<40?requestAnimationFrame(c):q.classList.remove("glide")};c()};t?Se=setTimeout(a,t):a()}var ee=!1;ye.addEventListener("pointerenter",()=>{ee=!0});ye.addEventListener("pointerleave",()=>{ee=!1});function C(e,t,n){let a=i("lines");if(!e&&!n){a.replaceChildren();return}let o,s;if(n)o=n.x,s=n.y;else{let r=S.getBoundingClientRect();o=r.left+e.x,s=r.top+e.y}let l=q.getBoundingClientRect(),c=i("sheet").getBoundingClientRect(),h=[],u=new Set;for(let r of t.filter(f=>f.file===N).sort((f,b)=>b.w-f.w)){let f=z(r.start);if(u.has(f))continue;u.add(f);let b=c.left+Ye+(Math.min(r.end,v[f]+Z(f).length)-v[f])*Q+3,A=c.top+He+f*J+J/2;if(!(A<l.top+4||A>l.bottom-4)&&(h.push({x:Math.min(b,l.right-6),y:A,w:r.w}),h.length>=5))break}let y="http://www.w3.org/2000/svg",p=[];if(h.forEach((r,f)=>{let b=document.createElementNS(y,"path"),A=matchMedia("(max-width: 900px)").matches,$=(o-r.x)*.45;b.setAttribute("d",A?`M${o} ${s} C${o} ${(s+r.y)/2} ${r.x} ${(s+r.y)/2} ${r.x} ${r.y}`:`M${o} ${s} C${o-$} ${s} ${r.x+$} ${r.y} ${r.x} ${r.y}`),b.setAttribute("stroke-width",f===0?2.6:1.7),b.setAttribute("opacity",f===0?1:(.75*r.w).toFixed(2)),p.push(b)}),h.length){let r=document.createElementNS(y,"circle");r.setAttribute("cx",o),r.setAttribute("cy",s),r.setAttribute("r",4),p.push(r)}a.replaceChildren(...p)}var U=null,me=0;L.addEventListener("pointermove",e=>{if(e.buttons)return;let t=L.getBoundingClientRect(),n=Math.floor((e.clientY-t.top)/J),a=Math.floor((e.clientX-t.left)/Q),o=n>=0&&n<v.length&&a>=0&&a<Z(n).length?v[n]+a:null,s=o===null||/\s/.test(x[o])?null:o;s!==U&&(U=s,clearTimeout(me),me=setTimeout(async()=>{if(U===null||document.activeElement===L&&de){g("unreach"),m?W(m.light):R();return}let l=U,c=await g("reach",N,l);if(l===U){if(!c){m?W(m.light):R();return}W([{file:N,start:c.node.start,end:c.node.end,w:1}]),C(null),m||te(Ge(c))}},40))});L.addEventListener("pointerleave",()=>{U=null,clearTimeout(me),g("unreach"),m?W(m.light):(R(),te())});function Ge(e){let t=e.layers,n=[];t&&n.push(`${t} ${t===1?"shape":"shapes"} in the picture`),e.prints&&n.push(`${e.prints} printed ${e.prints===1?"line":"lines"}`);let a=x.slice(e.node.start,e.node.end).split(`
`)[0].slice(0,40);return n.length?e.how==="inside"?`\`${a}\` made ${n.join(" and ")}.`:`\`${a}\` had a part in ${n.join(" and ")}.`:`\`${a}\` has not reached anything you can see.`}_.addEventListener("click",async e=>{let t=e.target.closest("button");if(!t)return;let n=await g("line",N,+t.dataset.line);n&&(m={light:Qe(n.steps),questions:[],key:null},W(m.light),C(null),ge(n.steps,n.title))});function te(e){i("hint").innerHTML=le(e||w.hint),i("hint").hidden=!1}function ne(){i("questions").replaceChildren(),i("story").replaceChildren(),te()}function Ne(e,t,n){i("hint").hidden=!0,i("questions").replaceChildren(...e.map(a=>{let o=document.createElement("button");return o.type="button",o.textContent=a.q,o.setAttribute("aria-pressed",a.key===t),o.onclick=async()=>{Ne(e,a.key,await g("answer",a.key))},o})),ge(n)}var Qe=e=>{let t=e[0];return t&&t.start!==void 0?[{file:t.file,start:t.start,end:Math.min(t.end,t.start+200),w:1}]:[]};function ge(e,t){j=e||[],i("hint").hidden=!t,t&&(i("hint").textContent=t,i("questions").replaceChildren()),i("story").replaceChildren(...j.map((n,a)=>Me(j,a,{doc:document,source:()=>x,follow:et,columns:()=>Math.floor((i("right").clientWidth-26-24)/tt()),enter:(o,s)=>{W([{file:o.file,start:o.start,end:o.end,w:1},...o.marks.map(l=>({file:o.file,start:l.start,end:l.end,w:.95}))]),pe(H,0),Ze(s,o)},leave:()=>{m&&W(m.light),C(null)}})))}function Ze(e,t){let n=e.getBoundingClientRect();requestAnimationFrame(()=>C(null,[{file:t.file,start:t.start,end:t.end,w:1}],{x:n.left+9,y:n.top+14}))}async function et(e,t){if(!t)return;let n=await g("story",t);j[e].followed=t,ge([...j.slice(0,e+1),...n])}var ce=0;function tt(){if(ce)return ce;let e=document.createElement("span");return e.style.cssText="font:14px var(--mono);position:absolute;visibility:hidden;white-space:pre",e.textContent="x".repeat(100),document.body.append(e),ce=e.getBoundingClientRect().width/100,e.remove(),ce||8.4}function F(){i("play").textContent=E?"Pause":"Play",i("use").setAttribute("aria-pressed",D),i("use").textContent=D?"Back to asking":"Use the program",E&&(ae=!1,i("scrub").max=1e3,i("scrub").value=1e3,i("timelabel").textContent="Rewind")}i("play").onclick=()=>{E?(E=!1,g("pause"),we()):(E=!0,m=null,ne(),R(),g("play")),F()};i("step").onclick=async()=>{E=!1,F(),await g("step"),ae=!1,i("scrub").value=i("scrub").max,i("timelabel").textContent="Rewind",we()};i("use").onclick=()=>be(!D);function be(e){D=e,m=null,ne(),R(),g("mode",e?"use":"ask"),e&&(E=!0,S.focus(),te(w.use||"The pointer and the keys belong to the program now. Press Escape to ask again.")),F()}var Oe="pictures",ae=!1,G=null;function we(){return G||(G=g("moments").then(e=>{if(G=null,!e||!e.n)return;let t=+i("scrub").value/Math.max(1,+i("scrub").max);Oe=e.how,ae=!0,i("scrub").max=e.n-1,i("scrub").value=Math.round(t*(e.n-1))}),G)}i("scrub").addEventListener("input",async()=>{ae||(E=!1,i("play").textContent="Play",await g("pause"),await we());let e=+i("scrub").value;m=null,ne(),R(),i("timelabel").textContent=`${Oe==="strokes"?"stroke":"picture"} ${e+1}`,g("seek",e)});function xe(e,t,n){Te.textContent=e,Te.className=t?"bad":"",_.querySelectorAll(".bad").forEach(a=>a.classList.remove("bad")),n&&_.children[n-1]?.classList.add("bad")}var de=!1,Ee=0;L.addEventListener("input",()=>{de=!0,x=L.value,We(),R(),clearTimeout(Ee),Ee=setTimeout(()=>{de=!1,w={...w,name:w.name},ot(),Pe()},500)});L.addEventListener("keydown",e=>{e.key==="Tab"&&!e.shiftKey&&(e.preventDefault(),document.execCommand("insertText",!1,"  ")),e.key==="Escape"&&L.blur()});L.addEventListener("focus",()=>{de=!1});addEventListener("scroll",()=>{H&&P&&ee?C(P,H):C(null)},{passive:!0});q.addEventListener("scroll",()=>{H&&P&&ee&&C(P,H)});addEventListener("resize",qe);addEventListener("keydown",e=>{e.key==="Escape"&&document.activeElement!==L&&(D?be(!1):g("drop"))});function qe(){let e=document.createElement("span");e.textContent="x".repeat(200),e.style.cssText="position:absolute;visibility:hidden",Le.append(e),Q=e.getBoundingClientRect().width/200,e.remove()}async function nt(e){let t=new Response(new Blob([e]).stream().pipeThrough(new CompressionStream("deflate-raw"))),n=new Uint8Array(await t.arrayBuffer()),a="";for(let o of n)a+=String.fromCharCode(o);return btoa(a).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}async function at(e){let t=Uint8Array.from(atob(e.replace(/-/g,"+").replace(/_/g,"/")),n=>n.charCodeAt(0));return new Response(new Blob([t]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()}async function ot(){let e=I.find(t=>t.id===w.id&&t.code===x);history.replaceState(null,"",e?`#${w.id}`:`#${w.id}:${await nt(x)}`)}function st(){i("tabs").replaceChildren(...I.map(e=>{let t=document.createElement("button");return t.type="button",t.textContent=e.name,e.id===w.id&&t.setAttribute("aria-current","true"),t.onclick=()=>{ve(e,e.code),history.replaceState(null,"",`#${e.id}`)},t}))}function ve(e,t){w=e,st(),Ve(t),q.scrollTo(0,0),te(),i("questions").replaceChildren(),i("story").replaceChildren(),S&&e.kind,Pe()}document.querySelectorAll(".term").forEach(e=>{e.innerHTML=window.TERMS?.[e.id]||e.innerHTML});var[it,Ae]=decodeURIComponent(location.hash.slice(1)).split(":"),Be=I.find(e=>e.id===it)||I[0];await document.fonts.ready.catch(()=>{});try{await document.fonts.load('14px "Rec Code"')}catch{}var je=Be.code;if(Ae)try{je=await at(Ae)}catch{}ve(Be,je);qe();addEventListener("drop",async e=>{e.preventDefault();let t=e.dataTransfer?.files[0];if(t){let n=await t.text();ve({...I.at(-1),kind:/\.html?$/i.test(t.name)?"html":I.at(-1).kind,file:t.name},n)}});addEventListener("dragover",e=>e.preventDefault());window.because={call:g,get frame(){return S},get story(){return j}};

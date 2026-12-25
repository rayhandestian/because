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
`}];var Ie=e=>String(e).replace(/[&<>]/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;"})[t]),ce=e=>Ie(e).replace(/`([^`]+)`/g,"<code>$1</code>"),ze=new Set(["literal","object","outside","empty","function","lost"]),re=new Map;function Fe(e){let t=re.get(e);if(t)return t;let n=[0];for(let a=e.indexOf(`
`);a>=0;a=e.indexOf(`
`,a+1))n.push(a+1);return t={starts:n,lineOf(a){let o=0,s=n.length-1;for(;o<s;){let r=o+s+1>>1;n[r]<=a?o=r:s=r-1}return o},lineText:a=>e.slice(n[a],a+1<n.length?n[a+1]-1:e.length)},re.size>60&&re.clear(),re.set(e,t),t}function Me(e,t,n){let a=e[t],o=e[t-1],s=n.doc,r=(u,y,p)=>{let l=s.createElement(u);return y&&(l.className=y),p!==void 0&&(l.textContent=p),l},c=r("li",`stepx${ze.has(a.kind)&&t===e.length-1?" end":""}${/^(missing|error|not|omitted)$/.test(a.kind)?" wrong":""}`),h=r("h3");if(h.innerHTML=ce(a.title),c.append(h),a.file!==null&&(c.append(r("p","where",`${n.names?a.name.split("/").pop()+", ":""}line ${a.line}${a.when?", "+a.when:""}`)),o&&o.from===a.from&&o.to===a.to&&o.file===a.file&&a.marks.every(y=>y.literal||o.marks.some(p=>p.start===y.start))||c.append(De(a,t,n,r)),n.enter&&(c.addEventListener("pointerenter",()=>n.enter(a,c)),c.addEventListener("pointerleave",()=>n.leave()))),a.way&&a.way.length){let u=r("p","way","by way of ");a.way.forEach((y,p)=>{p&&u.append(", ");let l=r("code","",y.text);l.title=`line ${y.line}`,u.append(l)}),c.append(u)}if(a.pieces&&a.pieces.length>1){let u=r("div","pieces");u.append(...a.pieces.map(y=>{let p=r("button","",y.text);return p.type="button",p.onclick=()=>n.follow(t,y.id),p})),c.append(u)}if(a.note){let u=r("p","note");u.innerHTML=ce(a.note),c.append(u)}if(a.more)for(let u of a.more)c.append(r("p","where",u.text));return c}function De(e,t,n,a){let{starts:o,lineOf:s,lineText:r}=Fe(n.source(e.file)),c=e.marks.filter(f=>!f.literal||e.marks.length===1),h=c.length?c:[{start:e.start,end:e.end,text:"",none:!0}],u=[...new Set([s(e.start),...h.map(f=>s(f.start))])].sort((f,b)=>f-b).slice(0,4),y=a("div","ex"),p=Math.min(...u.map(f=>/^\s*/.exec(r(f))[0].length)),l=Math.max(28,n.columns());for(let f of u){let b=r(f),L=h.filter(d=>s(d.start)===f).map(d=>({...d,a:d.start-o[f],b:Math.min(b.length,Math.max(d.start-o[f]+1,d.end-o[f]))})).sort((d,M)=>d.a-M.a||M.b-d.b),$=p,q=L.length?L[0].a:p,V=L.length?Math.max(...L.map(d=>Math.max(d.a+d.text.length,Math.min(d.b,d.a+30)))):b.length;b.length-p>l&&($=Math.max(p,Math.min(q-10,b.length-l)),V>$+l&&($=Math.max(p,Math.min(q-2,V-l))));let T=b.slice($,$+l);$>p&&(T="\u2026"+T.slice(1)),$+l<b.length&&(T=T.slice(0,-1)+"\u2026");let ue=a("div","src"),U=new Array(T.length).fill(null);for(let d of L)for(let M=d.a;M<d.b;M++)M-$>=0&&M-$<T.length&&(U[M-$]=d);let j=0;for(;j<T.length;){let d=j;for(;d<T.length&&U[d]===U[j];)d++;let M=T.slice(j,d);if(U[j]){let G=a("u","",M);G.className=U[j].odd?"odd":U[j].none?"plain":"",ue.append(G)}else ue.append(M);j=d}y.append(ue);let ie=L.filter(d=>d.text);for(;ie.length;){let d=[],M=[];for(let C=ie.length-1;C>=0;C--){let v=ie[C],pe=d.length?d[0].a:1/0,le=v.text.length+(v.color?2:0);v.a+le+1<pe||!d.length?d.unshift(v):M.unshift(v)}let G=a("div","vals");for(let C of d){let v=a("button");v.type="button";let pe=Math.max(0,Math.min(C.a-$,l-C.text.length));if(v.style.left=`${pe}ch`,C.color){let le=a("i");le.style.background=C.color,v.append(le)}v.append(C.text),v.className=`${C.odd?"odd ":""}${e.followed===C.id&&C.id?"on":""}`,C.id?(v.title="Where did this come from?",v.onclick=()=>n.follow(t,C.id)):v.disabled=!0,G.append(v)}y.append(G),ie=M}}return y}var i=e=>document.getElementById(e),O=i("code"),Le=i("base"),Re=i("lit"),R=i("edit"),J=i("gutter"),be=i("stage"),Ce=i("status"),K=21,He=12,Ye=58,ee=8.7,w=null,x="",k=[0],E=null,_=new Map,Ue=0,de=0,B=0,A=!0,Y=!1,m=null,I=[];function g(e,...t){if(!E)return Promise.resolve(null);let n=++Ue;return E.contentWindow.postMessage({call:n,m:e,a:t},"*"),new Promise((a,o)=>_.set(n,{yes:a,no:o}))}addEventListener("message",e=>{if(!E||e.source!==E.contentWindow)return;let t=e.data;if(t.ret!==void 0){let a=_.get(t.ret);_.delete(t.ret),t.error?(console.error(t.error),a.no(new Error(t.error))):a.yes(t.v);return}let n=_e[t.ev];n&&n(t)});var Te=`html{background:#fdfcf8}body{margin:0}canvas{display:block;max-width:100%;height:auto;width:100%}
.because-console{font:16px/1.6 'Rec Code',ui-monospace,Menlo,Consolas,monospace;color:#23302d;background:#fdfcf8;padding:20px 26px;white-space:pre-wrap;overflow-wrap:anywhere;font-variant-ligatures:none;max-height:460px;overflow:auto}
canvas~.because-console{border-top:1px solid #ddd8ca;max-height:150px;padding:10px 20px;font-size:14px}
.because-line{min-height:1.6em}.because-line .odd{color:#c92a2a}.because-line.crash{color:#c92a2a;font-weight:700}.because-line.warn{color:#935d00}.because-line.error{color:#c92a2a}
.because-lit{background:#ffe89a}`;async function Pe(){let e=++de,t=x,n=document.createElement("iframe");n.setAttribute("sandbox","allow-scripts"),n.title="What the program made";let a=new URL(".",location.href).href;n.srcdoc=`<!doctype html><meta charset="utf-8"><style>@font-face{font-family:'Rec Code';src:url(${a}fonts/recursive-code.woff2) format('woff2');font-weight:300 800}${w.kind==="html"?Te.replace("html{background:#fdfcf8}",""):Te}</style><body><script src="${a}because.js"><\/script><script>Because.serveFrame(window)<\/script>`;let o=w.size||[640,420];n.style.aspectRatio=w.kind==="text"?"auto":`${o[0]} / ${o[1]}`,w.kind==="text"&&(n.style.height="420px");let s=E;s&&(n.style.position="absolute",n.style.visibility="hidden");let r=new Promise(u=>{n.onready=u});Xe.set(n,r);let c={frame:s,calls:_};if(be.append(n),E=n,_=new Map,await r,e!==de){n.remove();return}let h=await g("start",{code:t,kind:w.kind==="html"?"html":"js",name:w.file,size:o,base:a});if(e!==de){n.remove();return}if(!h.ok){n.remove(),E=c.frame,_=c.calls,ge(`${h.bad.message}${h.bad.line?`, line ${h.bad.line}`:""}`,!0,h.bad.line);return}B=h.main,s&&s.remove(),n.style.position="",n.style.visibility="",A=h.busy,Y=!1,m=null,I=[],se=!1,oe(),ge(""),D(),A||(i("scrub").max=1e3,i("scrub").value=1e3,i("timelabel").textContent="Rewind"),i("scrub").disabled=!h.canvas,i("step").disabled=!h.canvas||!h.busy,i("play").disabled=!h.busy,setTimeout(()=>{e===de&&g("coverage",B).then(Ke)},h.busy?900:0)}var Xe=new Map,_e={ready(){E.onready()},size({h:e}){w.kind==="text"&&(E.style.height=`${e}px`)},held(){A=!1,D()},hover(e){if(W=e,!e.light){H();return}N(e.light),S(e,e.light),xe(e.light,260)},move(e){W={...W,...e},P&&S(W,P)},leave(e){A=e.playing,D(),m?(N(m.light),S(null)):H()},drop(){m=null,I=[],oe(),H()},escape(){Y?ve(!1):g("drop")},crash({message:e,index:t}){ge(e,!0)},async pick(e){if(!e.light.length){let t=e.steps.find(n=>n.file===B);t&&(e.light=[{file:B,start:t.start,end:t.end,w:1}])}m=e,A=!1,D(),N(e.light),S(e,e.light),xe(e.light,0),Ne(e.questions,e.key,e.steps)}},W=null,Je=/\b(?:async|await|break|case|catch|class|const|continue|default|delete|do|else|export|extends|finally|for|from|function|get|if|import|in|instanceof|let|new|of|return|set|static|super|switch|this|throw|try|typeof|var|void|while|with|yield|null|true|false|undefined|NaN)\b/,me=new RegExp(`(//[^\\n]*|/\\*[^]*?\\*/|<!--[^]*?-->)|('(?:[^'\\\\\\n]|\\\\[^])*'|"(?:[^"\\\\\\n]|\\\\[^])*"|\`(?:[^\`\\\\]|\\\\[^])*\`)|(\\b\\d[\\w.]*)|(${Je.source})`,"g"),Q=e=>e.replace(/[&<>]/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;"})[t]);function We(){Le.innerHTML=Q(x).length>2e5?Q(x):(()=>{let e="",t=0,n;for(me.lastIndex=0;n=me.exec(x);)e+=Q(x.slice(t,n.index))+`<span class="${n[1]?"c":n[2]?"s":n[3]?"n":"k"}">${Q(n[0])}</span>`,t=me.lastIndex;return e+Q(x.slice(t))})()+`
`,k=[0];for(let e=x.indexOf(`
`);e>=0;e=x.indexOf(`
`,e+1))k.push(e+1);J.innerHTML=k.map((e,t)=>`<button type="button" tabindex="-1" data-line="${t+1}" title="What did line ${t+1} do?">${t+1}</button>`).join("")}function Ke(e){if(e){J.querySelectorAll(".never").forEach(t=>{t.className="",t.title=`What did line ${t.dataset.line} do?`});for(let[t,n]of e)for(let a=F(t);a<=F(Math.max(t,n-1));a++){let o=J.children[a],s=k[a]+te(a).search(/\S/);o&&te(a).trim()&&s>=t&&s<n&&(o.className="never",o.title=`Line ${a+1} has not run. Why not?`)}}}var F=e=>{let t=0,n=k.length-1;for(;t<n;){let a=t+n+1>>1;k[a]<=e?t=a:n=a-1}return t};function Ve(e){x=e,R.value=e,We(),H()}var P=null;function N(e){P=e,document.body.classList.add("asking");let t=document.createDocumentFragment(),n=Math.max(...e.map(o=>o.w),0),a=new Set;for(let o of e){if(o.file!==B||o.end<=o.start)continue;o.w>=n-.001&&a.add(F(o.start));let s=o.start;for(let r=F(s);s<o.end&&r<k.length;r++){let c=Math.min(o.end,r+1<k.length?k[r+1]-1:x.length);if(c>s){let h=document.createElement("span");h.textContent=x.slice(s,c),h.style.left=`${(s-k[r])*ee}px`,h.style.top=`${r*K}px`,h.style.opacity=Math.max(.3,Math.min(1,o.w**2.2)).toFixed(2),o.w>.9&&(h.className="bright"),t.append(h)}if(s=c+1,r-F(o.start)>30)break}}for(let o of a){let s=document.createElement("span");s.className="line",s.style.left="-8px",s.style.top=`${o*K}px`,s.style.width=`${(te(o).length+2)*ee}px`,t.prepend(s)}Re.replaceChildren(t)}var te=e=>x.slice(k[e],e+1<k.length?k[e+1]-1:x.length);function H(){P=null,document.body.classList.remove("asking"),Re.replaceChildren(),S(null)}var Se=0;function xe(e,t){clearTimeout(Se);let n=e.filter(o=>o.file===B).sort((o,s)=>s.w-o.w)[0];if(!n)return;let a=()=>{let o=He+F(n.start)*K,s=O.clientHeight;if(o>O.scrollTop+40&&o<O.scrollTop+s-60)return;O.classList.add("glide"),O.scrollTo({top:Math.max(0,o-s*.4),left:0});let r=0,c=()=>{P&&W&&S(m&&!ne?null:W,P),r++<40?requestAnimationFrame(c):O.classList.remove("glide")};c()};t?Se=setTimeout(a,t):a()}var ne=!1;be.addEventListener("pointerenter",()=>{ne=!0});be.addEventListener("pointerleave",()=>{ne=!1});var Ge=(e,t)=>t-12+(e-t)*.3;function S(e,t,n){let a=i("lines");if(!e&&!n){a.replaceChildren();return}let o,s;if(n)o=n.x,s=n.y;else{let l=E.getBoundingClientRect(),f=e.edge||e;o=l.left+f.x,s=l.top+f.y}let r=O.getBoundingClientRect(),c=i("sheet").getBoundingClientRect(),h=[],u=new Set;for(let l of t.filter(f=>f.file===B).sort((f,b)=>b.w-f.w)){let f=F(l.start);if(u.has(f))continue;u.add(f);let b=c.left+Ye+te(f).trimEnd().length*ee+6,L=c.top+He+f*K+K/2;if(!(L<r.top+4||L>r.bottom-4)&&(h.push({x:Math.min(b,r.right-6),y:L,w:l.w}),h.length>=5))break}let y="http://www.w3.org/2000/svg",p=[];if(h.forEach((l,f)=>{let b=document.createElementNS(y,"path"),L=matchMedia("(max-width: 900px)").matches,$=(o-l.x)*.45,q=r.right+16,V=i("stage").getBoundingClientRect().bottom,T=!n&&l.y>V&&Ge(l.y,V);b.setAttribute("d",L?`M${o} ${s} C${o} ${(s+l.y)/2} ${l.x} ${(s+l.y)/2} ${l.x} ${l.y}`:T?`M${o} ${s} C${o-(o-q)*.5} ${s} ${q} ${s+(T-s)*.35} ${q} ${T} S${Math.min(q,l.x+(q-l.x)*.9)} ${l.y} ${l.x} ${l.y}`:`M${o} ${s} C${o-$} ${s} ${l.x+$} ${l.y} ${l.x} ${l.y}`),b.setAttribute("stroke-width",f===0?2.6:1.7),b.setAttribute("opacity",f===0?1:(.75*l.w).toFixed(2)),p.push(b)}),h.length){let l=document.createElementNS(y,"circle");l.setAttribute("cx",o),l.setAttribute("cy",s),l.setAttribute("r",4),p.push(l)}a.replaceChildren(...p)}var X=null,ye=0;R.addEventListener("pointermove",e=>{if(e.buttons)return;let t=R.getBoundingClientRect(),n=Math.floor((e.clientY-t.top)/K),a=Math.floor((e.clientX-t.left)/ee),o=n>=0&&n<k.length&&a>=0&&a<te(n).length?k[n]+a:null,s=o===null||/\s/.test(x[o])?null:o;s!==X&&(X=s,clearTimeout(ye),ye=setTimeout(async()=>{if(X===null||document.activeElement===R&&fe){g("unreach"),m?N(m.light):H();return}let r=X,c=await g("reach",B,r);if(r===X){if(!c){m?N(m.light):H();return}N([{file:B,start:c.node.start,end:c.node.end,w:1}]),S(null),m||ae(Qe(c))}},40))});R.addEventListener("pointerleave",()=>{X=null,clearTimeout(ye),g("unreach"),m?N(m.light):(H(),ae())});function Qe(e){let t=e.layers,n=[];t&&n.push(`${t} ${t===1?"shape":"shapes"} in the picture`),e.prints&&n.push(`${e.prints} printed ${e.prints===1?"line":"lines"}`);let a=x.slice(e.node.start,e.node.end).split(`
`)[0].slice(0,40);return n.length?e.how==="inside"?`\`${a}\` made ${n.join(" and ")}.`:`\`${a}\` had a part in ${n.join(" and ")}.`:`\`${a}\` has not reached anything you can see.`}J.addEventListener("click",async e=>{let t=e.target.closest("button");if(!t)return;let n=await g("line",B,+t.dataset.line);n&&(m={light:Ze(n.steps),questions:[],key:null},N(m.light),S(null),we(n.steps,n.title))});function ae(e){i("hint").innerHTML=ce(e||w.hint),i("hint").hidden=!1}function oe(){i("questions").replaceChildren(),i("story").replaceChildren(),ae()}function Ne(e,t,n){i("hint").hidden=!0,i("questions").replaceChildren(...e.map(a=>{let o=document.createElement("button");return o.type="button",o.textContent=a.q,o.setAttribute("aria-pressed",a.key===t),o.onclick=async()=>{Ne(e,a.key,await g("answer",a.key))},o})),we(n)}var Ze=e=>{let t=e[0];return t&&t.start!==void 0?[{file:t.file,start:t.start,end:Math.min(t.end,t.start+200),w:1}]:[]};function we(e,t){I=e||[],i("hint").hidden=!t,t&&(i("hint").textContent=t,i("questions").replaceChildren()),i("story").replaceChildren(...I.map((n,a)=>Me(I,a,{doc:document,source:()=>x,follow:tt,columns:()=>Math.floor((i("right").clientWidth-26-24)/nt()),enter:(o,s)=>{N([{file:o.file,start:o.start,end:o.end,w:1},...o.marks.map(r=>({file:o.file,start:r.start,end:r.end,w:.95}))]),xe(P,0),et(s,o)},leave:()=>{m&&N(m.light),S(null)}})))}function et(e,t){let n=e.getBoundingClientRect();requestAnimationFrame(()=>S(null,[{file:t.file,start:t.start,end:t.end,w:1}],{x:n.left+9,y:n.top+14}))}async function tt(e,t){if(!t)return;let n=await g("story",t);I[e].followed=t,we([...I.slice(0,e+1),...n])}var he=0;function nt(){if(he)return he;let e=document.createElement("span");return e.style.cssText="font:14px var(--mono);position:absolute;visibility:hidden;white-space:pre",e.textContent="x".repeat(100),document.body.append(e),he=e.getBoundingClientRect().width/100,e.remove(),he||8.4}function D(){i("play").textContent=A?"Pause":"Play",i("use").setAttribute("aria-pressed",Y),i("use").textContent=Y?"Back to asking":"Use the program",A&&(se=!1,i("scrub").max=1e3,i("scrub").value=1e3,i("timelabel").textContent="Rewind")}i("play").onclick=()=>{A?(A=!1,g("pause"),ke()):(A=!0,m=null,oe(),H(),g("play")),D()};i("step").onclick=async()=>{A=!1,D(),await g("step"),se=!1,i("scrub").value=i("scrub").max,i("timelabel").textContent="Rewind",ke()};i("use").onclick=()=>ve(!Y);function ve(e){Y=e,m=null,oe(),H(),g("mode",e?"use":"ask"),e&&(A=!0,E.focus(),ae(w.use||"The pointer and the keys belong to the program now. Press Escape to ask again.")),D()}var Be="pictures",se=!1,Z=null;function ke(){return Z||(Z=g("moments").then(e=>{if(Z=null,!e||!e.n)return;let t=+i("scrub").value/Math.max(1,+i("scrub").max);Be=e.how,se=!0,i("scrub").max=e.n-1,i("scrub").value=Math.round(t*(e.n-1))}),Z)}i("scrub").addEventListener("input",async()=>{se||(A=!1,i("play").textContent="Play",await g("pause"),await ke());let e=+i("scrub").value;m=null,oe(),H(),i("timelabel").textContent=`${Be==="strokes"?"stroke":"picture"} ${e+1}`,g("seek",e)});function ge(e,t,n){Ce.textContent=e,Ce.className=t?"bad":"",J.querySelectorAll(".bad").forEach(a=>a.classList.remove("bad")),n&&J.children[n-1]?.classList.add("bad")}var fe=!1,Ee=0;R.addEventListener("input",()=>{fe=!0,x=R.value,We(),H(),clearTimeout(Ee),Ee=setTimeout(()=>{fe=!1,w={...w,name:w.name},st(),Pe()},500)});R.addEventListener("keydown",e=>{e.key==="Tab"&&!e.shiftKey&&(e.preventDefault(),document.execCommand("insertText",!1,"  ")),e.key==="Escape"&&R.blur()});R.addEventListener("focus",()=>{fe=!1});addEventListener("scroll",()=>{P&&W&&ne?S(W,P):S(null)},{passive:!0});O.addEventListener("scroll",()=>{P&&W&&ne&&S(W,P)});addEventListener("resize",Oe);addEventListener("keydown",e=>{e.key==="Escape"&&document.activeElement!==R&&(Y?ve(!1):g("drop"))});function Oe(){let e=document.createElement("span");e.textContent="x".repeat(200),e.style.cssText="position:absolute;visibility:hidden",Le.append(e),ee=e.getBoundingClientRect().width/200,e.remove()}async function at(e){let t=new Response(new Blob([e]).stream().pipeThrough(new CompressionStream("deflate-raw"))),n=new Uint8Array(await t.arrayBuffer()),a="";for(let o of n)a+=String.fromCharCode(o);return btoa(a).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}async function ot(e){let t=Uint8Array.from(atob(e.replace(/-/g,"+").replace(/_/g,"/")),n=>n.charCodeAt(0));return new Response(new Blob([t]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()}async function st(){let e=z.find(t=>t.id===w.id&&t.code===x);history.replaceState(null,"",e?`#${w.id}`:`#${w.id}:${await at(x)}`)}function it(){i("tabs").replaceChildren(...z.map(e=>{let t=document.createElement("button");return t.type="button",t.textContent=e.name,e.id===w.id&&t.setAttribute("aria-current","true"),t.onclick=()=>{$e(e,e.code),history.replaceState(null,"",`#${e.id}`)},t}))}function $e(e,t){w=e,it(),Ve(t),O.scrollTo(0,0),ae(),i("questions").replaceChildren(),i("story").replaceChildren(),E&&e.kind,Pe()}document.querySelectorAll(".term").forEach(e=>{e.innerHTML=window.TERMS?.[e.id]||e.innerHTML});var[lt,Ae]=decodeURIComponent(location.hash.slice(1)).split(":"),qe=z.find(e=>e.id===lt)||z[0];await document.fonts.ready.catch(()=>{});try{await document.fonts.load('14px "Rec Code"')}catch{}var je=qe.code;if(Ae)try{je=await ot(Ae)}catch{}$e(qe,je);Oe();addEventListener("drop",async e=>{e.preventDefault();let t=e.dataTransfer?.files[0];if(t){let n=await t.text();$e({...z.at(-1),kind:/\.html?$/i.test(t.name)?"html":z.at(-1).kind,file:t.name},n)}});addEventListener("dragover",e=>e.preventDefault());window.because={call:g,get frame(){return E},get story(){return I}};

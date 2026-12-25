var F=[{id:"meadow",name:"A meadow",file:"meadow.js",kind:"canvas",hint:"Point at a petal, a star or the moon. It works the other way round too: point at a number in the code, and see what it had a part in.",code:`// A meadow at dusk, drawn again sixty times a second.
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
`}];var je=e=>String(e).replace(/[&<>]/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;"})[t]),de=e=>je(e).replace(/`([^`]+)`/g,"<code>$1</code>"),Ie=new Set(["literal","object","outside","empty","function","lost"]),ce=new Map;function Fe(e){let t=ce.get(e);if(t)return t;let o=[0];for(let n=e.indexOf(`
`);n>=0;n=e.indexOf(`
`,n+1))o.push(n+1);return t={starts:o,lineOf(n){let a=0,s=o.length-1;for(;a<s;){let r=a+s+1>>1;o[r]<=n?a=r:s=r-1}return a},lineText:n=>e.slice(o[n],n+1<o.length?o[n+1]-1:e.length)},ce.size>60&&ce.clear(),ce.set(e,t),t}function Me(e,t,o){let n=e[t],a=e[t-1],s=o.doc,r=(p,h,u)=>{let l=s.createElement(p);return h&&(l.className=h),u!==void 0&&(l.textContent=u),l},c=r("li",`stepx${Ie.has(n.kind)&&t===e.length-1?" end":""}${/^(missing|error|not|omitted)$/.test(n.kind)?" wrong":""}`),m=r("h3");if(m.innerHTML=de(n.title),c.append(m),n.file!==null&&(c.append(r("p","where",`${o.names?n.name.split("/").pop()+", ":""}line ${n.line}${n.when?", "+n.when:""}`)),a&&a.from===n.from&&a.to===n.to&&a.file===n.file&&n.marks.every(h=>h.literal||a.marks.some(u=>u.start===h.start))||c.append(ze(n,t,o,r)),o.enter&&(c.addEventListener("pointerenter",()=>o.enter(n,c)),c.addEventListener("pointerleave",()=>o.leave()))),n.way&&n.way.length){let p=r("p","way","by way of ");n.way.forEach((h,u)=>{u&&p.append(", ");let l=r("code","",h.text);l.title=`line ${h.line}`,p.append(l)}),c.append(p)}if(n.pieces&&n.pieces.length>1){let p=r("div","pieces");p.append(...n.pieces.map(h=>{let u=r("button","",h.text);return u.type="button",u.onclick=()=>o.follow(t,h.id),u})),c.append(p)}if(n.note){let p=r("p","note");p.innerHTML=de(n.note),c.append(p)}if(n.more)for(let p of n.more)c.append(r("p","where",p.text));return c}function ze(e,t,o,n){let{starts:a,lineOf:s,lineText:r}=Fe(o.source(e.file)),c=e.marks.filter(f=>!f.literal||e.marks.length===1),m=c.length?c:[{start:e.start,end:e.end,text:"",none:!0}],p=[...new Set([s(e.start),...m.map(f=>s(f.start))])].sort((f,w)=>f-w).slice(0,4),h=n("div","ex"),u=Math.min(...p.map(f=>/^\s*/.exec(r(f))[0].length)),l=Math.max(28,o.columns());for(let f of p){let w=r(f),L=m.filter(d=>s(d.start)===f).map(d=>({...d,a:d.start-a[f],b:Math.min(w.length,Math.max(d.start-a[f]+1,d.end-a[f]))})).sort((d,T)=>d.a-T.a||T.b-d.b),$=u,q=L.length?L[0].a:u,G=L.length?Math.max(...L.map(d=>Math.max(d.a+d.text.length,Math.min(d.b,d.a+30)))):w.length;w.length-u>l&&($=Math.max(u,Math.min(q-10,w.length-l)),G>$+l&&($=Math.max(u,Math.min(q-2,G-l))));let C=w.slice($,$+l);$>u&&(C="\u2026"+C.slice(1)),$+l<w.length&&(C=C.slice(0,-1)+"\u2026");let ue=n("div","src"),U=new Array(C.length).fill(null);for(let d of L)for(let T=d.a;T<d.b;T++)T-$>=0&&T-$<C.length&&(U[T-$]=d);let j=0;for(;j<C.length;){let d=j;for(;d<C.length&&U[d]===U[j];)d++;let T=C.slice(j,d);if(U[j]){let Q=n("u","",T);Q.className=U[j].odd?"odd":U[j].none?"plain":"",ue.append(Q)}else ue.append(T);j=d}h.append(ue);let le=L.filter(d=>d.text);for(;le.length;){let d=[],T=[];for(let M=le.length-1;M>=0;M--){let v=le[M],pe=d.length?d[0].a:1/0,re=v.text.length+(v.color?2:0);v.a+re+1<pe||!d.length?d.unshift(v):T.unshift(v)}let Q=n("div","vals");for(let M of d){let v=n("button");v.type="button";let pe=Math.max(0,Math.min(M.a-$,l-M.text.length));if(v.style.left=`${pe}ch`,M.color){let re=n("i");re.style.background=M.color,v.append(re)}v.append(M.text),v.className=`${M.odd?"odd ":""}${e.followed===M.id&&M.id?"on":""}`,M.id?(v.title="Where did this come from?",v.onclick=()=>o.follow(t,M.id)):v.disabled=!0,Q.append(v)}h.append(Q),le=T}}return h}var i=e=>document.getElementById(e),O=i("code"),Le=i("base"),Re=i("lit"),R=i("edit"),V=i("gutter"),be=i("stage"),Ce=i("status"),K=21,He=12,De=58,te=8.7,x=null,y="",k=[0],E=null,J=new Map,Ye=0,_=0,B=0,A=!0,Y=!1,g=null,I=[];function b(e,...t){if(!E)return Promise.resolve(null);let o=++Ye;return E.contentWindow.postMessage({call:o,m:e,a:t},"*"),new Promise((n,a)=>J.set(o,{yes:n,no:a}))}addEventListener("message",e=>{if(!E||e.source!==E.contentWindow)return;let t=e.data;if(t.ret!==void 0){let n=J.get(t.ret);J.delete(t.ret),t.error?(console.error(t.error),n.no(new Error(t.error))):n.yes(t.v);return}let o=Ge[t.ev];o&&o(t)});var Ue="html{background:#fdfcf8}body{margin:0}canvas{display:block;max-width:100%;height:auto;width:100%}",_e=`.because-console{font:16px/1.6 'Rec Code',ui-monospace,Menlo,Consolas,monospace;color:#23302d;background:#fdfcf8;padding:20px 26px;white-space:pre-wrap;overflow-wrap:anywhere;font-variant-ligatures:none;max-height:460px;overflow:auto}
canvas~.because-console{border-top:1px solid #ddd8ca;max-height:150px;padding:10px 20px;font-size:14px}
.because-line{min-height:1.6em}.because-line .odd{color:#c92a2a}.because-line.crash{color:#c92a2a;font-weight:700}.because-line.warn{color:#935d00}.because-line.error{color:#c92a2a}
.because-lit{background:#ffe89a}`,Se=null,Xe=()=>Se||(Se=fetch("because.js").then(e=>e.text()).then(e=>e.replace(/<\/(script)/gi,"<\\/$1").replace(/<!--/g,"<\\!--"))),Je=e=>/^\s*</.test(e)?"html":/\bcanvas\b|getContext/.test(e)?"canvas":/\bdocument\b/.test(e)?"page":"text";function Ve(e,t){return/^\s*(import|export)\b/m.test(t)&&/'import'|'export'|import\.meta/.test(e.message)?"This page runs plain scripts, without `import` and `export`. The command line tool runs modules.":/:\s*(string|number|boolean|any|void)\b|^\s*(interface|enum)\s+\w+|^\s*type\s+\w+\s*=/m.test(t)?`${e.message}, line ${e.line}. This looks like TypeScript, which only the command line tool can run.`:`${e.message}${e.line?`, line ${e.line}`:""}`}async function Pe(){let e=++_,t=y;x.id==="yours"&&(x={...x,kind:Je(t)});let o=await Xe();if(e!==_)return;let n=document.createElement("iframe");n.setAttribute("sandbox","allow-scripts"),n.title="What the program made";let a=new URL(".",location.href).href;n.srcdoc=`<!doctype html><meta charset="utf-8"><style>@font-face{font-family:'Rec Code';src:url(${a}fonts/recursive-code.woff2) format('woff2');font-weight:300 800}${x.kind==="html"?"":Ue}${_e}</style><body><script>${o}<\/script><script>document.querySelectorAll('script').forEach(s => s.remove()); Because.serveFrame(window)<\/script>`;let s=x.size||[640,420];n.style.aspectRatio=x.kind==="text"?"auto":`${s[0]} / ${s[1]}`,x.kind==="text"?n.style.height="420px":n.style.maxWidth=`calc(46vh * ${(s[0]/s[1]).toFixed(4)})`;let r=E;r&&(n.style.position="absolute",n.style.visibility="hidden");let c=new Promise(u=>{n.onready=u});Ke.set(n,c);let m={frame:r,calls:J};if(be.append(n),E=n,J=new Map,await c,e!==_){n.remove();return}let p=setTimeout(()=>{e===_&&xe("Still busy \u2026")},700),h=await b("start",{code:t,kind:x.kind==="html"?"html":"js",name:x.file,size:s,base:a});if(clearTimeout(p),e!==_){n.remove();return}if(!h.ok){n.remove(),E=m.frame,J=m.calls,xe(Ve(h.bad,t),!0,h.bad.line);return}B=h.main,r&&r.remove(),n.style.position="",n.style.visibility="",A=h.busy,Y=!1,g=null,I=[],ie=!1,se(),xe(""),D(),A||(i("scrub").max=1e3,i("scrub").value=1e3,i("timelabel").textContent="Rewind"),i("scrub").disabled=!h.canvas,i("step").disabled=!h.canvas||!h.busy,i("play").disabled=!h.busy,setTimeout(()=>{e===_&&b("coverage",B).then(Ze)},h.busy?900:0)}var Ke=new Map,Ge={ready(){E.onready()},size({h:e}){x.kind==="text"&&(E.style.height=`${e}px`)},held(){A=!1,D()},hover(e){if(W=e,!e.light){H();return}N(e.light),S(e,e.light),ge(e.light,260)},move(e){W={...W,...e},P&&S(W,P)},leave(e){A=e.playing,D(),g?(N(g.light),S(null)):H()},drop(){g=null,I=[],se(),H()},escape(){Y?ve(!1):b("drop")},crash(){},async pick(e){if(!e.light.length){let t=e.steps.find(o=>o.file===B);t&&(e.light=[{file:B,start:t.start,end:t.end,w:1}])}g=e,A=!1,D(),N(e.light),S(e,e.light),ge(e.light,0),Ne(e.questions,e.key,e.steps),i("story").getBoundingClientRect().top+150>innerHeight&&scrollTo({top:scrollY+i("board").getBoundingClientRect().top-10,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})}},W=null,Qe=/\b(?:async|await|break|case|catch|class|const|continue|default|delete|do|else|export|extends|finally|for|from|function|get|if|import|in|instanceof|let|new|of|return|set|static|super|switch|this|throw|try|typeof|var|void|while|with|yield|null|true|false|undefined|NaN)\b/,me=new RegExp(`(//[^\\n]*|/\\*[^]*?\\*/|<!--[^]*?-->)|('(?:[^'\\\\\\n]|\\\\[^])*'|"(?:[^"\\\\\\n]|\\\\[^])*"|\`(?:[^\`\\\\]|\\\\[^])*\`)|(\\b\\d[\\w.]*)|(${Qe.source})`,"g"),Z=e=>e.replace(/[&<>]/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;"})[t]);function We(){Le.innerHTML=Z(y).length>2e5?Z(y):(()=>{let e="",t=0,o;for(me.lastIndex=0;o=me.exec(y);)e+=Z(y.slice(t,o.index))+`<span class="${o[1]?"c":o[2]?"s":o[3]?"n":"k"}">${Z(o[0])}</span>`,t=me.lastIndex;return e+Z(y.slice(t))})()+`
`,k=[0];for(let e=y.indexOf(`
`);e>=0;e=y.indexOf(`
`,e+1))k.push(e+1);V.innerHTML=k.map((e,t)=>`<button type="button" tabindex="-1" data-line="${t+1}" title="What did line ${t+1} do?">${t+1}</button>`).join("")}function Ze(e){if(e){V.querySelectorAll(".never").forEach(t=>{t.className="",t.title=`What did line ${t.dataset.line} do?`});for(let[t,o]of e)for(let n=z(t);n<=z(Math.max(t,o-1));n++){let a=V.children[n],s=k[n]+ne(n).search(/\S/);a&&ne(n).trim()&&s>=t&&s<o&&(a.className="never",a.title=`Line ${n+1} has not run. Why not?`)}}}var z=e=>{let t=0,o=k.length-1;for(;t<o;){let n=t+o+1>>1;k[n]<=e?t=n:o=n-1}return t};function et(e){y=e,R.value=e,We(),H()}var P=null;function N(e){P=e,document.body.classList.add("asking");let t=document.createDocumentFragment(),o=Math.max(...e.map(a=>a.w),0),n=new Set;for(let a of e){if(a.file!==B||a.end<=a.start)continue;a.w>=o-.001&&n.add(z(a.start));let s=a.start;for(let r=z(s);s<a.end&&r<k.length;r++){let c=Math.min(a.end,r+1<k.length?k[r+1]-1:y.length);if(c>s){let m=document.createElement("span");m.textContent=y.slice(s,c),m.style.left=`${(s-k[r])*te}px`,m.style.top=`${r*K}px`,m.style.opacity=Math.max(.3,Math.min(1,a.w**2.2)).toFixed(2),a.w>.9&&(m.className="bright"),t.append(m)}if(s=c+1,r-z(a.start)>30)break}}for(let a of n){let s=document.createElement("span");s.className="line",s.style.left="-8px",s.style.top=`${a*K}px`,s.style.width=`${(ne(a).length+2)*te}px`,t.prepend(s)}Re.replaceChildren(t)}var ne=e=>y.slice(k[e],e+1<k.length?k[e+1]-1:y.length);function H(){P=null,document.body.classList.remove("asking"),Re.replaceChildren(),S(null)}var Ee=0;function ge(e,t){clearTimeout(Ee);let o=e.filter(a=>a.file===B).sort((a,s)=>s.w-a.w)[0];if(!o)return;let n=()=>{let a=He+z(o.start)*K,s=O.clientHeight;if(a>O.scrollTop+40&&a<O.scrollTop+s-60)return;O.classList.add("glide"),O.scrollTo({top:Math.max(0,a-s*.4),left:0});let r=0,c=()=>{P&&W&&S(g&&!oe?null:W,P),r++<40?requestAnimationFrame(c):O.classList.remove("glide")};c()};t?Ee=setTimeout(n,t):n()}var oe=!1;be.addEventListener("pointerenter",()=>{oe=!0});be.addEventListener("pointerleave",()=>{oe=!1});var tt=(e,t)=>t-12+(e-t)*.3;function S(e,t,o){let n=i("lines");if(!e&&!o){n.replaceChildren();return}let a,s;if(o)a=o.x,s=o.y;else{let l=E.getBoundingClientRect(),f=e.edge||e;a=l.left+f.x,s=l.top+f.y}let r=O.getBoundingClientRect(),c=i("sheet").getBoundingClientRect(),m=[],p=new Set;for(let l of t.filter(f=>f.file===B).sort((f,w)=>w.w-f.w)){let f=z(l.start);if(p.has(f))continue;p.add(f);let w=c.left+De+ne(f).trimEnd().length*te+6,L=c.top+He+f*K+K/2;if(!(L<r.top+4||L>r.bottom-4)&&(m.push({x:Math.min(w,r.right-6),y:L,w:l.w}),m.length>=5))break}let h="http://www.w3.org/2000/svg",u=[];if(m.forEach((l,f)=>{let w=document.createElementNS(h,"path"),L=matchMedia("(max-width: 900px)").matches,$=(a-l.x)*.45,q=r.right+16,G=i("stage").getBoundingClientRect().bottom,C=!o&&l.y>G&&tt(l.y,G);w.setAttribute("d",L?`M${a} ${s} C${a} ${(s+l.y)/2} ${l.x} ${(s+l.y)/2} ${l.x} ${l.y}`:C?`M${a} ${s} C${a-(a-q)*.5} ${s} ${q} ${s+(C-s)*.35} ${q} ${C} S${Math.min(q,l.x+(q-l.x)*.9)} ${l.y} ${l.x} ${l.y}`:`M${a} ${s} C${a-$} ${s} ${l.x+$} ${l.y} ${l.x} ${l.y}`),w.setAttribute("stroke-width",f===0?2.6:1.7),w.setAttribute("opacity",f===0?1:(.75*l.w).toFixed(2)),u.push(w)}),m.length){let l=document.createElementNS(h,"circle");l.setAttribute("cx",a),l.setAttribute("cy",s),l.setAttribute("r",4),u.push(l)}n.replaceChildren(...u)}var X=null,ye=0;R.addEventListener("pointermove",e=>{if(e.buttons)return;let t=R.getBoundingClientRect(),o=Math.floor((e.clientY-t.top)/K),n=Math.floor((e.clientX-t.left)/te),a=o>=0&&o<k.length&&n>=0&&n<ne(o).length?k[o]+n:null,s=a===null||/\s/.test(y[a])?null:a;s!==X&&(X=s,clearTimeout(ye),ye=setTimeout(async()=>{if(X===null||document.activeElement===R&&fe){b("unreach"),g?N(g.light):H();return}let r=X,c=await b("reach",B,r);if(r===X){if(!c){g?N(g.light):H();return}N([{file:B,start:c.node.start,end:c.node.end,w:1}]),S(null),g||ae(nt(c))}},40))});R.addEventListener("pointerleave",()=>{X=null,clearTimeout(ye),b("unreach"),g?N(g.light):(H(),ae())});function nt(e){let t=e.layers,o=[];t&&o.push(`${t} ${t===1?"shape":"shapes"} in the picture`),e.prints&&o.push(`${e.prints} printed ${e.prints===1?"line":"lines"}`);let n=y.slice(e.node.start,e.node.end).split(`
`)[0].slice(0,40);return o.length?e.how==="inside"?`\`${n}\` made ${o.join(" and ")}.`:`\`${n}\` had a part in ${o.join(" and ")}.`:`\`${n}\` has not reached anything you can see.`}V.addEventListener("click",async e=>{let t=e.target.closest("button");if(!t)return;let o=await b("line",B,+t.dataset.line);o&&(g={light:ot(o.steps),questions:[],key:null},N(g.light),S(null),we(o.steps,o.title))});function ae(e){i("hint").innerHTML=de(e||x.hint),i("hint").hidden=!1}function se(){i("questions").replaceChildren(),i("story").replaceChildren(),ae()}function Ne(e,t,o){i("hint").hidden=!0,i("questions").replaceChildren(...e.map(n=>{let a=document.createElement("button");return a.type="button",a.textContent=n.q,a.setAttribute("aria-pressed",n.key===t),a.onclick=async()=>{Ne(e,n.key,await b("answer",n.key))},a})),we(o)}var ot=e=>{let t=e[0];return t&&t.start!==void 0?[{file:t.file,start:t.start,end:Math.min(t.end,t.start+200),w:1}]:[]};function we(e,t){I=e||[],i("hint").hidden=!t,t&&(i("hint").textContent=t,i("questions").replaceChildren()),i("story").replaceChildren(...I.map((o,n)=>Me(I,n,{doc:document,source:()=>y,follow:st,columns:()=>Math.floor((i("right").clientWidth-26-24)/it()),enter:(a,s)=>{N([{file:a.file,start:a.start,end:a.end,w:1},...a.marks.map(r=>({file:a.file,start:r.start,end:r.end,w:.95}))]),ge(P,0),at(s,a)},leave:()=>{g&&N(g.light),S(null)}})))}function at(e,t){let o=e.getBoundingClientRect();requestAnimationFrame(()=>S(null,[{file:t.file,start:t.start,end:t.end,w:1}],{x:o.left+9,y:o.top+14}))}async function st(e,t){if(!t)return;let o=await b("story",t);I[e].followed=t,we([...I.slice(0,e+1),...o])}var he=0;function it(){if(he)return he;let e=document.createElement("span");return e.style.cssText="font:14px var(--mono);position:absolute;visibility:hidden;white-space:pre",e.textContent="x".repeat(100),document.body.append(e),he=e.getBoundingClientRect().width/100,e.remove(),he||8.4}function D(){i("play").textContent=A?"Pause":"Play",i("use").setAttribute("aria-pressed",Y),i("use").textContent=Y?"Back to asking":"Use the program",A&&(ie=!1,i("scrub").max=1e3,i("scrub").value=1e3,i("timelabel").textContent="Rewind")}i("play").onclick=()=>{A?(A=!1,b("pause"),ke()):(A=!0,g=null,se(),H(),b("play")),D()};i("step").onclick=async()=>{A=!1,D(),await b("step"),ie=!1,i("scrub").value=i("scrub").max,i("timelabel").textContent="Rewind",ke()};i("use").onclick=()=>ve(!Y);function ve(e){Y=e,g=null,se(),H(),b("mode",e?"use":"ask"),e&&(A=!0,E.focus(),ae(x.use||"The pointer and the keys belong to the program now. Press Escape to ask again.")),D()}var Be="pictures",ie=!1,ee=null;function ke(){return ee||(ee=b("moments").then(e=>{if(ee=null,!e||!e.n)return;let t=+i("scrub").value/Math.max(1,+i("scrub").max);Be=e.how,ie=!0,i("scrub").max=e.n-1,i("scrub").value=Math.round(t*(e.n-1))}),ee)}i("scrub").addEventListener("input",async()=>{ie||(A=!1,i("play").textContent="Play",await b("pause"),await ke());let e=+i("scrub").value;g=null,se(),H(),i("timelabel").textContent=`${Be==="strokes"?"stroke":"picture"} ${e+1}`,b("seek",e)});function xe(e,t,o){Ce.textContent=e,Ce.className=t?"bad":"",i("stage").classList.toggle("stale",!!t),V.querySelectorAll(".bad").forEach(n=>n.classList.remove("bad")),o&&V.children[o-1]?.classList.add("bad")}var fe=!1,Ae=0,$e=!1;R.addEventListener("input",()=>{fe=!0,$e=!0,y=R.value,We(),H(),clearTimeout(Ae),Ae=setTimeout(()=>{fe=!1,x={...x,name:x.name},ct(),Pe()},500)});R.addEventListener("keydown",e=>{e.key==="Tab"&&!e.shiftKey&&$e&&(e.preventDefault(),document.execCommand("insertText",!1,"  ")),e.key==="Escape"&&R.blur()});R.addEventListener("focus",()=>{fe=!1,$e=!1});addEventListener("scroll",()=>{P&&W&&oe?S(W,P):S(null)},{passive:!0});O.addEventListener("scroll",()=>{P&&W&&oe&&S(W,P)});addEventListener("resize",Oe);addEventListener("keydown",e=>{e.key==="Escape"&&document.activeElement!==R&&(Y?ve(!1):b("drop"))});function Oe(){let e=document.createElement("span");e.textContent="x".repeat(200),e.style.cssText="position:absolute;visibility:hidden",Le.append(e),te=e.getBoundingClientRect().width/200,e.remove()}async function lt(e){let t=new Response(new Blob([e]).stream().pipeThrough(new CompressionStream("deflate-raw"))),o=new Uint8Array(await t.arrayBuffer()),n="";for(let a of o)n+=String.fromCharCode(a);return btoa(n).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}async function rt(e){let t=Uint8Array.from(atob(e.replace(/-/g,"+").replace(/_/g,"/")),o=>o.charCodeAt(0));return new Response(new Blob([t]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()}async function ct(){let e=F.find(t=>t.id===x.id&&t.code===y);history.replaceState(null,"",e?`#${x.id}`:`#${x.id}:${await lt(y)}`)}function dt(){i("tabs").replaceChildren(...F.map(e=>{let t=document.createElement("button");return t.type="button",t.textContent=e.name,e.id===x.id&&t.setAttribute("aria-current","true"),t.onclick=()=>{Te(e,e.code),history.replaceState(null,"",`#${e.id}`)},t}))}function Te(e,t){x=e,dt(),et(t),O.scrollTo(0,0),ae(),i("questions").replaceChildren(),i("story").replaceChildren(),E&&e.kind,Pe()}document.querySelectorAll(".term").forEach(e=>{e.innerHTML=window.TERMS?.[e.id]||e.innerHTML});async function qe(){let[e,t]=decodeURIComponent(location.hash.slice(1)).split(":"),o=F.find(a=>a.id===e)||F[0],n=o.code;if(t)try{n=await rt(t)}catch{}Te(o,n)}await document.fonts.ready.catch(()=>{});try{await document.fonts.load('14px "Rec Code"')}catch{}await qe();addEventListener("hashchange",qe);Oe();addEventListener("drop",async e=>{e.preventDefault();let t=e.dataTransfer?.files[0];if(t){let o=await t.text();Te({...F.at(-1),kind:/\.html?$/i.test(t.name)?"html":F.at(-1).kind,file:t.name},o)}});addEventListener("dragover",e=>e.preventDefault());window.because={call:b,get frame(){return E},get story(){return I}};

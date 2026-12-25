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
`}];var l=e=>document.getElementById(e),P=l("code"),$e=l("base"),Ee=l("lit"),T=l("edit"),J=l("gutter"),ue=l("stage"),ge=l("status"),_=21,Me=12,We=58,K=8.7,y=null,u="",h=[0],$=null,X=new Map,qe=0,ne=0,E=!0,z=!1,p=null,W=[];function x(e,...t){if(!$)return Promise.resolve(null);let n=++qe;return $.contentWindow.postMessage({call:n,m:e,a:t},"*"),new Promise((o,a)=>X.set(n,{yes:o,no:a}))}addEventListener("message",e=>{if(!$||e.source!==$.contentWindow)return;let t=e.data;if(t.ret!==void 0){let o=X.get(t.ret);X.delete(t.ret),t.error?(console.error(t.error),o.no(new Error(t.error))):o.yes(t.v);return}let n=je[t.ev];n&&n(t)});var be=`html{background:#fdfcf8}body{margin:0}canvas{display:block;max-width:100%;height:auto;width:100%}
.because-console{font:16px/1.6 'Rec Code',ui-monospace,Menlo,Consolas,monospace;color:#23302d;background:#fdfcf8;padding:20px 26px;white-space:pre-wrap;overflow-wrap:anywhere;font-variant-ligatures:none;max-height:460px;overflow:auto}
canvas~.because-console{border-top:1px solid #ddd8ca;max-height:150px;padding:10px 20px;font-size:14px}
.because-line{min-height:1.6em}.because-line .odd{color:#c92a2a}.because-line.crash{color:#c92a2a;font-weight:700}.because-line.warn{color:#935d00}.because-line.error{color:#c92a2a}
.because-lit{background:#ffe89a}`;async function Ce(){let e=++ne,t=u,n=document.createElement("iframe");n.setAttribute("sandbox","allow-scripts"),n.title="What the program made";let o=new URL(".",location.href).href;n.srcdoc=`<!doctype html><meta charset="utf-8"><style>@font-face{font-family:'Rec Code';src:url(${o}fonts/recursive-code.woff2) format('woff2');font-weight:300 800}${y.kind==="html"?be.replace("html{background:#fdfcf8}",""):be}</style><body><script src="${o}because.js"><\/script><script>Because.serveFrame(window)<\/script>`;let a=y.size||[640,420];n.style.aspectRatio=y.kind==="text"?"auto":`${a[0]} / ${a[1]}`,y.kind==="text"&&(n.style.height="420px");let s=$;s&&(n.style.position="absolute",n.style.visibility="hidden");let i=new Promise(m=>{n.onready=m});Be.set(n,i);let d={frame:s,calls:X};if(ue.append(n),$=n,X=new Map,await i,e!==ne){n.remove();return}let f=await x("start",{code:t,kind:y.kind==="html"?"html":"js",name:y.file,size:a});if(e!==ne){n.remove();return}if(!f.ok){n.remove(),$=d.frame,X=d.calls,he(`${f.bad.message}${f.bad.line?`, line ${f.bad.line}`:""}`,!0,f.bad.line);return}s&&s.remove(),n.style.position="",n.style.visibility="",E=!0,z=!1,p=null,W=[],Z(),he(""),I(),l("step").disabled=l("scrub").disabled=!f.canvas,l("play").disabled=!f.busy,setTimeout(()=>{e===ne&&x("coverage",0).then(Oe)},f.busy?900:0)}var Be=new Map,je={ready(){$.onready()},size({h:e}){y.kind==="text"&&($.style.height=`${e}px`)},held(){E=!1,I()},hover(e){if(H=e,!e.light){S();return}N(e.light),k(e,e.light),re(e.light,260)},move(e){H={...H,...e},L&&k(H,L)},leave(e){E=e.playing,I(),p?(N(p.light),k(null)):S()},drop(){p=null,W=[],Z(),S()},escape(){z?me(!1):x("drop")},crash({message:e,index:t}){he(e,!0)},async pick(e){p=e,E=!1,I(),N(e.light),k(e,e.light),re(e.light,0),Se(e.questions,e.key,e.steps)}},H=null,Ie=/\b(?:async|await|break|case|catch|class|const|continue|default|delete|do|else|export|extends|finally|for|from|function|get|if|import|in|instanceof|let|new|of|return|set|static|super|switch|this|throw|try|typeof|var|void|while|with|yield|null|true|false|undefined|NaN)\b/,ie=new RegExp(`(//[^\\n]*|/\\*[^]*?\\*/|<!--[^]*?-->)|('(?:[^'\\\\\\n]|\\\\[^])*'|"(?:[^"\\\\\\n]|\\\\[^])*"|\`(?:[^\`\\\\]|\\\\[^])*\`)|(\\b\\d[\\w.]*)|(${Ie.source})`,"g"),Y=e=>e.replace(/[&<>]/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;"})[t]);function Te(){$e.innerHTML=Y(u).length>2e5?Y(u):(()=>{let e="",t=0,n;for(ie.lastIndex=0;n=ie.exec(u);)e+=Y(u.slice(t,n.index))+`<span class="${n[1]?"c":n[2]?"s":n[3]?"n":"k"}">${Y(n[0])}</span>`,t=ie.lastIndex;return e+Y(u.slice(t))})()+`
`,h=[0];for(let e=u.indexOf(`
`);e>=0;e=u.indexOf(`
`,e+1))h.push(e+1);J.innerHTML=h.map((e,t)=>`<button type="button" tabindex="-1" data-line="${t+1}" title="What did line ${t+1} do?">${t+1}</button>`).join("")}function Oe(e){if(e){J.querySelectorAll(".never").forEach(t=>{t.className="",t.title=`What did line ${t.dataset.line} do?`});for(let[t,n]of e)for(let o=R(t);o<=R(Math.max(t,n-1));o++){let a=J.children[o];a&&u.slice(h[o],h[o+1]).trim()&&(a.className="never",a.title=`Line ${o+1} has not run. Why not?`)}}}var R=e=>{let t=0,n=h.length-1;for(;t<n;){let o=t+n+1>>1;h[o]<=e?t=o:n=o-1}return t};function Fe(e){u=e,T.value=e,Te(),S()}var L=null;function N(e){L=e,document.body.classList.add("asking");let t=document.createDocumentFragment(),n=Math.max(...e.map(a=>a.w),0),o=new Set;for(let a of e){if(a.file!==0||a.end<=a.start)continue;a.w>=n-.001&&o.add(R(a.start));let s=a.start;for(let i=R(s);s<a.end&&i<h.length;i++){let d=Math.min(a.end,i+1<h.length?h[i+1]-1:u.length);if(d>s){let f=document.createElement("span");f.textContent=u.slice(s,d),f.style.left=`${(s-h[i])*K}px`,f.style.top=`${i*_}px`,f.style.opacity=Math.max(.3,Math.min(1,a.w**2.2)).toFixed(2),a.w>.9&&(f.className="bright"),t.append(f)}if(s=d+1,i-R(a.start)>30)break}}for(let a of o){let s=document.createElement("span");s.className="line",s.style.left="-8px",s.style.top=`${a*_}px`,s.style.width=`${(G(a).length+2)*K}px`,t.prepend(s)}Ee.replaceChildren(t)}var G=e=>u.slice(h[e],e+1<h.length?h[e+1]-1:u.length);function S(){L=null,document.body.classList.remove("asking"),Ee.replaceChildren(),k(null)}var we=0;function re(e,t){clearTimeout(we);let n=e.filter(a=>a.file===0).sort((a,s)=>s.w-a.w)[0];if(!n)return;let o=()=>{let a=Me+R(n.start)*_,s=P.clientHeight;if(a>P.scrollTop+40&&a<P.scrollTop+s-60)return;P.classList.add("glide"),P.scrollTo({top:Math.max(0,a-s*.4),left:0});let i=0,d=()=>{L&&H&&k(p&&!V?null:H,L),i++<40?requestAnimationFrame(d):P.classList.remove("glide")};d()};t?we=setTimeout(o,t):o()}var V=!1;ue.addEventListener("pointerenter",()=>{V=!0});ue.addEventListener("pointerleave",()=>{V=!1});function k(e,t,n){let o=l("lines");if(!e&&!n){o.replaceChildren();return}let a,s;if(n)a=n.x,s=n.y;else{let r=$.getBoundingClientRect();a=r.left+e.x,s=r.top+e.y}let i=P.getBoundingClientRect(),d=l("sheet").getBoundingClientRect(),f=[],m=new Set;for(let r of t.filter(g=>g.file===0).sort((g,M)=>M.w-g.w)){let g=R(r.start);if(m.has(g))continue;m.add(g);let M=d.left+We+(Math.min(r.end,h[g]+G(g).length)-h[g])*K+3,C=d.top+Me+g*_+_/2;if(!(C<i.top+4||C>i.bottom-4)&&(f.push({x:Math.min(M,i.right-6),y:C,w:r.w}),f.length>=5))break}let q="http://www.w3.org/2000/svg",A=[];if(f.forEach((r,g)=>{let M=document.createElementNS(q,"path"),C=matchMedia("(max-width: 900px)").matches,B=(a-r.x)*.45;M.setAttribute("d",C?`M${a} ${s} C${a} ${(s+r.y)/2} ${r.x} ${(s+r.y)/2} ${r.x} ${r.y}`:`M${a} ${s} C${a-B} ${s} ${r.x+B} ${r.y} ${r.x} ${r.y}`),M.setAttribute("stroke-width",g===0?2.6:1.7),M.setAttribute("opacity",g===0?1:(.75*r.w).toFixed(2)),A.push(M)}),f.length){let r=document.createElementNS(q,"circle");r.setAttribute("cx",a),r.setAttribute("cy",s),r.setAttribute("r",4),A.push(r)}o.replaceChildren(...A)}var U=null,ce=0;T.addEventListener("pointermove",e=>{if(e.buttons)return;let t=T.getBoundingClientRect(),n=Math.floor((e.clientY-t.top)/_),o=Math.floor((e.clientX-t.left)/K),a=n>=0&&n<h.length&&o>=0&&o<G(n).length?h[n]+o:null,s=a===null||/\s/.test(u[a])?null:a;s!==U&&(U=s,clearTimeout(ce),ce=setTimeout(async()=>{if(U===null||document.activeElement===T&&se){x("unreach"),p?N(p.light):S();return}let i=U,d=await x("reach",0,i);if(i===U){if(!d){p?N(p.light):S();return}N([{file:0,start:d.node.start,end:d.node.end,w:1}]),k(null),p||Q(ze(d))}},40))});T.addEventListener("pointerleave",()=>{U=null,clearTimeout(ce),x("unreach"),p?N(p.light):(S(),Q())});function ze(e){let t=e.layers,n=[];t&&n.push(`${t} ${t===1?"shape":"shapes"} in the picture`),e.prints&&n.push(`${e.prints} printed ${e.prints===1?"line":"lines"}`);let o=u.slice(e.node.start,e.node.end).split(`
`)[0].slice(0,40);return n.length?e.how==="inside"?`\`${o}\` made ${n.join(" and ")}.`:`\`${o}\` had a part in ${n.join(" and ")}.`:`\`${o}\` has not reached anything you can see.`}J.addEventListener("click",async e=>{let t=e.target.closest("button");if(!t)return;let n=await x("line",0,+t.dataset.line);n&&(p={light:De(n.steps),questions:[],key:null},N(p.light),k(null),pe(n.steps,n.title))});var de=e=>Y(e).replace(/`([^`]+)`/g,"<code>$1</code>");function Q(e){l("hint").innerHTML=de(e||y.hint),l("hint").hidden=!1}function Z(){l("questions").replaceChildren(),l("story").replaceChildren(),Q()}function Se(e,t,n){l("hint").hidden=!0,l("questions").replaceChildren(...e.map(o=>{let a=document.createElement("button");return a.type="button",a.textContent=o.q,a.setAttribute("aria-pressed",o.key===t),a.onclick=async()=>{Se(e,o.key,await x("answer",o.key))},a})),pe(n)}var De=e=>{let t=e[0];return t&&t.start!==void 0?[{file:t.file,start:t.start,end:Math.min(t.end,t.start+200),w:1}]:[]};function pe(e,t){W=e||[],l("hint").hidden=!t,t&&(l("hint").textContent=t,l("questions").replaceChildren()),l("story").replaceChildren(...W.map(Ue))}var Ye=new Set(["literal","object","outside","empty","function","lost"]);function Ue(e,t){let n=document.createElement("li");n.className=`stepx${Ye.has(e.kind)&&t===W.length-1?" end":""}${e.kind==="missing"||e.kind==="error"||e.kind==="not"?" wrong":""}`;let o=document.createElement("h3");if(o.innerHTML=de(e.title),n.append(o),e.file!==null){let a=document.createElement("p");a.className="where",a.textContent=`line ${e.line}${e.when?", "+e.when:""}`,n.append(a);let s=W[t-1];if(!(s&&s.from===e.from&&s.to===e.to&&s.file===e.file&&e.marks.every(i=>i.literal||s.marks.some(d=>d.start===i.start)))){let i=Je(e,t);i&&n.append(i)}n.addEventListener("pointerenter",()=>{N([{file:e.file,start:e.start,end:e.end,w:1},...e.marks.map(i=>({file:e.file,start:i.start,end:i.end,w:.95}))]),re(L,0),Xe(n,e)}),n.addEventListener("pointerleave",()=>{p&&N(p.light),k(null)})}if(e.pieces&&e.pieces.length>1){let a=document.createElement("div");a.className="pieces",a.append(...e.pieces.map(s=>{let i=document.createElement("button");return i.type="button",i.textContent=s.text,i.onclick=()=>Le(t,s.id),i})),n.append(a)}if(e.note){let a=document.createElement("p");a.className="note",a.innerHTML=de(e.note),n.append(a)}if(e.more)for(let a of e.more){let s=document.createElement("p");s.className="where",s.textContent=a.text,n.append(s)}return n}function Xe(e,t){let n=e.getBoundingClientRect();requestAnimationFrame(()=>k(null,[{file:t.file,start:t.start,end:t.end,w:1}],{x:n.left+9,y:n.top+14}))}async function Le(e,t){if(!t)return;let n=await x("story",t);W[e].followed=t,pe([...W.slice(0,e+1),...n])}function Je(e,t){let n=u,o=e.marks.filter(m=>!m.literal||e.marks.length===1),a=o.length?o:[{start:e.start,end:e.end,text:"",none:!0}],s=[...new Set([R(e.start),...a.map(m=>R(m.start))])].sort((m,q)=>m-q).slice(0,4),i=document.createElement("div");i.className="ex";let d=Math.min(...s.map(m=>/^\s*/.exec(G(m))[0].length)),f=Math.max(28,Math.floor((l("right").clientWidth-26-24)/_e()));for(let m of s){let q=G(m),A=a.filter(c=>R(c.start)===m).map(c=>({...c,a:c.start-h[m],b:Math.min(q.length,Math.max(c.start-h[m]+1,c.end-h[m]))})).sort((c,w)=>c.a-w.a||w.b-c.b),r=d,g=A.length?A[0].a:d,M=A.length?Math.max(...A.map(c=>Math.max(c.a+c.text.length,Math.min(c.b,c.a+30)))):q.length;M-d>f&&(r=Math.max(d,Math.min(g-2,M-f)));let C=q.slice(r,r+f),B=document.createElement("div");B.className="src";let D=new Array(C.length).fill(null);for(let c of A)for(let w=c.a;w<c.b;w++)w-r>=0&&w-r<C.length&&(D[w-r]=c);let j=0;for(;j<C.length;){let c=j;for(;c<C.length&&D[c]===D[j];)c++;let w=C.slice(j,c);if(D[j]){let O=document.createElement("u");O.textContent=w,O.className=D[j].odd?"odd":D[j].none?"plain":"",B.append(O)}else B.append(w);j=c}r>d&&B.prepend(""),i.append(B);let ee=A.filter(c=>c.text);for(;ee.length;){let c=[],w=[];for(let v=ee.length-1;v>=0;v--){let b=ee[v],le=c.length?c[0].a:1/0,te=b.text.length+(b.color?2:0);b.a+te+1<le||!c.length?c.unshift(b):w.unshift(b)}let O=document.createElement("div");O.className="vals";for(let v of c){let b=document.createElement("button");b.type="button";let le=Math.max(0,Math.min(v.a-r,f-v.text.length));if(b.style.left=`${le}ch`,v.color){let te=document.createElement("i");te.style.background=v.color,b.append(te)}b.append(v.text),b.className=`${v.odd?"odd ":""}${e.followed===v.id&&v.id?"on":""}`,v.id?(b.title="Where did this come from?",b.onclick=()=>Le(t,v.id)):b.disabled=!0,O.append(b)}i.append(O),ee=w}}return i}var ae=0;function _e(){if(ae)return ae;let e=document.createElement("span");return e.style.cssText="font:14px var(--mono);position:absolute;visibility:hidden;white-space:pre",e.textContent="x".repeat(100),document.body.append(e),ae=e.getBoundingClientRect().width/100,e.remove(),ae||8.4}function I(){l("play").textContent=E?"Pause":"Play",l("use").setAttribute("aria-pressed",z),l("use").textContent=z?"Back to asking":"Use the program",E&&(l("scrub").max=1,l("scrub").value=1,l("timelabel").textContent="Rewind")}l("play").onclick=()=>{E?(E=!1,x("pause"),xe()):(E=!0,p=null,Z(),S(),x("play")),I()};l("step").onclick=async()=>{E=!1,I(),await x("step"),xe()};l("use").onclick=()=>me(!z);function me(e){z=e,p=null,Z(),S(),x("mode",e?"use":"ask"),e&&(E=!0,$.focus(),Q(y.use||"The pointer and the keys belong to the program now. Press Escape to ask again.")),I()}var Ae="pictures",fe=0;async function xe(){let e=await x("moments");!e||!e.n||(fe=e.n,Ae=e.how,l("scrub").max=e.n-1,l("scrub").value=e.n-1)}var oe=null;l("scrub").addEventListener("pointerdown",()=>{He()});l("scrub").addEventListener("keydown",()=>{He()});function He(){if(!E&&fe)return;let e=+l("scrub").value/Math.max(1,+l("scrub").max);E=!1,I(),x("pause"),oe=xe().then(()=>{oe=null,l("scrub").value=Math.round(e*(fe-1))})}l("scrub").addEventListener("input",async()=>{oe&&await oe;let e=+l("scrub").value;p=null,Z(),S(),l("timelabel").textContent=`${Ae==="strokes"?"stroke":"picture"} ${e+1}`,x("seek",e)});function he(e,t,n){ge.textContent=e,ge.className=t?"bad":"",J.querySelectorAll(".bad").forEach(o=>o.classList.remove("bad")),n&&J.children[n-1]?.classList.add("bad")}var se=!1,ve=0;T.addEventListener("input",()=>{se=!0,u=T.value,Te(),S(),clearTimeout(ve),ve=setTimeout(()=>{se=!1,y={...y,name:y.name},Ve(),Ce()},500)});T.addEventListener("keydown",e=>{e.key==="Tab"&&!e.shiftKey&&(e.preventDefault(),document.execCommand("insertText",!1,"  ")),e.key==="Escape"&&T.blur()});T.addEventListener("focus",()=>{se=!1});addEventListener("scroll",()=>{L&&H&&V?k(H,L):k(null)},{passive:!0});P.addEventListener("scroll",()=>{L&&H&&V&&k(H,L)});addEventListener("resize",Re);addEventListener("keydown",e=>{e.key==="Escape"&&document.activeElement!==T&&(z?me(!1):x("drop"))});function Re(){let e=document.createElement("span");e.textContent="x".repeat(200),e.style.cssText="position:absolute;visibility:hidden",$e.append(e),K=e.getBoundingClientRect().width/200,e.remove()}async function Ke(e){let t=new Response(new Blob([e]).stream().pipeThrough(new CompressionStream("deflate-raw"))),n=new Uint8Array(await t.arrayBuffer()),o="";for(let a of n)o+=String.fromCharCode(a);return btoa(o).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}async function Ge(e){let t=Uint8Array.from(atob(e.replace(/-/g,"+").replace(/_/g,"/")),n=>n.charCodeAt(0));return new Response(new Blob([t]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()}async function Ve(){let e=F.find(t=>t.id===y.id&&t.code===u);history.replaceState(null,"",e?`#${y.id}`:`#${y.id}:${await Ke(u)}`)}function Qe(){l("tabs").replaceChildren(...F.map(e=>{let t=document.createElement("button");return t.type="button",t.textContent=e.name,e.id===y.id&&t.setAttribute("aria-current","true"),t.onclick=()=>{ye(e,e.code),history.replaceState(null,"",`#${e.id}`)},t}))}function ye(e,t){y=e,Qe(),Fe(t),P.scrollTo(0,0),Q(),l("questions").replaceChildren(),l("story").replaceChildren(),$&&e.kind,Ce()}document.querySelectorAll(".term").forEach(e=>{e.innerHTML=window.TERMS?.[e.id]||e.innerHTML});var[Ze,ke]=decodeURIComponent(location.hash.slice(1)).split(":"),Ne=F.find(e=>e.id===Ze)||F[0];await document.fonts.ready.catch(()=>{});try{await document.fonts.load('14px "Rec Code"')}catch{}var Pe=Ne.code;if(ke)try{Pe=await Ge(ke)}catch{}ye(Ne,Pe);Re();addEventListener("drop",async e=>{e.preventDefault();let t=e.dataTransfer?.files[0];if(t){let n=await t.text();ye({...F.at(-1),kind:/\.html?$/i.test(t.name)?"html":F.at(-1).kind,file:t.name},n)}});addEventListener("dragover",e=>e.preventDefault());window.because={call:x,get frame(){return $},get story(){return W}};

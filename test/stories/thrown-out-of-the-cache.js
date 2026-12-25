// because --why "undefined"
const m = new Map();
function put(k, v) { m.set(k, v); if (m.size > 2) m.delete(m.keys().next().value); }
put('a', 1); put('b', 2); put('c', 3);
console.log(m.get('a'));

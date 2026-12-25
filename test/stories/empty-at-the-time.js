// because --why "undefined"
const queue = [];
function peek(i) { return queue[i]; }
const seen = [];
seen.push(peek(2));
queue.push('a');
queue.push('b');
console.log('third is', seen[0]);

// because --why "level low"
let level = 'low';
setTimeout(() => { level = 'high'; }, 1);
console.log(`level ${level}`);

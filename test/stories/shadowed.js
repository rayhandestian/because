// because --why "total 0"
let total = 0;
const add = xs => { let total = 0; for (const x of xs) total += x; };
add([1, 2, 3]);
console.log(`total ${total}`);

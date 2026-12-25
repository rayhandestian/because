// because --why "5"
let stock = 10;
function take(n) { stock -= n; }
take(3);
take(4);
stock = stock * 2;
take(1);
console.log(stock);

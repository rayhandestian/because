// because --why 98
const sold = '31,98,142,89'.split(',');
let most = sold[0];
for (const n of sold) if (n > most) most = n;
console.log(most);

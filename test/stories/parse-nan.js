// because --why NaN
const sizes = ['12px', '3px', 'auto'];
const widest = sizes.map(s => parseInt(s)).reduce((a, b) => Math.max(a, b), 0);
console.log(`widest: ${widest}`);

// because --why "NaN"
const list = [{ w: 1 }, { w: 2 }, {}];
console.log(Math.max(...list.map(x => x.w)));

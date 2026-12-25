// because --why l2
const spec = '10 l2 15'.split(' ');
const report = spec.map(s => s.padStart(4)).join('|');
console.log(report);

// because --why "Kai"
const best = [{ n: 'Kai', p: 4 }, { n: 'Moa', p: 6 }].sort((a, b) => a.p - b.p)[0];
console.log(best.n);

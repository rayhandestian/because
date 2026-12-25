// because
const orders = [{ year: 2024, sum: 3 }, { year: 2025, sum: 4 }];
const thisYear = orders.filter(o => o.year === 2026);
const total = thisYear.map(o => o.sum).reduce((a, b) => a + b);
console.log(total);

// because
const line = 'date=2026-12-25';
const [, year] = line.match(/date: (\d+)/);
console.log(year);

// because --why "NaN"
const age = (born, today) => today.getFullYear() - born.getFullYear();
console.log(age(new Date('31.12.1985'), new Date(2026, 1, 1)));

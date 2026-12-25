// because --why "2.3"
const due = new Date(2024, 0, 31);
due.setMonth(1);
const text = due.getDate() + '.' + (due.getMonth() + 1);
console.log(text);

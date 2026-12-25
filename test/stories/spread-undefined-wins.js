// because --why undefined
const form = { name: 'Ada', city: undefined };
const person = { city: 'London', ...form };
console.log(person.city);

// because --why "2 visits"
const visits = {};
const ann = { id: 1 }, ben = { id: 2 };
for (const who of [ann, ben]) visits[who] = (visits[who] || 0) + 1;
console.log(`${visits[ann]} visits`);

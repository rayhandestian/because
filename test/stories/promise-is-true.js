// because --why "[object"
let sum = 0;
const isOpen = async () => false;
const price = async () => 5;
if (isOpen()) sum += price();
console.log('sum ' + sum);

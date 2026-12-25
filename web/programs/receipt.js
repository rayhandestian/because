// A till that cannot add up.
const basket = [
  { name: 'Lamp', price: 40, quantity: 1 },
  { name: 'Desk', prise: 128.5, quantity: 1 },
  { name: 'Mug', price: 7.5, quantity: 4 },
  { name: 'Poster', price: 12, quantity: 2 },
];
const discounts = { Mug: 0.2, Poster: 0.1 };

function priceOf(item) {
  const discount = discounts[item.name] || 0;
  return item.price * item.quantity * (1 - discount);
}

function money(amount) {
  return amount.toFixed(2).padStart(8);
}

let total = 0;
console.log('CORNER SHOP');
console.log('-'.repeat(24));
for (const item of basket) {
  const price = priceOf(item);
  total += price;
  console.log(`${item.quantity} ${item.name.padEnd(10)}  ${money(price)}`);
}
console.log('-'.repeat(24));
console.log(`Total         ${money(total)}`);

if (total > 1000) {
  console.log('You get a free mug!');
}

// Prints what everybody has to pay. Something is wrong with it.
import fs from 'node:fs';

const FILE = new URL('orders.json', import.meta.url);

function load(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function lineTotal(line) {
  return line.price * line.quantity;
}

function totalOf(order) {
  let total = 0;
  for (const line of order.lines) total += lineTotal(line);
  if (order.discount) total -= total * order.discount.percent / 100;
  return total;
}

for (const order of load(FILE)) {
  console.log(`${order.customer.padEnd(8)} ${totalOf(order).toFixed(2)}`);
}

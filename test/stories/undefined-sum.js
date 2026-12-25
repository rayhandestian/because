// because --why NaN
class Basket {
  constructor() { this.items = []; }
  add(item) { this.items.push(item); return this; }
  total() { return this.items.reduce((sum, i) => sum + i.price * i.count, 0); }
}
const b = new Basket().add({ price: 3, count: 2 }).add({ price: 5 });
console.log(`Total: ${b.total()}`);

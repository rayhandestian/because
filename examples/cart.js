export class Cart {
  items = [];
  add(name, price, quantity = 1) {
    this.items.push({ name, price, quantity });
    return this;
  }
  get total() {
    return this.items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  }
  cheapest() {
    return this.items.map(i => i.price).sort()[0];
  }
}

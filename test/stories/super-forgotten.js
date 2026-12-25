// because --why undefined
class Shape { constructor(name) { this.name = name; } }
class Circle extends Shape { constructor(name, r) { super(); this.r = r; } }
console.log(new Circle('sun', 3).name);

// because
class Counter {
  count = 0;
  up() { this.count++; }
}
const up = new Counter().up;
[1, 2].forEach(up);

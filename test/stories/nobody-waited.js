// because --why "total 0"
const skus = ['a', 'b'];
const price = async s => s.length * 5;
async function sum() {
  let total = 0;
  skus.forEach(async s => { total += await price(s); });
  return total;
}
console.log('total', await sum());

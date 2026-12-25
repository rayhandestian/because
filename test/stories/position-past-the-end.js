// because --why "undefined"
function pick(list, i) {
  return list[i];
}
const months = ['Jan', 'Feb', 'Mar'];
console.log(pick(months, 3));

// because --why "3,4"
const list = [1, 3, 3, 4];
for (let i = 0; i < list.length; i++) {
  if (list[i] % 2) list.splice(i, 1);
}
console.log(list.join());

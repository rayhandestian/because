// because --why "Price 9"
function price(size) {
  let p;
  switch (size) {
    case 'small': p = 3;
    case 'large': p = 9;
  }
  return p;
}
console.log(`Price ${price('small')}`);

// because
function withdraw(account, amount) {
  if (amount > account.balance) throw new RangeError('not enough money');
  account.balance -= amount;
}
const account = { balance: 100 };
withdraw(account, 30);
withdraw(account, 80);

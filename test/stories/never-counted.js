// because --why "0 errors"
const log = ['ok', 'Error: disk', 'ok', 'Error: net'];
let count = 0;
for (const line of log) {
  if (line.startsWith('error')) count++;
}
console.log(`${count} errors`);

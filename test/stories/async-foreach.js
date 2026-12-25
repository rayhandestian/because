// because --why "0 files"
const size = async name => name.length;
const sizes = [];
async function main() {
  ['a.txt', 'bb.txt'].forEach(async name => { sizes.push(await size(name)); });
  console.log(`${sizes.length} files`);
}
main();

// because --why empty
const read = () => { throw new Error('no such file'); };
function load() { try { return read(); } catch { return 'empty'; } }
console.log(load());

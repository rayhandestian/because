// because --why "loading"
const cache = {};
const title = (id) => (cache[id] ? cache[id] : '(loading)');
console.log(title(1));
cache[1] = 'Doc 1';

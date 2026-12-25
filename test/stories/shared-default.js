// because --why "2 tags"
const blank = { tags: [] };
const make = name => Object.assign({ name }, blank);
const a = make('a'), b = make('b');
a.tags.push('red');
b.tags.push('blue');
console.log(`${a.name} has ${a.tags.length} tags`);

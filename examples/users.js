// Greets everybody who is logged in. It crashes.
const sessions = new Map([
  ['a81', { user: 'nora', since: 3 }],
  ['c07', { user: 'tariq', since: 9 }],
]);
const people = { nora: { name: 'Nora' }, Tariq: { name: 'Tariq' } };

const pause = ms => new Promise(done => setTimeout(done, ms));

async function findPerson(session) {
  await pause(5);
  return people[session.user];
}

async function greetAll() {
  const found = await Promise.all([...sessions.values()].map(findPerson));
  for (const person of found) console.log(`Hello ${person.name}!`);
}

await greetAll();

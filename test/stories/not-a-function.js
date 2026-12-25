// because
const api = { users: { list: () => ['ann'] } };
const { users } = api;
console.log(users.getAll());

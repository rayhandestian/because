// because
const settings = { db: process.env.BECAUSE_TEST_DATABASE };
const connect = url => url.split(':')[0];
connect(settings.db);

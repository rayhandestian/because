// because
async function load({ url: { host } }) { return host; }
const go = async () => { await load({ uri: 1 }); };
go();

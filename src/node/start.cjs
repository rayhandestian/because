// `node --require` this, and Node starts the program the way it always does.
if (process.env.BECAUSE_ASK) { // not in the workers of that program
  const was = new Set(Object.keys(require.cache));
  require('./start.mjs');
  for (const k of Object.keys(require.cache)) if (!was.has(k)) delete require.cache[k];
}
delete require.cache[__filename];

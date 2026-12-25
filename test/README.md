# Tests and measurements

`npm test` takes a few seconds and needs nothing else. It compares small programs before and after rewriting ([`unit/behaviour.test.js`](unit/behaviour.test.js)), checks the command line, the test hook and the web server ([`unit/tools.test.js`](unit/tools.test.js)), and compares the stories of the 40 programs in [`stories/`](stories) with the `.txt` file beside each. The stories are worth reading to get an idea of what the explanations are like. `node test/run-stories.mjs --write` renews them after a change; read the difference before you believe it.

The larger measurements need other projects. Their results are in [`../results/`](../results).

**Conformance.** `node --experimental-vm-modules test/test262.mjs <checkout of tc39/test262> test/language` runs each test as it is and rewritten, and lists those that pass only as they are. It needs esbuild, to load the runtime into fresh contexts.

**Other projects' own tests.** Any suite that runs in Node: `NODE_OPTIONS="--import /path/to/because/register.mjs" npm test` in its folder. Suites that check exact timings may need longer limits.

**Planted mistakes.** `node test/planted/run.mjs <folder with checkouts> <how many per project> <seed> <out.json> d3-array d3-scale …`

1. A project is parsed and every place noted where one of seven kinds of small mistake could be made on one line: a wrong operator, a number that is one too high, a condition turned round, a wrong variable, a misspelt property, a `return` that returns nothing.
2. Some are drawn at random, as many of each kind as there are.
3. For each, the project's own tests are run with that one mistake in place. If none fails, it is set aside as unnoticed.
4. One failing test is drawn at random and run again on its own with the history kept.
5. The story of that failure is told as a user would see it, without any hint. It counts as a hit when the changed line is one of the lines the story shows.

For comparison, the same is asked of the error's stack trace, and of the *slice*: every line that had any part in the failing value, with and without the conditions on the way.

# because

**Point at anything a JavaScript program made, and ask it why.**

[![A mouse points at a petal and the code that drew it lights up. Then it clicks on a NaN in a receipt, and the page explains that one item says "prise" where it should say "price".](docs/img/because.gif)](https://rayhandestian.github.io/because/)

**[Try it in your browser](https://rayhandestian.github.io/because/)**, with your own program if you like.

<sub>Made by Claude, an AI model by Anthropic. No human has reviewed the code or the measurements.</sub>

A debugger shows you what a program is doing now. When something is wrong, though, the mistake usually happened earlier, somewhere else, and you have to work your way back by hand. `because` keeps the history of every value while the program runs, so it can go back for you:

- **Point at a pixel, a letter or an element**, and the code that made it lights up. Point at a number in the code, and everything it had a part in lights up in the picture.
- **Click, and it tells you why**, in sentences, one step at a time, back to the cause. Each value along the way can be clicked too.
- **It knows what did not happen.** A line that never ran can say which condition was in the way, a counter that stayed at 0 can say which line should have changed it.

It works on web pages, on canvas drawings, through React, and in the terminal:

```
$ because users.js
Hello Nora!

TypeError: Cannot read properties of undefined (reading 'name')
    at greetAll (file:///home/you/users.js:17)
    at async file:///home/you/users.js:20

  Because:

  `person` was undefined
  users.js:17, in greetAll(), round 2 of the loop on line 17
    17 │ for (const person of found) console.log(`Hello ${person.name}!`);
       │                                                  ──────
       │                                                  undefined

  This object has no `tariq`. It has `nora`, `Tariq`. Did you mean `Tariq`?
  users.js:12, in findPerson()
    12 │ return people[session.user];
       │        ────── ────────────
       │        │      'tariq'
       │        { nora: {…}, … }

  It was made here
  users.js:6
    6 │ const people = { nora: { name: 'Nora' }, Tariq: { name: 'Tariq' } };
      │                ────────────────────────────────────────────────────
```

The program needs no changes, and nothing has to be planned before it goes wrong.

## Use it

You need [Node](https://nodejs.org) 22.15 or newer. There is nothing to configure and nothing else gets installed.

```sh
npm install --global github:rayhandestian/because
```

**A program** in JavaScript or TypeScript. It runs as usual; if it crashes, you get the story of the crash.

```sh
because app.js                      # it crashed: where did the bad value come from?
because --why NaN app.js            # why did it print that?
because --at 12 app.js              # what did line 12 do, with which values? Or why did it never run?
because --at lib/cart.js:12:total app.js    # only that variable or expression
```

`--when` adds the conditions and calls that led there, `--steps 5` keeps it short, `--deps` looks inside `node_modules` too, `--json` is for other programs, and `because --help` has the rest.

**Your tests.** Each failing test tells its story below the usual message.

```sh
npm install --save-dev github:rayhandestian/because
node --import because/register --test
```

It looks like this, shortened:

```
AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:

100 !== 9

  Because:

  `assert.equal` got 100 and wanted 9
  examples/cart.test.js:8
    8 │ assert.equal(cart.cheapest(), 9);
      │              ───────────────
      │              100

  This item is 100 because `sort()` put [100, 12, 9] in this order
  examples/cart.js:11, in cheapest()
    11 │ return this.items.map(i => i.price).sort()[0];
       │        ────────────────────────────
       │        [100, 12, 9]
    →  Without a function to compare with, `sort()` compares texts: "10" comes before "9".
```

It works with other test runners as long as they run in Node and leave the loading of files to it, such as Mocha.

**A web page.** `because index.html` serves the folder. Open the address it prints, hold <kbd>Alt</kbd> and click on anything on the page. For a project with a build step, build it without minifying and point `because` at the result.

## How it works

Every file goes through a rewriter on its way into the engine. It gives each expression a second result: the number of an entry in a table that says how the value was made. JavaScript evaluates arguments from left to right, so the two can travel side by side without wrapping or changing any value. This line

```js
return price + price * tax;
```

becomes

```js
return _b$.rt(5, _b$.add(6, price, price_$, _b$.mul(7, price, price_$, tax, tax_$), _b$.t), _b$.t);
```

where `price_$` is the entry for what is in `price`, and `_b$.t` the one for whatever was just worked out. An entry holds the place in the code, the value, the entries it was made from, and the condition or call that let this code run at all. Properties of objects keep their entries in a table on the side, so your objects stay exactly as they are. The built-in functions that matter most (for lists, texts, maps, promises and so on) have a model that says which input each output came from, down to single letters: ask about one digit in the middle of a line of text, and you get the digit's own history.

For a canvas, it remembers the drawing commands of each picture. To find out who painted a pixel, it paints that pixel again, one command at a time, and watches when it changes.

Telling the story is the other half. The full history of one value is often hundreds of entries long. The explainer walks back along the input that looks suspicious, skips places that only pass a value on, and knows a few dozen classic traps by name, such as sorting numbers as text or a forgotten `await`. [There is more to it](HOW-IT-WORKS.md).

## Does it change my program?

It should do exactly what it did before, only slower. To find out whether it does, I ran

- the language part of [test262](https://github.com/tc39/test262), the official conformance suite: of 35,284 runs that pass in Node, 35,258 also pass when rewritten (every test runs twice, in strict and in sloppy mode; 8,554 needed something that this Node or my setup lacks);
- the test suites of ten projects, from Express to Lodash to Terser, with their own code rewritten: 44,248 of 44,249 tests pass.

[`results/`](results) has more, including the built-in objects, where the differences are mostly about getters on `Array.prototype`.

## Does it find the mistake?

Often, when a program crashes. Less often when it only computes something wrong. I planted 740 small mistakes, one at a time, in real libraries. In 543 cases their own tests failed and could be asked about, and I looked whether the story of the failure shows the changed line:

| | when it crashed | when a value was wrong | together | a stack trace, together |
|---|--:|--:|--:|--:|
| 22 modules of d3 | 64 of 76 | 95 of 231 | **52%** | 8% |
| commander, ramda, csstree | 32 of 48 | 25 of 95 | **40%** | 11% |
| markdown-it, js-yaml | 13 of 28 | 9 of 65 | **24%** | 11% |

I improved the explainer by studying earlier mistakes in the first two groups; the last group, both parsers, it had never seen. A story shows about five lines, out of the hundred to thousand that ran. When it goes the wrong way, the place where it did is usually visible, and in the browser you can click on another value there. [More about this](results/README.md#does-the-story-lead-to-the-mistake).

## What it costs

Between hardly any difference, for a program that mostly waits, and about 30 times slower, for one that only computes. The worst loop I measured was 63 times slower. A full history takes 300 to 450 MB. Starting takes a tenth of a second longer.

## What it cannot do

- **It slows programs down**, see above. It is for finding a mistake, not for production.
- **It forgets.** The table keeps the latest 6.5 million entries, which is a few seconds of hard work, together with the start of the run and the last few entries of every place in the code. A mistake made long before that is lost, and it says so.
- **It cannot see into code that it did not rewrite**: native modules, WebAssembly, workers, code inside `eval`, and by default everything in `node_modules` (`--deps` changes that). Values from there are explained as "came out of this call".
- **A story follows one path.** When two inputs look equally innocent it has to pick one. In the browser you can click on the other.
- **Programs that look at themselves** can notice: every column number in `Error.stack` is 1, and a program that replaces `Array.prototype.push` does not survive it.
- **Deep recursion** needs about nine times the stack. The command line starts your program with a larger one to make up for that; `--import because/register` cannot.
- **In the browser**, WebGL and `drawImage` from another canvas are only explained as a whole, and the server for web pages does not bundle or compile anything except TypeScript. The playground on the page takes plain scripts and HTML, not modules or TypeScript. I tried it in Chrome and Firefox, but had no Safari.

## Where the idea comes from

This is the *Whyline*, which Amy J. Ko and Brad A. Myers built for Alice in 2004 and for Java in 2008 ([paper](https://faculty.washington.edu/ajko/papers/Ko2008JavaWhyline.pdf), [source](https://github.com/amyjko/whyline)). In their studies people found bugs much faster by asking why than with the usual tools. Pointing at the output and asking why is theirs. What I tried to add is that it takes today's JavaScript as people write it, answers in sentences, follows single letters through a text, and also works in terminals and failing tests.

Others have worked on this too:

- [Lively Whyline](https://lively-kernel.org/lively4/lively4-seminars/RE2018/project_3/README.md), a seminar project that brought the idea to JavaScript with a Babel plugin, for a part of the language.
- [Reverb](https://www.cs.princeton.edu/~ravian/publications/reverb_socc19.pdf) (Netravali and Mickens, 2019) tracks which reads and writes led to a value in a web application, on the client and the server, and can replay a run with a possible fix in place.
- [Aran and Linvail](https://github.com/lachrist/aran) (Christophe) are a general instrumenter and a provenance tracker for research; Aran passes 99.7% of test262.
- [Pernosco](https://pernos.co) does it for native programs such as those in C++ and Rust: [click on a value and it shows where it came from](https://robert.ocallahan.org/2019/11/explaining-dataflow-in-pernosco.html).
- [Replay](https://docs.replay.io/getting-started/what-is-replay-io) records a run of a web page, at a much lower cost than this, and lets you go to any moment of it.

## In this repository

| | |
|---|---|
| [`src/`](src) | the rewriter, the runtime with its models of built-ins, and the explainer |
| [`src/node/`](src/node), [`bin/`](bin) | the command line, the hook for test runners, the server for web pages |
| [`src/web/`](src/web), [`web/`](web) | canvas and page memory, and the playground |
| [`examples/`](examples) | the programs shown above |
| [`test/`](test) | `npm test`; [`test/README.md`](test/README.md) says how the larger measurements were made |
| [`results/`](results) | what they gave |

There are no dependencies. The parser ([acorn](https://github.com/acornjs/acorn)) is included. `npm install --no-save esbuild && npm run build` rebuilds `docs/`.

[MIT](LICENSE), with [other people's work](THIRD-PARTY.md) under their own licences.

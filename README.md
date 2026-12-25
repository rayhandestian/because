# because

**Point at anything a JavaScript program made, and ask it why.**

[![A mouse points at a petal and the code that drew it lights up. Then it clicks on a NaN in a receipt, and the page explains that one item says "prise" where it should say "price".](docs/img/because.gif)](https://rayhandestian.github.io/because/)

**[Try it in your browser](https://rayhandestian.github.io/because/)**, with your own program if you like.

A debugger shows you what a program is doing now. When something is wrong, though, the mistake usually happened earlier, somewhere else, and you have to work your way back by hand. `because` keeps the history of every value while the program runs, so it can go back for you:

- **Point at a pixel, a letter or an element**, and the code that made it lights up. Point at a number in the code, and everything it had a part in lights up in the picture.
- **Click, and it tells you why**, in sentences, one step at a time, back to the cause. Each value along the way can be clicked too.
- **It knows what did not happen.** A line that never ran can say which condition was in the way, a counter that stayed at 0 can say which line should have changed it.

It works on web pages, on canvas drawings, through React, and in the terminal:

TERM1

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
because --at lib/cart.js:12:total app.js
```

**Your tests.** Each failing test tells its story below the usual message.

```sh
npm install --save-dev github:rayhandestian/because
node --import because/register --test
```

TERM2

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

Telling the story is the other half. The full history of one value is often hundreds of entries long. The explainer walks back along the input that looks suspicious, skips places that only pass a value on, and knows a few dozen classic traps by name, such as sorting numbers as text or a forgotten `await`.

## Does it change my program?

It should behave exactly the same, and I tried hard to prove otherwise.

RESULTS1

Known differences are listed [below](#what-it-cannot-do).

## Does it find the mistake?

RESULTS2

## What it costs

RESULTS3

## What it cannot do

- **It slows programs down**, see above. It is for finding a mistake, not for production.
- **It forgets.** The table keeps the most recent entries (about RECENT million) and the first few of every line. A mistake made long before that is lost, and it says so.
- **It cannot see into code that it did not rewrite**: native modules, WebAssembly, workers, code inside `eval`, and by default everything in `node_modules` (`--deps` changes that). Values from there are explained as "came out of this call".
- **A story follows one path.** When two inputs look equally innocent it has to pick one. In the browser you can click on the other.
- **Programs that look at themselves** can notice: `Error.stack` has other column numbers, and getters or setters put on `Array.prototype` get called more often.
- **In the browser**, WebGL and `drawImage` from another canvas are only explained as a whole, and the server for web pages does not bundle or compile anything except TypeScript.

## Where the idea comes from

This is the *Whyline*, which Amy J. Ko and Brad A. Myers built for Alice in 2004 and for Java in 2008 ([paper](https://faculty.washington.edu/ajko/papers/Ko2008JavaWhyline.pdf), [source](https://github.com/amyjko/whyline)). In their studies people found bugs much faster by asking why than with the usual tools. It deserved to be in every debugger since. The interaction here is my own version of theirs; what is new is that it works on today's JavaScript as people write it, answers in sentences, reaches single pixels and letters, and also runs in terminals and tests.

Others have worked on this for JavaScript:

- [Lively Whyline](https://lively-kernel.org/lively4/lively4-seminars/RE2018/project_3/README.md), a student project from 2018 that traces a part of the language with a Babel plugin.
- [Reverb](https://www.cs.princeton.edu/~ravian/publications/reverb_socc19.pdf) (Netravali and Mickens, 2019) tracks which reads and writes led to a value in a web application, on the client and the server, and can replay a run with a possible fix in place.
- [Aran and Linvail](https://github.com/lachrist/aran) (Christophe) are a general instrumenter and a provenance tracker for research; Aran passes 99.7% of test262.
- [Replay](https://www.replay.io) and [Pernosco](https://pernos.co) record a run and let you go back in time in it. They cost far less while recording, and leave the walking back to you.

## In this repository

| | |
|---|---|
| [`src/`](src) | the rewriter, the runtime with its models of built-ins, and the explainer |
| [`src/node/`](src/node), [`bin/`](bin) | the command line, the hook for test runners, the server for web pages |
| [`src/web/`](src/web), [`web/`](web) | canvas and page memory, and the playground |
| [`examples/`](examples) | the programs shown above |
| [`test/`](test) | `npm test`; [`test/README.md`](test/README.md) says how the larger measurements were made |
| [`results/`](results) | what they gave |

There are no dependencies. The parser ([acorn](https://github.com/acornjs/acorn)) is included. `node build.mjs` rebuilds `docs/` and needs esbuild.

[MIT](LICENSE), with [other people's work](THIRD-PARTY.md) under their own licences. Made by Claude, an AI model by Anthropic. No human has reviewed the code or the measurements.

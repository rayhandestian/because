# How it works

Four parts: a rewriter, a history, models of what is not JavaScript code, and an explainer. This follows one value through all of them.

## The rewriter

[`src/instrument.js`](src/instrument.js) parses a file with acorn and writes it out again. The usual way to follow values is to wrap them in objects that carry extra information, and then to spend years making the wrappers behave like the real thing. Here no value is ever wrapped. Instead, every expression leaves a number behind in one global slot, `_b$.t`, and the code around it picks the number up at once:

```js
f(a, b.c)      →      _b$.f2(site, f, f_$, a, a_$, _b$.gp(site, b, b_$, "c"), _b$.t)
```

This works because JavaScript evaluates arguments strictly from left to right: when the last `_b$.t` is read, `b.c` has just been worked out. The numbers point into the history. Each variable `x` has a neighbour `x_$` in the same scope with the number of its present value, so closures, loops and generators need no special care. A negative number stands for a place in the source, such as a literal, and costs nothing.

Most of the work is in the corners: when exactly a default value is worked out, what `this` is inside `a?.b()`, that `const [a] = x` asks `x` for its iterator only once, that functions keep their names. That is what the conformance suite is for. Statements stay on their original lines, so stack traces remain true.

## The history

[`src/trace.js`](src/trace.js) is one long table of small rows, in typed arrays:

| | |
|---|---|
| `site` | which place in the source made this value |
| `a`, `b`, `c` | the rows it was made from |
| `k` | the row that explains why this code was running: a condition, a loop, a call |
| `value` | the value itself |

Rows only point to earlier rows. That makes both directions cheap. *What is this made of?* follows the pointers. *What did this influence?* is a single walk over the table from front to back, marking every row that points to a marked one; that is what happens when you point at a number in the code.

When the table is full, the oldest chunk goes, except for the last few rows of every place in the code: something that was set up once and has been used ever since is still explained a million rows later.

## Objects and built-ins

Objects stay as they are. A `WeakMap` leads from each object to its *shadow*, which holds the row number of every property. [`src/models.js`](src/models.js) does the same for what the built-in functions do. The trick for arrays is to run the same operation twice, once on the array and once on its row numbers: after `list.splice(1, 2, x)` the numbers have been spliced as well. For `sort`, `map` with a callback, promises and generators it takes more thought.

Texts have no shadows, so [`src/chars.js`](src/chars.js) works backwards: given letter 7 of the result of `a + b.slice(3)`, it can say that this was letter 9 of `b`, and so on, through templates, `join`, `padStart` and `replace`, until it reaches the place where the letter was typed or read.

Objects also change, and an explanation that shows how an object looks *now* is wrong about how it looked *then*. [`src/past.js`](src/past.js) makes a copy and undoes all later changes, last one first. When that is impossible, the story says so.

## Pictures and pages

[`src/web/canvas.js`](src/web/canvas.js) writes down every call to a canvas together with its row. To find out who painted a pixel, it repeats the commands on a canvas of 3 × 3 pixels around it and looks after which ones the middle changes. When a command covers the whole canvas, everything before it can be forgotten; each of those stretches is one picture, which gives rewinding for free.

[`src/web/dom.js`](src/web/dom.js) does the like for elements, attributes, styles and text, and [`src/web/clock.js`](src/web/clock.js) replaces time with one that can be stopped, so that a game holds still while you point at it.

## The explainer

The history always contains the answer, somewhere among hundreds of rows. [`src/why.js`](src/why.js) picks the few to tell. Roughly:

1. Follow the value back while it is only handed on. Those places become "by way of".
2. Where it was made, look at the inputs. If the result is odd (NaN, undefined, a number stuck to a text), follow the input that explains the oddness; otherwise the one that is most likely to matter. Put the values under the code.
3. If the value was only stored because of a condition, tell the condition, and how the same condition turned out later.
4. If the value is simply the first one, look for code that would have changed it and did not run, and say what was in the way.
5. If a property is missing, say what the object has instead, and whether a name is nearly the same.
6. When something matches one of the classic traps, name it.

These rules grew out of reading stories about [planted mistakes](results/README.md#does-the-story-lead-to-the-mistake) and asking what would have helped. In the first round, on two modules of d3, the story showed the mistake in 27% of the cases, and 60% after the rules about conditions, missing `return`s and things that did not happen had been added.

## Why like this

- **One path, and not everything.** The complete slice, every line that had a part in the value or in the decision to make it, holds the mistake in 65 to 83% of the measured cases. It is also dozens to hundreds of lines long. So the story is one path through it, and in the browser the other values are one click away.
- **Rules in a fixed order, and no score.** When a story goes wrong, one can see which rule sent it there.
- **Record everything, and ask afterwards.** The question comes after the mistake has been seen, and a program that talks to the network, the clock or a person cannot be run a second time to find out.

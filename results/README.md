# Results

Measured on 25 December 2026 with Node 22.24.0 on two cores of a cloud machine. [`../test/README.md`](../test/README.md) says how to repeat it.

## Does a rewritten program still do the same?

**[test262](https://github.com/tc39/test262)**, the conformance suite of the language, at commit `3bdf15a6`. A test counts when it passes in this Node as it is; the question is whether it still passes after rewriting.

| | pass as they are | also pass rewritten | |
|---|--:|--:|---|
| `language` | 35,284 | 35,258 | the 26 that do not are in [test262-language.txt](test262-language.txt) |
| `built-ins/Array` | 6,103 | 5,893 | most put getters or setters on `Array.prototype[0]` and the like |
| `built-ins/Function` | 865 | 813 | all about the exact text that `toString` gives for unusual methods |
| `built-ins/Object` | 6,803 | 6,769 | |
| `built-ins/Promise` | 1,264 | 1,260 | |
| `built-ins/Set`, `Map`, `Proxy`, `Reflect`, `JSON` | 2,291 | 2,291 | |

The other built-ins were not measured. 8,554 of the 45,015 runs in `language` were left out because they need something this Node or the harness does not have.

**Other projects' own tests**, run with `--import because/register`:

| | tests | pass rewritten | time as it is | rewritten |
|---|--:|--:|--:|--:|
| acorn `9e3a9eb` | 13,841 | 13,841 | 0.6 s | 17 s |
| async `3921e54` | 703 | 703 | 17 s | 17 s |
| commander `6d7d114` | 1,430 | 1,430 | 11 s | 37 s |
| csstree `f898015` | 16,725 | 16,725 | 1.9 s | 22 s |
| express `43fca52` | 1,290 | 1,290 | 3.5 s | 4.5 s |
| he `ab02411` | 11 | 11 | 0.5 s | 2.4 s |
| lodash `2b5e6f7` | 6,831 | 6,831 | 10 s | 23 s |
| marked `59f801e` | 481 | 481 | 3.1 s | 11 s |
| qs `1679b2a` | 2,672 | 2,671 | 1.4 s | 33 s |
| terser `bd270d0` | 265 | 265 | 6.4 s | 85 s |

The one in qs puts a getter on `Array.prototype` and counts how often it runs. (qs prints more assertions than tests; tests are counted here.)

An AI agent was also asked to break it with programs of its own, and found some twenty differences. Most are fixed; those that are not are in the [README](../README.md#what-it-cannot-do).

## Does the story lead to the mistake?

One small mistake at a time was planted in a real library, and the library's own tests were run. When some failed, one of them was picked at random and its story was told, without any hint. It is a hit when the changed line is among the lines that the story shows. The seed was new (20261225), and nothing was changed after looking at these results.

| | asked | story | story, crashes only | stack trace | lines in the story | lines that ran |
|---|--:|--:|--:|--:|--:|--:|
| 22 modules of d3 | 307 | 159 (52%) | 64 of 76 (84%) | 26 (8%) | 4 | 94 |
| commander, ramda, csstree | 143 | 57 (40%) | 32 of 48 (67%) | 16 (11%) | 5 | 861 |
| markdown-it, js-yaml | 93 | 22 (24%) | 13 of 28 (46%) | 10 (11%) | 6 | 861 |

The numbers of lines are medians, and count the library's code only for "ran", but tests too for the story.

Read these with care:

- The explainer was improved by looking at earlier planted mistakes in the first two groups, though not at these ones. markdown-it and js-yaml were never looked at. They are also the hardest: parsers, where a wrong character in a long text can have a cause far away.
- When a test fails because a value is wrong, and nothing crashes, a stack trace never shows the mistake, since the code that made it is long finished. There the story had it in 41%, 26% and 14% of the cases.
- The mistakes were made by a program: a wrong operator, a number that is one too high, a condition turned round, a wrong variable, a misspelt property, a missing return value. People make others.
- In 83%, 75% and 65% of the cases the mistake was somewhere in the full history of the value. The story shows a few lines of it. In the browser, every value along the way can be clicked to look elsewhere.
- Of 740 planted mistakes, 167 were not noticed by any test, and 30 could not be used, mostly because the tests no longer ended. (A record with `dead` in it is one of those.)

The records are in `planted-*.json`: for each mistake its place and kind, the test, and the number of the step that shows it (`step`, -1 if none does).

## What it costs

Small loops that do only one kind of thing, so these are the worst cases (`node test/speed.mjs`):

```
calls (fib 24)          0.88 ms    55.3 ms  ×63  1275420 entries
numbers in a loop       1.52 ms    49.7 ms  ×33  1800004 entries
objects                 2.84 ms    62.0 ms  ×22  983604 entries
a grid of arrays        1.80 ms    51.6 ms  ×29  949610 entries
texts                   1.80 ms    21.2 ms  ×12  240174 entries
map, filter, reduce     1.43 ms    43.8 ms  ×31  420160 entries
```

Whole programs are in the table above: between hardly any difference, when they mostly wait, and about 30 times. The history takes 300 to 450 MB when it is full, plus what it keeps alive.

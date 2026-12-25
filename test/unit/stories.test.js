import test from 'node:test';
import assert from 'node:assert/strict';
import { files, expected, tellStory } from '../run-stories.mjs';

for (const f of files) test(`story: ${f.replace('.js', '')}`, () => assert.equal(tellStory(f), expected(f)));

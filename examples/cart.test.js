// node --import ../register.mjs --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { Cart } from './cart.js';

test('finds the cheapest price', () => {
  const cart = new Cart().add('pen', 9).add('ink', 12).add('desk', 100);
  assert.equal(cart.cheapest(), 9);
});

import { describe, expect, it } from 'vitest';
import { FAMILIES, checkFamilies } from './families';
import { ITEMS_21, only } from './test-helpers';

describe('FAMILIES', () => {
  it('puts vegetable and food in one family, and every other category alone', () => {
    expect(FAMILIES).toEqual([['animal'], ['insect'], ['sea'], ['vegetable', 'food']]);
  });
});

describe('checkFamilies', () => {
  it('accepts the 21 real items', () => {
    expect(() => checkFamilies(ITEMS_21)).not.toThrow();
  });

  it('names a family key that items.json does not have', () => {
    expect(() => checkFamilies(ITEMS_21, [['animal'], ['dinosaur']])).toThrow(/dinosaur/);
  });

  it('names a key that is in two places', () => {
    expect(() => checkFamilies(only({ a: 2, b: 2 }), [['a', 'b'], ['a']])).toThrow(/a/);
  });

  it('names a category that is in no family', () => {
    expect(() => checkFamilies(only({ a: 2, b: 2, c: 2 }), [['a'], ['b']])).toThrow(/c/);
  });
});

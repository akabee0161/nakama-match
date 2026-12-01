import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type ItemsFile, parseItems } from '../common/assets';
import { ROUND_SIZE } from '../common/progress';
import { FAMILIES } from './families';
import { CHOICES, PICTURE_QUESTIONS, buildQuestions, pictureCountFor } from './questions';
import { ITEMS_21, only, seeded } from './test-helpers';

// 素材が入っていれば実物の一覧で、無ければ同じ ID・偏りの 21 種類で確かめる
const REAL_PATH = 'public/chiiku/items.json';
const FILE: ItemsFile = existsSync(REAL_PATH)
  ? parseItems(JSON.parse(readFileSync(REAL_PATH, 'utf-8')))
  : ITEMS_21;

const SEEDS = Array.from({ length: 200 }, (_, i) => i);
const PICTURE_COUNTS = [0, 1, 3, ROUND_SIZE];

function familyOf(category: string): number {
  return FAMILIES.findIndex((family) => family.includes(category));
}

describe('buildQuestions', () => {
  it('makes 5 questions of 4 different pictures, one from each family', () => {
    for (const seed of SEEDS) {
      for (const count of PICTURE_COUNTS) {
        const questions = buildQuestions(FILE, count, seeded(seed));
        expect(questions).toHaveLength(ROUND_SIZE);
        for (const q of questions) {
          expect(q.choices).toHaveLength(CHOICES);
          expect(new Set(q.choices.map((c) => c.id)).size).toBe(CHOICES);
          expect(q.choices).toContain(q.answer);
          expect(q.choices.map((c) => familyOf(c.category)).sort()).toEqual(
            FAMILIES.map((_, i) => i),
          );
        }
      }
    }
  });

  it('never puts a vegetable and a food in the same question', () => {
    for (const seed of SEEDS) {
      for (const q of buildQuestions(FILE, 3, seeded(seed))) {
        const categories = q.choices.map((c) => c.category);
        expect(categories.includes('vegetable') && categories.includes('food')).toBe(false);
      }
    }
  });

  it('makes the first pictureCount questions picture questions and the rest kind questions', () => {
    for (const count of PICTURE_COUNTS) {
      for (const seed of SEEDS) {
        const kinds = buildQuestions(FILE, count, seeded(seed)).map((q) => q.kind);
        expect(kinds).toEqual(
          Array.from({ length: ROUND_SIZE }, (_, i) => (i < count ? 'picture' : 'kind')),
        );
      }
    }
  });

  it('picture question: the sample is the answer, and appears exactly once', () => {
    for (const seed of SEEDS) {
      for (const q of buildQuestions(FILE, ROUND_SIZE, seeded(seed))) {
        expect(q.sample).toBe(q.answer);
        expect(q.choices.filter((c) => c.id === q.sample.id)).toHaveLength(1);
      }
    }
  });

  it('kind question: the answer has the sample category, is a different picture, and the sample is not in the choices', () => {
    for (const seed of SEEDS) {
      for (const q of buildQuestions(FILE, 0, seeded(seed))) {
        expect(q.answer.category).toBe(q.sample.category);
        expect(q.answer.id).not.toBe(q.sample.id);
        expect(q.choices.map((c) => c.id)).not.toContain(q.sample.id);
        // 答え以外の 3 枚は、お手本と別の種類（同じ種類の絵が 2 枚並ばない）
        expect(q.choices.filter((c) => c.category === q.sample.category)).toEqual([q.answer]);
      }
    }
  });

  it('uses 5 different samples and 5 different answers', () => {
    for (const seed of SEEDS) {
      for (const count of PICTURE_COUNTS) {
        const questions = buildQuestions(FILE, count, seeded(seed));
        expect(new Set(questions.map((q) => q.sample.id)).size).toBe(ROUND_SIZE);
        expect(new Set(questions.map((q) => q.answer.id)).size).toBe(ROUND_SIZE);
      }
    }
  });

  it('puts the answer in every position 0-3 for each kind of question', () => {
    const seen = { picture: new Set<number>(), kind: new Set<number>() };
    for (const seed of SEEDS) {
      for (const q of buildQuestions(FILE, 3, seeded(seed))) {
        seen[q.kind].add(q.choices.indexOf(q.answer));
      }
    }
    expect([...seen.picture].sort()).toEqual([0, 1, 2, 3]);
    expect([...seen.kind].sort()).toEqual([0, 1, 2, 3]);
  });

  it('uses Math.random when no random function is given', () => {
    expect(buildQuestions(FILE, 3)).toHaveLength(ROUND_SIZE);
  });

  it('throws an error naming what is missing', () => {
    // なかまが 4 つ未満
    expect(() =>
      buildQuestions(only({ a: 5, b: 5, c: 5 }), 3, seeded(1), [['a'], ['b'], ['c']]),
    ).toThrow(/なかま.*4/);
    // なかまの問題を作るのに、種類に絵が 1 枚しかない
    expect(() =>
      buildQuestions(only({ a: 1, b: 3, c: 3, d: 3 }), 0, seeded(1), [['a'], ['b'], ['c'], ['d']]),
    ).toThrow(/a/);
    // 絵が 5 枚未満
    expect(() =>
      buildQuestions(only({ a: 1, b: 1, c: 1, d: 1 }), ROUND_SIZE, seeded(1), [
        ['a'],
        ['b'],
        ['c'],
        ['d'],
      ]),
    ).toThrow(/絵が 5/);
    // pictureCount が 0〜5 でない
    expect(() => buildQuestions(FILE, -1, seeded(1))).toThrow(/pictureCount/);
    expect(() => buildQuestions(FILE, ROUND_SIZE + 1, seeded(1))).toThrow(/pictureCount/);
    expect(() => buildQuestions(FILE, 1.5, seeded(1))).toThrow(/pictureCount/);
  });

  it('does not need 2 pictures in a category when there is no kind question', () => {
    const file = only({ a: 2, b: 2, c: 1, d: 1 });
    expect(() =>
      buildQuestions(file, ROUND_SIZE, seeded(1), [['a'], ['b'], ['c'], ['d']]),
    ).not.toThrow();
  });
});

describe('pictureCountFor', () => {
  it('counts down from PICTURE_QUESTIONS and never goes below 0 or above ROUND_SIZE', () => {
    expect(PICTURE_QUESTIONS).toBe(3);
    expect(pictureCountFor(0)).toBe(3);
    expect(pictureCountFor(1)).toBe(2);
    expect(pictureCountFor(3)).toBe(0);
    expect(pictureCountFor(4)).toBe(0);
    expect(pictureCountFor(10)).toBe(0);
  });
});

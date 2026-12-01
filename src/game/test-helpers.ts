// テストだけで使う道具。ゲーム本体からは読まない。

import type { ItemsFile } from '../common/assets';

/** 実物の items.json と同じ ID・偏り（どうぶつ 6・むし 3・みずのいきもの 3・やさい 4・たべもの 5）の 21 種類 */
export const ITEMS_21: ItemsFile = (() => {
  const groups: Record<string, string[]> = {
    animal: ['dog', 'cat', 'cow', 'pig', 'chicken', 'elephant'],
    insect: ['butterfly', 'ladybug', 'dragonfly'],
    sea: ['goldfish', 'pufferfish', 'dolphin'],
    vegetable: ['tomato', 'carrot', 'eggplant', 'corn'],
    food: ['apple', 'banana', 'strawberry', 'bread', 'spaghetti'],
  };
  return {
    categories: Object.keys(groups).map((key) => ({ key, label: key })),
    items: Object.entries(groups).flatMap(([category, ids]) =>
      ids.map((id) => ({ id, category, label: id, kana: id, reading: id })),
    ),
  };
})();

/** 種類ごとの数だけ、`<種類><番号>` の ID の絵を作る */
export function only(categories: Record<string, number>): ItemsFile {
  return {
    categories: Object.keys(categories).map((key) => ({ key, label: key })),
    items: Object.entries(categories).flatMap(([category, n]) =>
      Array.from({ length: n }, (_, i) => {
        const id = `${category}${i}`;
        return { id, category, label: id, kana: id, reading: id };
      }),
    ),
  };
}

/** 種から同じ並びを返す乱数（mulberry32）。0 以上 1 未満 */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

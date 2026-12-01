// 「なかま」の分け方。4 枚の問題には、どのなかまからも 1 枚ずつ入れる。
// やさい（vegetable）とその他のたべもの（food）は、2〜4 歳には境目が分かりにくいので 1 つにまとめ、
// 同じ 4 枚に並べない（見分けさせる問題は作らない）。
// 絵の一覧は items.json が正なので、ここには種類のキーだけを持つ。

import type { ItemsFile } from '../common/assets';

export const FAMILIES: readonly (readonly string[])[] = [
  ['animal'],
  ['insect'],
  ['sea'],
  ['vegetable', 'food'],
];

/**
 * items.json に無い種類のキー、2 か所に入ったキー、どのなかまにも入らない種類があれば、
 * そのキーを示す Error を投げる
 */
export function checkFamilies(
  file: ItemsFile,
  families: readonly (readonly string[])[] = FAMILIES,
): void {
  const known = new Set(file.items.map((item) => item.category));
  const all = families.flat();
  const missing = all.filter((key) => !known.has(key));
  if (missing.length > 0) {
    throw new Error(`なかまの分け方に、items.json に無い種類がある: ${missing.join(', ')}`);
  }
  const twice = [...new Set(all.filter((key, i) => all.indexOf(key) !== i))];
  if (twice.length > 0) {
    throw new Error(`なかまの分け方で、2 か所に入っている種類がある: ${twice.join(', ')}`);
  }
  const unused = [...known].filter((key) => !all.includes(key));
  if (unused.length > 0) {
    throw new Error(`なかまの分け方に入っていない種類がある: ${unused.join(', ')}`);
  }
}

// 1 回分（5 問）の問題を作る。どの問も、お手本 1 つと 4 枚の選ぶ絵。
// 4 枚は、4 つのなかま（families.ts）から 1 枚ずつ。そのため、やさいとたべものは同じ 4 枚に並ばない。
//  - おなじ絵の問題（picture）: お手本と同じ絵が 4 枚の中に 1 枚あり、それが答え
//  - なかまの問題（kind）: お手本と同じ種類（category）の別の絵が答え。お手本そのものは 4 枚に出さない
// 5 問のお手本は全部別、答えも全部別。続けて遊ぶときの重複は避けない（記録を残さないため）。

import type { Item, ItemsFile } from '../common/assets';
import { ROUND_SIZE } from '../common/progress';
import { FAMILIES, checkFamilies } from './families';

export const CHOICES = 4;
/** 1 回遊ぶ間、この数だけ正解するまでは、おなじ絵の問題 */
export const PICTURE_QUESTIONS = 3;

export type QuestionKind = 'picture' | 'kind';

export type Question = {
  kind: QuestionKind;
  sample: Item;
  answer: Item;
  /** answer を含む CHOICES 枚。並びは混ぜてある */
  choices: Item[];
};

/** 取り直しの上限。21 種類では、ほぼ 1 回でそろうが、偏った一覧で止まらないようにする */
const MAX_TRIES = 100;

/** それまでの正解の数から、その回のおなじ絵の問題の数（0〜ROUND_SIZE）を返す */
export function pictureCountFor(solvedBefore: number): number {
  return Math.min(ROUND_SIZE, Math.max(0, PICTURE_QUESTIONS - solvedBefore));
}

function shuffle<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** 足りないときは、何が足りないかを示す Error を投げる */
export function buildQuestions(
  file: ItemsFile,
  pictureCount: number,
  random: () => number = Math.random,
  families: readonly (readonly string[])[] = FAMILIES,
): Question[] {
  if (!Number.isInteger(pictureCount) || pictureCount < 0 || pictureCount > ROUND_SIZE) {
    throw new Error(`pictureCount は 0〜${ROUND_SIZE} の整数にする（${pictureCount}）`);
  }
  checkFamilies(file, families);
  if (families.length !== CHOICES) {
    throw new Error(
      `問題を作れない: なかまは ${CHOICES} つ（4 枚に 1 枚ずつ入れるため）。いまは ${families.length} つ`,
    );
  }
  if (file.items.length < ROUND_SIZE) {
    throw new Error(
      `問題を作れない: 答えを ${ROUND_SIZE} 問とも別にするには、絵が ${ROUND_SIZE} 個未満（${file.items.length} 個）`,
    );
  }
  if (pictureCount < ROUND_SIZE) {
    const counts = new Map<string, number>();
    for (const item of file.items) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    const lonely = [...counts].filter(([, n]) => n < 2).map(([key]) => key);
    if (lonely.length > 0) {
      throw new Error(
        `問題を作れない: なかまの問題には、同じ種類の絵が 2 枚ずつ要る。1 枚しかない種類: ${lonely.join(', ')}`,
      );
    }
  }

  let reason = '';
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const result = tryBuild(file, pictureCount, random, families);
    if (typeof result !== 'string') return result;
    reason = result;
  }
  throw new Error(`問題を作れない（${MAX_TRIES} 回試した）: ${reason}`);
}

/** そろえば問題の並び、そろわなければ何が足りないかの文を返す */
function tryBuild(
  file: ItemsFile,
  pictureCount: number,
  random: () => number,
  families: readonly (readonly string[])[],
): Question[] | string {
  const familyOf = new Map<string, number>();
  families.forEach((family, i) => {
    for (const key of family) familyOf.set(key, i);
  });
  const itemsOfFamily = families.map((_, i) =>
    file.items.filter((item) => familyOf.get(item.category) === i),
  );

  const usedSamples = new Set<string>();
  const usedAnswers = new Set<string>();
  const questions: Question[] = [];

  for (let n = 0; n < ROUND_SIZE; n++) {
    const kind: QuestionKind = n < pictureCount ? 'picture' : 'kind';
    let picked: { sample: Item; answer: Item } | undefined;
    for (const sample of shuffle(file.items, random)) {
      if (usedSamples.has(sample.id)) continue;
      if (kind === 'picture') {
        if (usedAnswers.has(sample.id)) continue;
        picked = { sample, answer: sample };
        break;
      }
      const answer = shuffle(file.items, random).find(
        (item) =>
          item.category === sample.category && item.id !== sample.id && !usedAnswers.has(item.id),
      );
      if (answer) {
        picked = { sample, answer };
        break;
      }
    }
    if (!picked) {
      return `${n + 1} 問目（${kind === 'picture' ? 'おなじ絵' : 'なかま'}）に、お手本と答えを別にできる絵が残っていない`;
    }
    const { sample, answer } = picked;
    usedSamples.add(sample.id);
    usedAnswers.add(answer.id);

    const own = familyOf.get(sample.category);
    const choices = [answer];
    for (const [i, items] of itemsOfFamily.entries()) {
      if (i === own) continue;
      const other = shuffle(items, random)[0];
      if (!other) return `なかま ${families[i]?.join('・')} に絵が無い`;
      choices.push(other);
    }
    questions.push({ kind, sample, answer, choices: shuffle(choices, random) });
  }
  return questions;
}

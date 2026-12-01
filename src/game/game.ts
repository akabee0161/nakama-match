// なかまさがしの遊び。お手本の絵を 1 つ出し、「おなじ なかまは どれ？」と声で聞き、4 枚の絵から選ぶ。
// 最初はお手本と同じ絵を選ぶ問題、正解が PICTURE_QUESTIONS になったら、同じ種類の別の絵を選ぶ問題（questions.ts）。
// 正解: 絵がはね、点が 1 つ灯り、正解の音 → 「そう、〇〇！」。鳴り終わって NEXT_GAP_MS 後に次の問題。
// 不正解: 絵が少し揺れ、やさしい音。絵は消さない（消すと、残りから当てずっぽうで選べてしまう）。

import { attachActivate } from '../common/activate';
import { type ItemsFile, assetUrl } from '../common/assets';
import type { AudioPlayer } from '../common/audio';
import { WIGGLE_MS, createBouncer } from '../common/bounce';
import { createExitButton } from '../common/exit-button';
import { playCorrect, playWrong } from '../common/feedback';
import { createHelp } from '../common/help';
import { ROUND_SIZE, createProgressDots } from '../common/progress';
import { showRoundEnd } from '../common/round-end';
import { type Question, buildQuestions, pictureCountFor } from './questions';

export type GameDeps = {
  file: ItemsFile;
  audio: AudioPlayer;
  /** ゲームを終えるとき（⏏ の長押し・区切りの画面の「やめる」）。タイトル画面に戻る */
  onExit: () => void;
  /** 問題の並びを決める乱数（テスト用。既定は Math.random） */
  random?: () => number;
};

/** 正解の声が鳴り終わってから、次の問題を出すまでの間 */
export const NEXT_GAP_MS = 500;

const askUrl = () => assetUrl('voice/nakama.wav');

function pictureEl(id: string): HTMLImageElement {
  const img = document.createElement('img');
  img.src = assetUrl(`img/${id}.webp`);
  img.alt = '';
  img.draggable = false;
  return img;
}

export function startGame(root: HTMLElement, deps: GameDeps): void {
  const { file, audio, onExit } = deps;
  const random = deps.random ?? Math.random;

  const bouncer = createBouncer();
  const wiggler = createBouncer('wiggle', WIGGLE_MS);

  let questions: Question[] = [];
  let index = 0;
  let solved = 0;
  // この遊びの間に正解した数（つづけても続く。タイトル画面に戻ると、startGame を呼び直すので 0 に戻る。記録は残さない）
  let solvedTotal = 0;
  // 正解を受け付けた後、次の問題を出すまで、カードと 🔊 を受け付けない（連打・両方押しで二重に進まないように）
  let locked = false;
  // 問題を出し直す・終えるたびに増やす。古い問題の正解の続き（声の後の待ち）が、後から次へ進まないように
  let turn = 0;
  let nextTimer: ReturnType<typeof setTimeout> | undefined;

  const ask = () => {
    // 声が読み込めなくても、遊びは続ける（前の声は audio.play が止める）
    audio.play(askUrl()).catch((error: unknown) => {
      console.error(error);
    });
  };

  const stopAll = () => {
    turn++;
    clearTimeout(nextTimer);
    bouncer.clear();
    wiggler.clear();
  };

  // ⏏・？・🔊・お手本・点の並びは、問題を描き直しても同じものを使う（長押しの途中や、開いた説明が消えないように）
  const exit = createExitButton(() => {
    stopAll();
    audio.stop();
    onExit();
  });
  const help = createHelp();

  const replay = document.createElement('button');
  replay.type = 'button';
  replay.className = 'replay';
  replay.setAttribute('aria-label', 'もういちど きく');
  replay.textContent = '🔊';
  attachActivate(replay, () => {
    if (!locked) ask();
  });

  // お手本は押せない絵（ボタンにしない）。色の違う枠で、選ぶ絵と見分けられるようにする
  const sample = document.createElement('div');
  sample.className = 'sample';
  sample.setAttribute('role', 'img');

  const dots = createProgressDots(ROUND_SIZE);
  const top = document.createElement('div');
  top.className = 'play-top';
  top.append(replay, sample);
  const cardsRow = document.createElement('div');
  cardsRow.className = 'cards';
  const bottom = document.createElement('div');
  bottom.className = 'play-bottom';
  bottom.append(dots.el);

  const screen = document.createElement('main');
  screen.className = 'play-screen';
  screen.append(exit, help, top, cardsRow, bottom);

  const next = () => {
    index++;
    if (index < questions.length) {
      render();
      return;
    }
    stopAll();
    // 正解の後の待ちの間に「？」を開いていたら、画面が替わる前に閉じる（「つづける」で戻ったとき開いたまま出ないように）
    help.closeIfOpen();
    showRoundEnd(root, {
      total: ROUND_SIZE,
      audio,
      onContinue: startRound,
      // 「もういっかい やる？」の途中で押しても、タイトル画面に声が残らないように止める
      onQuit: () => {
        audio.stop();
        onExit();
      },
    });
  };

  const choose = (question: Question, item: Question['answer'], card: HTMLElement) => {
    if (locked) return;
    if (item !== question.answer) {
      // 入力は止めない（すぐ選び直せる）。点も、正解の数も変えない
      wiggler.bounce(card);
      playWrong(audio);
      return;
    }
    locked = true;
    bouncer.bounce(card);
    solved++;
    solvedTotal++;
    dots.set(solved);
    const mine = turn;
    void playCorrect(audio, assetUrl(`voice/ok-${item.id}.wav`)).then((completed) => {
      // false は ⏏ などで切られた印。終えた後・描き直した後は、次へ進まない
      if (!completed || mine !== turn) return;
      nextTimer = setTimeout(next, NEXT_GAP_MS);
    });
  };

  function render() {
    stopAll();
    locked = false;
    const question = questions[index];
    if (!question) return;

    audio.preload([
      askUrl(),
      assetUrl(`voice/ok-${question.answer.id}.wav`),
      assetUrl('sfx/correct.wav'),
      assetUrl('sfx/wrong.wav'),
    ]);

    sample.setAttribute('aria-label', question.sample.label);
    sample.replaceChildren(pictureEl(question.sample.id));

    const buttons = question.choices.map((item) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'card';
      card.dataset.id = item.id;
      card.setAttribute('aria-label', item.label);
      card.append(pictureEl(item.id));
      // 子どもは指をすべらせて触ることが多い。click は指が動くと起きないので、触れた瞬間に選ぶ（キーボード・支援技術にも応える）
      attachActivate(card, () => choose(question, item, card));
      return card;
    });
    // キーボードでカードを選んでいたら、新しいカードへフォーカスを移す（消えたカードと一緒に外れないように）。
    // 「？」など、ほかの場所にあるフォーカスは動かさない
    const focusWasOnCard = cardsRow.contains(document.activeElement);
    cardsRow.replaceChildren(...buttons);
    if (focusWasOnCard) buttons[0]?.focus();
    ask();
  }

  function startRound() {
    // この回の最初の何問が、おなじ絵の問題か（正解が PICTURE_QUESTIONS になるまで）
    questions = buildQuestions(file, pictureCountFor(solvedTotal), random);
    index = 0;
    solved = 0;
    dots.set(0);
    root.replaceChildren(screen);
    render();
  }

  startRound();
}

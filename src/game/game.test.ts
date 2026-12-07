import { type Mock, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioPlayer } from '../common/audio';
import { ROUND_SIZE } from '../common/progress';
import { NEXT_GAP_MS, startGame } from './game';
import { PICTURE_QUESTIONS } from './questions';
import { ITEMS_21, seeded } from './test-helpers';

function fire(el: Element, type: string) {
  el.dispatchEvent(new Event(type, { bubbles: true }));
}

/** Promise の続き（then）を流し切る */
async function flush() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

type Pending = { url: string; resolve: (done: boolean) => void };

/** playToEnd は、テストが finish() を呼ぶまで鳴り続ける。stop() で全部 false になる */
function fakeAudio() {
  const pending: Pending[] = [];
  const audio = {
    unlock: vi.fn(),
    play: vi.fn().mockResolvedValue(undefined),
    playToEnd: vi.fn(
      (url: string) => new Promise<boolean>((resolve) => pending.push({ url, resolve })),
    ),
    preload: vi.fn(),
    stop: vi.fn(() => {
      for (const p of pending.splice(0)) p.resolve(false);
    }),
  };
  /** 鳴っている音を 1 つずつ最後まで鳴らす（正解の音 → 声） */
  const finish = async () => {
    for (let i = 0; i < 4; i++) {
      await flush();
      const p = pending.shift();
      if (!p) return;
      p.resolve(true);
    }
    await flush();
  };
  return { audio, finish, pending };
}

const categoryOf = (id: string) => ITEMS_21.items.find((item) => item.id === id)?.category;

describe('startGame', () => {
  let root: HTMLElement;
  let fake: ReturnType<typeof fakeAudio>;
  let audio: AudioPlayer;
  let onExit: Mock<() => void>;

  const cards = () => [...root.querySelectorAll<HTMLButtonElement>('.card')];
  const dotsOn = () => root.querySelectorAll('.dot.on').length;
  const playedUrls = () => (fake.audio.play.mock.calls as [string][]).map(([url]) => url);
  const asks = () => playedUrls().filter((u) => u.endsWith('/voice/nakama.wav'));
  const sampleId = () =>
    /img\/(.+)\.webp$/.exec(root.querySelector('.sample img')?.getAttribute('src') ?? '')?.[1] ??
    '';
  /** おなじ絵の問題か（お手本と同じ絵が 4 枚の中にあるか） */
  const isPicture = () => cards().some((c) => c.dataset.id === sampleId());
  /** 答え: おなじ絵の問題はお手本と同じ絵、なかまの問題はお手本と同じ種類の絵 */
  const answerCard = () =>
    isPicture()
      ? cards().find((c) => c.dataset.id === sampleId())
      : cards().find((c) => categoryOf(c.dataset.id ?? '') === categoryOf(sampleId()));
  const wrongCards = () => cards().filter((c) => c !== answerCard());

  const solveCurrent = async () => {
    const card = answerCard();
    if (!card) throw new Error('no answer card');
    fire(card, 'pointerdown');
    await fake.finish();
    await vi.advanceTimersByTimeAsync(NEXT_GAP_MS);
  };

  const start = () => {
    document.body.replaceChildren();
    root = document.createElement('div');
    document.body.append(root);
    startGame(root, { file: ITEMS_21, audio, onExit, random: seeded(7) });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    fake = fakeAudio();
    audio = fake.audio as unknown as AudioPlayer;
    onExit = vi.fn();
    start();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows the exit, help and replay buttons, the sample, 4 cards and 5 dark dots, and asks once', () => {
    expect(root.querySelector('.exit-button')?.textContent).toBe('⏏');
    expect(root.querySelector('.help-button')?.textContent).toBe('？');
    const replay = root.querySelector('.replay');
    expect(replay?.textContent).toBe('🔊');
    expect(replay?.getAttribute('aria-label')).toBe('もういちど きく');
    expect(root.querySelector('.sample img')?.getAttribute('src')).toMatch(
      /^\/chiiku\/img\/.+\.webp$/,
    );
    expect(cards()).toHaveLength(4);
    expect(root.querySelectorAll('.dot')).toHaveLength(5);
    expect(dotsOn()).toBe(0);
    expect(fake.audio.play).toHaveBeenCalledTimes(1);
    expect(asks()).toEqual(['/chiiku/voice/nakama.wav']);
    for (const card of cards()) {
      expect(card.querySelector('img')?.getAttribute('src')).toBe(
        `/chiiku/img/${card.dataset.id}.webp`,
      );
    }
  });

  it('preloads the sample, the 4 cards, the answer voice and the 2 sounds', () => {
    const urls = fake.audio.preload.mock.calls[0]?.[0] as string[];
    expect(urls).toContain('/chiiku/voice/nakama.wav');
    expect(urls).toContain(`/chiiku/voice/ok-${answerCard()?.dataset.id}.wav`);
    expect(urls).toContain('/chiiku/sfx/correct.wav');
    expect(urls).toContain('/chiiku/sfx/wrong.wav');
  });

  it('does nothing when the sample is touched', () => {
    const sample = root.querySelector('.sample');
    if (!sample) throw new Error('no sample');
    expect(sample.tagName).not.toBe('BUTTON');
    fire(sample, 'pointerdown');
    sample.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(dotsOn()).toBe(0);
    expect(fake.audio.play).toHaveBeenCalledTimes(1);
    expect(fake.audio.playToEnd).not.toHaveBeenCalled();
  });

  it('on the right card: bounces, lights a dot, plays the sound then the voice, and moves on', async () => {
    const firstSample = sampleId();
    const card = answerCard();
    if (!card) throw new Error('no answer card');
    const id = card.dataset.id;
    fire(card, 'pointerdown');
    expect(card.classList.contains('bounce')).toBe(true);
    expect(dotsOn()).toBe(1);
    await fake.finish();
    expect((fake.audio.playToEnd.mock.calls as [string][]).map(([u]) => u)).toEqual([
      '/chiiku/sfx/correct.wav',
      `/chiiku/voice/ok-${id}.wav`,
    ]);
    await vi.advanceTimersByTimeAsync(NEXT_GAP_MS - 1);
    expect(sampleId()).toBe(firstSample);
    await vi.advanceTimersByTimeAsync(1);
    expect(sampleId()).not.toBe(firstSample);
    expect(asks()).toHaveLength(2);
    expect(dotsOn()).toBe(1);
  });

  it('on a wrong card: wiggles and plays the soft sound; the card stays and the dots do not change', async () => {
    const wrong = wrongCards();
    expect(wrong).toHaveLength(3);
    for (const card of wrong) fire(card, 'pointerdown');
    for (const card of wrong) {
      expect(card.classList.contains('wiggle')).toBe(true);
      expect(card.isConnected).toBe(true);
    }
    expect(playedUrls()).toContain('/chiiku/sfx/wrong.wav');
    expect(cards()).toHaveLength(4);
    expect(dotsOn()).toBe(0);
    const first = sampleId();
    await solveCurrent();
    expect(sampleId()).not.toBe(first);
    expect(dotsOn()).toBe(1);
  });

  it('answers only once when the right card is touched again, or a wrong card after it', async () => {
    const first = sampleId();
    const right = answerCard();
    const wrong = wrongCards()[0];
    if (!right || !wrong) throw new Error('no cards');
    fire(right, 'pointerdown');
    fire(right, 'pointerdown');
    fire(wrong, 'pointerdown');
    right.click();
    wrong.click();
    expect(dotsOn()).toBe(1);
    expect(wrong.classList.contains('wiggle')).toBe(false);
    await fake.finish();
    await vi.advanceTimersByTimeAsync(NEXT_GAP_MS * 4);
    expect(fake.audio.playToEnd).toHaveBeenCalledTimes(2);
    expect(sampleId()).not.toBe(first);
    expect(asks()).toHaveLength(2);
    expect(dotsOn()).toBe(1);
  });

  it('asks the picture questions until 3 answers are right, then the kind questions', async () => {
    const kinds: boolean[] = [];
    for (let i = 0; i < ROUND_SIZE; i++) {
      kinds.push(isPicture());
      // お手本と同じ種類の絵が、答えのほかに 4 枚の中に無い
      const sameCategory = cards().filter(
        (c) => categoryOf(c.dataset.id ?? '') === categoryOf(sampleId()),
      );
      expect(sameCategory).toHaveLength(1);
      await solveCurrent();
    }
    expect(kinds).toEqual(Array.from({ length: ROUND_SIZE }, (_, i) => i < PICTURE_QUESTIONS));
    expect(root.querySelector('.round-end')).not.toBeNull();
  });

  it('does not switch to the kind questions because of wrong answers', async () => {
    for (let i = 0; i < 10; i++) {
      for (const card of wrongCards()) fire(card, 'pointerdown');
    }
    expect(isPicture()).toBe(true);
    await solveCurrent();
    expect(isPicture()).toBe(true);
  });

  it('asks only kind questions from the second round on, and starts again from the picture questions after leaving', async () => {
    for (let i = 0; i < ROUND_SIZE; i++) await solveCurrent();
    root.querySelector<HTMLButtonElement>('.continue-button')?.click();
    for (let i = 0; i < ROUND_SIZE; i++) {
      expect(isPicture()).toBe(false);
      await solveCurrent();
    }
    root.querySelector<HTMLButtonElement>('.quit-button')?.click();
    expect(onExit).toHaveBeenCalledTimes(1);
    // タイトル画面に戻って、はじめ直す（記録は残さない）
    start();
    expect(isPicture()).toBe(true);
  });

  it('shows the round end after 5 right answers; continue starts a new round, quit exits once', async () => {
    for (let i = 0; i < ROUND_SIZE; i++) await solveCurrent();
    expect(root.querySelector('.round-end')).not.toBeNull();
    root.querySelector<HTMLButtonElement>('.continue-button')?.click();
    expect(root.querySelector('.play-screen')).not.toBeNull();
    expect(cards()).toHaveLength(4);
    expect(dotsOn()).toBe(0);
    expect(asks().length).toBe(ROUND_SIZE + 1);

    for (let i = 0; i < ROUND_SIZE; i++) await solveCurrent();
    const stops = fake.audio.stop.mock.calls.length;
    root.querySelector<HTMLButtonElement>('.quit-button')?.click();
    root.querySelector<HTMLButtonElement>('.quit-button')?.click();
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(fake.audio.stop.mock.calls.length).toBe(stops + 1);
  });

  it('stops the sound and exits when the exit button is held during the voice; never moves on', async () => {
    const card = answerCard();
    if (!card) throw new Error('no answer card');
    const first = sampleId();
    fire(card, 'pointerdown');
    await flush();
    fake.pending.shift()?.resolve(true);
    await flush();
    expect(fake.pending.map((p) => p.url)).toEqual([`/chiiku/voice/ok-${card.dataset.id}.wav`]);
    const exit = root.querySelector('.exit-button');
    if (!exit) throw new Error('no exit button');
    fire(exit, 'pointerdown');
    await vi.advanceTimersByTimeAsync(1500);
    expect(fake.audio.stop).toHaveBeenCalled();
    expect(onExit).toHaveBeenCalledTimes(1);
    const before = asks().length;
    await vi.advanceTimersByTimeAsync(NEXT_GAP_MS * 10);
    await flush();
    expect(asks().length).toBe(before);
    expect(sampleId()).toBe(first);
  });

  it('does not move on when the exit button is held in the gap after the voice', async () => {
    const first = sampleId();
    const card = answerCard();
    const exit = root.querySelector('.exit-button');
    if (!card || !exit) throw new Error('no buttons');
    fire(exit, 'pointerdown');
    await vi.advanceTimersByTimeAsync(1200);
    fire(card, 'pointerdown');
    await fake.finish();
    await vi.advanceTimersByTimeAsync(300);
    expect(onExit).toHaveBeenCalledTimes(1);
    const before = fake.audio.play.mock.calls.length;
    await vi.advanceTimersByTimeAsync(NEXT_GAP_MS * 10);
    expect(fake.audio.play.mock.calls.length).toBe(before);
    expect(sampleId()).toBe(first);
  });

  it('moves on after the gap even when the sounds cannot be read, without showing an error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fake.audio.playToEnd.mockRejectedValue(new Error('HTTP 404'));
    const first = sampleId();
    const card = answerCard();
    if (!card) throw new Error('no answer card');
    fire(card, 'pointerdown');
    await flush();
    await vi.advanceTimersByTimeAsync(NEXT_GAP_MS);
    expect(sampleId()).not.toBe(first);
    expect(root.textContent).not.toMatch(/読み込め|エラー|HTTP/);
    expect(console.error).toHaveBeenCalled();
  });

  it('keeps playing when the question voice and the soft sound cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fake.audio.play.mockRejectedValue(new Error('HTTP 404'));
    const replay = root.querySelector('.replay');
    const wrong = wrongCards()[0];
    if (!replay || !wrong) throw new Error('no buttons');
    fire(replay, 'pointerdown');
    fire(wrong, 'pointerdown');
    await flush();
    expect(console.error).toHaveBeenCalledTimes(2);
    expect(root.textContent).not.toMatch(/読み込め|エラー|HTTP/);
    const first = sampleId();
    await solveCurrent();
    expect(sampleId()).not.toBe(first);
  });

  it('asks again with the replay button, but not while the answer is being praised', () => {
    const replay = root.querySelector('.replay');
    if (!replay) throw new Error('no replay button');
    fire(replay, 'pointerdown');
    expect(asks()).toHaveLength(2);
    const card = answerCard();
    if (!card) throw new Error('no answer card');
    fire(card, 'pointerdown');
    fire(replay, 'pointerdown');
    expect(asks()).toHaveLength(2);
  });

  it('keeps the exit, help, replay buttons and dots across questions', async () => {
    const exit = root.querySelector('.exit-button');
    const help = root.querySelector('.help');
    const replay = root.querySelector('.replay');
    const dots = root.querySelector('.progress');
    await solveCurrent();
    expect(root.querySelector('.exit-button')).toBe(exit);
    expect(root.querySelector('.help')).toBe(help);
    expect(root.querySelector('.replay')).toBe(replay);
    expect(root.querySelector('.progress')).toBe(dots);
  });
});

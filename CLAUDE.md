# CLAUDE.md

なかまさがし（nakama-match）で作業する際の指針。

作り方の詳しい説明と注意は `docs/development.md`。

## ブランチとプレビュー

- 機能ブランチから `develop` への PR を最初に作る。`develop` にマージすると、Cloudflare Access の受付の後ろに確認用のプレビューが固定の URL に自動で上がる（`.github/workflows/preview.yml`）
- 本番に出すときは、`develop` から `main` への PR をマージする（`deploy.yml` が本番に出す）
- `develop` と `main` へは、直接 push しない。マージは依頼者が行う。**例外は 1 つだけ**: 開いている `develop` → `main` の PR についたレビューの指摘に対応するときは、その PR のブランチである `develop` へ直接 push してよい（新しい PR は作らない。マージはしない）。機能の追加や、指摘以外の直しは、これまでどおり機能ブランチから `develop` への PR にする。`develop` へ push すると、確認用のプレビューが上がり直す
- `preview.yml` は `develop` への push と、`develop` を選んだ手動実行（`workflow_dispatch`）だけで動き、`wrangler deploy` は書かない。ankardo の `.claude/skills/new-game/preview.yml` の写しで、`wrangler.toml` の `preview_urls = true` は確認用プレビューのためである（本番の `workers.dev` は開かない）
- `develop` ができるまでの最初の PR（ゲームの公開そのもの）だけは `main` に向ける
- `production` environment に保護ルール（必須レビュアー）は設けていない（依頼者の判断）。`main` へのマージが、承認の待ちなしに、そのまま本番に出る。マージする前に、プレビューで確かめる
- `package-lock.json` は、CI と同じ npm（Node 22 の npm 10）で、`node_modules` の無い場所で作る（`npx npm@10 install --package-lock-only`）。手元の npm が違うと、`npm ci` が止まって本番デプロイが失敗する。出す前に `npx npm@10 ci` が通ることと、全パッケージに `integrity` があることを確かめる。詳しくは ankardo の `.claude/skills/new-game/SKILL.md`

## 共通部分（src/common/）とゲームの部分

- `src/common/`（素材の一覧の読み込み・音・長押し・タイトル画面・「？」・⏏・はねる動き・共通の見た目）は、知育ゲームで共通の部分。**このゲームだけの決まりを入れない**。このゲームの遊びは `src/game/` に書く
- `src/common/` は ankardo のひな形 `templates/chiiku-game/` の写しで、写した元は `template.md`。共通部分を直したら、ほかのゲームにも要るかを考え、要るなら ankardo のひな形にも同じ直しを入れる（PR を分ける）。要らないなら `src/game/` に置く

- 問題を出すゲームは、`src/common/` の区切りを使う。`ROUND_SIZE`（5 問）・`createProgressDots(total)`（正解した数を見せる点。点数ではない）・`showRoundEnd`（つづける／やめる。どちらも通常のタップ）
- 正解は `playCorrect(audio, 声の URL)`（音 → 声の順。`true` が返ったときだけ次へ進む。`false` は ⏏ などで切られた印）、間違いは `playWrong(audio)`。揺れは `createBouncer('wiggle', WIGGLE_MS)`。素材の URL は `assetUrl('voice/…')`

## 守ること（知育ゲームの決まり）

- 字が読めない子どもが遊ぶ。指示は声、ボタンは絵だけ。字を出すのは、親のための題・クレジット・「？」の説明だけ
- 時間制限・ゲームオーバー・点数を付けない。記録はサーバーにも端末にも残さない（`localStorage` も使わない）
- 最初に大きな「はじめる」ボタンを押してもらう。その**タッチの中で**（`await` の前に）`audio.unlock()` を呼ぶ。そうしないと iOS Safari は音を出さない（`showTitle` の `unlock` がそれを行う）
- 消音スイッチは無視しない（利用者の意思）。鳴らないときは、「？」で保護者に消音ボタンと音量を確かめてもらう。`audio.ts` の `unlock()` の決まりを変えない
- ゲームを終えるボタン（⏏）は長押し 1.5 秒で、タイトル画面に戻る（子どもが間違えて出ないように）。`createExitButton` を使う
- 触れて選ぶ絵・ボタンは `attachActivate(el, 処理)`（`src/common/activate.ts`）で受ける。触れた瞬間（pointerdown）・Enter／スペース・click だけの起動（スクリーンリーダーなど）のすべてに応え、同じ操作の click で 2 度呼ばない。自分で `pointerdown` と `keydown` を書かない
- タイトル画面の「はじめる」だけは `attachActivate` を使わず、`pointerup` と `click` の早い方で始める。iOS Safari は、触れた瞬間（`pointerdown`）では音の解禁を許さず、指を離したときから許すため。この順序（`started` の確認 → `unlock` → `onStart`、すべて同期）を変えない
- 押している間にボタンが外れたら、⏏ の長押しはその押下を取り消す（区切りの画面などの後に、同じボタンが戻っても終えない）
- 同じ絵を続けて叩いたら前の声を止めて最初から鳴らし、別の絵を叩いたら前の声を止める
- 素材は ankardo の `shared-assets/chiiku/` が正で、`public/chiiku/` はそのコピー。**手で直さない**。直すときは ankardo の素材を直し、`ankardo/scripts/copy-assets.sh chiiku . [--no-cry]` でコピーし直す（コピー元の commit は `chiiku-assets.md`）。鳴き声（`cry/`）を使わないゲームは `--no-cry` を付ける（CC BY-SA の録音を配らず、画面のクレジットも VOICEVOX の 1 行だけで済む）。クレジットは `public/chiiku/CREDITS.md`
- 種類は 21（たべもの 5）、種類キーは `sea`（みずのいきもの。金魚を含むため）。素材の一覧（`items.json`）を正とし、ゲーム側に一覧を書き写さない

## このゲームの遊びの決まり

- お手本の絵を 1 つ出し、4 枚の絵から「おなじ なかま」を選ぶ。1 回 5 問（`ROUND_SIZE`）。問題は `src/game/questions.ts` の `buildQuestions(file, pictureCount, random)` が作る
- 4 枚は、4 つの「なかま」（`src/game/families.ts` の `FAMILIES`: どうぶつ・むし・みずのいきもの・たべもの。**やさい（`vegetable`）とその他のたべもの（`food`）は 1 つにまとめる**）から必ず 1 枚ずつ。やさいとたべものを同じ 4 枚に並べない（2〜4 歳には境目が分かりにくいため。見分けさせる問題は作らない）。絵の一覧は `items.json` が正で、書き写さない
- 問題は 2 種類。**おなじ絵の問題**: お手本と同じ絵が 4 枚の中に 1 枚あり、それが答え。**なかまの問題**: お手本と同じ種類（`category`）の別の絵が答えで、お手本そのものは 4 枚に出さない
- 切り替え: 「はじめる」から遊ぶ間に、正解が `PICTURE_QUESTIONS`（3）になるまでは、おなじ絵の問題。そのあとは、なかまの問題（「つづける」の 2 回目からは全部）。正解の数は `startGame` の中だけに持ち、記録は残さない。タイトル画面に戻ると最初から。間違いは数えない
- 声は「おなじ なかまは どれ？」（`voice/nakama.wav`）だけ。どちらの問題でも同じで、問題が出るたびに自動で 1 回鳴らし、🔊 で聞き直せる
- 正解: 絵がはね、点が 1 つ灯り、`playCorrect`（正解の音 → `voice/ok-<答えの ID>.wav`）。鳴り終わってから `NEXT_GAP_MS`（500ms）後に次の問題。不正解: その絵が少し揺れ（`wiggle`）、`playWrong`。絵は消さない。点は変えない。すぐ選び直せる
- お手本は押せない絵で、色の違う枠を付ける。タッチしても何も起きない
- 5 問のあとは `showRoundEnd`（つづける／やめる）。⏏ の長押しで終えたら、声の途中でも、待ちの間でも、次の問題へ進まない
- 鳴き声（`cry/`）は使わない。`copy-assets.sh` に `--no-cry` を付け、クレジットは `VOICEVOX:ずんだもん` の 1 行だけ（詳細クレジットのページは持たない）

## 確認

```sh
npx vitest run && npx biome check . && npm run build
```

# なかまさがし Handover

## 進捗
作業: 幼児向け知育ゲーム
工程:
1. 共通素材を作る（forge のコピー・21 種類の絵・声・鳴き声・copy-assets.sh）（完了）
2. なまえタッチを作って公開する（完了）
3. ひな形を作り、残りの 8 本を作って公開する ← 今ここ（4 本目の nakama-match は実装済み。公開の手順が残っている）
段階: 実装（8 本中 3 本）
次にやること:
- ankardo のカタログに登録する（`site/content/games/nakama-match.json`・`_redirects`・スクリーンショット）
- `develop` を作り、プレビューが Access の後ろにあることを確かめる
- personal-work-hub のリンク集に足す

## 今の状態

- 遊びは実装済み。お手本の絵を 1 つ出し、4 枚から同じなかまを選ぶ。1 回遊ぶ間に正解が 3 つになるまでは、お手本と同じ絵を選ぶ問題、そのあとは同じ種類の別の絵を選ぶ問題。決まりは `CLAUDE.md` の「このゲームの遊びの決まり」
- 問題は `src/game/questions.ts`（4 枚は 4 つのなかまから 1 枚ずつ。やさいとその他のたべものは 1 つにまとめ、並べない）、遊びは `src/game/game.ts`
- 声は「おなじ なかまは どれ？」（`voice/nakama.wav`）だけ。鳴き声は使わない（`--no-cry`）。クレジットは `VOICEVOX:ずんだもん` の 1 行
- 素材（`public/chiiku/`）は、ankardo の `scripts/copy-assets.sh chiiku . --no-cry` で入れる。手で直さない
- 共通部分（`src/common/`）は ankardo のひな形の写し。レビューで挙がった共通部分の課題（`engines.node`・長押しの取り消し・deploy の並行実行）は、ankardo の ISSUES.md にある。ひな形を直してから写す

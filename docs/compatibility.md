# ブラウザ互換性 / Browser compatibility

## 自動テストで確認した環境

`0.1.2` を Windows で Playwright 1.65.1 を使って確認した結果です。通常入力、改行、フォームの暗黙送信にはブラウザを操作しました。遅延した最終入力や識別情報のないキー解放を含む日本語変換のイベント系列は、合成イベントで再現しました。

| ブラウザ | バージョン | 結果 |
| --- | --- | --- |
| Chrome（インストール済み） | 158.0.8127.89 | 11 件成功 |
| Playwright Firefox | 159.0 | 11 件成功 |
| Playwright WebKit（Windows ビルド） | 27.2 | 11 件成功 |

Playwright WebKit は Safari と別のテスト用ビルドです。合成イベントでは OS と日本語 IME の連携、候補ウィンドウ、仮想キーボードの操作を検証できません。実機での結果は [手動検証チェックリスト](manual-testing.md) で管理します。 [Playwright の WebKit 説明](https://playwright.dev/docs/browsers#webkit)

## Windows の Microsoft 日本語 IME で確認した結果

2026-11-28 に Windows 26H2（OS ビルド 26300.10075）で、Microsoft 日本語 IME のひらがな・ローマ字入力を使用しました。インストール済みのブラウザーに Windows のキー操作を送り、ローカルデモのイベントタイムラインと送信結果を確認しました。デモの「旧 WebKit の Enter 判定を使う」はオフにしました。

| ブラウザー | 変換確定の Enter | 次の通常 Enter | Esc で変換キャンセル | 単一行フォームの暗黙送信 |
| --- | --- | --- | --- | --- |
| Chrome 158.0.8127.89 | 確定のみ、送信 0 回 | チャット送信 1 回 | 元の値に戻り、追加送信 0 回 | 確定キーでは 0 回、約 101 ms 後の通常 Enter で 1 回 |
| Edge 158.0.4370.45 | 確定のみ、送信 0 回 | チャット送信 1 回 | 元の値に戻り、追加送信 0 回 | 確定キーでは 0 回、約 94 ms 後の通常 Enter で 1 回 |
| Firefox 161.0 | 未検証 | 未検証 | 未検証 | 未検証 |

Chrome と Edge では、確定時に `keydown`（`isComposing=true`）、`input`（`isComposing=true`、`insertCompositionText`）、`compositionend` の順を観測し、安定値通知は 1 回でした。通常 Enter の `keydown` は `isComposing=false` でした。Firefox は Windows の操作ツールが同ブラウザーの URL ポリシーに対応しておらず、デモを開く前に停止しました。上記の Playwright 結果は Firefox の実機確認に含めていません。

## 利用対象と確認事項

最低対応バージョンは設定していません。ブラウザには ESM と ES2020 相当の JavaScript、`addEventListener`、利用する入力欄での Composition Events と入力イベントが必要です。IME の動作は OS、キーボード、入力方式、ブラウザの組み合わせで変わります。

| 環境 | 観測されうる動作と扱い | 実機確認 |
| --- | --- | --- |
| デスクトップ Chrome / Edge | 確定 `input` が `compositionend` より先に届く系列をテスト済み | 上記の Windows 環境で確認済み |
| デスクトップ Firefox | 確定 `input` が `compositionend` より後に届く系列をテスト済み | 未実施 |
| macOS Safari / Web Apps | 確定 `keydown` が `compositionend` より後に届き、`isComposing` が偽の系列が報告されている。観測できる `229` があれば、オプトインで補う | 未実施 |
| iOS / iPadOS Safari | 確定、検索、改行、予測変換、音声入力のイベントが入力方式で異なる。画面上に送信ボタンを設置する | 未実施 |
| Android Chrome / Firefox | Gboard などで `key` が `Unidentified` または `Process` の場合がある。フォームの `submit` と安定値通知を併用する | 未実施 |
| Node.js SSR | ルート、`./core`、`./dom` の ESM import を配布 tarball から確認。`./core` は DOM 型なしでコンパイル可能 | 該当なし |

デスクトップの入力順序差と、Android の `key` の違いには以下の記録があります。 [UI Events Algorithms](https://www.w3.org/TR/uievents/event-algo.html#end-composition) · [WebKit #165004](https://bugs.webkit.org/show_bug.cgi?id=165004) · [#317127](https://bugs.webkit.org/show_bug.cgi?id=317127) · [#324380](https://bugs.webkit.org/show_bug.cgi?id=324380) · [Chromium #41368867](https://issues.chromium.org/issues/41368867) · [Firefox #1987471](https://bugzilla.mozilla.org/show_bug.cgi?id=1987471)

## 制約

- `legacyKeyCode229` は既定で無効です。有効にすると、合成終了から保留の解消までの間に Enter の `keyCode` が `229` だったときにガードが働きます。キーの関連を示す信号が欠けている場合や、確定キーが保留終了より後のタスクで届く場合には同じ判定ができません。
- 変換が終わった後、`code` のない `Process` や `Unidentified` の `keyup` で、押下中として観測しているキーが確定 Enter だけなら、その解放と推定します。後続の Enter リピートには確定キーのガードが働きます。
- `shouldSubmit` は送信の起点を復元できません。キーイベントを観測できないときは `blockWhileSettling` で短い保留中の送信を抑制できます。この設定ではその間のボタンクリックも抑制されます。
- `compositionend` の `data` と開始・終了時の値から確定やキャンセルを推定します。同じ文字への再変換や、観測値が欠けた系列では `unknown` を返します。終了処理の後に変換に対応する最終値が届いた場合は、安定値を追加で通知します。照合条件は [API](API.md) に記載しています。
- ソフトキーボードでは、フォーム検索ボタンや `onStableInput` の確定後処理を使えるようにします。`Unidentified` 単独から Enter や確定を推定することはできません。

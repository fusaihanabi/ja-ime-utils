# 利用例 / Examples

| 環境 | サンプル |
| --- | --- |
| Vanilla JS | [vanilla.html](vanilla.html) と [vanilla.js](vanilla.js)。郵便番号欄でマスク、正規化、検証を組み合わせる |
| React | [ChatForm.tsx](ChatForm.tsx)。非制御の `textarea` で Enter 送信と安定したプレビューを実装する |
| Vue 3 | [SearchForm.vue](SearchForm.vue)。ネイティブの暗黙送信と安定した検索語のプレビューを使う |

Vanilla JS 例は npm のモジュール指定を解決できる Vite 等の開発サーバーで開いてください。`ja-ime-utils`、`normalize-ja-input`、`ja-form-validators`、`ja-input-mask` を例のプロジェクトにインストールします。未公開のパッケージはそれぞれで `npm pack` を実行し、生成された `.tgz` をインストールできます。

マスク例は `ja-input-mask/core` の純粋関数を使い、アプリが `onStableInput` で値と選択範囲を更新します。同じ欄に `attachInputMask` を重ねると、両方が独立に終了処理をスケジュールするため、値変更はどちらか一方に任せてください。処理順はマスク、正規化、検証です。

Use a development server such as Vite for the Vanilla JS example. Install the four libraries in the example project. For unpublished packages, use the tarballs created by `npm pack`. The example delegates edits to a single callback and keeps validation out of active composition. React and Vue use native field refs and clean up with `destroy()` on unmount.

# ja-ime-utils

[English](README.en.md) · [ライブデモ](https://fusaihanabi.github.io/ja-ime-utils/) · [GitHub](https://github.com/fusaihanabi/ja-ime-utils) · [API](docs/API.md) · [関連ライブラリ](#関連ライブラリ)

日本語 IME を使う Web フォーム向けの TypeScript ライブラリです。変換確定の Enter をアプリの送信操作から区別し、正規化、検証、マスクを合成途中の値に適用しないようにできます。

ランタイム依存ゼロの ESM です。`./core` は DOM 型なしで使えます。`./dom` とルートのエントリーは SSR で import でき、ブラウザで `attachImeController` を呼んだ要素だけを監視します。

## インストール

リポジトリで `npm ci` と `npm pack` を実行し、生成した `ja-ime-utils-0.1.1.tgz` をアプリにインストールできます。

```sh
npm install ./ja-ime-utils-0.1.1.tgz
```

npm レジストリで公開された後は `npm install ja-ime-utils` で導入できます。

### ブラウザーから読み込む

公開デモの ESM を `<script type="module">` から読み込めます。この URL は GitHub Pages の更新に追随します。

```js
import { attachImeController } from 'https://fusaihanabi.github.io/ja-ime-utils/lib/index.js'
```

手元のビルドを使う場合は、`npm run build` で生成した `dist/` を静的サーバーに置き、`./dist/index.js` を読み込みます。npm で `0.1.1` が公開された後は、`https://cdn.jsdelivr.net/npm/ja-ime-utils@0.1.1/dist/index.js` または `https://unpkg.com/ja-ime-utils@0.1.1/dist/index.js` でバージョンを固定できます。

## チャットの Enter 送信

```html
<form id="chat">
  <label>メッセージ <textarea name="message" required></textarea></label>
  <button type="submit">送信</button>
</form>
```

```js
import { attachImeController, shouldSubmit } from 'ja-ime-utils'

const form = document.querySelector('#chat')
const field = form.querySelector('textarea')
const ime = attachImeController(field, {
  enter: { legacyKeyCode229: true },
  onEnter(event) {
    event.preventDefault()
    form.requestSubmit()
  },
  onStableInput({ value }) {
    updatePreview(value.trim())
  },
})

function submit(event) {
  const allowed = shouldSubmit(event, ime.getState())
  event.preventDefault()
  if (allowed) sendMessage(field.value)
}

form.addEventListener('submit', submit)

// アンマウント時に、両方のリスナーを解除する。
function dispose() {
  form.removeEventListener('submit', submit)
  ime.destroy()
}
```

`updatePreview` と `sendMessage` はアプリ側の関数です。既定のショートカットは修飾なし、リピートなしの Enter です。Shift+Enter はこの例の `textarea` で改行に使えます。`legacyKeyCode229` は旧来の WebKit のイベント順序を扱う例として有効にしています。設定を省略した場合、`keyCode` は判定に使いません。

検索フォームの暗黙送信を使う場合は `onEnter` を指定せず、アプリの `submit` ハンドラーで同じ判定を適用します。`shouldSubmit` は `preventDefault()` より先に呼び出してください。ソフトキーボード向けにも操作できる送信ボタンを残します。

## 入力処理

`onStableInput` は通常の `input` と、変換終了後に観測した値の変更を通知します。コールバックで `normalize-ja-input`、`ja-form-validators`、`ja-input-mask/core` を呼び出せます。ライブラリの DOM アダプターは値とキャレットを読み取り専用として扱います。

`onCompositionEnd` は `committed`、`canceled`、`unknown` の推定結果を通知します。IME の内部状態、ソフトキーボードによる操作意図、読み仮名は Web イベントだけでは確定できません。

## ライブデモ

チャット欄や郵便番号欄で日本語 IME を使うと、変換状態、Enter の送信判定、安定値の通知をタイムラインで確認できます。ローカルでは `npm run demo` で起動します。[公開デモ](https://fusaihanabi.github.io/ja-ime-utils/) · [デモのソース](demo/index.html)

## 関連ライブラリ

日本語フォームでは、`ja-ime-utils` で入力処理のタイミングを決め、マスク、正規化、検証を組み合わせられます。[Vanilla JS の連携例](examples/README.md)

| ライブラリ | 用途 | リンク |
| --- | --- | --- |
| `normalize-ja-input` | 全角・半角、空白、ハイフンなどの表記ゆれを正規化 | [GitHub](https://github.com/fusaihanabi/normalize-ja-input) · [ライブデモ](https://fusaihanabi.github.io/normalize-ja-input/) |
| `ja-form-validators` | 郵便番号、電話番号、フリガナなどの入力を検証 | [GitHub](https://github.com/fusaihanabi/ja-form-validators) · [ライブデモ](https://fusaihanabi.github.io/ja-form-validators/) |
| `tiny-ja-date` | 日本語の日付・相対日付の表示と、営業日の計算 | [GitHub](https://github.com/fusaihanabi/tiny-ja-date) · [ライブデモ](https://fusaihanabi.github.io/tiny-ja-date/) |
| `ja-input-mask` | 郵便番号、電話番号、日付などを入力欄で整形 | [GitHub](https://github.com/fusaihanabi/ja-input-mask) · [ライブデモ](https://fusaihanabi.github.io/ja-input-mask/) |
| `ja-char-check` | Shift_JIS・CP932 などで使える文字とバイト数を確認 | [GitHub](https://github.com/fusaihanabi/ja-char-check) · [ライブデモ](https://fusaihanabi.github.io/ja-char-check/) |
| `tiny-ja-money` | 日本円の金額の読み取り・整形と、税額・按分の計算 | [GitHub](https://github.com/fusaihanabi/tiny-ja-money) · [ライブデモ](https://fusaihanabi.github.io/tiny-ja-money/) |
| `ja-zengin-utils` | 全銀カナを検証し、総合振込の固定長ファイルを生成・解析 | [GitHub](https://github.com/fusaihanabi/ja-zengin-utils) · [ライブデモ](https://fusaihanabi.github.io/ja-zengin-utils/) |

シリーズの案内は [Fusai Hanabi OSS](https://dl.fusai-hanabi.com/) にあります。

## ドキュメントと開発

- [API](docs/API.md)
- [設計と出典](docs/design.md)
- [ブラウザ互換性](docs/compatibility.md)
- [実機の手動検証](docs/manual-testing.md)
- [Vanilla JS、React、Vue と姉妹ライブラリの利用例](examples/README.md)

```sh
npm ci
npm run typecheck
npm test
npx playwright install chromium firefox webkit
npm run test:browser
npm run check:package
npm run demo
```

`npm run demo` は `http://127.0.0.1:4173/` でイベントタイムラインを表示します。`npm run build:demo` は GitHub Pages 向けの静的ファイルを `.pages/` に出力します。Pages のワークフローは手動起動です。

MIT · Fusai Hanabi

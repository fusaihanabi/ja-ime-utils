# 調査と設計

## 姉妹ライブラリ

| ライブラリ | ローカル実装で確認したこと | 本ライブラリとの接点 |
| --- | --- | --- |
| [normalize-ja-input](https://github.com/fusaihanabi/normalize-ja-input) | 値と型付きオプションを受け取る名前付き ESM 関数。Vitest と tarball の検証を備える | 安定した値を正規化する |
| [ja-form-validators](https://github.com/fusaihanabi/ja-form-validators) | `isPostalCodeJP` などの真偽ヘルパーと、理由を持つ判別可能な結果型。Vitest、宣言ファイル、パッケージ利用側の検証 | 正規化後の値を検証する |
| [tiny-ja-date](https://github.com/fusaihanabi/tiny-ja-date) | 対象を限定した名前付き関数、型付きオプション、`createBusinessCalendar` ファクトリー、Vitest、ES2020 の ESM | ファクトリーと明示的なオプションを踏襲する |
| [ja-input-mask](https://github.com/fusaihanabi/ja-input-mask) | ローカルの `0.1.0` を確認。`./core` と `./dom`、`createInputMask` と `attachInputMask`、`node:test` と Playwright、DOM の解除 API | マスク処理そのものは `createInputMask` に委ね、IME を見て適用時期を決める |

名前付きエクスポート、strict TypeScript、ESM と宣言ファイルを共通の方針にし、状態機械と DOM を分ける構成は `ja-input-mask` に合わせた。通常の判定は真偽値と判別可能な結果型で表す。対応外の DOM 要素を接続した場合だけ `TypeError` とする。

## 標準仕様

- UI Events では `compositionstart`、0 回以上の `compositionupdate`、`compositionend` の順を定義する。`KeyboardEvent.isComposing` と `InputEvent.isComposing` はイベント発生時のセッションの観測値。UI Events の例では、変換を終了する `keydown` は `compositionend` より先に発生し、`isComposing` が真になる。`CompositionEvent.data` は合成テキストで、確定時には確定された文字列を、キャンセル時には空文字列を受け取る場合がある。個別イベントには IME 内部の変換状態や読み仮名の専用フィールドがない。 [UI Events](https://www.w3.org/TR/uievents/#events-compositionevents)
- `beforeinput` は編集前、`input` は編集後に発生する。Input Events Level 2 の `insertCompositionText` による `beforeinput` はキャンセル不可。本ライブラリは `beforeinput` を確定の証拠として使わず、編集中のイベントをキャンセルしない。正規化・検証・マスクには値を観測した後の通知を用いる。 [Input Events Level 2](https://www.w3.org/TR/input-events-2/#events-inputevents)
- フォームの暗黙送信では、既定の送信ボタンがアクティベートされる場合がある。`SubmitEvent.submitter` は送信元のコントロールを示すが、同じボタンを使った暗黙送信とクリックを区別する情報はない。送信ガードはアプリの `submit` リスナーで使い、明示ボタンを残す。 [HTML Standard](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#implicit-submission)

## 実装差と互換性対策

- W3C のアルゴリズム文書には macOS の観測として、Chrome で最終 `input` が `compositionend` の前、Firefox では後に届く場合が記録されている。両順序を扱い、ブラウザ名による分岐を設けない。 [UI Events Algorithms](https://www.w3.org/TR/uievents/event-algo.html#end-composition)
- WebKit では `compositionend` の後に確定キーが `isComposing: false` で届く事例がある。正しい順序を既定にする修正と、その設定の無効化の双方が記録されている。影響する環境向けに、終了処理の保留中に限って `legacyKeyCode229: true` を選べる。通常 Enter を時間幅で一律に抑止せず、UA 判定も行わない。 `keyCode` は互換目的の非推奨 API。 [WebKit #165004](https://bugs.webkit.org/show_bug.cgi?id=165004) · [#311717](https://bugs.webkit.org/show_bug.cgi?id=311717) · [#317127](https://bugs.webkit.org/show_bug.cgi?id=317127)
- Android の Gboard などではキー名が `Process` や `Unidentified` になる場合がある。ソフトキーボードの操作を物理 Enter と同一視せず、入力通知と画面のボタンを利用する。iOS の音声入力では composition イベントを伴わない報告もあり、通常の `input` として読む。 [Chromium #41368867](https://issues.chromium.org/issues/41368867) · [Firefox #1987471](https://bugzilla.mozilla.org/show_bug.cgi?id=1987471) · [WebKit #261764](https://bugs.webkit.org/show_bug.cgi?id=261764)
- `ime-safe` v0.2.0 は状態を持たないキー判定と任意の React フックを提供する。キー判定では `isComposing`、`keyCode === 229`、`key === 'Process'` を確認し、受理した Enter の既定動作は初期設定でキャンセルする。本プロジェクトは要素ごとのセッションと入力処理の通知を提供し、`229` は保留中の Enter に限定して明示的に有効化する。フォームの既定動作をキャンセルするかは呼び出し側が決める。 [ime-safe](https://github.com/Yoshiyuki-Iwasaki/ime-safe) · [npm の ime-safe](https://www.npmjs.com/package/ime-safe)
- `eslint-plugin-ime-safe-form` は、合成を考慮しないキー操作の実装パターンを静的に検査する。`assistant-ui` の報告は、WebKit の順序差が React 以外の入力欄でも現れる事例を記録している。互換条件は WebKit の報告を参照し、自動テストでは標準順序と逆順序を再現する。 [eslint-plugin-ime-safe-form](https://github.com/hiroya-uga/eslint-plugin-ime-safe-form) · [assistant-ui #8319](https://github.com/assistant-ui/assistant-ui/issues/8319)
- React の `onChange` は入力に追随する。例では DOM の ref を使い、安定後の副作用だけをコールバックへ移す。Vue の `v-model` は合成途中のモデル更新を保留し、実装は合成終了時に通常の `Event('input')` を発行する。通知の重複を避けるため、例では DOM アダプターを唯一の入力通知源にする。 [React input](https://react.dev/reference/react-dom/components/input) · [React イベント実装](https://github.com/react/react/blob/main/packages/react-dom-bindings/src/events/plugins/BeforeInputEventPlugin.js) · [Vue Form Input Bindings](https://vuejs.org/guide/essentials/forms.html) · [Vue vModelText](https://github.com/vuejs/core/blob/main/packages/runtime-dom/src/directives/vModel.ts)

## 状態遷移

| 状態 | 入力 | 遷移と処理 |
| --- | --- | --- |
| 通常 | `compositionstart` / `compositionupdate` | 合成中へ。明示的な開始で観測した値を比較の基準にする |
| 通常 | `input.isComposing === true` | `input` 由来の合成中へ。後続の通常 `input` でも復帰できる |
| 合成中 | `keydown`（Enter） | IME に関連する押下として保持する。キーの既定動作はブラウザに任せる |
| 合成中 | `compositionend` | 終了処理を保留。後続の合成入力をまとめる |
| 保留 | 互換条件に合う Enter | 同じく押下を保持する。押下状態は終了処理から独立し、キーリピートを抑える |
| 保留 | 期限到達・別の入力 | 観測値を通知する。別の入力がすでに値を更新した場合、安定値通知は新しい値に対して 1 回行う |
| 合成中・保留 | `blur` | 押下を解放する。終了をまだ観測していない合成は破棄し、終了を観測済みなら保留を維持する |
| すべて | `reset` / `destroy` | 状態と保留を消去する。`destroy` は購読および DOM リスナーも解除する |

確定・キャンセルの分類は開始時の値、終了後の値、および `data` から行う推定。変換取り消し後の復元値が別のタスクに届くなど、観測できる系列には限界がある。タイミングは [API](API.md) と [ブラウザ互換性](compatibility.md) に記載した。

## フリガナ入力補助の評価

将来、`compositionupdate.data` に見えた仮名を編集可能なフリガナ欄の候補にすることは可能。IME が早期に漢字や予測候補を返す場合、貼り付けで合成が発生しない場合、再変換で原文と読みの対応が変わる場合、途中編集で範囲が移動する場合には候補が欠落・不一致になる。実装前に、手入力を上書きしない提案 UI と、確定済み部分との範囲対応を実機で検証する。初版の公開 API には含めない。

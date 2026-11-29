# ja-ime-utils

[日本語](README.md) · [Live demo](https://fusaihanabi.github.io/ja-ime-utils/) · [GitHub](https://github.com/fusaihanabi/ja-ime-utils) · [API](docs/API.md) · [Related libraries](#related-libraries)

TypeScript utilities for web forms used with Japanese IMEs. Distinguish composition-confirming Enter from an application shortcut, and run validation, normalization, or masking once the field value is stable.

The package is an ESM with zero runtime dependencies. Import `ja-ime-utils/core` to use the state machine without DOM types. The root and DOM entry points can be imported during SSR. Listeners are installed on the field when you call `attachImeController` in the browser.

## Install

Run `npm ci` and `npm pack` in the checkout to create `ja-ime-utils-0.1.2.tgz`, then install that file in your app.

```sh
npm install ./ja-ime-utils-0.1.2.tgz
```

Once the package is available on the npm registry, install it with `npm install ja-ime-utils`.

### Browser ESM

Import the public demo's ESM from a `<script type="module">`. This URL follows the current GitHub Pages deployment.

```js
import { attachImeController } from 'https://fusaihanabi.github.io/ja-ime-utils/lib/index.js'
```

To use your own build, run `npm run build`, serve the generated `dist/` on a static server, and import `./dist/index.js`. Once `0.1.2` is published to npm, use `https://cdn.jsdelivr.net/npm/ja-ime-utils@0.1.2/dist/index.js` or `https://unpkg.com/ja-ime-utils@0.1.2/dist/index.js` to pin that version.

## Chat shortcut

Use a labelled `<textarea>` and a visible submit button within a form.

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

function dispose() {
  form.removeEventListener('submit', submit)
  ime.destroy()
}
```

`updatePreview` and `sendMessage` belong to your app. The default shortcut accepts unmodified, non-repeated Enter. Shift+Enter retains the textarea's newline behavior. The opt-in `legacyKeyCode229` setting handles a specific legacy WebKit event sequence. By default, the library does not use `keyCode`.

For a single-line search form, omit `onEnter` and apply the same `shouldSubmit` check to native form submission. Call it before `preventDefault()`. Keep a submit button available for touch, keyboard, and assistive technology.

## Processing input

`onStableInput` receives ordinary inputs and observed value changes after composition. Use it to integrate `normalize-ja-input`, `ja-form-validators`, or the pure functions in `ja-input-mask/core`. The adapter observes the field and leaves edits to your app.

`onCompositionEnd` reports an inferred `committed`, `canceled`, or `unknown` outcome. Browser events give limited visibility into an IME's state, the intent behind a software keyboard action, and the phonetic reading of text.

## Live demo

Try Japanese input in the chat and postal code forms. The timeline shows composition state, Enter submission decisions, and stable-input notifications. Run `npm run demo` to try it locally. [Live demo](https://fusaihanabi.github.io/ja-ime-utils/) · [Demo source](demo/index.html)

## Related libraries

Use `ja-ime-utils` to control when input processing runs, then combine it with masking, normalization, or validation as needed. [Vanilla JS integration example](examples/README.md)

| Library | Use case | Links |
| --- | --- | --- |
| `normalize-ja-input` | Normalize fullwidth and halfwidth characters, spaces, and hyphens | [GitHub](https://github.com/fusaihanabi/normalize-ja-input) · [Live demo](https://fusaihanabi.github.io/normalize-ja-input/) |
| `ja-form-validators` | Validate postal codes, phone numbers, furigana, and other Japanese form inputs | [GitHub](https://github.com/fusaihanabi/ja-form-validators) · [Live demo](https://fusaihanabi.github.io/ja-form-validators/) |
| `tiny-ja-date` | Format Japanese dates and relative dates and calculate business days | [GitHub](https://github.com/fusaihanabi/tiny-ja-date) · [Live demo](https://fusaihanabi.github.io/tiny-ja-date/) |
| `ja-input-mask` | Format postal codes, phone numbers, and dates as users edit fields | [GitHub](https://github.com/fusaihanabi/ja-input-mask) · [Live demo](https://fusaihanabi.github.io/ja-input-mask/) |
| `ja-char-check` | Check character compatibility and byte length for encodings such as Shift_JIS and CP932 | [GitHub](https://github.com/fusaihanabi/ja-char-check) · [Live demo](https://fusaihanabi.github.io/ja-char-check/) |
| `tiny-ja-money` | Parse, format, and calculate yen amounts, including tax and splits | [GitHub](https://github.com/fusaihanabi/tiny-ja-money) · [Live demo](https://fusaihanabi.github.io/tiny-ja-money/) |
| `ja-zengin-utils` | Validate Zengin kana and read or write fixed-width bulk transfer files | [GitHub](https://github.com/fusaihanabi/ja-zengin-utils) · [Live demo](https://fusaihanabi.github.io/ja-zengin-utils/) |

See [Fusai Hanabi OSS](https://dl.fusai-hanabi.com/) for the series.

## Docs and development

- [API](docs/API.md)
- [Design and sources in Japanese](docs/design.md)
- [Browser compatibility](docs/compatibility.md)
- [Manual device checklist](docs/manual-testing.md)
- [Vanilla JS, React, Vue and sibling-library examples](examples/README.md)

```sh
npm ci
npm run typecheck
npm test
npx playwright install chromium firefox webkit
npm run test:browser
npm run check:package
npm run demo
```

`npm run demo` serves the event timeline at `http://127.0.0.1:4173/`. `npm run build:demo` writes a GitHub Pages-ready site to `.pages/`. The Pages workflow uses manual dispatch.

MIT · Fusai Hanabi

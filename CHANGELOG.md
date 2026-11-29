# Changelog

## 0.1.2

- Report a matching final composition input after settlement without reopening composition or blocking the next Enter.
- Recover from an unidentified IME Enter release when no other observed key could account for it, while keeping IME Enter repeats guarded.
- Verify the npm tarball when the package check inherits npm's dry-run setting.

## 0.1.1

- Link the public repository and GitHub Pages demo from the READMEs and demo navigation.
- Add GitHub and live demo links for `ja-input-mask`, `ja-char-check`, `tiny-ja-money`, and `ja-zengin-utils`.
- Document the browser ESM entry point on GitHub Pages and update the npm archive and CDN examples for 0.1.1.

## 0.1.0

- Add a DOM-free IME state controller and a text-field DOM adapter.
- Add Enter and form-submit predicates with modifier, repeat, and opt-in legacy WebKit handling.
- Coalesce composition-related input and expose stable-value and inferred composition-end callbacks.
- Add TypeScript declarations, a dependency-free ESM package, and a GitHub Pages event demo.
- Add browser and state-transition tests, bilingual READMEs, and examples for Vanilla JS, React, and Vue.

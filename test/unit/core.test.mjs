import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { createImeController, isImeComposing, shouldHandleEnter, shouldSubmit } from '../../dist/core.js'

const enter = { type: 'keydown', key: 'Enter' }
const release = { type: 'keyup', key: 'Enter' }

function fixture(options = {}) {
  const end = []
  const commits = []
  const stable = []
  const controller = createImeController({
    onCompositionEnd: (result) => end.push(result),
    onCompositionCommit: (result) => commits.push(result),
    onStableInput: (result) => stable.push(result),
    ...options,
  })
  const feed = (...events) => events.forEach((event) => controller.handleEvent(event))
  return { controller, feed, commits, stable, end }
}

test('keyboard policy allows unmodified Enter, with opt-in modifiers and repeats', () => {
  assert.equal(shouldHandleEnter(enter), true)
  assert.equal(shouldHandleEnter({ ...enter, key: 'Process', code: 'Enter' }), false)
  assert.equal(shouldHandleEnter({ ...enter, defaultPrevented: true }), false)
  assert.equal(shouldHandleEnter({ ...enter, shiftKey: true }), false)
  assert.equal(shouldHandleEnter({ ...enter, shiftKey: true }, undefined, { modifiers: { shiftKey: true } }), true)
  assert.equal(shouldHandleEnter({ ...enter, shiftKey: true, ctrlKey: true }, undefined, { modifiers: { shiftKey: true } }), false)
  assert.equal(shouldHandleEnter({ ...enter, ctrlKey: true }, undefined, { modifiers: 'any' }), true)
  assert.equal(shouldHandleEnter({ ...enter, repeat: true }), false)
  assert.equal(shouldHandleEnter({ ...enter, repeat: true }, undefined, { allowRepeat: true }), true)
  assert.equal(shouldSubmit({ defaultPrevented: true }), false)
})

test('keydown before compositionend guards the commit, its repeats and implicit submit', () => {
  const { controller, feed, commits, stable } = fixture()
  feed({ type: 'compositionstart', value: '' }, { type: 'compositionupdate' })
  assert.equal(isImeComposing({ isComposing: false }, controller.getState()), true)
  feed({ type: 'input', value: 'にほん', isComposing: true }, enter)
  assert.equal(shouldHandleEnter(enter, controller.getState()), false)
  assert.equal(shouldSubmit({}, controller.getState()), false)
  feed({ type: 'input', value: '日本', isComposing: true }, { type: 'compositionend', value: '日本', data: '日本' })
  assert.equal(controller.getState().isComposing, false)
  assert.equal(controller.getState().isSettling, true)
  controller.flushComposition()
  feed({ ...enter, repeat: true })
  assert.equal(shouldHandleEnter(enter, controller.getState(), { allowRepeat: true }), false)
  assert.equal(shouldSubmit({}, controller.getState(), { allowRepeat: true }), false)
  feed(release, enter)
  assert.equal(shouldHandleEnter(enter, controller.getState()), true)
  assert.equal(shouldSubmit({}, controller.getState()), true)
  assert.deepEqual(commits, [{ outcome: 'committed', data: '日本', startValue: '', value: '日本' }])
  assert.deepEqual(stable, [{ source: 'composition', value: '日本', composition: commits[0] }])
})

test('compositionend before keydown recognizes legacy 229 only with opt-in and a pending end', () => {
  const legacy = { ...enter, keyCode: 229, isComposing: false }
  const options = { legacyKeyCode229: true }
  for (const enabled of [false, true]) {
    const { controller, feed } = fixture({ enter: enabled ? options : {} })
    feed({ type: 'compositionstart', value: '' }, { type: 'compositionend', value: '青', data: '青' })
    assert.equal(shouldHandleEnter(enter, controller.getState(), options), true)
    assert.equal(shouldSubmit({}, controller.getState(), { blockWhileSettling: true }), false)
    feed(legacy)
    assert.equal(shouldSubmit({}, controller.getState()), !enabled)
    assert.equal(shouldHandleEnter(legacy, controller.getState(), enabled ? options : {}), !enabled)
    feed(release)
    controller.flushComposition()
    feed(legacy)
    assert.equal(shouldHandleEnter(legacy, controller.getState(), options), true)
  }
})

test('physical Enter can be tracked during composition even when key is Process', () => {
  const { controller, feed } = fixture()
  feed({ ...enter, key: 'Process', code: 'NumpadEnter', isComposing: true })
  assert.equal(shouldSubmit({}, controller.getState()), false)
  feed({ ...release, key: 'Process', code: 'NumpadEnter' })
  assert.equal(shouldSubmit({}, controller.getState()), true)
})

test('an unidentified release clears an isolated IME Enter while still guarding its repeats', () => {
  const { controller, feed } = fixture()
  const options = { allowRepeat: true }
  const confirm = { ...enter, code: 'Enter' }
  const repeat = { ...confirm, repeat: true }
  feed({ type: 'compositionstart', value: '' }, confirm, { type: 'compositionend', value: '日', data: '日' })
  controller.flushComposition()
  assert.equal(shouldSubmit({}, controller.getState()), false)

  feed({ type: 'keyup', key: 'Process' })
  assert.equal(shouldSubmit({}, controller.getState()), true)
  feed(repeat)
  assert.equal(shouldHandleEnter(repeat, controller.getState(), options), false)
  assert.equal(shouldSubmit({}, controller.getState(), options), false)

  feed({ type: 'keyup', key: 'Unidentified', code: 'Unidentified' }, confirm, repeat)
  assert.equal(shouldHandleEnter(repeat, controller.getState(), options), true)
  assert.equal(shouldSubmit({}, controller.getState(), options), true)
})

test('an ambiguous or unrelated release cannot clear an IME Enter when another key may have been released', () => {
  const { controller, feed } = fixture()
  feed({ type: 'compositionstart', value: '' }, { type: 'keydown', key: 'Shift', code: 'ShiftLeft' },
    { ...enter, code: 'NumpadEnter' }, { type: 'compositionend', value: '日', data: '日' })
  controller.flushComposition()

  feed({ type: 'keyup', key: 'Process' })
  assert.equal(shouldSubmit({}, controller.getState()), false)
  feed({ type: 'keyup', key: 'Process', code: 'ShiftLeft' }, { ...release, code: 'Enter' })
  assert.equal(shouldSubmit({}, controller.getState()), false)
  feed({ ...release, key: 'Process', code: 'NumpadEnter' })
  assert.equal(shouldSubmit({}, controller.getState()), true)
})

test('native repeat guard can be disabled separately from the shortcut repeat policy', () => {
  const { controller, feed } = fixture()
  feed({ ...enter, repeat: true })
  assert.equal(shouldSubmit({}, controller.getState()), false)
  assert.equal(shouldSubmit({}, controller.getState(), { allowRepeat: true }), true)
  feed(release)
  assert.equal(shouldSubmit({}, controller.getState()), true)
})

test('folds composition input arriving after the end and ignores duplicate start, end and tail', () => {
  const { controller, feed, end, stable } = fixture()
  const start = { type: 'compositionstart', value: '旧' }
  const finish = { type: 'compositionend', value: '旧にほん', data: '日本' }
  const tail = { type: 'input', value: '旧日本', inputType: 'insertCompositionText', isComposing: true }
  feed(start, { ...start, value: '旧に' }, finish, finish, tail, tail)
  assert.deepEqual(stable, [])
  controller.flushComposition()
  controller.flushComposition()
  feed(tail, finish)
  assert.equal(controller.getState().isComposing, false)
  assert.deepEqual(end, [{ outcome: 'committed', data: '日本', startValue: '旧', value: '旧日本' }])
  assert.deepEqual(stable.map(({ value }) => value), ['旧日本'])
})

test('a matching final input after flush updates the stable value without reopening composition', () => {
  for (const [startValue, data, inputType] of [
    ['旧', '日本', 'insertFromComposition'],
    ['', null, 'insertCompositionText'],
  ]) {
    const { controller, feed, end, commits, stable } = fixture()
    const value = startValue + '日本'
    const tail = { type: 'input', value, inputType, data, isComposing: true }
    feed({ type: 'compositionstart', value: startValue },
      { type: 'compositionend', value: startValue + 'にほん', data: '日本' })
    controller.flushComposition()
    feed(tail, tail, enter)

    assert.equal(controller.getState().isComposing, false)
    assert.equal(shouldHandleEnter(enter, controller.getState()), true)
    assert.equal(end.length, 1)
    assert.equal(commits.length, 1)
    assert.deepEqual(stable, [
      { source: 'composition', value: startValue + 'にほん', composition: end[0] },
      { source: 'input', value, inputType },
    ])
  }
})

test('an unrelated edit, new composition, or blur ends eligibility for a late correction', () => {
  for (const intervening of [
    { type: 'input', value: '貼付', inputType: 'insertFromPaste' },
    { type: 'compositionstart', value: 'にほん' },
    { type: 'blur' },
  ]) {
    const { controller, feed, stable } = fixture()
    feed({ type: 'compositionstart', value: '' }, { type: 'compositionend', value: 'にほん', data: '日本' })
    if (intervening.type === 'blur') feed(intervening)
    controller.flushComposition()
    if (intervening.type !== 'blur') feed(intervening)
    feed({ type: 'input', value: '日本', inputType: 'insertCompositionText', data: '日本', isComposing: true })

    assert.equal(controller.getState().isComposing, true)
    assert.deepEqual(stable.map(({ value }) => value), intervening.type === 'input' ? ['にほん', '貼付'] : ['にほん'])
  }
})

test('missing data in a late composing input requires an empty starting value', () => {
  const { controller, feed, stable } = fixture()
  feed({ type: 'compositionstart', value: '旧' }, { type: 'compositionend', value: '旧にほん', data: '日本' })
  controller.flushComposition()
  feed({ type: 'input', value: '旧日本', inputType: 'insertCompositionText', isComposing: true })

  assert.equal(controller.getState().isComposing, true)
  assert.deepEqual(stable.map(({ value }) => value), ['旧にほん'])
})

test('ordinary edit after composition is processed with its own current value', () => {
  const { feed, stable, end } = fixture()
  feed({ type: 'compositionstart', value: '' }, { type: 'compositionend', value: '日', data: '日' },
    { type: 'input', value: '日本', inputType: 'insertFromPaste' })
  assert.equal(end[0].value, '日')
  assert.deepEqual(stable, [{ source: 'input', value: '日本', inputType: 'insertFromPaste' }])
})

test('coalesces untyped, historical and matching insertText variants during the settling window', () => {
  const { controller, feed, stable } = fixture()
  feed({ type: 'compositionstart', value: '' }, { type: 'compositionend', value: 'に', data: '日' },
    { type: 'input', value: 'に', inputType: 'deleteCompositionText' },
    { type: 'input', value: '日', inputType: 'insertText', data: '日' }, { type: 'input', value: '日' })
  controller.flushComposition()
  assert.deepEqual(stable.map(({ source, value }) => [source, value]), [['composition', '日']])
})

test('observed cancel, unchanged candidate and ambiguous changed edit have distinct outcomes', () => {
  const { controller, feed, stable, commits, end } = fixture()
  for (const [data, value] of [['', '元'], ['元', '元'], ['', '']]) {
    feed({ type: 'compositionstart', value: '元' }, { type: 'input', value: 'ひらがな', isComposing: true },
      { type: 'compositionend', data, value })
    controller.flushComposition()
  }
  assert.deepEqual(end.map(({ outcome }) => outcome), ['canceled', 'unknown', 'unknown'])
  assert.deepEqual(commits, [])
  assert.deepEqual(stable.map(({ value }) => value), [''])
})

test('positive InputEvent flag can lead the session; ordinary input releases this fallback', () => {
  const { controller, feed, stable, end } = fixture()
  assert.equal(isImeComposing({ isComposing: true }), true)
  feed({ type: 'input', value: 'に', isComposing: true })
  assert.equal(controller.getState().isComposing, true)
  feed({ type: 'input', value: '日', inputType: 'insertText' })
  assert.equal(controller.getState().isComposing, false)
  assert.deepEqual(stable.map(({ value }) => value), ['日'])
  feed({ type: 'compositionend', data: '日', value: '日' })
  controller.flushComposition()
  assert.deepEqual(end, [])
})

test('ordinary alphanumeric inputs and paste are reported; equal values can be deduplicated', () => {
  const { controller, feed, stable } = fixture({ deduplicateInput: true })
  feed({ type: 'input', value: 'a', inputType: 'insertText' }, { type: 'input', value: 'a1', inputType: 'insertText' },
    { type: 'input', value: 'a1', inputType: 'insertText' }, { type: 'input', value: '貼付', inputType: 'insertFromPaste' })
  assert.deepEqual(stable.map(({ value }) => value), ['a', 'a1', '貼付'])
  controller.reset()
  feed({ type: 'input', value: '貼付', inputType: 'insertFromPaste' })
  assert.equal(stable.length, 4)
  const defaults = fixture()
  defaults.feed({ type: 'input', value: 'a' }, { type: 'input', value: 'a' })
  assert.equal(defaults.stable.length, 2)
})

test('blur without end releases the field; blur during settlement keeps the observed end', () => {
  const { controller, feed, commits } = fixture()
  feed({ type: 'compositionstart', value: '' }, enter, { type: 'blur' })
  assert.equal(shouldSubmit({}, controller.getState()), true)
  feed({ type: 'compositionend', value: '青', data: '青' })
  controller.flushComposition()
  assert.equal(commits.length, 0)
  feed({ type: 'compositionstart', value: '' }, enter, { type: 'compositionend', value: '赤', data: '赤' }, { type: 'blur' })
  assert.equal(controller.getState().isImeEnterDown, false)
  controller.flushComposition('赤')
  assert.deepEqual(commits.map(({ value }) => value), ['赤'])
})

test('new composition suppresses a superseded notification and still reports the unseen stable value', () => {
  const { controller, feed, end, stable } = fixture()
  feed({ type: 'compositionstart', value: '' }, { type: 'compositionend', value: '日', data: '日' },
    { type: 'compositionstart', value: '日' }, { type: 'compositionend', value: '日', data: '' })
  controller.flushComposition()
  assert.deepEqual(end.map(({ outcome }) => outcome), ['canceled'])
  assert.deepEqual(stable.map(({ value }) => value), ['日'])
})

test('controllers are independent and reset, unsubscribe and destroy clear the relevant resources', () => {
  const { controller, feed, stable } = fixture()
  const other = fixture()
  const states = []
  const unsubscribe = controller.subscribe((state) => states.push(state))
  feed({ type: 'compositionstart', value: '' }, enter)
  assert.equal(other.controller.getState().isComposing, false)
  assert.equal(states[0].isComposing, true)
  assert.equal(Object.isFrozen(states[0]), true)
  unsubscribe()
  unsubscribe()
  feed({ type: 'compositionend', value: '日', data: '日' })
  controller.reset()
  controller.flushComposition()
  assert.equal(states.length, 2)
  assert.equal(stable.length, 0)
  controller.destroy()
  controller.destroy()
  feed({ type: 'compositionstart', value: '' }, enter)
  assert.equal(shouldSubmit({}, controller.getState()), true)
})

test('reset from an end callback invalidates work that has not been delivered', () => {
  const { controller, feed, commits, stable } = fixture({ onCompositionEnd: () => controller.reset() })
  feed({ type: 'compositionstart', value: '' }, { type: 'compositionend', value: '日', data: '日' })
  controller.flushComposition()
  assert.equal(commits.length, 0)
  assert.equal(stable.length, 0)
})

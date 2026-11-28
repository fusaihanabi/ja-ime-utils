import { attachImeController, shouldSubmit } from './lib/index.js'

const byId = (id) => document.getElementById(id)
const timeline = byId('events')
const empty = byId('empty')
const legacy = byId('legacy')
const fields = [
  { name: 'チャット', input: byId('chat'), form: byId('chat-form'), badge: byId('chat-state'), validate: (value) => value.length > 0 },
  { name: '郵便番号', input: byId('search'), form: byId('search-form'), badge: byId('search-state'), validate: (value) => /^\d{3}-?\d{4}$/.test(value) },
]
let stableCount = 0
let started = performance.now()

function log(field, name, details, kind = 'event') {
  const row = timeline.insertRow(0)
  row.dataset.kind = kind
  for (const text of [(performance.now() - started).toFixed(1), name, field.name, details]) row.insertCell().textContent = text
  if (timeline.rows.length > 120) timeline.deleteRow(-1)
  empty.hidden = true
}

function describe(event) {
  const details = []
  if (typeof event.isComposing === 'boolean') details.push(`isComposing=${event.isComposing}`)
  if (event.inputType) details.push(event.inputType)
  if (event.key === 'Enter' || event.key === 'Escape') details.push(event.shiftKey ? `Shift+${event.key}` : event.key)
  if (legacy.checked && event.type === 'keydown' && event.key === 'Enter' && event.keyCode === 229) details.push('keyCode=229')
  if (event.repeat) details.push('repeat')
  return details.join(' · ') || '—'
}

function renderState(field, state) {
  field.badge.textContent = state.isComposing ? '変換中' : state.isSettling ? '終了処理中' : '通常入力'
  field.badge.dataset.active = String(state.isComposing || state.isSettling)
}

function attach(field) {
  field.controller?.destroy()
  field.controller = attachImeController(field.input, {
    enter: { legacyKeyCode229: legacy.checked },
    onEnter(event) {
      // Search uses the browser's implicit form submission. Chat opts into a custom shortcut.
      if (field.input.id !== 'chat') return
      event.preventDefault()
      field.form.requestSubmit()
    },
    onCompositionEnd(result) {
      log(field, 'composition settled', { committed: '確定の推定', canceled: '取消の推定', unknown: '判別できない' }[result.outcome], 'result')
    },
    onStableInput(result) {
      const normalized = result.value.normalize('NFKC').trim()
      byId('stable-count').textContent = String(++stableCount)
      byId('normalized').textContent = normalized || '—'
      const status = field.validate(normalized) ? '形式 OK' : '要確認'
      byId('validation').textContent = `${field.name} · ${status}`
      log(field, 'stable input', `${result.source} · 正規化・検証 · ${status}`, 'result')
    },
  })
  renderState(field, field.controller.getState())
  field.controller.subscribe((state) => renderState(field, state))
}

for (const field of fields) {
  for (const type of ['focus', 'blur', 'keydown', 'keyup', 'compositionstart', 'compositionupdate', 'compositionend', 'beforeinput', 'input', 'paste']) {
    field.input.addEventListener(type, (event) => log(field, event.type, describe(event)))
  }
  field.form.addEventListener('submit', (event) => {
    const allowed = shouldSubmit(event, field.controller.getState())
    event.preventDefault()
    const status = allowed ? '送信を受け付けました' : 'IME またはキーリピートによる送信を止めました'
    byId('submit-status').textContent = `${field.name} · ${status}`
    log(field, 'submit', status, 'result')
  })
  attach(field)
}

legacy.addEventListener('change', () => fields.forEach(attach))
byId('clear').addEventListener('click', () => {
  timeline.replaceChildren()
  empty.hidden = false
  started = performance.now()
})

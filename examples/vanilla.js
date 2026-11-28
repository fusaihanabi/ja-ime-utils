import { attachImeController, isImeComposing, shouldSubmit } from 'ja-ime-utils'
import { normalizeJaInput } from 'normalize-ja-input'
import { isPostalCodeJP } from 'ja-form-validators'
import { createInputMask } from 'ja-input-mask/core'

const form = document.querySelector('#postal-form')
const field = document.querySelector('#postal')
const result = document.querySelector('#result')
const mask = createInputMask({ preset: 'postalCode' })
let previous
let compositionStart

function snapshot() {
  return {
    value: field.value,
    selectionStart: field.selectionStart ?? field.value.length,
    selectionEnd: field.selectionEnd ?? field.value.length,
    selectionDirection: field.selectionDirection ?? 'none',
  }
}

const ime = attachImeController(field, {
  enter: { legacyKeyCode229: true },
  onStableInput(update) {
    const before = update.source === 'composition' ? compositionStart :
      previous?.event.inputType === update.inputType && !previous?.event.defaultPrevented ? previous?.snapshot : undefined
    const inputType = update.source === 'input' ? update.inputType : 'insertCompositionText'
    previous = compositionStart = undefined
    if (field.value !== update.value) return

    const masked = mask({ ...snapshot(), inputType, previous: before })
    if (masked.changed) {
      field.value = masked.value
      field.setSelectionRange(masked.selectionStart, masked.selectionEnd, masked.selectionDirection)
    }
    const normalized = normalizeJaInput(masked.value)
    result.value = isPostalCodeJP(normalized) ? '郵便番号の形式は有効です' : '7 桁の郵便番号を入力してください'
  },
})

field.addEventListener('beforeinput', (event) => {
  const state = ime.getState()
  previous = isImeComposing(event, state) || state.isSettling ? undefined : { event, snapshot: snapshot() }
})
field.addEventListener('compositionstart', () => { compositionStart = snapshot() }, { capture: true })
field.addEventListener('blur', () => {
  previous = undefined
  if (!ime.getState().isSettling) compositionStart = undefined
})
form.addEventListener('submit', (event) => {
  const allowed = shouldSubmit(event, ime.getState())
  event.preventDefault()
  if (!allowed) return

  const postalCode = normalizeJaInput(field.value)
  if (isPostalCodeJP(postalCode)) result.value = `検索対象 ${postalCode}`
  else result.value = '7 桁の郵便番号を入力してください'
})

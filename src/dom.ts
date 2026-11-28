import { createImeController, shouldHandleEnter } from './core.js'
import type { ImeController, ImeControllerOptions } from './core.js'

export type ImeField = HTMLInputElement | HTMLTextAreaElement

export interface AttachImeControllerOptions extends ImeControllerOptions {
  readonly onEnter?: (event: KeyboardEvent) => void
}

export type AttachedImeController = Pick<ImeController, 'getState' | 'subscribe' | 'reset' | 'destroy'>

const inputTypes = new Set(['text', 'search', 'email', 'url', 'tel', 'password'])
const attached = new WeakMap<ImeField, AttachedImeController>()

/** Observe one text field. Reattaching returns the same controller until it is destroyed. */
export function attachImeController(field: ImeField, options: AttachImeControllerOptions = {}): AttachedImeController {
  const existing = attached.get(field)
  if (existing) return existing
  if (field?.localName !== 'textarea' && (field?.localName !== 'input' || !inputTypes.has(field.type))) {
    throw new TypeError('attachImeController requires a textarea or a text-like input')
  }

  const controller = createImeController(options)
  let timer: ReturnType<typeof setTimeout> | undefined
  let destroyed = false

  function cancelTimer(): void {
    if (timer === undefined) return
    clearTimeout(timer)
    timer = undefined
  }

  function updateTimer(): void {
    if (!controller.getState().isSettling) {
      cancelTimer()
    } else if (timer === undefined) {
      // A final input can be dispatched after compositionend, even after a microtask checkpoint.
      timer = setTimeout(() => {
        timer = undefined
        if (field.isConnected) controller.flushComposition(field.value)
        else controller.reset()
      }, 0)
    }
  }

  function handle(event: Event): void {
    if (event.target !== field) return
    switch (event.type) {
      case 'compositionstart':
        controller.handleEvent({ type: event.type, value: field.value })
        break
      case 'compositionupdate':
        controller.handleEvent({ type: 'compositionupdate' })
        break
      case 'compositionend': {
        const { data } = event as CompositionEvent
        controller.handleEvent({ type: 'compositionend', value: field.value, ...(data !== undefined && { data }) })
        break
      }
      case 'input': {
        const { data, isComposing, inputType } = event as InputEvent
        controller.handleEvent({
          type: 'input', value: field.value, isComposing: isComposing === true,
          ...(inputType !== undefined && { inputType }), ...(data !== undefined && { data }),
        })
        break
      }
      case 'keydown':
      case 'keyup': {
        const key = event as KeyboardEvent
        const compatibility = options.enter?.legacyKeyCode229 === true && controller.getState().isSettling
        const state = controller.handleEvent({
          type: event.type, key: key.key, code: key.code, isComposing: key.isComposing, repeat: key.repeat,
          ...(compatibility && { keyCode: key.keyCode }),
        })
        if (!destroyed && event.type === 'keydown' && options.onEnter &&
          shouldHandleEnter(key, state, options.enter)) options.onEnter(key)
        break
      }
      case 'blur':
        controller.handleEvent({ type: 'blur' })
        break
    }
  }

  const events = ['compositionstart', 'compositionupdate', 'compositionend', 'input', 'keydown', 'keyup', 'blur'] as const
  const adapter: AttachedImeController = {
    getState: controller.getState,
    subscribe: controller.subscribe,
    reset() {
      cancelTimer()
      controller.reset()
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      cancelTimer()
      controller.destroy()
      for (const type of events) field.removeEventListener(type, handle)
      attached.delete(field)
    },
  }
  controller.subscribe(updateTimer)
  for (const type of events) field.addEventListener(type, handle)
  attached.set(field, adapter)
  return adapter
}

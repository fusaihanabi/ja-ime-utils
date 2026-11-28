import { createImeController, shouldSubmit } from 'ja-ime-utils'
import { attachImeController } from 'ja-ime-utils/dom'
import type { AttachedImeController } from 'ja-ime-utils/dom'

export function attach(field: HTMLTextAreaElement): AttachedImeController {
  return attachImeController(field, { onEnter: (event) => event.preventDefault() })
}

export function submit(event: SubmitEvent, controller = createImeController()): boolean {
  return shouldSubmit(event, controller.getState())
}

if (typeof window !== 'undefined' || typeof document !== 'undefined') throw new Error('Expected a Node environment')
if (typeof attachImeController !== 'function' || !shouldSubmit({}, createImeController().getState())) {
  throw new Error('SSR entry point failed')
}

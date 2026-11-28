import { createImeController, shouldHandleEnter } from 'ja-ime-utils/core'
import type { ImeController, ImeEvent } from 'ja-ime-utils/core'

const controller: ImeController = createImeController()
const enter = { type: 'keydown', key: 'Enter' } satisfies ImeEvent
if (!shouldHandleEnter(enter, controller.handleEvent(enter))) throw new Error('Core-only entry failed')

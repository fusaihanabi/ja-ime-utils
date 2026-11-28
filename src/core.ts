/** A snapshot of the signals observed for one field. */
export interface ImeState {
  readonly isComposing: boolean
  readonly isSettling: boolean
  readonly isImeEnterDown: boolean
  readonly isEnterRepeat: boolean
}

export interface ImeEventFlags {
  readonly isComposing?: boolean
  readonly defaultPrevented?: boolean
}

export interface EnterModifiers {
  readonly altKey?: boolean
  readonly ctrlKey?: boolean
  readonly metaKey?: boolean
  readonly shiftKey?: boolean
}

export interface EnterEvent extends ImeEventFlags, EnterModifiers {
  readonly key: string
  readonly code?: string
  readonly repeat?: boolean
  readonly keyCode?: number
}

export interface EnterOptions {
  readonly modifiers?: EnterModifiers | 'any'
  readonly allowRepeat?: boolean
  /** Recognize the legacy 229 signal on Enter only while a composition is settling. */
  readonly legacyKeyCode229?: boolean
}

export interface SubmitOptions {
  readonly blockWhileSettling?: boolean
  readonly allowRepeat?: boolean
}

export type ImeEvent =
  | { readonly type: 'compositionstart'; readonly value?: string }
  | { readonly type: 'compositionupdate' }
  | { readonly type: 'compositionend'; readonly value?: string; readonly data?: string }
  | ({ readonly type: 'input'; readonly value?: string; readonly inputType?: string; readonly data?: string | null } & ImeEventFlags)
  | ({ readonly type: 'keydown' | 'keyup' } & EnterEvent)
  | { readonly type: 'blur' }

interface ObservedCompositionEnd {
  readonly data: string | undefined
  readonly startValue: string | undefined
  readonly value: string | undefined
}

/** A best-effort inference from observable text, never from the IME's private state. */
export type ImeCompositionEnd =
  | (ObservedCompositionEnd & { readonly outcome: 'committed'; readonly data: string; readonly value: string })
  | (ObservedCompositionEnd & { readonly outcome: 'canceled' | 'unknown' })

export type ImeCompositionCommit = Extract<ImeCompositionEnd, { outcome: 'committed' }>

export type StableInput =
  | { readonly source: 'input'; readonly value: string; readonly inputType: string | undefined }
  | { readonly source: 'composition'; readonly value: string; readonly composition: ImeCompositionEnd }

export interface ImeControllerOptions {
  readonly enter?: EnterOptions
  readonly deduplicateInput?: boolean
  readonly onCompositionEnd?: (result: ImeCompositionEnd) => void
  readonly onCompositionCommit?: (result: ImeCompositionCommit) => void
  readonly onStableInput?: (result: StableInput) => void
}

export interface ImeController {
  getState(): ImeState
  handleEvent(event: ImeEvent): ImeState
  flushComposition(value?: string): void
  subscribe(listener: (state: ImeState) => void): () => void
  reset(): void
  destroy(): void
}

const idleState: ImeState = Object.freeze({
  isComposing: false, isSettling: false, isImeEnterDown: false, isEnterRepeat: false,
})

export function isImeComposing(event?: ImeEventFlags, state?: Pick<ImeState, 'isComposing'>): boolean {
  return event?.isComposing === true || state?.isComposing === true
}

function isPhysicalEnter(event: EnterEvent): boolean {
  return event.key === 'Enter' || event.code === 'Enter' || event.code === 'NumpadEnter'
}

function hasLegacyEnterSignal(event: EnterEvent, settling: boolean, options: EnterOptions): boolean {
  return options.legacyKeyCode229 === true && settling && event.keyCode === 229 && isPhysicalEnter(event)
}

export function shouldHandleEnter(
  event: EnterEvent,
  state: ImeState = idleState,
  options: EnterOptions = {},
): boolean {
  if (event.key !== 'Enter' || event.defaultPrevented || isImeComposing(event, state) || state.isImeEnterDown) return false
  if (hasLegacyEnterSignal(event, state.isSettling, options) || (event.repeat && !options.allowRepeat)) return false
  const modifiers = options.modifiers
  return modifiers === 'any' || (
    Boolean(event.altKey) === Boolean(modifiers?.altKey) &&
    Boolean(event.ctrlKey) === Boolean(modifiers?.ctrlKey) &&
    Boolean(event.metaKey) === Boolean(modifiers?.metaKey) &&
    Boolean(event.shiftKey) === Boolean(modifiers?.shiftKey)
  )
}

/** A field-level decision for a form's submit listener. Does not cancel the event. */
export function shouldSubmit(
  event: ImeEventFlags,
  state: ImeState = idleState,
  options: SubmitOptions = {},
): boolean {
  return !event.defaultPrevented && !isImeComposing(event, state) && !state.isImeEnterDown &&
    !(state.isEnterRepeat && !options.allowRepeat) &&
    !(options.blockWhileSettling === true && state.isSettling)
}

interface ActiveComposition {
  readonly source: 'composition' | 'input'
  readonly startValue: string | undefined
  readonly stableBefore: string | undefined
}

interface PendingComposition extends ObservedCompositionEnd {
  readonly stableBefore: string | undefined
}

type Input = Extract<ImeEvent, { type: 'input' }>

function isCompositionInput(event: Input): boolean {
  switch (event.inputType) {
    case 'insertCompositionText':
    case 'insertFromComposition':
    case 'deleteCompositionText':
    case 'deleteByComposition':
      return true
    default:
      return event.isComposing === true
  }
}

function belongsToComposition(event: Input, pending: PendingComposition): boolean {
  if (isCompositionInput(event)) return true
  if (!event.inputType) return true
  return event.inputType === 'insertText' && typeof event.data === 'string' && event.data === pending.data
}

function describeEnd(pending: PendingComposition, value: string | undefined): ImeCompositionEnd {
  const { data, startValue } = pending
  if (startValue !== undefined && value !== undefined) {
    if (data && startValue !== value) return { outcome: 'committed', startValue, data, value }
    if (data === '' && startValue === value) return { outcome: 'canceled', startValue, data, value }
  }
  return { outcome: 'unknown', startValue, data, value }
}

export function createImeController(options: ImeControllerOptions = {}): ImeController {
  const listeners = new Set<(state: ImeState) => void>()
  let state = idleState
  let destroyed = false
  let active: ActiveComposition | undefined
  let pending: PendingComposition | undefined
  let imeEnterDown = false
  let enterRepeat = false
  let lastStableValue: string | undefined
  let lastCompositionValue: string | undefined
  let revision = 0

  function publish(): void {
    const isComposing = active !== undefined
    const isSettling = pending !== undefined
    if (state.isComposing === isComposing && state.isSettling === isSettling &&
      state.isImeEnterDown === imeEnterDown && state.isEnterRepeat === enterRepeat) return

    const next = Object.freeze({ isComposing, isSettling, isImeEnterDown: imeEnterDown, isEnterRepeat: enterRepeat })
    state = next
    for (const listener of [...listeners]) {
      if (state !== next || destroyed) break
      if (listeners.has(listener)) listener(next)
    }
  }

  function emitStable(result: StableInput): void {
    const duplicate = options.deduplicateInput === true && lastStableValue === result.value
    lastStableValue = result.value
    if (!duplicate) options.onStableInput?.(result)
  }

  function finishComposition(value: string | undefined, notifyStable: boolean): void {
    if (!pending) return
    const finished = pending
    const result = describeEnd(finished, value)
    const finishingRevision = ++revision
    pending = undefined
    lastCompositionValue = value
    publish()
    if (revision !== finishingRevision) return
    options.onCompositionEnd?.(result)
    if (revision !== finishingRevision) return
    if (result.outcome === 'committed') options.onCompositionCommit?.(result)
    if (revision !== finishingRevision) return
    if (notifyStable && value !== undefined && value !== finished.stableBefore) {
      emitStable({ source: 'composition', value, composition: result })
    }
  }

  function startComposition(source: ActiveComposition['source'], startValue?: string): void {
    if (active?.source === 'composition' || active?.source === source) return
    const stableBefore = pending ? pending.stableBefore : startValue ?? lastStableValue
    active = { source, startValue, stableBefore }
    pending = undefined
    lastCompositionValue = undefined
    revision++
  }

  function handleInput(event: Input): void {
    if (pending) {
      if (belongsToComposition(event, pending)) {
        pending = { ...pending, value: event.value ?? pending.value }
        return
      }
      const before = revision
      finishComposition(pending.value, false)
      if (revision !== before + 1) return
    }
    if (!active && lastCompositionValue !== undefined && event.value === lastCompositionValue && isCompositionInput(event)) return
    if (event.isComposing) {
      startComposition('input')
      publish()
      return
    }
    if (active?.source === 'composition') return

    const inputRevision = ++revision
    active = undefined
    lastCompositionValue = undefined
    publish()
    if (revision === inputRevision && event.value !== undefined) {
      emitStable({ source: 'input', value: event.value, inputType: event.inputType })
    }
  }

  function clear(): void {
    revision++
    active = pending = undefined
    lastStableValue = lastCompositionValue = undefined
    imeEnterDown = enterRepeat = false
  }

  return {
    getState: () => state,
    handleEvent(event) {
      if (destroyed) return state
      switch (event.type) {
        case 'compositionstart':
          startComposition('composition', event.value)
          break
        case 'compositionupdate':
          startComposition('composition')
          break
        case 'compositionend':
          if (active) {
            pending = { startValue: active.startValue, stableBefore: active.stableBefore, value: event.value, data: event.data }
            active = undefined
            revision++
          }
          break
        case 'keydown':
          if (isPhysicalEnter(event)) {
            const belongsToIme = isImeComposing(event, state) ||
              hasLegacyEnterSignal(event, pending !== undefined, options.enter ?? {})
            imeEnterDown = belongsToIme || (event.repeat === true && imeEnterDown)
            enterRepeat = event.repeat === true
          }
          break
        case 'keyup':
          if (isPhysicalEnter(event)) imeEnterDown = enterRepeat = false
          break
        case 'blur':
          if (active) revision++
          active = undefined
          imeEnterDown = enterRepeat = false
          lastStableValue = lastCompositionValue = undefined
          break
        case 'input':
          handleInput(event)
          return state
      }
      publish()
      return state
    },
    flushComposition(value) {
      if (pending) finishComposition(value ?? pending.value, true)
    },
    subscribe(listener) {
      if (!destroyed) listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    reset() {
      if (destroyed) return
      clear()
      publish()
    },
    destroy() {
      destroyed = true
      clear()
      listeners.clear()
      state = idleState
    },
  }
}

import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { attachImeController, shouldSubmit } from 'ja-ime-utils'
import type { AttachedImeController } from 'ja-ime-utils'

export function ChatForm() {
  const input = useRef<HTMLTextAreaElement>(null)
  const ime = useRef<AttachedImeController | null>(null)
  const [preview, setPreview] = useState('')
  const [sent, setSent] = useState('')

  useEffect(() => {
    const field = input.current
    if (!field) return
    const controller = attachImeController(field, {
      enter: { legacyKeyCode229: true },
      onEnter(event) {
        event.preventDefault()
        field.form?.requestSubmit()
      },
      onStableInput({ value }) { setPreview(value.trim()) },
    })
    ime.current = controller
    return () => {
      ime.current = null
      controller.destroy()
    }
  }, [])

  function submit(event: FormEvent<HTMLFormElement>) {
    const allowed = shouldSubmit(event, ime.current?.getState())
    event.preventDefault()
    const message = input.current?.value.trim()
    if (allowed && message) setSent(message)
  }

  return (
    <form onSubmit={submit}>
      <label>メッセージ <textarea ref={input} name="message" required /></label>
      <button type="submit">送信</button>
      <p>プレビュー <output>{preview}</output></p>
      <p>送信結果 <output>{sent}</output></p>
    </form>
  )
}

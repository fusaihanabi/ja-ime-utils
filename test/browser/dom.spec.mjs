import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => document.readyState === 'complete')
})

test('the landing page shows npm and CDN instructions and links to the demo, docs, and sibling libraries', async ({ page }) => {
  await page.getByRole('link', { name: 'デモを試す' }).click()
  await expect(page.getByRole('heading', { name: 'ライブデモ' })).toBeInViewport()

  const nav = page.getByRole('navigation', { name: 'ページ内ナビゲーション' })
  await expect(nav.getByRole('link', { name: 'ja-ime-utils の GitHub' })).toHaveAttribute('href', 'https://github.com/fusaihanabi/ja-ime-utils')
  await nav.getByRole('link', { name: '導入', exact: true }).click()
  await expect(page.getByRole('link', { name: 'npm パッケージ' })).toHaveAttribute('href', 'https://www.npmjs.com/package/ja-ime-utils')
  await expect(page.getByLabel('npm からインストールするコマンド')).toHaveText('npm install ja-ime-utils')
  await nav.getByRole('link', { name: 'CDN' }).click()
  await expect(page).toHaveURL(/#cdn$/)
  await expect(page.getByLabel('UNPKG の ESM の使用例')).toContainText('https://unpkg.com/ja-ime-utils@0.1.2/dist/index.js')
  await expect(page.getByLabel('jsDelivr の URL')).toHaveText('https://cdn.jsdelivr.net/npm/ja-ime-utils@0.1.2/dist/index.js')

  await nav.getByRole('link', { name: '関連ライブラリ' }).click()
  await expect(page.locator('#related li')).toHaveCount(7)
  const siblings = [
    'normalize-ja-input', 'ja-form-validators', 'tiny-ja-date', 'ja-input-mask',
    'ja-char-check', 'tiny-ja-money', 'ja-zengin-utils',
  ]
  for (const name of siblings) {
    await expect(page.getByRole('link', { name: `${name} の GitHub` })).toHaveAttribute('href', `https://github.com/fusaihanabi/${name}`)
    await expect(page.getByRole('link', { name: `${name} のライブデモ` })).toHaveAttribute('href', `https://fusaihanabi.github.io/${name}/`)
  }
  await expect(page.getByRole('link', { name: 'dl.fusai-hanabi.com' })).toHaveAttribute('href', 'https://dl.fusai-hanabi.com/')

  for (const [label, contents] of [['API ドキュメント（Markdown）', '# API'], ['MIT Licensed.', 'MIT License']]) {
    const href = await page.getByRole('link', { name: label }).getAttribute('href')
    const response = await page.request.get(new URL(href, page.url()).href)
    expect(response.ok()).toBe(true)
    expect(await response.text()).toContain(contents)
  }
})

test('chat uses the shortcut without consuming Shift+Enter or repeat', async ({ page }) => {
  const chat = page.getByRole('textbox', { name: 'メッセージ' })
  await chat.pressSequentially('a1')
  await chat.press('Shift+Enter')
  await expect(chat).toHaveValue('a1\n')
  await expect(page.locator('#stable-count')).toHaveText('3')
  await expect(page.locator('#submit-status')).toHaveText('送信待ち')
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(page.getByRole('status')).toContainText('チャット · 送信を受け付けました')
  await expect(page.locator('#events tr').filter({ hasText: /submit.*チャット/ })).toHaveCount(1)
  await page.getByRole('button', { name: '送信', exact: true }).click()
  await expect(page.locator('#events tr').filter({ hasText: /submit.*チャット/ })).toHaveCount(2)
})

test('search preserves native implicit submit and rejects repeated implicit sends', async ({ page }) => {
  const search = page.getByRole('searchbox')
  await search.fill('１００－０００１')
  await expect(page.locator('#normalized')).toHaveText('100-0001')
  await expect(page.locator('#validation')).toContainText('形式 OK')
  await expect(search).toHaveValue('１００－０００１')
  await page.keyboard.down('Enter')
  await expect(page.locator('#submit-status')).toContainText('郵便番号 · 送信を受け付けました')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(page.locator('#events tr').filter({ hasText: /submit.*郵便番号.*受け付けました/ })).toHaveCount(1)
  await page.getByRole('button', { name: '検索', exact: true }).click()
  await expect(page.locator('#events tr').filter({ hasText: /submit.*郵便番号.*受け付けました/ })).toHaveCount(2)
})

for (const order of ['keydown first', 'compositionend first']) {
  test(`synthetic ${order}: confirming Enter is skipped and processing runs once`, async ({ page }) => {
    const observation = await page.evaluate(async (eventOrder) => {
      const field = document.querySelector('#chat')
      field.focus()
      function composition(type, data) { field.dispatchEvent(new CompositionEvent(type, { data, bubbles: true })) }
      function key(type, init) {
        return field.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', bubbles: true, cancelable: true, ...init }))
      }
      function input(type, isComposing) {
        field.dispatchEvent(new InputEvent(type, { inputType: 'insertCompositionText', data: '日本', isComposing, bubbles: true }))
      }
      composition('compositionstart', '')
      composition('compositionupdate', 'にほん')
      field.value = 'にほん'
      input('beforeinput', true)
      input('input', true)
      const beforeEnd = document.querySelector('#chat-state').textContent
      if (eventOrder === 'keydown first') {
        key('keydown', { isComposing: true })
        field.value = '日本'
        input('input', true)
        composition('compositionend', '日本')
      } else {
        composition('compositionend', '日本')
        const legacy = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
        Object.defineProperty(legacy, 'keyCode', { value: 229 })
        field.dispatchEvent(legacy)
        await Promise.resolve()
        field.value = '日本'
        input('input', false)
        input('input', false)
      }
      const statusAfterKey = document.querySelector('#submit-status').textContent
      key('keydown', { repeat: true })
      key('keyup', {})
      return { beforeEnd, statusAfterKey }
    }, order)

    expect(observation).toEqual({ beforeEnd: '変換中', statusAfterKey: '送信待ち' })
    await expect(page.locator('#chat-state')).toHaveText('通常入力')
    await expect(page.locator('#stable-count')).toHaveText('1')
    await expect(page.locator('#normalized')).toHaveText('日本')
    await expect(page.getByRole('textbox', { name: 'メッセージ' })).toHaveValue('日本')
    await page.getByRole('textbox', { name: 'メッセージ' }).press('Enter')
    await expect(page.locator('#submit-status')).toContainText('送信を受け付けました')
  })
}

test('a final input after the settlement timer updates the preview and leaves Enter available', async ({ page }) => {
  const chat = page.getByRole('textbox', { name: 'メッセージ' })
  await chat.evaluate((field) => {
    field.dispatchEvent(new CompositionEvent('compositionstart'))
    field.value = 'にほん'
    field.dispatchEvent(new CompositionEvent('compositionend', { data: '日本' }))
  })
  await expect(page.locator('#stable-count')).toHaveText('1')
  await expect(page.locator('#normalized')).toHaveText('にほん')

  await chat.evaluate((field) => {
    field.value = '日本'
    for (let i = 0; i < 2; i++) {
      field.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', isComposing: true }))
    }
  })
  await expect(page.locator('#chat-state')).toHaveText('通常入力')
  await expect(page.locator('#stable-count')).toHaveText('2')
  await expect(page.locator('#normalized')).toHaveText('日本')
  await expect(page.getByRole('row').filter({ hasText: 'composition settled' })).toHaveCount(1)
  await chat.press('Enter')
  await expect(page.locator('#submit-status')).toContainText('送信を受け付けました')
})

test('an unidentified keyup restores submission only after competing keys are released', async ({ page }) => {
  const search = page.getByRole('searchbox')
  await search.evaluate((field) => {
    field.focus()
    field.dispatchEvent(new CompositionEvent('compositionstart'))
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', code: 'ShiftLeft' }))
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', isComposing: true }))
    field.value = '1000001'
    field.dispatchEvent(new CompositionEvent('compositionend', { data: '1000001' }))
  })
  await expect(page.locator('#search-state')).toHaveText('通常入力')
  await search.evaluate((field) => {
    field.dispatchEvent(new KeyboardEvent('keyup', { key: 'Process' }))
    field.form.requestSubmit()
  })
  await expect(page.locator('#submit-status')).toContainText('送信を止めました')
  await search.evaluate((field) => {
    field.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift', code: 'ShiftLeft' }))
    field.dispatchEvent(new KeyboardEvent('keyup', { key: 'Unidentified', code: 'Unidentified' }))
    field.form.requestSubmit()
  })
  await expect(page.locator('#submit-status')).toContainText('送信を受け付けました')
})

test('a submit observed during an IME Enter is canceled without canceling the key', async ({ page }) => {
  const actual = await page.evaluate(() => {
    const input = document.querySelector('#search')
    const form = input.form
    input.value = '1000001'
    input.dispatchEvent(new CompositionEvent('compositionstart'))
    const key = new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, cancelable: true })
    input.dispatchEvent(key)
    input.dispatchEvent(new CompositionEvent('compositionend', { data: '1000001' }))
    form.requestSubmit()
    return key.defaultPrevented
  })
  expect(actual).toBe(false)
  await expect(page.getByRole('status')).toContainText('送信を止めました')
})

test('fields are independent, blur clears active composition, and paste runs after blur', async ({ page }) => {
  const observation = await page.evaluate(() => {
    const chat = document.querySelector('#chat')
    const search = document.querySelector('#search')
    chat.focus()
    chat.dispatchEvent(new CompositionEvent('compositionstart'))
    const states = [document.querySelector('#chat-state').textContent, document.querySelector('#search-state').textContent]
    search.focus()
    chat.dispatchEvent(new CompositionEvent('compositionend', { data: '' }))
    search.value = '１００－０００１'
    search.dispatchEvent(new InputEvent('input', { inputType: 'insertFromPaste', bubbles: true }))
    return states
  })
  expect(observation).toEqual(['変換中', '通常入力'])
  await expect(page.locator('#chat-state')).toHaveText('通常入力')
  await expect(page.locator('#stable-count')).toHaveText('1')
  await expect(page.locator('#normalized')).toHaveText('100-0001')
})

test('cancel, unsubscribe, reset, destruction and removal prevent unnecessary notifications', async ({ page }) => {
  const observation = await page.evaluate(async () => {
    const { attachImeController } = await import('/lib/dom.js')
    const field = document.body.appendChild(document.createElement('textarea'))
    let updates = 0
    let states = 0
    const outcomes = []
    function attach() {
      return attachImeController(field, {
        onStableInput: () => updates++, onCompositionEnd: (result) => outcomes.push(result.outcome),
      })
    }
    function start() { field.dispatchEvent(new CompositionEvent('compositionstart')) }
    function end(data) { field.dispatchEvent(new CompositionEvent('compositionend', { data })) }
    const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0))

    const controller = attach()
    const identical = controller === attach()
    const unsubscribe = controller.subscribe(() => states++)
    start()
    unsubscribe()
    end('')
    await nextTask()
    start()
    field.value = '確定'
    end('確定')
    controller.reset()
    await nextTask()
    start()
    field.value = '別'
    end('別')
    controller.destroy()
    field.dispatchEvent(new Event('input'))
    await nextTask()
    const replacement = attach()
    start()
    field.value = '取り外し'
    end('取り外し')
    field.remove()
    await nextTask()
    const removedState = replacement.getState()
    replacement.destroy()
    return { updates, states, outcomes, identical, replaced: replacement !== controller, removedState }
  })
  expect(observation).toEqual({
    updates: 0, states: 1, outcomes: ['canceled'], identical: true, replaced: true,
    removedState: { isComposing: false, isSettling: false, isImeEnterDown: false, isEnterRepeat: false },
  })
})

test('the event table can be cleared and the page fits a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('textbox', { name: 'メッセージ' }).fill('abc')
  await expect(page.locator('#events tr').first()).toBeVisible()
  const fits = await page.evaluate(() => document.documentElement.scrollWidth === window.innerWidth)
  expect(fits).toBe(true)
  await page.getByRole('button', { name: '履歴を消去' }).click()
  await expect(page.locator('#events tr')).toHaveCount(0)
  await expect(page.locator('#empty')).toBeVisible()
})

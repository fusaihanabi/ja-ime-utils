<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { attachImeController, shouldSubmit } from 'ja-ime-utils'
import type { AttachedImeController } from 'ja-ime-utils'

const input = ref<HTMLInputElement | null>(null)
const preview = ref('')
const query = ref('')
let ime: AttachedImeController | undefined

onMounted(() => {
  if (!input.value) return
  ime = attachImeController(input.value, {
    enter: { legacyKeyCode229: true },
    onStableInput({ value }) { preview.value = value.trim() },
  })
})
onBeforeUnmount(() => ime?.destroy())

function submit(event: SubmitEvent) {
  const allowed = shouldSubmit(event, ime?.getState())
  event.preventDefault()
  const text = input.value?.value.trim()
  if (allowed && text) query.value = text
}
</script>

<template>
  <form @submit="submit">
    <label>検索語 <input ref="input" type="search" name="query" enterkeyhint="search" required></label>
    <button type="submit">検索</button>
    <p>プレビュー <output>{{ preview }}</output></p>
    <p>検索対象 <output>{{ query }}</output></p>
  </form>
</template>

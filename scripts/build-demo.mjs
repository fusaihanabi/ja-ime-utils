import { cp, mkdir, writeFile } from 'node:fs/promises'

const output = new URL('../.pages/', import.meta.url)
await mkdir(new URL('lib/', output), { recursive: true })
await cp(new URL('../demo/', import.meta.url), output, { recursive: true })
for (const module of ['core.js', 'dom.js', 'index.js']) {
  await cp(new URL(`../dist/${module}`, import.meta.url), new URL(`lib/${module}`, output))
}
await cp(new URL('../docs/API.md', import.meta.url), new URL('api.md', output))
await cp(new URL('../LICENSE', import.meta.url), new URL('license.txt', output))
await writeFile(new URL('.nojekyll', output), '')

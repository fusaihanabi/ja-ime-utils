import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'

const port = Number(process.env.IME_DEMO_PORT ?? 4173)
const root = new URL('../.pages/', import.meta.url)
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/demo.js', ['demo.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/api.md', ['api.md', 'text/plain; charset=utf-8']],
  ['/license.txt', ['license.txt', 'text/plain; charset=utf-8']],
  ...['core.js', 'dom.js', 'index.js'].map((name) => [`/lib/${name}`, [`lib/${name}`, 'text/javascript; charset=utf-8']]),
])

createServer(async (request, response) => {
  const asset = assets.get(request.url?.split('?')[0])
  if (!asset) {
    response.writeHead(404).end()
    return
  }
  const [file, mime] = asset
  try {
    const body = await readFile(new URL(file, root))
    response.writeHead(200, { 'Content-Type': mime }).end(body)
  } catch {
    response.writeHead(404).end()
  }
}).listen(port, '127.0.0.1', () => {
  process.stdout.write(`http://127.0.0.1:${port}/\n`)
})

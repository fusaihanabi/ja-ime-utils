import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const project = fileURLToPath(new URL('../', import.meta.url))
const workspace = join(project, 'node_modules')
const temp = mkdtempSync(join(workspace, '.package-check-'))
const npm = process.env.npm_execpath
assert.ok(npm, 'Run this script with npm run check:package')

function run(file, args, cwd) {
  return execFileSync(file, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
}

try {
  // An outer publish dry run can pass its setting to lifecycle scripts. The checks need real files in temp.
  const [packed] = JSON.parse(run(process.execPath, [
    npm, 'pack', '--dry-run=false', '--json', '--pack-destination', temp,
  ], project))
  const files = new Set(packed.files.map(({ path }) => path))
  for (const entry of ['index', 'core', 'dom']) {
    assert.ok(files.has(`dist/${entry}.js`))
    assert.ok(files.has(`dist/${entry}.d.ts`))
  }
  for (const file of ['README.md', 'README.en.md', 'CHANGELOG.md', 'LICENSE', 'docs/API.md', 'examples/README.md']) {
    assert.ok(files.has(file), `${file} missing from npm pack`)
  }
  for (const file of files) assert.doesNotMatch(file, /^(src|test|test-results|demo|node_modules|\.pages|\.github)\//)

  writeFileSync(join(temp, 'package.json'), JSON.stringify({ name: 'ime-pack-check', private: true, type: 'module' }))
  run(process.execPath, [
    npm, 'install', '--dry-run=false', '--offline', '--ignore-scripts', '--no-audit', '--no-fund',
    '--package-lock=false', `./${packed.filename}`,
  ], temp)
  const packageJson = JSON.parse(readFileSync(join(temp, 'node_modules', 'ja-ime-utils', 'package.json'), 'utf8'))
  assert.deepEqual(packageJson.dependencies ?? {}, {})
  assert.equal(packageJson.sideEffects, false)

  const tsc = join(workspace, 'typescript', 'bin', 'tsc')
  for (const [fixture, lib] of [['core', 'ES2020'], ['consumer', 'ES2020,DOM']]) {
    const name = `${fixture}.mts`
    copyFileSync(join(project, 'test', 'package', name), join(temp, name))
    run(process.execPath, [tsc, '--target', 'ES2020', '--module', 'NodeNext', '--lib', lib, '--strict', name], temp)
    run(process.execPath, [`${fixture}.mjs`], temp)
  }
  process.stdout.write(`${packed.filename} (${packed.size} bytes) passed file, dependency, type and SSR checks.\n`)
} finally {
  const child = relative(workspace, temp)
  assert.ok(!isAbsolute(child) && /^\.package-check-[\w-]+$/.test(child))
  rmSync(temp, { recursive: true, force: true })
}

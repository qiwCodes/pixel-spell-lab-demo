import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const vision = join(root, 'public', 'vision')
const packagePath = join(root, 'node_modules', '@mediapipe', 'tasks-vision')
const source = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
const modelCard = 'https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full'
const expected = 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1'
const modelPath = join(vision, 'hand_landmarker.task')
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

async function writeAtomically(path, bytes) {
  await mkdir(dirname(path), { recursive: true })
  const temporary = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, bytes, { flag: 'wx' })
    await rename(temporary, path)
  } finally {
    await rm(temporary, { force: true })
  }
}

async function setup() {
  const { version } = JSON.parse(await readFile(join(packagePath, 'package.json'), 'utf8'))
  const lock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8'))
  if (lock.packages['node_modules/@mediapipe/tasks-vision'].version !== version) {
    throw new Error('Installed MediaPipe version differs from package-lock.json. Run npm ci.')
  }
  const existing = await readFile(modelPath).catch((error) => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  if (!existing || sha256(existing) !== expected) {
    const response = await fetch(source, { signal: AbortSignal.timeout(30_000) })
    if (!response.ok) throw new Error(`Model download returned HTTP ${response.status}.`)
    const model = Buffer.from(await response.arrayBuffer())
    if (sha256(model) !== expected) throw new Error('Model SHA-256 does not match the published digest.')
    await writeAtomically(modelPath, model)
  }
  for (const name of await readdir(join(packagePath, 'wasm'))) {
    await writeAtomically(join(vision, 'wasm', name), await readFile(join(packagePath, 'wasm', name)))
  }
  for (const name of ['LICENSE', 'NOTICE']) {
    await writeAtomically(join(vision, name), await readFile(join(packagePath, name)))
  }
  const manifest = { package: '@mediapipe/tasks-vision', version, source, modelCard, license: 'Apache-2.0', sha256: expected }
  await writeAtomically(join(vision, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  console.log(`Vision ready: MediaPipe ${version}, Hand Landmarker FP16 /1/, SHA-256 ${expected}`)
}

try {
  await setup()
} catch (error) {
  console.error('Vision setup failed:', error.message)
  process.exitCode = 1
}

import './style.css'
import { CameraInput, POINTER_HELP } from './input/camera'
import { attachPointer } from './input/pointer'
import { Stroke, type Point, type Source } from './input/stroke'
import { LabSession, QUOTAS, type Round } from './ml/session'
import { Garden, type Spell } from './render/garden'
import { glyph } from './render/pixels'
import { renderTrace } from './render/trace'
import { RUNES, type Rune } from './runes'

type Mode = Round | 'cast'

function byId<T extends HTMLElement>(id: string) {
  return document.getElementById(id)! as T
}

const pad = byId('pad')
const padPrompt = byId('pad-prompt')
const padHelp = byId('pad-help')
const mouseButton = byId<HTMLButtonElement>('mouse')
const cameraButton = byId<HTMLButtonElement>('camera')
const trace = byId<HTMLCanvasElement>('trace')
const labStatus = byId('lab-status')
const modelStatus = byId('model-indicator')
const gardenStatus = byId('garden-status')
const spellBadge = byId('spell-badge')
const castCount = byId('cast-count')
const runeLabel = byId<HTMLSelectElement>('rune-label')
const fitButton = byId<HTMLButtonElement>('fit')
const undoButton = byId<HTMLButtonElement>('undo')
const resetButton = byId<HTMLButtonElement>('reset')
const evaluateButton = byId<HTMLButtonElement>('evaluate')
const report = byId('report')
const phaseButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-mode]')]
const runeEntries = new Map<Rune, HTMLElement>()

const lab = new LabSession()
const garden = new Garden(byId<HTMLCanvasElement>('garden'))
const stroke = new Stroke()
let mode: Mode = 'train'
let selected: Rune = 'sprout'
let lastTrace: readonly Point[] = []
let lastTraceColor: string = RUNES[0].color
let cursor: Point | null = null
let casts = 0
let lastSpell: Spell | null = null
let pendingPaint = 0

trace.width = 240
trace.height = 150

function queueTrace() {
  if (pendingPaint) return
  pendingPaint = requestAnimationFrame(() => {
    pendingPaint = 0
    const display = stroke.points.length ? stroke.points : lastTrace
    padPrompt.hidden = display.length > 0 || cursor !== null
    renderTrace(trace, display, lastTraceColor, cursor)
  })
}

for (const { id, name, shape, color } of RUNES) {
  const entry = document.createElement('li')
  entry.className = 'rune-entry'
  entry.innerHTML = `
    <button class="rune-choice" type="button" aria-pressed="false" aria-label="${name} · ${shape}">
      <canvas class="rune-glyph" width="24" height="24" aria-hidden="true"></canvas>
      <span><strong class="rune-title" lang="en">${name}</strong><span class="rune-shape">${shape}</span></span>
    </button>
    <span class="rune-count"></span>
    <button class="preview" type="button" aria-label="Preview FX · ${name}" lang="en">Preview FX</button>
  `
  glyph(entry.querySelector('canvas')!.getContext('2d')!, id, color, 12, 12, 1.2, 2)
  entry.querySelector('.rune-choice')!.addEventListener('click', () => pick(id))
  entry.querySelector('.preview')!.addEventListener('click', () => play({ rune: id, kind: 'preview' }))
  byId('runes').append(entry)
  runeEntries.set(id, entry)
}

function refresh() {
  const ready = lab.modelState === 'ready'
  for (const button of phaseButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode))
    button.disabled = button.dataset.mode !== 'train' && !ready
  }
  byId('label-row').hidden = mode === 'cast'
  undoButton.hidden = mode === 'cast'
  undoButton.disabled = (mode === 'train' ? lab.trainExamples : lab.testExamples).length === 0
  fitButton.hidden = mode !== 'train'
  fitButton.disabled = !lab.ready('train') || ready
  evaluateButton.hidden = mode !== 'test'
  evaluateButton.disabled = !ready || !lab.ready('test')
  resetButton.disabled = lab.trainExamples.length === 0 && lab.modelState === 'untrained'
  byId('train-total').textContent = `${lab.trainExamples.length}/15`
  byId('test-total').textContent = `${lab.testExamples.length}/6`
  modelStatus.textContent = ready ? 'โมเดลพร้อม' : lab.modelState === 'stale' ? 'ต้องเทรนใหม่' : 'รอเทรน'
  const round = mode === 'test' ? 'test' : 'train'
  byId('codex-round').textContent = round === 'test' ? 'ตัวอย่างทดสอบ' : 'ตัวอย่างฝึก'
  for (const [rune, entry] of runeEntries) {
    const pressed = mode !== 'cast' && rune === selected
    const button = entry.querySelector<HTMLButtonElement>('.rune-choice')!
    button.disabled = mode === 'cast'
    button.setAttribute('aria-pressed', String(pressed))
    entry.dataset.selected = String(pressed)
    entry.querySelector('.rune-count')!.textContent = `${lab.count(round, rune)}/${QUOTAS[round]}`
  }
  runeLabel.value = selected
}

function play(spell: Spell) {
  lastSpell = spell
  const rune = RUNES.find(({ id }) => id === spell.rune)!
  const preview = spell.kind === 'preview'
  if (!preview) casts++
  garden.play(spell)
  gardenStatus.hidden = true
  spellBadge.hidden = false
  spellBadge.textContent = `${preview ? 'Preview' : 'Cast'} / ${rune.name}`
  castCount.textContent = `ร่ายสำเร็จ ${casts}`
}

function abortStroke() {
  stroke.cancel()
  releasePointer()
  camera.cancelGesture()
  cursor = null
  lastTrace = []
  queueTrace()
}

function pick(rune: Rune) {
  if (mode === 'cast' || rune === selected) return
  abortStroke()
  selected = rune
  labStatus.textContent = mode === 'test' ? 'วาดเส้นใหม่ 2 ครั้งต่อรูนสำหรับทดสอบ' : 'วาด 5 ครั้งต่อรูนเพื่อเทรน'
  refresh()
}

function setMode(next: Mode) {
  if (next !== 'train' && lab.modelState !== 'ready') return
  abortStroke()
  mode = next
  report.hidden = true
  labStatus.textContent = {
    train: 'เลือกรูน แล้ววาด 5 ครั้งต่อรูน',
    test: 'เลือกรูน แล้ววาดเส้นใหม่ 2 ครั้งต่อรูน',
    cast: 'วาดรูนที่เทรนไว้เพื่อร่ายคาถา',
  }[mode]
  refresh()
}

function begin(source: Source, point: Point) {
  if (!stroke.begin(source, point)) return
  lastTrace = []
  lastTraceColor = mode === 'cast' ? '#d7f5cc' : RUNES.find(({ id }) => id === selected)!.color
  queueTrace()
}

function move(source: Source, point: Point) {
  stroke.move(source, point)
  queueTrace()
}

function finish(source: Source) {
  const points = stroke.finish(source)
  if (!points) return
  lastTrace = points
  queueTrace()
  // Pad units share one physical scale across axes, including letterboxed video.
  const input = points.map(({ x, y }) => ({ x, y: y * 10 / 16 }))
  if (mode === 'cast') {
    const result = lab.cast(input)
    if (result.kind === 'accepted') {
      const rune = RUNES.find(({ id }) => id === result.label)!
      lastTraceColor = rune.color
      labStatus.textContent = `${rune.name} · คะแนนโมเดล ${Math.round(result.score * 100)}%`
      play({ rune: result.label, kind: 'cast', trace: points })
    } else {
      labStatus.textContent = result.kind === 'stale' ? 'เทรนโมเดลใหม่ก่อนร่ายคาถา'
        : result.kind === 'untrained' ? 'เทรนโมเดลก่อนร่ายคาถา' : 'ยังไม่แน่ใจ ลองวาดอีกครั้ง'
    }
    return
  }

  const outcome = lab.add(mode, selected, input, source)
  const rune = RUNES.find(({ id }) => id === selected)!
  labStatus.textContent = {
    saved: `เก็บ ${rune.name} แล้ว ${lab.count(mode, selected)}/${QUOTAS[mode]}`,
    invalid: 'เส้นสั้นเกินไป ลองวาดให้ใหญ่ขึ้น',
    full: `${rune.name} ครบแล้ว เลือกรูนอื่นหรือย้อนตัวอย่าง`,
    unavailable: 'เทรนโมเดลก่อนเก็บตัวอย่างทดสอบ',
  }[outcome]
  if (outcome === 'saved') {
    if (mode === 'train' && lab.ready('train')) labStatus.textContent = 'ครบ 15 ตัวอย่างแล้ว กด Train model'
    if (mode === 'test' && lab.ready('test')) labStatus.textContent = 'ครบ 6 ตัวอย่างแล้ว กด Evaluate'
    report.hidden = true
  }
  refresh()
}

const releasePointer = attachPointer(pad, {
  enabled: () => !camera.active,
  begin: (point) => begin('pointer', point),
  move: (point) => move('pointer', point),
  finish: () => finish('pointer'),
  cancel: abortStroke,
})

const camera = new CameraInput(byId<HTMLVideoElement>('video'), {
  state: (state, message) => {
    const active = state !== 'off'
    mouseButton.setAttribute('aria-pressed', String(!active))
    cameraButton.setAttribute('aria-pressed', String(active))
    cameraButton.textContent = active ? 'Stop camera' : 'Enable camera'
    byId('input-indicator').dataset.state = state
    byId('input-mode').textContent = state === 'live' ? 'Camera live' : state === 'starting' ? 'Camera…' : 'Pointer'
    padPrompt.querySelector('small')!.textContent = active ? 'ยกมือเข้ากรอบ' : 'ลากเส้นตรงนี้'
    padHelp.textContent = message
  },
  cursor: (point) => {
    cursor = point
    queueTrace()
  },
  begin: (point) => begin('camera', point),
  move: (point) => move('camera', point),
  finish: () => finish('camera'),
  cancel: () => {
    stroke.cancel()
    queueTrace()
  },
})

mouseButton.addEventListener('click', () => {
  if (camera.active) {
    camera.stop()
    abortStroke()
  }
  padHelp.textContent = POINTER_HELP
  pad.focus()
})

cameraButton.addEventListener('click', () => {
  if (camera.active) {
    camera.stop()
    abortStroke()
  } else {
    abortStroke()
    void camera.start()
  }
})

runeLabel.addEventListener('change', () => pick(runeLabel.value as Rune))
for (const button of phaseButtons) button.addEventListener('click', () => setMode(button.dataset.mode as Mode))

fitButton.addEventListener('click', () => {
  if (!lab.train()) return
  setMode('cast')
  labStatus.textContent = 'เทรนเสร็จแล้ว วาดเพื่อร่ายคาถา หรือเลือก Test เพื่อวัดผล'
  phaseButtons.find((button) => button.dataset.mode === 'cast')!.focus({ preventScroll: true })
})

undoButton.addEventListener('click', () => {
  if (mode === 'cast' || !lab.undo(mode)) return
  abortStroke()
  report.hidden = true
  labStatus.textContent = lab.modelState === 'stale' ? 'ข้อมูลฝึกเปลี่ยนแล้ว ต้องเทรนใหม่' : 'ลบตัวอย่างล่าสุดแล้ว'
  refresh()
})

function inputNames(inputs: readonly Source[]) {
  return inputs.map((input) => input === 'pointer' ? 'เมาส์/ทัช' : 'กล้อง').join(' + ')
}

evaluateButton.addEventListener('click', () => {
  const result = lab.evaluate()
  if (!result) return
  const columns = [...RUNES.map(({ id }) => id), 'rejected'] as const
  const rows = result.rows.map(({ label, counts }) => `
    <tr><th scope="row">${label}</th>${columns.map((column) => `<td>${counts[column]}</td>`).join('')}</tr>
  `).join('')
  report.innerHTML = `
    <p>ฝึก ${result.trainTotal} เส้น (${inputNames(result.trainInputs)}) · ทดสอบ ${result.total} เส้น (${inputNames(result.testInputs)})</p>
    <table>
      <caption>ป้ายกำกับจริง ↓ / ผลทำนาย →</caption>
      <thead><tr><td></td><th scope="col">Sprout</th><th scope="col">Rain</th><th scope="col">Fireflies</th><th scope="col">ปฏิเสธ</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p>ผลนี้มาจากเส้นทดสอบในรอบนี้</p>
  `
  report.hidden = false
  labStatus.textContent = `ทดสอบ ${result.total} เส้น · ถูก ${result.correct} · ผิด ${result.incorrect}`
})

resetButton.addEventListener('click', () => {
  lab.reset()
  garden.reset()
  lastSpell = null
  casts = 0
  castCount.textContent = 'ร่ายสำเร็จ 0'
  gardenStatus.hidden = false
  spellBadge.hidden = true
  selected = 'sprout'
  setMode('train')
  labStatus.textContent = 'ล้างตัวอย่างและโมเดลแล้ว'
  runeLabel.focus()
})

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') abortStroke()
})
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return
  if (camera.active) camera.stop('ปิดกล้องเมื่อออกจากแท็บ กด Enable camera เพื่อเปิดอีกครั้ง')
  abortStroke()
})
window.addEventListener('pagehide', () => {
  if (camera.active) camera.stop()
})

if (import.meta.env.DEV) {
  Object.assign(window, {
    render_game_to_text: () => JSON.stringify({
      mode, selected, model: lab.modelState,
      train: lab.trainExamples.length, test: lab.testExamples.length,
      casts, lastSpell: lastSpell && { rune: lastSpell.rune, kind: lastSpell.kind },
    }),
  })
}

refresh()

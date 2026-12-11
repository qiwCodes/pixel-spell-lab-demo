import type { HandLandmarker } from '@mediapipe/tasks-vision'
import { cameraPoint } from './geometry'
import { HAND_GAP_MS, pinchRatio, Pinch } from './pinch'
import type { Point } from './stroke'

type CameraState = 'off' | 'starting' | 'live'

interface Handlers {
  state: (state: CameraState, message: string) => void
  cursor: (point: Point | null) => void
  begin: (point: Point) => void
  move: (point: Point) => void
  finish: () => void
  cancel: () => void
}

interface CameraRun {
  abort: AbortController
  pinch: Pinch
  frameId: number
  videoFrames: boolean
  watchdog: number
  lastVideoTime: number
  lastFrameAt: number
  lastDetectionAt: number
  stream?: MediaStream
  task?: HandLandmarker
}

export const POINTER_HELP = 'กดค้างแล้วลากด้วยเมาส์ หรือแตะค้างแล้วลาก'
const DETECTION_INTERVAL_MS = 64

function stopTracks(stream: MediaStream | undefined) {
  stream?.getTracks().forEach((track) => track.stop())
}

function cameraError(error: unknown) {
  const name = error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'เบราว์เซอร์ไม่อนุญาตให้เปิดกล้อง ใช้เมาส์หรือทัชได้'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'ไม่พบกล้องที่ใช้งานได้ ใช้เมาส์หรือทัชได้'
  if (name === 'NotReadableError' || name === 'AbortError') return 'กล้องไม่พร้อมหรือถูกใช้งานอยู่ ใช้เมาส์หรือทัชได้'
  return 'เริ่มภาพจากกล้องไม่ได้ ใช้เมาส์หรือทัชได้'
}

export class CameraInput {
  #run: CameraRun | null = null
  #lastHint = ''

  constructor(private video: HTMLVideoElement, private handlers: Handlers) {}

  get active() { return this.#run !== null }

  async start() {
    if (this.#run) return
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.handlers.state('off', 'กล้องต้องใช้ HTTPS หรือ localhost ใช้เมาส์หรือทัชได้')
      return
    }
    const run: CameraRun = {
      abort: new AbortController(),
      pinch: new Pinch(),
      frameId: 0,
      videoFrames: typeof this.video.requestVideoFrameCallback === 'function',
      watchdog: 0,
      lastVideoTime: -1,
      lastFrameAt: 0,
      lastDetectionAt: -Infinity,
    }
    this.#run = run
    this.handlers.state('starting', 'รออนุญาตกล้อง')
    let phase: 'media' | 'model' = 'media'
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: { ideal: 'user' } },
        audio: false,
      })
      if (this.#run !== run) {
        stopTracks(stream)
        return
      }
      run.stream = stream
      for (const track of stream.getVideoTracks()) {
        track.addEventListener('ended', () => this.stop('กล้องหยุดทำงาน ใช้เมาส์หรือทัชได้'), { signal: run.abort.signal })
        track.addEventListener('mute', () => this.cancelGesture(), { signal: run.abort.signal })
      }
      this.video.srcObject = stream
      await this.video.play()
      if (this.#run !== run) return

      phase = 'model'
      this.handlers.state('starting', 'กำลังโหลดตัวติดตามมือ')
      const assets = `${import.meta.env.BASE_URL}vision/`
      const response = await fetch(`${assets}manifest.json`, {
        headers: { Accept: 'application/json' }, signal: run.abort.signal,
      })
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('Local vision assets are missing.')
      }
      const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
      if (this.#run !== run) return
      const files = await FilesetResolver.forVisionTasks(`${assets}wasm`)
      if (this.#run !== run) return
      const task = await HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: `${assets}hand_landmarker.task`, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numHands: 1,
      })
      if (this.#run !== run) {
        task.close()
        return
      }
      run.task = task
      this.video.hidden = false
      this.#hint('ชูมือข้างเดียวในกรอบ แล้วแยกนิ้วโป้งกับนิ้วชี้')
      run.lastFrameAt = performance.now()
      run.watchdog = window.setInterval(() => {
        if (performance.now() - run.lastFrameAt <= HAND_GAP_MS) return
        run.lastFrameAt = Infinity
        this.cancelGesture()
      }, 75)
      this.#schedule(run)
    } catch (error) {
      if (this.#run !== run) return
      if (phase === 'model') {
        console.warn('Hand Landmarker startup failed', error)
        this.stop('โหลดตัวติดตามมือไม่ได้ รัน npm run setup:vision แล้ว build ใหม่ หรือใช้เมาส์')
      } else {
        this.stop(cameraError(error))
      }
    }
  }

  cancelGesture() {
    if (!this.#run) return
    this.#run.pinch.reset()
    this.handlers.cancel()
    this.handlers.cursor(null)
  }

  stop(message = POINTER_HELP) {
    const run = this.#run
    this.#run = null
    if (run) {
      run.abort.abort()
      if (run.videoFrames) this.video.cancelVideoFrameCallback(run.frameId)
      else cancelAnimationFrame(run.frameId)
      clearInterval(run.watchdog)
      stopTracks(run.stream)
      this.video.pause()
      this.video.srcObject = null
      this.video.hidden = true
      this.handlers.cancel()
      this.handlers.cursor(null)
      this.#lastHint = ''
      try {
        run.task?.close()
      } catch (error) {
        console.warn('Hand Landmarker cleanup failed', error)
      }
    }
    this.handlers.state('off', message)
  }

  #hint(message: string) {
    if (message === this.#lastHint) return
    this.#lastHint = message
    this.handlers.state('live', message)
  }

  #schedule(run: CameraRun) {
    if (this.#run !== run) return
    run.frameId = run.videoFrames
      ? this.video.requestVideoFrameCallback((now, frame) => this.#frame(run, now, frame.mediaTime))
      : requestAnimationFrame((now) => this.#frame(run, now, this.video.currentTime))
  }

  #frame(run: CameraRun, now: number, mediaTime: number) {
    if (this.#run !== run || !run.task) return
    if (this.video.readyState >= 2 && mediaTime !== run.lastVideoTime) {
      run.lastVideoTime = mediaTime
      run.lastFrameAt = now
      if (now - run.lastDetectionAt >= DETECTION_INTERVAL_MS) {
        run.lastDetectionAt = now
        try {
          this.#track(run, run.task.detectForVideo(this.video, now).landmarks[0], now)
        } catch (error) {
          console.warn('Hand Landmarker video processing failed', error)
          this.stop('ตัวติดตามมือหยุดทำงาน ใช้เมาส์หรือทัชได้')
        }
      }
    }
    this.#schedule(run)
  }

  #track(run: CameraRun, landmarks: readonly Point[] | undefined, now: number) {
    const { videoWidth, videoHeight, clientWidth, clientHeight } = this.video
    const ratio = landmarks ? pinchRatio(landmarks, videoWidth, videoHeight) : null
    const tip = landmarks?.[8]
    const hand = tip && ratio !== null && clientWidth > 0 && clientHeight > 0
      ? { point: cameraPoint(tip, videoWidth, videoHeight, clientWidth, clientHeight), ratio } : null
    const action = run.pinch.sample(hand, now)
    this.handlers.cursor(hand?.point ?? null)
    if (action.kind === 'cancel') this.handlers.cancel()
    if (!hand) {
      this.#hint('ชูมือข้างเดียวในกรอบ แล้วแยกนิ้วโป้งกับนิ้วชี้')
      return
    }
    if (action.kind === 'begin') {
      this.handlers.begin(action.start)
      this.handlers.move(action.point)
    }
    if (action.kind === 'move') this.handlers.move(action.point)
    if (action.kind === 'finish') this.handlers.finish()
    if (run.pinch.drawing) {
      this.#hint('กำลังวาด · ปล่อยนิ้วเมื่อวาดเสร็จ')
      return
    }
    this.#hint(run.pinch.armed
      ? 'จีบนิ้วโป้งกับนิ้วชี้แล้วลาก ปล่อยนิ้วเมื่อวาดเสร็จ'
      : 'แยกนิ้วโป้งกับนิ้วชี้ก่อนเริ่มวาด')
  }
}

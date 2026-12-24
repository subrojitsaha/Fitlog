import type { Pixels, TextLine } from './engine'
import Reader from './worker?worker'

/** Photos are read here on the phone; none of them is sent anywhere. */
let worker: Worker | null = null
let calls = 0
const waiting = new Map<number, { ok: (l: TextLine[]) => void; no: (e: Error) => void }>()

function fail(message: string) {
  for (const w of waiting.values()) w.no(new Error(message))
  waiting.clear()
  closeReader()
}

function ask(photo?: Pixels): Promise<TextLine[]> {
  if (!worker) {
    worker = new Reader()
    worker.onmessage = ({ data }: MessageEvent<{ id: number; lines?: TextLine[]; error?: string }>) => {
      const w = waiting.get(data.id)
      waiting.delete(data.id)
      if (data.lines) w?.ok(data.lines)
      else w?.no(new Error(data.error))
    }
    worker.onerror = (e) => fail(e.message || 'The reader stopped')
  }
  const id = ++calls
  return new Promise((ok, no) => {
    waiting.set(id, { ok, no })
    worker!.postMessage({ id, base: new URL('ocr/', document.baseURI).href, photo }, photo ? [photo.data.buffer] : [])
  })
}

/** Downloads the reader, about 10 MB the first time and nothing after that. */
export const openReader = () => ask().then(() => {})
export const readPhoto = async (file: Blob) => ask(await pixels(file))

/** The reader holds a lot of memory, so it goes when the page does. */
export function closeReader() {
  worker?.terminate()
  worker = null
  waiting.clear()
}

async function pixels(file: Blob, maxSide = 2000): Promise<Pixels> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * s)
    canvas.height = Math.round(img.naturalHeight * s)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    canvas.width = canvas.height = 0
    return { data, width, height }
  } finally {
    URL.revokeObjectURL(url)
  }
}

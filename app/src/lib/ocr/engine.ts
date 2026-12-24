// Reads printed text in a photo, on the phone. Two small PP-OCRv6 models: one finds lines of text, one reads a line.
import type { InferenceSession, Tensor } from 'onnxruntime-web/wasm'
import chars from './chars.json'

export interface Pixels {
  data: Uint8ClampedArray
  width: number
  height: number
}

type Point = [number, number]
/** Corners clockwise from the top left of the text. */
type Box = [Point, Point, Point, Point]

export interface TextLine {
  text: string
  score: number
  box: Box
}

export interface Models {
  find: InferenceSession
  read: InferenceSession
  tensor: (data: Float32Array, dims: number[]) => Tensor
}

const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Colour at a fractional position, blended from its four neighbours. */
function sample(img: Pixels, x: number, y: number, out: Float32Array, at: number, plane: number) {
  const { data, width, height } = img
  const px = Math.max(0, Math.min(width - 1.001, x))
  const py = Math.max(0, Math.min(height - 1.001, y))
  const x0 = px | 0
  const y0 = py | 0
  const fx = px - x0
  const fy = py - y0
  const i = (y0 * width + x0) * 4
  const j = i + width * 4
  // The models were trained on blue, green, red.
  for (let c = 0; c < 3; c++) {
    const k = 2 - c
    const v = (data[i + k] * (1 - fx) + data[i + 4 + k] * fx) * (1 - fy) + (data[j + k] * (1 - fx) + data[j + 4 + k] * fx) * fy
    out[at + c * plane] = v / 127.5 - 1
  }
}

function hull(pts: Point[]): Point[] {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list: Point[]) => {
    const h: Point[] = []
    for (const p of list) {
      while (h.length > 1) {
        const [a, b] = [h[h.length - 2], h[h.length - 1]]
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break
        h.pop()
      }
      h.push(p)
    }
    h.pop()
    return h
  }
  return [...half(pts), ...half([...pts].reverse())]
}

/** The smallest rectangle around the points, grown by `grow` of its area over its outline. */
function tightBox(pts: Point[], grow: number): { box: Box; short: number } | null {
  const h = hull(pts)
  if (h.length < 3) return null
  let best: { area: number; ux: number; uy: number; a0: number; a1: number; b0: number; b1: number } | null = null
  for (let i = 0; i < h.length; i++) {
    const p = h[i]
    const q = h[(i + 1) % h.length]
    const len = dist(p, q)
    if (!len) continue
    const ux = (q[0] - p[0]) / len
    const uy = (q[1] - p[1]) / len
    let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const [x, y] of h) {
      const a = x * ux + y * uy
      const b = y * ux - x * uy
      a0 = Math.min(a0, a)
      a1 = Math.max(a1, a)
      b0 = Math.min(b0, b)
      b1 = Math.max(b1, b)
    }
    const area = (a1 - a0) * (b1 - b0)
    if (!best || area < best.area) best = { area, ux, uy, a0, a1, b0, b1 }
  }
  if (!best) return null
  let { ux, uy, a0, a1, b0, b1 } = best
  const w = a1 - a0
  const t = b1 - b0
  const pad = (w * t * grow) / (2 * (w + t) || 1)
  a0 -= pad
  a1 += pad
  b0 -= pad
  b1 += pad
  const corners: Point[] = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(([a, b]) => [a * ux - b * uy, a * uy + b * ux])
  // Start from the top left.
  const byX = [...corners].sort((p, q) => p[0] - q[0])
  const [tl, bl] = byX.slice(0, 2).sort((p, q) => p[1] - q[1])
  const [tr, br] = byX.slice(2).sort((p, q) => p[1] - q[1])
  return { box: [tl, tr, br, bl], short: Math.min(w, t) }
}

async function findLines(m: Models, img: Pixels, maxSide: number): Promise<Box[]> {
  const s = Math.min(1, maxSide / Math.max(img.width, img.height))
  const W = Math.max(32, Math.round((img.width * s) / 32) * 32)
  const H = Math.max(32, Math.round((img.height * s) / 32) * 32)
  const plane = W * H
  const input = new Float32Array(plane * 3)
  const sx = img.width / W
  const sy = img.height / H
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) sample(img, (x + 0.5) * sx - 0.5, (y + 0.5) * sy - 0.5, input, y * W + x, plane)
  const res = await m.find.run({ x: m.tensor(input, [1, 3, H, W]) })
  const map = Object.values(res)[0].data as Float32Array

  // Group touching text pixels.
  const seen = new Uint8Array(plane)
  const boxes: Box[] = []
  const stack: number[] = []
  for (let start = 0; start < plane; start++) {
    if (seen[start] || map[start] <= 0.3) continue
    seen[start] = 1
    stack.push(start)
    const edge: Point[] = []
    let total = 0
    let n = 0
    while (stack.length) {
      const i = stack.pop()!
      const x = i % W
      const y = (i / W) | 0
      total += map[i]
      n++
      let rim = false
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue
          const j = ny * W + nx
          if (map[j] <= 0.3) rim = true
          else if (!seen[j]) {
            seen[j] = 1
            stack.push(j)
          }
        }
      if (rim) edge.push([x, y])
    }
    if (n < 12 || total / n < 0.5) continue
    const b = tightBox(edge, 1.6)
    if (!b || b.short < 3) continue
    boxes.push(b.box.map(([x, y]) => [(x + 0.5) * sx, (y + 0.5) * sy]) as Box)
  }
  return boxes
}

const ROW = 48

/** Reads each box as one line, left to right. */
async function readBoxes(m: Models, img: Pixels, boxes: Box[]): Promise<TextLine[]> {
  const out: TextLine[] = []
  // Similar widths together, so short words aren't padded to the longest line.
  const jobs = boxes
    .map((box) => {
      const w = (dist(box[0], box[1]) + dist(box[3], box[2])) / 2
      const h = (dist(box[0], box[3]) + dist(box[1], box[2])) / 2
      return { box, w: Math.max(16, Math.min(1600, Math.ceil((ROW * w) / Math.max(1, h)))) }
    })
    .sort((a, b) => a.w - b.w)
  for (let i = 0; i < jobs.length; i += 6) {
    const batch = jobs.slice(i, i + 6)
    const W = Math.ceil(Math.max(...batch.map((j) => j.w), 64) / 8) * 8
    const plane = W * ROW
    const input = new Float32Array(batch.length * plane * 3)
    batch.forEach(({ box: [tl, tr, br, bl], w }, b) => {
      for (let y = 0; y < ROW; y++) {
        const v = (y + 0.5) / ROW
        for (let x = 0; x < w; x++) {
          const u = (x + 0.5) / w
          const px = (tl[0] * (1 - u) + tr[0] * u) * (1 - v) + (bl[0] * (1 - u) + br[0] * u) * v
          const py = (tl[1] * (1 - u) + tr[1] * u) * (1 - v) + (bl[1] * (1 - u) + br[1] * u) * v
          sample(img, px - 0.5, py - 0.5, input, b * plane * 3 + y * W + x, plane)
        }
      }
    })
    const res = Object.values(await m.read.run({ x: m.tensor(input, [batch.length, 3, ROW, W]) }))[0]
    const [, steps, kinds] = res.dims
    const p = res.data as Float32Array
    batch.forEach(({ box }, b) => {
      let text = ''
      let sum = 0
      let n = 0
      let prev = 0
      for (let t = 0; t < steps; t++) {
        const o = (b * steps + t) * kinds
        let k = 0
        for (let c = 1; c < kinds; c++) if (p[o + c] > p[o + k]) k = c
        if (k && k !== prev) {
          text += (chars as string[])[k]
          sum += p[o + k]
          n++
        }
        prev = k
      }
      if (n && sum / n >= 0.5) out.push({ text: text.trim(), score: sum / n, box })
    })
  }
  return out
}

function turn(img: Pixels, quarter: 1 | 3): Pixels {
  const src = new Uint32Array(img.data.buffer, img.data.byteOffset, img.width * img.height)
  const W = img.height
  const H = img.width
  const out = new Uint32Array(W * H)
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      const [nx, ny] = quarter === 1 ? [W - 1 - y, x] : [y, H - 1 - x]
      out[ny * W + nx] = src[y * img.width + x]
    }
  return { data: new Uint8ClampedArray(out.buffer), width: W, height: H }
}

const quality = (lines: TextLine[]) => lines.reduce((a, l) => a + l.score * l.text.length, 0)

export async function readText(m: Models, img: Pixels, maxSide = 1600): Promise<TextLine[]> {
  const boxes = await findLines(m, img, maxSide)
  // Lines that run up and down mean the photo is on its side. Which side is found by reading both.
  const upright = boxes.filter((b) => dist(b[0], b[1]) >= dist(b[0], b[3]))
  const long = (list: Box[]) => list.filter((b) => Math.max(dist(b[0], b[1]), dist(b[0], b[3])) > 2 * Math.min(dist(b[0], b[1]), dist(b[0], b[3]))).length
  if (long(boxes) > 4 && long(upright) < long(boxes) / 2) {
    const tries: TextLine[][] = []
    for (const q of [1, 3] as const) {
      const t = turn(img, q)
      tries.push(await readBoxes(m, t, await findLines(m, t, maxSide)))
    }
    return quality(tries[0]) >= quality(tries[1]) ? tries[0] : tries[1]
  }
  return readBoxes(m, img, boxes.filter((b) => dist(b[0], b[3]) < 1.6 * dist(b[0], b[1])))
}

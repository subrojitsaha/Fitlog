import * as ort from 'onnxruntime-web/wasm'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { readText, type Models, type Pixels } from './engine'

ort.env.wasm.numThreads = 1
ort.env.wasm.wasmPaths = { wasm: new URL(wasm, self.location.href).href }

let models: Promise<Models> | null = null
const load = (base: string) => {
  const open = (file: string) => ort.InferenceSession.create(new URL(file, base).href, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' })
  models ??= (async () => {
    const find = await open('find.onnx')
    const read = await open('read.onnx')
    return { find, read, tensor: (data, dims) => new ort.Tensor('float32', data, dims) } satisfies Models
  })().catch((e) => {
    models = null
    throw e
  })
  return models
}

self.onmessage = async ({ data: { id, base, photo } }: MessageEvent<{ id: number; base: string; photo?: Pixels }>) => {
  try {
    const m = await load(base)
    self.postMessage({ id, lines: photo ? await readText(m, photo) : [] })
  } catch (e) {
    self.postMessage({ id, error: e instanceof Error ? e.message : String(e) })
  }
}

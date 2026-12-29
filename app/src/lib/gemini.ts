// Reads label photos with Google's Gemini, using the person's own free key. The key stays in this phone's storage:
// it is not in the backup, and it is only ever sent to Google.
import { getSetting } from './db'
import { NUTRIENTS, scale, type NutrientKey, type Nutrients } from './nutrients'
import { doubtOf, type LabelFood } from './ocr/label'

const API = 'https://generativelanguage.googleapis.com/v1beta/models'
/** Best first. Each has its own free daily limit, so when one is used up the next one reads. */
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest']
const WAIT = 25_000

export const geminiKey = async () => (await getSetting('geminiKey', '')).trim()

export class BadKey extends Error {}

const ASK = `These photos show one packaged food: the front of the pack, the nutrition table, or both.
Fill in the fields from what is printed.
- brand: the maker's brand as printed on the logo, for example "Yoga Bar". Not the company in the address.
- name: what a shopper would call this product, without the brand, slogans, claims or weight. Keep the flavour or variant, for example "Protein Shake Cold Coffee". Use normal capitals.
- basis: "100" if the values you give are from the per 100 g or per 100 ml column, otherwise "serving". Prefer the per 100 column. Never use a % RDA or % daily value column.
- servingGrams: the weight of one serving in g or ml. servingLabel: how the pack counts it, for example "2 slices", or "1 serving".
- packGrams: the net weight.
- Every nutrient in the unit its field asks for; convert if the pack uses another one. Calories in kcal, never kJ.
Copy numbers exactly. Use null for anything that isn't printed or can't be read. Never guess or work out a value.`

const text = (description: string) => ({ type: 'STRING', nullable: true, description })
const number = (description: string) => ({ type: 'NUMBER', nullable: true, description })
const SCHEMA = {
  type: 'OBJECT',
  properties: {
    brand: text('Brand'),
    name: text('Product name without the brand'),
    basis: { type: 'STRING', enum: ['100', 'serving'] },
    servingLabel: text('One serving in words'),
    servingGrams: number('One serving in g or ml'),
    packGrams: number('Net weight in g or ml'),
    ...Object.fromEntries(NUTRIENTS.map((d) => [d.key, number(`${d.label} in ${d.key === 'kcal' ? 'kcal' : d.unit}`)])),
  },
  required: ['brand', 'name', 'basis', 'servingLabel', 'servingGrams', 'packGrams', ...NUTRIENTS.map((d) => d.key)],
}

type Answer = { brand?: string | null; name?: string | null; basis?: string; servingLabel?: string | null; servingGrams?: number | null; packGrams?: number | null } & Partial<Record<NutrientKey, number | null>>

const good = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0

/** Turns the answer into the same shape the phone's own reader gives. */
export function toLabel(a: Answer): LabelFood {
  let n: Nutrients = {}
  for (const { key } of NUTRIENTS) if (good(a[key])) n[key] = a[key]
  const grams = good(a.servingGrams) && a.servingGrams > 0 && a.servingGrams < 2000 ? a.servingGrams : undefined
  if (a.basis !== '100' && grams) n = scale(n, 100 / grams)
  for (const k of Object.keys(n) as NutrientKey[]) n[k] = Math.round(n[k]! * 1000) / 1000
  const per = a.basis === '100' || grams ? '100g' : 'serving'
  const heavy = per === '100g' && ((n.kcal ?? 0) > 910 || (n.protein ?? 0) + (n.carbs ?? 0) + (n.fat ?? 0) > 108)
  return {
    name: (a.name ?? '').trim().slice(0, 60),
    brand: (a.brand ?? '').trim().slice(0, 40),
    n,
    per,
    serving: grams ? { label: a.servingLabel?.trim().slice(0, 30) || '1 serving', grams } : undefined,
    pack: good(a.packGrams) && a.packGrams > 0 ? a.packGrams : undefined,
    doubt: Object.keys(n).length ? (heavy ? 'One number looks too high.' : doubtOf(n)) : '',
  }
}

/** Reads the photos, or throws. `BadKey` means Google refused the key itself. */
export async function askGemini(key: string, photos: Blob[]): Promise<LabelFood> {
  const parts = [...(await Promise.all(photos.map(async (p) => ({ inlineData: { mimeType: 'image/jpeg', data: await small(p) } })))), { text: ASK }]
  const body = JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, mediaResolution: 'MEDIA_RESOLUTION_HIGH', thinkingConfig: { thinkingLevel: 'LOW' } } })
  const stop = AbortSignal.timeout(WAIT)
  let why = ''
  for (const model of MODELS) {
    const res = await fetch(`${API}/${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body, signal: stop })
    const said = await res.json().catch(() => null)
    if (res.ok) {
      const out = said?.candidates?.[0]?.content?.parts?.filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? '').join('')
      if (out) return toLabel(JSON.parse(out) as Answer)
      why = 'Empty answer'
      continue
    }
    why = said?.error?.message ?? `Google said ${res.status}`
    if (refused(res.status, why)) throw new BadKey(why)
    // Used up for today, retired or busy: the next model may still answer.
  }
  throw new Error(why)
}

const refused = (status: number, why: string) => status === 401 || status === 403 || (status === 400 && /api key/i.test(why))

/** Asks Google for its list of models, which is free and proves the key works. */
export async function checkKey(key: string): Promise<void> {
  let res: Response
  try {
    res = await fetch(`${API}?pageSize=1`, { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(WAIT) })
  } catch {
    throw new Error('Google could not be reached. Check the internet and try again.')
  }
  if (res.ok) return
  const said = await res.json().catch(() => null)
  const why = said?.error?.message ?? ''
  throw refused(res.status, why) ? new BadKey('Google did not accept this key. Copy it again, all of it.') : new Error(`Google said ${res.status}. Try again in a minute.`)
}

/** A JPEG small enough to send quickly and still sharp enough for fine print. */
async function small(file: Blob, side = 1800): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const s = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * s)
    canvas.height = Math.round(img.naturalHeight * s)
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const data = canvas.toDataURL('image/jpeg', 0.86).split(',')[1]
    canvas.width = canvas.height = 0
    return data
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Turns the text read from label photos into a food: nutrients per 100g, a serving, a name and a brand.
import { NUTRIENTS, type NutrientKey, type Nutrients } from '../nutrients'
import type { TextLine } from './engine'
import { BRANDS, EVERYDAY, FOOD_WORDS } from './words'

export interface LabelFood {
  name: string
  brand: string
  /** Per 100g, or for one serving when the label doesn't say what a serving weighs. */
  n: Nutrients
  per: '100g' | 'serving'
  serving?: { label: string; grams: number }
  /** Net weight of the pack in grams. */
  pack?: number
  /** Something in the numbers doesn't add up. */
  doubt: string
}

interface Cell {
  text: string
  x0: number
  x1: number
  y: number
  h: number
  /** Drop per pixel to the right, relative to the page. */
  lean: number
}

const ROWS: [NutrientKey | 'salt' | null, RegExp][] = [
  [null, /added|from fat|soluble|mono|poly|mufa|pufa|omega|amino|lactose|starch|polyol|% ?rda|energy requirement/i],
  ['kcal', /energy|calorie|^cal\b/i],
  ['satFat', /satur|staur/i],
  ['transFat', /trans/i],
  ['cholesterol', /cholest/i],
  ['protein', /prot[ec]/i],
  ['carbs', /\bcarb|carb[ohl]/i],
  ['sugar', /sugar/i],
  ['fiber', /fib(re|er)/i],
  ['fat', /\bfat|totalfat/i],
  ['sodium', /sodium/i],
  ['salt', /\bsalt\b/i],
  ['potassium', /potass/i],
  ['calcium', /calcium/i],
  ['iron', /\biron\b/i],
  ['magnesium', /magnes/i],
  ['zinc', /\bzinc\b/i],
  ['phosphorus', /phosph/i],
  ['vitB12', /vit\w*\.? ?b ?-?12|cobalamin/i],
  ['vitB6', /vit\w*\.? ?b ?-?6|pyridox/i],
  ['vitA', /vit\w*\.? ?a\b/i],
  ['vitC', /vit\w*\.? ?c\b|ascorbic/i],
  ['vitD', /vit\w*\.? ?d\d?\b/i],
  ['vitE', /vit\w*\.? ?e\b/i],
  ['folate', /folate|folic/i],
]

const NUM = /^[<~≤]?\s*([\dOo]+(?:[.,]\s?\d+)?)\s*(k?cal|kj|g|gm|gms|mg|mcg|[µμu]g|ml|iu)?\.?\s*(%?)/i
const median = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1] ?? 0
const toNumber = (s: string) => Number(s.replace(/[Oo]/g, '0').replace(',', '.').replace(/\s/g, ''))

function cells(lines: TextLine[]): Cell[] {
  const angle = median(lines.filter((l) => l.box[1][0] - l.box[0][0] > 3 * (l.box[3][1] - l.box[0][1])).map((l) => Math.atan2(l.box[1][1] - l.box[0][1], l.box[1][0] - l.box[0][0])))
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  return lines.flatMap(({ text: read, box }) => {
    const text = read
      .replace(/\bkeal\b/gi, 'kcal')
      .replace(/(\d)\. (\d)/g, '$1.$2')
      // "Protein l g": a one read as a letter.
      .replace(/([a-z:] )[lI|]( ?m?g)$/, (_, a, b) => `${a}1${b}`)
      // "525.2 / 2197.4" is kcal and kJ side by side.
      .replace(/^\W*(\d[\d.,]*)\s*(?:k?cal)?\s*\/\s*\d[\d.,]*\s*(?:kj)?\W*$/i, '$1')
    const p = box.map(([x, y]) => [x * c + y * s, y * c - x * s])
    const x0 = (p[0][0] + p[3][0]) / 2
    const x1 = (p[1][0] + p[2][0]) / 2
    const cell = {
      text,
      x0,
      x1,
      y: (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4,
      h: Math.hypot(p[3][0] - p[0][0], p[3][1] - p[0][1]),
      lean: x1 - x0 > 60 ? (p[1][1] + p[2][1] - p[0][1] - p[3][1]) / 2 / (x1 - x0) : 0,
    }
    // Columns set close together can be read as one line: "405.98 133.97 6.70".
    const parts = [...text.matchAll(/\S+/g)]
    if (parts.length < 2 || !parts.every((m) => /^[<~]?\d[\d.,]*%?$/.test(m[0]))) return [cell]
    const wide = (x1 - x0) / text.length
    return parts.map((m) => ({ ...cell, text: m[0], x0: x0 + m.index * wide, x1: x0 + (m.index + m[0].length) * wide, lean: 0 }))
  })
}

interface Row {
  cell: Cell
  key: NutrientKey | 'salt' | null
  /** Unit in the name, "Sodium (mg)". */
  unit: string
  inline?: Value
}
interface Value {
  v: number
  unit: string
  pct: boolean
}

function value(text: string): Value | null {
  const m = text.trim().match(NUM)
  if (!m || (/^[Oo]+$/.test(m[1]) && m[1].length > 1)) return null
  const v = toNumber(m[1])
  return Number.isFinite(v) ? { v, unit: (m[2] ?? '').toLowerCase(), pct: !!m[3] } : null
}

/** A box that holds only a number, with its unit perhaps. */
const isValue = (t: string) => /^[<~≤]?\s*(\d[\d.,\s]*|[Oo])\s*(k?cal|kj|gms?|g|mg|mcg|[µμu]g|ml|iu)?\.?\s*%?\W{0,2}$/i.test(t.trim())
const isBlank = (t: string) => /^[\s*\-–—_.|]+$/.test(t)

function rows(all: Cell[]): Row[] {
  const out: Row[] = []
  for (const cell of all) {
    const text = cell.text.replace(/([a-z])\(/gi, '$1 (')
    if (text.length > 60 || isValue(text)) continue
    const hit = ROWS.find(([, re]) => re.test(text))
    if (!hit) continue
    // Sentences about the diet mention energy and fat too.
    if (text.replace(/\(.*?\)/g, '').trim().split(/\s+/).length > 6) continue
    const unit = text.match(/\(\s*(k?cal|kj|gms?|g|9|mg|mcg|[µμu]g|iu|1u)\s*[)\]]?/i)?.[1].toLowerCase() ?? ''
    const kcal = hit[0] === 'kcal' ? text.match(/([\d.,]+)\s*k?cal/i) : null
    const tail = kcal ? kcal[0] : text.replace(/\([^)]*\)/g, ' ').match(/[a-z:]\s*([<~]?\s*(?:\d[\d.,]*|O)\s*(?:k?cal|kj|gms?|g|mg|mcg|[µμu]g|iu)?)\s*$/i)?.[1]
    const inline = tail && !/b ?-?(6|12)$/i.test(text) ? (value(tail) ?? undefined) : undefined
    out.push({ cell, key: hit[0], unit: unit === '9' ? 'g' : unit === '1u' ? 'iu' : unit, inline })
  }
  return out
}

/** Pairs names with the numbers of one column. On a creased pack the rows drift, so neighbours must drift together. */
function align(names: Cell[], values: Cell[], gap: number): (Cell | null)[] {
  const N = names.length
  const M = values.length
  const SKIP = 0.7
  const off = (i: number, j: number) => {
    const n = names[i]
    return (values[j].y - n.y - n.lean * ((values[j].x0 + values[j].x1) / 2 - (n.x0 + n.x1) / 2) * 0.5) / gap
  }
  // best[i][j]: names up to i and values up to j used, with i and j paired.
  const best: number[][] = []
  const from: [number, number][][] = []
  let end: [number, number, number] = [Infinity, -1, -1]
  for (let i = 0; i < N; i++) {
    best.push([])
    from.push([])
    for (let j = 0; j < M; j++) {
      const o = off(i, j)
      let b = Infinity
      let f: [number, number] = [-1, -1]
      if (Math.abs(o) < 1.6) {
        b = (i + j) * SKIP + Math.abs(o) * 0.5
        for (let a = Math.max(0, i - 6); a < i; a++)
          for (let c = Math.max(0, j - 6); c < j; c++) {
            const t = best[a][c] + (i - a - 1 + (j - c - 1)) * SKIP + Math.abs(o - off(a, c)) * 1.5
            if (t < b) {
              b = t
              f = [a, c]
            }
          }
        b += Math.abs(o) * 0.15
      }
      best[i].push(b)
      from[i].push(f)
      const total = b + (N - 1 - i + (M - 1 - j)) * SKIP
      if (total < end[0]) end = [total, i, j]
    }
  }
  const out: (Cell | null)[] = names.map(() => null)
  let [, i, j] = end
  while (i >= 0) {
    out[i] = values[j]
    ;[i, j] = from[i][j]
  }
  return out
}

const inUnit = (key: NutrientKey | 'salt', { v, unit }: Value, named: string): number => {
  const u = (unit || named).replace(/^gms?$/, 'g').replace(/^(mcg|ug|μg)$/, 'µg')
  if (key === 'kcal') return u === 'kj' ? v / 4.184 : v
  if (key === 'salt') return u === 'mg' ? v / 1000 : v
  const want = NUTRIENTS.find((d) => d.key === key)!.unit
  if (u === 'iu') return key === 'vitD' ? v / 40 : key === 'vitA' ? v * 0.3 : key === 'vitE' ? v * 0.67 : v
  const size: Record<string, number> = { g: 1e6, mg: 1e3, µg: 1 }
  return size[u] && size[want] ? (v * size[u]) / size[want] : v
}

const SERVING = /serv(?:e|ing)s?\s*size\D{0,14}?(\d+(?:\.\d+)?)\s*(g|ml|m\b)/i

function servingOf(text: string): LabelFood['serving'] {
  const m = text.match(SERVING) ?? text.match(/(?:serve|serving)\s*(?:size)?\s*(?:is)?\s*:?-?\s*(\d+(?:\.\d+)?)\s*(g|ml)\b/i) ?? text.match(/serv\w*\s*size\s*-?\s*(?:is)?.{0,16}?\((\d+(?:\.\d+)?)\s*(g|ml)/i) ?? text.match(/size\s*is.{0,14}?\((\d+)\s*(g)/i) ?? text.match(/serv(?:e|ing)s?\s*size[^()]{0,34}\(\s*[~≈]?\s*(\d+(?:\.\d+)?)\s*(g|ml)/i) ?? text.match(/\bper\s*serv(?:e|ing)\W{0,6}[~≈]?\s*(\d+(?:\.\d+)?)\s*(g|ml)\b/i) ?? text.match(/serve\s*size\s*-?\s*(\d+)/i)
  if (!m) return undefined
  const grams = Number(m[1])
  if (!(grams > 0 && grams < 1000)) return undefined
  const near = text.slice(m.index!, m.index! + 60)
  const pieces = near.match(/(\d+)\s*(slices?|pieces?|pcs|biscuits?|cookies?|scoops?|tbsp|tsp|cups?|bars?)\b/i)
  return { label: pieces ? `${pieces[1]} ${pieces[2].toLowerCase()}` : '1 serving', grams }
}

/** What doesn't add up in a set of numbers, in words, or nothing. */
export function doubtOf(n: Nutrients): string {
  const { kcal, protein = 0, carbs = 0, fat = 0 } = n
  const sum = protein * 4 + carbs * 4 + fat * 9
  if (kcal == null || n.protein == null || n.carbs == null || n.fat == null) return 'Some numbers could not be read.'
  if (Math.abs(sum - kcal) > Math.max(25, kcal * 0.18) && Math.abs(sum - (n.fiber ?? 0) * 2 - kcal) > Math.max(25, kcal * 0.18)) return "The calories don't match the macros, so one number may be wrong."
  if ((n.sugar ?? 0) > carbs + 0.5 || (n.satFat ?? 0) > fat + 0.3) return 'One number looks too high.'
  return ''
}

type Kind = '100' | 'serve' | 'pct' | ''

function table(lines: TextLine[]): Pick<LabelFood, 'n' | 'per' | 'serving' | 'doubt'> & { found: number } {
  const all = cells(lines)
  const text = [...all].sort((a, b) => a.y - b.y).map((c) => c.text).join(' \n ')
  const serving = servingOf(text)
  const none = { n: {}, per: '100g' as const, serving, doubt: '', found: 0 }
  let names = rows(all)
  if (names.filter((r) => r.key).length < 2) return none

  // The names stand in one column. Anything far from it is another table or a sentence.
  const left = median(names.filter((r) => r.key).map((r) => r.cell.x0))
  const h = median(names.map((r) => r.cell.h))
  names = names.filter((r) => Math.abs(r.cell.x0 - left) < h * 5).sort((a, b) => a.cell.y - b.cell.y)
  // Names in a block: a claim higher up the pack isn't a row of the table.
  const step = median(names.slice(1).map((r, i) => r.cell.y - names[i].cell.y))
  let block: Row[] = []
  for (let i = 0, from = 0; i < names.length; i++)
    if (i === names.length - 1 || names[i + 1].cell.y - names[i].cell.y > Math.max(step, h) * 3) {
      if (i + 1 - from > block.length) block = names.slice(from, i + 1)
      from = i + 1
    }
  names = block
  if (names.length < 2) return none
  const top = names[0].cell.y
  const bottom = names[names.length - 1].cell.y
  // Rows this app has no use for still take up a line, so they count when pairing.
  const listed: Row[] = [...names]
  for (const c of all)
    if (!names.some((r) => r.cell === c) && c.y > top && c.y < bottom && Math.abs(c.x0 - left) < h * 3 && /[a-z]{3}.*\(\w+\)?/i.test(c.text) && !isValue(c.text)) listed.push({ cell: c, key: null, unit: '' })
  listed.sort((a, b) => a.cell.y - b.cell.y)
  const steps = listed.slice(1).map((r, i) => r.cell.y - listed[i].cell.y).filter((d) => d > h * 0.6)
  const gap = Math.max(h, median(steps) || h * 1.4)
  const right = median(names.map((r) => r.cell.x1))

  // Another list to the right, amino acids for one, ends this table.
  const other = all.filter((c) => c.x0 > right + h && c.y > top - gap && c.y < bottom + gap && /[a-z]{4}/i.test(c.text) && !isValue(c.text) && !value(c.text))
  const wall = other.length >= 6 ? median(other.map((c) => c.x0)) - h : Infinity
  const numbers = all
    .filter((c) => (isValue(c.text) || isBlank(c.text)) && c.x0 > left + h * 2 && (c.x0 + c.x1) / 2 < wall && c.y > top - gap * 1.1 && c.y < bottom + gap * 1.1)
    // "100g" over a column is its heading.
    .filter((c) => c.y > top - gap * 0.3 || !/^\d+\s*(g|gm|ml)$/i.test(c.text.trim()))
    .sort((a, b) => a.x0 + a.x1 - b.x0 - b.x1)
  const groups: Cell[][] = []
  for (const c of numbers) {
    const g = groups[groups.length - 1]
    const mid = (c.x0 + c.x1) / 2
    const of = (pick: (x: Cell) => number) => median(g!.map(pick))
    const inside = g && mid < of((x) => x.x1) + h * 0.2
    const around = g && c.x0 < of((x) => (x.x0 + x.x1) / 2)
    if (inside || around) g.push(c)
    else groups.push([c])
  }

  const columns = groups
    .filter((g) => g.filter((c) => !isBlank(c.text)).length >= 3)
    .map((g) => {
      const x0 = Math.min(...g.map((c) => c.x0))
      const x1 = Math.max(...g.map((c) => c.x1))
      const head = all
        .filter((c) => c.y < top + gap * 0.4 && c.y > top - gap * 5 && c.x1 > x0 - h * 0.3 && c.x0 < x1 + h * 0.3 && c.x1 - c.x0 < h * 14 && !g.includes(c))
        .sort((a, b) => a.y - b.y)
        .map((c) => c.text)
        .join(' ')
      let kind: Kind = ''
      if (g.filter((c) => /%/.test(c.text)).length > g.length / 3 || /%|rda|\bdv\b/i.test(head)) kind = 'pct'
      else if (/\b100\s*(g|ml|m\b|9)?/i.test(head)) kind = '100'
      else if (/serv|slice|pack|\b\d+\s*(g|ml)\b/i.test(head)) kind = 'serve'
      const paired = align(listed.map((r) => r.cell), [...g].sort((a, b) => a.y - b.y), gap)
      return { kind, all: g.map((c) => ({ y: c.y, v: value(c.text) })), got: listed.map((r, i) => (paired[i] && r.key ? value(paired[i]!.text) : null)) }
    })
    .filter((c) => c.kind !== 'pct')
  if (listed.filter((r) => r.key && r.inline).length >= 3) {
    // "Protein 5.3 g": name and number were read as one piece.
    const extra = columns.find((c) => c.kind === '100') ?? columns[0]
    if (extra) extra.got = extra.got.map((v, i) => listed[i].inline ?? v)
    else {
      const head = all.filter((c) => c.y < top && c.y > top - gap * 5).map((c) => c.text).join(' ')
      columns.push({ all: [], kind: /per\s*100/i.test(head) ? '100' : /serv|per\s*\d+\s*g/i.test(head) ? 'serve' : '', got: listed.map((r) => r.inline ?? null) })
    }
  }
  if (!columns.length) return none
  // "Calories: 624 kcal" printed over the table wins over a stray number beside it.
  if (columns.length === 1) listed.forEach((r, i) => r.key === 'kcal' && r.inline?.unit && (columns[0].got[i] = r.inline))

  // With two columns and a known serving, the numbers themselves say which column is which.
  const S = serving?.grams
  let [a, b] = columns
  if (b && S && Math.abs(S - 100) > 8) {
    const ratio = median(a.got.map((v, i) => (v && b.got[i] && b.got[i]!.v > 0 && v.v > 0 ? v.v / b.got[i]!.v : NaN)).filter(Number.isFinite))
    const near = (r: number) => Math.abs(ratio / r - 1) < 0.12
    if (near(100 / S)) [a.kind, b.kind] = ['100', 'serve']
    else if (near(S / 100)) [a.kind, b.kind] = ['serve', '100']
  }
  // A stray column, prices beside the table for one, has no steady ratio to the first.
  if (b && !b.kind) {
    const ratios = a.got.map((v, i) => (v && v.v > 0 && b.got[i] && b.got[i]!.v > 0 ? v.v / b.got[i]!.v : NaN)).filter(Number.isFinite)
    const mid = median(ratios)
    if (ratios.length < 3 || ratios.filter((r) => Math.abs(r / mid - 1) < 0.15).length < ratios.length * 0.6) b = undefined as never
  }
  const says100 = /per\s*100\s*(g|ml)/i.test(text)
  if (!a.kind && b?.kind) a.kind = b.kind === '100' ? 'serve' : '100'
  if (!a.kind) a.kind = says100 || !S ? '100' : 'serve'
  if (b && a.kind === b.kind) b = undefined as never
  const hundred = [a, b].find((c) => c?.kind === '100')
  const serve = [a, b].find((c) => c && c.kind !== '100')

  const n: Nutrients = {}
  let salt: number | undefined
  let odd = false
  const f = S ? 100 / S : 1
  listed.forEach((r, i) => {
    if (!r.key || (r.key !== 'salt' && n[r.key] != null)) return
    const read = (c?: { got: (Value | null)[] }) => (c?.got[i] && !c.got[i]!.pct ? inUnit(r.key!, c.got[i]!, r.unit) : undefined)
    let p = read(hundred)
    let q = read(serve)
    if (q != null && (S || !hundred)) q *= hundred || S ? f : 1
    else q = undefined
    if (p != null && serve && S && hundred) {
      // The other column confirms a number when it holds the same amount for a serving, near this row.
      const near = serve.all.filter((c) => c.v && !c.v.pct && Math.abs(c.y - r.cell.y) < gap * 1.7).map((c) => inUnit(r.key!, c.v!, r.unit) * f)
      const agrees = (x: number) => near.some((y) => Math.abs(x - y) <= Math.max(0.06 * x, 0.06 * f, r.key === 'kcal' || r.key === 'sodium' ? 2 : 0))
      if (near.length && !agrees(p)) {
        // A lost decimal point makes a number ten times too big.
        if (p >= 10 && Number.isInteger(p) && agrees(p / 10)) p /= 10
        else if (q != null) odd = true
      }
    }
    const v = p ?? q
    if (v == null) return
    if (r.key === 'salt') salt = v
    else n[r.key] = Math.round(v * 1000) / 1000
  })
  if (n.sodium == null && salt != null) n.sodium = Math.round(salt * 400)
  if (n.kcal == null) {
    // American labels print the calories much larger than the rest, with the number at the far side.
    const word = all.filter((c) => /^\W*calories\b/i.test(c.text)).sort((x, y) => y.h - x.h)[0]
    const beside = word && all.filter((c) => c !== word && /^\d{1,4}$/.test(c.text.trim()) && c.x0 > word.x0 && Math.abs(c.y - word.y - word.lean * (c.x0 - word.x0)) < Math.max(c.h, word.h) * 0.8).sort((x, y) => y.h - x.h)[0]
    const v = word && (Number(word.text.match(/(\d{1,4})\s*(kcal)?\W*$/i)?.[1]) || Number(beside?.text))
    if (v) n.kcal = Math.round(v * (hundred ? 1 : f) * 1000) / 1000
  }
  // 100g can't hold more than 100g: then the column was for 100g all along.
  const heavy = (x: Nutrients) => (x.kcal ?? 0) > 910 || (x.protein ?? 0) + (x.carbs ?? 0) + (x.fat ?? 0) > 108
  if (!hundred && S && heavy(n)) for (const k of Object.keys(n) as NutrientKey[]) n[k] = Math.round((n[k]! / f) * 1000) / 1000

  const per = hundred || S ? '100g' : 'serving'
  const doubt = doubtOf(n) || (odd ? 'The two columns on the label disagree on a number.' : '')
  return { n, per, serving, doubt, found: Object.keys(n).length }
}

/** Words on the front that sell the food rather than name it. */
const CLAIM =
  /%|₹|\brs\.?\b|\d+\s?(g|gm|kg|kcal|mg|ml|oz|lb|n|p)\b|^\W*\d+\W*$|^no\b|\bno added|\bfree\b(?! ?gems)|\bsource\b|label|promise|ingredient|\b(low|high|rich)\b|^\W*net\b|\bweight\b|\bqty|quantity|\bmade\b|natural|vitamin|immunity|\bfssa|\blic\b|contains|\bnew\b|improved|extra\b|approx|serving|\bmrp|\boff\b|\bonly\b|address|customer|marketed|nutri(?!us|t)|preserv|colours?\b|ready\b|\bpacks?\b|purity|quality|premium quality|tasty?\b|\btaste|goodness|\bjust\b|since|suggest|www|\.com|product of|\bfor\b|\byour?\b|\bbest\b|clinical|tested|certif|recipe|promo|\bsave\b|\bbuy\b|\bget\b|family pack|100/i
const title = (s: string) =>
  s
    .replace(/[™®°"“”*_|^~!#:;,]|\([^)]*$|^[^)(]*\)/g, ' ')
    .replace(/[·•]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => (w.length > 1 && (w === w.toUpperCase() || w === w.toLowerCase()) ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(' ')

/** Letters that differ between two words. */
function apart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)))
    row = next
  }
  return row[b.length]
}

const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const slack = (n: number) => (n < 6 ? 0 : n < 9 ? 1 : 2)

/** The food word this is, allowing a misread letter in a longer one: "Proten" is protein. */
function foodWord(w: string): string {
  const f = flat(w)
  if (FOOD_WORDS.has(f)) return f
  if (f.length < 6) return ''
  for (const x of FOOD_WORDS) if (Math.abs(x.length - f.length) <= 1 && x.length > 5 && apart(x, f) <= 1) return x
  return ''
}

/** Splits words the reader ran together, "DALMAKHANI", when every part is a food. */
function unglue(w: string): string {
  const f = flat(w)
  if (f.length < 7 || foodWord(w)) return w
  for (let i = 3; i <= f.length - 3; i++) if (FOOD_WORDS.has(f.slice(0, i)) && FOOD_WORDS.has(f.slice(i))) return `${f.slice(0, i)} ${f.slice(i)}`
  return w
}

interface Found {
  brand: string
  used: Set<Cell>
}

/** A brand from the list, printed as one line or as words close together. */
function knownBrand(all: Cell[], brands: string[], top: number): Found | null {
  let best: (Found & { score: number }) | null = null
  const offer = (brand: string, used: Cell[], exact: boolean, own: boolean) => {
    const h = Math.max(...used.map((c) => c.h))
    const score = h / top + (exact ? 0.25 : 0) + Math.min(flat(brand).length, 12) * 0.05 + (own ? 0.4 : 0)
    if (!best || score > best.score) best = { brand, used: new Set(used), score }
  }
  const mine = new Set(brands.map(flat))
  for (const brand of [...brands, ...BRANDS]) {
    const b = flat(brand)
    if (b.length < 2) continue
    const own = mine.has(b)
    const parts = brand.split(/[\s-]+/).map(flat).filter(Boolean)
    for (const c of all) {
      const t = flat(c.text)
      if (EVERYDAY.has(b) && !own) {
        if (t === b && c.h > top * 0.25) offer(brand, [c], true, own)
        continue
      }
      // A short or everyday word only counts as a logo: alone on its line and not small.
      const off = apart(t.replace(/s$/, ''), b.replace(/s$/, ''))
      const alone = off === 0 || (t[0] === b[0] && !foodWord(t) && (off <= slack(b.length) || (b.length > 6 && off === 2 && t.slice(0, 4) === b.slice(0, 4))))
      if (alone && c.h > top * (b.length < 5 ? 0.3 : 0.12)) offer(brand, [c], t === b, own)
      else if (b.length > 5 && t.startsWith(b) && c.h > top * 0.12) offer(brand, [c], true, own)
    }
    if (parts.length < 2) continue
    // "Mother" over "Dairy": each word on its own line.
    const near: Cell[] = []
    for (const p of parts) {
      const c = all.filter((x) => !near.includes(x) && apart(flat(x.text), p) <= slack(p.length) && (!near.length || (x.h < near[0].h * 2.2 && near[0].h < x.h * 2.2 && Math.abs(x.y - near[near.length - 1].y) < 2.2 * Math.max(x.h, near[0].h) && x.x0 < near[0].x1 + x.h * 2 && x.x1 > near[0].x0 - x.h * 2)))[0]
      if (!c) break
      near.push(c)
    }
    if (near.length === parts.length && Math.max(...near.map((c) => c.h)) > top * 0.1) offer(brand, near, true, own)
  }
  return best
}

/** Finds the line that says what the food is, then the lines that belong to it. The brand is a known one, or the logo above. */
function front(lines: TextLine[], brands: string[]): { name: string; brand: string; words: string[] } {
  const all = cells(lines).filter((c) => /[a-z]{2}/i.test(c.text) && c.h > 0)
  if (!all.length) return { name: '', brand: '', words: [] }
  const top = Math.max(...all.map((c) => c.h))
  const known = knownBrand(all, brands, top)
  let brand = known?.brand ?? ''
  const own = flat(brand)
  const rest = all
    .filter((c) => !known?.used.has(c) && !(own.length > 3 && own.includes(flat(c.text)) && flat(c.text).length > 2))
    .map((c) => {
      // "Britannia Good Day" on one line: the brand is said once.
      let text = c.text
      if (known) text = text.replace(new RegExp(known.brand.replace(/[^a-z0-9]+/gi, '[^a-z0-9]*'), 'i'), ' ')
      const words = text.replace(/([a-z])([A-Z][a-z])/g, '$1 $2').split(/[\s/]+/).filter((w) => flat(w)).map(unglue).join(' ').split(' ')
      const foods = words.filter((w) => foodWord(w)).length
      return { c, text: words.map((w) => foodWord(w) || w).join(' '), foods, share: foods / Math.max(1, words.length), count: words.length, claim: CLAIM.test(c.text) }
    })
    .filter((w) => /[a-z]{3}/i.test(w.text))
  const usable = rest.filter((w) => !w.claim && w.count <= 6)
  if (!usable.length) return { name: '', brand, words: [] }

  const big = Math.max(...usable.map((w) => w.c.h))
  // A word that names a food beats a bigger one that doesn't.
  const score = (w: (typeof usable)[number]) => Math.sqrt(w.c.h / big) * (w.foods ? 1 + 0.35 * Math.min(w.foods, 3) * w.share : 0.45) * (w.c.h < big * 0.13 ? 0.3 : 1)
  const main = usable.reduce((m, w) => (score(w) > score(m) ? w : m))
  const block = [main]
  const joins = (a: Cell, b: Cell) => {
    const [hi, lo] = [Math.max(a.h, b.h), Math.min(a.h, b.h)]
    const over = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)
    const dy = Math.abs(a.y - b.y)
    // Next line of the same block, or the next word on the same line.
    return lo > hi * 0.36 && ((dy < (a.h + b.h) * 0.5 + hi * 0.75 && dy > lo * 0.5 && over > 0.25 * Math.min(a.x1 - a.x0, b.x1 - b.x0)) || (dy <= lo * 0.6 && over > -hi * 1.2 && over < lo))
  }
  for (let grew = true; grew && block.length < 5; ) {
    grew = false
    for (const w of usable) {
      if (block.includes(w) || block.length > 4 || !block.some((k) => joins(k.c, w.c))) continue
      // Without a known brand, a wordless logo right over the name is the brand, not part of it.
      if (!w.foods && !brand && w.c.y < main.c.y) continue
      if (w.c.h < main.c.h * (w.count > 3 ? 0.6 : w.foods ? 0 : 0.5)) continue
      if (block.reduce((t, k) => t + k.count, w.count) > 8) continue
      block.push(w)
      grew = true
    }
  }
  // "Cerelac" in big letters over a small "Wheat" is part of the name once the brand is known.
  const loud = usable.find((w) => w.c.h === big)!
  if (known && !block.includes(loud) && big > main.c.h * 1.5 && loud.count <= 3) block.push(loud)
  if (!brand) {
    const logo = usable
      .filter((w) => !block.includes(w) && !w.foods && w.count <= 3 && w.c.h > big * 0.16 && flat(w.text).length > 2)
      .map((w) => ({ w, s: w.c.h / big + (w.c.y < main.c.y ? 0.5 : 0) }))
      .sort((a, b) => b.s - a.s)[0]?.w
    if (logo) brand = title(logo.text)
  }
  // Read the block the way it is printed: line by line, left to right.
  block.sort((a, b) => (Math.abs(a.c.y - b.c.y) < Math.min(a.c.h, b.c.h) * 0.6 ? a.c.x0 - b.c.x0 : a.c.y - b.c.y))
  const said = new Set<string>()
  const name = title(block.map((w) => w.text).join(' '))
    .split(' ')
    .filter((w) => !said.has(flat(w)) && said.add(flat(w)))
    .join(' ')
  // Other big lines, offered when the guess is wrong.
  const words = [...new Set(usable.filter((w) => w.c.h > big * 0.16).sort((a, b) => b.c.h - a.c.h).map((w) => title(w.text)))].slice(0, 8)
  return { name: name.slice(0, 60), brand, words }
}

/** `photos`: the lines read from each photo, in the order they were added. */
export function labelFood(photos: TextLine[][], brands: string[] = []): LabelFood {
  const tables = photos.map(table)
  const at = tables.reduce((b, t, i) => (t.found > tables[b].found ? i : b), 0)
  const t = tables[at] ?? { n: {}, per: '100g' as const, doubt: '', found: 0 }
  // The front is any other photo. With one photo the back is all there is, and only a known brand can be trusted.
  const others = photos.filter((_, i) => i !== at || !tables[i].found)
  const faces = others.map((p) => front(p, brands))
  const back = photos.length ? front(photos[at], brands) : { name: '', brand: '' }
  const known = brands.includes(back.brand) ? back.brand : ''
  const text = photos.flat().map((l) => l.text).join(' ')
  const pack = text.match(/net\s*(?:qty|quantity|wt|weight)\W{0,8}(?:\(g\))?\D{0,6}(\d+)\s*(g|ml)\b/i)
  return {
    name: faces.find((f) => f.name)?.name ?? '',
    brand: faces.find((f) => brands.includes(f.brand))?.brand || known || (faces.find((f) => f.brand)?.brand ?? ''),
    n: t.n,
    per: t.per,
    serving: t.serving ?? tables.find((x) => x.serving)?.serving,
    pack: pack ? Number(pack[1]) : undefined,
    doubt: t.found ? t.doubt : '',
  }
}

const HALVES: Record<string, number> = { half: 0.5, quarter: 0.25, a: 1, one: 1, two: 2, three: 3, four: 4, full: 1, whole: 1 }

/** What the note says was eaten: "40g", "half pack", "2 servings of 30g". */
export function eaten(note: string, food: Pick<LabelFood, 'serving' | 'pack'>): { grams?: number; servings?: number } {
  // "The label says 100g, I had 40g": the label's own figure isn't what was eaten.
  const t = note.toLowerCase().replace(/(per|label|labels|table|every|each 100)\b[^.,;]{0,24}?\b100\s*(g|gm|gms|grams?|ml)\b/g, ' ')
  const count = t.match(/(\d+(?:\.\d+)?|half|quarter|one|two|three|four|full|whole|a)\s*(?:a\s+|an\s+|of\s+|the\s+)*(servings?|serves?|packs?|packets?|slices?|pieces?|scoops?|bars?|bottles?|cups?)\b/)
  const times = count ? (HALVES[count[1]] ?? Number(count[1])) : undefined
  const weights = [...t.matchAll(/(\d+(?:\.\d+)?)\s*(kg|gms?|grams?|g|ml)\b/g)].map((m) => Number(m[1]) * (m[2] === 'kg' ? 1000 : 1))
  const g = weights[weights.length - 1]
  if (g && times && /(of|x|each|\*)\s*\d+(?:\.\d+)?\s*(g|ml)|(g|gm|grams?|ml)\s*each/.test(t)) return { grams: g * times }
  if (g && times && times < 1) return { grams: g * times }
  if (g) return { grams: g }
  if (!times || !count) return {}
  const pieces = food.serving?.label.match(/^(\d+)\s+(\w+)/)
  if (/pack|bottle|bar/.test(count[2]) && food.pack) return { grams: food.pack * times }
  if (food.serving) return { grams: food.serving.grams * (pieces && Number(pieces[1]) > 1 && pieces[2].slice(0, 4) === count[2].slice(0, 4) ? times / Number(pieces[1]) : times) }
  return { servings: times }
}


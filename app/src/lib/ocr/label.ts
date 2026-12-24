// Turns the text read from label photos into a food: nutrients per 100g, a serving, a name and a brand.
import { NUTRIENTS, type NutrientKey, type Nutrients } from '../nutrients'
import type { TextLine } from './engine'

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
  [null, /added|soluble|mono|poly|mufa|pufa|omega|amino|lactose|starch|polyol|% ?rda|energy requirement/i],
  ['kcal', /energy|calorie|^cal\b/i],
  ['satFat', /satur|staur/i],
  ['transFat', /trans/i],
  ['cholesterol', /cholest/i],
  ['protein', /prot[ec]/i],
  ['carbs', /carb[ohl]/i],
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
    const text = read.replace(/\bkeal\b/gi, 'kcal')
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
  const m = text.match(SERVING) ?? text.match(/(?:serve|serving)\s*(?:size)?\s*(?:is)?\s*:?-?\s*(\d+(?:\.\d+)?)\s*(g|ml)\b/i) ?? text.match(/serv\w*\s*size\s*-?\s*(?:is)?.{0,16}?\((\d+(?:\.\d+)?)\s*(g|ml)/i) ?? text.match(/size\s*is.{0,14}?\((\d+)\s*(g)/i) ?? text.match(/serve\s*size\s*-?\s*(\d+)/i)
  if (!m) return undefined
  const grams = Number(m[1])
  if (!(grams > 0 && grams < 1000)) return undefined
  const near = text.slice(m.index!, m.index! + 60)
  const pieces = near.match(/(\d+)\s*(slices?|pieces?|pcs|biscuits?|cookies?|scoops?|tbsp|tsp|cups?|bars?)\b/i)
  return { label: pieces ? `${pieces[1]} ${pieces[2].toLowerCase()}` : '1 serving', grams }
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

  const per = hundred || S ? '100g' : 'serving'
  const { kcal, protein = 0, carbs = 0, fat = 0 } = n
  const sum = protein * 4 + carbs * 4 + fat * 9
  let doubt = ''
  if (kcal == null || n.protein == null || n.carbs == null || n.fat == null) doubt = 'Some numbers could not be read.'
  else if (Math.abs(sum - kcal) > Math.max(25, kcal * 0.18) && Math.abs(sum - (n.fiber ?? 0) * 2 - kcal) > Math.max(25, kcal * 0.18)) doubt = "The calories don't match the macros, so one number may be wrong."
  else if (odd) doubt = 'The two columns on the label disagree on a number.'
  else if ((n.sugar ?? 0) > carbs + 0.5 || (n.satFat ?? 0) > fat + 0.3) doubt = 'One number looks too high.'
  return { n, per, serving, doubt, found: Object.keys(n).length }
}

/** Words on the front that sell the food rather than name it. */
const CLAIM = /protein(?! (bar|shake|chips|powder|oats|bread|milk))|%|\d+\s?(g|kcal|mg)\b|^\W*\d|^no\b|no added|free|source|label|promise|ingredient|low |high|net |qty|quantity|made|natural|vitamin|oil|good$|with|fssa|lic|store|contains|clean|new\b|approx|serv|mrp|address|customer|marketed|nutri/i
const title = (s: string) =>
  s
    .replace(/[™®°"“”*_|]/g, '')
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

/** The biggest words on the front are its name; the brand stands above or beside them, or is one you have used before. */
function front(lines: TextLine[], brands: string[]): { name: string; brand: string } {
  const all = cells(lines).filter((c) => /[a-z]{3}/i.test(c.text))
  const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
  const page = flat(all.map((c) => c.text).join(' '))
  const same = (b: string, t: string) => flat(b).length > 4 && apart(flat(b), flat(t)) <= 2 && flat(t).length > 4
  const top = Math.max(0, ...all.map((c) => c.h))
  const seen = new Set(all.flatMap((c) => c.text.split(/\s+/).map(flat)))
  const spread = (b: string) => /\s/.test(b.trim()) && b.trim().split(/\s+/).every((w) => seen.has(flat(w)))
  let brand = [...brands].sort((a, b) => b.length - a.length).find((b) => (flat(b).length > 3 && page.includes(flat(b))) || spread(b) || all.some((c) => c.h > top * 0.3 && same(b, c.text))) ?? ''
  const own = flat(brand)
  const words = all.filter((c) => !CLAIM.test(c.text) || /^the good$/i.test(c.text.trim())).filter((c) => !own || !(own.includes(flat(c.text)) || same(brand, c.text)))
  if (!words.length) return { name: '', brand }
  const big = Math.max(...words.map((c) => c.h))
  // Lines set in one block belong together.
  const blocks: Cell[][] = []
  for (const c of words.filter((w) => w.h > big * 0.45).sort((a, b) => a.y - b.y)) {
    const block = blocks.find((k) => {
      const last = k[k.length - 1]
      return c.y - last.y < Math.max(c.h, last.h) * 1.9 && Math.min(c.x1, last.x1) - Math.max(c.x0, last.x0) > 0.3 * Math.min(c.x1 - c.x0, last.x1 - last.x0)
    })
    if (block) block.push(c)
    else blocks.push([c])
  }
  // Side by side, the left one comes first.
  if (blocks.length > 1 && blocks[1][0].y < blocks[0][blocks[0].length - 1].y && blocks[1][0].x0 < blocks[0][0].x0) blocks.unshift(...blocks.splice(1, 1))
  const say = (k: Cell[]) => title(k.map((c) => c.text).join(' '))
  // With the brand known, the block with the most to say is the name.
  const weight = (k: Cell[]) => k.reduce((t, c) => t + c.h * (c.x1 - c.x0), 0)
  let name = brand ? blocks.reduce((m, k) => (weight(k) > weight(m) ? k : m)) : blocks[0]
  if (!brand) {
    const above = words.filter((c) => c.h > big * 0.25 && c.h <= big * 0.45 && c.y < name[0].y && Math.min(c.x1, name[0].x1) > Math.max(c.x0, name[0].x0) && c.text.trim().split(/\s+/).length <= 3).sort((a, b) => b.y - a.y)[0]
    if (above) brand = title(above.text)
    else if (blocks.length > 1) {
      brand = say(name)
      name = blocks[1]
    } else if (name.length > 2 && !/\s/.test(name[0].text.trim())) brand = title(name.shift()!.text)
  }
  return { name: say(name.slice(0, 4)).slice(0, 60), brand }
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


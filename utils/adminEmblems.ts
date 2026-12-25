// The emblems of the administration, struck like the ascendancies' (components/ui/StruckEmblem.vue):
// one for every view of the admin and for every figure of its overview. Same 100 x 100 box, y down,
// same layers: plate (enamel in the emblem's hue, gilded edge), line (engraved gold), gem (what
// burns), glow (a line of light). `fine` layers are left out when the emblem is drawn small.
import type { EmblemLayer } from '~/utils/ascendancyEmblems'

const f = (n: number) => +n.toFixed(2)
const poly = (points: [number, number][], closed = false) => `M${points.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L')}${closed ? ' Z' : ''}`
const circle = (x: number, y: number, r: number) => `M${f(x - r)} ${f(y)} a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0 a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0 Z`
const diamond = (x: number, y: number, w: number, h = w * 1.35) => poly([[x, y - h], [x + w, y], [x, y + h], [x - w, y]], true)
const rect = (x: number, y: number, w: number, h: number) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true)
/** A gear of `teeth` teeth between radii r and R. */
function cog(cx: number, cy: number, r: number, R: number, teeth: number) {
  const points: [number, number][] = []
  for (let k = 0; k < teeth; k++) {
    const a = (k / teeth) * Math.PI * 2, step = Math.PI * 2 / teeth
    for (const [da, rr] of [[-.3, r], [-.18, R], [.18, R], [.3, r]] as const) points.push([cx + Math.cos(a + da * step) * rr, cy + Math.sin(a + da * step) * rr])
  }
  return poly(points, true)
}

export type AdminEmblemId =
  | 'overview' | 'registry' | 'altar' | 'players' | 'temple' | 'market' | 'events' | 'lines' | 'balance'
  | 'bot' | 'system' | 'backups' | 'admins' | 'audit' | 'cards' | 'boosters' | 'vaal' | 'gifts'

// ---- The eye of the Collector: everything at a glance ----
const overview: EmblemLayer[] = [
  { kind: 'plate', d: 'M8 50 Q50 10 92 50 Q50 90 8 50 Z' },
  { kind: 'line', d: poly([[28, 27], [23, 18]]) + poly([[50, 21], [50, 10]]) + poly([[72, 27], [77, 18]]), fine: true },
  { kind: 'plate', d: circle(50, 50, 18) },
  { kind: 'line', d: circle(50, 50, 11.5), fine: true },
  { kind: 'gem', d: diamond(50, 50, 6.5, 10) },
]

// ---- The Registry: the cards of the season, stacked ----
const registry: EmblemLayer[] = [
  { kind: 'plate', d: poly([[16, 26], [52, 14], [70, 70], [34, 82]], true) },
  { kind: 'plate', d: rect(34, 16, 42, 70) },
  { kind: 'line', d: rect(39.5, 21.5, 31, 59), fine: true },
  { kind: 'line', d: poly([[46, 28], [55, 24], [64, 28]]), fine: true },
  { kind: 'gem', d: diamond(55, 52, 8, 12) },
]

// ---- One card, for the figure of the active cards ----
const cards: EmblemLayer[] = [
  { kind: 'plate', d: rect(26, 10, 48, 80) },
  { kind: 'line', d: rect(32, 16, 36, 68), fine: true },
  { kind: 'line', d: poly([[38, 24], [50, 19], [62, 24]]) + poly([[38, 76], [50, 81], [62, 76]]), fine: true },
  { kind: 'gem', d: diamond(50, 50, 9, 14) },
]

// ---- The Altar: the stone ring, its four stones, the card laid on it ----
const altar: EmblemLayer[] = [
  { kind: 'plate', d: circle(50, 50, 40) },
  { kind: 'line', d: circle(50, 50, 33), fine: true },
  { kind: 'plate', d: rect(37, 28, 26, 44) },
  { kind: 'line', d: diamond(50, 50, 6, 9), fine: true },
  { kind: 'gem', d: diamond(50, 10, 5, 6.5) + diamond(50, 90, 5, 6.5) + diamond(10, 50, 6.5, 5) + diamond(90, 50, 6.5, 5) },
]

// ---- The players: an exile under the hood, eyes lit ----
const players: EmblemLayer[] = [
  { kind: 'plate', d: 'M50 8 C70 8 80 28 80 48 L86 90 L14 90 L20 48 C20 28 30 8 50 8 Z' },
  { kind: 'plate', d: 'M50 28 C62 28 67 40 67 52 C67 65 59 74 50 74 C41 74 33 65 33 52 C33 40 38 28 50 28 Z' },
  { kind: 'line', d: poly([[24, 82], [38, 74]]) + poly([[76, 82], [62, 74]]), fine: true },
  { kind: 'line', d: 'M50 10 L50 24', fine: true },
  { kind: 'gem', d: diamond(42.5, 52, 4, 3) + diamond(57.5, 52, 4, 3) },
]

// ---- The Temple: the stepped pyramid, its shrine, its lit door ----
const temple: EmblemLayer[] = [
  { kind: 'plate', d: poly([[8, 88], [8, 78], [18, 78], [18, 67], [28, 67], [28, 56], [38, 56], [38, 46], [62, 46], [62, 56], [72, 56], [72, 67], [82, 67], [82, 78], [92, 78], [92, 88]], true) },
  { kind: 'plate', d: rect(40, 28, 20, 18) },
  { kind: 'line', d: poly([[18, 78], [82, 78]]) + poly([[28, 67], [72, 67]]) + poly([[38, 56], [62, 56]]), fine: true },
  { kind: 'gem', d: poly([[45, 88], [45, 76], [50, 70], [55, 76], [55, 88]], true) },
  { kind: 'gem', d: diamond(50, 16, 5, 8) },
]

// ---- The Marché: two cards traded, one for the other ----
const market: EmblemLayer[] = [
  { kind: 'plate', d: poly([[10, 34], [38, 26], [48, 64], [20, 72]], true) },
  { kind: 'plate', d: poly([[52, 36], [80, 28], [90, 66], [62, 74]], true) },
  { kind: 'gem', d: diamond(29, 49, 5, 7) + diamond(71, 51, 5, 7) },
  { kind: 'line', d: 'M28 18 Q50 4 72 16' + poly([[65, 10], [72, 16], [63, 19]]) },
  { kind: 'line', d: 'M72 84 Q50 98 28 86' + poly([[35, 92], [28, 86], [37, 83]]) },
]

// ---- The Twitch events: the bolt struck in a seal ----
const events: EmblemLayer[] = [
  { kind: 'plate', d: circle(50, 50, 40) },
  { kind: 'line', d: circle(50, 50, 33), fine: true },
  { kind: 'gem', d: poly([[57, 16], [31, 55], [47, 55], [41, 85], [69, 45], [53, 45], [61, 16]], true) },
]

// ---- The bot's lines: a speech scroll ----
const lines: EmblemLayer[] = [
  { kind: 'plate', d: 'M12 18 L88 18 L88 66 L46 66 L26 86 L30 66 L12 66 Z' },
  { kind: 'line', d: poly([[24, 32], [76, 32]]) + poly([[24, 42], [76, 42]]) + poly([[24, 52], [56, 52]]) },
  { kind: 'gem', d: diamond(66, 52, 4, 5.5) },
]

// ---- The balance: the scales, their finial lit ----
const balance: EmblemLayer[] = [
  { kind: 'plate', d: poly([[32, 90], [68, 90], [61, 80], [39, 80]], true) },
  { kind: 'line', d: poly([[50, 20], [50, 80]]) + poly([[16, 30], [84, 30]]) },
  { kind: 'line', d: poly([[16, 30], [6, 56]]) + poly([[16, 30], [26, 56]]) + poly([[84, 30], [74, 56]]) + poly([[84, 30], [94, 56]]), fine: true },
  { kind: 'plate', d: 'M4 56 Q16 72 28 56 Z' },
  { kind: 'plate', d: 'M72 56 Q84 72 96 56 Z' },
  { kind: 'gem', d: diamond(50, 14, 5, 8) },
]

// ---- The bot: the herald's horn, its call going out ----
const bot: EmblemLayer[] = [
  { kind: 'plate', d: 'M8 44 L46 36 L70 16 L70 84 L46 64 L8 56 Z' },
  { kind: 'line', d: poly([[26, 41], [26, 59]]) + poly([[40, 38], [40, 62]]), fine: true },
  { kind: 'gem', d: circle(10, 50, 5) },
  { kind: 'glow', d: 'M80 36 Q87 50 80 64' },
  { kind: 'glow', d: 'M88 26 Q99 50 88 74', fine: true },
]

// ---- The game settings: the cog ----
const system: EmblemLayer[] = [
  { kind: 'plate', d: cog(50, 50, 32, 42, 10) },
  { kind: 'line', d: circle(50, 50, 21) },
  { kind: 'gem', d: circle(50, 50, 9) },
]

// ---- The backups: the chest, its lock lit ----
const backups: EmblemLayer[] = [
  { kind: 'plate', d: 'M12 42 L12 30 Q12 16 26 16 L74 16 Q88 16 88 30 L88 42 Z' },
  { kind: 'plate', d: rect(12, 42, 76, 44) },
  { kind: 'line', d: poly([[30, 16], [30, 86]]) + poly([[70, 16], [70, 86]]), fine: true },
  { kind: 'gem', d: diamond(50, 46, 8, 11) },
]

// ---- The admin accounts: the shield and its key ----
const admins: EmblemLayer[] = [
  { kind: 'plate', d: 'M50 6 L86 18 L82 56 Q74 82 50 94 Q26 82 18 56 L14 18 Z' },
  { kind: 'line', d: circle(50, 36, 9) + poly([[50, 45], [50, 76]]) + poly([[50, 62], [59, 62]]) + poly([[50, 70], [57, 70]]) },
  { kind: 'gem', d: circle(50, 36, 4) },
]

// ---- The admin log: the open book, its ribbon ----
const audit: EmblemLayer[] = [
  { kind: 'plate', d: 'M50 24 Q32 14 8 18 L8 80 Q32 76 50 86 Z' },
  { kind: 'plate', d: 'M50 24 Q68 14 92 18 L92 80 Q68 76 50 86 Z' },
  { kind: 'line', d: poly([[18, 34], [40, 36]]) + poly([[18, 46], [40, 48]]) + poly([[18, 58], [40, 60]]) + poly([[60, 60], [82, 58]]) + poly([[60, 70], [82, 68]]), fine: true },
  { kind: 'gem', d: poly([[64, 20], [74, 18], [74, 50], [69, 45], [64, 50]], true) },
]

// ---- The boosters: the sealed pack and its wax ----
const boosters: EmblemLayer[] = [
  { kind: 'plate', d: poly([[22, 10], [78, 10], [84, 18], [84, 82], [78, 90], [22, 90], [16, 82], [16, 18]], true) },
  { kind: 'line', d: poly([[22, 21], [78, 21]]) + poly([[22, 79], [78, 79]]), fine: true },
  { kind: 'line', d: poly([[28, 10], [28, 21]]) + poly([[39, 10], [39, 21]]) + poly([[50, 10], [50, 21]]) + poly([[61, 10], [61, 21]]) + poly([[72, 10], [72, 21]]), fine: true },
  { kind: 'gem', d: circle(50, 50, 12) },
  { kind: 'line', d: diamond(50, 50, 4.5, 6), fine: true },
]

// ---- A Vaal Orb: the crimson sphere in its setting ----
const vaal: EmblemLayer[] = [
  { kind: 'plate', d: poly([[38, 22], [62, 22], [57, 12], [43, 12]], true) },
  { kind: 'plate', d: circle(50, 54, 34) },
  { kind: 'gem', d: circle(50, 54, 24) },
  { kind: 'glow', d: 'M35 47 Q40 36 52 33', fine: true },
]

// ---- A gift, its ribbon tied: the cards of the events ----
const gifts: EmblemLayer[] = [
  { kind: 'plate', d: 'M50 32 Q24 34 24 20 Q26 8 38 12 Q48 17 50 32 Z' },
  { kind: 'plate', d: 'M50 32 Q76 34 76 20 Q74 8 62 12 Q52 17 50 32 Z' },
  { kind: 'plate', d: rect(18, 48, 64, 40) },
  { kind: 'plate', d: rect(12, 32, 76, 16) },
  { kind: 'line', d: poly([[43, 48], [43, 88]]) + poly([[57, 48], [57, 88]]) },
  { kind: 'gem', d: diamond(50, 40, 8, 11) },
]

export const adminEmblems: Record<AdminEmblemId, { layers: EmblemLayer[], hue: string }> = {
  overview: { layers: overview, hue: '#d9a35f' },
  registry: { layers: registry, hue: '#c99b5c' },
  cards: { layers: cards, hue: '#d9a35f' },
  altar: { layers: altar, hue: '#c6463a' },
  players: { layers: players, hue: '#7fa6c9' },
  temple: { layers: temple, hue: '#d08a3c' },
  market: { layers: market, hue: '#5fae90' },
  events: { layers: events, hue: '#9b6fd6' },
  lines: { layers: lines, hue: '#b98bd9' },
  balance: { layers: balance, hue: '#d9b25f' },
  bot: { layers: bot, hue: '#8e6fd0' },
  system: { layers: system, hue: '#9aa3ad' },
  backups: { layers: backups, hue: '#73a46c' },
  admins: { layers: admins, hue: '#d6a24a' },
  audit: { layers: audit, hue: '#b8794a' },
  boosters: { layers: boosters, hue: '#c3532f' },
  vaal: { layers: vaal, hue: '#c8261c' },
  gifts: { layers: gifts, hue: '#4f9a6a' },
}

/** The emblem of an admin action, as recorded in the log (collector.admin_audit.action). */
export const actionEmblems: Record<string, AdminEmblemId> = {
  card: 'registry', settings: 'system', give_boosters: 'boosters', give_vaals: 'vaal', reset_limits: 'players',
  backup: 'backups', restore_inventory: 'backups', event: 'events', event_messages: 'lines', admin_role: 'admins',
  game_settings: 'balance', ascendancy: 'players', player_power: 'players', temple_cancel: 'temple', event_gift: 'gifts',
  ascendancy_lines: 'lines', temple_lines: 'lines', effect_pool: 'balance', explorer_content: 'balance',
}

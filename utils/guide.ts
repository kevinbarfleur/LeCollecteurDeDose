// The Guide (pages/guide/[[page]].vue): its sections and their pages, in the order of the sidebar.
// The text of each page lives in the dictionary, under guide.pages.<page> (i18n/locales/fr/guide.json),
// one key per block, in the order they are shown. The prefix of a key says what the block is:
//   title, lede             the page's title, and the line under it
//   h_<id>                  a heading, with its anchor (#<id>) in « Sur cette page »
//   p_<id>                  a paragraph; **text** is set in bold
//   list_<id>, steps_<id>   a list, numbered for steps: a group of keys 1, 2, 3…
//   note_<id>               a callout
//   link_<place>            a button to a place of the site (guidePlaces)
//   goto_<page>             a link to another page of the guide
//   widget_<name>           a block drawn by the page (tiers, outcomes, commands…); its text says
//                           what it is, for whoever edits the dictionary
// Never a number from the game settings, never an odd: the rates stay secret (only the admin sees them).

export type GuideSection = { id: string, pages: string[], liveAltar?: boolean }

export const guideSections: GuideSection[] = [
  { id: 'start', pages: ['basics', 'chat', 'boosters', 'events'] },
  { id: 'vault', pages: ['tiers', 'finishes', 'vault'] },
  { id: 'altar', pages: ['vaal', 'outcomes', 'noBalls'] },
  { id: 'temple', pages: ['temple', 'verdicts'], liveAltar: true },
  { id: 'labyrinth', pages: ['labyrinth'], liveAltar: true },
  { id: 'ladder', pages: ['ladder'] },
]

/** Where the `link_<place>` buttons lead. */
export const guidePlaces: Record<string, string> = {
  vault: '/collection',
  altar: '/altar',
  temple: '/temple',
  labyrinth: '/ascendances',
  ladder: '/ladder',
}

/** The page's address: `noBalls` is at /guide/no-balls, the first page at /guide. */
export const guideSlug = (page: string) => page.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)
export const guidePageOf = (slug: string) => slug.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())

export type GuideBlock =
  | { kind: 'h' | 'p' | 'note', id: string, key: string }
  | { kind: 'list' | 'steps', id: string, key: string, items: string[] }
  | { kind: 'link', id: string, key: string, to: string }
  | { kind: 'goto', id: string, key: string, page: string }
  | { kind: 'widget', id: string, key: string }

const KINDS = new Set(['h', 'p', 'note', 'list', 'steps', 'link', 'goto', 'widget'])

/** The blocks of a page, from the keys of its group in the dictionary (`tm('guide.pages.<page>')`). */
export function guideBlocks(page: string, group: Record<string, unknown>): GuideBlock[] {
  const blocks: GuideBlock[] = []
  for (const [name, value] of Object.entries(group)) {
    const cut = name.indexOf('_')
    const kind = name.slice(0, cut)
    const id = name.slice(cut + 1)
    if (cut < 0 || !KINDS.has(kind)) continue
    const key = `guide.pages.${page}.${name}`
    if (kind === 'list' || kind === 'steps') {
      blocks.push({ kind, id, key, items: Object.keys(value as object).map(item => `${key}.${item}`) })
    } else if (kind === 'link') {
      if (guidePlaces[id]) blocks.push({ kind, id, key, to: guidePlaces[id] })
    } else if (kind === 'goto') {
      blocks.push({ kind, id, key, page: id })
    } else {
      blocks.push({ kind: kind as 'h' | 'p' | 'note' | 'widget', id, key })
    }
  }
  return blocks
}

/** Splits `a **b** c` into its plain and bold parts. */
export function guideRuns(text: string) {
  return text.split('**').map((part, index) => ({ text: part, bold: index % 2 === 1 })).filter(run => run.text)
}

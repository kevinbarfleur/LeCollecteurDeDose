// The content of the Perandus Gambler and the Kalguuran Explorer, edited from the admin:
// pools of weighted effects (the machine, rune packs, events), runes and recipes.
// The rules live in SQL (db/neon/015_gambler_explorer.sql); this turns a refusal into French
// (ascendancy.errors.content.*).

type Queryable = { query: <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }> }

export async function readAscendancyContent(db: Queryable) {
  const { rows } = await db.query<{ content: unknown }>('SELECT collector.admin_ascendancy_content() AS content')
  return rows[0]!.content
}

const problems: [RegExp, string][] = [
  [/unknown effect/, 'unknownEffect'],
  [/amount out of bounds/, 'amountBounds'],
  [/params must be an object/, 'params'],
  [/at most 10 boosters/, 'boosters'],
  [/at most 10 cards/, 'cards'],
  [/tier must be/, 'tier'],
  [/foil must be/, 'foil'],
  [/amount must be 1/, 'single'],
  [/unknown rune ?(\w*)/, 'unknownRune'],
  [/unknown pool/, 'unknownPool'],
  [/1 to 99 runes/, 'runes'],
]

function translate(message: string) {
  const detail = (text: string) => {
    const code = problems.find(([pattern]) => pattern.test(text))?.[1]
    return code ? wording(`ascendancy.errors.content.detail.${code}`) : text
  }
  let match: RegExpMatchArray | null
  if ((match = message.match(/^Line (\d+): (.+)$/))) return wording('ascendancy.errors.content.line', { line: match[1]!, detail: detail(match[2]!) })
  if ((match = message.match(/^Invalid line (\d+)/))) return wording('ascendancy.errors.content.invalidLine', { line: match[1]! })
  if ((match = message.match(/^Recipe (\d+): unknown rune (\w+)/))) return wording('ascendancy.errors.content.recipeRune', { recipe: match[1]!, rune: match[2]! })
  if ((match = message.match(/^Recipe (\d+): (.+)$/))) return wording('ascendancy.errors.content.recipe', { recipe: match[1]!, detail: detail(match[2]!) })
  if ((match = message.match(/^Invalid recipe (\d+)/))) return wording('ascendancy.errors.content.invalidRecipe', { recipe: match[1]! })
  if ((match = message.match(/^Invalid rune (\d+)/))) return wording('ascendancy.errors.content.invalidRune', { rune: match[1]! })
  if (message.includes('below the stake')) return wording('ascendancy.errors.content.stake')
  if (message.includes('with a weight')) return wording('ascendancy.errors.content.weight')
  if (message.includes('1 to 60 lines')) return wording('ascendancy.errors.content.lines')
  if (message.includes('draw from itself')) return wording('ascendancy.errors.content.nesting')
  if (message.includes('retired rune')) return wording('ascendancy.errors.content.retiredRune')
  if (message.includes('Unknown pool')) return wording('ascendancy.errors.content.unknownPool')
  if (message.includes('Conflicting')) return wording('ascendancy.errors.content.conflict')
  return wording('ascendancy.errors.content.refused')
}

async function write(db: Queryable, sql: string, params: unknown[]) {
  try {
    const { rows } = await db.query<{ result: unknown }>(sql, params)
    return rows[0]!.result
  } catch (error) {
    const { code, message = '' } = error as { code?: string, message?: string }
    if (code !== '22023') throw error
    throw createError({ statusCode: 409, statusMessage: translate(message) })
  }
}

export function writeEffectPool(db: Queryable, actor: string, requestId: string, pool: string, entries: unknown[]) {
  return write(db, 'SELECT collector.admin_set_effect_pool($1,$2,$3,$4) AS result', [actor, requestId, pool, JSON.stringify(entries)])
}

export function writeExplorerContent(db: Queryable, actor: string, requestId: string, runes: unknown[], recipes: unknown[]) {
  return write(db, 'SELECT collector.admin_set_explorer_content($1,$2,$3,$4) AS result',
    [actor, requestId, JSON.stringify(runes), JSON.stringify(recipes)])
}

// The content of the Perandus Gambler and the Kalguuran Explorer, edited from the admin:
// pools of weighted effects (the machine, rune packs, events), runes and recipes.
// The rules live in SQL (db/neon/015_gambler_explorer.sql); this turns a refusal into French.

type Queryable = { query: <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }> }

export async function readAscendancyContent(db: Queryable) {
  const { rows } = await db.query<{ content: unknown }>('SELECT collector.admin_ascendancy_content() AS content')
  return rows[0]!.content
}

const problems: [RegExp, string][] = [
  [/unknown effect/, 'effet inconnu'],
  [/amount out of bounds/, 'quantité hors bornes (1 à 1000)'],
  [/params must be an object/, 'paramètres invalides'],
  [/at most 10 boosters/, '10 boosters au plus'],
  [/at most 10 cards/, '10 cartes au plus'],
  [/tier must be/, 'le tier doit être T0, T1, T2 ou T3'],
  [/foil must be/, 'la finition doit être oui ou non'],
  [/amount must be 1/, 'cet effet porte sur une seule carte (quantité 1)'],
  [/unknown rune ?(\w*)/, 'rune inconnue ou retirée'],
  [/unknown pool/, 'table inconnue'],
  [/1 to 99 runes/, 'de 1 à 99 runes par ingrédient'],
]

function translate(message: string) {
  const detail = (text: string) => problems.find(([pattern]) => pattern.test(text))?.[1] ?? text
  let match: RegExpMatchArray | null
  if ((match = message.match(/^Line (\d+): (.+)$/))) return `Ligne ${match[1]} : ${detail(match[2]!)}.`
  if ((match = message.match(/^Invalid line (\d+)/))) return `Ligne ${match[1]} invalide : identifiant en double ou mal formé, libellé vide, ou poids négatif.`
  if ((match = message.match(/^Recipe (\d+): unknown rune (\w+)/))) return `Recette ${match[1]} : la rune « ${match[2]} » n’existe pas ou est retirée.`
  if ((match = message.match(/^Recipe (\d+): (.+)$/))) return `Recette ${match[1]} : ${detail(match[2]!)}.`
  if ((match = message.match(/^Invalid recipe (\d+)/))) return `Recette ${match[1]} invalide : identifiant en double ou mal formé, nom vide, ou aucune rune.`
  if ((match = message.match(/^Invalid rune (\d+)/))) return `Rune ${match[1]} invalide : identifiant mal formé ou nom vide.`
  if (message.includes('below the stake')) return 'Le gain moyen de la table doit rester sous la mise.'
  if (message.includes('with a weight')) return 'Il faut au moins une ligne avec un poids supérieur à zéro.'
  if (message.includes('1 to 60 lines')) return 'Une table compte de 1 à 60 lignes.'
  if (message.includes('draw from itself')) return 'Une table ne peut pas se tirer elle-même, ni s’imbriquer sur plus de 3 niveaux.'
  if (message.includes('retired rune')) return 'Une table donne encore une rune que tu retires : modifie d’abord la table.'
  if (message.includes('Unknown pool')) return 'Table inconnue.'
  if (message.includes('Conflicting')) return 'Cette requête a déjà été utilisée pour d’autres valeurs.'
  return 'Contenu refusé.'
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

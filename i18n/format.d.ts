export type WordingValues = Record<string, string | number>
export function frenchPlural(count: number, forms: number): number
export function lookup(dictionary: unknown, key: string): string | undefined
export function format(message: string, values?: WordingValues): string

/**
 * Cyrillic -> Uzbek Latin, for names of people and companies (suppliers, inspectors) that were typed in
 * Cyrillic. Product names are translated through productTaxonomy instead.
 * Latin text, digits and punctuation are left as they are.
 */
const MAP: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh', щ: 'sh',
  ъ: '’', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o‘', қ: 'q', ғ: 'g‘', ҳ: 'h',
}

const CYRILLIC = /[\u0400-\u04FF]/

export function hasCyrillic(text: string | null | undefined): boolean {
  return !!text && CYRILLIC.test(text)
}

export function toUzLatin(text: string | null | undefined): string {
  if (!text || !CYRILLIC.test(text)) return text || ''
  return text.replace(/[\u0400-\u04FF]+/g, (word) => {
    const lower = word.toLowerCase()
    const allCaps = word.length > 2 && word === word.toUpperCase()
    let out = ''
    for (const ch of lower) out += MAP[ch] ?? ch
    if (!out) return out
    // ALL CAPS words (ЗОКИР) read as names: Zokir; initials (А., М.) stay capital
    if (allCaps) return out[0].toUpperCase() + out.slice(1)
    const first = word[0]
    return first === first.toUpperCase() && first !== first.toLowerCase() ? out[0].toUpperCase() + out.slice(1) : out
  })
}

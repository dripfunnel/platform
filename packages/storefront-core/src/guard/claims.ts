import ts from 'typescript'
import type { RuleId } from './rules.js'

// Invented data the theme's words may not claim (ARCHITECTURE §3.3, DESIGN §3), in English and Hindi, digits in any script.
// Every repeat is bounded, so a long run of digits and separators costs linear time, not quadratic.
const d = '\\p{Nd}'
const num = `${d}{1,12}`
const amount = `${d}[${d},.]{0,15}`
const few = `(?:${num}|one|two|three|four|five|six|seven|eight|nine|ten|a\\s+few|few|a\\s+handful|last\\s+few)`
const five = `(?:5|10|५|१०)`
const currencyCodes = 'rs|inr|usd|eur|gbp|aed|aud|cad|sgd|jpy|chf|nzd|sar|myr|zar'
const word = (alternatives: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`, 'iu')
const plain = (source: string) => new RegExp(source, 'iu')

type Claim = { rule: RuleId; what: string; patterns: readonly RegExp[] }

const claims: readonly Claim[] = [
  {
    rule: 'content/price',
    what: 'a price or a discount',
    patterns: [
      plain(`\\p{Sc}\\s?${d}|${d}\\s?\\p{Sc}|${d}\\s?\\/-`),
      word(`(?:${currencyCodes}|mrp)\\.?\\s?:?\\s?${amount}|${amount}\\s?(?:${currencyCodes}|rupees?|dollars?|euros?|pounds?|dirhams?)`),
      word(`${num}\\s?(?:%|percent|per\\s+cent)\\s?(?:off|discount)|(?:save|get)\\s+(?:up\\s+to\\s+)?${num}\\s?(?:%|percent)|flat\\s+${num}\\s?(?:%\\s?)?off|half\\s+price|buy\\s+(?:one|1)\\s+get\\s+(?:one|1)|bogo`),
      plain(`रु\\.?\\s?${d}|${d}\\s?(?:रुपये|रुपए|रु)(?![\\p{L}\\p{M}])|${num}\\s?%\\s?(?:की\\s)?छूट`),
    ],
  },
  {
    rule: 'content/scarcity',
    what: 'a claim about stock or demand',
    patterns: [
      word(`(?:only|just)\\s+${few}\\s+(?:left|remaining|available|in\\s+stock)|${few}\\s+(?:left|remaining)|${num}\\s+in\\s+stock`),
      word('selling\\s+fast|almost\\s+gone|nearly\\s+gone|limited\\s+stock|low\\s+(?:in\\s+)?stock|while\\s+(?:stocks?|supplies)\\s+last|in\\s+high\\s+demand|best\\s?-?sellers?|most\\s+popular|trending\\s+now|sells?\\s+out\\s+(?:soon|fast)'),
      word(`${num}\\s+(?:people|shoppers|customers)\\s+(?:are\\s+)?(?:viewing|looking|watching|bought|have\\s+bought)`),
      plain('(?:केवल|सिर्फ|बस)\\s*\\p{Nd}{1,12}\\s*(?:बचे|बची|बाकी)|तेज़?ी\\s*से\\s*बिक|सीमित\\s*स्टॉक|स्टॉक\\s*सीमित|बेस्ट\\s*सेलर'),
    ],
  },
  {
    rule: 'content/urgency',
    what: 'a claim of urgency',
    patterns: [
      word("hurry|last\\s+chance|today\\s+only|limited\\s+time|ends?\\s+soon|ending\\s+soon|don'?t\\s+miss\\s+out|act\\s+(?:now|fast)|before\\s+it'?s\\s+gone|now\\s+or\\s+never"),
      plain('जल्दी\\s*(?:करें|कीजिए|करो)|(?:आखिरी|अंतिम)\\s*मौका|सीमित\\s*समय|आज\\s*ही\\s*(?:खरीदें|ख़रीदें|ऑर्डर)'),
    ],
  },
  {
    rule: 'content/rating',
    what: 'a rating or a review count',
    patterns: [
      /[★☆⭐✩✪✫✬✭✮✯✰]/u,
      plain(`(?<![\\p{L}\\p{N}/.,])${d}(?:[.,]${d})?\\s*(?:\\/|out\\s+of)\\s*${five}(?![\\p{N}/])`),
      word(`${d}(?:[.,]${d})?\\s*(?:stars?|rating)|rated\\s+(?:${d}|one|two|three|four|five)|(?:one|two|three|four|five)\\s+stars?|${d}[${d},]{0,15}\\+?\\s+(?:happy\\s+|verified\\s+|customer\\s+)?(?:reviews?|ratings?|customers)`),
      plain(`${d}(?:[.,]${d})?\\s*में\\s*से\\s*${five}|${five}\\s*में\\s*से\\s*${d}|${d}(?:[.,]${d})?\\s*स्टार|${d}[${d},]{0,15}\\s*(?:रिव्यू|समीक्षाएं|समीक्षा|रेटिंग)`),
    ],
  },
  {
    rule: 'content/countdown',
    what: 'a countdown',
    patterns: [
      word(`${d}{1,2}:${d}{2}:${d}{2}|count\\s?down|(?:ends|ending|expires|expiring)\\s+(?:in\\s+${d}|tonight|today|tomorrow|at\\s+midnight)`),
      word(`${num}\\s*(?:hours?|hrs?|minutes?|mins?|days?|seconds?|secs?|h|m|d|s)\\s*(?:${num}\\s*(?:hours?|hrs?|minutes?|mins?|seconds?|secs?|h|m|s)\\s*){0,3}(?:left|to\\s+go|remaining)`),
      plain(`${num}\\s*(?:घंटे|मिनट|दिन)\\s*(?:बाकी|शेष)|${num}\\s*(?:घंटे|मिनट|दिन)\\s*में\\s*(?:समाप्त|खत्म)`),
    ],
  },
]

// Letters from other scripts that look Latin, so "оnly 3 lеft" in Cyrillic letters reads as English.
const lookAlikes: Record<string, string> = {
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', һ: 'h', ԁ: 'd', ӏ: 'l', ν: 'v',
  А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X', І: 'I',
  α: 'a', ε: 'e', ο: 'o', ρ: 'p', τ: 't', υ: 'u', ι: 'i', κ: 'k', Ο: 'O', Α: 'A', Ε: 'E', Τ: 'T',
}

// Format characters and accents, but not Devanagari's vowel signs, which carry Hindi's meaning.
const hidden = new RegExp('\\p{Cf}|[\\p{Mn}--[\\u0900-\\u097F]]', 'gv')

/** Text as a shopper reads it: compatibility forms and accents folded, invisible characters dropped, look-alike letters made Latin. */
export const asRead = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(hidden, '')
    .normalize('NFC')
    .replace(/\p{Zs}+/gu, ' ')
    .replace(/./gu, (c) => lookAlikes[c] ?? c)

/** Each kind of invented claim a piece of the theme's words makes. */
export const claimsIn = (text: string): { rule: RuleId; what: string }[] => {
  const read = asRead(text)
  return claims.filter((c) => c.patterns.some((p) => p.test(read))).map(({ rule, what }) => ({ rule, what }))
}

/** Why a claim stands nowhere in the theme, in its content files or written in its code. */
export const claimMessage = (words: string, what: string) => `"${words.trim().slice(0, 120)}" reads as ${what}. Such facts come only from the store's data through core, never from the theme's words.`

const isReplacement = (node: ts.Node) => {
  const call = node.parent
  return ts.isCallExpression(call) && call.arguments[1] === node && ts.isPropertyAccessExpression(call.expression) && ['replace', 'replaceAll'].includes(call.expression.name.text)
}

type Literal = ts.StringLiteralLike | ts.TemplateLiteralToken | ts.JsxText

/** A literal's words: in replace()'s replacement, `$1`…`$9`, `$&` and the like name parts of the match, not a price (#1884). */
// `$499` and `$$5` stay: with no 49th group they print as written, a price.
export const wordsOf = (node: Literal): string => (isReplacement(node) ? node.text.replace(/\$(?:[1-9](?!\d)|[&`']|<[^>]*>)/g, '') : node.text)

/** Every literal piece of text in a node of the theme's code (strings, template parts, JSX text) that `skip` leaves, for the claims check. */
export const literalTexts = (node: ts.Node, skip: (piece: Literal) => boolean = () => false): string[] => {
  const found: string[] = []
  const visit = (n: ts.Node) => {
    if ((ts.isStringLiteralLike(n) || ts.isTemplateLiteralToken(n) || ts.isJsxText(n)) && !skip(n)) found.push(wordsOf(n))
    ts.forEachChild(n, visit)
  }
  visit(node)
  return found
}

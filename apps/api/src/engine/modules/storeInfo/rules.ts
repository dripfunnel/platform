import type { StoreAddress, StoreInfoWrite } from '#db/scoped/storeInfo'
import { isUuid } from '#core/ids'

// What Settings › Store info may hold (SetStore; CATALOG fact 36): any country's address format, a real time
// zone, and the home country's tax id in its own shape.

export type StoreInfoRefusal = 'INVALID_INPUT' | 'INVALID_EMAIL' | 'INVALID_TIME_ZONE' | 'INVALID_TAX_ID' | 'INVALID_GSTIN_STATE' | 'INVALID_GSTIN_CHECK' | 'GSTIN_OTHER_STATE'

/** A refusal, with what its words name (the GSTIN's state code, or both states). */
export interface StoreInfoRefused {
  reason: StoreInfoRefusal
  details?: Record<string, string>
}

export interface StoreInfoInput {
  name: string
  legalName?: string | null | undefined
  description?: string | null | undefined
  logoAssetId?: string | null | undefined
  address?: Partial<StoreAddress> | null | undefined
  contactEmail?: string | null | undefined
  contactPhone?: string | null | undefined
  taxId?: string | null | undefined
  timeZone: string
  unitSystem: string
  orderPrefix?: string | null | undefined
  nextOrderNumber: number
}

// ICU still answers with a few zones' old names; the IANA database's current ones are stored.
const renamed: Readonly<Record<string, string>> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Rangoon': 'Asia/Yangon',
  'Europe/Kiev': 'Europe/Kyiv',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'Pacific/Truk': 'Pacific/Chuuk',
  'Pacific/Ponape': 'Pacific/Pohnpei',
  'Pacific/Enderbury': 'Pacific/Kanton',
}

/** A zone's canonical name in any casing or alias, or null; an offset such as +05:30 has no daylight rules, so it isn't one. */
export const timeZoneOf = (zone: string): string | null => {
  if (!/^[A-Za-z]/.test(zone)) return null
  try {
    const resolved = new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone
    return /^[A-Z]/.test(resolved) ? (renamed[resolved] ?? resolved) : null
  } catch {
    return null
  }
}

/** The tax id's kind by the home country's format (prototype: GSTIN; EIN or sales-tax permit; VAT number). */
export const taxIdOf = (country: string | null, raw: string): { kind: 'gst' | 'ein' | 'sales_tax_permit' | 'vat'; number: string } | null => {
  const value = raw.trim().toUpperCase().replaceAll(' ', '')
  if (country === 'IN') return /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value) ? { kind: 'gst', number: value } : null
  if (country === 'US') return /^\d{2}-?\d{7}$/.test(value) ? { kind: 'ein', number: value } : /^[A-Z0-9-]{3,30}$/.test(value) ? { kind: 'sales_tax_permit', number: value } : null
  return /^[A-Z0-9-]{3,30}$/.test(value) ? { kind: 'vat', number: value } : null
}

// GST state codes (CBIC); 25 and 28 are pre-merger and pre-split codes that older GSTINs still carry.
const gstStates: readonly (readonly [code: string, name: string, ...aliases: string[]])[] = [
  ['01', 'Jammu and Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh'], ['05', 'Uttarakhand', 'Uttaranchal'],
  ['06', 'Haryana'], ['07', 'Delhi', 'New Delhi', 'NCT of Delhi'], ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'], ['10', 'Bihar'],
  ['11', 'Sikkim'], ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'], ['14', 'Manipur'], ['15', 'Mizoram'], ['16', 'Tripura'],
  ['17', 'Meghalaya'], ['18', 'Assam'], ['19', 'West Bengal'], ['20', 'Jharkhand'], ['21', 'Odisha', 'Orissa'], ['22', 'Chhattisgarh'],
  ['23', 'Madhya Pradesh'], ['24', 'Gujarat'], ['25', 'Daman and Diu', 'Dadra and Nagar Haveli and Daman and Diu'],
  ['26', 'Dadra and Nagar Haveli and Daman and Diu', 'Dadra and Nagar Haveli', 'Daman and Diu'], ['27', 'Maharashtra'],
  ['28', 'Andhra Pradesh'], ['29', 'Karnataka'], ['30', 'Goa'], ['31', 'Lakshadweep'], ['32', 'Kerala'], ['33', 'Tamil Nadu'],
  ['34', 'Puducherry', 'Pondicherry'], ['35', 'Andaman and Nicobar Islands'], ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh'],
]
const plain = (name: string) => name.toLowerCase().replaceAll('&', ' and ').replace(/[^a-z]+/g, ' ').trim()
const base36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** GSTIN's check character: the first 14 weighted 1, 2, 1, … in base 36, each product's digits summed. */
const gstinCheck = (gstin: string): string => {
  let sum = 0
  for (let i = 0; i < 14; i++) {
    const product = base36.indexOf(gstin.charAt(i)) * (i % 2 === 0 ? 1 : 2)
    sum += Math.floor(product / 36) + (product % 36)
  }
  return base36.charAt((36 - (sum % 36)) % 36)
}

/** A well-formed GSTIN's state code, check character and, when the store's State is recognised, that state (#1865). */
export const gstinRefusal = (gstin: string, storeState: string): StoreInfoRefused | null => {
  const code = gstin.slice(0, 2)
  const state = gstStates.find(([c]) => c === code)
  if (!state) return { reason: 'INVALID_GSTIN_STATE', details: { stateCode: code } }
  if (gstinCheck(gstin) !== gstin.charAt(14)) return { reason: 'INVALID_GSTIN_CHECK' }
  const typed = plain(storeState)
  const ours = gstStates.filter(([, ...names]) => names.some((n) => plain(n) === typed))
  if (typed === '' || ours.length === 0 || ours.some(([c]) => c === code)) return null
  return { reason: 'GSTIN_OTHER_STATE', details: { gstinState: state[1], storeState: storeState.trim() } }
}

const field = (value: string | null | undefined, max: number): string | null | false => {
  const text = (value ?? '').trim()
  return text.length > max ? false : text === '' ? null : text
}

const refuse = (reason: StoreInfoRefusal): StoreInfoRefused => ({ reason })

export const cleanStoreInfo = (input: StoreInfoInput, country: string | null): (StoreInfoWrite & { legalName: string; taxId: ReturnType<typeof taxIdOf> }) | StoreInfoRefused => {
  const name = input.name.trim()
  const description = (input.description ?? '').trim()
  if (name === '' || name.length > 80 || description.length > 120) return refuse('INVALID_INPUT')
  const legal = field(input.legalName, 200)
  const email = field(input.contactEmail, 320)
  const phone = field(input.contactPhone, 40)
  const street = field(input.address?.street, 200)
  const city = field(input.address?.city, 100)
  const postal = field(input.address?.postal, 20)
  const region = field(input.address?.region, 100)
  if ([legal, email, phone, street, city, postal, region].includes(false)) return refuse('INVALID_INPUT')
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return refuse('INVALID_EMAIL')
  const timeZone = timeZoneOf(input.timeZone.trim())
  if (!timeZone) return refuse('INVALID_TIME_ZONE')
  if (input.unitSystem !== 'metric' && input.unitSystem !== 'imperial') return refuse('INVALID_INPUT')
  const prefix = (input.orderPrefix ?? '').trim().toUpperCase()
  if (!/^[A-Z0-9-]{0,6}$/.test(prefix) || !Number.isInteger(input.nextOrderNumber) || input.nextOrderNumber < 1 || input.nextOrderNumber > 999_999_999) return refuse('INVALID_INPUT')
  const logo = input.logoAssetId ? input.logoAssetId.toLowerCase() : null
  if (logo !== null && !isUuid(logo)) return refuse('INVALID_INPUT')
  const rawTax = (input.taxId ?? '').trim()
  // A tax id is the home country's: a store with none set has nowhere to file it.
  const taxId = rawTax === '' || country === null ? null : taxIdOf(country, rawTax)
  if (rawTax !== '' && !taxId) return refuse('INVALID_TAX_ID')
  const gstin = taxId?.kind === 'gst' ? gstinRefusal(taxId.number, region || '') : null
  if (gstin) return gstin
  return {
    name,
    description,
    logoAssetId: logo,
    address: { street: street || '', city: city || '', postal: postal || '', region: region || '' },
    contactEmail: email || null,
    contactPhone: phone || null,
    timeZone,
    unitSystem: input.unitSystem,
    orderPrefix: prefix,
    nextOrderNumber: input.nextOrderNumber,
    legalName: legal || '',
    taxId,
  }
}

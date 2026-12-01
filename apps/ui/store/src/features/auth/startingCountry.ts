import type { Country } from '../../api/auth'

// IANA time zones of the countries a store can be made in (apps/api/src/core/countries.ts); a zone ending in `/` matches its whole area.
const byCountry =
  'AE:Asia/Dubai AT:Europe/Vienna AU:Australia/ BE:Europe/Brussels BR:Brazil/,America/Sao_Paulo,America/Bahia,America/Fortaleza,America/Recife,America/Belem,America/Maceio,America/Araguaina,America/Santarem,America/Manaus,America/Cuiaba,America/Campo_Grande,America/Porto_Velho,America/Boa_Vista,America/Rio_Branco,America/Eirunepe,America/Noronha ' +
  'CA:Canada/,America/Toronto,America/Montreal,America/Vancouver,America/Edmonton,America/Winnipeg,America/Regina,America/Halifax,America/St_Johns,America/Moncton,America/Glace_Bay,America/Goose_Bay,America/Whitehorse,America/Dawson,America/Yellowknife,America/Iqaluit,America/Swift_Current ' +
  'CH:Europe/Zurich DE:Europe/Berlin,Europe/Busingen DK:Europe/Copenhagen ES:Europe/Madrid,Atlantic/Canary,Africa/Ceuta FI:Europe/Helsinki FR:Europe/Paris GB:Europe/London IE:Europe/Dublin IN:Asia/Kolkata,Asia/Calcutta IT:Europe/Rome JP:Asia/Tokyo ' +
  'MX:Mexico/,America/Mexico_City,America/Cancun,America/Merida,America/Monterrey,America/Matamoros,America/Chihuahua,America/Ciudad_Juarez,America/Ojinaga,America/Hermosillo,America/Mazatlan,America/Bahia_Banderas,America/Tijuana ' +
  'NL:Europe/Amsterdam NO:Europe/Oslo NZ:Pacific/Auckland,Pacific/Chatham PL:Europe/Warsaw PT:Europe/Lisbon,Atlantic/Azores,Atlantic/Madeira SA:Asia/Riyadh SE:Europe/Stockholm SG:Asia/Singapore ' +
  'US:US/,America/New_York,America/Detroit,America/Chicago,America/Denver,America/Boise,America/Phoenix,America/Los_Angeles,America/Anchorage,America/Juneau,America/Sitka,America/Nome,America/Yakutat,America/Metlakatla,America/Adak,America/Menominee,America/Indiana/,America/Kentucky/,America/North_Dakota/,Pacific/Honolulu ' +
  'ZA:Africa/Johannesburg'

const zones = byCountry.split(' ').flatMap((group) => {
  const [country = '', list = ''] = group.split(':')
  return list.split(',').map((zone) => ({ country, zone }))
})

/** The country of the browser's time zone (Asia/Kolkata → IN); '' when it isn't one of the countries above. */
export const timeZoneCountry = (timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone): string =>
  zones.find(({ zone }) => (zone.endsWith('/') ? timeZone.startsWith(zone) : timeZone === zone))?.country ?? ''

/** The store step starts on Cloudflare's country, else the time zone's, else the United States, else the first offered. */
export const startingCountry = (countries: readonly Country[], suggested: string | null | undefined, timeZone?: string): string => {
  const offered = (code: string | null | undefined) => (code && countries.some((c) => c.code === code) ? code : null)
  return offered(suggested) ?? offered(timeZoneCountry(timeZone)) ?? offered('US') ?? countries[0]?.code ?? ''
}

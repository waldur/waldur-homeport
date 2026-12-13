/**
 * Country calling codes, by ISO 3166-1 alpha-2 region code. Members of the
 * North American Numbering Plan carry their area code too (Jamaica is 1 876),
 * so a stored number is matched to them rather than to the United States.
 */
export const CALLING_CODES: Record<string, string[]> = {
  AD: ['376'],
  AE: ['971'],
  AF: ['93'],
  AG: ['1268'],
  AI: ['1264'],
  AL: ['355'],
  AM: ['374'],
  AO: ['244'],
  AR: ['54'],
  AS: ['1684'],
  AT: ['43'],
  AU: ['61'],
  AW: ['297'],
  AX: ['358'],
  AZ: ['994'],
  BA: ['387'],
  BB: ['1246'],
  BD: ['880'],
  BE: ['32'],
  BF: ['226'],
  BG: ['359'],
  BH: ['973'],
  BI: ['257'],
  BJ: ['229'],
  BL: ['590'],
  BM: ['1441'],
  BN: ['673'],
  BO: ['591'],
  BQ: ['599'],
  BR: ['55'],
  BS: ['1242'],
  BT: ['975'],
  BW: ['267'],
  BY: ['375'],
  BZ: ['501'],
  CA: ['1'],
  CC: ['61'],
  CD: ['243'],
  CF: ['236'],
  CG: ['242'],
  CH: ['41'],
  CI: ['225'],
  CK: ['682'],
  CL: ['56'],
  CM: ['237'],
  CN: ['86'],
  CO: ['57'],
  CR: ['506'],
  CU: ['53'],
  CV: ['238'],
  CW: ['599'],
  CX: ['61'],
  CY: ['357'],
  CZ: ['420'],
  DE: ['49'],
  DJ: ['253'],
  DK: ['45'],
  DM: ['1767'],
  DO: ['1809', '1829', '1849'],
  DZ: ['213'],
  EC: ['593'],
  EE: ['372'],
  EG: ['20'],
  EH: ['212'],
  ER: ['291'],
  ES: ['34'],
  ET: ['251'],
  FI: ['358'],
  FJ: ['679'],
  FK: ['500'],
  FM: ['691'],
  FO: ['298'],
  FR: ['33'],
  GA: ['241'],
  GB: ['44'],
  GD: ['1473'],
  GE: ['995'],
  GF: ['594'],
  GG: ['44'],
  GH: ['233'],
  GI: ['350'],
  GL: ['299'],
  GM: ['220'],
  GN: ['224'],
  GP: ['590'],
  GQ: ['240'],
  GR: ['30'],
  GT: ['502'],
  GU: ['1671'],
  GW: ['245'],
  GY: ['592'],
  HK: ['852'],
  HN: ['504'],
  HR: ['385'],
  HT: ['509'],
  HU: ['36'],
  ID: ['62'],
  IE: ['353'],
  IL: ['972'],
  IM: ['44'],
  IN: ['91'],
  IO: ['246'],
  IQ: ['964'],
  IR: ['98'],
  IS: ['354'],
  IT: ['39'],
  JE: ['44'],
  JM: ['1876', '1658'],
  JO: ['962'],
  JP: ['81'],
  KE: ['254'],
  KG: ['996'],
  KH: ['855'],
  KI: ['686'],
  KM: ['269'],
  KN: ['1869'],
  KP: ['850'],
  KR: ['82'],
  KW: ['965'],
  KY: ['1345'],
  KZ: ['7'],
  LA: ['856'],
  LB: ['961'],
  LC: ['1758'],
  LI: ['423'],
  LK: ['94'],
  LR: ['231'],
  LS: ['266'],
  LT: ['370'],
  LU: ['352'],
  LV: ['371'],
  LY: ['218'],
  MA: ['212'],
  MC: ['377'],
  MD: ['373'],
  ME: ['382'],
  MF: ['590'],
  MG: ['261'],
  MH: ['692'],
  MK: ['389'],
  ML: ['223'],
  MM: ['95'],
  MN: ['976'],
  MO: ['853'],
  MP: ['1670'],
  MQ: ['596'],
  MR: ['222'],
  MS: ['1664'],
  MT: ['356'],
  MU: ['230'],
  MV: ['960'],
  MW: ['265'],
  MX: ['52'],
  MY: ['60'],
  MZ: ['258'],
  NA: ['264'],
  NC: ['687'],
  NE: ['227'],
  NF: ['672'],
  NG: ['234'],
  NI: ['505'],
  NL: ['31'],
  NO: ['47'],
  NP: ['977'],
  NR: ['674'],
  NU: ['683'],
  NZ: ['64'],
  OM: ['968'],
  PA: ['507'],
  PE: ['51'],
  PF: ['689'],
  PG: ['675'],
  PH: ['63'],
  PK: ['92'],
  PL: ['48'],
  PM: ['508'],
  PR: ['1787', '1939'],
  PS: ['970'],
  PT: ['351'],
  PW: ['680'],
  PY: ['595'],
  QA: ['974'],
  RE: ['262'],
  RO: ['40'],
  RS: ['381'],
  RU: ['7'],
  RW: ['250'],
  SA: ['966'],
  SB: ['677'],
  SC: ['248'],
  SD: ['249'],
  SE: ['46'],
  SG: ['65'],
  SH: ['290'],
  SI: ['386'],
  SJ: ['47'],
  SK: ['421'],
  SL: ['232'],
  SM: ['378'],
  SN: ['221'],
  SO: ['252'],
  SR: ['597'],
  SS: ['211'],
  ST: ['239'],
  SV: ['503'],
  SX: ['1721'],
  SY: ['963'],
  SZ: ['268'],
  TC: ['1649'],
  TD: ['235'],
  TG: ['228'],
  TH: ['66'],
  TJ: ['992'],
  TK: ['690'],
  TL: ['670'],
  TM: ['993'],
  TN: ['216'],
  TO: ['676'],
  TR: ['90'],
  TT: ['1868'],
  TV: ['688'],
  TW: ['886'],
  TZ: ['255'],
  UA: ['380'],
  UG: ['256'],
  US: ['1'],
  UY: ['598'],
  UZ: ['998'],
  VA: ['379'],
  VC: ['1784'],
  VE: ['58'],
  VG: ['1284'],
  VI: ['1340'],
  VN: ['84'],
  VU: ['678'],
  WF: ['681'],
  WS: ['685'],
  XK: ['383'],
  YE: ['967'],
  YT: ['262'],
  ZA: ['27'],
  ZM: ['260'],
  ZW: ['263'],
};

/** The region a calling code is read as when several share it. */
const MAIN_REGION: Record<string, string> = {
  '1': 'US',
  '7': 'RU',
  '44': 'GB',
  '47': 'NO',
  '61': 'AU',
  '212': 'MA',
  '262': 'RE',
  '358': 'FI',
  '590': 'GP',
  '599': 'CW',
};

/** Regions whose numbers keep their leading zero after the calling code. */
const KEEPS_LEADING_ZERO = ['IT', 'SM', 'VA'];

/** The form phone numbers are kept in: a plus sign, a country code that does
 * not start with zero and the rest of the number, 8 to 15 digits in all. */
const E164 = /^\+[1-9]\d{7,14}$/;

export const isE164PhoneNumber = (value: unknown): value is string =>
  typeof value === 'string' && E164.test(value);

/** `value` without spaces, dashes, dots, slashes and brackets, with a leading
 * international `00` written as `+`. */
export const compactPhoneNumber = (value: string): string => {
  const compact = value.trim().replace(/[\s\-./()]/g, '');
  return compact.startsWith('00') ? `+${compact.slice(2)}` : compact;
};

/** The first calling code of a region: the one a number is written with. */
export const getCallingCode = (region: string): string | undefined =>
  CALLING_CODES[region]?.[0];

/**
 * A number in E.164 form split into its region and the digits after the
 * calling code. The longest calling code that starts the number wins; among
 * regions sharing it, `preferred` if it is one, else the main one.
 */
export const splitPhoneNumber = (
  value: string,
  preferred?: string,
): { region: string; national: string } | null => {
  if (!isE164PhoneNumber(value)) return null;
  const digits = value.slice(1);
  let code = '';
  let regions: string[] = [];
  for (const [region, codes] of Object.entries(CALLING_CODES)) {
    const match = codes.find((candidate) => digits.startsWith(candidate));
    if (!match || match.length < code.length) continue;
    if (match.length > code.length) {
      code = match;
      regions = [];
    }
    regions.push(region);
  }
  if (!regions.length) return null;
  const region =
    regions.find((candidate) => candidate === preferred) ??
    regions.find((candidate) => candidate === MAIN_REGION[code]) ??
    regions[0];
  return { region, national: digits.slice(code.length) };
};

/**
 * The rest of a number written with its own `+` and calling code (the
 * longest code that starts it), or null when no calling code does: the
 * number as dialled within its country, for when another country is picked.
 */
export const stripCallingCode = (value: string): string | null => {
  const compact = compactPhoneNumber(value);
  if (!compact.startsWith('+')) return null;
  const digits = compact.slice(1);
  let code = '';
  for (const codes of Object.values(CALLING_CODES)) {
    for (const candidate of codes) {
      if (digits.startsWith(candidate) && candidate.length > code.length) {
        code = candidate;
      }
    }
  }
  return code ? digits.slice(code.length) : null;
};

/**
 * The number in E.164 form from a region and the number as dialled within
 * it, its trunk prefix (a leading zero) dropped where the region drops it.
 * Only the characters a number is written with (spaces, `-()./`) are
 * dropped: anything else, a letter say, is kept, so the number fails the
 * E.164 check instead of being saved without it.
 */
export const joinPhoneNumber = (region: string, national: string): string => {
  let digits = compactPhoneNumber(national);
  if (!KEEPS_LEADING_ZERO.includes(region)) {
    digits = digits.replace(/^0/, '');
  }
  return `+${getCallingCode(region) ?? ''}${digits}`;
};

/**
 * What follows the calling code in a number typed with its own `+` (or
 * `00`), as it was typed: `+49 30 1234567` without its 2-digit code is
 * `30 1234567`. `digits` is the length of the calling code.
 */
export const afterCallingCode = (typed: string, digits: number): string => {
  const text = typed.trim().replace(/^(\+|00)/, '');
  let seen = 0;
  let index = 0;
  while (index < text.length && seen < digits) {
    if (/\d/.test(text[index])) seen++;
    index++;
  }
  return text.slice(index).replace(/^[\s\-./)]+/, '');
};

/**
 * A number in E.164 form for reading: its calling code, a space and the
 * rest (`+372 5551234`; a North American number keeps its area code apart,
 * `+1 876 5551234`). Anything else is shown as it is.
 */
export const formatE164PhoneNumber = (value: string): string => {
  const parts = splitPhoneNumber(value);
  if (!parts) return value;
  const code = value.slice(1, value.length - parts.national.length);
  const shown =
    code.length === 4 && code.startsWith('1') ? `1 ${code.slice(1)}` : code;
  return `+${shown} ${parts.national}`;
};

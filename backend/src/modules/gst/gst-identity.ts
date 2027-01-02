/** GST identity checks: GSTIN format and check digit, PAN, and which state an address is in. Pure. */

const GSTIN = /^(\d{2})[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;
const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** True when the 15 characters have the GSTIN shape and the last one is the right check digit. */
export function isValidGstin(value: string): boolean {
  if (!GSTIN.test(value)) return false;
  let sum = 0;
  for (let index = 0; index < 14; index += 1) {
    const product = DIGITS.indexOf(value[index]!) * (index % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return DIGITS[(36 - (sum % 36)) % 36] === value[14];
}

export const PAN = /^[A-Z]{5}\d{4}[A-Z]$/;

/** GST state codes by name, with the short and older spellings people type. */
const STATES: [code: string, ...names: string[]][] = [
  ["01", "jammu and kashmir", "jk"],
  ["02", "himachal pradesh", "hp"],
  ["03", "punjab", "pb"],
  ["04", "chandigarh", "ch"],
  ["05", "uttarakhand", "uttaranchal", "uk"],
  ["06", "haryana", "hr"],
  ["07", "delhi", "new delhi", "nct of delhi", "dl"],
  ["08", "rajasthan", "rj"],
  ["09", "uttar pradesh", "up"],
  ["10", "bihar", "br"],
  ["11", "sikkim", "sk"],
  ["12", "arunachal pradesh", "ar"],
  ["13", "nagaland", "nl"],
  ["14", "manipur", "mn"],
  ["15", "mizoram", "mz"],
  ["16", "tripura", "tr"],
  ["17", "meghalaya", "ml"],
  ["18", "assam", "as"],
  ["19", "west bengal", "wb"],
  ["20", "jharkhand", "jh"],
  ["21", "odisha", "orissa", "od"],
  ["22", "chhattisgarh", "chattisgarh", "cg"],
  ["23", "madhya pradesh", "mp"],
  ["24", "gujarat", "gj"],
  ["26", "dadra and nagar haveli and daman and diu", "daman and diu", "dadra and nagar haveli", "dd"],
  ["27", "maharashtra", "mh"],
  ["29", "karnataka", "ka"],
  ["30", "goa", "ga"],
  ["31", "lakshadweep", "ld"],
  ["32", "kerala", "kl"],
  ["33", "tamil nadu", "tamilnadu", "tn"],
  ["34", "puducherry", "pondicherry", "py"],
  ["35", "andaman and nicobar islands", "andaman and nicobar", "an"],
  ["36", "telangana", "ts", "tg"],
  ["37", "andhra pradesh", "ap"],
  ["38", "ladakh", "la"],
];
const CODE_BY_NAME = new Map(STATES.flatMap(([code, ...names]) => names.map((name) => [name, code] as const)));

/** The GST state code for a typed state name, or null when it is not one we know. */
export function stateCode(state: string | null | undefined): string | null {
  if (!state) return null;
  return CODE_BY_NAME.get(state.toLowerCase().replace(/&/g, " and ").replace(/[^a-z]+/g, " ").trim()) ?? null;
}

/** Whether goods cross a state border. An unreadable state counts as the same state: a typo must not stop a sale. */
export function isInterState(shopState: string | null | undefined, customerState: string | null | undefined): boolean {
  const from = stateCode(shopState);
  const to = stateCode(customerState);
  return from !== null && to !== null && from !== to;
}

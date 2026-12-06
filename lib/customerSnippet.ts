/** Only customer contact/address data and explicitly labelled CRM identifiers
 * belong to snippet OCR. Property-appraiser data is never inferred here. */
export type CustomerSnippetData = {
  name?: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  phone?: string;
  email?: string;
  crmNumber?: string;
};

type Label = "name" | "address" | "city" | "state" | "zip" | "phone" | "email" | "crmNumber" | "ignore";
const states = new Set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" "));
const emailPattern = /[A-Z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+/i;
const phonePattern = /(?:^|[^\d])(?:\+?1[ .-]*)?(?:\(\s*(\d{3})\s*\)|(\d{3}))[ .-]*(\d{3})[ .-]*(\d{4})(?!\d)/;
const streetPattern = /^\d{1,6}[A-Z]?\s+[\p{L}\d][\p{L}\d .,'’#&\/-]*\s*$/iu;
const streetSuffix = /\b(?:st|street|ave|avenue|blvd|boulevard|rd|road|dr|drive|ct|court|ln|lane|ter|terrace|pl|place|cir|circle|hwy|highway|way|pkwy|parkway|trl|trail|loop|run|walk|path|bnd|bend|sq|square|cres|crescent)\b/i;
const namePattern = /^[\p{L}\p{M}][\p{L}\p{M}.'’\-]*(?:[ ,]+[\p{L}\p{M}][\p{L}\p{M}.'’\-]*){1,7}$/u;

function clean(value: string): string {
  return value.replace(/\u00a0/g, " ").replace(/[\t ]+/g, " ").trim();
}
function parseLocality(value: string) {
  const m = value.match(/^([\p{L}][\p{L}\p{M} .’'\-]*?)\s*,?\s+([A-Z]{2})\s*,?\s*(\d{5}(?:-\d{4})?)$/iu);
  if (!m || !states.has(m[2].toUpperCase())) return undefined;
  return { city: m[1].trim(), state: m[2].toUpperCase(), zip: m[3] };
}
function parsePhone(value: string): string | undefined {
  const m = value.match(phonePattern);
  return m ? `${m[1] ?? m[2]}-${m[3]}-${m[4]}` : undefined;
}
function parseName(value: string): string | undefined {
  if (!namePattern.test(value) || /\b(?:customer|section|address|phone|email|prospect|subdivision|parcel|folio|notes?|impact|sales|lead|status)\b/i.test(value)) return undefined;
  const parts = value.split(",").map(part => part.trim());
  return parts.length === 2 ? `${parts[1]} ${parts[0]}` : value;
}
function parseCrm(value: string): string | undefined {
  const v = value.replace(/^#\s*/, "").trim();
  return /^[A-Z0-9][A-Z0-9_/-]{0,63}$/i.test(v) && /\d/.test(v) ? v : undefined;
}

// Match labels, not arbitrary substrings. In particular, a number is never
// treated as a CRM ID unless it follows an explicit CRM/Job/Prospect label.
function readLabel(line: string): { label: Label; value: string } | undefined {
  const crm = line.match(/^(?:crm\s*\/\s*prospect|crm|job|prospect|propsect)\s*(?:#|number\b|no\.?\b|:)\s*[:#-]?\s*(.*)$/i);
  if (crm) return { label: "crmNumber", value: clean(crm[1]) };
  const ignored = line.match(/^(?:customer info(?:rmation)?(?: section)?|cust\.?\s+info(?:rmation)?|subdivision|parcel(?:\s*(?:#|number|id))?|tax\s*folio(?:\s*(?:#|number))?|folio(?:\s*(?:#|number))?|legal description|notes?|project(?:\s+type)?|job type|sales(?:\s+rep)?|status|local job\s*(?:#|number))(?=$|\s|:)\s*:?\s*(.*)$/i);
  if (ignored) return { label: "ignore", value: ignored[1] };
  const fields: [Label, string][] = [
    ["name", "(?:customer\\s+|contact\\s+)?name"],
    ["address", "(?:customer\\s+|property\\s+|street\\s+)?address"],
    ["city", "city"], ["state", "state"], ["zip", "zip(?:\\s+code)?"],
    ["phone", "(?:customer\\s+)?(?:phone(?:\\s+number)?|telephone|mobile|cell)"],
    ["email", "(?:customer\\s+)?(?:e-?mail(?:\\s+address)?)"],
  ];
  for (const [label, expression] of fields) {
    const m = line.match(new RegExp(`^${expression}(?=$|\\s|:)\\s*:?\\s*(.*)$`, "i"));
    if (m) return { label, value: clean(m[1]) };
  }
  return undefined;
}

function splitLines(text: string): string[] {
  return text.split(/\r?\n|\r/).flatMap(raw => {
    // Google Vision sometimes returns two columns on the same line. Split
    // only clear column boundaries, not spacing inside a phone or ZIP code.
    const parts = raw.split(/(?:\t+| {2,})(?=\s*(?:name\b|address\b|cust\.?\s+info\b|phone\b|e-?mail\b|(?:job|prospect|propsect|crm)\s*#|\d{1,6}[A-Z]?\s+\p{L}))/iu);
    return parts.flatMap(part => {
      const line = clean(part);
      // A comma-formatted name and a street can be adjacent in a two-column scan.
      const combined = line.match(/^(.+?,\s*[\p{L}\p{M}.'’\-]+(?:\s+[\p{L}\p{M}.'’\-]+)*)\s+(\d{1,6}[A-Z]?\s+.+)$/u);
      if (combined && parseName(combined[1]) && streetPattern.test(combined[2]) && streetSuffix.test(combined[2])) return [combined[1], combined[2]];
      return line ? [line] : [];
    });
  });
}

export function parseCustomerSnippet(text: string): CustomerSnippetData {
  const result: CustomerSnippetData = {};
  let pending: Label | undefined;
  let nameCandidate: string | undefined;
  let foundContactOrAddress = false;
  function assign(label: Label, value: string): boolean {
    if (!value) return false;
    if (label === "crmNumber") {
      const crm = parseCrm(value);
      if (crm) { result.crmNumber ??= crm; return true; }
    } else if (label === "name") {
      const name = parseName(value);
      if (name) { result.name ??= name; return true; }
    } else if (label === "email") {
      const email = value.match(emailPattern)?.[0];
      if (email) { result.email ??= email; return true; }
    } else if (label === "phone") {
      const phone = parsePhone(value);
      if (phone) { result.phone ??= phone; return true; }
    } else if (label === "address") {
      const locality = parseLocality(value);
      if (locality) { result.city ??= locality.city; result.state ??= locality.state; result.zip ??= locality.zip; return true; }
      if (streetPattern.test(value) && !parsePhone(value) && /\p{L}/u.test(value)) { result.address ??= value; return true; }
    } else if (label === "city" && /^[\p{L}][\p{L}\p{M} .’'\-]*$/u.test(value)) {
      result.city ??= value; return true;
    } else if (label === "state" && states.has(value.toUpperCase())) {
      result.state ??= value.toUpperCase(); return true;
    } else if (label === "zip" && /^\d{5}(?:-\d{4})?$/.test(value)) {
      result.zip ??= value; return true;
    }
    return false;
  }
  for (const line of splitLines(text)) {
    const labelled = readLabel(line);
    if (labelled) {
      // The section heading is not a field with a following value.
      if (/^customer info(?:rmation)?(?: section)?$/i.test(line)) { pending = undefined; continue; }
      if (labelled.label === "ignore") { pending = labelled.value ? undefined : "ignore"; continue; }
      const accepted = assign(labelled.label, labelled.value);
      pending = labelled.value ? undefined : labelled.label;
      if (accepted && labelled.label !== "name") foundContactOrAddress = true;
      continue;
    }
    if (pending === "ignore") { pending = undefined; continue; }
    if (pending) {
      const label = pending;
      pending = undefined;
      if (assign(label, line)) { if (label !== "name") foundContactOrAddress = true; continue; }
    }
    const locality = parseLocality(line);
    if (locality) {
      result.city ??= locality.city; result.state ??= locality.state; result.zip ??= locality.zip;
      foundContactOrAddress = true; continue;
    }
    const email = line.match(emailPattern)?.[0];
    if (email && /^(?:[^\s@]+@[^\s@]+)(?:[\s,;]+[^\s@]+@[^\s@]+)*[;,]?$/.test(line)) {
      result.email ??= email; foundContactOrAddress = true; continue;
    }
    const phone = parsePhone(line);
    if (phone && /^(?:[☎☏📞\s]|(?:home|work|cell|mobile)\s*:?\s*)*(?:\+?1[ .-]*)?(?:\(\s*\d{3}\s*\)|\d{3})[ .-]*\d{3}[ .-]*\d{4}(?:\s+(?:home|work|cell|mobile|primary))*$/iu.test(line)) {
      result.phone ??= phone; foundContactOrAddress = true; continue;
    }
    if (streetPattern.test(line) && streetSuffix.test(line) && !phone) {
      result.address ??= line; foundContactOrAddress = true; continue;
    }
    // Compact CRM snippets put the customer's name before the address. Do not
    // guess a name from later free-form project or subdivision notes.
    if (!foundContactOrAddress && !nameCandidate) nameCandidate = parseName(line);
  }
  // A plausible unlabelled name is only useful when the snippet also contains
  // a recognized contact/address field. Explicitly labelled names need no fallback.
  if (!result.name && nameCandidate && (result.address || result.phone || result.email || result.city)) result.name = nameCandidate;
  return result;
}

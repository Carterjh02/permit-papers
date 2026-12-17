import { getCountyFromZip } from "./counties";
import { countyCities } from "./cityDictionary";

function normalizePlace(value?: string) {
  return (value ?? "").toUpperCase().replace(/[.]/g, "").trim().replace(/\s+/g, " ");
}

const countyAliases: Record<string, string> = {
  BROWARD: "broward", PALMBEACH: "palmBeach", SAINTLUCIE: "saintLucie",
  STLUCIE: "saintLucie", MIAMIDADE: "miamidade", SEMINOLE: "seminole", MARTIN: "martin",
};

export function detectCounty(input: {
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  folio?: string;
  subdivision?: string;
  county?: string;
}): string | null {
  const state = normalizePlace(input.state);
  if (state && state !== "FL" && state !== "FLORIDA") return null;

  // Only an explicit county (e.g. retry of a confirmed PA address) can override
  // a recognized postal city. Never infer a county from subdivision names.
  const hint = normalizePlace(input.county).replace(/\s+COUNTY$/, "").replace(/[\s-]/g, "");
  if (Object.prototype.hasOwnProperty.call(countyAliases, hint)) return countyAliases[hint];

  const city = normalizePlace(input.city);
  const matches = Object.entries(countyCities).filter(([, cities]) => cities.includes(city));
  if (matches.length === 1) return matches[0][0];
  if (matches.length > 1) return null;

  // ZIPs are postal delivery areas, not county boundaries. Only use limited
  // known fallback ZIPs, rather than guessing from broad overlapping ranges.
  return getCountyFromZip(input.zip ?? "");
}

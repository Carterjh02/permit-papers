export const countySearchUrls = {
  broward: "https://web.bcpa.net/BcpaClient/#/Record-Search",
  palmBeach: "https://pbcpao.gov/index.htm",
  martin: "https://www.pamartinfl.gov/app/search/real-property",
  saintLucie: "https://www.pa.stlucieco.gov/",
};

/** Limited postal ZIP fallback, not a parcel-level county boundary lookup.
 * 330, 334, 327 and 349 prefixes in particular cover multiple counties.
 * Unrecognized cities in these prefixes should be reviewed, not guessed.
 */
export function getCountyFromZip(zip: string): string | null {
  const match = /^(\d{5})(?:-\d{4})?$/.exec(zip.trim());
  if (!match) return null;
  const value = match[1];
  if (["33441", "33442", "33443"].includes(value) || value.startsWith("333")) return "broward";
  if (value.startsWith("331") || value.startsWith("332")) return "miamidade";
  return null;
}

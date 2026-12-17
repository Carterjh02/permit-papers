import assert from "node:assert/strict";
import { detectCounty } from "../lib/propertyAppraiser/detectCounty";
import { getCountyFromZip } from "../lib/propertyAppraiser/counties";
import { portalThemeKey, readPortalTheme, writePortalTheme, THEME_CHANGE_EVENT } from "../lib/preferences/portalTheme";

const cases: [string, string, string | null][] = [
  ["Deerfield Beach", "33441", "broward"],
  ["  deerfield   beach ", "33442", "broward"],
  ["Deerfield Beach", "33443", "broward"],
  ["Deerfield Beach", "33441-1234", "broward"],
  ["Boca Raton", "33432", "palmBeach"],
  ["Loxahatchee", "33470", "palmBeach"],
  ["Boynton Beach", "33437", "palmBeach"],
  ["West Palm Beach", "33401", "palmBeach"],
  ["Pembroke Pines", "33028", "broward"],
  ["Sunrise", "33322", "broward"],
  ["Fort Lauderdale", "33301", "broward"],
  ["Hollywood", "33019", "broward"],
  ["Miami", "33101", "miamidade"],
  ["Hialeah", "33012", "miamidade"],
  ["Miami Lakes", "33014", "miamidade"],
  ["North Miami Beach", "33160", "miamidade"],
  ["Port St. Lucie", "34953", "saintLucie"],
  ["Fort Pierce", "34950", "saintLucie"],
  ["Lake Mary", "32746", "seminole"],
  ["Sanford", "32771", "seminole"],
  ["Stuart", "34994", "martin"],
  ["Stuart", "34997", "martin"],
  ["Stuart", "34996", "martin"],
  ["Palm City", "34990", "martin"],
  ["Hobe Sound", "33455", "martin"],
  ["Indiantown", "34956", "martin"],
  ["Deltona", "32725", null],
  ["Jensen Beach", "34957", "martin"],
  ["Unknown", "33000", null],
  // City-first routing allows the existing locality-correction workflow.
  ["Sunrise", "33441", "broward"],
];
for (const [city, zip, expected] of cases) {
  assert.equal(detectCounty({ city, zip, state: "FL" }), expected, `${city} ${zip}`);
}
assert.equal(getCountyFromZip("33441-1234"), "broward");
assert.equal(getCountyFromZip("33101"), "miamidade");
assert.equal(getCountyFromZip("33432"), null);
assert.equal(getCountyFromZip("333"), null);
assert.equal(detectCounty({ city: "Boca Raton", zip: "33432", state: "GA" }), null);
assert.equal(detectCounty({ city: "Boca Raton", zip: "33432", state: "FL", county: "broward" }), "broward", "explicit corrected-search county");
assert.equal(detectCounty({ city: "Deerfield Beach", zip: "33441", subdivision: "Palm Beach" }), "broward");
assert.equal(detectCounty({ city: "Deerfield Beach", zip: "33441", county: "invalid county" }), "broward");
assert.equal(detectCounty({ city: "Stuart", zip: "34994", county: "Martin County" }), "martin");
assert.equal(detectCounty({ city: "Unknown", zip: "34997" }), null);
console.log("County routing checks passed.");

// Simulate browser-local storage and the same-window change event. The real
// React subscription and cross-tab behavior are checked in browser smoke tests.
const storage = new Map<string, string>();
let changes = 0;
const target = new EventTarget();
target.addEventListener(THEME_CHANGE_EVENT, () => changes++);
Object.defineProperty(globalThis, "window", { configurable: true, value: {
  localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  },
  dispatchEvent: target.dispatchEvent.bind(target),
} });
const dashboard = portalThemeKey("dashboard", "user-1");
const master = portalThemeKey("master", "user-1");
const anotherUser = portalThemeKey("dashboard", "user-2");
assert.equal(readPortalTheme(dashboard), null);
writePortalTheme(dashboard, "dark");
assert.equal(readPortalTheme(dashboard), "dark");
assert.equal(readPortalTheme(master), null);
assert.equal(readPortalTheme(anotherUser), null);
writePortalTheme(master, "light");
assert.equal(readPortalTheme(master), "light");
writePortalTheme(dashboard, "light");
assert.equal(readPortalTheme(dashboard), "light");
assert.equal(changes, 3);
assert.equal(portalThemeKey("dashboard", undefined), null);
assert.equal(readPortalTheme(null), null);
storage.set(dashboard!, "invalid");
assert.equal(readPortalTheme(dashboard), null);
Object.defineProperty(globalThis, "window", { configurable: true, value: {
  get localStorage() { throw new Error("Storage blocked"); },
  dispatchEvent: target.dispatchEvent.bind(target),
} });
writePortalTheme(dashboard, "dark");
assert.equal(readPortalTheme(dashboard), "dark");
delete (globalThis as { window?: unknown }).window;
assert.equal(readPortalTheme(dashboard), null);
console.log("Browser theme storage and user isolation checks passed.");

// Shared deterministic rules, deliberately independent of a browser or database.
export type Role = "master" | "admin" | "user";
export type Actor = { id: string; role: Role; companyId: string | null; activeCompanyId: string | null };
export function validRole(role: unknown): role is Role {
  return role === "master" || role === "admin" || role === "user";
}
export function ownsCompany(actor: Actor, companyId: string) {
  return actor.role === "master" || (!!actor.companyId && actor.companyId === companyId);
}
export function companyContext(actor: Actor) {
  return actor.role === "master" ? actor.activeCompanyId : actor.companyId;
}
export function canManageCompany(actor: Actor, companyId: string) {
  return (actor.role === "admin" || actor.role === "master") && ownsCompany(actor, companyId);
}
export function assignedRole(actor: Actor, requested: unknown, masterDashboard = false): Role {
  if (actor.role === "user" || !validRole(requested)) throw new Error("Invalid or unauthorized role.");
  if (requested === "master" && !(actor.role === "master" && masterDashboard)) throw new Error("Only master dashboard administrators can create master accounts.");
  return requested;
}
export function validateCredentials(username: unknown, password: unknown, email: unknown) {
  if (typeof username !== "string" || username.trim().length < 3 || username.trim().length > 120 || /[\x00-\x1f\x7f]/.test(username)) throw new Error("Username must be 3 to 120 characters.");
  if (typeof password !== "string" || password.length < 8 || new TextEncoder().encode(password).length > 72) throw new Error("Password must contain at least 8 characters and at most 72 UTF-8 bytes.");
  if (email !== null && (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new Error("Enter a valid email address.");
}
export function validNewCompanyCode(code: unknown): code is string {
  return typeof code === "string" && /^[A-Z0-9][A-Z0-9_-]{1,79}$/.test(code) && !["MASTER","ADMIN","TEMPLATES","COMPANIES","JOBS"].includes(code);
}
export function companyCodeFromName(name: string) {
  const code = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9_-]+/g, "_").replace(/^[_-]+|[_-]+$/g, "").slice(0,80);
  if (!validNewCompanyCode(code)) throw new Error("Choose a company name that contains at least two letters or numbers.");
  return code;
}
export function sameOriginUrl(url: string, baseUrl: string) {
  try { const parsed = new URL(url, baseUrl); return parsed.origin === new URL(baseUrl).origin ? parsed.href : baseUrl; } catch { return baseUrl; }
}
export function safeCsvCell(value: unknown) {
  const raw = value == null ? "" : String(value);
  const text = /^[\s]*[=+\-@]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
  return '"' + text.replace(/"/g, '""') + '"';
}

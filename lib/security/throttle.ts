import { createHmac } from "node:crypto";
import { prisma } from "@/lib/prisma";
export async function consumeLimit(scope: string, subject: string, max: number, seconds: number) {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("Security configuration unavailable.");
  const key = createHmac("sha256", secret).update(scope + "\0" + subject).digest("hex");
  const result = await prisma.$queryRaw<{count: number}[]>`
    INSERT INTO "SecurityThrottle" ("key","count","expiresAt") VALUES (${key}, 1, NOW() + (${seconds} * INTERVAL '1 second'))
    ON CONFLICT ("key") DO UPDATE SET "count" = CASE WHEN "SecurityThrottle"."expiresAt" <= NOW() THEN 1 ELSE "SecurityThrottle"."count" + 1 END,
    "expiresAt" = CASE WHEN "SecurityThrottle"."expiresAt" <= NOW() THEN NOW() + (${seconds} * INTERVAL '1 second') ELSE "SecurityThrottle"."expiresAt" END
    RETURNING "count"`;
  // Infrequent bounded housekeeping: expired counters are no longer useful.
  if (Math.random() < 0.01) await prisma.$executeRaw`DELETE FROM "SecurityThrottle" WHERE "key" IN (SELECT "key" FROM "SecurityThrottle" WHERE "expiresAt" < NOW() LIMIT 1000)`;
  return Number(result[0]?.count) <= max;
}
export function requestAddress(headers: Headers | Record<string, unknown> | undefined) {
  const read = (name: string) => headers instanceof Headers ? headers.get(name) : headers?.[name];
  // Vercel replaces this header at the edge. Other deployments should configure
  // their trusted proxy; the account limit remains even if no IP is available.
  const value = process.env.VERCEL ? read("x-vercel-forwarded-for") || read("x-forwarded-for") : null;
  return typeof value === "string" ? value.split(",")[0].trim().slice(0, 80) : "local-or-unknown";
}

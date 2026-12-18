import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { validRole, sameOriginUrl } from "@/lib/security/rules";
import { consumeLimit, requestAddress } from "@/lib/security/throttle";
import { POLICY_VERSION } from "@/lib/legal/constants";

export const authOptions: NextAuthOptions = {
  pages: { signIn: "/login", signOut: "/login" },
  session: { strategy: "jwt", maxAge: 7200 },
  jwt: { maxAge: 7200 },
  debug: false,
  logger: { error: (code) => console.error("Authentication error", code), warn: (code) => console.warn("Authentication warning", code), debug: () => {} },
  providers: [CredentialsProvider({
    name: "Credentials",
    credentials: {
      username: { label: "Username", type: "text" },
      password: { label: "Password", type: "password" },
      company: { label: "Company Code", type: "text" },
    },
    async authorize(credentials, request) {
      if (!credentials) return null;
      const { username, password, company } = credentials;
      if (typeof username !== "string" || username.length > 120 || typeof password !== "string" || password.length > 256 || typeof company !== "string" || company.length > 150) return null;
      const normalized = username.trim().toLowerCase();
      const ip = requestAddress(request.headers);
      if (!(await consumeLimit("login-ip", ip, 100, 900)) || !(await consumeLimit("login-account", normalized, 15, 900))) return null;
      const user = await prisma.user.findUnique({ where: { username: username.trim() }, include: { company: {select: {companyCode: true}} } });
      if (!user || !validRole(user.role.toLowerCase())) return null;
      if (!(await bcrypt.compare(password, user.passwordHash))) return null;
      const role = user.role.toLowerCase();
      if (!validRole(role)) return null;
      if (role !== "master" && (!user.companyId || !user.company || user.company.companyCode.toLowerCase() !== company.trim().toLowerCase())) return null;
      return { id: user.id, username: user.username, role, companyId: role === "master" ? null : user.companyId, activeCompanyId: role === "master" ? null : user.companyId, authVersion: user.authVersion, policyAccepted: role === "master" || user.policyVersion === POLICY_VERSION };
    },
  })],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.authVersion = user.authVersion;
        token.role = user.role;
        token.companyId = user.companyId;
      }
      // Never trust a role, tenant, or active company from client session updates.
      // Refresh even on normal reads, so deletion and password/permission changes
      // stop authorizing requests rather than waiting for JWT expiry.
      if (typeof token.id !== "string" || typeof token.authVersion !== "number") throw new Error("Session expired.");
      const actor = await prisma.user.findUnique({
        where: { id: token.id },
        select: {id: true, username: true, role: true, companyId: true, activeCompanyId: true, authVersion: true, policyVersion: true},
      });
      if (!actor || actor.authVersion !== token.authVersion) throw new Error("Session expired.");
      const role = actor.role.toLowerCase();
      if (!validRole(role) || (role !== "master" && !actor.companyId)) throw new Error("Session expired.");
      if (token.role !== role || (token.companyId ?? null) !== (role === "master" ? null : actor.companyId)) throw new Error("Session expired.");
      token.username = actor.username;
      token.role = role;
      token.companyId = role === "master" ? null : actor.companyId;
      token.activeCompanyId = role === "master" ? actor.activeCompanyId : actor.companyId;
      token.policyAccepted = role === "master" || actor.policyVersion === POLICY_VERSION;
      return token;
    },
    async session({ session, token }) {
      session.user = { id: token.id!, username: token.username!, role: token.role!, companyId: token.companyId ?? null, activeCompanyId: token.activeCompanyId ?? null, authVersion: token.authVersion!, policyAccepted: token.policyAccepted === true };
      return session;
    },
    async redirect({ url, baseUrl }) { return sameOriginUrl(url, baseUrl); },
  },
};

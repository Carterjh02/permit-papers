import { DefaultSession, DefaultUser } from "next-auth";
import { JWT as DefaultJWT } from "next-auth/jwt";

declare module "next-auth" {
  interface User extends DefaultUser {
    id: string;
    username: string;
    role: "user" | "admin" | "master";
    companyId: string | null;
    activeCompanyId: string | null;
    authVersion: number;
    policyAccepted: boolean;
  }

  interface Session extends DefaultSession {
    user: User;
  }
}

declare module "next-auth/jwt" {
  interface JWT extends DefaultJWT {
    id?: string;
    username?: string;
    role?: "user" | "admin" | "master";
    companyId?: string | null;
    activeCompanyId?: string | null;
    authVersion?: number;
    policyAccepted?: boolean;
  }
}

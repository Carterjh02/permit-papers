"use server";

import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { ArrowLeft, Plus } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { MasterNewUserFields } from "../MasterUserFields";
import "../master-users.css";

export default async function MasterNewUserPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");
  if (session.user.role !== "master") redirect("/dashboard");

  const companies = await prisma.company.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  async function createUser(formData: FormData) {
    "use server";
    const currentSession = await getServerSession(authOptions);
    if (!currentSession?.user || currentSession.user.role !== "master") {
      redirect("/login");
    }

    const username = String(formData.get("username") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim() || null;
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");
    const submittedRole = String(formData.get("role") ?? "");
    const companyId = String(formData.get("companyId") ?? "").trim() || null;

    if (!username) throw new Error("Username is required.");
    if (password.length < 6) throw new Error("Password must contain at least 6 characters.");
    if (password !== confirmPassword) throw new Error("Passwords do not match.");
    if (!["master", "admin", "user"].includes(submittedRole)) {
      throw new Error("Invalid user role.");
    }
    if (submittedRole !== "master" && !companyId) {
      throw new Error("Admin and User accounts require a company.");
    }
    if (companyId) {
      const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } });
      if (!company) throw new Error("The selected company does not exist.");
    }

    const passwordHash = await bcrypt.hash(password, 10);
    try {
      await prisma.user.create({
        data: {
          username,
          passwordHash,
          role: submittedRole,
          email,
          companyId,
          activeCompanyId: companyId,
        },
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new Error("Username already exists. Choose another.");
      }
      throw error;
    }
    redirect("/master/users");
  }

  return (
    <div className="mu-page">
      <section className="master-hero mu-page-hero">
        <div className="master-hero-content">
          <p className="master-eyebrow">Users</p>
          <h1>Add New User</h1>
          <p>Create a new platform user, assign their role, and set company access.</p>
          <span className="master-hero-underline" aria-hidden="true" />
        </div>
        <Link href="/master/users" className="mu-outline mu-hero-action"><ArrowLeft size={19} /> Back to Users</Link>
      </section>

      <form action={createUser} className="mu-content mu-create-form">
        <MasterNewUserFields companies={companies} />
        <div className="mu-form-actions">
          <Link href="/master/users" className="mu-outline">Cancel</Link>
          <button type="submit" className="mu-primary"><Plus size={20} /> Create User</button>
        </div>
      </form>
    </div>
  );
}

import { prisma } from "@/lib/prisma";

import { redirect } from "next/navigation";

import { getServerSession } from "next-auth";

import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";

import bcrypt from "bcryptjs";

import UserPageHero from "../UserPageHero";

import UserAccountForm from "../UserAccountForm";

// ============================================================
// NEW USER PAGE
// ============================================================

export default async function AdminNewUserPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    redirect("/login");
  }

  const admin = session.user;

  if (admin.role !== "admin") {
    redirect("/dashboard");
  }

  if (!admin.companyId) {
    throw new Error(
      "Administrator has no company assigned."
    );
  }

  // ==========================================================
  // COMPANY INFORMATION
  // ==========================================================

  const company = await prisma.company.findUnique({
    where: {
      id: admin.companyId,
    },

    select: {
      name: true,
      companyCode: true,
    },
  });

  const companyLabel = company
    ? `${company.name} (${company.companyCode})`
    : admin.companyId;

  // ==========================================================
  // CREATE USER SERVER ACTION
  // ==========================================================

  async function createUser(formData: FormData) {
    "use server";

    const current = await getServerSession(authOptions);

    if (!current?.user) {
      redirect("/login");
    }

    if (
      current.user.role !== "admin" ||
      !current.user.companyId
    ) {
      throw new Error(
        "You are not authorized to create users."
      );
    }

    const username = String(
      formData.get("username") ?? ""
    ).trim();

    const email =
      String(
        formData.get("email") ?? ""
      ).trim() || null;

    const password = String(
      formData.get("password") ?? ""
    );

    const confirmPassword = String(
      formData.get("confirmPassword") ?? ""
    );

    // ========================================================
    // VALIDATION
    // ========================================================

    if (!username) {
      throw new Error(
        "Username is required."
      );
    }

    if (password.length < 6) {
      throw new Error(
        "Password must contain at least 6 characters."
      );
    }

    if (password !== confirmPassword) {
      throw new Error(
        "Passwords do not match."
      );
    }

    // ========================================================
    // PASSWORD HASH
    // ========================================================

    const passwordHash = await bcrypt.hash(
      password,
      10
    );

    // ========================================================
    // CREATE USER
    // ========================================================

    await prisma.user.create({
      data: {
        username,
        email,
        passwordHash,

        role: "user",

        companyId:
          current.user.companyId,

        activeCompanyId:
          current.user.companyId,
      },
    });

    redirect("/dashboard/users");
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="ppu-page">

      <UserPageHero
        title="Add New User"
        description="Create a new user and assign access to your company."
        action="back"
      />

      <UserAccountForm
        mode="create"
        companyLabel={companyLabel}
        action={createUser}
      />

    </div>
  );
}
import { prisma } from "@/lib/prisma";

import { redirect } from "next/navigation";

import { getVerifiedSession } from "@/lib/security/session";

import { createAccount } from "@/lib/security/accounts";

import UserPageHero from "../UserPageHero";

import UserAccountForm from "../UserAccountForm";

// ============================================================
// NEW USER PAGE
// ============================================================

export default async function AdminNewUserPage() {
  const session = await getVerifiedSession();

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

    const current = await getVerifiedSession();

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

    if (password !== confirmPassword) throw new Error("Passwords do not match.");
    await createAccount(current.user, {username,email,password,role:formData.get("role"),companyId:current.user.companyId});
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
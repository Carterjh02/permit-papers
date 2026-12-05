import { prisma } from "@/lib/prisma";

import {
  redirect,
  notFound,
} from "next/navigation";

import { getServerSession } from "next-auth";

import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";

import {
  updateUserAction,
  deleteUserAction,
} from "./actions";

import UserPageHero from "../../UserPageHero";

import UserAccountForm from "../../UserAccountForm";

// ============================================================
// PAGE
// ============================================================

export default async function AdminEditUserPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // ==========================================================
  // AUTHENTICATION
  // ==========================================================

  const session = await getServerSession(authOptions);

  if (!session?.user) {
    redirect("/login");
  }

  const currentUser = session.user;

  const isAdmin =
    currentUser.role === "admin";

  const isSelf =
    currentUser.role === "user" &&
    currentUser.id === id;

  if (!isAdmin && !isSelf) {
    redirect("/dashboard");
  }

  // ==========================================================
  // USER RECORD
  // ==========================================================

  const user = await prisma.user.findUnique({
    where: { id },

    select: {
      id: true,
      username: true,
      email: true,
      companyId: true,
    },
  });

  if (!user) {
    notFound();
  }

  // ==========================================================
  // COMPANY AUTHORIZATION
  // ==========================================================

  if (isAdmin) {
    if (
      !currentUser.companyId ||
      user.companyId !== currentUser.companyId
    ) {
      redirect("/dashboard");
    }
  }

  // ==========================================================
  // COMPANY DISPLAY
  // ==========================================================

  const company = user.companyId
    ? await prisma.company.findUnique({
        where: {
          id: user.companyId,
        },

        select: {
          name: true,
          companyCode: true,
        },
      })
    : null;

  const companyLabel = company
    ? `${company.name} (${company.companyCode})`
    : user.companyId ?? "No company assigned";

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="ppu-page">

      <UserPageHero
        title="Edit User"
        description="Update user details, email, and password."
        action="back"
      />

      <UserAccountForm
        mode="edit"
        user={{
          id: user.id,
          username: user.username,
          email: user.email,
        }}
        companyLabel={companyLabel}
        action={updateUserAction}
        deleteAction={
          isAdmin
            ? deleteUserAction
            : undefined
        }
      />

    </div>
  );
}
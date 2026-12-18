"use server";

import { prisma } from "@/lib/prisma";

import { redirect } from "next/navigation";

import { getVerifiedSession } from "@/lib/security/session";

import bcrypt from "bcryptjs";

// ============================================================
// UPDATE USER
// ============================================================

export async function updateUserAction(
  formData: FormData
) {
  const current = await getVerifiedSession();

  if (!current?.user) {
    redirect("/login");
  }

  const id = String(
    formData.get("user_id") ?? ""
  );

  if (!id) {
    throw new Error(
      "User ID is required."
    );
  }

  // ==========================================================
  // LOAD TARGET USER
  // ==========================================================

  const target = await prisma.user.findUnique({
    where: { id },

    select: {
      id: true,
      companyId: true,
      role: true,
    },
  });

  if (!target) {
    throw new Error(
      "User not found."
    );
  }

  // ==========================================================
  // AUTHORIZATION
  // ==========================================================

  const isCompanyAdmin =
    current.user.role === "admin" &&
    !!current.user.companyId &&
    target.companyId === current.user.companyId && target.role.toLowerCase() !== "master";

  const isSelf =
    current.user.role === "user" &&
    target.id === current.user.id;

  if (!isCompanyAdmin && !isSelf) {
    throw new Error(
      "You are not authorized to update this user."
    );
  }

  // ==========================================================
  // FORM VALUES
  // ==========================================================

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

  if (!username || username.length < 3 || username.length > 120 || (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))) {
    throw new Error(
      "Username is required."
    );
  }

  // ==========================================================
  // UPDATE DATA
  // ==========================================================

  const updateData: {
    username: string;
    email: string | null;
    passwordHash?: string;
    authVersion?: {increment:number};
  } = {
    username,
    email,
  };

  // ==========================================================
  // OPTIONAL PASSWORD CHANGE
  // ==========================================================

  if (password.length > 0) {
    if (password.length < 8 || new TextEncoder().encode(password).length > 72) {
      throw new Error(
        "Password must contain 8 to 72 UTF-8 bytes."
      );
    }

    if (password !== confirmPassword) {
      throw new Error(
        "Passwords do not match."
      );
    }

    updateData.passwordHash =
      await bcrypt.hash(password, 12);
    updateData.authVersion = {increment:1};
  } else if (confirmPassword.length > 0) {
    throw new Error(
      "Please enter a new password."
    );
  }

  // ==========================================================
  // SAVE
  // ==========================================================

  await prisma.user.update({
    where: {
      id: target.id,
      companyId: target.companyId,
    },

    data: updateData,
  });

  if (isCompanyAdmin) {
    redirect("/dashboard/users");
  }

  redirect("/dashboard");
}

// ============================================================
// DELETE USER
// ============================================================

export async function deleteUserAction(
  formData: FormData
) {
  const current = await getVerifiedSession();

  if (!current?.user) {
    redirect("/login");
  }

  if (
    current.user.role !== "admin" ||
    !current.user.companyId
  ) {
    throw new Error(
      "You are not authorized to delete users."
    );
  }

  const id = String(
    formData.get("user_id") ?? ""
  );

  if (!id) {
    throw new Error(
      "User ID is required."
    );
  }

  // ==========================================================
  // VERIFY COMPANY OWNERSHIP
  // ==========================================================

  const target = await prisma.user.findUnique({
    where: { id },

    select: {
      id: true,
      companyId: true,
      role:true,
    },
  });

  if (
    !target ||
    target.companyId !== current.user.companyId || target.role.toLowerCase() === "master"
  ) {
    throw new Error(
      "User not found or access denied."
    );
  }

  // ==========================================================
  // DELETE
  // ==========================================================

  await prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT "id" FROM "Company" WHERE "id" = ${current.user.companyId} FOR UPDATE`;
    const admins=await tx.user.count({where:{companyId:current.user.companyId,role:{equals:"admin",mode:"insensitive"}}});
    if (target.role.toLowerCase()==="admin" && admins<=1) throw new Error("The last company administrator cannot be deleted.");
    await tx.userPreferences.deleteMany({where:{userId:target.id}});
    await tx.tutorialProgress.deleteMany({where:{userId:target.id}});
    await tx.user.delete({where:{id:target.id,companyId:target.companyId}});
  });
  redirect("/dashboard/users");
}
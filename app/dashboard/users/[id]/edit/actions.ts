"use server";

import { prisma } from "@/lib/prisma";

import { redirect } from "next/navigation";

import { getServerSession } from "next-auth";

import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";

import bcrypt from "bcryptjs";

// ============================================================
// UPDATE USER
// ============================================================

export async function updateUserAction(
  formData: FormData
) {
  const current = await getServerSession(authOptions);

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
    target.companyId === current.user.companyId;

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

  if (!username) {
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
  } = {
    username,
    email,
  };

  // ==========================================================
  // OPTIONAL PASSWORD CHANGE
  // ==========================================================

  if (password.length > 0) {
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

    updateData.passwordHash =
      await bcrypt.hash(password, 10);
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
  const current = await getServerSession(authOptions);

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
    },
  });

  if (
    !target ||
    target.companyId !== current.user.companyId
  ) {
    throw new Error(
      "User not found or access denied."
    );
  }

  // ==========================================================
  // DELETE
  // ==========================================================

  await prisma.user.delete({
    where: {
      id: target.id,
      companyId: current.user.companyId,
    },
  });

  redirect("/dashboard/users");
}
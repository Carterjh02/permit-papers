"use server";

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getVerifiedSession } from "@/lib/security/session";
import bcrypt from "bcryptjs";
import { ArrowLeft, Save, Trash2, UserRound } from "lucide-react";
import { prisma } from "@/lib/prisma";

import { MasterEditUserPasswords, MasterConfirmDeleteButton } from "../../MasterUserFields";
import "../../master-users.css";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function MasterEditUserPage({ params }: PageProps) {
  const { id } = await params;
  const session = await getVerifiedSession();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "master") redirect("/dashboard");

  const user = await prisma.user.findUnique({
    where: { id },
    include: { company: true },
  });
  if (!user) notFound();

  async function updateUser(formData: FormData) {
    "use server";
    const currentSession = await getVerifiedSession();
    if (!currentSession?.user || currentSession.user.role !== "master") {
      redirect("/login");
    }
    const username = String(formData.get("username") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim() || null;
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");
    if (!username) throw new Error("Username is required.");
    if (password && password.length < 6) throw new Error("New password must have at least 6 characters.");
    if (password !== confirmPassword) throw new Error("Passwords do not match.");

    const data: { username: string; email: string | null; passwordHash?: string; authVersion?: {increment:number} } = { username, email };
    if (password) { if(password.length<8 || new TextEncoder().encode(password).length>72)throw new Error("Password must be 8 to 72 UTF-8 bytes."); data.passwordHash = await bcrypt.hash(password,12); data.authVersion={increment:1}; }

    await prisma.user.update({ where: { id }, data });
    redirect("/master/users");
  }

  async function deleteUser() {
    "use server";
    const currentSession = await getVerifiedSession();
    if (!currentSession?.user || currentSession.user.role !== "master") {
      redirect("/login");
    }
    if (currentSession.user.id === id) {
      throw new Error("You cannot delete your own master account.");
    }
    await prisma.user.delete({ where: { id } });
    redirect("/master/users");
  }

  return (
    <div className="mu-page">
      <section className="master-hero mu-page-hero">
        <div className="master-hero-content">
          <p className="master-eyebrow">Users</p>
          <h1>Edit User</h1>
          <p>Update user details, email, and password.</p>
          <span className="master-hero-underline" aria-hidden="true" />
        </div>
        <Link href="/master/users" className="mu-outline mu-hero-action"><ArrowLeft size={19} /> Back to Users</Link>
      </section>

      <div className="mu-content mu-edit-content">
        <form action={updateUser} className="mu-card mu-edit-card">
          <div className="mu-card-heading">
            <span className="mu-card-icon"><UserRound size={29} /></span>
            <div><h2>User Information</h2><p>Update account details for this user.</p></div>
          </div>
          <div className="mu-card-body mu-field-stack">
            <div className="mu-field">
              <label htmlFor="mu-edit-username">Username <span className="mu-required">*</span></label>
              <input id="mu-edit-username" name="username" className="mu-input" defaultValue={user.username} required maxLength={100} />
            </div>
            <div className="mu-field">
              <label htmlFor="mu-edit-email">Email</label>
              <input id="mu-edit-email" type="email" name="email" className="mu-input" defaultValue={user.email ?? ""} />
            </div>
            <MasterEditUserPasswords />
            <div className="mu-field">
              <label htmlFor="mu-edit-role">Role</label>
              <input id="mu-edit-role" className="mu-input" value={user.role} disabled readOnly />
            </div>
            <div className="mu-field">
              <label htmlFor="mu-edit-company">Company</label>
              <input id="mu-edit-company" className="mu-input" value={user.company?.name ?? "No company"} disabled readOnly />
            </div>
            <div className="mu-edit-actions">
              <button type="submit" className="mu-primary"><Save size={19} /> Save Changes</button>
            </div>
          </div>
        </form>

        <form action={deleteUser} className="mu-delete-form">
          <Trash2 size={19} aria-hidden="true" />
          <MasterConfirmDeleteButton username={user.username} />
        </form>
      </div>
    </div>
  );
}

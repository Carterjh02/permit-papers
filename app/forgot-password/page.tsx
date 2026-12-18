import Link from "next/link";
import PublicNav from "../(public)/PublicNav";
import PublicFooter from "../(public)/PublicFooter";
export default function ForgotPasswordPage() {
  return <><PublicNav/><main id="main-content" tabIndex={-1} className="login-shell"><div className="login-container"><div className="login-card">
    <h1 className="login-title">Password help</h1>
    <p className="login-subtitle">Automatic email resets are not available yet. If you are a company user, contact your company administrator. Administrators and master users can contact support for a verified password recovery request.</p>
    <p>Never send your password or customer records by email.</p>
    <a className="btn-primary block text-center" href="mailto:support@permitpapers.com?subject=Account%20recovery">Contact support</a>
    <div className="login-footer"><Link href="/login" className="btn-secondary w-full">Back to login</Link></div>
  </div></div></main><PublicFooter/></>;
}

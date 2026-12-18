import type {Metadata} from "next";
import LegalPage from "../LegalPage";
import CookieNoticeButton from "@/app/components/CookieNoticeButton";
export const metadata:Metadata={title:"Cookie Policy | PermitPapers"};
export default function CookiesPage(){return <LegalPage title="Cookie Policy">
  <p>PermitPapers.com LLC uses essential cookies and necessary browser storage. The secure website account features cannot function without essential authentication cookies. Some informational public pages may remain readable when cookies are disabled.</p>
  <h2>Essential authentication and security cookies</h2><p>NextAuth uses cookies for sign-in sessions, security protection and login callbacks. Session tokens have a configured two-hour lifetime and can be renewed during an active session. Cookie names may vary between HTTPS and development environments.</p>
  <h2>Browser preferences</h2><p>Local and session storage are used to remember preferences such as portal theme, table layout, tutorial state and acknowledgment of this notice. If you choose Remember Me on login, the browser stores your username and company code, not your password. These preferences can be cleared using browser settings or changed within the site.</p>
  <h2>Optional cookies</h2><p>We do not use optional advertising or analytics tracking cookies in the current application and do not sell information or share it for targeted advertising. We will provide appropriate consent options and an updated policy before enabling optional tracking.</p>
  <h2>Manage preferences</h2><p>You can clear cookies and local browser storage in your browser settings. Doing so may sign you out and reset saved preferences. The essential authentication and security cookies are required for access to account features and cannot be disabled within the application.</p>
  <CookieNoticeButton/>
</LegalPage>}

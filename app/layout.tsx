import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/roboto/400.css";
import "@fontsource/roboto/600.css";
import "@fontsource/source-sans-3/400.css";
import "@fontsource/source-sans-3/600.css";
import "./globals.css";
import "./(public)/styles/home.css";
import DialogFocus from "./components/DialogFocus";
import CookieNotice from "./components/CookieNotice";
import { ToastProvider } from "./components/ToastProvider";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="text-gray-800 min-h-screen bg-gray-50">
        <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[300] focus:bg-white focus:p-3 focus:text-blue-800">Skip to main content</a>
        <ToastProvider>
          {children}
          <CookieNotice />
          <DialogFocus />
        </ToastProvider>
      </body>
    </html>
  );
}

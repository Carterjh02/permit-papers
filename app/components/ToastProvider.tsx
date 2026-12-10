"use client";

import { createContext, useContext, useState, useCallback, useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

interface ToastOptions { duration?: number }
interface Toast { id: number; content: ReactNode; duration: number }
interface ToastContextValue {
  showToast: (content: ReactNode, options?: ToastOptions) => void;
  dismissToast: () => void;
}
const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const sequence = useRef(0);
  const dismissToast = useCallback(() => setToast(null), []);
  const showToast = useCallback((content: ReactNode, options?: ToastOptions) => {
    const requested = options?.duration;
    const duration = typeof requested === "number" && Number.isFinite(requested) && requested > 0
      ? Math.min(requested, 10000) : 5000;
    // Replace the previous notification instead of stacking it.
    setToast({ id: ++sequence.current, content, duration });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      // A timer from an older notification must never clear a newer one.
      setToast(current => current?.id === toast.id ? null : current);
    }, toast.duration);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] w-full flex justify-center pointer-events-none px-4">
          <div key={toast.id} role="status" className="pointer-events-auto bg-white text-gray-800 shadow-xl rounded-lg border border-gray-200 w-full max-w-[600px] animate-fadeIn relative">
            <button type="button" aria-label="Dismiss notification" onClick={dismissToast}
              className="absolute top-2 right-2 text-gray-500 hover:text-gray-700"><X size={18} /></button>
            <div className="p-4 pr-10">{toast.content}</div>
          </div>
        </div>
      )}
      <style jsx global>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fadeIn { animation: fadeIn 0.25s ease-out; }
      `}</style>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}

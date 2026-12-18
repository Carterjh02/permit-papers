"use client";

import { useRouter } from "next/navigation";

interface Props {
  companyId: string;
}

export default function EnterPortalButton({ companyId }: Props) {
  const router = useRouter();

  async function handleEnter() {
    const res = await fetch("/api/master/set-active-company", {
      method: "POST", headers: {"Content-Type":"application/json"},
      body: JSON.stringify({ companyId }),
    });

    if (!res.ok) { alert("Could not enter company portal."); return; }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <button
      onClick={handleEnter}
      className="px-3 py-1 bg-green-600 text-white rounded text-sm"
    >
      Enter Portal
    </button>
  );
}

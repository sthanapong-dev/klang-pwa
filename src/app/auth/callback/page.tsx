"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loading } from "@/components/app-shell";

// Sign-in handed over from klang-client lands here (/auth/callback#code=…). AuthGate trades the
// code for a session before this renders (see lib/handoff.ts); then go to the home screen.
export default function Page() {
  const router = useRouter();
  useEffect(() => router.replace("/"), [router]);
  return <Loading label="กำลังเข้าสู่ระบบ" />;
}

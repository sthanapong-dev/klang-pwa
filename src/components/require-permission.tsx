"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { canAny, useAuthStore } from "@/stores/auth";

/** send the user home when they hold none of the permissions */
export function RequirePermission({ any, children }: { any: readonly string[]; children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const allowed = canAny(user, ...any);
  useEffect(() => {
    if (!allowed) router.replace("/");
  }, [allowed, router]);
  return allowed ? <>{children}</> : null;
}

"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Header, Screen } from "@/components/app-shell";
import { buttonVariants } from "@/components/ui/button";
import { canAny, useAuthStore } from "@/stores/auth";

/** block the route when the user holds none of the required permissions */
export function RequirePermission({ any, children }: { any: readonly string[]; children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const allowed = canAny(user, ...any);
  if (allowed) return <>{children}</>;
  return (
    <Screen>
      <Header title="ไม่มีสิทธิ์เข้าถึง" back="/" />
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-4 text-center">
        <div className="grid size-14 place-items-center rounded-full bg-destructive/10 text-destructive">
          <ShieldAlert className="size-7" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">คุณไม่มีสิทธิ์ทำรายการนี้</h2>
          <p className="text-sm text-muted-foreground">กรุณาติดต่อผู้ดูแลระบบหากต้องการสิทธิ์ใช้งาน</p>
        </div>
        <Link href="/" className={buttonVariants({ size: "touch", className: "w-full max-w-xs" })}>
          กลับหน้าแรก
        </Link>
      </div>
    </Screen>
  );
}

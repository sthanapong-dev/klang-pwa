"use client";

import { LogIn } from "lucide-react";
import { ErrorAlert } from "@/components/error-alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CLIENT_SIGN_IN_URL } from "@/lib/handoff";
import { cn } from "@/lib/utils";

// This app has no sign-in form: the account signs in on klang-client, which hands the session
// over to /auth/callback (see lib/handoff.ts). Signed out here → go there.

/** `notice`: why the sign-in link from klang-client did not work */
export function LoginView({ notice }: { notice?: unknown }) {
  return (
    <div className="safe-top mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 p-6">
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" className="mx-auto h-16 w-auto" />
        <h1 className="mt-3 text-2xl font-semibold">Klung Stock</h1>
        <p className="text-sm text-muted-foreground">รับเข้า · เบิกออก · ดูยอด</p>
      </div>
      <Card>
        <CardContent className="space-y-4">
          {notice ? <ErrorAlert>ลิงก์เข้าสู่ระบบใช้ไม่ได้หรือหมดอายุ กรุณาเข้าสู่ระบบใหม่</ErrorAlert> : null}
          <p className="text-sm text-muted-foreground">เข้าสู่ระบบด้วยบัญชี Klung ที่ระบบคลัง แล้วระบบจะพากลับมาที่แอปนี้</p>
          {CLIENT_SIGN_IN_URL ? (
            <a href={CLIENT_SIGN_IN_URL} className={cn(buttonVariants({ size: "touch" }), "w-full")}>
              <LogIn />
              เข้าสู่ระบบที่ระบบคลัง
            </a>
          ) : (
            <ErrorAlert>ยังไม่ได้ตั้งค่าที่อยู่ของระบบคลัง (NEXT_PUBLIC_CLIENT_URL)</ErrorAlert>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

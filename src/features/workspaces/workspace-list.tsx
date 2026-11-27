"use client";

import { useRouter } from "next/navigation";
import { Building2, ChevronRight } from "lucide-react";
import { Header, Screen } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { useLogout } from "@/lib/session";
import { useAuthStore } from "@/stores/auth";

export function WorkspaceList() {
  const organizations = useAuthStore((s) => s.organizations);
  const current = useAuthStore((s) => s.organization);
  const select = useAuthStore((s) => s.selectOrganization);
  const logout = useLogout();
  const router = useRouter();

  return (
    <Screen>
      <Header title="เลือกเวิร์คสเปซ" back={current ? "/" : undefined} />
      <div className="space-y-4 p-4">
        {organizations.length === 0 ? (
          <p className="py-10 text-center text-muted-foreground">บัญชีนี้ยังไม่มีเวิร์คสเปซที่ใช้งานได้</p>
        ) : (
          <ul className="divide-y overflow-hidden rounded-(--panel-radius) bg-card ring-1 ring-foreground/10">
            {organizations.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  aria-current={o.id === current?.id ? "true" : undefined}
                  className="flex min-h-14 w-full items-center gap-3 px-4 py-4 text-left hover:bg-muted/50 active:bg-muted"
                  onClick={() => {
                    select(o);
                    router.push("/");
                  }}
                >
                  <Building2 className="size-5 shrink-0 text-foreground" />
                  <span className="flex-1 text-base font-medium">{o.name}</span>
                  {o.id === current?.id && <span className="text-xs font-medium text-brand">ใช้งานอยู่</span>}
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <Button variant="destructive" size="touch" className="w-full" disabled={logout.isPending} onClick={() => logout.mutate()}>
          ออกจากระบบ
        </Button>
      </div>
    </Screen>
  );
}

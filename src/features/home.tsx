"use client";

import { Building2, LogOut, ShieldAlert } from "lucide-react";
import { Header, HeaderLink, Screen } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { qty } from "@/lib/format";
import { PERM, useRecentMovements } from "@/lib/queries";
import { useLogout } from "@/lib/session";
import { cn } from "@/lib/utils";
import { canAny, useAuthStore } from "@/stores/auth";

const TYPE: Record<string, string> = {
  IN: "รับเข้า",
  OUT: "เบิกออก",
  OPENING: "ยอดยกมา",
  TRANSFER: "โอนย้าย",
  ADJUSTMENT: "ปรับยอด",
  REVERSE: "กลับรายการ",
};

const TYPE_BADGE: Record<string, string> = {
  IN: "bg-in/15 text-in",
  OUT: "bg-out/15 text-out",
};

export function Home() {
  const user = useAuthStore((s) => s.user);
  const organization = useAuthStore((s) => s.organization);
  const organizations = useAuthStore((s) => s.organizations);
  const logout = useLogout();
  const recent = useRecentMovements();

  const canIn = canAny(user, PERM.in);
  const canOut = canAny(user, PERM.out);
  const canView = canAny(user, ...PERM.view);
  const missingPerms = [
    !canIn ? "ไม่มีสิทธิ์รับเข้า" : null,
    !canOut ? "ไม่มีสิทธิ์เบิกออก" : null,
    !canView ? "ไม่มีสิทธิ์ดูยอดคงเหลือ" : null,
  ].filter(Boolean) as string[];

  return (
    <Screen>
      <Header
        title="Klung Stock"
        subtitle={organization?.name ?? "ยังไม่ได้เลือกเวิร์คสเปซ"}
        right={
          <div className="flex items-center gap-0.5">
            {organizations.length > 1 && (
              <HeaderLink href="/workspaces" label="เปลี่ยนเวิร์คสเปซ">
                <Building2 className="size-5" />
              </HeaderLink>
            )}
            <button
              type="button"
              aria-label="ออกจากระบบ"
              title="ออกจากระบบ"
              disabled={logout.isPending}
              onClick={() => logout.mutate()}
              className="inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-white hover:bg-white/10 active:bg-white/15 disabled:opacity-60"
            >
              <LogOut className="size-4 shrink-0" />
              <span className="hidden min-[360px]:inline">ออก</span>
            </button>
          </div>
        }
      />

      <div className="space-y-4 p-4" style={{ paddingBottom: "calc(var(--dock-height, 72px) + 1.5rem)" }}>
        <Card size="sm">
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-base font-semibold">{organization?.name ?? "เวิร์คสเปซ"}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {user?.display_name ?? user?.email ?? ""}
                  {user?.role?.name ? ` · ${user.role.name}` : ""}
                </div>
              </div>
              <Badge variant="secondary">พร้อมใช้งาน</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              เลือกงานจากแถบด้านล่าง หรือกดปุ่ม <span className="font-medium text-foreground">สแกน</span> ตรงกลางเพื่อดูยอดสินค้าอย่างรวดเร็ว
            </p>
            {missingPerms.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-muted-foreground">
                <ShieldAlert className="size-3.5 shrink-0 text-amber-600" />
                <span>{missingPerms.join(" · ")}</span>
              </div>
            )}
          </CardContent>
        </Card>

        {recent.data && recent.data.items.length > 0 && (
          <Card size="sm">
            <CardContent className="p-4">
              <h2 className="pb-2 text-sm font-semibold text-muted-foreground">รายการล่าสุดของฉัน</h2>
              <ul className="divide-y">
                {recent.data.items.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <div className="truncate text-base font-medium">{m.doc_no ?? m.draft_ref}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span
                          className={cn(
                            "inline-flex items-center rounded px-1.5 py-0.5 font-medium",
                            TYPE_BADGE[m.movement_type] ?? "bg-muted text-foreground",
                          )}
                        >
                          {TYPE[m.movement_type] ?? m.movement_type}
                        </span>
                        <span>{qty(m.line_count, 0)} รายการ</span>
                      </div>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {new Date(m.document_date).toLocaleDateString("th-TH", { day: "numeric", month: "short" })}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>
    </Screen>
  );
}

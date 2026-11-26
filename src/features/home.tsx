"use client";

import Link from "next/link";
import { ArrowDownToLine, ArrowUpFromLine, Boxes, Building2, LogOut } from "lucide-react";
import { Header, HeaderLink, Screen } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { qty } from "@/lib/format";
import { PERM, useRecentMovements } from "@/lib/queries";
import { useLogout } from "@/lib/session";
import { cn } from "@/lib/utils";
import { canAny, useAuthStore } from "@/stores/auth";

function Tile({ href, label, sub, icon: Icon, className, disabled }: { href: string; label: string; sub: string; icon: typeof Boxes; className: string; disabled?: boolean }) {
  const body = (
    <div className={cn("flex items-center gap-4 rounded-(--panel-radius) p-5 text-white shadow-sm", className, disabled ? "opacity-40" : "active:brightness-95")}>
      <Icon className="size-10 shrink-0" />
      <div>
        <div className="text-xl font-semibold">{label}</div>
        <div className="text-sm text-white/85">{disabled ? "ไม่มีสิทธิ์" : sub}</div>
      </div>
    </div>
  );
  return disabled ? body : <Link href={href}>{body}</Link>;
}

const TYPE: Record<string, string> = { IN: "รับเข้า", OUT: "เบิกออก", OPENING: "ยอดยกมา", TRANSFER: "โอนย้าย", ADJUSTMENT: "ปรับยอด", REVERSE: "กลับรายการ" };

export function Home() {
  const user = useAuthStore((s) => s.user);
  const organization = useAuthStore((s) => s.organization);
  const organizations = useAuthStore((s) => s.organizations);
  const logout = useLogout();
  const recent = useRecentMovements();

  return (
    <Screen>
      <Header
        title={organization?.name ?? "Klung"}
        right={
          <div className="flex">
            {organizations.length > 1 && (
              <HeaderLink href="/workspaces" label="เปลี่ยนเวิร์คสเปซ">
                <Building2 className="size-5" />
              </HeaderLink>
            )}
            <button aria-label="ออกจากระบบ" onClick={() => logout.mutate()} className="grid size-10 place-items-center rounded-md active:bg-white/15">
              <LogOut className="size-5" />
            </button>
          </div>
        }
      />
      <div className="space-y-3 p-3">
        <p className="px-1 text-sm text-muted-foreground">สวัสดี {user?.display_name}</p>
        <Tile href="/in" label="รับเข้า" sub="รับสินค้าเข้าคลัง" icon={ArrowDownToLine} className="bg-in" disabled={!canAny(user, PERM.in)} />
        <Tile href="/out" label="เบิกออก" sub="เบิกสินค้าออกจากคลัง" icon={ArrowUpFromLine} className="bg-out" disabled={!canAny(user, PERM.out)} />
        <Tile href="/stock" label="ดูยอดคงเหลือ" sub="ค้นหาสินค้าและยอดตามที่เก็บ" icon={Boxes} className="bg-[#003d67]" disabled={!canAny(user, ...PERM.view)} />

        {recent.data && recent.data.items.length > 0 && (
          <Card size="sm">
            <CardContent>
              <h2 className="pb-1 text-sm font-semibold text-muted-foreground">รายการล่าสุดของฉัน</h2>
              <ul className="divide-y">
                {recent.data.items.map((m) => (
                  <li key={m.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <div className="font-medium">{m.doc_no ?? m.draft_ref}</div>
                      <div className="text-xs text-muted-foreground">
                        {TYPE[m.movement_type] ?? m.movement_type} · {qty(m.line_count, 0)} รายการ
                      </div>
                    </div>
                    <span className="text-xs text-muted-foreground">{new Date(m.document_date).toLocaleDateString("th-TH", { day: "numeric", month: "short" })}</span>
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

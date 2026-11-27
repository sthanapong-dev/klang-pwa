"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Centered, Loading } from "@/components/app-shell";
import { BottomDock } from "@/components/bottom-dock";
import { ErrorAlert } from "@/components/error-alert";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { LoginView } from "@/features/auth/login-view";
import { WorkspaceList } from "@/features/workspaces/workspace-list";
import { api } from "@/lib/api/client";
import type { AuthUser } from "@/lib/api/types";
import { startSession } from "@/lib/handoff";
import { useLogout } from "@/lib/session";
import { useAuthStore } from "@/stores/auth";

/** signed out → login · no workspace → pick one · then the profile (role, permissions) of it */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const status = useAuthStore((s) => s.status);
  const organization = useAuthStore((s) => s.organization);

  // the sign-in link refused (wrong, used, expired): shown on the login screen
  const [handoffError, setHandoffError] = useState<unknown>(null);

  // on start: a sign-in handed over from klang-client (/auth/callback#code=…), else restore from the refresh cookie
  useEffect(() => {
    if (useAuthStore.getState().status !== "unknown") return;
    startSession().catch((err) => {
      if (useAuthStore.getState().status !== "unknown") return;
      if (window.location.pathname.startsWith("/auth/")) setHandoffError(err);
      useAuthStore.getState().clear();
    });
  }, []);

  if (status === "unknown") return <Loading />;
  if (status === "anonymous") return <LoginView notice={handoffError} />;
  if (!organization) return <WorkspaceList />;
  return <Profile key={organization.id}>{children}</Profile>;
}

function Profile({ children }: { children: React.ReactNode }) {
  const organization = useAuthStore((s) => s.organization)!;
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const logout = useLogout();
  const me = useQuery({ queryKey: ["auth", "me", organization.id], queryFn: () => api<AuthUser>("/auth/me"), staleTime: 60_000 });

  useEffect(() => {
    if (me.data) setUser(me.data);
  }, [me.data, setUser]);

  if (!user) {
    if (me.isError)
      return (
        <Centered>
          <ErrorAlert error={me.error} />
          <Button size="touch" onClick={() => void me.refetch()}>
            ลองใหม่
          </Button>
        </Centered>
      );
    return <Loading />;
  }
  if (user.must_change_password)
    return (
      <Centered>
        <Alert>
          <AlertDescription>กรุณาเปลี่ยนรหัสผ่านที่เว็บหลักของ Klung ก่อน แล้วเข้าสู่ระบบใหม่</AlertDescription>
        </Alert>
        <Button variant="outline" size="touch" onClick={() => logout.mutate()}>
          ออกจากระบบ
        </Button>
      </Centered>
    );
  return (
    <>
      {children}
      <BottomDock />
    </>
  );
}

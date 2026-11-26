"use client";

import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { ErrorAlert } from "@/components/error-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/lib/api/client";
import type { TokenResponse } from "@/lib/api/types";
import { useAuthStore } from "@/stores/auth";

export function LoginView() {
  const setSession = useAuthStore((s) => s.setSession);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const login = useMutation({
    mutationFn: () => api<TokenResponse>("/auth/login", { method: "POST", body: { identifier: identifier.trim(), password }, auth: false }),
    onSuccess: (data) => setSession(data.access_token, data.organizations),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (identifier.trim() && password) login.mutate();
  };

  return (
    <div className="safe-top mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 p-6">
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" className="mx-auto size-16" />
        <h1 className="mt-3 text-2xl font-semibold">Klung Stock</h1>
        <p className="text-sm text-muted-foreground">รับเข้า · เบิกออก · ดูยอด</p>
      </div>
      <Card>
        <CardContent>
          <form onSubmit={onSubmit}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="identifier">ชื่อผู้ใช้ หรืออีเมล</FieldLabel>
                <Input id="identifier" className="h-11" autoComplete="username" autoCapitalize="none" value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
              </Field>
              <Field>
                <FieldLabel htmlFor="password">รหัสผ่าน</FieldLabel>
                <Input id="password" className="h-11" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              {login.isError && <ErrorAlert error={login.error} />}
              <Button type="submit" size="touch" className="w-full" disabled={!identifier.trim() || !password || login.isPending}>
                {login.isPending && <Spinner />}
                เข้าสู่ระบบ
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

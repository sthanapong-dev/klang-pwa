import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth";

export function useLogout() {
  const clear = useAuthStore((s) => s.clear);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<unknown>("/auth/logout", { method: "POST" }),
    // sign out here even if the request fails (offline, already revoked…)
    onSettled: () => {
      clear();
      qc.clear();
    },
  });
}

"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthGate } from "@/components/auth-gate";
import { UpdatePrompt } from "@/components/update-prompt";
import { isApiError } from "@/lib/api/errors";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 10_000,
            // 4xx will not fix itself on retry
            retry: (count, err) => !(isApiError(err) && err.status < 500) && count < 2,
          },
          mutations: { retry: false },
        },
      })
  );
  return (
    <QueryClientProvider client={queryClient}>
      <AuthGate>{children}</AuthGate>
      <UpdatePrompt />
    </QueryClientProvider>
  );
}

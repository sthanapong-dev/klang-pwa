"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/** registers /sw.js; when a new version is waiting, offer to switch (never mid-form) */
export function UpdatePrompt() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    let timer = 0;
    let reloading = false;
    const onChange = () => {
      if (reloading) return;
      reloading = true;
      location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onChange);
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).then((reg) => {
      const track = (sw: ServiceWorker | null) => {
        if (!sw) return;
        sw.addEventListener("statechange", () => {
          if (sw.state === "installed" && navigator.serviceWorker.controller) setWaiting(sw);
        });
      };
      if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
      reg.addEventListener("updatefound", () => track(reg.installing));
      // look for a new version every hour while the app stays open
      timer = window.setInterval(() => void reg.update(), 60 * 60_000);
    });
    return () => {
      clearInterval(timer);
      navigator.serviceWorker.removeEventListener("controllerchange", onChange);
    };
  }, []);

  if (!waiting) return null;
  return (
    <div className="safe-bottom fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-md items-center gap-3 rounded-lg bg-neutral-900 p-3 text-sm text-white shadow-lg">
      <span className="flex-1">มีเวอร์ชันใหม่</span>
      <Button variant="ghost" size="lg" className="text-white/80 hover:bg-white/10 hover:text-white" onClick={() => setWaiting(null)}>
        ภายหลัง
      </Button>
      <Button size="lg" onClick={() => waiting.postMessage("SKIP_WAITING")}>
        อัปเดต
      </Button>
    </div>
  );
}

import { api, refreshSession } from "@/lib/api/client";
import type { OrganizationRef, TokenResponse } from "@/lib/api/types";
import { useAuthStore } from "@/stores/auth";

// Sign-in handed over from klang-client: after signing in on a phone it redirects to
//   /auth/callback#code=<one-time code>
// and this app trades the code for a session of its own (POST /auth/handoff/exchange, which also
// sets the refresh cookie on this origin). The code is in the fragment so no server or log sees it.

export const CALLBACK_PATH = "/auth/callback";

// klang-client is the only place to sign in (this app has no login form):
//  - CLIENT_SIGN_IN_URL: its login page with ?handoff=1 — it hands the session back here after signing
//    in, or straight away when already signed in there (on any device, not only phones)
//  - FULL_SITE_URL: "use the full site" — ?desktop=1 stops it sending this phone back here
// only the origin counts: "https://klung.example.com" and "https://klung.example.com/login" both work
const CLIENT_URL = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_CLIENT_URL ?? "").origin;
  } catch {
    return ""; // unset or not a full URL (needs https://)
  }
})();
export const CLIENT_SIGN_IN_URL = CLIENT_URL ? `${CLIENT_URL}/login?handoff=1` : null;
export const FULL_SITE_URL = CLIENT_URL ? `${CLIENT_URL}/login?desktop=1` : null;

/** the code in the URL (only on the callback page), removed from the address bar and history at once */
function takeCode(): string | null {
  if (window.location.pathname !== CALLBACK_PATH) return null;
  const code = new URLSearchParams(window.location.hash.slice(1)).get("code");
  window.history.replaceState(null, "", CALLBACK_PATH);
  return code;
}

type ExchangeResponse = TokenResponse & { organization: OrganizationRef | null };

let starting: Promise<"handoff" | "restored"> | null = null;

/**
 * Start the session once per page load (React may run the effect twice):
 * a handoff code → exchange it; otherwise restore from the refresh cookie.
 * Rejects with the exchange error when the code was refused (the caller shows it on the login screen).
 */
export function startSession(): Promise<"handoff" | "restored"> {
  if (!starting) {
    const code = takeCode();
    starting = code ? exchange(code).then(() => "handoff" as const) : refreshSession().then(() => "restored" as const);
  }
  return starting;
}

async function exchange(code: string) {
  const data = await api<ExchangeResponse>("/auth/handoff/exchange", { method: "POST", body: { code }, auth: false });
  const store = useAuthStore.getState();
  store.setSession(data.access_token, data.organizations);
  if (data.organization) store.selectOrganization(data.organization);
}

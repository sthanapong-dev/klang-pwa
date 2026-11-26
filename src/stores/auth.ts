import { create } from "zustand";
import type { AuthUser, OrganizationRef } from "@/lib/api/types";

// The access token lives in memory only. After a reload (or reopening the installed app)
// it is restored with POST /auth/refresh from the httpOnly cookie.
// The chosen workspace is remembered on this device (localStorage) — the app has no URL to keep it in.
export type AuthStatus = "unknown" | "authenticated" | "anonymous";

const ORG_KEY = "klung.pwa.workspace";
const storedRef = () => {
  try {
    return localStorage.getItem(ORG_KEY);
  } catch {
    return null;
  }
};
const storeRef = (ref: string | null) => {
  try {
    if (ref) localStorage.setItem(ORG_KEY, ref);
    else localStorage.removeItem(ORG_KEY);
  } catch {
    /* private mode */
  }
};

type AuthState = {
  status: AuthStatus;
  accessToken: string | null;
  organizations: OrganizationRef[];
  /** the workspace in use; null = pick one */
  organization: OrganizationRef | null;
  /** /auth/me for `organization`: name, role and permissions */
  user: AuthUser | null;
  setSession: (accessToken: string, organizations: OrganizationRef[]) => void;
  selectOrganization: (organization: OrganizationRef) => void;
  setUser: (user: AuthUser) => void;
  dropOrganization: () => void;
  clear: () => void;
};

export const useAuthStore = create<AuthState>()((set) => ({
  status: "unknown",
  accessToken: null,
  organizations: [],
  organization: null,
  user: null,
  setSession: (accessToken, organizations) =>
    set((s) => {
      const ref = s.organization?.ref ?? storedRef();
      // only one workspace: open it straight away
      const organization = organizations.find((o) => o.ref === ref) ?? (organizations.length === 1 ? organizations[0] : null);
      storeRef(organization?.ref ?? null);
      return {
        status: "authenticated",
        accessToken,
        organizations,
        organization,
        user: organization?.id === s.organization?.id ? s.user : null,
      };
    }),
  selectOrganization: (organization) => {
    storeRef(organization.ref);
    set({ organization, user: null });
  },
  setUser: (user) => set({ user }),
  dropOrganization: () => {
    storeRef(null);
    set({ organization: null, user: null });
  },
  clear: () => set({ status: "anonymous", accessToken: null, organizations: [], organization: null, user: null }),
}));

/** true if the user has any of the permissions (OWNER always does) */
export function canAny(user: AuthUser | null, ...permissions: string[]): boolean {
  if (!user?.role) return false;
  if (user.role.is_owner) return true;
  return permissions.some((p) => user.permissions.includes(p));
}

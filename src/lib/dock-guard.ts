import { create } from "zustand";

type LeaveChecker = () => ((nextHref: string) => boolean) | null;

type DockGuardState = {
  /** Registered by pages with unsaved drafts (e.g. MovementForm). Returns false when navigation was intercepted by a confirm dialog. */
  canLeave: ((nextHref: string) => boolean) | null;
  setCanLeave: (fn: ((nextHref: string) => boolean) | null) => void;
};

export const useDockGuard = create<DockGuardState>()((set) => ({
  canLeave: null,
  setCanLeave: (fn) => set({ canLeave: fn }),
}));

export type { LeaveChecker };

"use client";

import { createContext, useContext, useMemo, useState, useSyncExternalStore } from "react";
import type { TeamActions } from "@/app/(app)/team/team-builder";
import { createDemoSeed, initialDemoPicks, type DemoSeed } from "@/lib/demo/seed";
import { cancelDemoChip, parseDemoState, playDemoChip, saveDemoSquad, type DemoState } from "@/lib/demo/state";

/**
 * The demo's only "database": the visitor's squad and chip, kept in memory and
 * mirrored to sessionStorage so a reload keeps their changes. Nothing is sent
 * anywhere. Storage can be blocked (private mode, third-party iframes), so every
 * access is wrapped and the demo still works without it.
 */
const STORAGE_KEY = "uob-tennis-demo-v1";

type Store = {
  get: () => DemoState;
  getInitial: () => DemoState;
  set: (next: DemoState) => void;
  reset: () => void;
  subscribe: (listener: () => void) => () => void;
};

function createStore(seed: DemoSeed): Store {
  const initial: DemoState = { picks: initialDemoPicks(seed), activeChip: null };
  let current: DemoState | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  const load = (): DemoState => {
    try {
      const raw = window.sessionStorage.getItem(STORAGE_KEY);
      return (raw && parseDemoState(JSON.parse(raw))) || initial;
    } catch {
      return initial;
    }
  };
  const persist = (state: DemoState | null) => {
    try {
      if (state) window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      else window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Storage blocked: the change still applies until the page is reloaded.
    }
  };

  return {
    get: () => (current ??= load()),
    getInitial: () => initial,
    set: (next) => {
      current = next;
      persist(next);
      emit();
    },
    reset: () => {
      current = initial;
      persist(null);
      emit();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

type DemoContextValue = {
  seed: DemoSeed;
  state: DemoState;
  /** Save, play-chip and cancel-chip for the Team page, all local. */
  actions: TeamActions;
  reset: () => void;
};

const DemoContext = createContext<DemoContextValue | null>(null);

export function DemoProvider({ children }: { children: React.ReactNode }) {
  // Built once per visit; the coming deadline is always next Tuesday 21:00 UK time.
  const [seed] = useState(() => createDemoSeed(new Date()));
  const [store] = useState(() => createStore(seed));
  // The server (and the first browser render) use the starting state; then the stored one.
  const state = useSyncExternalStore(store.subscribe, store.get, store.getInitial);

  const value = useMemo<DemoContextValue>(() => {
    // A short pause so saving feels like the real app (buttons show "Saving…").
    const settle = () => new Promise((resolve) => setTimeout(resolve, 250));
    return {
      seed,
      state,
      reset: store.reset,
      actions: {
        saveSquad: async (picks) => {
          await settle();
          const { result, state: next } = saveDemoSquad(seed, store.get(), picks);
          if (result.ok) store.set(next);
          return result;
        },
        playChip: async (chip) => {
          await settle();
          const { result, state: next } = playDemoChip(seed, store.get(), chip);
          if (result.ok) store.set(next);
          return result;
        },
        cancelChip: async (chip) => {
          await settle();
          const { result, state: next } = cancelDemoChip(store.get(), chip);
          if (result.ok) store.set(next);
          return result;
        },
        refresh: () => {},
      },
    };
  }, [seed, state, store]);

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

export function useDemo(): DemoContextValue {
  const value = useContext(DemoContext);
  if (!value) throw new Error("useDemo must be used inside <DemoProvider>");
  return value;
}

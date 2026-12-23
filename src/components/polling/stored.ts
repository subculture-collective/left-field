"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

/**
 * Settings and the questionnaire draft are kept in this browser's localStorage so they survive a reload.
 * Respondent rows never go through here: only text the user typed into settings and the questionnaire.
 * If storage is blocked, values live in memory for the visit.
 */

const memory = new Map<string, string>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function read(key: string): string | null {
  const held = memory.get(key);
  if (held !== undefined) return held;
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string): void {
  memory.set(key, value);
  try { window.localStorage.setItem(key, value); } catch { /* blocked or full: memory holds it */ }
  notify();
}
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => { listeners.delete(listener); window.removeEventListener("storage", listener); };
};

/** Keeps the shape of `defaults`: a stored value of the wrong type is ignored. */
export function mergeKnown<T>(defaults: T, raw: unknown): T {
  if (Array.isArray(defaults)) return (Array.isArray(raw) ? raw : defaults) as T;
  if (defaults !== null && typeof defaults === "object") {
    const out: Record<string, unknown> = { ...(defaults as Record<string, unknown>) };
    if (raw !== null && typeof raw === "object") for (const key of Object.keys(defaults)) out[key] = mergeKnown((defaults as Record<string, unknown>)[key], (raw as Record<string, unknown>)[key]);
    return out as T;
  }
  return (typeof raw === typeof defaults ? raw : defaults) as T;
}

export function useStoredState<T>(key: string, defaults: T, sanitise: (value: T) => T = (value) => value): [T, (next: T | ((current: T) => T)) => void] {
  const raw = useSyncExternalStore(subscribe, () => read(key), () => null);
  const value = useMemo(() => {
    if (raw === null) return defaults;
    try { return sanitise(mergeKnown(defaults, JSON.parse(raw))); } catch { return defaults; }
  }, [raw, defaults, sanitise]);
  const set = useCallback((next: T | ((current: T) => T)) => {
    let current = defaults;
    const stored = read(key);
    if (stored !== null) { try { current = sanitise(mergeKnown(defaults, JSON.parse(stored))); } catch { /* use defaults */ } }
    write(key, JSON.stringify(typeof next === "function" ? (next as (current: T) => T)(current) : next));
  }, [key, defaults, sanitise]);
  return [value, set];
}

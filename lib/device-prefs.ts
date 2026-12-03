"use client";
import { useSyncExternalStore } from "react";

/**
 * Preferences that belong to this device, not to the account: discreet mode,
 * the automatic lock and the theme. They live in localStorage and every component that
 * reads one re-renders when it changes.
 */
export const devicePrefs = {
  discreet: { key: "nexo-discreet", fallback: "0" },
  lock: { key: "nexo-lock-minutes", fallback: "0" },
  /** "system" follows the phone or computer; "light" and "dark" are fixed. */
  theme: { key: "nexo-theme", fallback: "system" },
} as const;
type Pref = (typeof devicePrefs)[keyof typeof devicePrefs];

const event = "nexo-device-prefs";
export function readDevicePref(pref: Pref) {
  return memory.get(pref.key) ?? read(pref);
}
function read(pref: Pref) {
  try {
    return window.localStorage.getItem(pref.key) ?? pref.fallback;
  } catch {
    return pref.fallback;
  }
}
export function writeDevicePref(pref: Pref, value: string) {
  try {
    window.localStorage.setItem(pref.key, value);
  } catch {
    /* Without storage the choice lasts until the page closes. */
    memory.set(pref.key, value);
  }
  window.dispatchEvent(new Event(event));
}
const memory = new Map<string, string>();
function subscribe(change: () => void) {
  window.addEventListener(event, change);
  window.addEventListener("storage", change);
  return () => {
    window.removeEventListener(event, change);
    window.removeEventListener("storage", change);
  };
}
export function useDevicePref(pref: Pref) {
  return useSyncExternalStore(
    subscribe,
    () => memory.get(pref.key) ?? read(pref),
    () => pref.fallback,
  );
}

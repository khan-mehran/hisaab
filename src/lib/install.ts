"use client";

import { useSyncExternalStore } from "react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export type InstallState = {
  /** False on the server and until the browser has been looked at. */
  ready: boolean;
  /** Already running as an installed app. */
  installed: boolean;
  /** iPhone or iPad: no install prompt exists there, only Share > Add to Home Screen. */
  ios: boolean;
  /** Browsers only offer installing on https (or localhost), never on a plain http address. */
  secure: boolean;
  /** The browser has offered its install prompt and it hasn't been used yet. */
  canPrompt: boolean;
};

const SERVER: InstallState = { ready: false, installed: false, ios: false, secure: true, canPrompt: false };

let state = SERVER;
let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function set(patch: Partial<InstallState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

// Listening starts as soon as this module loads: the browser fires beforeinstallprompt once,
// early, and whichever screen wants it later (the banner, Settings) has to find it kept here.
if (typeof window !== "undefined") {
  state = {
    ready: true,
    installed:
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    // iPadOS reports itself as a Mac, so touch support tells the two apart.
    ios: /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1),
    secure: window.isSecureContext,
    canPrompt: false,
  };
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    set({ canPrompt: true });
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    set({ installed: true, canPrompt: false });
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether and how the app can be installed on this device. */
export function useInstall(): InstallState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER,
  );
}

/** Opens the browser's install prompt. Resolves true when the person accepted. */
export async function promptInstall() {
  const event = deferred;
  if (!event) return false;
  // A prompt can be shown once; the browser fires a new event if it can be offered again.
  deferred = null;
  set({ canPrompt: false });
  await event.prompt();
  const { outcome } = await event.userChoice;
  return outcome === "accepted";
}

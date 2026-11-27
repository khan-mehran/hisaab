"use client";

import { useSyncExternalStore } from "react";
import { CheckIcon } from "lucide-react";
import { ACCENT_KEY, ACCENTS, DEFAULT_ACCENT, isAccent, type Accent } from "@/lib/theme";
import { cn } from "@/lib/utils";

// The colour lives on <html data-accent> (globals.css keys every theme off it) and in
// localStorage, so it is a per-device choice like light/dark. AccentSync redraws the favicon.
const CHANGED = "accent-change";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function current(): Accent {
  const value = document.documentElement.dataset.accent;
  return isAccent(value) ? value : DEFAULT_ACCENT;
}

function apply(accent: Accent) {
  document.documentElement.dataset.accent = accent;
  try {
    localStorage.setItem(ACCENT_KEY, accent);
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

/** The colour picker: one card per theme, the chosen one highlighted. */
export function AccentPicker() {
  const chosen = useSyncExternalStore(subscribe, current, () => DEFAULT_ACCENT);

  return (
    <div role="radiogroup" aria-label="Theme colour" className="grid gap-3 sm:grid-cols-2">
      {ACCENTS.map((accent) => {
        const active = chosen === accent.id;
        return (
          <button
            key={accent.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => apply(accent.id)}
            className={cn(
              "flex items-center gap-3 rounded-2xl border p-3.5 text-left outline-none transition focus-visible:ring-3 focus-visible:ring-ring/50",
              active ? "border-primary bg-secondary" : "hover:border-primary/50",
            )}
          >
            <span className="size-10 shrink-0 rounded-xl shadow-inner" style={{ background: accent.swatch }} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold">{accent.name}</span>
              <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{accent.note}</span>
            </span>
            {active ? <CheckIcon className="size-5 shrink-0 text-secondary-foreground" aria-hidden /> : null}
          </button>
        );
      })}
    </div>
  );
}

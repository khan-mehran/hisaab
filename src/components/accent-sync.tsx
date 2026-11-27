"use client";

import { useLayoutEffect, useRef } from "react";
import { useServerInsertedHTML } from "next/navigation";
import { ACCENT_KEY, ACCENT_SCRIPT, isAccent } from "@/lib/theme";

// The wallet glyph, the same paths as scripts/generate-icons.mjs.
const WALLET = [
  "M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1",
  "M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4",
];

/** The app icon drawn in the colours the page is wearing right now, as a data URL. */
function faviconUrl() {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${read("--btn-from", "#7048fb")}"/><stop offset="1" stop-color="${read("--btn-to", "#4f25e0")}"/></linearGradient></defs><rect width="512" height="512" rx="112.64" fill="url(#bg)"/><g transform="translate(128 128) scale(10.667)" fill="none" stroke="${read("--btn-ink", "#ffffff")}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${WALLET.map((d) => `<path d="${d}"/>`).join("")}</g></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function paintFavicon() {
  const href = faviconUrl();
  let links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]'));
  if (links.length === 0) {
    const link = document.createElement("link");
    link.rel = "icon";
    document.head.appendChild(link);
    links = [link];
  }
  for (const link of links) {
    if (link.getAttribute("href") === href) continue;
    link.type = "image/svg+xml";
    link.href = href;
  }
}

/**
 * Keeps the page and the browser-tab icon on this device's saved colour, on every screen
 * including login. An inline script in the served HTML sets the colour before first paint; the
 * effect puts it back if anything resets <html> (React's Strict Mode remount does, in
 * development) and redraws the favicon whenever the colour or light/dark changes.
 */
export function AccentSync() {
  // Inserted into the server HTML only, once, so React never renders a <script> on the client.
  const inserted = useRef(false);
  useServerInsertedHTML(() => {
    if (inserted.current) return null;
    inserted.current = true;
    return <script dangerouslySetInnerHTML={{ __html: ACCENT_SCRIPT }} />;
  });

  useLayoutEffect(() => {
    const root = document.documentElement;
    const sync = () => {
      try {
        const saved = localStorage.getItem(ACCENT_KEY);
        if (isAccent(saved) && root.dataset.accent !== saved) root.dataset.accent = saved;
      } catch {}
      paintFavicon();
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-accent", "class"] });
    // Next re-adds its own icon link when a navigation changes the page's metadata.
    const head = new MutationObserver(paintFavicon);
    head.observe(document.head, { childList: true });
    return () => {
      observer.disconnect();
      head.disconnect();
    };
  }, []);

  return null;
}

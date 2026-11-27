"use client";

import { useEffect, useState } from "react";
import { DownloadIcon, ShareIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { promptInstall, useInstall } from "@/lib/install";

const DISMISS_KEY = "install-dismissed";

/**
 * "Install app" banner: the browser's install prompt on Android/desktop Chrome, and
 * Add-to-Home-Screen instructions on iPhone and iPad. Once dismissed it stays away; installing
 * is always available from Settings (InstallStatus below).
 */
export function InstallPrompt() {
  const install = useInstall();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(DISMISS_KEY) === "1";
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only read after mount
    setDismissed(saved);
  }, []);

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
  };

  if (dismissed || install.installed || (!install.canPrompt && !install.ios)) return null;

  return (
    <div className="mb-5 flex items-center gap-3 rounded-xl border border-primary/25 bg-primary/5 p-3 text-sm">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-aurora text-primary-foreground">
        <DownloadIcon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium">Install Hisaab</p>
        {install.canPrompt ? (
          <p className="text-xs text-muted-foreground">Add it to your home screen for quick, full-screen access.</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Tap <ShareIcon className="inline size-3.5 align-text-bottom" /> Share, then <b>Add to Home Screen</b>.
          </p>
        )}
      </div>
      {install.canPrompt && (
        <Button size="sm" onClick={() => void promptInstall()}>
          Install
        </Button>
      )}
      <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={dismiss}>
        <XIcon />
      </Button>
    </div>
  );
}

/**
 * The always-there way to install, for Settings: the Install button when the browser offers
 * one, otherwise what to do instead, or why it can't be done from this address.
 */
export function InstallStatus() {
  const install = useInstall();

  if (!install.ready) return null;
  if (install.installed) return <p className="text-sm font-medium text-success">Installed</p>;
  if (install.canPrompt) {
    return (
      <Button onClick={() => void promptInstall()}>
        <DownloadIcon /> Install
      </Button>
    );
  }

  return (
    <p className="max-w-64 text-xs leading-relaxed text-muted-foreground sm:text-right">
      {!install.secure ? (
        <>Installing only works on the secure (https) address of the app, not on this http one.</>
      ) : install.ios ? (
        <>
          Tap <ShareIcon className="inline size-3.5 align-text-bottom" /> Share, then <b>Add to Home Screen</b>.
        </>
      ) : (
        <>
          Open your browser&apos;s menu and choose <b>Install app</b> or <b>Add to Home screen</b>.
        </>
      )}
    </p>
  );
}

"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * What only the Mi Dokta phone app (mobile/) does; in a browser this renders nothing and does nothing.
 *
 * The app shows this same site, and Capacitor puts `window.Capacitor` on the page with the native
 * plugins compiled into the app, so nothing here is bundled for browsers. It:
 *  - registers the phone for push notifications once someone is signed in, and opens the right
 *    page when one is tapped (an incoming call, a chat, an appointment...)
 *  - keeps links to this site inside the app, and opens other sites in an in-app browser instead
 *    of leaving the app (maps, payment receipts, the terms' outside links)
 *  - refreshes the page when the app comes back to the foreground, since polling pauses in the
 *    background
 */

type Listener = { remove: () => Promise<void> };
type PermissionState = "prompt" | "prompt-with-rationale" | "granted" | "denied";
type PushPlugin = {
  checkPermissions(): Promise<{ receive: PermissionState }>;
  requestPermissions(): Promise<{ receive: PermissionState }>;
  register(): Promise<void>;
  createChannel(channel: { id: string; name: string; description?: string; importance: number; visibility?: number; vibration?: boolean; lights?: boolean }): Promise<void>;
  addListener(event: "registration", cb: (token: { value: string }) => void): Promise<Listener>;
  addListener(event: "registrationError", cb: (err: unknown) => void): Promise<Listener>;
  addListener(event: "pushNotificationActionPerformed", cb: (action: { notification: { data?: Record<string, unknown> } }) => void): Promise<Listener>;
};
type Capacitor = {
  isNativePlatform(): boolean;
  getPlatform(): "android" | "ios" | "web";
  Plugins: {
    PushNotifications?: PushPlugin;
    Browser?: { open(options: { url: string }): Promise<void> };
    App?: { addListener(event: "appStateChange", cb: (state: { isActive: boolean }) => void): Promise<Listener> };
  };
};

const native = (): Capacitor | null => {
  const cap = (window as unknown as { Capacitor?: Capacitor }).Capacitor;
  return cap?.isNativePlatform?.() ? cap : null;
};

/** Signed-in pages: only there is there someone to register the phone for. */
const PORTAL = /^\/(admin|doctor|staff|patient)(\/|$)/;

/** Android notification channels; the server names one in each push (src/lib/push.ts). */
const CHANNELS = [
  { id: "calls", name: "Video calls", description: "A doctor or patient is calling you", importance: 5, visibility: 1, vibration: true, lights: true },
  { id: "chat", name: "Messages", description: "New chat messages", importance: 4, visibility: 0, vibration: true },
  { id: "general", name: "Updates and reminders", description: "Appointments, results, payments, reminders", importance: 4, visibility: 0, vibration: true },
];

type Props = {
  /** Which platforms the server can push to. Android crashes on register() without Firebase set up. */
  pushAndroid: boolean;
  pushIos: boolean;
};

export default function NativeBridge({ pushAndroid, pushIos }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const registered = useRef(false);

  // Once, when the app opens.
  useEffect(() => {
    const cap = native();
    if (!cap) return;
    const platform = cap.getPlatform();
    document.documentElement.classList.add("native-app", `native-${platform}`);

    const { PushNotifications: Push, Browser, App } = cap.Plugins;
    const listeners: Promise<Listener>[] = [];

    if (Push && (platform === "android" ? pushAndroid : pushIos)) {
      if (platform === "android") for (const c of CHANNELS) Push.createChannel(c).catch(() => {});
      listeners.push(
        Push.addListener("registration", ({ value }) => {
          fetch("/api/mobile/push-token", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ token: value, platform }),
          }).catch(() => {
            registered.current = false; // Try again on the next page.
          });
        }),
        Push.addListener("registrationError", (err) => console.warn("Push registration failed", err)),
        Push.addListener("pushNotificationActionPerformed", ({ notification }) => {
          const link = notification.data?.link;
          if (typeof link === "string" && link.startsWith("/")) router.push(link);
        })
      );
    }

    if (App) listeners.push(App.addListener("appStateChange", ({ isActive }) => isActive && router.refresh()));

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin === window.location.origin) {
        // iOS would open these in Safari, signed out; keep them in the app.
        if (a.target === "_blank") {
          e.preventDefault();
          router.push(url.pathname + url.search + url.hash);
        }
        return;
      }
      if (url.protocol === "http:" || url.protocol === "https:") {
        e.preventDefault();
        if (Browser) Browser.open({ url: url.href }).catch(() => window.open(url.href, "_blank"));
        else window.open(url.href, "_blank");
      }
      // tel:, sms:, mailto: and the like are handed to the phone by the native shell.
    };
    document.addEventListener("click", onClick);

    return () => {
      document.removeEventListener("click", onClick);
      for (const l of listeners) l.then((h) => h.remove()).catch(() => {});
    };
  }, [router, pushAndroid, pushIos]);

  // After sign-in: ask once for permission and register this phone for the person's notifications.
  useEffect(() => {
    if (!PORTAL.test(pathname)) {
      // Signed out (or on a public page): whoever signs in next registers the phone afresh.
      if (pathname === "/login") registered.current = false;
      return;
    }
    const cap = native();
    const Push = cap?.Plugins.PushNotifications;
    if (!cap || !Push || !(cap.getPlatform() === "android" ? pushAndroid : pushIos) || registered.current) return;
    registered.current = true;
    (async () => {
      let perm = await Push.checkPermissions();
      if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") perm = await Push.requestPermissions();
      if (perm.receive === "granted") await Push.register();
    })().catch((e) => {
      registered.current = false;
      console.warn("Push setup failed", e);
    });
  }, [pathname, pushAndroid, pushIos]);

  return null;
}

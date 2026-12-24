import "server-only";

import { connect, type ClientHttp2Session } from "node:http2";
import { after } from "next/server";
import { SignJWT, importPKCS8 } from "jose";
import { prisma } from "@/lib/prisma";

/**
 * Push notifications to phones running the Mi Dokta app (mobile/). Android goes through Firebase
 * Cloud Messaging, iOS straight to Apple (APNs). Each is optional: with neither configured every
 * function here does nothing, and the in-app bell, polling and SMS carry on exactly as before.
 *
 *   FCM_SERVICE_ACCOUNT  the JSON key of a Firebase service account (Project settings → Service
 *                        accounts → Generate new private key), pasted whole
 *   APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY (the .p8 file's text), APNS_BUNDLE_ID (defaults to
 *                        the app id), APNS_SANDBOX=true for development builds from Xcode
 */

/** Android notification channels; the app creates them (src/components/mobile/NativeBridge.tsx). */
export type PushChannel = "general" | "chat" | "calls";

export type PushItem = {
  userId: string;
  title: string;
  body?: string | null;
  /** A path in the web app, opened when the notification is tapped. */
  link?: string | null;
  channel?: PushChannel;
  /** A newer push with the same tag replaces the older one on the phone (e.g. one per conversation). */
  tag?: string;
  /** Calls: delivered immediately even in battery saving, and dropped if it can't arrive within a minute. */
  urgent?: boolean;
};

const APP_ID = "org.techhealthafrica.midokta";
const MAX_BODY = 200;
const CONCURRENCY = 20;

type ServiceAccount = { project_id: string; client_email: string; private_key: string };

function serviceAccount(): ServiceAccount | null {
  const raw = process.env.FCM_SERVICE_ACCOUNT?.trim();
  if (!raw) return null;
  try {
    const sa = JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"));
    return sa.project_id && sa.client_email && sa.private_key ? sa : null;
  } catch {
    console.error("FCM_SERVICE_ACCOUNT is not valid JSON; Android push is off.");
    return null;
  }
}

const apnsConfigured = () => !!(process.env.APNS_KEY_ID && process.env.APNS_TEAM_ID && process.env.APNS_PRIVATE_KEY);

export const pushConfigured = () => !!process.env.FCM_SERVICE_ACCOUNT || apnsConfigured();

/**
 * Sends pushes once the response has gone out, so no action waits on Google or Apple. Never throws:
 * a push that fails is logged and the notification is still in the app.
 */
export function queuePush(items: PushItem[]) {
  if (!items.length || !pushConfigured()) return;
  const run = () => sendPush(items).catch((e) => console.error("Push notifications failed", e));
  try {
    after(run);
  } catch {
    // Outside a request (scripts, seeding): just send.
    void run();
  }
}

export async function sendPush(items: PushItem[]) {
  const userIds = [...new Set(items.map((i) => i.userId))];
  const devices = await prisma.pushDevice.findMany({ where: { userId: { in: userIds } } });
  if (!devices.length) return;

  const byUser = new Map<string, typeof devices>();
  for (const d of devices) byUser.set(d.userId, [...(byUser.get(d.userId) ?? []), d]);

  const jobs = items.flatMap((item) => (byUser.get(item.userId) ?? []).map((device) => ({ item, device })));
  const sa = serviceAccount();
  const dead: string[] = [];
  let apns: ClientHttp2Session | null = null;

  try {
    await pool(jobs, CONCURRENCY, async ({ item, device }) => {
      try {
        let gone = false;
        if (device.platform === "ANDROID") {
          if (sa) gone = await sendFcm(sa, device.token, item);
        } else if (apnsConfigured()) {
          apns ??= connect(process.env.APNS_SANDBOX === "true" ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com");
          gone = await sendApns(apns, device.token, item);
        }
        if (gone) dead.push(device.token);
      } catch (e) {
        console.error(`Push to ${device.platform} device failed`, e);
      }
    });
  } finally {
    (apns as ClientHttp2Session | null)?.close();
  }

  // Uninstalled apps and expired tokens: stop sending to them.
  if (dead.length) await prisma.pushDevice.deleteMany({ where: { token: { in: dead } } });
}

const clip = (s: string | null | undefined) => {
  const t = (s ?? "").trim();
  return t.length > MAX_BODY ? `${t.slice(0, MAX_BODY - 1)}…` : t;
};

// ---- Android: Firebase Cloud Messaging (HTTP v1) ----

let googleToken: { value: string; expiresAt: number } | null = null;

async function googleAccessToken(sa: ServiceAccount) {
  if (googleToken && googleToken.expiresAt > Date.now() + 60_000) return googleToken.value;
  const key = await importPKCS8(sa.private_key, "RS256");
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/firebase.messaging" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(sa.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!res.ok) throw new Error(`Google sign-in for FCM failed (${res.status}): ${await res.text()}`);
  const data: { access_token: string; expires_in: number } = await res.json();
  googleToken = { value: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return googleToken.value;
}

/** Returns true when the token is no longer valid. */
async function sendFcm(sa: ServiceAccount, token: string, item: PushItem): Promise<boolean> {
  const access = await googleAccessToken(sa);
  const body = clip(item.body);
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: "POST",
    headers: { authorization: `Bearer ${access}`, "content-type": "application/json" },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: item.title, ...(body ? { body } : {}) },
        data: { link: item.link ?? "", channel: item.channel ?? "general" },
        android: {
          priority: item.urgent ? "HIGH" : "NORMAL",
          ...(item.urgent ? { ttl: "60s" } : {}),
          notification: {
            channel_id: item.channel ?? "general",
            ...(item.tag ? { tag: item.tag } : {}),
            sound: "default",
            default_vibrate_timings: true,
            ...(item.urgent ? { notification_priority: "PRIORITY_MAX", visibility: "PUBLIC" } : {}),
          },
        },
      },
    }),
  });
  if (res.ok) return false;
  const text = await res.text();
  if (res.status === 404 || /UNREGISTERED|registration token/i.test(text)) return true;
  throw new Error(`FCM ${res.status}: ${text}`);
}

// ---- iOS: Apple Push Notification service ----

let apnsJwt: { value: string; issuedAt: number } | null = null;

async function apnsBearer() {
  // Apple wants the same token reused, refreshed between 20 and 60 minutes old.
  if (apnsJwt && Date.now() - apnsJwt.issuedAt < 40 * 60_000) return apnsJwt.value;
  const pem = process.env.APNS_PRIVATE_KEY!.replace(/\\n/g, "\n");
  const key = await importPKCS8(pem, "ES256");
  const value = await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: process.env.APNS_KEY_ID! })
    .setIssuer(process.env.APNS_TEAM_ID!)
    .setIssuedAt()
    .sign(key);
  apnsJwt = { value, issuedAt: Date.now() };
  return value;
}

/** Returns true when the token is no longer valid. */
async function sendApns(session: ClientHttp2Session, token: string, item: PushItem): Promise<boolean> {
  const bearer = await apnsBearer();
  const body = clip(item.body);
  const payload = JSON.stringify({
    aps: {
      alert: { title: item.title, ...(body ? { body } : {}) },
      sound: "default",
      "thread-id": item.tag ?? item.channel ?? "general",
      ...(item.urgent ? { "interruption-level": "time-sensitive" } : {}),
    },
    link: item.link ?? "",
    channel: item.channel ?? "general",
  });

  const { status, text } = await new Promise<{ status: number; text: string }>((resolve, reject) => {
    const req = session.request({
      ":method": "POST",
      ":path": `/3/device/${token}`,
      authorization: `bearer ${bearer}`,
      "apns-topic": process.env.APNS_BUNDLE_ID || APP_ID,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-expiration": String(item.urgent ? Math.floor(Date.now() / 1000) + 60 : 0),
      ...(item.tag ? { "apns-collapse-id": item.tag.slice(0, 64) } : {}),
    });
    let status = 0;
    let text = "";
    req.setEncoding("utf8");
    req.on("response", (h) => (status = Number(h[":status"])));
    req.on("data", (chunk) => (text += chunk));
    req.on("end", () => resolve({ status, text }));
    req.on("error", reject);
    req.setTimeout(10_000, () => req.close());
    req.end(payload);
  });

  if (status === 200) return false;
  if (status === 410 || /BadDeviceToken|Unregistered|DeviceTokenNotForTopic/.test(text)) return true;
  throw new Error(`APNs ${status}: ${text}`);
}

async function pool<T>(items: T[], size: number, work: (item: T) => Promise<void>) {
  let next = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) await work(items[next++]);
  });
  await Promise.all(workers);
}

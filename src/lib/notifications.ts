import "server-only";

import { type NotificationType, Role, type User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { pushConfigured, queuePush } from "@/lib/push";
import { PORTAL_BASE } from "@/lib/roles";

type NotificationInput = { type: NotificationType; title: string; body?: string; link?: string };
type NotificationRow = NotificationInput & { userId: string; dedupeKey?: string };

/**
 * Placeholder for the recipient's own portal root in a notification link, so one
 * notification can be sent to roles that read it in different portals. For example
 * `{portal}/appointments` becomes `/admin/appointments` for an admin and
 * `/staff/appointments` for a receptionist.
 */
export const PORTAL_TOKEN = "{portal}";

/** Also sends each new notification to the recipient's phone, if they use the mobile app. */
function pushRows(rows: NotificationRow[]) {
  queuePush(rows.map((r) => ({ userId: r.userId, title: r.title, body: r.body, link: r.link })));
}

/**
 * Of rows about to be created with `skipDuplicates`, the ones that don't exist yet, so only those are
 * pushed: alerts like low stock are re-sent on every trigger and mustn't buzz phones each time.
 */
export async function newRowsOnly<T extends { dedupeKey?: string }>(rows: T[]): Promise<T[]> {
  if (!pushConfigured() || rows.length === 0) return [];
  const keys = rows.map((r) => r.dedupeKey).filter((k): k is string => !!k);
  const existing = await prisma.notification.findMany({ where: { dedupeKey: { in: keys } }, select: { dedupeKey: true } });
  const seen = new Set(existing.map((e) => e.dedupeKey));
  return rows.filter((r) => !r.dedupeKey || !seen.has(r.dedupeKey));
}

/** Sends a notification to specific users, skipping `exceptUserId` (usually whoever triggered it). */
export async function notifyUsers(userIds: (string | null | undefined)[], n: NotificationInput, exceptUserId?: string) {
  const ids = [...new Set(userIds.filter((id): id is string => !!id && id !== exceptUserId))];
  if (ids.length === 0) return;

  let rows: NotificationRow[];
  if (!n.link?.includes(PORTAL_TOKEN)) {
    rows = ids.map((userId) => ({ userId, ...n }));
  } else {
    const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, role: true } });
    rows = users.map((u) => ({ ...n, userId: u.id, link: n.link!.split(PORTAL_TOKEN).join(PORTAL_BASE[u.role] ?? "") }));
  }
  await prisma.notification.createMany({ data: rows });
  pushRows(rows);
}

/** Sends a notification to every active user with one of the given roles. */
export async function notifyRoles(roles: Role[], n: NotificationInput, exceptUserId?: string) {
  const users = await prisma.user.findMany({ where: { role: { in: roles }, isActive: true }, select: { id: true } });
  await notifyUsers(
    users.map((u) => u.id),
    n,
    exceptUserId
  );
}

/** Like `notifyUsers`, but sends each person the notification at most once per `key`. Returns how many were new. */
export async function notifyUsersOnce(userIds: (string | null | undefined)[], n: NotificationInput, key: string): Promise<number> {
  const ids = [...new Set(userIds.filter((id): id is string => !!id))];
  if (ids.length === 0) return 0;
  const users = await prisma.user.findMany({ where: { id: { in: ids }, isActive: true }, select: { id: true, role: true } });
  const rows: NotificationRow[] = users.map((u) => ({
    ...n,
    userId: u.id,
    link: n.link?.split(PORTAL_TOKEN).join(PORTAL_BASE[u.role] ?? ""),
    dedupeKey: `${key}:${u.id}`,
  }));
  const fresh = await newRowsOnly(rows);
  const { count } = await prisma.notification.createMany({ data: rows, skipDuplicates: true });
  pushRows(fresh);
  return count;
}

/**
 * Like `notifyRoles`, but sends each person the notification at most once per `key`.
 * Used for alerts that would otherwise repeat on every trigger, such as low stock.
 */
export async function notifyRolesOnce(roles: Role[], n: NotificationInput, key: string) {
  const users = await prisma.user.findMany({
    where: { role: { in: roles }, isActive: true },
    select: { id: true, role: true },
  });
  if (users.length === 0) return;

  const rows: NotificationRow[] = users.map((u) => ({
    ...n,
    userId: u.id,
    link: n.link?.split(PORTAL_TOKEN).join(PORTAL_BASE[u.role] ?? ""),
    // The key is unique across all notifications, so it has to include the recipient.
    dedupeKey: `${key}:${u.id}`,
  }));
  const fresh = await newRowsOnly(rows);
  await prisma.notification.createMany({ data: rows, skipDuplicates: true });
  pushRows(fresh);
}

const REMINDER_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Creates "appointment starting soon" reminders for a doctor's confirmed appointments
 * in the next 24 hours. Idempotent thanks to the unique dedupe key. These are made while the
 * doctor is already looking at the portal, so they aren't pushed.
 */
export async function ensureReminders(user: User) {
  if (user.role !== Role.DOCTOR) return;
  const now = new Date();

  const soon = await prisma.appointment.findMany({
    where: {
      doctorId: user.id,
      status: "CONFIRMED",
      startsAt: { gte: now, lte: new Date(now.getTime() + REMINDER_WINDOW_MS) },
    },
    include: { patient: { select: { firstName: true, lastName: true } } },
  });
  if (soon.length === 0) return;

  await prisma.notification.createMany({
    data: soon.map((a) => ({
      userId: user.id,
      type: "APPOINTMENT_REMINDER" as const,
      title: "Upcoming appointment",
      body: `${a.patient.firstName} ${a.patient.lastName} · ${a.title}`,
      link: `/doctor/appointments/${a.id}`,
      dedupeKey: `reminder:${a.id}:${user.id}`,
    })),
    skipDuplicates: true,
  });
}

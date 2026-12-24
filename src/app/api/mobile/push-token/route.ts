import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { authorize } from "@/lib/auth";
import { PUSH_DEVICE_COOKIE } from "@/lib/push-device";

const ONE_YEAR = 60 * 60 * 24 * 365;

/**
 * POST /api/mobile/push-token { token, platform: "android" | "ios" }
 * Called by the mobile app after sign-in: this phone now receives the signed-in user's pushes.
 * The token is also kept in a cookie so signing out can stop them (see destroySession).
 */
export async function POST(req: NextRequest) {
  const user = await authorize();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const data = await req.json().catch(() => null);
  const token = typeof data?.token === "string" ? data.token.trim() : "";
  const platform = data?.platform === "ios" ? "IOS" : data?.platform === "android" ? "ANDROID" : null;
  if (!token || token.length > 4096 || !platform) return NextResponse.json({ error: "A device token and platform are required." }, { status: 400 });

  await prisma.pushDevice.upsert({
    where: { token },
    create: { token, platform, userId: user.id },
    update: { platform, userId: user.id, lastSeenAt: new Date() },
  });

  (await cookies()).set(PUSH_DEVICE_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ONE_YEAR,
  });
  return NextResponse.json({ ok: true });
}

/** DELETE /api/mobile/push-token: the person turned notifications off on this phone. */
export async function DELETE() {
  const jar = await cookies();
  const token = jar.get(PUSH_DEVICE_COOKIE)?.value;
  if (token) await prisma.pushDevice.deleteMany({ where: { token } });
  jar.delete(PUSH_DEVICE_COOKIE);
  return NextResponse.json({ ok: true });
}

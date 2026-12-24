import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "@fortawesome/fontawesome-free/css/all.min.css";
import "./globals.css";
import LocaleProvider from "@/components/i18n/LocaleProvider";
import NativeBridge from "@/components/mobile/NativeBridge";
import { getLocale } from "@/lib/i18n/server";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: "Mi Dokta Admin",
  description: "Mi Dokta hospital administration dashboard",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale}>
      <body className={inter.className}>
        <LocaleProvider locale={locale}>{children}</LocaleProvider>
        <NativeBridge pushAndroid={!!process.env.FCM_SERVICE_ACCOUNT} pushIos={!!(process.env.APNS_KEY_ID && process.env.APNS_TEAM_ID && process.env.APNS_PRIVATE_KEY)} />
      </body>
    </html>
  );
}

import { redirect } from "next/navigation";
import { PORTAL_HOME, getSessionUser } from "@/lib/auth";
import Logo from "@/components/Logo";
import { DEFAULT_COUNTRY } from "@/lib/sms/phone";
import LanguageSwitcher from "@/components/i18n/LanguageSwitcher";
import { prisma } from "@/lib/prisma";
import SignupForm from "./SignupForm";

export const dynamic = "force-dynamic";

export default async function SignupPage() {
  const user = await getSessionUser();
  const home = user && PORTAL_HOME[user.role];
  if (home) redirect(home);

  // Hospital Registration staff choose the hospital they work at.
  const hospitals = await prisma.hospital.findMany({ where: { isActive: true }, select: { id: true, name: true, city: true }, orderBy: { name: "asc" } });

  return (
    <main className="login-page">
      <div className="login-lang">
        <LanguageSwitcher />
      </div>
      <div className="card login-card">
        <div className="login-brand">
          <Logo stacked tagline />
        </div>
        <SignupForm defaultCountry={DEFAULT_COUNTRY} hospitals={hospitals} />
      </div>
    </main>
  );
}

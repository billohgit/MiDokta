import Link from "next/link";
import { notFound } from "next/navigation";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import StaffView, { type StaffRow } from "@/components/staff/StaffView";

export const dynamic = "force-dynamic";

/** One hospital's Hospital Registration staff: the people who register patients, book visits and take payments there. */
export default async function AdminHospitalPage({ params }: { params: Promise<{ id: string }> }) {
  const [me, { id }] = await Promise.all([requireUser(Role.ADMIN), params]);

  const hospital = await prisma.hospital.findUnique({ where: { id }, select: { id: true, name: true, city: true } });
  if (!hospital) notFound();

  const staff = await prisma.user.findMany({
    where: { role: Role.RECEPTIONIST, hospitalId: hospital.id },
    orderBy: [{ isActive: "desc" }, { firstName: "asc" }],
    include: { hospital: { select: { id: true, name: true } } },
  });

  const rows: StaffRow[] = staff.map((s) => ({
    id: s.id,
    firstName: s.firstName,
    lastName: s.lastName,
    email: s.email,
    phone: s.phone,
    smsOptIn: s.smsOptIn,
    avatarUrl: s.avatarUrl,
    gender: s.gender,
    role: "RECEPTIONIST",
    isActive: s.isActive,
    hospital: s.hospital,
  }));

  return (
    <>
      <Link href="/admin/hospitals" className="back-link">
        <i className="fa-solid fa-arrow-left" /> Hospitals
      </Link>
      <StaffView
        staff={rows}
        hospitals={[{ id: hospital.id, name: hospital.name }]}
        currentUserId={me.id}
        roles={["RECEPTIONIST"]}
        hospital={{ id: hospital.id, name: hospital.name }}
        heading={`${hospital.name}: Hospital Registration`}
        subheading="They register patients, book visits and take payments, and see only this hospital's patients, appointments and bills."
        addLabel="Add Hospital Registration"
      />
    </>
  );
}

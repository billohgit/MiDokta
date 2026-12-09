import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import StaffView, { type StaffRow } from "@/components/staff/StaffView";

export const dynamic = "force-dynamic";

export default async function AdminStaffPage() {
  const me = await requireUser(Role.ADMIN);

  const [staff, hospitals] = await Promise.all([
    prisma.user.findMany({
      // Hospital Registration staff are managed under each hospital (Admin > Hospitals); any without a
      // hospital stay here until one is chosen, since they see nothing until then.
      where: { OR: [{ role: { in: [Role.ADMIN, Role.NURSE, Role.PHARMACIST] } }, { role: Role.RECEPTIONIST, hospitalId: null }] },
      orderBy: [{ isActive: "desc" }, { firstName: "asc" }],
      include: { hospital: { select: { id: true, name: true } } },
    }),
    prisma.hospital.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const rows: StaffRow[] = staff.map((s) => ({
    id: s.id,
    firstName: s.firstName,
    lastName: s.lastName,
    email: s.email,
    phone: s.phone,
    smsOptIn: s.smsOptIn,
    avatarUrl: s.avatarUrl,
    gender: s.gender,
    role: s.role as StaffRow["role"],
    isActive: s.isActive,
    hospital: s.hospital,
  }));

  const unassigned = rows.some((r) => r.role === "RECEPTIONIST");
  return (
    <>
      {unassigned && (
        <p className="form-error page-error">
          Some Hospital Registration staff have no hospital, so they can&apos;t see any patients or bills. Edit them and choose
          their hospital; they will then move under that hospital.
        </p>
      )}
      <StaffView
        staff={rows}
        hospitals={hospitals}
        currentUserId={me.id}
        roles={unassigned ? ["ADMIN", "NURSE", "PHARMACIST", "RECEPTIONIST"] : undefined}
      />
    </>
  );
}

import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { visibleAppointmentsWhere, visibleInvoicesWhere, visiblePatientsWhere } from "@/lib/patient-access";
import { upcomingEvents } from "@/lib/appointments";
import { formatMoney } from "@/lib/money";
import { lowStockCount } from "@/lib/stock";
import { medicationScope, prescriptionScope } from "@/lib/my-pharmacy";
import { STAFF_PORTAL_ROLES } from "@/lib/roles";
import StatCard from "@/components/StatCard";
import Calendar from "@/components/Calendar";
import UpcomingEvents from "@/components/UpcomingEvents";

export const dynamic = "force-dynamic";

export default async function StaffDashboardPage() {
  const staff = await requireUser(...STAFF_PORTAL_ROLES);

  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const today = { startsAt: { gte: dayStart, lt: dayEnd } };

  // Hospital Registration counts its own hospital's work only.
  const appts = visibleAppointmentsWhere(staff) ?? {};
  const bills = visibleInvoicesWhere(staff) ?? {};
  const [todayCount, pending, patients, upcoming] = await Promise.all([
    prisma.appointment.count({ where: { AND: [appts, { ...today, status: { in: ["CONFIRMED", "COMPLETED"] } }] } }),
    prisma.appointment.count({ where: { AND: [appts, { status: "PENDING" }] } }),
    prisma.user.count({ where: { ...(visiblePatientsWhere(staff) ?? { role: Role.PATIENT }), isActive: true } }),
    upcomingEvents(appts),
  ]);

  const stats: { label: string; value: number | string; icon: string }[] = [
    { label: "Today", value: todayCount, icon: "fa-calendar-day" },
    { label: "Patients", value: patients, icon: "fa-bed-pulse" },
  ];

  if (staff.role === Role.RECEPTIONIST) {
    const [unpaid, collectedToday] = await Promise.all([
      prisma.invoice.aggregate({ where: { AND: [bills, { status: { in: ["UNPAID", "PARTIAL"] } }] }, _sum: { total: true, amountPaid: true } }),
      prisma.payment.aggregate({ where: { paidAt: { gte: dayStart }, invoice: bills }, _sum: { amount: true } }),
    ]);
    const outstanding = Number(unpaid._sum.total ?? 0) - Number(unpaid._sum.amountPaid ?? 0);

    stats.splice(
      1,
      0,
      { label: "Requests", value: pending, icon: "fa-inbox" },
      { label: "Outstanding", value: formatMoney(outstanding), icon: "fa-file-invoice-dollar" },
      { label: "Collected Today", value: formatMoney(Number(collectedToday._sum.amount ?? 0)), icon: "fa-sack-dollar" }
    );
  } else if (staff.role === Role.PHARMACIST) {
    const [rxScope, stockScope] = await Promise.all([prescriptionScope(staff), medicationScope(staff)]);
    const [toDispense, dispensedToday, lowStock] = await Promise.all([
      prisma.prescription.count({ where: { AND: [rxScope, { dispensedAt: null }] } }),
      prisma.prescription.count({ where: { AND: [rxScope, { dispensedAt: { gte: dayStart } }] } }),
      lowStockCount(stockScope),
    ]);
    stats.splice(
      1,
      0,
      { label: "To Dispense", value: toDispense, icon: "fa-pills" },
      { label: "Dispensed Today", value: dispensedToday, icon: "fa-check-double" },
      { label: "Needs Reordering", value: lowStock, icon: "fa-triangle-exclamation" }
    );
  } else {
    const [upcomingCount, doctors] = await Promise.all([
      prisma.appointment.count({ where: { status: "CONFIRMED", startsAt: { gte: now } } }),
      prisma.user.count({ where: { role: Role.DOCTOR, isActive: true } }),
    ]);
    stats.splice(
      1,
      0,
      { label: "Upcoming", value: upcomingCount, icon: "fa-calendar-check" },
      { label: "Doctors", value: doctors, icon: "fa-user-doctor" }
    );
  }

  // Hospital Registration works for one hospital; without one it sees nothing yet.
  const hospital = staff.role === Role.RECEPTIONIST && staff.hospitalId
    ? await prisma.hospital.findUnique({ where: { id: staff.hospitalId }, select: { name: true } })
    : null;

  return (
    <>
      {staff.role === Role.RECEPTIONIST &&
        (hospital ? (
          <p className="section-sub">
            <i className="fa-solid fa-hospital" /> Hospital Registration at <strong>{hospital.name}</strong>
          </p>
        ) : (
          <p className="form-error page-error">
            You are not linked to a hospital yet, so no patients, appointments or bills are shown. Ask an admin to choose your hospital.
          </p>
        ))}
      <section className="stats">
        {stats.map((s) => (
          <StatCard key={s.label} {...s} />
        ))}
      </section>

      <section className="bottom">
        <Calendar />
        <UpcomingEvents events={upcoming} />
      </section>
    </>
  );
}

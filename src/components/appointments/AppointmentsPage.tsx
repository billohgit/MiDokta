import { Role, type User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { personSelect } from "@/lib/people";
import { toAppointmentRows } from "@/lib/appointments";
import AppointmentsView from "./AppointmentsView";
import { scopedHospital, visibleAppointmentsWhere } from "@/lib/patient-access";

type Viewer = Pick<User, "role" | "hospitalId">;

/**
 * Appointments, shared by the admin and Hospital Registration portals. Hospital Registration sees
 * only its hospital's appointments and books with its hospital's doctors; any patient can be
 * booked, since someone walking in may have signed up elsewhere.
 */
export default async function AppointmentsPage({ basePath, viewer }: { basePath: string; viewer?: Viewer }) {
  const hospitalId = viewer && scopedHospital(viewer);
  const [appointments, patients, doctors] = await Promise.all([
    prisma.appointment.findMany({
      where: (viewer && visibleAppointmentsWhere(viewer)) ?? {},
      orderBy: { startsAt: "asc" },
      include: { patient: { select: personSelect }, doctor: { select: personSelect } },
    }),
    prisma.user.findMany({ where: { role: Role.PATIENT, isActive: true }, select: personSelect, orderBy: { firstName: "asc" } }),
    prisma.user.findMany({
      where: { role: Role.DOCTOR, isActive: true, ...(hospitalId ? { hospitalId } : {}) },
      select: personSelect,
      orderBy: { firstName: "asc" },
    }),
  ]);

  return (
    <AppointmentsView
      appointments={toAppointmentRows(appointments)}
      patients={patients}
      doctors={doctors}
      basePath={basePath}
    />
  );
}

import "server-only";
import { type AppointmentStatus, type Prisma, Role, type User } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Which patients doctors and pharmacists may see. Admins, nurses and the front desk work across the
 * whole clinic and are not limited here.
 *
 * - A doctor sees the patients they have consulted (a completed visit) and those who have booked
 *   with them (a visit waiting for an answer or confirmed). A visit that was declined or cancelled
 *   before it happened does not count.
 * - A pharmacist sees the patients who have bought medicine from them: a paid order from their
 *   pharmacy, or a clinic prescription they dispensed.
 */
export const DOCTOR_VISIBLE_STATUSES: AppointmentStatus[] = ["PENDING", "CONFIRMED", "COMPLETED"];

export const doctorPatientsWhere = (doctorId: string): Prisma.UserWhereInput => ({
  role: Role.PATIENT,
  patientAppointments: { some: { doctorId, status: { in: DOCTOR_VISIBLE_STATUSES } } },
});

export const pharmacistPatientsWhere = (pharmacistId: string): Prisma.UserWhereInput => ({
  role: Role.PATIENT,
  OR: [
    { pharmacyOrders: { some: { pharmacy: { ownerId: pharmacistId }, paidAt: { not: null } } } },
    { patientRecords: { some: { prescriptions: { some: { dispensedById: pharmacistId } } } } },
  ],
});

/** The patients `user` may see, as a filter; null when their role sees every patient. */
export function visiblePatientsWhere(user: Pick<User, "id" | "role">): Prisma.UserWhereInput | null {
  if (user.role === Role.DOCTOR) return doctorPatientsWhere(user.id);
  if (user.role === Role.PHARMACIST) return pharmacistPatientsWhere(user.id);
  return null;
}

/** Whether `user` may see this patient. */
export async function canSeePatient(user: Pick<User, "id" | "role">, patientId: string) {
  const where = visiblePatientsWhere(user);
  if (!where) return true;
  return (await prisma.user.count({ where: { AND: [where, { id: patientId }] } })) > 0;
}

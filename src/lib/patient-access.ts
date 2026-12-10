import "server-only";
import {
  type AppointmentStatus,
  type Prisma,
  Role,
  type User,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Which patients doctors, pharmacists and Hospital Registration staff may see. Admins and nurses work
 * across the whole clinic and are not limited here.
 *
 * - A doctor sees the patients they have consulted (a completed visit) and those who have booked
 *   with them (a visit waiting for an answer or confirmed). A visit that was declined or cancelled
 *   before it happened does not count.
 * - A pharmacist sees the patients who have bought medicine from them (a paid order from their
 *   pharmacy, or a clinic prescription they dispensed) and those a doctor sent prescriptions to
 *   their pharmacy for.
 */
export const DOCTOR_VISIBLE_STATUSES: AppointmentStatus[] = [
  "PENDING",
  "CONFIRMED",
  "COMPLETED",
];

export const doctorPatientsWhere = (
  doctorId: string,
): Prisma.UserWhereInput => ({
  role: Role.PATIENT,
  patientAppointments: {
    some: { doctorId, status: { in: DOCTOR_VISIBLE_STATUSES } },
  },
});

export const pharmacistPatientsWhere = (
  pharmacistId: string,
): Prisma.UserWhereInput => ({
  role: Role.PATIENT,
  OR: [
    {
      pharmacyOrders: {
        some: { pharmacy: { ownerId: pharmacistId }, paidAt: { not: null } },
      },
    },
    {
      patientRecords: {
        some: { prescriptions: { some: { dispensedById: pharmacistId } } },
      },
    },
    {
      patientRecords: {
        some: { pharmacy: { ownerId: pharmacistId }, prescriptions: { some: {} } },
      },
    },
  ],
});

// ---- Hospital Registration (role RECEPTIONIST) --------------------------------------------------
//
// Hospital Registration staff work for one hospital and see only its work. Without a hospital they
// see nothing until an admin assigns one. `NO_HOSPITAL` matches no rows.

const NO_HOSPITAL = "__none__";

/** The hospital whose work `user` is limited to; undefined when their role isn't limited this way. */
export function scopedHospital(
  user: Pick<User, "role" | "hospitalId">,
): string | undefined {
  return user.role === Role.RECEPTIONIST
    ? (user.hospitalId ?? NO_HOSPITAL)
    : undefined;
}

/** The hospital's appointments (booked at it, or with one of its doctors), plus requests no one has picked up yet. */
export const hospitalAppointmentsWhere = (
  hospitalId: string,
): Prisma.AppointmentWhereInput =>
  hospitalId === NO_HOSPITAL
    ? { id: NO_HOSPITAL }
    : {
        OR: [
          { hospitalId },
          { doctor: { hospitalId } },
          { doctorId: null, hospitalId: null, status: "PENDING" },
        ],
      };

/** The hospital's bills: raised at it, or for one of its visits. Pharmacy orders belong to pharmacies, not hospitals. */
export const hospitalInvoicesWhere = (
  hospitalId: string,
): Prisma.InvoiceWhereInput => ({
  OR: [
    { hospitalId },
    {
      appointment: { is: { OR: [{ hospitalId }, { doctor: { hospitalId } }] } },
    },
  ],
});

/** Patients registered at the hospital, booked there, or billed there. */
export const hospitalPatientsWhere = (
  hospitalId: string,
): Prisma.UserWhereInput => ({
  role: Role.PATIENT,
  OR: [
    { hospitalId },
    {
      patientAppointments: {
        some: { OR: [{ hospitalId }, { doctor: { hospitalId } }] },
      },
    },
    { invoices: { some: hospitalInvoicesWhere(hospitalId) } },
  ],
});

/** Appointments `user` may see, as a filter; null when they see all of them. */
export function visibleAppointmentsWhere(
  user: Pick<User, "role" | "hospitalId">,
): Prisma.AppointmentWhereInput | null {
  const h = scopedHospital(user);
  return h ? hospitalAppointmentsWhere(h) : null;
}

/** Bills `user` may see, as a filter; null when they see all of them. */
export function visibleInvoicesWhere(
  user: Pick<User, "role" | "hospitalId">,
): Prisma.InvoiceWhereInput | null {
  const h = scopedHospital(user);
  return h ? hospitalInvoicesWhere(h) : null;
}

/** The patients `user` may see, as a filter; null when their role sees every patient. */
export function visiblePatientsWhere(
  user: Pick<User, "id" | "role" | "hospitalId">,
): Prisma.UserWhereInput | null {
  if (user.role === Role.DOCTOR) return doctorPatientsWhere(user.id);
  if (user.role === Role.PHARMACIST) return pharmacistPatientsWhere(user.id);
  const h = scopedHospital(user);
  if (h) return hospitalPatientsWhere(h);
  return null;
}

/** Whether `user` may see this appointment. */
export async function canSeeAppointment(
  user: Pick<User, "role" | "hospitalId">,
  appointmentId: string,
) {
  const where = visibleAppointmentsWhere(user);
  if (!where) return true;
  return (
    (await prisma.appointment.count({
      where: { AND: [where, { id: appointmentId }] },
    })) > 0
  );
}

/** Whether `user` may see this bill. */
export async function canSeeInvoice(
  user: Pick<User, "role" | "hospitalId">,
  invoiceId: string,
) {
  const where = visibleInvoicesWhere(user);
  if (!where) return true;
  return (
    (await prisma.invoice.count({
      where: { AND: [where, { id: invoiceId }] },
    })) > 0
  );
}

/** Whether `user` may see this patient. */
export async function canSeePatient(
  user: Pick<User, "id" | "role" | "hospitalId">,
  patientId: string,
) {
  const where = visiblePatientsWhere(user);
  if (!where) return true;
  return (
    (await prisma.user.count({ where: { AND: [where, { id: patientId }] } })) >
    0
  );
}

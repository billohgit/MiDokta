import "server-only";
import { type Prisma, Role, type User } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Each pharmacist works for their own pharmacy: its stock, and the prescriptions doctors sent to
 * it. A pharmacy that has just registered starts with no stock and no prescriptions.
 *
 * Returns the pharmacy id `user` is limited to; null for a pharmacist who hasn't set up their
 * pharmacy yet (they see nothing); undefined for admins, who see every pharmacy's.
 */
export async function scopedPharmacy(user: Pick<User, "id" | "role">): Promise<string | null | undefined> {
  if (user.role !== Role.PHARMACIST) return undefined;
  const pharmacy = await prisma.pharmacy.findUnique({ where: { ownerId: user.id }, select: { id: true } });
  return pharmacy?.id ?? null;
}

/** Matches no rows: for a pharmacist without a pharmacy. */
const NONE = "__none__";

/** Stock items `user` may see and change. */
export async function medicationScope(user: Pick<User, "id" | "role">): Promise<Prisma.MedicationWhereInput> {
  const p = await scopedPharmacy(user);
  return p === undefined ? {} : { pharmacyId: p ?? NONE };
}

/** Prescriptions `user` may see: those a doctor sent to their pharmacy. */
export async function prescriptionScope(user: Pick<User, "id" | "role">): Promise<Prisma.PrescriptionWhereInput> {
  const p = await scopedPharmacy(user);
  return p === undefined ? {} : { record: { pharmacyId: p ?? NONE } };
}

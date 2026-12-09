/**
 * Who can do what, in one place.
 *
 * Roles are written as string literals rather than imported from `@prisma/client`
 * as values, so client components can import this without pulling Prisma into the
 * browser bundle.
 */

import type { ClinicianTitle, Role } from "@prisma/client";

/** Nurses, pharmacists and receptionists share one portal; the pages they see differ by role. */
export const STAFF_PORTAL_ROLES: Role[] = ["NURSE", "PHARMACIST", "RECEPTIONIST"];

/** Every role with a portal to sign in to. Patients sign in with a texted code or their email and password. */
export const PORTAL_ROLES: Role[] = ["ADMIN", "DOCTOR", ...STAFF_PORTAL_ROLES, "PATIENT"];

/** Roles that place and answer video calls with each other (doctors and their patients). */
export const CALL_ROLES: Role[] = ["DOCTOR", "PATIENT"];

/** Roles people may pick when creating their own account. Admins are only made by other admins. */
export const SIGNUP_ROLES = ["PATIENT", "DOCTOR", "NURSE", "PHARMACIST", "RECEPTIONIST"] as const satisfies readonly Role[];

/**
 * What people pick from at sign-up. Physicians and Community Health Officers (CHOs) work like
 * doctors, so they get the DOCTOR role with their own title (src/lib/clinician.ts).
 */
export const SIGNUP_CHOICES = ["PATIENT", "DOCTOR", "PHYSICIAN", "CHO", "NURSE", "PHARMACIST", "RECEPTIONIST"] as const;
export type SignupChoice = (typeof SIGNUP_CHOICES)[number];

/** The role and clinician title a sign-up choice stands for. */
export function signupRole(choice: SignupChoice): { role: (typeof SIGNUP_ROLES)[number]; clinicianTitle: ClinicianTitle | null } {
  if (choice === "PHYSICIAN" || choice === "CHO") return { role: "DOCTOR", clinicianTitle: choice };
  return { role: choice, clinicianTitle: choice === "DOCTOR" ? "DOCTOR" : null };
}

/**
 * What each role is called on screen. RECEPTIONIST is shown as "Hospital Registration": the person
 * at a hospital who registers patients, books visits and takes payments.
 */
export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Admin",
  DOCTOR: "Doctor",
  NURSE: "Nurse",
  PHARMACIST: "Pharmacist",
  RECEPTIONIST: "Hospital Registration",
  PATIENT: "Patient",
};

/** For headings and tabs: "Nurses", "Hospital Registration staff". */
export const ROLE_LABEL_PLURAL: Record<Role, string> = {
  ADMIN: "Admins",
  DOCTOR: "Doctors",
  NURSE: "Nurses",
  PHARMACIST: "Pharmacists",
  RECEPTIONIST: "Hospital Registration staff",
  PATIENT: "Patients",
};

/** Hospital Registration staff work for one hospital; they choose it at sign-up and admins manage them under Hospitals. */
export const HOSPITAL_BOUND_ROLES: Role[] = ["RECEPTIONIST"];

/** Runs the front desk: scheduling, registering patients, invoicing and taking payments. */
export const FRONT_DESK_ROLES: Role[] = ["ADMIN", "RECEPTIONIST"];

/** May read patient medical records. */
export const CLINICAL_ROLES: Role[] = ["ADMIN", "DOCTOR", "NURSE", "PHARMACIST"];

/** The portal root for each role that has one, e.g. "/admin". */
export const PORTAL_BASE: Partial<Record<Role, string>> = {
  ADMIN: "/admin",
  DOCTOR: "/doctor",
  NURSE: "/staff",
  PHARMACIST: "/staff",
  RECEPTIONIST: "/staff",
  PATIENT: "/patient",
};

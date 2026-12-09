/**
 * How clinicians are named. Doctors, physicians and Community Health Officers (CHOs) all use the
 * doctor portal; a CHO is not a "Dr.", so every name goes through here.
 *
 * Client-safe: types only from Prisma, no runtime import.
 */
import type { ClinicianTitle } from "@prisma/client";

/** The titles a clinician can hold, in the order they are offered. */
export const CLINICIAN_TITLES = ["DOCTOR", "PHYSICIAN", "CHO"] as const satisfies readonly ClinicianTitle[];

export const TITLE_LABEL: Record<ClinicianTitle, string> = {
  DOCTOR: "Doctor",
  PHYSICIAN: "Physician",
  CHO: "Community Health Officer (CHO)",
};

/** Short form, for tight spaces such as table cells and badges. */
export const TITLE_SHORT: Record<ClinicianTitle, string> = { DOCTOR: "Doctor", PHYSICIAN: "Physician", CHO: "CHO" };

export const isClinicianTitle = (v: unknown): v is ClinicianTitle => CLINICIAN_TITLES.includes(v as ClinicianTitle);

/** `clinicianTitle` is required, so a query that forgets to load it fails to compile instead of calling a CHO "Dr.". */
export type Clinician = { firstName: string; lastName: string | null; clinicianTitle: ClinicianTitle | null };

/** "Dr." for doctors and physicians, "CHO" for Community Health Officers. */
export const honorific = (c: Pick<Clinician, "clinicianTitle">) => (c.clinicianTitle === "CHO" ? "CHO" : "Dr.");

/** "Dr. Sarah Kamara" / "CHO Musa Sesay". */
export const clinicianName = (c: Clinician) => `${honorific(c)} ${c.firstName} ${c.lastName ?? ""}`.trim();

/** "Dr. Kamara" / "CHO Sesay". */
export const clinicianShort = (c: Clinician) => `${honorific(c)} ${c.lastName || c.firstName}`;

/** "Physician" etc.; a clinician with no title set is a doctor. */
export const titleLabel = (c: Pick<Clinician, "clinicianTitle">) => TITLE_LABEL[c.clinicianTitle ?? "DOCTOR"];
export const titleShort = (c: Pick<Clinician, "clinicianTitle">) => TITLE_SHORT[c.clinicianTitle ?? "DOCTOR"];

/** Anyone's display name: clinicians get their honorific, everyone else just their name. */
export const personName = (u: Clinician & { role: string }) =>
  u.role === "DOCTOR" ? clinicianName(u) : `${u.firstName} ${u.lastName ?? ""}`.trim();

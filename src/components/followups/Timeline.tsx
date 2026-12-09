import type { CareEvent, ClinicianTitle } from "@prisma/client";
import { formatDate, formatTime } from "@/components/appointments/shared";
import { personName } from "@/lib/clinician";

type Event = CareEvent & { actor: { firstName: string; lastName: string; role: string; clinicianTitle: ClinicianTitle | null } | null };

const ICON: Record<string, string> = {
  STATUS: "fa-circle-check",
  NOTE: "fa-note-sticky",
  CONTACT: "fa-phone",
  SMS: "fa-comment-sms",
  ALERT: "fa-clock",
};

/** The documented history of a test or referral: every step, note, contact and alert. */
export default function Timeline({ events }: { events: Event[] }) {
  if (events.length === 0) return null;
  return (
    <section className="card my-invoice">
      <h3 className="details-subhead">Timeline</h3>
      <ol className="care-timeline">
        {events.map((e) => (
          <li key={e.id} className={`care-event care-${e.kind.toLowerCase()}`}>
            <i className={`fa-solid ${ICON[e.kind] ?? "fa-circle"}`} />
            <div>
              <p>{e.text}</p>
              <span className="section-sub">
                {formatDate(e.createdAt.toISOString())}, {formatTime(e.createdAt.toISOString())}
                {e.actor ? ` · ${personName(e.actor)}` : e.kind === "ALERT" ? " · automatic alert" : ""}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

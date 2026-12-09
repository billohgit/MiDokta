import type { User } from "@prisma/client";
import Avatar from "@/components/appointments/Avatar";
import CallButton from "@/components/calls/CallButton";
import MessageButton from "./MessageButton";
import { clinicianName, titleShort } from "@/lib/clinician";

/** The patient's doctors with Message and Call. Server component. */
export default function DoctorList({ doctors, canCall }: { doctors: User[]; canCall: boolean }) {
  if (doctors.length === 0) {
    return <p className="events-empty">Your doctors appear here after your first appointment.</p>;
  }
  return (
    <ul className="call-contacts">
      {doctors.map((d) => {
        const name = clinicianName(d);
        return (
          <li key={d.id}>
            <Avatar person={d} size={42} />
            <span className="call-contact-name">
              <strong>{name}</strong>
              <small>{[titleShort(d), d.specialty].filter(Boolean).join(" · ")}</small>
            </span>
            <span className="row-actions">
              <MessageButton userId={d.id} basePath="/patient" />
              {canCall && <CallButton calleeId={d.id} name={name} basePath="/patient" label="Call" />}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

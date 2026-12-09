"use client";

import Link from "next/link";
import { type FormEvent, startTransition, useActionState, useState } from "react";
import { type SignupState, signup } from "@/app/actions/auth";
import { SIGNUP_CHOICES } from "@/lib/roles";
import ImageCapture from "@/components/ui/ImageCapture";
import { useDictionary } from "@/components/i18n/LocaleProvider";
import { CONDITIONS } from "@/lib/conditions";

// One box takes an email or a phone number, so no country picker: local numbers are Sierra Leone's.
type Hospital = { id: string; name: string; city: string | null };

export default function SignupForm({ hospitals }: { defaultCountry: string; hospitals: Hospital[] }) {
  const [state, action, pending] = useActionState<SignupState, FormData>(signup, {
    error: null,
    done: false,
    values: { firstName: "", lastName: "", identifier: "", role: "", mainIllness: "", hospitalId: "" },
  });
  const v = state.values;
  const [role, setRole] = useState(v.role);
  const [photo, setPhoto] = useState<File | null>(null);
  const [idCard, setIdCard] = useState<File | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const d = useDictionary();
  const isPatient = role === "PATIENT";

  // Submitted by hand rather than through <form action>: React resets a form after an action,
  // which would wipe the typed fields and the captured images whenever validation fails.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Patients need neither: no ID check or approval for them. Doctors and staff need both.
    if (!isPatient && (!photo || !idCard)) return setMissing(!photo ? d.signup.addPhoto : d.signup.addIdCard);
    setMissing(null);
    const formData = new FormData(e.currentTarget);
    if (photo) formData.set("photo", photo);
    if (idCard && !isPatient) formData.set("idCard", idCard);
    startTransition(() => action(formData));
  };

  if (state.done) {
    return (
      <>
        <h1>{d.signup.doneTitle}</h1>
        <p className="login-sub">
          {d.signup.doneBody(v.firstName)}{" "}
          {d.signup.doneOther(v.identifier)}
        </p>
        <Link href="/login" className="btn btn-primary login-btn">
          {d.signup.backToSignIn}
        </Link>
      </>
    );
  }

  const error = missing ?? state.error;

  return (
    <>
      <h1>{d.signup.title}</h1>
      <p className="login-sub">{d.signup.subtitle}</p>
      <form onSubmit={onSubmit} className="login-form">
        <div className="login-row">
          <label className="field">
            <span>{d.signup.firstName}</span>
            <input name="firstName" autoComplete="given-name" defaultValue={v.firstName} required autoFocus />
          </label>
          <label className="field">
            <span>{d.signup.lastName}</span>
            <input name="lastName" autoComplete="family-name" defaultValue={v.lastName} required />
          </label>
        </div>
        <label className="field">
          <span>{d.login.emailOrPhone}</span>
          <input
            name="identifier"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={d.login.emailOrPhonePlaceholder}
            defaultValue={v.identifier}
            required
          />
          <small className="form-note">
            {d.signup.phoneNote} {d.login.emailOrPhoneNote}
          </small>
        </label>
        <label className="field">
          <span>{d.signup.iAmA}</span>
          <select name="role" value={role} onChange={(e) => setRole(e.target.value)} required>
            <option value="" disabled>
              {d.signup.chooseRole}
            </option>
            {SIGNUP_CHOICES.map((r) => (
              <option key={r} value={r}>
                {d.signup.roles[r]}
              </option>
            ))}
          </select>
        </label>
        {role === "RECEPTIONIST" && (
          <label className="field">
            <span>{d.signup.hospital}</span>
            <select name="hospitalId" defaultValue={v.hospitalId} required>
              <option value="" disabled>
                {d.signup.chooseHospital}
              </option>
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.city ? `${h.name}, ${h.city}` : h.name}
                </option>
              ))}
            </select>
            <small className="form-note">{d.signup.hospitalNote}</small>
          </label>
        )}
        {role === "PATIENT" && (
          <label className="field">
            <span>{d.signup.mainIllness}</span>
            <input name="mainIllness" list="common-illnesses" maxLength={120} defaultValue={v.mainIllness} placeholder={d.signup.mainIllnessPlaceholder} />
            <datalist id="common-illnesses">
              {CONDITIONS.map((c) => (
                <option key={c.name} value={c.name} />
              ))}
            </datalist>
            <small className="form-note">{d.signup.mainIllnessNote}</small>
          </label>
        )}
        <ImageCapture
          label={isPatient ? d.signup.photoOptional : d.signup.photo}
          hint={d.signup.photoHint}
          mode="face"
          value={photo}
          onChange={setPhoto}
        />
        {!isPatient && (
          <ImageCapture
            label={d.signup.idCard}
            hint={d.signup.idCardHint}
            mode="card"
            value={idCard}
            onChange={setIdCard}
          />
        )}
        <label className="field">
          <span>{d.login.password}</span>
          <input type="password" name="password" autoComplete="new-password" minLength={8} required />
        </label>
        <label className="field">
          <span>{d.signup.confirmPassword}</span>
          <input type="password" name="confirmPassword" autoComplete="new-password" minLength={8} required />
        </label>
        {!isPatient && (
          <p className="form-note">
            <i className="fa-solid fa-lock" /> {d.signup.idPrivacy}
          </p>
        )}
        <label className="checkbox-line terms-accept">
          <input type="checkbox" name="acceptTerms" required />
          <span>
            {d.signup.agreeTo}{" "}
            <Link href="/terms" target="_blank">
              {d.login.terms}
            </Link>
          </span>
        </label>
        {error && <p className="form-error">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? d.signup.creating : d.signup.create}
        </button>
      </form>
      <p className="login-alt">
        {d.signup.haveAccount} <Link href="/login">{d.signup.signIn}</Link>
      </p>
    </>
  );
}

'use client';

import { useState } from 'react';

import { SIGN_OFF_LABEL, SIGN_OFFS, type SignOff } from '@/lib/dsar/sign-off';

import { inputClass, Label } from './fields';

/**
 * Who approves the disclosure, chosen at the start. A second person unless
 * there is nobody else, in which case the handler says why. The reason is
 * asked for only then, so one cannot be typed against the wrong choice.
 */
export function SignOffField({
  signOff = 'second_person',
  reason = null
}: {
  signOff?: SignOff;
  reason?: string | null;
}) {
  const [chosen, setChosen] = useState<SignOff>(signOff);
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-xs font-medium uppercase tracking-wider text-ink-soft">
        Who approves the disclosure
        <span className="block font-normal normal-case tracking-normal">
          A second person checks a subject access disclosure before it is
          released. Where nobody else can, the handler approves their own, and
          the exemption log says so.
        </span>
      </legend>
      {SIGN_OFFS.map((s) => (
        <label
          key={s}
          className="flex items-start gap-2.5 text-sm"
        >
          <input
            type="radio"
            name="signOff"
            value={s}
            checked={s === chosen}
            onChange={() => setChosen(s)}
            className="mt-1 accent-brand"
          />
          <span>{SIGN_OFF_LABEL[s]}</span>
        </label>
      ))}
      {chosen === 'handler' ? (
        <label className="block space-y-1">
          <Label
            text="Why the handler approves alone"
            hint="For example: nobody else in the organisation can."
          />
          <input
            name="signOffReason"
            required
            defaultValue={reason ?? ''}
            className={inputClass}
          />
        </label>
      ) : null}
    </fieldset>
  );
}

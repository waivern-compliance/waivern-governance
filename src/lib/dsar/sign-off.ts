/**
 * Who signs off a subject access disclosure before it is released, chosen
 * for each request when it is recorded (issue #117). A second person by
 * default: the check that catches what the handler missed. An organisation
 * of one has nobody else, so the handler may approve their own disclosure
 * there, with a reason, and the exemption log says so.
 */
export const SIGN_OFFS = ['second_person', 'handler'] as const;
export type SignOff = (typeof SIGN_OFFS)[number];

export const SIGN_OFF_LABEL: Record<SignOff, string> = {
  second_person: 'A second person approves',
  handler: 'The handler approves their own disclosure'
};

export function isSignOff(value: unknown): value is SignOff {
  return SIGN_OFFS.includes(value as SignOff);
}

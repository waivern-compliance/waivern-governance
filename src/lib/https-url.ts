/**
 * An address from the environment that the page will link to, or null when it
 * is unset or is not an https address.
 */
export function httpsUrl(value: string | undefined): string | null {
  const address = value?.trim();
  if (!address) return null;
  try {
    return new URL(address).protocol === 'https:' ? address : null;
  } catch {
    return null;
  }
}

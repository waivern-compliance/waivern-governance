import { customType } from 'drizzle-orm/pg-core';

/**
 * A `jsonb` column that decodes what it reads once.
 *
 * postgres-js already turns jsonb into JavaScript values, and Drizzle's own
 * `jsonb` then runs `JSON.parse` again on anything that came back a string.
 * A stored string that reads as JSON - "123456", "true", "null" - came back a
 * number, a boolean or null, so an answer of a certificate number vanished
 * from its form and failed the check that it be text. Writing is unchanged:
 * Drizzle turns off postgres-js's own encoding, so the value is encoded here.
 */
export const jsonb = customType<{ data: unknown; driverData: unknown }>({
  dataType: () => 'jsonb',
  toDriver: (value) => JSON.stringify(value),
  fromDriver: (value) => value
});

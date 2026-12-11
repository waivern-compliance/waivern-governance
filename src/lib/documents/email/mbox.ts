/**
 * An MBOX mailbox split into its messages.
 *
 * Each message starts with a "From " line at the start of the file or after
 * a blank line. Lines in a body that began "From " were written with a ">"
 * in front (mboxo and mboxrd), and one is taken off again here, so each
 * message comes back as the bytes its sender's client wrote.
 */

/** A mailbox starts with a "From " separator, followed by header fields. */
export function isMbox(bytes: Buffer): boolean {
  const head = bytes.subarray(0, 4096).toString('latin1');
  return /^From [^\r\n]*\r?\n[!-9;-~]+:/.test(head);
}

export function splitMbox(bytes: Buffer): Buffer[] {
  const text = bytes.toString('latin1');
  if (!text.startsWith('From ')) return [];
  const separator = /(?:^|\r?\n\r?\n)From [^\r\n]*\r?\n/g;
  const starts: Array<{ at: number; body: number }> = [];
  for (const match of text.matchAll(separator)) {
    // The blank line before a separator belongs to the separator.
    const lead = /^\r?\n\r?\n/.exec(match[0]);
    starts.push({
      at: match.index + (lead ? lead[0].length : 0),
      body: match.index + match[0].length
    });
  }
  return starts
    .map((start, i) => {
      const end =
        i + 1 < starts.length
          ? starts[i + 1].at -
            (text.slice(starts[i + 1].at - 4, starts[i + 1].at) === '\r\n\r\n'
              ? 2
              : 1)
          : text.length;
      const message = text
        .slice(start.body, Math.max(start.body, end))
        .replace(/^>(>*From )/gm, '$1');
      return Buffer.from(message, 'latin1');
    })
    .filter((message) => message.toString('latin1').trim().length > 0);
}

'use client';

import { useEffect, useRef } from 'react';

/**
 * Notes that the person opened this record or disclosure: once each time the
 * page is mounted, and not again when an action refreshes it.
 */
export function Opened({ note }: { note: () => Promise<void> }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void note();
  }, [note]);
  return null;
}

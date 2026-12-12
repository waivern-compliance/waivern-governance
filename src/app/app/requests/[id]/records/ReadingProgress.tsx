'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** How often the page looks again while records are being read. */
const EVERY_MS = 10_000;

/**
 * Refreshes the records page while its records are being read in the
 * background, so suggestions and failures show as they arrive. Stops once
 * nothing is waiting.
 */
export function ReadingProgress({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => router.refresh(), EVERY_MS);
    return () => clearInterval(timer);
  }, [active, router]);
  return null;
}

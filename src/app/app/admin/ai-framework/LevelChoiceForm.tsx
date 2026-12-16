'use client';

import type { ReactNode } from 'react';

/**
 * The level choice. Picking a level shows what moving to it would change,
 * with the button that saves it, straight away: people took the radio for
 * the setting itself and looked for a save button, finding only the
 * triggers' one below. The submit button stays for anyone without script.
 */
export function LevelChoiceForm({
  children,
  className
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <form
      method="get"
      action="#level-change"
      className={className}
      onChange={(event) => {
        const target = event.target;
        if (target instanceof HTMLInputElement && target.name === 'level')
          event.currentTarget.requestSubmit();
      }}
    >
      {children}
    </form>
  );
}

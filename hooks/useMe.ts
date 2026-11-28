'use client';

import { useSyncExternalStore } from 'react';
import type { Me } from '@/lib/accounts';

/** Who is signed in, asked once and shared by everything that shows it. */

type State = { me: Me | null; failed: boolean };

const UNKNOWN: State = { me: null, failed: false };
const listeners = new Set<() => void>();
let state = UNKNOWN;
let asked = false;

async function refresh() {
  asked = true;
  try {
    const response = await fetch('/api/me', { cache: 'no-store' });
    if (!response.ok) throw new Error();
    state = { me: (await response.json()) as Me, failed: false };
  } catch {
    state = { me: state.me, failed: true };
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // again if the last attempt failed
  if (!asked || state.failed) refresh();
  return () => {
    listeners.delete(listener);
  };
}

export function useMe() {
  const found = useSyncExternalStore(
    subscribe,
    () => state,
    () => UNKNOWN,
  );
  return { ...found, refresh };
}

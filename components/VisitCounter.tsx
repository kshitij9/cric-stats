'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { screenOf } from '@/lib/usage';

/** Tells the server which screen has been opened, and nothing else. Shows nothing. */
export default function VisitCounter() {
  const pathname = usePathname();
  useEffect(() => {
    if (!screenOf(pathname)) return;
    fetch('/api/visit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: pathname }),
      keepalive: true,
    }).catch(() => {
      // a count missed is no matter
    });
  }, [pathname]);
  return null;
}

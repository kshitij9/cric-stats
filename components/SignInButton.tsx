'use client';

import { LogIn } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { PRIMARY, SECONDARY } from '@/components/ui';
import { startSignIn } from '@/lib/account-client';

/**
 * Signs in with Google. Opened at an address sign-in does not work on, such as
 * the server's own on the home network, it leads to the one it does.
 */
export default function SignInButton({
  signInAt,
  label = 'Sign in with Google',
  quiet = false,
}: {
  signInAt: string;
  label?: string;
  /** Where it is not the main thing on the screen, as in the header. */
  quiet?: boolean;
}) {
  const style = quiet ? SECONDARY : PRIMARY;
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // only ever drawn in the browser, once /api/me has answered
  if (window.location.origin !== signInAt) {
    return (
      <a className={style} href={`${signInAt}${pathname}`}>
        <LogIn size={14} aria-hidden /> {label}
      </a>
    );
  }

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      await startSignIn();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className={style} disabled={busy} onClick={start}>
        <LogIn size={14} aria-hidden /> {label}
      </button>
      {error && (
        <span role="alert" className="text-xs text-red-300">
          {error}
        </span>
      )}
    </span>
  );
}

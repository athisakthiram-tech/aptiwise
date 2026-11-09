'use client';

import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { deleteLead } from '@/app/actions/leads';

/** Two-step delete: the first tap arms the button, the second tap within 5 seconds deletes. */
export function DeleteLeadButton({ id, name }: { id: string; name: string }) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 5000);
    return () => window.clearTimeout(timer);
  }, [armed]);

  return (
    <form
      action={deleteLead}
      className="sm:ml-auto"
      onSubmit={(event) => {
        if (!armed) {
          event.preventDefault();
          setArmed(true);
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button
        className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors ${armed ? 'bg-rose-600 text-white' : 'text-rose-600 hover:bg-rose-50'}`}
        aria-live="polite"
      >
        <Trash2 className="size-4" />
        {armed ? `Tap again to delete ${name.split(/\s+/)[0]}` : 'Delete'}
      </button>
    </form>
  );
}

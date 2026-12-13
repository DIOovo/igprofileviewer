"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

export default function ProfileActionDialog({ title, description, closeLabel, onClose, busy = false, children }: {
  title: string;
  description: string;
  closeLabel: string;
  onClose: () => void;
  busy?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  return (
    <dialog ref={ref} onClose={onClose} onCancel={(event) => { if (busy) event.preventDefault(); }}
      aria-labelledby={id} aria-describedby={`${id}-description`}
      className="m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-950/55 sm:p-8">
      <h2 id={id} className="text-xl font-bold">{title}</h2>
      <p id={`${id}-description`} className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
      {children}
      <button type="button" disabled={busy} onClick={() => ref.current?.close()}
        className="mt-3 min-h-11 w-full rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
        {closeLabel}
      </button>
    </dialog>
  );
}

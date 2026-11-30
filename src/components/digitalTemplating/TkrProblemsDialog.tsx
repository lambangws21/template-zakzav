"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import TkrProblemsGuide from "./TkrProblemsGuide";

interface TkrProblemsDialogProps {
  open: boolean;
  onClose: () => void;
}

export default function TkrProblemsDialog({
  open,
  onClose,
}: TkrProblemsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onKeyDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-[1080px] overflow-hidden rounded-xl border border-slate-600 bg-slate-900 p-0 shadow-2xl backdrop:bg-slate-950/65 backdrop:backdrop-blur-sm sm:w-[calc(100%-3rem)]"
    >
      {open && (
        <div className="flex max-h-[calc(92dvh-2px)] flex-col">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-700 px-4 py-3 sm:px-5">
            <div>
              <h2
                id={titleId}
                className="text-sm font-bold text-slate-100 sm:text-base"
              >
                Panduan TKA
              </h2>
              <p className="text-xs text-slate-400">
                Problem, evaluasi, dan opsi penanganan
              </p>
            </div>
            <button
              type="button"
              autoFocus
              onClick={() => dialogRef.current?.close()}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-600 text-slate-200 hover:bg-slate-800"
              aria-label="Tutup Panduan TKA"
              title="Tutup"
            >
              <X size={18} />
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <TkrProblemsGuide embedded />
          </div>
        </div>
      )}
    </dialog>
  );
}

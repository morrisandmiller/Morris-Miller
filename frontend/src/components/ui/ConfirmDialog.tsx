import { useEffect, useRef, useState } from "react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  reasonLabel?: string;
  reasonRequired?: boolean;
  reasonPlaceholder?: string;
  busy?: boolean;
  onConfirm: (reason?: string) => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  reasonLabel,
  reasonRequired = false,
  reasonPlaceholder = "Enter reason...",
  busy = false,
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      setReason("");
      setError(null);
      window.setTimeout(() => {
        if (reasonLabel) reasonRef.current?.focus();
        else cancelBtnRef.current?.focus();
      }, 0);
    }
  }, [open, reasonLabel]);

  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const handleConfirm = () => {
    if (reasonRequired && !reason.trim()) {
      setError("Please enter a reason before continuing.");
      reasonRef.current?.focus();
      return;
    }
    onConfirm(reasonLabel ? reason.trim() : undefined);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
      className="fixed inset-0 z-50 bg-ink/55 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-newsprint rounded border border-ruleLine p-6 space-y-4 shadow-xl">
        <div className="space-y-1.5">
          <h3 id="confirm-dialog-title" className="font-serif text-2xl text-ink">
            {title}
          </h3>
          <p className="text-xs text-inkMuted leading-relaxed">{description}</p>
        </div>

        {reasonLabel && (
          <div>
            <label
              htmlFor="confirm-dialog-reason"
              className="block text-xs font-medium text-ink mb-1.5"
            >
              {reasonLabel}
            </label>
            <textarea
              ref={reasonRef}
              id="confirm-dialog-reason"
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder={reasonPlaceholder}
              className="w-full px-3.5 py-2.5 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink focus:outline-none focus:border-ink"
            />
            {error && <p className="mt-1 text-xs text-[#8A3912]">{error}</p>}
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[40px] px-4 py-2 rounded border border-ruleLine text-xs font-medium text-ink hover:border-ink cursor-pointer disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleConfirm}
            className={`min-h-[40px] px-4 py-2 rounded text-xs font-medium uppercase tracking-wider text-newsprint cursor-pointer disabled:opacity-50 ${
              danger
                ? "bg-rose-700 hover:bg-rose-800"
                : "bg-rust hover:bg-rustHover"
            }`}
          >
            {busy ? "Working..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

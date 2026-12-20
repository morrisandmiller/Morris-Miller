import { useEffect, type ReactNode } from "react";

interface DrawerProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function Drawer({ open, title, onClose, children }: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-ink/55 flex justify-end"
    >
      <div className="w-full max-w-md bg-newsprint h-full border-l border-ruleLine shadow-2xl flex flex-col">
        <div className="px-6 py-4 border-b border-ruleLine flex items-center justify-between bg-newsprintWarm">
          <h2 className="font-serif text-2xl text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3 py-1.5 rounded border border-ruleLine text-xs text-ink hover:border-ink cursor-pointer"
          >
            Close &times;
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}

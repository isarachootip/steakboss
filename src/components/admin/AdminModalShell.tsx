import React, { type ReactNode } from "react";
import { X } from "lucide-react";

export interface AdminModalShellProps {
  title: string;
  onClose: () => void;
  disableClose?: boolean;
  panelClassName?: string;
  children: ReactNode;
}

export function AdminModalShell({
  title,
  onClose,
  disableClose = false,
  panelClassName = "max-w-lg space-y-4",
  children,
}: AdminModalShellProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        className={`w-full rounded-3xl bg-sb-panel border border-sb-line p-5 sm:p-6 ${panelClassName}`}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display font-extrabold text-xl">{title}</h2>
          <button
            type="button"
            disabled={disableClose}
            onClick={disableClose ? undefined : onClose}
            className="sb-btn-dark px-2.5 py-2"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

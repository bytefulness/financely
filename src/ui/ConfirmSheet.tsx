import type { ReactNode } from "react";
import { PrimaryButton } from "./primitives";
import { Sheet } from "./Sheet";

export function ConfirmSheet({
  open,
  title,
  children,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="text-body leading-relaxed font-medium text-muted">{children}</div>
      <div className="flex flex-col gap-2">
        <PrimaryButton onClick={onConfirm}>{confirmLabel}</PrimaryButton>
        <button type="button" onClick={onClose} className="h-12 rounded-full text-[15px] font-bold text-accent-ink">
          Vazgeç
        </button>
      </div>
    </Sheet>
  );
}

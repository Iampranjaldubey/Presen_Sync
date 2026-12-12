import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

/** Modal on the native <dialog> element: focus trapping, Esc and backdrop for free. */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    // Esc closes a modal <dialog> natively; the click handler only adds backdrop-click to close.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[calc(100%-32px)] max-w-md rounded-2xl border border-line bg-card p-0 text-fg shadow-float backdrop:bg-black/40"
    >
      {open && (
        <div className="p-6">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-medium">{title}</h2>
              {description && <p className="mt-1 text-[13px] text-fg-2">{description}</p>}
            </div>
            <button
              onClick={onClose}
              aria-label="Close"
              className="-m-1 rounded-md p-1 text-fg-3 transition-colors duration-150 hover:bg-raised hover:text-fg"
            >
              <X className="size-[18px]" strokeWidth={1.5} />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

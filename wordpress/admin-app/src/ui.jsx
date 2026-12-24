import { createElement, useEffect, useRef, useState } from "./react.js";

const PATHS = {
  plus: "M12 5v14M5 12h14",
  upload: "M12 16V5m0 0L7.5 9.5M12 5l4.5 4.5M5 19h14",
  close: "M6 6l12 12M18 6L6 18",
  check: "M5 12.5l4.5 4.5L19 7.5",
  left: "M14.5 5.5L8 12l6.5 6.5",
  right: "M9.5 5.5L16 12l-6.5 6.5",
  more: "M5.5 12h.01M12 12h.01M18.5 12h.01",
  up: "M6 14.5l6-6 6 6",
  down: "M6 9.5l6 6 6-6",
  pen: "M5 19l1-4L16 5l3 3L9 18l-4 1zM14 7l3 3",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4",
  external: "M14 5h5v5M19 5l-8 8M10 6H6a1 1 0 00-1 1v11a1 1 0 001 1h11a1 1 0 001-1v-4",
};

export const Icon = ({ name }) => (
  <svg className="bcms-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);

/** kind: "primary" | "plain" (default) | "danger" | "quiet" */
export const Button = ({ kind = "plain", icon, children, className = "", ...props }) => (
  <button type="button" className={`bcms-btn is-${kind} ${className}`} {...props}>
    {icon && <Icon name={icon} />}
    {children}
  </button>
);

export const IconButton = ({ icon, label, className = "", ...props }) => (
  <button type="button" className={`bcms-iconbtn ${className}`} aria-label={label} title={label} {...props}>
    <Icon name={icon} />
  </button>
);

/** Modal window on the native <dialog> (focus trap and Escape included). */
export function Dialog({ title, onClose, children, className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    node.showModal(); // focuses the first control; prefer the marked one
    node.querySelector("[data-focus]")?.focus();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`bcms-dialog ${className}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
    >
      <div className="bcms-dialog-body">
        <header className="bcms-dialog-head">
          <h2>{title}</h2>
          <IconButton icon="close" label="Kapat" onClick={onClose} />
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** Asks before something that cannot be undone or affects several artworks. */
export function Confirm({ title, text, action, kind = "danger", onConfirm, onClose }) {
  return (
    <Dialog title={title} onClose={onClose} className="is-small">
      <p className="bcms-text">{text}</p>
      <footer className="bcms-dialog-foot">
        <Button data-focus onClick={onClose}>Vazgeç</Button>
        <Button
          kind={kind}
          onClick={() => {
            onClose();
            onConfirm();
          }}
        >
          {action}
        </Button>
      </footer>
    </Dialog>
  );
}

/** Small menu behind a "more" button. items: [{ label, onSelect, disabled, danger }] */
export function Menu({ label, items }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    ref.current.querySelector("[role=menuitem]:not(:disabled)")?.focus();
    const outside = (e) => !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function onKeyDown(e) {
    if (!open) return;
    if (e.key === "Escape") {
      e.stopPropagation();
      setOpen(false);
      ref.current.querySelector("button").focus();
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const list = [...ref.current.querySelectorAll("[role=menuitem]:not(:disabled)")];
      const at = list.indexOf(document.activeElement);
      list[(at + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
    }
  }

  return (
    <div className={`bcms-menu ${open ? "is-open" : ""}`} ref={ref} onKeyDown={onKeyDown}>
      <IconButton icon="more" label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} />
      {open && (
        <div role="menu" className="bcms-menu-list">
          {items.filter(Boolean).map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={item.danger ? "is-danger" : ""}
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Message at the bottom; toast = { id, text, error, undo }. */
export function Toast({ toast, onClose }) {
  const [paused, setPaused] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    // Popover = top layer; shown again for every message so it is above an open dialog.
    if (ref.current.matches(":popover-open")) ref.current.hidePopover();
    if (toast) ref.current.showPopover();
  }, [toast]);
  useEffect(() => {
    if (!toast || paused || toast.error) return;
    const timer = setTimeout(onClose, toast.undo ? 9000 : 4000);
    return () => clearTimeout(timer);
  }, [toast, paused]);
  return (
    <div className="bcms-toasts" ref={ref} popover="manual" role="status" aria-live="polite">
      {toast && (
        <div
          key={toast.id}
          className={`bcms-toast ${toast.error ? "is-error" : ""}`}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                onClose();
                toast.undo();
              }}
            >
              Geri al
            </button>
          )}
          <IconButton icon="close" label="Mesajı kapat" onClick={onClose} />
        </div>
      )}
    </div>
  );
}

export const LoadError = ({ text, onRetry }) => (
  <div className="bcms-empty" role="alert">
    <h2>Yüklenemedi</h2>
    <p>{text}</p>
    <Button onClick={onRetry}>Tekrar dene</Button>
  </div>
);

/** Smallest image size that is still sharp at the wall height. */
export const thumb = (image) => image?.sizes?.medium_large?.url || image?.url;
export const ratio = (image) => (image ? image.width / image.height : 1);
export const plainTitle = (title) => title.split(" / ")[0].trim() || "Açıklaması yok";

import { createElement, Fragment, useEffect, useRef, useState } from "./react.js";
import * as api from "./api.js";
import { prepareImage } from "./prepare-image.js";
import { startEditor } from "./rich-text.js";
import { Button, Dialog, Icon, thumb } from "./ui.jsx";
import { setUnsaved } from "./unsaved.js";

let counter = 0;

/** Position of a click as number of characters from the start of the text. */
function clickOffset(e) {
  const at = document.caretPositionFromPoint?.(e.clientX, e.clientY);
  const old = !at && document.caretRangeFromPoint?.(e.clientX, e.clientY); // Safari
  const node = at ? at.offsetNode : old?.startContainer;
  if (!node || !e.currentTarget.contains(node)) return 0;
  const range = document.createRange();
  range.setStart(e.currentTarget, 0);
  range.setEnd(node, at ? at.offset : old.startOffset);
  return range.toString().length;
}

/** Text with formatting, edited where it stands. onSave(html) may throw. */
export function EditableText({ html, label, emptyLabel, className = "", links, onSave, notify }) {
  const [editing, setEditing] = useState(null); // cursor position
  const edit = () => setEditing(0);
  if (editing !== null) return <TextEditor cursor={editing} {...{ html, label, className, links, onSave, notify }} onClose={() => setEditing(null)} />;
  if (!html.trim()) {
    return (
      <button type="button" className="edit-empty" onClick={edit}>
        <Icon name="plus" />
        {emptyLabel}
      </button>
    );
  }
  return (
    <div className="edit-zone">
      <div
        lang="de" className={`cms-content ${className}`}
        onClick={(e) => {
          e.preventDefault(); // links in the text are not followed here
          if (window.getSelection().isCollapsed) setEditing(clickOffset(e));
        }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <EditButton onClick={edit}>{label}</EditButton>
    </div>
  );
}

export const EditButton = ({ children, icon = "pen", ...props }) => (
  <button type="button" className="edit-btn" {...props}>
    <Icon name={icon} />
    {children}
  </button>
);

function TextEditor({ cursor, html, label, className, links, onSave, notify, onClose }) {
  const [key] = useState(() => `metin-${++counter}`);
  const [saving, setSaving] = useState(false);
  const toolbar = useRef(null);
  const text = useRef(null);
  const editor = useRef(null);

  useEffect(() => {
    let gone = false;
    text.current.innerHTML = html;
    startEditor({ target: text.current, toolbar: toolbar.current, cursor, links, onChange: (value) => gone || setUnsaved(key, value) }).then(
      (started) => {
        if (gone) return started.remove();
        editor.current = started;
        // The toolbar lies over the page; the beginning of the text must stay visible.
        const hidden = document.querySelector(".edit-dock").getBoundingClientRect().bottom + 16 - text.current.getBoundingClientRect().top;
        if (hidden > 0) window.scrollBy(0, -hidden);
      },
      () => notify({ text: "Metin düzenleyici açılamadı. Sayfayı yenileyin.", error: true }),
    );
    return () => {
      gone = true;
      setUnsaved(key, false);
      editor.current?.remove();
    };
  }, []);

  async function save() {
    if (!editor.current) return;
    setSaving(true);
    try {
      await onSave(await editor.current.content());
      onClose();
    } catch (error) {
      setSaving(false);
      notify({ text: `Kaydedilemedi, metniniz duruyor. ${api.errorText(error)}`, error: true });
    }
  }

  return (
    <div
      className="edit-zone is-editing"
      onKeyDown={(e) => {
        if (e.key === "s" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          save();
        }
      }}
    >
      <div className="edit-dock">
        <div className="edit-toolbar" id={key} ref={toolbar} />
        <SaveBar saving={saving} onSave={save} onCancel={onClose} />
      </div>
      <div lang="de" className={`cms-content ${className.replace("dropcap", "")}`} ref={text} aria-label={label} />
    </div>
  );
}

const SaveBar = ({ saving, onSave, onCancel }) => (
  <div className="edit-save">
    <Button kind="primary" disabled={saving} onClick={onSave}>
      {saving ? "Kaydediliyor…" : "Kaydet"}
    </Button>
    <Button disabled={saving} onClick={onCancel}>
      Vazgeç
    </Button>
  </div>
);

/** One line without formatting (subtitle below the portrait). */
export function EditableLine({ value, label, maxLength = 120, onSave, notify, children }) {
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [key] = useState(() => `satir-${++counter}`);
  useEffect(() => setUnsaved(key, draft !== null && draft.trim() !== value), [draft]);
  useEffect(() => () => setUnsaved(key, false), []);

  async function save() {
    setSaving(true);
    try {
      await onSave(draft.trim());
      setDraft(null);
    } catch (error) {
      notify({ text: `Kaydedilemedi. ${api.errorText(error)}`, error: true });
    }
    setSaving(false);
  }
  if (draft === null) {
    return (
      <div className="edit-zone is-line">
        <div onClick={() => setDraft(value)}>{children}</div>
        <EditButton onClick={() => setDraft(value)}>{label}</EditButton>
      </div>
    );
  }
  return (
    <form
      className="edit-zone is-editing is-line"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => e.key === "Escape" && setDraft(null)}
    >
      <input autoFocus lang="de" aria-label={label} value={draft} maxLength={maxLength} onChange={(e) => setDraft(e.target.value)} />
      <SaveBar saving={saving} onSave={save} onCancel={() => setDraft(null)} />
    </form>
  );
}

/** Image with a "change" button. onSave(mediaId) stores where the image is used. */
export function EditableImage({ image, title, className = "", onSave, notify, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`edit-zone ${className}`}>
      <div onClick={() => setOpen(true)}>{image ? <img src={image.url} alt={image.alt} /> : <div className="edit-noimage">Henüz görsel yok</div>}</div>
      {children}
      <EditButton icon="image" onClick={() => setOpen(true)}>
        Görseli değiştir
      </EditButton>
      {open && <ImageDialog {...{ image, title, onSave, notify }} onClose={() => setOpen(false)} />}
    </div>
  );
}

function ImageDialog({ image, title, onSave, onClose, notify }) {
  const [file, setFile] = useState(null); // { file, url }
  const [alt, setAlt] = useState(image?.alt ?? "");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);
  const picker = useRef(null);
  useEffect(() => () => file && URL.revokeObjectURL(file.url), [file]);

  function choose(chosen) {
    if (!chosen) return;
    if (!chosen.type.startsWith("image/")) return setError("Bir görsel dosyası seçin (JPG, PNG veya WebP).");
    setError("");
    setFile({ file: chosen, url: URL.createObjectURL(chosen) });
    setAlt(""); // the old description does not fit the new image
  }

  async function submit(e) {
    e.preventDefault();
    if (!file && !image) return setError("Önce bir görsel seçin.");
    if (!alt.trim()) return setError("Görselde ne olduğunu kısaca Almanca yazın.");
    setProgress(0);
    try {
      let id = image?.id;
      if (file) {
        const { blob, name } = await prepareImage(file.file);
        id = await api.uploadMedia(blob, name, setProgress);
      }
      const before = image && { id: image.id, alt: image.alt };
      if (file || alt.trim() !== image.alt) await api.updateAlt(id, alt.trim());
      await onSave(id);
      onClose();
      notify({
        text: file ? "Görsel değiştirildi." : "Görsel açıklaması kaydedildi.",
        undo:
          before &&
          (async () => {
            try {
              if (!file) await api.updateAlt(before.id, before.alt);
              await onSave(before.id);
            } catch (err) {
              notify({ text: api.errorText(err), error: true });
            }
          }),
      });
    } catch (err) {
      setProgress(null);
      setError(api.errorText(err));
    }
  }

  const busy = progress !== null;
  return (
    <Dialog title={title} onClose={busy ? () => {} : onClose}>
      <form onSubmit={submit} noValidate>
        <div
          className="edit-drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            choose(e.dataTransfer.files[0]);
          }}
        >
          {(file || image) && <img src={file ? file.url : thumb(image)} alt="" />}
          <Button icon="upload" data-focus disabled={busy} onClick={() => picker.current.click()}>
            {file ? "Başka görsel seç" : "Yeni görsel seç"}
          </Button>
          <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => choose(e.target.files[0])} />
        </div>
        <label className="bcms-field">
          <span>Görselin açıklaması (Almanca)</span>
          <input lang="de" value={alt} maxLength={200} disabled={busy} placeholder="ör. Aquarell der Krämerbrücke in Erfurt" aria-describedby="edit-alt-error" onChange={(e) => (setAlt(e.target.value), setError(""))} />
        </label>
        <p className="bcms-hint">Sitede görünmez. Google ve görme engelli ziyaretçiler için gereklidir.</p>
        <p id="edit-alt-error" className="bcms-error" role="alert">
          {error}
        </p>
        <footer className="bcms-dialog-foot">
          {busy && <progress max={1} value={progress} aria-label="Yükleniyor" />}
          <Button onClick={onClose} disabled={busy}>
            Vazgeç
          </Button>
          <Button kind="primary" type="submit" disabled={busy}>
            {busy ? "Kaydediliyor…" : "Kaydet"}
          </Button>
        </footer>
      </form>
    </Dialog>
  );
}

import { createElement, useState } from "./react.js";
import * as api from "./api.js";
import { Button, Dialog, plainTitle, thumb } from "./ui.jsx";

/** Create (no category) or edit. artworks: choices for the cover image. */
export function CategoryDialog({ category, artworks = [], onSaved, onClose, onDelete }) {
  const [name, setName] = useState(category?.name ?? "");
  const [cover, setCover] = useState(category?.coverId ?? 0);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const choices = artworks.filter((a) => a.image);

  async function submit(e) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Kategoriye bir ad verin.");
      return;
    }
    setSaving(true);
    try {
      const data = { name: name.trim(), ...(category ? { meta: { kapak: cover } } : {}) };
      onSaved(category ? await api.updateCategory(category.id, data) : await api.createCategory(data));
    } catch (err) {
      setError(api.errorText(err));
      setSaving(false);
    }
  }

  return (
    <Dialog title={category ? "Ad ve kapak" : "Kategori ekle"} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <label className="bcms-field">
          <span>Ad</span>
          <input
            value={name}
            data-focus
            maxLength={80}
            placeholder="ör. Pastelle"
            aria-invalid={error ? true : undefined}
            aria-describedby="bcms-cat-error"
            onChange={(e) => {
              setName(e.target.value);
              setError("");
            }}
          />
        </label>
        <p id="bcms-cat-error" className="bcms-error" role="alert">
          {error}
        </p>
        {choices.length > 0 && (
          <fieldset className="bcms-field">
            <legend>Kapak görseli</legend>
            <div className="bcms-covers">
              <label className="bcms-cover-auto">
                <input type="radio" name="kapak" checked={!cover} onChange={() => setCover(0)} />
                <span>İlk eser</span>
              </label>
              {choices.map((a) => (
                <label key={a.id}>
                  <input type="radio" name="kapak" checked={cover === a.image.id} onChange={() => setCover(a.image.id)} />
                  <img src={thumb(a.image)} alt={plainTitle(a.title)} loading="lazy" />
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <footer className="bcms-dialog-foot">
          {onDelete && (
            <Button kind="quiet" className="is-start" onClick={onDelete}>
              Kategoriyi sil
            </Button>
          )}
          <Button onClick={onClose}>Vazgeç</Button>
          <Button kind="primary" type="submit" disabled={saving}>
            {saving ? "Kaydediliyor…" : category ? "Kaydet" : "Kategori ekle"}
          </Button>
        </footer>
      </form>
    </Dialog>
  );
}

/** Radio list of categories; for moving artworks and for deleting a category. */
export function ChooseCategory({ title, text, categories, action, kind = "primary", onChoose, onClose }) {
  const [id, setId] = useState(0);
  return (
    <Dialog title={title} onClose={onClose} className="is-small">
      <p className="bcms-text">{text}</p>
      <div className="bcms-choices" role="radiogroup" aria-label="Kategori">
        {categories.map((c) => (
          <label key={c.id}>
            <input type="radio" name="hedef" checked={id === c.id} onChange={() => setId(c.id)} />
            <span>{c.name}</span>
            <small>{c.count} eser</small>
          </label>
        ))}
      </div>
      <footer className="bcms-dialog-foot">
        <Button onClick={onClose}>Vazgeç</Button>
        <Button kind={kind} disabled={!id} onClick={() => onChoose(id)}>
          {action}
        </Button>
      </footer>
    </Dialog>
  );
}

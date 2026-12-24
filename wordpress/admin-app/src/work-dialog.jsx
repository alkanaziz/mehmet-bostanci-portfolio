import { createElement, useEffect, useRef, useState } from "./react.js";
import * as api from "./api.js";
import { prepareImage } from "./prepare-image.js";
import { Button, Dialog, Icon, IconButton, plainTitle } from "./ui.jsx";

const config = window.BostanciEserler;

/** Large view of one artwork with everything that can be changed about it. */
export default function WorkDialog({ item, category, onPatch, onStep, onDelete, onCover, onClose, notify, hasPrevious, hasNext }) {
  const [title, setTitle] = useState(item.title);
  const [busy, setBusy] = useState("");
  const fileRef = useRef(null);
  const published = item.status === "publish";
  const dirty = title.trim() !== item.title;

  useEffect(() => setTitle(item.title), [item.id, item.title]);

  async function change(label, data, message) {
    setBusy(label);
    try {
      onPatch(await api.updateArtwork(item.id, data));
      if (message) notify({ text: message });
      return true;
    } catch (error) {
      notify({ text: api.errorText(error), error: true });
      return false;
    } finally {
      setBusy("");
    }
  }
  const save = () => change("save", { title: title.trim() }, "Açıklama kaydedildi.");
  async function leave(go) {
    if (dirty && title.trim() && !(await change("save", { title: title.trim() }))) return;
    go();
  }
  async function replace(file) {
    if (!file) return;
    setBusy("image");
    try {
      const { blob, name } = await prepareImage(file);
      const mediaId = await api.uploadMedia(blob, name, () => {});
      await change("image", { featured_media: mediaId }, "Görsel değiştirildi.");
    } catch (error) {
      notify({ text: api.errorText(error), error: true });
    }
    setBusy("");
  }

  return (
    <Dialog title={plainTitle(item.title)} className="is-work" onClose={() => leave(onClose)}>
      <div className="bcms-work-view">
        <div className="bcms-work-stage" aria-busy={busy === "image"}>
          {item.image && <img key={item.image.id} src={item.image.sizes?.large?.url || item.image.url} alt={item.title} />}
          <IconButton icon="left" label="Önceki eser" disabled={!hasPrevious} onClick={() => leave(() => onStep(-1))} />
          <IconButton icon="right" label="Sonraki eser" disabled={!hasNext} onClick={() => leave(() => onStep(1))} />
        </div>
        <form
          className="bcms-work-form"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <label className="bcms-field">
            <span>Açıklama (Almanca)</span>
            <textarea
              rows={3}
              value={title}
              placeholder="Kleine Synagoge / ERFURT / 2021 / 20 x 30 cm"
              onChange={(e) => setTitle(e.target.value.replace(/\n/g, " "))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (dirty && title.trim()) save();
                }
              }}
            />
          </label>
          {published ? (
            <a className="bcms-link" href={`${config.site}${category.slug === "workshop" ? "/workshop" : `/werke/${category.slug}`}/${item.slug}/`} target="_blank" rel="noreferrer">
              Sitede gör <Icon name="external" />
            </a>
          ) : (
            <p className="bcms-hint">Taslak, sitede görünmüyor. Site adresi açıklamadan oluşur ve yayından sonra değişmez.</p>
          )}
          <div className="bcms-work-main">
            {published ? (
              <Button kind="primary" type="submit" disabled={!dirty || !title.trim() || !!busy}>
                {busy === "save" ? "Kaydediliyor…" : "Kaydet"}
              </Button>
            ) : (
              <Button kind="primary" disabled={!title.trim() || !!busy} onClick={() => change("publish", { title: title.trim(), status: "publish" }, "Eser yayınlandı.")}>
                {busy === "publish" ? "Yayınlanıyor…" : "Yayınla"}
              </Button>
            )}
            {!published && (
              <Button type="submit" disabled={!dirty || !!busy}>
                Taslağı kaydet
              </Button>
            )}
          </div>
          <ul className="bcms-actions">
            <li>
              <button type="button" disabled={!!busy} onClick={() => fileRef.current.click()}>
                {busy === "image" ? "Görsel yükleniyor…" : "Görseli değiştir"}
              </button>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => replace(e.target.files[0]) && (e.target.value = "")} />
            </li>
            <li>
              <button type="button" disabled={!item.image || category.coverId === item.image.id} onClick={() => onCover(item)}>
                {category.coverId === item.image?.id ? "Kategorinin kapağı" : "Kategori kapağı yap"}
              </button>
            </li>
            {published && (
              <li>
                <button type="button" disabled={!!busy} onClick={() => change("draft", { status: "draft" }, "Eser yayından kaldırıldı.")}>
                  Yayından kaldır
                </button>
              </li>
            )}
            <li>
              <button type="button" className="is-danger" disabled={!!busy} onClick={() => onDelete(item)}>
                Sil
              </button>
            </li>
          </ul>
        </form>
      </div>
    </Dialog>
  );
}

import { createElement, Fragment, useEffect, useRef, useState } from "./react.js";
import * as api from "./api.js";
import { CategoryDialog, ChooseCategory } from "./category-dialogs.jsx";
import { Button, Confirm, Icon, Menu, plainTitle, ratio, thumb } from "./ui.jsx";
import { useDrag } from "./use-drag.js";

/** All categories with their covers, in the order of the site (part of the page "Werke"). */
export default function Categories({ categories, allCategories = categories, setCategories, reload, open, notify }) {
  const [dialog, setDialog] = useState(null); // { type, category, artworks }
  const [query, setQuery] = useState("");
  const [found, setFound] = useState(null);
  const listRef = useRef(null);

  const [drag, startDrag] = useDrag(listRef, ([id], target) => {
    const at = categories.findIndex((c) => String(c.id) === target.key) + (target.side === "after" ? 1 : 0);
    const moving = categories.find((c) => c.id === id);
    save([...categories.slice(0, at).filter((c) => c !== moving), moving, ...categories.slice(at).filter((c) => c !== moving)]);
  });

  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) {
      setFound(null);
      return;
    }
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const items = await api.searchArtworks(text);
        if (current) setFound(items);
      } catch (error) {
        if (current) notify({ text: api.errorText(error), error: true });
      }
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query]);

  async function save(next, undone = false) {
    if (next.every((c, i) => c === categories[i])) return;
    const previous = categories;
    setCategories(next);
    try {
      await api.sortCategories(next.map((c) => c.id));
      if (!undone) notify({ text: "Kategori sırası kaydedildi.", undo: () => save(previous, true) });
    } catch (error) {
      setCategories(previous);
      notify({ text: api.errorText(error), error: true });
    }
  }

  function shift(category, by) {
    const next = [...categories];
    const at = next.indexOf(category);
    next.splice(at + by, 0, next.splice(at, 1)[0]);
    save(next);
  }

  async function edit(category) {
    try {
      setDialog({ type: "edit", category, artworks: await api.loadArtworks(category.id) });
    } catch (error) {
      notify({ text: api.errorText(error), error: true });
    }
  }

  async function remove(category, target) {
    setDialog(null);
    try {
      await api.deleteCategory(category.id, target);
      await reload();
      notify({ text: `${category.name} silindi.` });
    } catch (error) {
      notify({ text: api.errorText(error), error: true });
    }
  }

  return (
    <Fragment>
      <header className="bcms-bar">
        <h2 className="bcms-title">Kategoriler</h2>
        <label className="bcms-search">
          <Icon name="search" />
          <input type="search" value={query} placeholder="Tüm eserlerde ara" aria-label="Tüm eserlerde ara" onChange={(e) => setQuery(e.target.value)} />
        </label>
        <Button kind="primary" icon="plus" onClick={() => setDialog({ type: "create" })}>
          Kategori ekle
        </Button>
      </header>

      {found ? (
        <SearchResults items={found} categories={allCategories} open={open} query={query.trim()} />
      ) : (
        <ul className="bcms-rail" ref={listRef}>
          {categories.map((c, i) => {
            const mark = drag?.target?.key === String(c.id) ? `drop-${drag.target.side}` : "";
            return (
              <li key={c.id} data-unit={c.id} className={`bcms-category ${mark} ${drag?.ids[0] === c.id ? "is-dragged" : ""}`}>
                <a
                  href={`#/kategori/${c.id}`}
                  draggable={false}
                  style={{ "--r": Math.min(ratio(c.cover), 1.5) }}
                  onPointerDown={(e) => startDrag(e, { ids: [c.id], preview: thumb(c.cover) })}
                >
                  <span className="bcms-category-cover">
                    {c.cover ? <img src={thumb(c.cover)} alt="" draggable={false} /> : <span>Henüz eser yok</span>}
                  </span>
                  <strong>{c.name}</strong>
                  <span className="bcms-category-count">
                    {c.count} eser{c.drafts > 0 && `, ${c.drafts} taslak`}
                  </span>
                </a>
                <Menu
                  label={`${c.name} işlemleri`}
                  items={[
                    { label: "Düzenle", onSelect: () => edit(c) },
                    { label: "Öne taşı", onSelect: () => shift(c, -1), disabled: i === 0 },
                    { label: "Sona doğru taşı", onSelect: () => shift(c, 1), disabled: i === categories.length - 1 },
                    c.deletable && { label: "Sil", danger: true, onSelect: () => setDialog({ type: "delete", category: c }) },
                  ]}
                />
              </li>
            );
          })}
        </ul>
      )}

      {dialog?.type === "create" && (
        <CategoryDialog
          onClose={() => setDialog(null)}
          onSaved={(c) => {
            setCategories([...categories, c]);
            notify({ text: `${c.name} eklendi. İlk eseri yayınlayınca sitede ve menüde görünür.` });
            open(c.id);
          }}
        />
      )}
      {dialog?.type === "edit" && (
        <CategoryDialog
          category={dialog.category}
          artworks={dialog.artworks}
          onClose={() => setDialog(null)}
          onSaved={(saved) => {
            setCategories(categories.map((c) => (c.id === saved.id ? saved : c)));
            setDialog(null);
            notify({ text: "Kategori kaydedildi." });
          }}
        />
      )}
      {dialog?.type === "delete" && (
        <DeleteCategory category={dialog.category} categories={categories} onDelete={remove} onClose={() => setDialog(null)} />
      )}
    </Fragment>
  );
}

export function DeleteCategory({ category, categories, onDelete, onClose }) {
  if (category.count === 0) {
    return (
      <Confirm
        title={`${category.name} silinsin mi?`}
        text="Bu kategoride eser yok. Silme işlemi geri alınamaz."
        action="Kategoriyi sil"
        onConfirm={() => onDelete(category, 0)}
        onClose={onClose}
      />
    );
  }
  return (
    <ChooseCategory
      title={`${category.name} silinsin mi?`}
      text={`${category.count} eser silinmez, seçtiğiniz kategoriye taşınır. Eserlerin site adresleri değişir ve işlem geri alınamaz.`}
      categories={categories.filter((c) => c.id !== category.id)}
      action="Eserleri taşı ve sil"
      kind="danger"
      onChoose={(target) => onDelete(category, target)}
      onClose={onClose}
    />
  );
}

function SearchResults({ items, categories, open, query }) {
  if (!items.length) {
    return (
      <div className="bcms-empty">
        <h2>Eser bulunamadı</h2>
        <p>“{query}” hiçbir açıklamada geçmiyor. Daha kısa bir kelime deneyin.</p>
      </div>
    );
  }
  return (
    <ul className="bcms-wall is-plain">
      {items.map((a) => (
        <li key={a.id} className="bcms-work" style={{ "--r": ratio(a.image) }}>
          <button type="button" className="bcms-work-image" onClick={() => open(a.categoryId, a.id)} aria-label={`${a.title || "Taslak"} aç`}>
            {a.image && <img src={thumb(a.image)} alt="" loading="lazy" />}
          </button>
          <p className="bcms-work-caption">
            {a.title || plainTitle("")}
            <small>{categories.find((c) => c.id === a.categoryId)?.name}</small>
          </p>
        </li>
      ))}
    </ul>
  );
}

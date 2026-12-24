import { createElement, useState } from "./react.js";
import * as api from "./api.js";
import { toRows, toTree } from "./site-model.js";
import { Button, Dialog, IconButton } from "./ui.jsx";

let added = 0;

/** Menu of the site: add, rename, sort, remove. pages: WordPress pages the site can show. */
export default function MenuDialog({ menu, pages, categories, onSaved, onClose }) {
  const [tree, setTree] = useState(() => toTree(menu));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const flat = tree.flatMap((i) => [i, ...i.children]);
  const has = (path) => flat.some((i) => i.path === path);

  // "Impressum" and "Datenschutz" always stand in the footer.
  const choices = [
    ...[{ title: "Home", path: "/" }, { title: "Workshop", path: "/workshop/" }].filter((c) => !has(c.path)).map((c) => ({ ...c, type: "link", object: 0 })),
    ...pages.filter((p) => !["impressum", "datenschutz"].includes(p.slug) && !has(`/${p.slug}/`)).map((p) => ({ type: "page", object: p.id, title: p.title, path: `/${p.slug}/` })),
    ...categories.filter((c) => c.slug !== "workshop" && !has(`/werke/${c.slug}/`)).map((c) => ({ type: "category", object: c.id, title: c.name, path: `/werke/${c.slug}/` })),
  ];

  const edit = (id, data) => setTree(tree.map((i) => (i.id === id ? { ...i, ...data } : { ...i, children: i.children.map((c) => (c.id === id ? { ...c, ...data } : c)) })));
  const remove = (id) => setTree(tree.filter((i) => i.id !== id).map((i) => ({ ...i, children: i.children.filter((c) => c.id !== id) })));
  const move = (at, by) => {
    const next = [...tree];
    next.splice(at + by, 0, next.splice(at, 1)[0]);
    setTree(next);
  };
  function add(choice) {
    const item = { ...choice, id: -++added, children: [] };
    const werke = item.type === "category" && tree.find((i) => i.path === "/werke/");
    setTree(werke ? tree.map((i) => (i === werke ? { ...i, children: [...i.children, item] } : i)) : [...tree, item]);
  }

  async function save(e) {
    e.preventDefault();
    if (flat.some((i) => !i.title.trim())) return setError("Her menü öğesine bir ad verin.");
    setSaving(true);
    try {
      onSaved(await api.saveMenu(toRows(tree)));
    } catch (err) {
      setError(api.errorText(err));
      setSaving(false);
    }
  }

  return (
    <Dialog title="Menüyü düzenle" onClose={onClose}>
      <form onSubmit={save} noValidate>
        <ol className="menu-list">
          {tree.map((item, i) => (
            <li key={item.id}>
              <div className="menu-item">
                <span className="menu-move">
                  <IconButton icon="up" label={`${item.title} öne taşı`} disabled={i === 0} onClick={() => move(i, -1)} />
                  <IconButton icon="down" label={`${item.title} sona doğru taşı`} disabled={i === tree.length - 1} onClick={() => move(i, 1)} />
                </span>
                {item.type === "category" ? (
                  <strong>{item.title}</strong>
                ) : (
                  <input value={item.title} aria-label="Menüdeki adı" maxLength={60} placeholder="Menüdeki adı" onChange={(e) => edit(item.id, { title: e.target.value })} />
                )}
                {item.type === "link" && !item.path.startsWith("/") && (
                  <input type="url" value={item.path} aria-label="Bağlantı" placeholder="https://" onChange={(e) => edit(item.id, { path: e.target.value })} />
                )}
                <IconButton icon="close" label={`${item.title || "Öğeyi"} menüden kaldır`} onClick={() => remove(item.id)} />
              </div>
              {item.children.length > 0 && (
                <ul>
                  {item.children.map((c) => (
                    <li key={c.id} className="menu-item">
                      <span>{c.title}</span>
                      <IconButton icon="close" label={`${c.title} menüden kaldır`} onClick={() => remove(c.id)} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
        <div className="menu-add">
          {choices.map((c) => (
            <Button key={c.path} icon="plus" onClick={() => add(c)}>
              {c.title}
            </Button>
          ))}
          <Button icon="plus" onClick={() => add({ type: "link", object: 0, title: "", path: "https://" })}>
            Dış bağlantı
          </Button>
        </div>
        <p className="bcms-hint">Menüden kaldırmak sayfayı veya eserleri silmez. Kategorilerin adını ve sırasını Werke sayfasından değiştirin.</p>
        <p className="bcms-error" role="alert">
          {error}
        </p>
        <footer className="bcms-dialog-foot">
          <Button onClick={onClose}>Vazgeç</Button>
          <Button kind="primary" type="submit" disabled={saving}>
            {saving ? "Kaydediliyor…" : "Kaydet"}
          </Button>
        </footer>
      </form>
    </Dialog>
  );
}

import { createElement, createRoot, useCallback, useEffect, useRef, useState } from "./react.js";
import * as api from "./api.js";
import { CategoryText, Home, Page } from "./pages.jsx";
import { SiteFooter, SiteHeader, TopStrip } from "./site.jsx";
import { Confirm, LoadError, Toast } from "./ui.jsx";
import { forgetUnsaved, hasUnsaved } from "./unsaved.js";
import Wall from "./wall.jsx";

const { admin } = window.BostanciEserler;

// Address inside the app: #/ | #/sayfa/werke | #/kategori/2 | #/kategori/2/eser/34
const current = () => window.location.hash.slice(1) || "/";
const parse = (hash) => {
  const category = hash.match(/^\/kategori\/(\d+)(?:\/eser\/(\d+))?/);
  return {
    hash,
    slug: hash.match(/^\/sayfa\/([a-z-]+)/)?.[1] ?? null,
    categoryId: category ? Number(category[1]) : null,
    workId: category?.[2] ? Number(category[2]) : null,
  };
};

function App() {
  const [route, setRoute] = useState(() => parse(current()));
  const [data, setData] = useState(null); // { categories, menu, settings, pages }
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(null);
  const toastId = useRef(0);
  const shown = useRef(route.hash);

  const notify = useCallback((t) => setToast({ ...t, id: ++toastId.current }), []);
  const put = (key) => (value) => setData((d) => ({ ...d, [key]: value }));
  const setPage = useCallback((page) => setData((d) => ({ ...d, pages: [...d.pages.filter((p) => p.id !== page.id), page] })), []);
  const load = useCallback(async () => {
    try {
      const [categories, menu, settings, pages] = await Promise.all([api.loadCategories(), api.loadMenu(), api.loadSettings(), api.loadPages()]);
      setData({ categories, menu, settings, pages });
      setError("");
    } catch (e) {
      setError(api.errorText(e));
    }
  }, []);
  // After changes to artworks: counts, covers and which categories the menu shows.
  const reload = useCallback(async () => {
    try {
      const [categories, menu] = await Promise.all([api.loadCategories(), api.loadMenu()]);
      setData((d) => ({ ...d, categories, menu }));
    } catch (e) {
      notify({ text: api.errorText(e), error: true });
    }
  }, []);
  const open = useCallback((categoryId, workId) => {
    window.location.hash = categoryId ? `/kategori/${categoryId}${workId ? `/eser/${workId}` : ""}` : "/sayfa/werke";
  }, []);

  useEffect(() => {
    load();
    const onHash = () => {
      const next = parse(current());
      const before = parse(shown.current);
      const samePage = next.slug === before.slug && next.categoryId === before.categoryId;
      if (hasUnsaved() && !samePage) {
        window.history.replaceState(null, "", `#${shown.current}`);
        setLeaving(next.hash);
        return;
      }
      shown.current = next.hash;
      setRoute(next);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.categoryId, route.slug]);

  if (!data) {
    return <div className="bcms-app">{error ? <LoadError text={error} onRetry={load} /> : <p className="bcms-loading" role="status">Site yükleniyor…</p>}</div>;
  }

  const { categories, menu, settings, pages } = data;
  const category = categories.find((c) => c.id === route.categoryId);
  const workshop = category?.slug === "workshop";
  const page = pages.find((p) => p.slug === route.slug);
  const links = [
    { title: "Home", path: "/" },
    ...pages.map((p) => ({ title: p.title, path: `/${p.slug}/` })),
    ...categories.filter((c) => c.count > c.drafts).map((c) => ({ title: c.name, path: c.slug === "workshop" ? "/workshop/" : `/werke/${c.slug}/` })),
  ];
  const trail = category
    ? [...(workshop ? [] : [{ title: "Werke", route: "/sayfa/werke" }]), { title: category.name }]
    : route.slug
      ? [{ title: page?.title ?? "Datenschutz" }]
      : [];
  const sitePath = category ? (workshop ? "/workshop/" : `/werke/${category.slug}/`) : route.slug && page ? `/${route.slug}/` : "/";
  const shared = { categories, setCategories: put("categories"), reload, open, notify, links };

  return (
    <div className="bcms-app">
      <TopStrip busy={busy} sitePath={sitePath} />
      <div className="site is-top">
        <SiteHeader route={category ? `/kategori/${category.id}` : route.slug ? `/sayfa/${route.slug}` : "/"} menu={menu} setMenu={put("menu")} pages={pages} categories={categories} trail={trail} notify={notify} />
        {category ? (
          <CategoryText {...shared} category={category} />
        ) : route.slug || route.categoryId ? (
          <Page key={route.slug} slug={route.slug} pages={pages} setPage={setPage} admin={admin} {...shared} />
        ) : (
          <Home settings={settings} setSettings={put("settings")} notify={notify} />
        )}
      </div>
      {category && <Wall {...shared} category={category} workId={route.workId} setBusy={setBusy} />}
      <div className="site is-bottom">
        <SiteFooter settings={settings} setSettings={put("settings")} hasPrivacyPage={pages.some((p) => p.slug === "datenschutz")} notify={notify} />
      </div>
      {leaving && (
        <Confirm
          title="Metni kaydetmediniz"
          text="Bu sayfadan çıkarsanız yaptığınız değişiklik kaybolur."
          action="Kaydetmeden çık"
          onConfirm={() => {
            forgetUnsaved();
            window.location.hash = leaving;
          }}
          onClose={() => setLeaving(null)}
        />
      )}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

createRoot(document.getElementById("bostanci-eserler")).render(<App />);

import { createElement, Fragment } from "./react.js";
import * as api from "./api.js";
import Categories from "./categories.jsx";
import { EditableImage, EditableLine, EditableText } from "./editable.jsx";
import { descriptionToHtml } from "./site-model.js";

/** Saves fields of a page and offers to take the change back. */
function savePage(page, data, text, { setPage, notify }) {
  const before = { content: page.content, excerpt: page.excerpt };
  return api.savePage(page.id, data).then((saved) => {
    setPage(saved);
    if (!text) return;
    const [key] = Object.keys(data);
    notify({
      text,
      undo: () => api.savePage(page.id, { [key]: before[key] }).then(setPage, (error) => notify({ text: api.errorText(error), error: true })),
    });
  });
}

const PageText = ({ page, label = "Metni düzenle", className, ...ctx }) => (
  <EditableText
    key={page.id}
    html={page.html}
    label={label}
    emptyLabel="Metin ekle"
    className={className}
    links={ctx.links}
    notify={ctx.notify}
    onSave={(html) => savePage(page, { content: api.wrapContent(html) }, "Metin kaydedildi.", ctx)}
  />
);
const PageImage = ({ page, title, className, children, ...ctx }) => (
  <EditableImage image={page.image} title={title} className={className} notify={ctx.notify} onSave={(id) => savePage(page, { featured_media: id }, "", ctx)}>
    {children}
  </EditableImage>
);

export function Home({ settings, setSettings, notify }) {
  return (
    <EditableImage
      image={settings.home_image}
      title="Ana sayfa görseli"
      className="is-full"
      notify={notify}
      onSave={async (id) => setSettings(await api.saveSettings({ home_image: id }))}
    />
  );
}

function About({ page, ...ctx }) {
  return (
    <div className="page-about">
      <div className="about-portrait">
        <PageImage page={page} title="Portre" {...ctx} />
        <div className="about-name">
          <strong>Mehmet Bostanci</strong>
          <EditableLine value={page.excerpt} label="Alt başlığı düzenle" notify={ctx.notify} onSave={(excerpt) => savePage(page, { excerpt }, "Alt başlık kaydedildi.", ctx)}>
            <p lang="de">{page.excerpt || "Alt başlık yok"}</p>
          </EditableLine>
        </div>
      </div>
      <PageText page={page} className="dropcap is-justified" {...ctx} />
    </div>
  );
}

function Werke({ page, categories, setCategories, reload, open, ...ctx }) {
  // "Workshop" has its own page and is not part of the list on the site.
  const workshop = categories.filter((c) => c.slug === "workshop");
  return (
    <Fragment>
      <PageImage page={page} title="Werke sayfasının görseli" className="is-full" {...ctx} />
      <div className="page-werke">
        <h1>{page.title}</h1>
        <PageText page={page} {...ctx} />
      </div>
      <div className="site-wide">
        <Categories
          categories={categories.filter((c) => c.slug !== "workshop")}
          allCategories={categories}
          setCategories={(next) => setCategories([...next, ...workshop])}
          reload={reload}
          open={open}
          notify={ctx.notify}
        />
      </div>
    </Fragment>
  );
}

const Contact = ({ page, ...ctx }) => (
  <div className="page-contact">
    <h1>{page.title}</h1>
    <PageText page={page} {...ctx} />
    <p className="contact-note">Ziyaretçiler aşağıdaki formu görür. Form buradan düzenlenmez.</p>
    <div className="contact-preview" aria-hidden="true">
      <h2>Kontaktformular</h2>
      {["Name", "E-Mail", "Betreff"].map((l) => (
        <p key={l}>
          {l}
          <span />
        </p>
      ))}
      <p>
        Nachricht
        <span className="is-tall" />
      </p>
      <b>Nachricht senden</b>
    </div>
  </div>
);

const Legal = ({ page, ...ctx }) => (
  <div className="page-legal">
    <h1>{page.title}</h1>
    <PageText page={page} {...ctx} />
  </div>
);

/** Only administrators see this: the first legal text is not written by the artist. */
const NewPrivacyPage = ({ setPage, links, notify }) => (
  <div className="page-legal">
    <h1>Datenschutzerklärung</h1>
    <p className="contact-note">Bu sayfa henüz yok. Metni kaydedince yayınlanır; footer ve iletişim formu sayfaya bağlantı verir.</p>
    <EditableText
      html=""
      label="Metni düzenle"
      emptyLabel="Datenschutz metnini ekle"
      links={links}
      notify={notify}
      onSave={async (html) => {
        if (!html) throw new Error("Önce metni yazın.");
        setPage(await api.createPrivacyPage(html));
        notify({ text: "Datenschutz sayfası yayınlandı." });
      }}
    />
  </div>
);

const VIEWS = { "ueber-mich": About, werke: Werke, kontakt: Contact, impressum: Legal, datenschutz: Legal };

export function Page({ slug, pages, admin, ...props }) {
  const page = pages.find((p) => p.slug === slug);
  const View = page ? VIEWS[slug] : slug === "datenschutz" && admin ? NewPrivacyPage : null;
  if (View) return <View page={page} {...props} />;
  return (
    <div className="bcms-empty">
      <h2>Bu sayfa sitede yok</h2>
      <p>Yukarıdaki menüden başka bir sayfa seçin.</p>
    </div>
  );
}

/** Text above the artworks of a category (next to them on the site). */
export function CategoryText({ category, categories, setCategories, links, notify }) {
  const store = (description) =>
    api.updateCategory(category.id, { description }).then((saved) => setCategories(categories.map((c) => (c.id === saved.id ? saved : c))));
  return (
    <div className="page-category">
      <EditableText
        key={category.id}
        html={descriptionToHtml(category.description)}
        label="Tanıtım metnini düzenle"
        emptyLabel="Tanıtım metni ekle"
        links={links}
        notify={notify}
        onSave={async (html) => {
          const before = category.description;
          await store(html);
          notify({ text: "Tanıtım metni kaydedildi.", undo: () => store(before).catch((e) => notify({ text: api.errorText(e), error: true })) });
        }}
      />
    </div>
  );
}

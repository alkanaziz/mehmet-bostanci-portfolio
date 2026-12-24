import { createElement, Fragment, useState } from "./react.js";
import * as api from "./api.js";
import ContactDialog from "./contact-dialog.jsx";
import { EditButton } from "./editable.jsx";
import MenuDialog from "./menu-dialog.jsx";
import PublishStatus from "./publish-status.jsx";
import { pathToRoute, toRows, toTree } from "./site-model.js";
import { Icon } from "./ui.jsx";
import { useUnsaved } from "./unsaved.js";

const { site, panelUrl, logoutUrl, admin } = window.BostanciEserler;

/** Strip above the site: state of the publication and the ways out of the editor. */
export function TopStrip({ busy, sitePath }) {
  const unsaved = useUnsaved();
  return (
    <div className="top-strip">
      <strong>Siteyi düzenle</strong>
      <div className="top-status">{unsaved && <p>Kaydedilmemiş değişiklik var</p>}<PublishStatus busy={busy} hidden={unsaved} /></div>
      <a href={site + sitePath} target="_blank" rel="noopener">
        Canlı siteyi aç
        <Icon name="external" />
      </a>
      {!admin && <a href={panelUrl}>WordPress paneli</a>}
      {!admin && <a href={logoutUrl}>Çıkış</a>}
    </div>
  );
}

/** Banner, menu and breadcrumb of the site. The banner cannot be edited. */
export function SiteHeader({ route, menu, setMenu, pages, categories, trail, notify }) {
  const [open, setOpen] = useState(false);
  const tree = toTree(menu);
  const here = (path) => pathToRoute(path, categories) === route;

  function saved(next) {
    const before = menu;
    setMenu(next);
    setOpen(false);
    notify({
      text: "Menü kaydedildi.",
      undo: async () => {
        try {
          setMenu(await api.saveMenu(toRows(toTree(before))));
        } catch (error) {
          notify({ text: api.errorText(error), error: true });
        }
      },
    });
  }

  const link = (item, active) => {
    const to = pathToRoute(item.path, categories);
    return (
      <a href={to ? `#${to}` : item.path} {...(to ? {} : { target: "_blank", rel: "noopener" })} className={active ? "is-active" : ""} aria-current={here(item.path) ? "page" : undefined}>
        {item.title}
        {item.empty && <small>henüz boş</small>}
      </a>
    );
  };

  return (
    <Fragment>
      <div className="site-banner" aria-hidden="true">
        <img src={`${site}/banner-1924.webp`} alt="" />
        <img src={`${site}/logo_header.png`} alt="" />
      </div>
      <nav className="site-nav" aria-label="Site menüsü">
        <img src={`${site}/logo.png`} alt="" />
        <ul>
          {tree.map((item) => (
            <li key={item.id}>
              {link(item, here(item.path) || item.children.some((c) => here(c.path)))}
              {item.children.length > 0 && (
                <ul>
                  {item.children.map((c) => (
                    <li key={c.id}>{link(c, false)}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
        <EditButton onClick={() => setOpen(true)}>Menüyü düzenle</EditButton>
      </nav>
      {trail.length > 0 && (
        <p className="site-trail">
          <a href="#/">Home</a>
          {trail.map((t, i) => (
            <Fragment key={t.title}>
              <span aria-hidden="true"> &gt; </span>
              {i < trail.length - 1 ? <a href={`#${t.route}`}>{t.title}</a> : <u>{t.title}</u>}
            </Fragment>
          ))}
        </p>
      )}
      {open && <MenuDialog menu={menu} pages={pages} categories={categories} onSaved={saved} onClose={() => setOpen(false)} />}
    </Fragment>
  );
}

export function SiteFooter({ settings, setSettings, hasPrivacyPage, notify }) {
  const [open, setOpen] = useState(false);
  function saved(next) {
    const { email, address, social } = settings;
    setSettings(next);
    setOpen(false);
    notify({
      text: "İletişim bilgileri kaydedildi.",
      undo: async () => {
        try {
          setSettings(await api.saveSettings({ email, address, social }));
        } catch (error) {
          notify({ text: api.errorText(error), error: true });
        }
      },
    });
  }
  return (
    <footer className="site-footer">
      <div className="site-footer-logo" aria-hidden="true">
        <img src={`${site}/logo_footer.png`} alt="" />
      </div>
      <p className="site-legal">
        <a href="#/sayfa/impressum">Impressum</a>
        {hasPrivacyPage ? <a href="#/sayfa/datenschutz">Datenschutz</a> : admin && <a href="#/sayfa/datenschutz">Datenschutz sayfası ekle</a>}
      </p>
      <div className="edit-zone">
        <div className="site-contact" onClick={() => setOpen(true)}>
          <p>
            <b>Address:</b>
            {settings.address || "Adres yok"}
          </p>
          <p>
            <b>Email:</b>
            {settings.email || "E-posta yok"}
          </p>
          <p>
            <b>Soziale Medien:</b>
            {settings.social.length ? settings.social.map((s) => <span key={s}>{s.replace(/^https?:\/\/(www\.)?|\/$/g, "")}</span>) : "Bağlantı yok"}
          </p>
        </div>
        <EditButton onClick={() => setOpen(true)}>İletişim bilgilerini düzenle</EditButton>
      </div>
      {open && <ContactDialog settings={settings} onSaved={saved} onClose={() => setOpen(false)} />}
    </footer>
  );
}

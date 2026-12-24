# WordPress CMS (cms.bostanci-art.de)

WordPress is used only as an admin panel ("headless"). The public site stays the
static Next.js export; it reads the content from the WordPress REST API at build time.

## Plugin `bostanci-cms`

Install or update: upload the **whole folder** `bostanci-cms/` to `wp-content/plugins/`
(since 1.1.0 it has `includes/` and `assets/`; upload those two before `bostanci-cms.php`)
and activate it.

It provides:

- **Siteyi düzenle**: opens after login. Looks like the public site; texts, images, menu and contact
  details are edited where they appear (free formatting with the TinyMCE editor of WordPress), with undo.
  Editors do not see the WordPress menu here; "WordPress paneli" leads to it.
  - Artworks: "Werke" lists the categories (cover, order, create, edit, delete), a category page shows
    all its works on one wall: multi-upload, captions, drag-and-drop order, groups, bulk actions, undo.
    Lines ("Sitede 2. sayfa") mark where the public site starts a new page.
  - A category gets its page `/werke/<slug>/` and shows up in the menu.
- Page protection: Über mich, Werke, Kontakt and Impressum cannot be deleted and keep their address.
- Posts and comments are switched off (admin screens and REST).
- **Site Ayarları**: home image, e-mail, address, social media links
- **Menü** location "Ana menü" (editors may edit it)
- Automatic rebuild via GitHub Actions (`repository_dispatch`, type `cms-update`): changes in
  "Siteyi düzenle" are collected and sent once, a minute after the last one (or when the page is
  closed; WP-Cron is the safety net). All other screens rebuild at once.
- Hardening: front end redirects to bostanci-art.de, XML-RPC off, user list hidden from anonymous visitors

### Developing the "Siteyi düzenle" screen

Source: `wordpress/admin-app/src` (React from WordPress, no runtime dependencies).
The built files in `bostanci-cms/assets/` are committed.

```bash
npm run build:cms   # after every change in wordpress/admin-app
npm run test:cms    # rules for order, groups, menu and texts
```

The data model is the one the site reads: order = `menu_order`, artworks of a category with the
same `grup_kodu` form a row. Codes are assigned automatically and never shown.

### Local copy for trying things out

```bash
npm run cms:start    # http://localhost:8091/wp-login.php, signs you in automatically
npm run cms:stop     # pause, content is kept
npm run cms:delete   # remove the copy completely
```

Needs Docker. The plugin folder is mounted, so changes show after a reload. Nothing is sent to
the live CMS or to GitHub.

### Public REST endpoints used by the build

| Data | Endpoint |
|---|---|
| Artworks | `/wp-json/wp/v2/eserler?per_page=100&page=N` (fields: `title`, `menu_order`, `meta.grup_kodu`, `kategoriler`, `gorsel`) |
| Categories | `/wp-json/wp/v2/kategoriler?per_page=100` (`sira` = order, 0 = by name) |
| Pages | `/wp-json/wp/v2/pages?per_page=100` |
| Settings | `/wp-json/bostanci/v1/ayarlar` |
| Menu | `/wp-json/bostanci/v1/menu` |

### Enabling automatic rebuilds

Add to `wp-config.php` (never commit the token):

```php
define( 'BOSTANCI_GITHUB_REPO', 'alkanaziz/mehmet-bostanci-portfolio' );
define( 'BOSTANCI_GITHUB_TOKEN', '<fine-grained token>' );
```

Token: GitHub → Settings → Developer settings → Fine-grained tokens. Repository
access: only this repository. Permission: **Contents: Read and write** (required
for `repository_dispatch`). Set an expiry date and renew it before it runs out.

## Image guidelines

JPEG, sRGB, long edge 2500–3000 px, quality about 85 % (usually 1–3 MB).
WordPress keeps a scaled copy of at most 2560 px; the site never links the original upload.

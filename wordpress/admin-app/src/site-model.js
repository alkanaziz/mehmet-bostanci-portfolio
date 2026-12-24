// Pure helpers for the site view (tested in site-model.test.mjs).

const BLOCK = /<(p|h[1-6]|ul|ol|table|blockquote|div|figure|hr|img)[\s>/]/i;

/**
 * Category texts written before the rich editor are plain text with blank lines, a
 * first bold paragraph being the heading. Same rule as descriptionToHtml() of the site.
 */
export function descriptionToHtml(text = "") {
  if (!text.trim() || BLOCK.test(text)) return text;
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p, i) => {
      const heading = i === 0 && p.match(/^<strong>(.*)<\/strong>$/s);
      return heading ? `<h2>${heading[1]}</h2>` : `<p>${p}</p>`;
    })
    .join("\n");
}

/** Where a site path is edited: a hash of this app, or null for addresses outside the site. */
export function pathToRoute(path, categories) {
  const clean = `/${path.replace(/^\/+|\/+$/g, "")}`;
  if (/^\/https?:/.test(clean)) return null;
  if (clean === "/") return "/";
  const slug = clean === "/workshop" ? "workshop" : clean.match(/^\/werke\/([^/]+)$/)?.[1];
  if (slug) {
    const category = categories.find((c) => c.slug === slug);
    return category ? `/kategori/${category.id}` : null;
  }
  return `/sayfa${clean}`;
}

/** Flat menu (parents by id) -> [{ ...item, children: [] }]. */
export const toTree = (items) =>
  items.filter((i) => !i.parent).map((i) => ({ ...i, children: items.filter((c) => c.parent === i.id).map((c) => ({ ...c, children: [] })) }));

/** Tree -> rows for the server; a parent is given by its position in the list. */
export function toRows(tree) {
  const rows = [];
  const add = (item, parent) => {
    const at = rows.push({ id: item.id > 0 ? item.id : 0, parent, type: item.type, object: item.object, title: item.title.trim(), url: item.path }) - 1;
    item.children.forEach((c) => add(c, at));
  };
  tree.forEach((i) => add(i, -1));
  return rows;
}

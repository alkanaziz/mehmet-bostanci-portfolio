const config = window.BostanciEserler;
const apiFetch = window.wp.apiFetch;

/** Error text for people. Our endpoints and WordPress answer in the panel language. */
export function errorText(error) {
  if (error?.code === "term_exists") return "Bu adda bir kategori zaten var. Başka bir ad seçin.";
  if (error?.code === "fetch_error" || error instanceof TypeError) return "Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.";
  if (error?.code === "rest_cookie_invalid_nonce" || error?.code === "rest_forbidden") return "Oturumunuzun süresi dolmuş. Sayfayı yenileyip tekrar giriş yapın.";
  return error?.message?.replace(/<[^>]*>/g, "") || "Beklenmeyen bir hata oluştu. Tekrar deneyin.";
}

const listeners = new Set();
/** Called after every change that the site has to pick up. */
export const onChange = (fn) => (listeners.add(fn), () => listeners.delete(fn));

function call(path, method = "GET", data, options = {}) {
  // The header tells the plugin to collect changes instead of rebuilding at once.
  const request = apiFetch({ path, method, data, headers: { "X-Bostanci-App": "1" }, ...options });
  if (method !== "GET" && path !== "/bostanci/v1/yayin") request.then(() => listeners.forEach((fn) => fn()), () => {});
  return request;
}

async function all(path) {
  const items = [];
  for (let page = 1; ; page++) {
    const res = await call(`${path}&per_page=100&page=${page}`, "GET", undefined, { parse: false });
    items.push(...(await res.json()));
    if (page >= Number(res.headers.get("X-WP-TotalPages") || 1)) return items;
  }
}

const decoder = document.createElement("textarea");
const decode = (html = "") => ((decoder.innerHTML = html), decoder.value);

const toCategory = (c) => ({
  id: c.id,
  slug: c.slug,
  name: decode(c.name),
  description: c.description || "",
  order: c.sira || 0,
  count: c.count + c.taslak_sayisi,
  drafts: c.taslak_sayisi,
  cover: c.kapak_gorsel,
  coverId: c.meta?.kapak || 0,
  deletable: c.silinebilir,
});

export const toItem = (e) => ({
  id: e.id,
  title: e.title.raw ?? decode(e.title.rendered),
  slug: e.slug,
  status: e.status === "publish" ? "publish" : "draft",
  order: e.menu_order,
  date: e.date,
  group: e.meta?.grup_kodu || "",
  categoryId: e.kategoriler[0],
  image: e.gorsel,
});

const FIELDS = "_fields=id,slug,date,status,title,menu_order,meta,kategoriler,gorsel";
const LIST = `/wp/v2/eserler?context=edit&status=publish,draft&${FIELDS}`;

export async function loadCategories() {
  const list = (await all("/wp/v2/kategoriler?context=edit")).map(toCategory);
  return list.sort((a, b) => (a.order || 1e6) - (b.order || 1e6) || a.name.localeCompare(b.name, "de"));
}
export const loadArtworks = async (categoryId) => (await all(`${LIST}&kategoriler=${categoryId}`)).map(toItem);
export const searchArtworks = async (text) => (await call(`${LIST}&per_page=30&search=${encodeURIComponent(text)}`)).map(toItem);

export const createCategory = (data) => call("/wp/v2/kategoriler", "POST", data).then(toCategory);
export const updateCategory = (id, data) => call(`/wp/v2/kategoriler/${id}`, "POST", data).then(toCategory);
export const deleteCategory = (id, target) => call("/bostanci/v1/kategori-sil", "POST", { kategori: id, hedef: target || 0 });
export const sortCategories = (ids) => call("/bostanci/v1/kategori-sirasi", "POST", { kategoriler: ids });

export const createArtwork = (categoryId, mediaId) =>
  call(`/wp/v2/eserler?${FIELDS}`, "POST", { status: "draft", title: "", featured_media: mediaId, kategoriler: [categoryId] }).then(toItem);
export const updateArtwork = (id, data) => call(`/wp/v2/eserler/${id}?${FIELDS}`, "POST", data).then(toItem);
export const saveLayout = (categoryId, rows) => call("/bostanci/v1/duzen", "POST", { kategori: categoryId, gruplar: rows });
export const moveToCategory = (ids, categoryId) => call("/bostanci/v1/tasi", "POST", { eserler: ids, kategori: categoryId });
export const trash = (ids) => call("/bostanci/v1/cop", "POST", { eserler: ids });
export const untrash = (ids) => call("/bostanci/v1/geri-al", "POST", { eserler: ids });

export const rebuildStatus = () => call("/bostanci/v1/yayin");
export const rebuildNow = (options) => call("/bostanci/v1/yayin", "POST", undefined, options);

/* Pages, settings and menu of the site ------------------------------------- */

const PAGE_FIELDS = "context=edit&_fields=id,slug,title,excerpt,content,gorsel";
const toPage = (p) => ({
  id: p.id,
  slug: p.slug,
  title: p.title.raw,
  excerpt: p.excerpt.raw,
  content: p.content.raw,
  html: p.content.rendered.trim(),
  image: p.gorsel,
});
/** Marks the text as one free text for WordPress, which then leaves the HTML as it is. */
export const wrapContent = (html) => (html ? `<!-- wp:freeform -->\n${html}\n<!-- /wp:freeform -->` : "");

export const loadPages = async () => (await call(`/wp/v2/pages?slug=ueber-mich,werke,kontakt,impressum,datenschutz&per_page=20&${PAGE_FIELDS}`)).map(toPage);
export const savePage = (id, data) => call(`/wp/v2/pages/${id}?${PAGE_FIELDS}`, "POST", data).then(toPage);
export const createPrivacyPage = (html) =>
  call(`/wp/v2/pages?${PAGE_FIELDS}`, "POST", { slug: "datenschutz", status: "publish", title: "Datenschutzerklärung", content: wrapContent(html) }).then(toPage);
export const loadSettings = () => call("/bostanci/v1/ayarlar");
export const saveSettings = (data) => call("/bostanci/v1/ayarlar", "POST", data);
export const loadMenu = () => call("/bostanci/v1/menu-duzen");
export const saveMenu = (rows) => call("/bostanci/v1/menu-duzen", "POST", { ogeler: rows });
export const updateAlt = (id, alt) => call(`/wp/v2/media/${id}?_fields=id`, "POST", { alt_text: alt });

export const uploadMedia = (file, name, onProgress) => uploadImage(file, name, onProgress).then((m) => m.id);

/** Uploads one file with progress (fetch cannot report upload progress): { id, source_url }. */
export function uploadImage(file, name, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${config.restUrl}wp/v2/media?_fields=id,source_url`);
    xhr.setRequestHeader("X-WP-Nonce", apiFetch.nonceMiddleware?.nonce || config.nonce);
    xhr.setRequestHeader("X-Bostanci-App", "1");
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.setRequestHeader("Content-Disposition", `attachment; filename="${name}"`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onerror = () => reject(new TypeError("network"));
    xhr.onload = () => {
      let body;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        body = null;
      }
      if (xhr.status === 201 && body?.id) resolve(body);
      else reject(body?.message ? body : new Error("Sunucu görseli işleyemedi. Tekrar deneyin."));
    };
    xhr.send(file);
  });
}

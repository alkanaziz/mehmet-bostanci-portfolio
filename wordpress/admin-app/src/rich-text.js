import * as api from "./api.js";
import { prepareImage } from "./prepare-image.js";

// TinyMCE comes with WordPress; it edits the text where it stands on the page.

const PLUGINS = "charmap colorpicker hr image link lists paste textcolor";
const TOOLBARS = [
  "undo redo | formatselect fontselect fontsizeselect | bold italic underline strikethrough | forecolor backcolor removeformat",
  "alignleft aligncenter alignright alignjustify | bullist numlist outdent indent blockquote | link unlink image bcmstable hr charmap",
];
const FONTS = [
  "Site yazısı (Arial)=arial,helvetica,sans-serif",
  "Georgia=georgia,serif",
  "Times New Roman=times new roman,times,serif",
  "Garamond=garamond,georgia,serif",
  "Verdana=verdana,geneva,sans-serif",
  "Tahoma=tahoma,geneva,sans-serif",
  "Trebuchet MS=trebuchet ms,helvetica,sans-serif",
  "Courier New=courier new,courier,monospace",
];
// The colours of the site first; "Custom" offers every other one.
const COLORS = [
  "303030", "Koyu gri", "600830", "Bordo", "6B7280", "Gri", "2563EB", "Mavi", "0F766E", "Petrol", "15803D", "Yeşil", "B45309", "Toprak", "DC2626", "Kırmızı",
  "000000", "Siyah", "9F1239", "Koyu kırmızı", "9CA3AF", "Açık gri", "1E3A8A", "Lacivert", "0891B2", "Turkuaz", "65A30D", "Açık yeşil", "F59E0B", "Sarı", "FFFFFF", "Beyaz",
];

/** Table button: insert, and change rows and columns of the table under the cursor. */
function addTableButton(editor) {
  const cell = () => editor.dom.getParent(editor.selection.getStart(), "td,th");
  const change = (fn) => () => {
    const current = cell();
    if (current) editor.undoManager.transact(() => fn(current, current.parentNode, editor.dom.getParent(current, "table")));
    editor.nodeChanged();
  };
  const newCell = () => editor.dom.create("td", {}, "<br>");
  // Below the paragraph with the cursor, so a table never splits a sentence.
  const insert = (rows, columns) => () =>
    editor.undoManager.transact(() => {
      const { dom } = editor;
      const body = editor.getBody();
      const table = dom.create("table", { style: "width: 100%;" }, `<tbody>${`<tr>${"<td><br></td>".repeat(columns)}</tr>`.repeat(rows)}</tbody>`);
      const block = dom.getParent(editor.selection.getEnd(), (n) => n.parentNode === body);
      if (block) dom.insertAfter(table, block);
      else body.append(table);
      if (!table.nextElementSibling) dom.insertAfter(dom.create("p", {}, "<br>"), table); // room to go on writing
      editor.addVisual(table);
      editor.selection.setCursorLocation(table.rows[0].cells[0], 0);
      editor.nodeChanged();
    });
  const addRow = (after) =>
    change((c, row) => {
      const next = editor.dom.create("tr");
      [...row.cells].forEach(() => next.append(newCell()));
      row[after ? "after" : "before"](next);
    });
  const addColumn = (after) =>
    change((c, row, table) => {
      const at = c.cellIndex;
      [...table.rows].forEach((r) => (r.cells[at] ? r.cells[at][after ? "after" : "before"](newCell()) : r.append(newCell())));
    });
  // Without its last row or column the whole table goes.
  const clean = (table) => {
    if (![...table.rows].some((r) => r.cells.length)) table.remove();
  };
  const item = (text, onclick) => ({ text, onclick, onPostRender() {
      const update = () => this.disabled(!cell());
      update();
      editor.on("NodeChange", update);
      this.on("remove", () => editor.off("NodeChange", update));
    } });
  editor.addButton("bcmstable", {
    type: "menubutton",
    text: "Tablo",
    icon: false,
    menu: [
      ...[[2, 2], [3, 2], [3, 3], [5, 3], [5, 4]].map(([r, c]) => ({ text: `${r} satır, ${c} sütun ekle`, onclick: insert(r, c) })),
      { text: "-" },
      item("Üste satır ekle", addRow(false)),
      item("Alta satır ekle", addRow(true)),
      item("Sola sütun ekle", addColumn(false)),
      item("Sağa sütun ekle", addColumn(true)),
      item("Satırı sil", change((c, row, table) => (row.remove(), clean(table)))),
      item("Sütunu sil", change((c, row, table) => { const at = c.cellIndex; [...table.rows].forEach((r) => r.cells[at]?.remove()); clean(table); })),
      item("Tabloyu sil", change((c, row, table) => table.remove())),
    ],
  });
}

async function upload(blobInfo, success, failure) {
  try {
    const { blob, name } = await prepareImage(new File([blobInfo.blob()], blobInfo.filename(), { type: blobInfo.blob().type }));
    success((await api.uploadImage(blob, name, () => {})).source_url);
  } catch (error) {
    failure(api.errorText(error));
  }
}

/** Puts the cursor behind the given number of characters. */
function placeCursor(editor, offset) {
  const walker = document.createTreeWalker(editor.getBody(), NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(), left = offset; node; node = walker.nextNode()) {
    if (left <= node.length) return editor.selection.setCursorLocation(node, left);
    left -= node.length;
  }
}

/** Starts editing inside `target`; resolves with { content(), remove() }. */
export async function startEditor({ target, toolbar, cursor, links, onChange }) {
  const { tinymce } = window;
  const language = Object.keys(tinymce.i18n?.data ?? {}).find((l) => l !== "en") || "tr";
  tinymce.addI18n(language, { "Link list": "Sitedeki sayfa" }); // missing in the WordPress translation
  const [editor] = await tinymce.init({
    target,
    inline: true,
    theme: "modern",
    language,
    fixed_toolbar_container: `#${toolbar.id}`,
    menubar: false,
    plugins: PLUGINS,
    toolbar: TOOLBARS,
    setup: addTableButton,
    block_formats: "Paragraf=p;Başlık=h2;Ara başlık=h3;Küçük başlık=h4",
    font_formats: FONTS.join(";"),
    fontsize_formats: "12px 14px 16px 18px 20px 24px 28px 36px 48px 64px",
    textcolor_map: COLORS,
    textcolor_cols: 8,
    entity_encoding: "raw",
    convert_urls: false,
    browser_spellcheck: true,
    link_list: links.map((l) => ({ title: l.title, value: l.path })),
    link_title: false,
    target_list: [{ title: "Aynı sekmede aç", value: "" }, { title: "Yeni sekmede aç", value: "_blank" }],
    image_dimensions: true,
    image_advtab: false,
    paste_data_images: true,
    images_upload_handler: upload,
    file_picker_types: "image",
    file_picker_callback(done) {
      const input = Object.assign(document.createElement("input"), { type: "file", accept: "image/*" });
      input.onchange = async () => {
        const { notificationManager } = tinymce.activeEditor;
        const note = notificationManager.open({ text: "Görsel yükleniyor…", type: "info", closeButton: false });
        try {
          const { blob, name } = await prepareImage(input.files[0]);
          const image = await api.uploadImage(blob, name, () => {});
          done(image.source_url, { alt: "" });
        } catch (error) {
          notificationManager.open({ text: api.errorText(error), type: "error" });
        } finally {
          note.close();
        }
      };
      input.click();
    },
  });
  editor.on("input change undo redo ExecCommand SetContent", () => onChange(editor.isDirty() || editor.undoManager.hasUndo()));
  editor.focus();
  if (!toolbar.hasChildNodes()) editor.fire("focus"); // draws the toolbar even if the window is not active
  // TinyMCE translates the tooltips, but not the names for screen readers.
  for (const el of toolbar.querySelectorAll("[aria-label]")) el.setAttribute("aria-label", tinymce.translate(el.getAttribute("aria-label")));
  placeCursor(editor, cursor);
  return {
    async content() {
      await new Promise((resolve) => editor.uploadImages(resolve)); // images pasted into the text
      const html = editor.getContent();
      return editor.dom.isEmpty(editor.getBody()) ? "" : html;
    },
    remove: () => editor.remove(),
  };
}

import assert from "node:assert/strict";
import { test } from "node:test";
import { descriptionToHtml, pathToRoute, toRows, toTree } from "./site-model.js";

test("old plain descriptions become HTML, rich ones stay", () => {
  assert.equal(descriptionToHtml("<strong>Titel</strong>\n\nEins\n\nZwei <a href='#'>x</a>"), "<h2>Titel</h2>\n<p>Eins</p>\n<p>Zwei <a href='#'>x</a></p>");
  assert.equal(descriptionToHtml('<p style="color:red">x</p>'), '<p style="color:red">x</p>');
  assert.equal(descriptionToHtml(""), "");
});

test("site paths lead to the screen that edits them", () => {
  const categories = [{ id: 2, slug: "aquarelle" }, { id: 6, slug: "workshop" }];
  const go = (p) => pathToRoute(p, categories);
  assert.equal(go("/"), "/");
  assert.equal(go("/ueber-mich/"), "/sayfa/ueber-mich");
  assert.equal(go("/werke/"), "/sayfa/werke");
  assert.equal(go("/werke/aquarelle/"), "/kategori/2");
  assert.equal(go("/workshop/"), "/kategori/6");
  assert.equal(go("https://www.instagram.com/x"), null);
});

test("menu survives tree and back", () => {
  const items = [
    { id: 1, parent: 0, type: "link", object: 0, title: "Home", path: "/" },
    { id: 2, parent: 0, type: "page", object: 9, title: "Werke", path: "/werke/" },
    { id: 3, parent: 2, type: "category", object: 4, title: "Logo", path: "/werke/logo/" },
  ];
  const tree = toTree(items);
  tree.push({ id: -1, type: "link", object: 0, title: " Neu ", path: "https://a.de", children: [] });
  assert.deepEqual(toRows(tree).map((r) => [r.id, r.parent, r.title]), [[1, -1, "Home"], [2, -1, "Werke"], [3, 1, "Logo"], [0, -1, "Neu"]]);
});

// node --test wordpress/admin-app/src
import assert from "node:assert/strict";
import { test } from "node:test";
import * as m from "./wall-model.js";

const it = (id, status = "publish") => ({ id, status });
const wall = (...rows) => rows.map((r) => [].concat(r).map((id) => it(id)));
const ids = (u) => JSON.stringify(m.toIds(u));
const same = (actual, ...rows) => assert.equal(ids(actual), JSON.stringify(rows.map((r) => [].concat(r))));

test("toUnits follows the site: order, newest first on ties, groups at first member", () => {
  const a = (id, order, group = "", date = "2026-01-01") => ({ id, order, group, date });
  same(m.toUnits([a(1, 5), a(2, 1, "X"), a(3, 3), a(4, 9, "X")]), [2, 4], 3, 1);
  same(m.toUnits([a(1, 0, "", "2026-01-01"), a(2, 0, "", "2026-02-01")]), 2, 1);
});
test("move a single between rows", () => {
  same(m.moveItems(wall(1, 2, 3), [3], { type: "gap", key: "u1", side: "before" }), 3, 1, 2);
  same(m.moveItems(wall(1, 2, 3), [1], { type: "gap", key: "u2", side: "after" }), 2, 1, 3);
  same(m.moveItems(wall(1, 2, 3), [2], { type: "gap", key: "u2", side: "after" }), 1, 2, 3);
});
test("a complete group stays together, a part of it becomes single", () => {
  same(m.moveItems(wall([1, 2], 3), [1, 2], { type: "gap", key: "u3", side: "after" }), 3, [1, 2]);
  same(m.moveItems(wall([1, 2, 4], 3), [2], { type: "gap", key: "u3", side: "after" }), [1, 4], 3, 2);
  same(m.moveItems(wall([1, 2], 3), [1], { type: "gap", key: "u1", side: "before" }), 1, 2, 3);
});
test("into and within a group", () => {
  same(m.moveItems(wall([1, 2], 3), [3], { type: "group", key: "u1", itemId: 1, side: "after" }), [1, 3, 2]);
  same(m.moveItems(wall([1, 2, 3]), [1], { type: "group", key: "u1", itemId: 3, side: "after" }), [2, 3, 1]);
  same(m.moveItems(wall([1, 2], [3, 4]), [3, 4], { type: "group", key: "u1", itemId: 2, side: "after" }), [1, 2, 3, 4]);
  same(m.moveItems(wall([1, 2]), [1, 2], { type: "group", key: "u1", itemId: 2, side: "after" }), [1, 2]);
});
test("group, ungroup", () => {
  same(m.groupItems(wall(1, 2, 3, 4), [2, 4]), 1, [2, 4], 3);
  same(m.groupItems(wall([1, 2], 3), [2, 3]), [2, 3], 1);
  same(m.groupItems(wall(1, 2), [1]), 1, 2);
  same(m.ungroupItems(wall([1, 2, 3], 4), [2]), [1, 3], 2, 4);
  same(m.ungroupItems(wall([1, 2], 4), [1, 2]), 1, 2, 4);
});
test("nudge rows and inside groups", () => {
  same(m.nudge(wall(1, 2, 3), 3, "first"), 3, 1, 2);
  same(m.nudge(wall(1, 2, 3), 1, "prev"), 1, 2, 3);
  same(m.nudge(wall([1, 2], 3), 1, "next"), [2, 1], 3);
  same(m.nudge(wall([1, 2], 3), 1, "next", true), 3, [1, 2]);
});
test("site pages skip drafts", () => {
  const units = [[it(1, "draft")], ...Array.from({ length: 7 }, (_, i) => [it(i + 2)])];
  assert.deepEqual(m.sitePages(units), [null, 1, 1, 1, 1, 1, 1, 2]);
});

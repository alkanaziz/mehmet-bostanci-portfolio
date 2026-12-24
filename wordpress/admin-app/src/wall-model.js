// The wall as data: a list of rows ("units"). One artwork alone is a row, a group
// is a row with several artworks, exactly as on the site. All functions are pure
// and return new arrays; items are { id, ... }.

/** Rows shown per gallery page on the site (GROUPS_PER_PAGE in src/components/Gallery.js). */
export const SITE_ROWS_PER_PAGE = 6;

export const unitKey = (unit) => `u${unit[0].id}`;
export const flatten = (units) => units.flat();
export const toIds = (units) => units.map((unit) => unit.map((item) => item.id));

/** Artworks from WordPress -> rows (same rules as getGalleryGroups in src/lib/cms.js). */
export function toUnits(items) {
  const sorted = [...items].sort((a, b) => a.order - b.order || b.date.localeCompare(a.date));
  const rows = new Map();
  for (const item of sorted) {
    const key = item.group || `single-${item.id}`;
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(item);
  }
  return [...rows.values()];
}

const without = (units, ids) => units.map((u) => u.filter((i) => !ids.has(i.id))).filter((u) => u.length);

/**
 * Moves artworks. Completely moved groups stay groups, artworks taken out of a
 * group become single rows.
 * target: { type: "gap", key, side } next to a row, or
 *         { type: "group", key, itemId, side } inside a group next to an artwork.
 */
export function moveItems(units, idList, target) {
  const ids = new Set(idList);
  const targetUnit = units.find((u) => unitKey(u) === target.key);
  if (!targetUnit) return units;

  const moved = units.flatMap((unit) => {
    const picked = unit.filter((i) => ids.has(i.id));
    if (!picked.length) return [];
    return picked.length === unit.length ? [picked] : picked.map((i) => [i]);
  });

  if (target.type === "group") {
    const rest = targetUnit.filter((i) => !ids.has(i.id));
    if (!rest.length) return units; // the whole group onto itself
    // Anchor: the artwork next to the drop position that is not being moved itself.
    const at = targetUnit.findIndex((i) => i.id === target.itemId) + (target.side === "after" ? 1 : 0);
    const index = targetUnit.slice(0, at).filter((i) => !ids.has(i.id)).length;
    const next = [...rest.slice(0, index), ...moved.flat(), ...rest.slice(index)];
    return without(units, ids).map((u) => (u[0].id === rest[0].id ? next : u));
  }

  const at = units.indexOf(targetUnit) + (target.side === "after" ? 1 : 0);
  const before = without(units.slice(0, at), ids);
  const after = without(units.slice(at), ids);
  return [...before, ...moved, ...after];
}

/** Puts the selected artworks into one group, at the position of the first one. */
export function groupItems(units, idList) {
  const ids = new Set(idList);
  const picked = flatten(units).filter((i) => ids.has(i.id));
  if (picked.length < 2) return units;
  const result = [];
  let placed = false;
  for (const unit of units) {
    const rest = unit.filter((i) => !ids.has(i.id));
    if (rest.length !== unit.length && !placed) {
      result.push(picked);
      placed = true;
    }
    if (rest.length) result.push(rest);
  }
  return result;
}

/** Takes artworks out of their groups; they follow the group as single rows. */
export function ungroupItems(units, idList) {
  const ids = new Set(idList);
  return units.flatMap((unit) => {
    if (unit.length < 2) return [unit];
    const rest = unit.filter((i) => !ids.has(i.id));
    const out = unit.filter((i) => ids.has(i.id)).map((i) => [i]);
    return rest.length ? [rest, ...out] : out;
  });
}

/**
 * Keyboard / menu alternative to dragging. where: "prev" | "next" | "first" | "last".
 * Inside a group the artwork moves within the group; a row moves among the rows.
 */
export function nudge(units, id, where, wholeRow = false) {
  const row = units.findIndex((u) => u.some((i) => i.id === id));
  if (row < 0) return units;
  const list = !wholeRow && units[row].length > 1 ? units[row] : units;
  const from = list === units ? row : units[row].findIndex((i) => i.id === id);
  const to = { prev: from - 1, next: from + 1, first: 0, last: list.length - 1 }[where];
  if (to < 0 || to >= list.length || to === from) return units;
  const next = [...list];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return list === units ? next : units.map((u, i) => (i === row ? next : u));
}

export const removeItems = (units, idList) => without(units, new Set(idList));
export const updateItem = (units, id, patch) =>
  units.map((u) => (u.some((i) => i.id === id) ? u.map((i) => (i.id === id ? { ...i, ...patch } : i)) : u));

/** Site page number per row; rows without a published artwork are not on the site (null). */
export function sitePages(units) {
  let row = 0;
  return units.map((unit) => (unit.some((i) => i.status === "publish") ? Math.floor(row++ / SITE_ROWS_PER_PAGE) + 1 : null));
}

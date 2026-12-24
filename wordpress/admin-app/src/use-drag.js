import { useEffect, useRef, useState } from "./react.js";

// Drag and drop with pointer events, for mouse and touch (long press). The drop
// position is only shown while dragging; the list changes once, on drop.
//
// Markup inside `container`: rows carry data-unit="<key>" (and data-group if they
// hold several artworks), artworks inside carry data-item="<id>".

const START_DISTANCE = 6;
const LONG_PRESS = 280;
const SCROLL_EDGE = 90;

/** Row (and artwork in a group) next to the pointer. */
function locate(container, x, y, intoGroups) {
  let best = null;
  for (const node of container.querySelectorAll("[data-unit]")) {
    const r = node.getBoundingClientRect();
    if (intoGroups && node.dataset.group && x > r.left + 14 && x < r.right - 14 && y > r.top && y < r.bottom) {
      let near = null;
      for (const item of node.querySelectorAll("[data-item]")) {
        const q = item.getBoundingClientRect();
        const dx = Math.max(q.left - x, 0, x - q.right);
        const dy = Math.max(q.top - y, 0, y - q.bottom);
        const d = dx + dy * 3;
        if (!near || d < near.d) near = { d, itemId: Number(item.dataset.item), side: x < (q.left + q.right) / 2 ? "before" : "after" };
      }
      return { type: "group", key: node.dataset.unit, itemId: near.itemId, side: near.side };
    }
    const dx = Math.max(r.left - x, 0, x - r.right);
    const dy = Math.max(r.top - y, 0, y - r.bottom);
    const d = dx + dy * 3; // prefer the same line
    if (!best || d < best.d) best = { d, type: "gap", key: node.dataset.unit, side: x < (r.left + r.right) / 2 ? "before" : "after" };
  }
  if (best) delete best.d;
  return best;
}

/**
 * Returns [drag, start]. drag = { ids, target } while dragging, else null.
 * start(event, payload): call from onPointerDown; payload = { ids, preview, intoGroups }.
 */
export function useDrag(containerRef, onDrop) {
  const [drag, setDrag] = useState(null);
  const session = useRef(null);
  const drop = useRef(onDrop);
  drop.current = onDrop;

  useEffect(() => () => session.current?.end(false), []);

  function start(event, payload) {
    if (event.button !== 0 || session.current) return;
    const touch = event.pointerType !== "mouse";
    const origin = { x: event.clientX, y: event.clientY };
    const id = event.pointerId;
    let point = origin;
    let active = false;
    let ghost = null;
    let target = null;
    let frame = 0;
    let timer = 0;

    const update = () => {
      ghost.style.transform = `translate(${point.x + 12}px, ${point.y + 12}px)`;
      const next = locate(containerRef.current, point.x, point.y, payload.intoGroups);
      if (JSON.stringify(next) !== JSON.stringify(target)) {
        target = next;
        setDrag({ ids: payload.ids, target });
      }
    };
    const scroll = () => {
      const above = SCROLL_EDGE - point.y;
      const below = point.y - (window.innerHeight - SCROLL_EDGE);
      const by = above > 0 ? -above / 6 : below > 0 ? below / 6 : 0;
      if (by) {
        window.scrollBy(0, by);
        update();
      }
      frame = requestAnimationFrame(scroll);
    };
    const begin = () => {
      active = true;
      ghost = document.createElement("div");
      ghost.className = "bcms-ghost";
      if (payload.preview) ghost.append(Object.assign(new Image(), { src: payload.preview, alt: "" }));
      if (payload.ids.length > 1) ghost.append(Object.assign(document.createElement("span"), { textContent: payload.ids.length }));
      document.body.append(ghost);
      document.documentElement.classList.add("bcms-dragging");
      if (touch) navigator.vibrate?.(15);
      update();
      frame = requestAnimationFrame(scroll);
    };
    const move = (e) => {
      if (e.pointerId !== id) return;
      point = { x: e.clientX, y: e.clientY };
      if (active) return update();
      const far = Math.hypot(point.x - origin.x, point.y - origin.y) > START_DISTANCE;
      if (far && touch) end(false); // scrolling, not dragging
      else if (far) begin();
    };
    const up = (e) => e.pointerId === id && end(true);
    const cancel = (e) => e.pointerId === id && end(false);
    const key = (e) => {
      if (e.key === "Escape" && active) {
        e.stopPropagation();
        end(false);
      }
    };
    const blockScroll = (e) => active && e.preventDefault();
    const blockClick = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };

    function end(commit) {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("touchmove", blockScroll);
      ghost?.remove();
      document.documentElement.classList.remove("bcms-dragging");
      session.current = null;
      if (!active) return;
      // The click that follows a drag must not open the artwork.
      window.addEventListener("click", blockClick, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", blockClick, true), 50);
      setDrag(null);
      if (commit && target) drop.current(payload.ids, target);
    }

    session.current = { end };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key, true);
    window.addEventListener("touchmove", blockScroll, { passive: false });
    if (touch) timer = setTimeout(begin, LONG_PRESS);
  }

  return [drag, start];
}

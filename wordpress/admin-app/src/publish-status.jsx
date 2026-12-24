import { createElement, useCallback, useEffect, useRef, useState } from "./react.js";
import * as api from "./api.js";

const DELAY = (window.BostanciEserler?.rebuildDelay || 60) * 1000;

/**
 * Collects changes: the site is rebuilt once, a minute after the last change, or
 * when the page is closed. busy: uploads are running, so wait.
 */
export default function PublishStatus({ busy, hidden }) {
  const [state, setState] = useState({ kind: "idle" }); // idle | waiting | sending | started | error
  const timer = useRef(0);
  const waiting = useRef(false);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  const show = (status) => {
    waiting.current = false;
    setState(status.son?.ok ? { kind: "started", time: status.son.zaman } : { kind: "error", text: status.son?.mesaj });
  };

  const publish = useCallback(async () => {
    clearTimeout(timer.current);
    if (busyRef.current) {
      timer.current = setTimeout(publish, 5000);
      return;
    }
    waiting.current = false;
    setState({ kind: "sending" });
    try {
      const status = await api.rebuildNow();
      if (!waiting.current) show(status); // a change in the meantime starts a new wait
    } catch (error) {
      setState({ kind: "error", text: api.errorText(error) });
    }
  }, []);

  const wait = useCallback(() => {
    waiting.current = true;
    setState({ kind: "waiting" });
    clearTimeout(timer.current);
    timer.current = setTimeout(publish, DELAY);
  }, [publish]);

  useEffect(() => {
    const off = api.onChange(wait);
    api.rebuildStatus().then((s) => (s.bekliyor ? wait() : s.son && !s.son.ok && show(s)), () => {});
    const leave = () => {
      if (waiting.current) {
        waiting.current = false;
        api.rebuildNow({ keepalive: true }).catch(() => {});
      }
    };
    window.addEventListener("pagehide", leave);
    return () => {
      off();
      clearTimeout(timer.current);
      window.removeEventListener("pagehide", leave);
    };
  }, [wait]);

  if (hidden) return null;
  const time = state.time && new Date(state.time * 1000).toLocaleTimeString("tr", { hour: "2-digit", minute: "2-digit" });
  return (
    <p className={`bcms-publish is-${state.kind}`} role="status">
      {state.kind === "idle" && "Site güncel"}
      {state.kind === "waiting" && "Kaydedildi. Site birazdan güncellenecek."}
      {state.kind === "sending" && "Site güncellemesi başlatılıyor…"}
      {state.kind === "started" && `Site güncelleniyor (${time}). Birkaç dakika sürer.`}
      {state.kind === "error" && `Site güncellenemedi. ${state.text || ""}`}
      {(state.kind === "waiting" || state.kind === "error") && (
        <button type="button" onClick={publish}>
          {state.kind === "error" ? "Tekrar dene" : "Şimdi güncelle"}
        </button>
      )}
    </p>
  );
}

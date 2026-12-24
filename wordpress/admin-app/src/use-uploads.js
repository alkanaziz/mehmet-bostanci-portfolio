import { useEffect, useRef, useState } from "./react.js";
import * as api from "./api.js";
import { prepareImage } from "./prepare-image.js";

let nextId = 1;

/**
 * Upload queue of one category. One file at a time: the webhosting has two PHP
 * processes and the panel needs one of them. onDone(item, position in the batch).
 */
export function useUploads(categoryId, onDone, onFinished) {
  const [queue, setQueue] = useState([]); // { id, name, preview, state, progress, error, file, mediaId }
  const running = useRef(false);
  const pending = useRef([]);
  const done = useRef(0);
  const callbacks = useRef();
  callbacks.current = { onDone, onFinished };

  const patch = (id, data) => setQueue((q) => q.map((u) => (u.id === id ? { ...u, ...data } : u)));
  const remove = (upload) => {
    URL.revokeObjectURL(upload.preview);
    setQueue((q) => q.filter((u) => u.id !== upload.id));
  };

  async function run() {
    if (running.current) return;
    running.current = true;
    while (pending.current.length) {
      const upload = pending.current.shift();
      try {
        if (!upload.mediaId) {
          patch(upload.id, { state: "preparing", error: "" });
          const { blob, name } = await prepareImage(upload.file);
          patch(upload.id, { state: "uploading", progress: 0 });
          upload.mediaId = await api.uploadMedia(blob, name, (progress) => patch(upload.id, { progress, state: progress >= 1 ? "processing" : "uploading" }));
        }
        const item = await api.createArtwork(categoryId, upload.mediaId);
        callbacks.current.onDone(item, done.current++);
        remove(upload);
      } catch (error) {
        patch(upload.id, { state: "error", error: api.errorText(error) });
      }
    }
    running.current = false;
    const count = done.current;
    done.current = 0;
    if (count) callbacks.current.onFinished(count);
  }

  function add(files) {
    const uploads = files.map((file) => ({ id: nextId++, name: file.name, file, preview: URL.createObjectURL(file), state: "waiting", progress: 0, error: "" }));
    pending.current.push(...uploads);
    setQueue((q) => [...q, ...uploads]);
    run();
  }
  function retry(upload) {
    patch(upload.id, { state: "waiting", error: "" });
    pending.current.push(upload);
    run();
  }

  const active = queue.some((u) => u.state !== "error");
  useEffect(() => {
    if (!active) return;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);

  return { queue, active, add, retry, remove };
}

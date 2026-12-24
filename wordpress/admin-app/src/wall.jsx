import { createElement, Fragment, useCallback, useEffect, useMemo, useRef, useState } from "./react.js";
import * as api from "./api.js";
import { CategoryDialog, ChooseCategory } from "./category-dialogs.jsx";
import { DeleteCategory } from "./categories.jsx";
import { Button, Confirm, Icon, LoadError, Menu, plainTitle, ratio, thumb } from "./ui.jsx";
import { useDrag } from "./use-drag.js";
import { useUploads } from "./use-uploads.js";
import * as model from "./wall-model.js";
import WorkDialog from "./work-dialog.jsx";

const lower = (text) => text.toLocaleLowerCase("de");

/** All artworks of one category: upload, order, groups, captions. */
export default function Wall({ category, categories, setCategories, reload, workId, open, notify, setBusy }) {
  const [units, setUnits] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const [filter, setFilter] = useState("");
  const [dialog, setDialog] = useState(null);
  const [fileOver, setFileOver] = useState(false);
  const wallRef = useRef(null);
  const fileRef = useRef(null);
  const unitsRef = useRef([]);
  const saving = useRef(Promise.resolve());
  const lastPicked = useRef(null);

  const apply = (next) => {
    unitsRef.current = next;
    setUnits(next);
  };

  const load = useCallback(async () => {
    setLoadError("");
    try {
      apply(model.toUnits(await api.loadArtworks(category.id)));
    } catch (error) {
      setLoadError(api.errorText(error));
    }
  }, [category.id]);

  useEffect(() => {
    setUnits(null);
    setSelected(new Set());
    setFilter("");
    load();
  }, [load]);

  // Saves run one after the other; only the newest wall is sent.
  function save(next) {
    saving.current = saving.current.then(async () => {
      if (unitsRef.current !== next) return;
      try {
        await api.saveLayout(category.id, model.toIds(next));
      } catch (error) {
        notify({ text: `Sıra kaydedilemedi. ${api.errorText(error)}`, error: true });
        await load();
      }
    });
    return saving.current;
  }
  function change(next, text) {
    const previous = unitsRef.current;
    if (next === previous || JSON.stringify(model.toIds(next)) === JSON.stringify(model.toIds(previous))) return;
    apply(next);
    save(next);
    if (text) {
      notify({
        text,
        undo: () => {
          // Rebuild the earlier arrangement from the current artworks (captions may have changed).
          const now = new Map(model.flatten(unitsRef.current).map((i) => [i.id, i]));
          const known = new Set(model.flatten(previous).map((i) => i.id));
          const back = previous.map((u) => u.map((i) => now.get(i.id)).filter(Boolean)).filter((u) => u.length);
          const added = unitsRef.current.map((u) => u.filter((i) => !known.has(i.id))).filter((u) => u.length);
          const restored = [...added, ...back];
          apply(restored);
          save(restored);
        },
      });
    }
  }

  const [drag, startDrag] = useDrag(wallRef, (ids, target) => {
    change(model.moveItems(unitsRef.current, ids, target), target.type === "group" ? "Gruba eklendi." : "Sıra kaydedildi.");
  });

  const uploads = useUploads(
    category.id,
    (item, position) => apply([...unitsRef.current.slice(0, position), [item], ...unitsRef.current.slice(position)]),
    (count) => {
      save(unitsRef.current);
      notify({ text: `${count} görsel yüklendi. Açıklamalarını yazıp yayınlayın.` });
      reload();
    },
  );
  useEffect(() => setBusy(uploads.active), [uploads.active]);
  useEffect(() => () => setBusy(false), []);

  function addFiles(fileList) {
    const files = [...fileList].filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic)$/i.test(f.name));
    const skipped = fileList.length - files.length;
    if (files.length) uploads.add(files);
    if (files.length && skipped) notify({ text: `${skipped} dosya görsel olmadığı için atlandı.` });
    if (!files.length) notify({ text: "Burada yalnızca görsel dosyaları yüklenebilir.", error: true });
  }

  // Files can be dropped anywhere on the page.
  useEffect(() => {
    // A file dropped into an open text or a dialog belongs there.
    const isFile = (e) => e.dataTransfer?.types.includes("Files") && !document.querySelector(".edit-zone.is-editing, dialog[open]");
    let depth = 0;
    const enter = (e) => isFile(e) && ++depth && setFileOver(true);
    const leave = (e) => isFile(e) && --depth <= 0 && ((depth = 0), setFileOver(false));
    const over = (e) => isFile(e) && e.preventDefault();
    const drop = (e) => {
      if (!isFile(e)) return;
      e.preventDefault();
      depth = 0;
      setFileOver(false);
      addFiles(e.dataTransfer.files);
    };
    const pairs = [["dragenter", enter], ["dragleave", leave], ["dragover", over], ["drop", drop]];
    pairs.forEach(([name, fn]) => window.addEventListener(name, fn));
    return () => pairs.forEach(([name, fn]) => window.removeEventListener(name, fn));
  }, [category.id]);

  useEffect(() => {
    if (!selected.size) return;
    const key = (e) => e.key === "Escape" && !document.querySelector("dialog[open], .bcms-menu.is-open") && setSelected(new Set());
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [selected.size]);

  const items = useMemo(() => (units ? model.flatten(units) : []), [units]);
  const pages = useMemo(() => (units ? model.sitePages(units) : []), [units]);
  const query = lower(filter.trim());
  const matches = query ? items.filter((i) => lower(i.title).includes(query)) : null;
  const active = items.find((i) => i.id === workId);
  const readyDrafts = items.filter((i) => i.status === "draft" && i.title.trim());
  const picked = items.filter((i) => selected.has(i.id));

  function toggle(id, range) {
    const next = new Set(selected);
    const order = (matches ?? items).map((i) => i.id);
    if (range && order.includes(lastPicked.current)) {
      const [a, b] = [order.indexOf(lastPicked.current), order.indexOf(id)].sort((x, y) => x - y);
      order.slice(a, b + 1).forEach((x) => next.add(x));
    } else if (!next.delete(id)) next.add(id);
    lastPicked.current = id;
    setSelected(next);
  }
  const clear = () => setSelected(new Set());
  const patch = (item) => apply(model.updateItem(unitsRef.current, item.id, item));

  async function saveCaption(item, title) {
    try {
      patch(await api.updateArtwork(item.id, { title }));
    } catch (error) {
      notify({ text: `Açıklama kaydedilemedi. ${api.errorText(error)}`, error: true });
      throw error;
    }
  }
  async function publish(list) {
    let count = 0;
    try {
      for (const item of list) {
        patch(await api.updateArtwork(item.id, { status: "publish" }));
        count++;
      }
      notify({ text: count === 1 ? "Eser yayınlandı." : `${count} eser yayınlandı.` });
    } catch (error) {
      notify({ text: `${count} eser yayınlandı, sonra hata oluştu. ${api.errorText(error)}`, error: true });
    }
    clear();
    reload();
  }

  async function remove(ids) {
    const previous = unitsRef.current;
    apply(model.removeItems(previous, ids));
    clear();
    if (active && ids.includes(active.id)) open(category.id);
    try {
      await saving.current;
      await api.trash(ids);
      reload();
      notify({
        text: ids.length === 1 ? "Eser çöp kutusuna taşındı." : `${ids.length} eser çöp kutusuna taşındı.`,
        undo: async () => {
          try {
            await api.untrash(ids);
            apply(model.toUnits(await api.loadArtworks(category.id)));
            reload();
          } catch (error) {
            notify({ text: api.errorText(error), error: true });
          }
        },
      });
    } catch (error) {
      notify({ text: `Silinemedi. ${api.errorText(error)}`, error: true });
      load();
    }
  }

  async function moveTo(ids, targetId) {
    setDialog(null);
    try {
      await saving.current;
      await api.moveToCategory(ids, targetId);
      apply(model.removeItems(unitsRef.current, ids));
      clear();
      reload();
      notify({ text: `${ids.length} eser ${categories.find((c) => c.id === targetId).name} kategorisine taşındı.` });
    } catch (error) {
      notify({ text: `Taşınamadı. ${api.errorText(error)}`, error: true });
    }
  }

  async function setCover(item) {
    try {
      const saved = await api.updateCategory(category.id, { meta: { kapak: item.image.id } });
      setCategories(categories.map((c) => (c.id === saved.id ? saved : c)));
      notify({ text: "Kategori kapağı değiştirildi." });
    } catch (error) {
      notify({ text: api.errorText(error), error: true });
    }
  }

  const shared = { selected, toggle, drag, startDrag, openWork: (id) => open(category.id, id), saveCaption, publish, canDrag: !matches };
  const work = (item, unit, number) => (
    <Work
      key={item.id}
      item={item}
      number={number}
      {...shared}
      menu={[
        { label: "Düzenle", onSelect: () => open(category.id, item.id) },
        ...(matches
          ? []
          : [
              { label: "Öne taşı", onSelect: () => change(model.nudge(unitsRef.current, item.id, "prev"), "Sıra kaydedildi.") },
              { label: "Sona doğru taşı", onSelect: () => change(model.nudge(unitsRef.current, item.id, "next"), "Sıra kaydedildi.") },
              { label: unit.length > 1 ? "Grubun başına taşı" : "En başa taşı", onSelect: () => change(model.nudge(unitsRef.current, item.id, "first"), "Sıra kaydedildi.") },
              { label: unit.length > 1 ? "Grubun sonuna taşı" : "En sona taşı", onSelect: () => change(model.nudge(unitsRef.current, item.id, "last"), "Sıra kaydedildi.") },
            ]),
        unit.length > 1 && { label: "Gruptan çıkar", onSelect: () => change(model.ungroupItems(unitsRef.current, [item.id]), "Gruptan çıkarıldı.") },
        { label: "Sil", danger: true, onSelect: () => remove([item.id]) },
      ]}
    />
  );

  return (
    <Fragment>
      <header className="bcms-bar">
        <div className="bcms-crumbs">
          <h1>
            <select aria-label="Kategori değiştir" value={category.id} onChange={(e) => open(Number(e.target.value))} style={{ "--chars": category.name.length }}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </h1>
        </div>
        {items.length > 0 && (
          <label className="bcms-search">
            <Icon name="search" />
            <input type="search" value={filter} placeholder={`${items.length} eserde ara`} aria-label="Bu kategoride ara" onChange={(e) => setFilter(e.target.value)} />
          </label>
        )}
        <Button onClick={() => setDialog({ type: "category" })}>Ad ve kapak</Button>
        <Button kind="primary" icon="upload" onClick={() => fileRef.current.click()}>
          Görsel yükle
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </header>

      {uploads.queue.length > 0 && <UploadList uploads={uploads} />}

      {readyDrafts.length > 1 && (
        <p className="bcms-notice">
          {readyDrafts.length} taslağın açıklaması hazır.
          <button type="button" onClick={() => publish(readyDrafts)}>
            Hepsini yayınla
          </button>
        </p>
      )}

      {loadError ? (
        <LoadError text={loadError} onRetry={load} />
      ) : !units ? (
        <Loading />
      ) : matches ? (
        matches.length ? (
          <div className="bcms-wall is-plain">{matches.map((i) => work(i, [i]))}</div>
        ) : (
          <div className="bcms-empty">
            <h2>Eser bulunamadı</h2>
            <p>“{filter.trim()}” bu kategorideki hiçbir açıklamada geçmiyor.</p>
            <Button onClick={() => setFilter("")}>Aramayı temizle</Button>
          </div>
        )
      ) : !units.length && !uploads.queue.length ? (
        <button type="button" className="bcms-empty is-drop" onClick={() => fileRef.current.click()}>
          <Icon name="upload" />
          <strong>Görselleri buraya bırakın</strong>
          <span>ya da bilgisayarınızdan seçin. Birden fazla dosya seçebilirsiniz.</span>
        </button>
      ) : (
        <div className={`bcms-wall ${selected.size ? "has-selection" : ""}`} ref={wallRef}>
          {units.map((unit, i) => {
            const key = model.unitKey(unit);
            const mark = drag?.target?.type === "gap" && drag.target.key === key ? `drop-${drag.target.side}` : "";
            const newPage = pages[i] > 1 && pages[i] !== pages.slice(0, i).findLast((p) => p);
            return (
              <Fragment key={key}>
                {newPage && <p className="bcms-page-break">Sitede {pages[i]}. sayfa</p>}
                {unit.length === 1 ? (
                  <div className={`bcms-row ${mark}`} data-unit={key}>
                    {work(unit[0], unit, i + 1)}
                  </div>
                ) : (
                  <section
                    className={`bcms-row bcms-mount ${mark} ${drag?.target?.type === "group" && drag.target.key === key ? "is-target" : ""}`}
                    data-unit={key}
                    data-group="1"
                    aria-label={`Grup, ${unit.length} eser`}
                  >
                    <header>
                      <span
                        className="bcms-mount-grip"
                        title="Grubu sürükleyin"
                        onPointerDown={(e) => startDrag(e, { ids: unit.map((x) => x.id), preview: thumb(unit[0].image), intoGroups: false })}
                      >
                        <b>{i + 1}</b> Grup, {unit.length} eser
                      </span>
                      <Menu
                        label="Grup işlemleri"
                        items={[
                          { label: "Öne taşı", onSelect: () => change(model.nudge(unitsRef.current, unit[0].id, "prev", true), "Sıra kaydedildi.") },
                          { label: "Sona doğru taşı", onSelect: () => change(model.nudge(unitsRef.current, unit[0].id, "next", true), "Sıra kaydedildi.") },
                          { label: "En başa taşı", onSelect: () => change(model.nudge(unitsRef.current, unit[0].id, "first", true), "Sıra kaydedildi.") },
                          { label: "Hepsini seç", onSelect: () => setSelected(new Set([...selected, ...unit.map((x) => x.id)])) },
                          { label: "Grubu dağıt", onSelect: () => change(model.ungroupItems(unitsRef.current, unit.map((x) => x.id)), "Grup dağıtıldı.") },
                        ]}
                      />
                    </header>
                    <div className="bcms-mount-works">{unit.map((x) => work(x, unit))}</div>
                  </section>
                )}
              </Fragment>
            );
          })}
        </div>
      )}

      {picked.length > 0 && (
        <div className="bcms-selection" role="toolbar" aria-label="Seçili eserler">
          <strong>{picked.length} seçildi</strong>
          {picked.length > 1 && <Button onClick={() => (change(model.groupItems(unitsRef.current, [...selected]), "Gruplandı."), clear())}>Grupla</Button>}
          {units.some((u) => u.length > 1 && u.some((i) => selected.has(i.id))) && (
            <Button onClick={() => (change(model.ungroupItems(unitsRef.current, [...selected]), "Gruptan çıkarıldı."), clear())}>Gruptan çıkar</Button>
          )}
          {picked.some((i) => i.status === "draft" && i.title.trim()) && (
            <Button onClick={() => publish(picked.filter((i) => i.status === "draft" && i.title.trim()))}>Yayınla</Button>
          )}
          {categories.length > 1 && <Button onClick={() => setDialog({ type: "move" })}>Kategoriye taşı</Button>}
          <Button kind="danger" onClick={() => (picked.length > 1 ? setDialog({ type: "trash" }) : remove([picked[0].id]))}>
            Sil
          </Button>
          <Button kind="quiet" onClick={clear}>
            Seçimi bırak
          </Button>
        </div>
      )}

      {active && (
        <WorkDialog
          item={active}
          category={category}
          hasPrevious={items[0] !== active}
          hasNext={items.at(-1) !== active}
          onStep={(by) => open(category.id, items[items.indexOf(active) + by].id)}
          onPatch={(item) => {
            patch(item);
            if (item.status !== active.status) reload();
          }}
          onDelete={(item) => remove([item.id])}
          onCover={setCover}
          onClose={() => open(category.id)}
          notify={notify}
        />
      )}
      {dialog?.type === "trash" && (
        <Confirm
          title={`${picked.length} eser silinsin mi?`}
          text="Eserler siteden kaldırılır ve çöp kutusuna taşınır. Oradan 30 gün içinde geri alabilirsiniz."
          action={`${picked.length} eseri sil`}
          onConfirm={() => remove(picked.map((i) => i.id))}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === "move" && (
        <ChooseCategory
          title={`${picked.length} eseri taşı`}
          text="Eserler seçtiğiniz kategorinin başına eklenir. Site adresleri kategoriyle birlikte değişir."
          categories={categories.filter((c) => c.id !== category.id)}
          action="Taşı"
          onChoose={(id) => moveTo(picked.map((i) => i.id), id)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === "category" && (
        <CategoryDialog
          category={category}
          artworks={items}
          onClose={() => setDialog(null)}
          onSaved={(saved) => {
            setCategories(categories.map((c) => (c.id === saved.id ? saved : c)));
            setDialog(null);
            notify({ text: "Kategori kaydedildi." });
          }}
          onDelete={category.deletable ? () => setDialog({ type: "delete" }) : undefined}
        />
      )}
      {dialog?.type === "delete" && (
        <DeleteCategory
          category={{ ...category, count: items.length }}
          categories={categories}
          onClose={() => setDialog(null)}
          onDelete={async (c, target) => {
            setDialog(null);
            try {
              await api.deleteCategory(c.id, target);
              open(null);
              await reload();
              notify({ text: `${c.name} silindi.` });
            } catch (error) {
              notify({ text: api.errorText(error), error: true });
            }
          }}
        />
      )}
      {fileOver && (
        <div className="bcms-dropzone" aria-hidden="true">
          <strong>{category.name} kategorisine yüklemek için bırakın</strong>
        </div>
      )}
    </Fragment>
  );
}

function Work({ item, number, menu, selected, toggle, drag, startDrag, openWork, saveCaption, publish, canDrag }) {
  const isSelected = selected.has(item.id);
  const draft = item.status === "draft";
  const mark = drag?.target?.type === "group" && drag.target.itemId === item.id ? `drop-${drag.target.side}` : "";
  const name = item.title || "Açıklaması olmayan taslak";
  return (
    <figure
      className={`bcms-work ${isSelected ? "is-selected" : ""} ${drag?.ids.includes(item.id) ? "is-dragged" : ""} ${draft ? "is-draft" : ""} ${mark}`}
      data-item={item.id}
      style={{ "--r": ratio(item.image) }}
    >
      <div className="bcms-work-frame">
        <button
          type="button"
          className="bcms-work-image"
          aria-label={selected.size ? `${name}, seçimi değiştir` : `${name} aç`}
          onPointerDown={(e) => canDrag && startDrag(e, { ids: isSelected ? [...selected] : [item.id], preview: thumb(item.image), intoGroups: true })}
          onContextMenu={(e) => e.nativeEvent.pointerType === "touch" && e.preventDefault()}
          onClick={(e) => (selected.size || e.shiftKey || e.metaKey || e.ctrlKey ? toggle(item.id, e.shiftKey) : openWork(item.id))}
        >
          {item.image ? <img src={thumb(item.image)} alt="" loading="lazy" draggable={false} /> : <span>Görsel yok</span>}
        </button>
        <label className="bcms-check">
          <input type="checkbox" checked={isSelected} aria-label={`${name} seç`} onChange={(e) => toggle(item.id, e.nativeEvent.shiftKey)} />
          <Icon name="check" />
        </label>
        <Menu label={`${name} işlemleri`} items={menu} />
      </div>
      <figcaption className="bcms-work-caption">
        {number && <b aria-label={`${number}. sıra`}>{number}</b>}
        <Caption item={item} onSave={saveCaption} />
        {draft && (
          <span className="bcms-draft">
            Taslak
            {item.title.trim() && (
              <button type="button" onClick={() => publish([item])}>
                Yayınla
              </button>
            )}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

/** Caption written directly under the artwork; saved on Enter or when leaving the field. */
function Caption({ item, onSave }) {
  const [value, setValue] = useState(item.title);
  const ref = useRef(null);
  useEffect(() => setValue(item.title), [item.title]);
  useEffect(() => {
    ref.current.style.height = "auto";
    ref.current.style.height = `${ref.current.scrollHeight}px`;
  }, [value]);

  async function save() {
    const title = value.trim();
    if (title === item.title) return setValue(title);
    if (!title && item.status === "publish") return setValue(item.title); // published artworks need a caption
    try {
      await onSave(item, title);
    } catch {
      /* the text stays in the field, the message explains it */
    }
  }
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      aria-label="Açıklama"
      placeholder="Açıklama yazın"
      title="ör. Kleine Synagoge / ERFURT / 2021 / 20 x 30 cm"
      onChange={(e) => setValue(e.target.value.replace(/\n/g, " "))}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.target.blur();
        }
        if (e.key === "Escape") {
          e.stopPropagation();
          setValue(item.title);
        }
      }}
    />
  );
}

const STATES = { waiting: "Sırada", preparing: "Hazırlanıyor", uploading: "Yükleniyor", processing: "Sunucuda işleniyor" };

function UploadList({ uploads }) {
  return (
    <ul className="bcms-uploads" aria-label="Yüklenen görseller">
      {uploads.queue.map((u) => (
        <li key={u.id} className={u.state === "error" ? "is-error" : ""}>
          <img src={u.preview} alt="" onError={(e) => (e.target.style.visibility = "hidden")} />
          <div>
            <span className="bcms-upload-name">{u.name}</span>
            {u.state === "error" ? (
              <span role="alert">
                {u.error}{" "}
                <button type="button" onClick={() => uploads.retry(u)}>
                  Tekrar dene
                </button>{" "}
                <button type="button" onClick={() => uploads.remove(u)}>
                  Kaldır
                </button>
              </span>
            ) : (
              <Fragment>
                <progress max={1} value={u.state === "waiting" || u.state === "preparing" ? 0 : u.progress} aria-label={u.name} />
                <span>{STATES[u.state]}</span>
              </Fragment>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

const Loading = () => (
  <div className="bcms-wall is-loading" aria-label="Eserler yükleniyor" role="status">
    {[0.7, 1.35, 0.75, 1.2, 0.68, 0.8, 1.4, 0.72].map((r, i) => (
      <div key={i} className="bcms-work" style={{ "--r": r }}>
        <div className="bcms-work-frame">
          <span className="bcms-skeleton" />
        </div>
      </div>
    ))}
  </div>
);

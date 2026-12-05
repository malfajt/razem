// Platforma: aplikacja webowa (telefon / komputer) – dane w IndexedDB
const IDB = {
  db: null,
  open() {
    return (this.db ||= new Promise((res, rej) => {
      const r = indexedDB.open("razem", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
  },
  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction("kv", mode);
      const out = fn(t.objectStore("kv"));
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
    });
  },
};

const Platform = {
  kind: "web",
  kv: {
    get(keys) {
      return IDB.tx("readonly", (st) => {
        const out = {};
        if (keys == null) {
          const rq = st.openCursor();
          rq.onsuccess = () => { const c = rq.result; if (c) { out[c.key] = c.value; c.continue(); } };
        } else {
          for (const k of [].concat(keys)) {
            const rq = st.get(k);
            rq.onsuccess = () => { if (rq.result !== undefined) out[k] = rq.result; };
          }
        }
        return out;
      });
    },
    set(obj) { return IDB.tx("readwrite", (st) => { for (const [k, v] of Object.entries(obj)) st.put(v, k); }); },
    remove(keys) { return IDB.tx("readwrite", (st) => { for (const k of [].concat(keys)) st.delete(k); }); },
  },
  music: {
    hint: "Piosenka otwiera się w YouTube u was obojga. Na komputerze z zainstalowanym rozszerzeniem " +
      "(i włączoną synchronizacją) play/pauza są wspólne. „⏭ Następna” przełącza u obojga.",
    open(url, remote) {
      if (!remote) { window.open(url, "_blank"); return; }
      // przeglądarka nie pozwala otworzyć okna bez kliknięcia – pokaż przycisk
      UI.modal(
        h("div", { style: "font-size:48px" }, "🎵"),
        h("h2", {}, `${App.partner} włącza piosenkę`),
        h("div", { class: "row", style: "justify-content:center" },
          h("a", { class: "btn", href: url, target: "_blank", onclick: () => UI.closeModal() }, "▶ Otwórz w YouTube"),
          h("button", { class: "ghost", onclick: () => UI.closeModal() }, "Później")),
      );
    },
    onEnded() {},
    onClosed() {},
  },
};

// tryb offline i instalacja jako aplikacja
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

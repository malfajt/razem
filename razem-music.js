// ===== 🎵 Wspólna playlista (YouTube) =====
// Utwór otwiera się w osobnej karcie u obojga; play/pauzę/przewijanie synchronizuje content.js.
const Music = {
  currentId: null,

  ytId(url) {
    try {
      const u = new URL(url.trim());
      if (u.hostname === "youtu.be") return u.pathname.slice(1, 12);
      if (/(^|\.)youtube\.com$/.test(u.hostname)) {
        if (u.searchParams.get("v")) return u.searchParams.get("v").slice(0, 11);
        const m = u.pathname.match(/\/(shorts|embed|live)\/([\w-]{11})/);
        if (m) return m[2];
      }
    } catch {}
    return null;
  },

  async add() {
    const raw = $("#songUrl").value.trim();
    const vid = this.ytId(raw);
    if (!vid || !/^[\w-]{11}$/.test(vid)) return UI.toast("To nie wygląda na link z YouTube 🤔");
    $("#songUrl").value = "";
    let title = "YouTube " + vid;
    try {
      const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent("https://www.youtube.com/watch?v=" + vid)}`);
      if (r.ok) title = (await r.json()).title || title;
    } catch {
      try { // poza rozszerzeniem YouTube może zablokować zapytanie – zapasowo noembed
        const r = await fetch(`https://noembed.com/embed?url=${encodeURIComponent("https://www.youtube.com/watch?v=" + vid)}`);
        if (r.ok) title = (await r.json()).title || title;
      } catch {}
    }
    Store.put("songs", { id: rid(), vid, title, created: Date.now() });
  },

  ordered() { return Store.list("songs").sort((a, b) => a.created - b.created); },

  render() {
    const items = this.ordered();
    const ol = $("#songList");
    if (!items.length) {
      ol.replaceChildren(h("li", { class: "hint" }, "Wklejcie linki do ulubionych piosenek – Waszych, wspólnych 💕"));
      return;
    }
    ol.replaceChildren(...items.map((s, i) => h("li", { class: s.id === this.currentId ? "now" : "" },
      h("span", { class: "who" }, `${i + 1}.`),
      h("span", { class: "t", title: s.title }, (s.id === this.currentId ? "🔊 " : "") + s.title),
      h("span", { class: "who" }, App.nameOf(s.owner)),
      h("button", { title: "Graj razem", onclick: () => this.playTogether(s.id) }, "▶"),
      h("button", { class: "ghost", title: "Usuń", onclick: () => confirm(`Usunąć „${s.title}”?`) && Store.remove("songs", s.id) }, "🗑️"),
    )));
  },

  playTogether(id) {
    Net.send({ type: "music-play", id });
    this.play(id);
  },

  async play(id, remote = false) {
    const s = Store.get("songs", id);
    if (!s) return;
    this.currentId = id;
    this.render();
    await Platform.music.open(`https://www.youtube.com/watch?v=${s.vid}`, remote);
  },

  nextId() {
    const list = this.ordered();
    if (!list.length) return null;
    let i;
    if ($("#musicShuffle").checked) {
      // ten sam "los" u obojga: na podstawie id bieżącego utworu
      const seed = [...(this.currentId || "x")].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
      i = seed % list.length;
      if (list[i].id === this.currentId) i = (i + 1) % list.length;
    } else {
      i = (list.findIndex((s) => s.id === this.currentId) + 1) % list.length;
    }
    return list[i].id;
  },
  init() {
    $("#songAdd").onclick = () => this.add();
    $("#songUrl").addEventListener("keydown", (e) => e.key === "Enter" && this.add());
    $("#musicStart").onclick = () => { const l = this.ordered(); if (l.length) this.playTogether(l[0].id); };
    App.on("store", (m) => m.col === "songs" && this.render());
    $("#musicNext").onclick = () => { const id = this.nextId(); if (id) this.playTogether(id); };
    $("#musicHint").textContent = Platform.music.hint;
    App.on("music-play", (m) => {
      const s = Store.get("songs", m.id);
      if (!s) return;
      UI.toast(`🎵 ${App.partner} włącza: ${s.title}`);
      this.play(m.id, true);
    });
    // koniec utworu (w rozszerzeniu) – obie strony przechodzą dalej same, tak samo
    Platform.music.onEnded(() => { if (this.currentId) { const id = this.nextId(); if (id) this.play(id); } });
    Platform.music.onClosed(() => { this.currentId = null; this.render(); });
    this.render();
  },
};

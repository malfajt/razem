// ===== RAZEM – rdzeń: połączenie, wspólne dane, czat =====
// Sygnalizacja i wiadomości "na zapas" idą przez ntfy.sh, a gdy się da –
// bezpośrednie połączenie WebRTC (szybkie, do rysowania i gier).

const NTFY = "https://ntfy.sh/";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const slug = (s) => (s || "").toLowerCase().replace(/ł/g, "l")
  .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
const rid = (n = 10) => Array.from(crypto.getRandomValues(new Uint8Array(n)),
  (b) => "abcdefghijkmnopqrstuvwxyz0123456789"[b % 35]).join("");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style") el.style.cssText = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}

// ikonka z zestawu w razem.html (#i-…)
function icon(name, cls = "") {
  const NS = "http://www.w3.org/2000/svg";
  const s = document.createElementNS(NS, "svg"), u = document.createElementNS(NS, "use");
  s.setAttribute("class", ("i " + cls).trim());
  u.setAttribute("href", "#i-" + name);
  s.append(u);
  return s;
}
const initial = (name) => (Array.from((name || "?").trim())[0] || "?").toUpperCase();
// 1 zdjęcie, 2 zdjęcia, 5 zdjęć
function plural(n, one, few, many) {
  if (n === 1) return one;
  const d = n % 10, t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
}

const App = {
  me: "", partner: "", pair: "", meId: "", partnerId: "",
  clientId: rid(8),
  handlers: {},
  on(type, fn) { (this.handlers[type] ||= []).push(fn); },
  emit(msg) { for (const fn of this.handlers[msg.type] || []) { try { fn(msg); } catch (e) { console.error(e); } } },
  nameOf(id) { return id === this.meId ? this.me : this.partner; },
};

// ---------- interfejs: dymki, okno, status ----------
const UI = {
  toast(text, ms = 2600) {
    // ten sam dymek już wisi – nie dokładaj drugiego
    if ([...$("#toasts").children].some((t) => t.textContent === text && t.style.opacity !== "0")) return;
    const el = h("div", { class: "toast" }, text);
    $("#toasts").append(el);
    setTimeout(() => (el.style.opacity = "0"), ms);
    setTimeout(() => el.remove(), ms + 500);
  },
  modal(...content) {
    const box = $("#modalBox");
    box.replaceChildren(...content.filter((c) => c != null && c !== false));
    $("#modal").classList.remove("hidden");
  },
  closeModal() { $("#modal").classList.add("hidden"); },
  status() {
    const el = $("#status"), on = Net.partnerOnline;
    document.body.classList.toggle("online", on);
    el.textContent = on ? `${App.partner} jest tutaj z Tobą` + (Net.p2p ? " · ⚡ na żywo" : "") : `${App.partner} jest teraz offline`;
    el.title = on ? "" : "Wszystko, co dodasz, zsynchronizuje się, gdy druga osoba wejdzie do „Razem”.";
    $("#chatSub").textContent = on ? "jest tutaj" : "offline – przeczyta później";
    App.emit({ type: "presence-change" });
  },
  // kółko z inicjałem osoby
  av(id, cls = "") {
    const name = App.nameOf(id) || "?";
    return h("span", { class: `av ${id === App.meId ? "me" : "partner"} ${cls}`.trim(), title: name }, initial(name));
  },
  // wybuch serduszek z elementu
  burst(from, chars = ["❤️", "💖", "💕", "💗", "💘", "🩷"]) {
    const r = from.getBoundingClientRect(), fx = $("#fx");
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2, d = 70 + Math.random() * 130;
      const el = h("span", { style: `left:${x}px;top:${y}px;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 110}px;` +
        `--rot:${(Math.random() - 0.5) * 90}deg;--s:${16 + Math.random() * 20}px;animation-delay:${Math.random() * 0.15}s` }, chars[i % chars.length]);
      fx.append(el);
      setTimeout(() => el.remove(), 2000);
    }
  },
};
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") UI.closeModal(); });

// ---------- sieć ----------
const Net = {
  es: null, pc: null, dc: null, session: null, connecting: false, attempts: 0,
  partnerOnline: false, lastSeen: 0,
  get topic() { return `wt-app-${App.pair}`; },
  get p2p() { return !!this.dc && this.dc.readyState === "open"; },
  wrap(msg) { return { ...msg, from: App.clientId, by: App.meId, at: Date.now() }; },

  // przez przekaźnik: wolniej, ale trwa ~12 h, więc dociera też, gdy druga osoba wejdzie później
  async relay(msg) {
    try {
      const r = await fetch(NTFY + this.topic, { method: "POST", body: JSON.stringify(this.wrap(msg)) });
      if (!r.ok) throw new Error(r.status);
    } catch (e) {
      console.warn("relay", e);
      UI.toast("Problem z połączeniem 😕");
    }
  },
  // szybko: bezpośrednio, a jeśli się nie da – przekaźnikiem
  send(msg) {
    if (this.p2p) {
      try { this.dc.send(JSON.stringify(this.wrap(msg))); return true; } catch {}
    }
    this.relay(msg);
    return false;
  },

  async decode(outer) {
    let msg = null;
    try { msg = JSON.parse(outer.message); } catch {}
    // duże wiadomości ntfy zamienia w załącznik
    if (!msg && outer.attachment && outer.attachment.url) {
      try { msg = await (await fetch(outer.attachment.url)).json(); } catch { return null; }
    }
    return msg && typeof msg === "object" ? msg : null;
  },

  incoming(msg, old = false) {
    if (!msg || msg.from === App.clientId) return;
    if (msg.by === App.meId) {
      // moje inne urządzenie (np. telefon ↔ komputer): synchronizuj tylko dane i czat
      if (old && msg.type !== "put" && msg.type !== "chat") return;
      if (msg.type === "presence" && msg.hello) Store.sendDigest();
      else if (["put", "chat", "digest"].includes(msg.type)) App.emit({ ...msg, old, self: true });
      return;
    }
    if (msg.by !== App.partnerId) return;
    if (old) {
      // zaległe z ostatnich godzin: tylko dane i czat
      if (msg.type === "put" || msg.type === "chat") App.emit({ ...msg, old: true });
      return;
    }
    if (msg.type === "presence" && msg.hello) this.attempts = 0; // druga osoba (ponownie) weszła
    this.seen();
    switch (msg.type) {
      case "presence": return this.onPresence(msg);
      case "bye": this.partnerOnline = false; return UI.status();
      case "rtc-offer": return this.onOffer(msg);
      case "rtc-answer": return this.onAnswer(msg);
      case "ping": return;
      default: App.emit(msg);
    }
  },

  seen() {
    this.lastSeen = Date.now();
    if (!this.partnerOnline) { this.partnerOnline = true; UI.status(); }
  },

  async catchUp() {
    try {
      const r = await fetch(`${NTFY}${this.topic}/json?poll=1&since=all`);
      const lines = (await r.text()).split("\n").filter((l) => l.trim());
      for (const line of lines) {
        let outer; try { outer = JSON.parse(line); } catch { continue; }
        this.incoming(await this.decode(outer), true);
      }
    } catch (e) { console.warn("catchUp", e); }
  },

  openSSE() {
    if (this.es) this.es.close();
    this.es = new EventSource(NTFY + this.topic + "/sse");
    this.es.onopen = () => this.relay({ type: "presence", hello: true });
    this.es.onmessage = async (ev) => {
      let outer; try { outer = JSON.parse(ev.data); } catch { return; }
      if (outer.event && outer.event !== "message") return;
      this.incoming(await this.decode(outer));
    };
  },

  connect() {
    this.openSSE();
    // telefon usypia aplikację w tle – po powrocie połącz się od nowa i nadrób zaległości
    document.addEventListener("visibilitychange", async () => {
      if (document.visibilityState !== "visible") return;
      if (!this.es || this.es.readyState === 2 || !this.p2p) {
        this.attempts = 0;
        await this.catchUp();
        this.openSSE();
      }
    });
    // co minutę daj znać, że jesteś; po 2,5 min ciszy uznaj, że druga osoba wyszła
    setInterval(() => {
      if (this.p2p) this.send({ type: "ping" });
      else this.relay({ type: "presence", beat: true });
    }, 60000);
    setInterval(() => { if (this.p2p) this.send({ type: "ping" }); }, 20000);
    setInterval(() => {
      if (this.partnerOnline && Date.now() - this.lastSeen > 150000) { this.partnerOnline = false; UI.status(); }
    }, 10000);
    window.addEventListener("pagehide", () => {
      fetch(NTFY + this.topic, { method: "POST", keepalive: true, body: JSON.stringify(this.wrap({ type: "bye" })) });
    });
  },

  onPresence(msg) {
    if (msg.hello) { this.relay({ type: "presence", ack: true }); Store.sendDigest(); }
    if (msg.ack) Store.sendDigest();
    if (this.isOfferer() && !this.p2p) this.startOffer();
  },

  // ----- WebRTC -----
  isOfferer() { return App.meId < App.partnerId; },
  newPC() {
    if (this.pc) { try { this.pc.close(); } catch {} }
    this.dc = null;
    const pc = new RTCPeerConnection({ iceServers: [
      { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
      { urls: "stun:stun.cloudflare.com:3478" },
    ] });
    pc.onconnectionstatechange = () => {
      if (this.pc === pc && ["failed", "closed", "disconnected"].includes(pc.connectionState)) { this.dc = null; UI.status(); }
    };
    this.pc = pc;
    return pc;
  },
  waitIce(pc) {
    return new Promise((res) => {
      if (pc.iceGatheringState === "complete") return res();
      const t = setTimeout(res, 4000);
      pc.addEventListener("icegatheringstatechange", () => {
        if (pc.iceGatheringState === "complete") { clearTimeout(t); res(); }
      });
    });
  },
  async startOffer() {
    if (this.connecting || this.p2p || this.attempts >= 4) return;
    this.connecting = true; this.attempts++;
    try {
      const pc = this.newPC();
      this.session = rid(6);
      this.setupDC(pc.createDataChannel("razem"));
      await pc.setLocalDescription(await pc.createOffer());
      await this.waitIce(pc);
      this.relay({ type: "rtc-offer", session: this.session, sdp: pc.localDescription.sdp });
    } catch (e) { console.warn(e); }
    setTimeout(() => (this.connecting = false), 15000);
  },
  async onOffer(msg) {
    if (this.isOfferer()) return;
    try {
      const pc = this.newPC();
      pc.ondatachannel = (e) => this.setupDC(e.channel);
      await pc.setRemoteDescription({ type: "offer", sdp: msg.sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await this.waitIce(pc);
      this.relay({ type: "rtc-answer", session: msg.session, sdp: pc.localDescription.sdp });
    } catch (e) { console.warn(e); }
  },
  async onAnswer(msg) {
    if (!this.isOfferer() || msg.session !== this.session || !this.pc) return;
    try { await this.pc.setRemoteDescription({ type: "answer", sdp: msg.sdp }); } catch (e) { console.warn(e); }
  },
  setupDC(dc) {
    dc.onopen = () => { this.dc = dc; this.connecting = false; this.attempts = 0; UI.status(); };
    dc.onclose = () => { if (this.dc === dc) { this.dc = null; UI.status(); } };
    dc.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } this.incoming(m); };
  },
};

// ---------- wspólne dane (lista filmów, piosenek, zdjęcia) ----------
// Każdy wpis ma id i znacznik "updated" – przy różnicach wygrywa nowsza wersja.
const COLLECTIONS = ["films", "songs", "photos"];
const Store = {
  data: {},
  async load() {
    const all = await Platform.kv.get(null);
    for (const [k, v] of Object.entries(all)) {
      if (!k.startsWith("rz:")) continue;
      const [, col, id] = k.split(":");
      (this.data[col] ||= {})[id] = v;
    }
  },
  list(col) { return Object.values(this.data[col] || {}).filter((i) => !i.deleted); },
  get(col, id) { const i = (this.data[col] || {})[id]; return i && !i.deleted ? i : null; },
  async put(col, item) {
    item = { owner: App.meId, ...item, updated: Date.now() };
    (this.data[col] ||= {})[item.id] = item;
    await Platform.kv.set({ [`rz:${col}:${item.id}`]: item });
    App.emit({ type: "store", col });
    Net.relay({ type: "put", col, items: [item] });
    return item;
  },
  remove(col, id) {
    const it = (this.data[col] || {})[id];
    if (it) this.put(col, { id, owner: it.owner, deleted: true });
  },
  async merge(col, items) {
    if (!COLLECTIONS.includes(col) || !Array.isArray(items)) return;
    const set = {};
    for (const it of items) {
      if (!it || typeof it.id !== "string" || !/^[\w-]{1,60}$/.test(it.id)) continue;
      const cur = (this.data[col] || {})[it.id];
      if (!cur || (it.updated || 0) > (cur.updated || 0)) {
        (this.data[col] ||= {})[it.id] = it;
        set[`rz:${col}:${it.id}`] = it;
      }
    }
    if (Object.keys(set).length) {
      await Platform.kv.set(set);
      App.emit({ type: "store", col });
    }
  },
  sendDigest() {
    const d = {};
    for (const col of COLLECTIONS) {
      d[col] = {};
      for (const [id, it] of Object.entries(this.data[col] || {})) d[col][id] = it.updated || 0;
    }
    Net.relay({ type: "digest", d });
  },
  // druga osoba przysłała spis tego, co ma – odeślij jej to, czego brakuje albo co jest nowsze
  onDigest(msg) {
    for (const col of COLLECTIONS) {
      const theirs = (msg.d || {})[col] || {};
      const out = Object.values(this.data[col] || {}).filter((it) => (it.updated || 0) > (theirs[it.id] || 0));
      let batch = [], size = 0;
      for (const it of out) {
        const s = JSON.stringify(it).length;
        if (size + s > 3e6 && batch.length) { Net.relay({ type: "put", col, items: batch }); batch = []; size = 0; }
        batch.push(it); size += s;
      }
      if (batch.length) Net.relay({ type: "put", col, items: batch });
    }
  },
};
App.on("put", (m) => Store.merge(m.col, m.items));
App.on("digest", (m) => Store.onDigest(m));

// ---------- czat ----------
const Chat = {
  log: [],
  unread: 0,
  async load() {
    const { rzChat } = await Platform.kv.get("rzChat");
    this.log = rzChat || [];
    this.render();
  },
  add(m) {
    if (this.log.some((x) => x.id === m.id)) return false;
    this.log.push({ id: m.id, by: m.by, text: String(m.text).slice(0, 500), at: m.at || Date.now() });
    this.log.sort((a, b) => a.at - b.at);
    this.log = this.log.slice(-300);
    Platform.kv.set({ rzChat: this.log });
    this.render();
    return true;
  },
  render() {
    const box = $("#chatLog");
    box.replaceChildren(...this.log.map((m) => h("div", { class: "msg" + (m.by === App.meId ? " mine" : "") },
      m.text, h("span", { class: "tm" }, new Date(m.at).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })))));
    box.scrollTop = box.scrollHeight;
  },
  open(v) {
    $("#chat").classList.toggle("hidden", !v);
    if (v) { this.unread = 0; this.badge(); $("#chatInput").focus(); }
  },
  badge() {
    const b = $("#badge");
    b.textContent = this.unread;
    b.classList.toggle("hidden", !this.unread);
  },
  send(text) {
    const m = { type: "chat", id: rid(10), text, by: App.meId, at: Date.now() };
    this.add(m);
    Net.relay(m);
  },
};
App.on("chat", (m) => {
  if (!Chat.add(m) || m.old || m.self) return;
  if ($("#chat").classList.contains("hidden")) {
    Chat.unread++; Chat.badge();
    UI.toast(`💬 ${App.partner}: ${String(m.text).slice(0, 60)}`, 4000);
  }
});
$("#chatBtn").onclick = () => Chat.open($("#chat").classList.contains("hidden"));
$("#chatClose").onclick = () => Chat.open(false);
function chatSubmit() {
  const inp = $("#chatInput"), t = inp.value.trim();
  if (!t) return;
  Chat.send(t); inp.value = ""; inp.focus();
}
$("#chatInput").addEventListener("keydown", (e) => { if (e.key === "Enter") chatSubmit(); });
$("#chatSend").onclick = chatSubmit;

// ---------- zakładki ----------
const Tabs = {
  show(name) {
    $$("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === name));
    $$("main > section").forEach((s) => s.classList.toggle("hidden", s.id !== "tab-" + name));
    App.emit({ type: "tab", name });
  },
};
$$("#tabs button").forEach((b) => (b.onclick = () => Tabs.show(b.dataset.tab)));

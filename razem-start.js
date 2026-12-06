// ===== start =====
const Setup = {
  code() {
    const chars = "abcdefghjkmnpqrstuvwxyz23456789";
    return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => chars[b % chars.length]).join("");
  },
  show(s) {
    document.body.classList.add("setupMode");
    $("#setup").classList.remove("hidden");
    $("main").classList.add("hidden");
    $("#tabs").classList.add("hidden");
    $("#sName").value = s.name || "";
    $("#sPartner").value = s.partner || "";
    $("#sPair").value = s.pair || "";
  },
  init() {
    $("#sCancel").onclick = () => location.reload();
    $("#sGen").onclick = () => { $("#sPair").value = this.code(); };
    $("#sCopy").onclick = () => navigator.clipboard.writeText($("#sPair").value.trim()).then(() => UI.toast("Skopiowano kod ✓"));
    $("#sSave").onclick = async () => {
      const name = $("#sName").value.trim(), partner = $("#sPartner").value.trim();
      const pair = $("#sPair").value.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
      if (!name) return $("#sName").focus();
      if (!partner) return $("#sPartner").focus();
      if (slug(name) === slug(partner)) return UI.toast("Imiona muszą się różnić 🙂");
      if (pair.length < 8) return UI.toast("Kod pary jest za krótki – wygeneruj go albo wklej od drugiej osoby");
      await Platform.kv.set({ name, partner, pair });
      location.reload();
    };
    $("#gearBtn").onclick = async () => {
      this.show(await Platform.kv.get(["name", "partner", "pair"]));
      if (App.me) $("#sCancel").classList.remove("hidden");
    };
  },
};

(async () => {
  Setup.init();
  const s = await Platform.kv.get(["name", "partner", "pair", "lastTab"]);
  if (!s.name || !s.partner || !s.pair) {
    $("#status").textContent = "";
    return Setup.show(s);
  }
  App.me = s.name; App.partner = s.partner; App.pair = s.pair;
  App.meId = slug(s.name); App.partnerId = slug(s.partner);
  document.title = `Razem: ${App.me} & ${App.partner} ❤️`;
  $("#title").textContent = `${App.me} & ${App.partner}`;
  $("#avMe").textContent = initial(App.me);
  $("#avPartner").textContent = $("#chatAv").textContent = initial(App.partner);
  $("#chatName").textContent = App.partner;

  await Store.load();
  await Chat.load();
  await QA.init();
  for (const m of [Love, Films, Music, Calendar, Draw, Games]) m.init();
  App.on("tab", (m) => Platform.kv.set({ lastTab: m.name }));
  Tabs.show(s.lastTab && $(`#tab-${s.lastTab}`) ? s.lastTab : "love");
  UI.status();
  await Net.catchUp();
  Net.connect();
})();

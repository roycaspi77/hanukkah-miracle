/* Game-master console. */
(function () {
  const C = window.CONTENT, E = window.Engine;
  const { esc, $, $$, toast, confirmBox, act, feedList, qrSvg, joinUrl, screenUrl, fmtTime } = window.UI;
  const app = document.getElementById("app");
  const S = { code: "", R: null, sig: null, showSol: false };
  const KEY = "hnk.admin.v1";
  const pinHash = (code, pin) => E.sha("gm|" + code + "|" + pin);

  // ---------------------------------------------------------------- login
  function login(msg) {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    app.innerHTML = `<div style="max-width:460px;margin:8vh auto">
      <div class="center"><div style="font-size:60px">🗝️</div><h1>מנחה המשחק</h1><p class="muted">מבצע נס חנוכה</p></div>
      <div class="frame card"><h3>חדר חדש</h3>
        <label>בחרו קוד מנחה (PIN) — רק אתם תדעו אותו</label><input id="npin" type="password" inputmode="numeric" maxlength="8" placeholder="למשל 2580">
        <div style="height:12px"></div><button class="btn big" id="create">✨ יצירת חדר חדש</button></div>
      <div class="frame card"><h3>חזרה לחדר קיים</h3>
        <label>קוד החדר</label><input id="ocode" type="text" inputmode="numeric" maxlength="4" value="${esc(saved.code || "")}">
        <label>קוד המנחה</label><input id="opin" type="password" inputmode="numeric" maxlength="8">
        <div style="height:12px"></div><button class="btn big ghost" id="open">כניסה</button></div>
      <p class="wrongmsg">${esc(msg || "")}</p></div>`;
    $("#create").onclick = create;
    $("#open").onclick = async () => {
      const code = $("#ocode").value.replace(/\D/g, ""), pin = $("#opin").value.trim();
      const m = await DB.get(`rooms/${code}/meta`);
      if (!m) return login("לא נמצא חדר עם הקוד הזה.");
      if (m.pinHash !== (await pinHash(code, pin))) return login("קוד המנחה שגוי.");
      localStorage.setItem(KEY, JSON.stringify({ code, ph: m.pinHash }));
      open(code);
    };
  }

  async function create() {
    const pin = $("#npin").value.trim();
    if (pin.length < 3) { toast("בחרו קוד מנחה של 3 ספרות לפחות.", "bad"); return; }
    let code = "";
    for (let i = 0; i < 20; i++) {
      const c = String(1000 + Math.floor(Math.random() * 9000));
      if (!(await DB.get(`rooms/${c}/meta`))) { code = c; break; }
    }
    const ph = await pinHash(code, pin);
    await DB.set("rooms/" + code, E.create(code, ph, DB.now()));
    localStorage.setItem(KEY, JSON.stringify({ code, ph }));
    toast(`החדר ${code} נוצר! זכרו את קוד המנחה.`, "ok");
    open(code);
  }

  // ---------------------------------------------------------------- dashboard
  function open(code) {
    S.code = code;
    history.replaceState(null, "", "?room=" + code);
    loadSolutions();
    DB.on("rooms/" + code, (v) => {
      if (!v) { localStorage.removeItem(KEY); login("החדר נמחק."); return; }
      S.R = E.fix(v);
      const sg = UI.sig(S.R);
      if (sg === S.sig) return;
      S.sig = sg;
      render();
    });
    setInterval(() => {
      if (!S.R) return;
      const t = $("#timer"); if (t) t.textContent = fmtTime(E.elapsed(S.R, DB.now()));
      $$("[data-online]").forEach((d) => { const p = S.R.players[d.dataset.online]; d.textContent = p && DB.now() - (p.lastSeen || 0) < 25000 ? "🟢" : "⚫"; });
    }, 1000);
  }

  function loadSolutions() {
    if (window.SOLUTIONS) return;
    const s = document.createElement("script");
    s.src = "js/solutions.js?v=1";
    s.onload = () => S.R && render();
    document.head.appendChild(s);
  }

  const gm = (fn) => act(S.code, (R, now) => fn(R, now));

  function render() {
    const R = S.R, m = R.meta;
    const statusName = { lobby: "לובי — ממתינים לשחקנים", playing: "במשחק", paused: "בהשהיה", won: "ניצחון!" }[m.status];
    const n = Object.keys(R.players).length;
    const scrollY = window.scrollY;
    app.innerHTML = `
    <div class="row" style="justify-content:space-between">
      <div><h1 style="font-size:30px">🗝️ מנחה המשחק</h1><div class="muted">חדר <b style="color:var(--flame);font-size:22px">${S.code}</b> · ${statusName} · מערכה ${m.act}: ${esc(C.story.act_names[m.act])} · <span id="timer">00:00</span></div></div>
      <div class="btns">
        <a class="btn ghost small" href="${esc(screenUrl(S.code))}" target="_blank">🖥️ פתיחת המסך המרכזי</a>
        <a class="btn ghost small" href="${esc(joinUrl(S.code))}" target="_blank">📱 קישור לשחקנים</a>
        <button class="btn ghost small" id="logout">יציאה</button>
      </div>
    </div>

    <div class="cols">
      <div class="frame card">
        <h3>בקרת משחק</h3>
        <div class="row">
          ${m.status === "lobby" ? `<button class="btn" id="start" ${n ? "" : "disabled"}>▶️ התחלת המשחק (${n} שחקנים)</button>` : ""}
          ${m.status === "playing" ? `<button class="btn orange" id="pause">⏸️ השהיה</button>` : ""}
          ${m.status === "paused" ? `<button class="btn" id="resume">▶️ המשך</button>` : ""}
        </div>
        ${m.status === "lobby" && n && n < 7 ? `<p class="muted">המשחק מיועד ל־7–8 שחקנים. אפשר להתחיל גם עם פחות לבדיקה — תיקים בלי שחקן יהיו "יתומים".</p>` : ""}
        ${m.status === "lobby" && n === 7 ? `<p class="muted">7 שחקנים: התיק השמיני יהיה "יתום" — הראשון שיסיים את התיק שלו יוכל לאמץ אותו.</p>` : ""}
        <div class="row" style="margin-top:12px"><span class="muted">פתיחת מערכה ידנית:</span>
          ${[2, 3, 4, 5].map((a) => `<button class="btn ghost tiny" data-act="${a}">${a}. ${esc(C.story.act_names[a])}</button>`).join("")}</div>
        <div class="row" style="margin-top:12px"><span class="muted">רמזים: נוצלו ${m.hintsUsed} מתוך ${m.hintQuota} · נותרו <b style="color:var(--flame)">${E.hintsLeft(R)}</b></span>
          <button class="btn ghost tiny" data-hints="1">+1</button><button class="btn ghost tiny" data-hints="3">+3</button><button class="btn ghost tiny" data-hints="-1">−1</button></div>
        <div class="row" style="margin-top:12px"><input type="text" id="msg" placeholder="הודעה מהשומר לכל המסכים" style="flex:1;font-size:15px;padding:9px 14px;text-align:right"><button class="btn small" id="sendmsg">שליחה</button></div>
        <div class="row" style="margin-top:14px"><button class="btn red small" id="reset">↺ איפוס התקדמות (השחקנים נשארים)</button><button class="btn red small" id="wipe">🗑️ מחיקת החדר</button></div>
      </div>
      <div class="frame card row" style="align-items:flex-start">
        <div class="adm-qr">${qrSvg(joinUrl(S.code))}</div>
        <div style="flex:1;min-width:200px"><h3>הצטרפות</h3><p>סרקו את הקוד, או היכנסו ל־<br><span style="direction:ltr;display:inline-block">${esc(joinUrl(S.code))}</span><br>והקלידו את קוד החדר <b style="color:var(--flame);font-size:22px">${S.code}</b>.</p>
        <p class="muted">שחקן שהתנתק או החליף טלפון — נכנס שוב לאותו קישור ובוחר את השם שלו מהרשימה.</p></div>
      </div>
    </div>

    <div class="frame card"><h3>שחקנים ותיקים</h3>${rolesTable(R)}</div>
    ${m.act >= 3 || m.status !== "lobby" ? `<div class="frame card"><h3>חידות קבוצתיות</h3>${groupTable(R)}</div>` : ""}

    <div class="cols">
      <div class="frame card"><div class="row" style="justify-content:space-between"><h3>🔑 פתרונות (למנחה בלבד)</h3><button class="btn ghost tiny" id="togsol">${S.showSol ? "הסתרה" : "הצגה"}</button></div>${S.showSol ? solutions() : `<p class="muted">מוסתר. אל תציגו את המסך הזה לשחקנים.</p>`}</div>
      <div class="frame card"><h3>יומן</h3><div class="feed" style="max-height:none">${feedList(R, 25).map((f) => `<div class="f ${f.kind}" style="font-size:14px">${new Date(f.at).toLocaleTimeString("he-IL")} · ${esc(f.text)}</div>`).join("")}</div></div>
    </div>`;
    window.scrollTo(0, scrollY);
    bind();
  }

  function rolesTable(R) {
    const players = Object.entries(R.players);
    const opts = (sel) => `<option value="">—</option>` + players.map(([pid, p]) => `<option value="${pid}" ${pid === sel ? "selected" : ""}>${esc(p.name)}</option>`).join("");
    const rows = E.ROLE_IDS.map((rid) => {
      const r = E.roleInfo(rid), st = R.roles[rid], cur = E.currentPk(R, rid);
      const owner = st.owner, ad = st.adopter;
      const pz = E.PK.map((k, i) => {
        const p = st.p[k];
        const lab = `${i + 1}${p.h ? " 💡" + p.h : ""}${p.w ? " ✗" + p.w : ""}`;
        return `<button class="${p.s ? "s" : k === cur ? "c" : ""}" data-force="${rid}|${k}" title="${esc(C.puzzles[rid][i].title)} — לחיצה: סימון כפתורה">${lab}</button>`;
      }).join("");
      const hintBtn = cur ? `<button class="btn ghost tiny" data-push="${rid}|${cur}" title="שליחת הרמז הבא לחידה הנוכחית, בלי לרדת מהמכסה">💡 שלח רמז</button>` : "";
      return `<tr><td>${r.icon} ${esc(r.name)}</td>
        <td><select data-assign="${rid}">${opts(owner)}</select>${ad ? `<div class="muted" style="font-size:12px">אומץ ע"י ${esc((R.players[ad] || {}).name || "?")}</div>` : ""}</td>
        <td>${owner || ad ? `<span data-online="${owner || ad}">⚫</span>` : ""}</td>
        <td><span class="pzs">${pz}</span></td><td>${st.done ? "🗝️ הושלם" : ""}</td><td>${hintBtn}</td>
        <td>${C.candles[rid].pos} · ${C.candles[rid].letter}</td></tr>`;
    }).join("");
    const extra = players.filter(([pid]) => !E.rolesOf(R, pid).length);
    return `<table class="grid"><tr><th>תפקיד</th><th>שחקן</th><th></th><th>חידות (לחיצה = פתרון ידני)</th><th>תיק</th><th></th><th>נר · אות</th></tr>${rows}</table>
      <div class="row" style="margin-top:10px">${players.map(([pid, p]) => `<span class="chip">${esc(p.name)} <a href="#" data-kick="${pid}" title="הסרה" style="text-decoration:none">✕</a></span>`).join("")}</div>
      ${extra.length ? `<p class="muted">שחקנים בלי תפקיד: ${extra.map(([, p]) => esc(p.name)).join(", ")}</p>` : ""}`;
  }

  function groupTable(R) {
    const g = R.group;
    const rows = ["g1", "g2", "g3"].map((k) => `<tr><td>${esc(C.group[k].title)}</td><td>${g[k].s ? "✅ נפתרה" : "—"}</td><td>${g[k].h ? "💡" + g[k].h : ""} ${g[k].w ? "✗" + g[k].w : ""}</td>
      <td>${g[k].s ? "" : `<button class="btn ghost tiny" data-gforce="${k}">סימון כפתורה</button> <button class="btn ghost tiny" data-push="group|${k}">💡 שלח רמז</button>`}</td></tr>`).join("");
    return `<table class="grid">${rows}<tr><td>שמונת הנרות</td><td>${g.g4.lit}/8 דולקים</td><td>משבי רוח: ${g.g4.resets || 0}</td>
      <td><button class="btn ghost tiny" id="lightnext" ${R.meta.act === 4 && g.g4.lit < 8 ? "" : "disabled"}>🕯️ הדלקת הנר הבא</button> <button class="btn ghost tiny" data-push="group|g4">💡 שלח רמז</button></td></tr></table>`;
  }

  function solutions() {
    const S2 = window.SOLUTIONS;
    if (!S2) return `<p class="muted">טוען...</p>`;
    let html = "";
    for (const rid of E.ROLE_IDS) {
      html += `<div style="margin-top:8px;color:var(--gold)">${E.roleInfo(rid).icon} ${esc(E.roleInfo(rid).name)}</div>`;
      for (const p of C.puzzles[rid]) { const s = S2[p.id]; html += `<div class="sol">${p.n}. ${esc(p.title)}: <b>${esc(s.answer)}</b><div class="muted">${esc(s.explain)}</div></div>`; }
    }
    html += `<div style="margin-top:8px;color:var(--gold)">חידות קבוצתיות</div>`;
    for (const g of ["g1", "g2", "g3", "g4"]) { const s = S2[g]; html += `<div class="sol">${esc(s.title)}: <b>${esc(s.answer)}</b><div class="muted">${esc(s.explain)}</div></div>`; }
    return html;
  }

  function bind() {
    const on = (id, fn) => { const el = $("#" + id); if (el) el.onclick = fn; };
    on("logout", () => { localStorage.removeItem(KEY); location.search = ""; });
    on("start", async () => {
      const n = Object.keys(S.R.players).length;
      if (n < 7 && !(await confirmBox(`רק ${n} שחקנים מחוברים. להתחיל בכל זאת?`, "להתחיל"))) return;
      gm(E.start);
    });
    on("pause", () => gm(E.pause));
    on("resume", () => gm(E.resume));
    on("togsol", () => { S.showSol = !S.showSol; render(); });
    on("lightnext", () => gm((R, now) => E.gm.lightNext(R, now)));
    on("sendmsg", () => { const t = $("#msg").value.trim(); if (t) gm((R, now) => E.gm.message(R, t, now)); });
    on("reset", async () => { if (await confirmBox("לאפס את כל ההתקדמות? השחקנים והתפקידים יישארו, המשחק יחזור ללובי.", "איפוס")) gm((R, now) => E.gm.resetProgress(R, now)); });
    on("wipe", async () => { if (await confirmBox("למחוק את החדר לגמרי? כל השחקנים ינותקו. אי אפשר לבטל.", "מחיקה")) { await DB.set("rooms/" + S.code, null); } });
    $$("[data-act]").forEach((b) => (b.onclick = async () => {
      const a = +b.dataset.act;
      if (await confirmBox(`לפתוח ידנית את מערכה ${a}: ${esc(C.story.act_names[a])}?`, "פתיחה")) gm((R, now) => E.gm.openAct(R, a, now));
    }));
    $$("[data-hints]").forEach((b) => (b.onclick = () => gm((R) => E.gm.hints(R, +b.dataset.hints))));
    $$("[data-force]").forEach((b) => (b.onclick = async () => {
      const [rid, pk] = b.dataset.force.split("|");
      if (S.R.roles[rid].p[pk].s) return;
      if (await confirmBox(`לסמן את "${esc(E.puzzle(rid, pk).title)}" (וכל מה שלפניה בתיק) כפתורה?`, "סימון")) gm((R, now) => E.gm.forceSolve(R, rid, pk, now));
    }));
    $$("[data-gforce]").forEach((b) => (b.onclick = async () => {
      const g = b.dataset.gforce;
      if (await confirmBox(`לסמן את "${esc(C.group[g].title)}" כפתורה?`, "סימון")) gm((R, now) => E.gm.forceGroup(R, g, now));
    }));
    $$("[data-push]").forEach((b) => (b.onclick = async () => {
      const [scope, key] = b.dataset.push.split("|");
      const r = await gm((R) => E.gm.pushHint(R, scope, key));
      toast(r.ok ? `💡 נשלח רמז ${r.level}` : "כל הרמזים כבר נפתחו.", r.ok ? "ok" : "bad");
    }));
    $$("[data-assign]").forEach((s) => (s.onchange = () => {
      const rid = s.dataset.assign, pid = s.value;
      if (!pid) gm((R) => { R.roles[rid].owner = null; return { ok: true }; });
      else gm((R) => E.gm.assign(R, pid, rid));
    }));
    $$("[data-kick]").forEach((a) => (a.onclick = async (e) => {
      e.preventDefault();
      const p = S.R.players[a.dataset.kick];
      if (await confirmBox(`להסיר את ${esc(p.name)} מהמשחק? התפקיד שלו יתפנה (ההתקדמות נשמרת).`, "הסרה")) gm((R, now) => E.gm.removePlayer(R, a.dataset.kick, now));
    }));
  }

  (async function boot() {
    await initDB();
    UI.demoBanner();
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    const code = UI.roomParam() || saved.code;
    if (code && saved.code === code && saved.ph) {
      const m = await DB.get(`rooms/${code}/meta`);
      if (m && m.pinHash === saved.ph) { open(code); return; }
    }
    login();
  })();

  window.HanukkahGM = { S, gm };
})();

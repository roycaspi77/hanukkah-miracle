/* Player phone screen. */
(function () {
  const C = window.CONTENT, E = window.Engine;
  const { esc, rich, $, $$, pick, toast, confirmBox, sparkle, shake, hanukkiah, act, feedList, itemHtml } = window.UI;
  const app = document.getElementById("app");
  const S = { msg: {}, code: "", pid: "", R: null, tab: null, rid: null, prev: null, unsub: null, busy: false, lastAct: 0 };
  const SESSION = "hnk.session.v1";

  // sessionStorage keeps each tab separate; localStorage lets a phone come back after closing the browser.
  // In local demo mode all "phones" are tabs of one browser, so only the per-tab store is used.
  const stores = () => (DB.mode === "local" ? [sessionStorage] : [sessionStorage, localStorage]);
  const save = () => stores().forEach((s) => s.setItem(SESSION, JSON.stringify({ code: S.code, pid: S.pid })));
  const load = () => { for (const s of stores()) { try { const v = JSON.parse(s.getItem(SESSION)); if (v && v.pid) return v; } catch (e) {} } return {}; };

  // ================================================================ join
  async function showJoin(msg) {
    if (S.unsub) { S.unsub(); S.unsub = null; }
    const code = UI.roomParam() || S.code || load().code || "";
    app.innerHTML = `
      <div style="text-align:center;margin:26px 0 8px"><div style="font-size:64px">🕎</div><h1 style="font-size:38px">מבצע נס חנוכה</h1>
      <p class="muted serif" style="font-size:18px">משחק הרפתקה שיתופי</p></div>
      <div class="frame card">
        <label for="jcode">קוד החדר</label>
        <input id="jcode" type="text" inputmode="numeric" maxlength="4" placeholder="4 ספרות" value="${esc(code)}" autocomplete="off">
        <label for="jname">הכינוי שלכם</label>
        <input id="jname" type="text" maxlength="18" placeholder="איך נקרא לכם?" autocomplete="off">
        <div class="wrongmsg" id="jmsg">${esc(msg || "")}</div>
        <button class="btn big" id="jgo">הצטרפות למשימה</button>
        <div id="rejoin"></div>
      </div>`;
    $("#jgo").onclick = doJoin;
    $("#jname").addEventListener("keydown", (e) => { if (e.key === "Enter") doJoin(); });
    $("#jcode").addEventListener("change", () => showRejoin($("#jcode").value.trim()));
    if (code.length === 4) showRejoin(code);
    ($("#jcode").value ? $("#jname") : $("#jcode")).focus();
  }

  async function showRejoin(code) {
    const box = $("#rejoin");
    if (!box || code.length !== 4) return;
    const R = await DB.get("rooms/" + code);
    if (!R || !R.players || !Object.keys(R.players).length) { box.innerHTML = ""; return; }
    const F = E.fix(R);
    box.innerHTML = `<p class="muted center" style="margin:18px 0 6px">כבר הצטרפתם קודם (או התנתקתם)? בחרו את השם שלכם:</p>
      <div class="btns" style="justify-content:center">${Object.entries(F.players).map(([pid, p]) => {
        const rr = E.rolesOf(F, pid).map((r) => E.roleInfo(r).icon).join("");
        return `<button class="btn ghost small" data-pid="${pid}">${rr} ${esc(p.name)}</button>`;
      }).join("")}</div>`;
    $$("button[data-pid]", box).forEach((b) => (b.onclick = async () => {
      const ok = await confirmBox(`להמשיך את המשחק בתור <b>${esc(b.textContent.trim())}</b>?`, "כן, זה אני");
      if (!ok) return;
      S.code = code; S.pid = b.dataset.pid; save(); enter();
    }));
  }

  async function doJoin() {
    const code = $("#jcode").value.replace(/\D/g, "");
    const name = $("#jname").value.trim();
    const msg = $("#jmsg");
    if (code.length !== 4) { msg.textContent = "קוד החדר הוא 4 ספרות."; return; }
    if (!name) { msg.textContent = "בחרו כינוי."; return; }
    $("#jgo").disabled = true;
    const pid = E.uid();
    const res = await act(code, (R, now) => E.join(R, pid, name, now));
    $("#jgo").disabled = false;
    if (!res.ok) {
      msg.textContent = { noroom: "לא מצאנו חדר עם הקוד הזה.", taken: "הכינוי הזה כבר תפוס — בחרו אחר (או בחרו את שמכם למטה).", full: "כל שמונת התפקידים כבר תפוסים.", name: "בחרו כינוי." }[res.err] || "משהו השתבש, נסו שוב.";
      shake($("#jgo"));
      return;
    }
    S.code = code; S.pid = pid; save();
    history.replaceState(null, "", "?room=" + code);
    enter();
  }

  // ================================================================ game
  function enter() {
    if (S.unsub) S.unsub();
    S.prev = null; S.sig = null;
    S.unsub = DB.on("rooms/" + S.code, (v) => {
      if (!v) { S.code = ""; save(); showJoin("החדר נסגר על ידי מנחה המשחק."); return; }
      const R = E.fix(v);
      if (!R.players[S.pid]) { showJoin("אתם לא רשומים בחדר הזה. הצטרפו מחדש."); return; }
      S.R = R;
      const sg = UI.sig(R);
      if (sg === S.sig) return;
      S.sig = sg;
      react(R, S.prev);
      render();
      S.prev = R;
    });
  }

  // heartbeat (online status + reconnect)
  setInterval(() => { if (S.code && S.pid && S.R && S.R.players[S.pid]) DB.set(`rooms/${S.code}/players/${S.pid}/lastSeen`, DB.now()); }, 10000);

  const myRoles = () => E.rolesOf(S.R, S.pid);

  // reactions to changes made by anyone
  function react(R, P) {
    if (!P) return;
    if (R.meta.act !== P.meta.act) {
      S.tab = null;
      toast(`✨ מערכה ${R.meta.act}: ${C.story.act_names[R.meta.act]}`, "ok");
      if (R.meta.act >= 3) sparkle();
    }
    const g4 = R.group.g4, pg4 = P.group.g4;
    if (g4.lit > pg4.lit) sparkle(innerWidth / 2, 160, 20);
    if ((g4.resets || 0) > (pg4.resets || 0)) { toast("🌬️ " + C.story.wind, "bad"); shake(app); }
    for (const g of ["g1", "g2", "g3"]) if (R.group[g].s && !P.group[g].s) { toast(`🔓 "${C.group[g].title}" נפתרה!`, "ok"); sparkle(); }
    for (const rid of myRoles()) for (const pk of E.PK) {
      if (R.roles[rid].p[pk].h > P.roles[rid].p[pk].h && S.busy !== "hint") toast("💡 השומר שלח לכם רמז!", "ok");
    }
  }

  function tabsFor(R) {
    const a = R.meta.act;
    const t = [];
    if (a === 2) t.push(["file", "📁", "התיק שלי"]);
    if (a === 3) t.push(["room", "🕵️", "חדר החקירות"]);
    if (a === 4) t.push(["candles", "🕎", "הנרות"]);
    t.push(["items", "🎒", "הממצאים שלי"], ["board", "📜", "לוח הצוות"]);
    if (a >= 3) t.push(["file", "📁", "התיקים"]);
    return t;
  }

  function render() {
    const R = S.R;
    // keep typed text and focus across re-renders
    const keep = {};
    $$("input[id]", app).forEach((i) => (keep[i.id] = i.value));
    const focusId = document.activeElement && document.activeElement.id;

    const me = R.players[S.pid];
    const roles = myRoles();
    const icons = roles.map((r) => E.roleInfo(r).icon).join(" ");
    const last = feedList(R, 1)[0];
    let html = `<div class="topbar"><h1>מבצע נס חנוכה</h1><div class="me"><span>${esc(me.name)}</span><span class="ri">${icons}</span></div></div>`;
    if (last && R.meta.status !== "lobby") html += `<div class="frame keeper-line"><span class="kav">🕯️</span><span>${esc(last.text)}</span></div>`;

    if (R.meta.status === "lobby") html += viewLobby(R, roles);
    else if (R.meta.status === "won") html += viewVictory(R);
    else {
      const tabs = tabsFor(R);
      if (!S.tab || !tabs.some((t) => t[0] === S.tab)) S.tab = tabs[0][0];
      html += `<div id="view">${({ file: viewFile, items: viewItems, board: viewBoard, room: viewRoom, candles: viewCandles })[S.tab](R)}</div>`;
      html += `<nav class="tabs">${tabs.map(([k, i, l]) => `<button data-tab="${k}" class="${S.tab === k ? "on" : ""}"><span class="ti">${i}</span>${l}</button>`).join("")}</nav>`;
    }
    if (R.meta.status === "paused") html += `<div class="overlay"><div><div class="moon">🌙</div><h2>המשחק בהשהיה</h2><p class="serif" style="font-size:19px">השומר מבקש מכם לחכות רגע... האור עוד יחזור.</p></div></div>`;
    app.innerHTML = html;

    for (const id in keep) { const i = document.getElementById(id); if (i) i.value = keep[id]; }
    if (focusId) { const f = document.getElementById(focusId); if (f && f.tagName === "INPUT") f.focus(); }
    bind();
  }

  // ---------------------------------------------------------------- lobby
  function viewLobby(R, roles) {
    const rid = roles[0];
    if (!rid) return `<div class="frame card center"><p>ממתינים לתפקיד...</p></div>`;
    const r = E.roleInfo(rid);
    const n = Object.keys(R.players).length;
    return `<div class="frame role-card"><div class="flip">
        <div class="muted">התפקיד שלך</div>
        <div class="role-icon">${r.icon}</div>
        <div class="role-name">${esc(r.name)}</div>
        <p class="serif" style="font-size:18px">${esc(r.desc)}</p></div></div>
      <div class="frame card story-lines">${C.story.intro.map((l) => `<p>${esc(l)}</p>`).join("")}</div>
      <div class="frame keeper-line"><span class="kav">🕯️</span><span>${esc(C.story.keeper_intro)}</span></div>
      <p class="center muted">${n} חוקרים בצוות. ממתינים שמנחה המשחק יתחיל...</p>`;
  }

  // ---------------------------------------------------------------- personal file
  function roleChips(roles) {
    if (roles.length < 2) return "";
    return `<div class="btns" style="margin:6px 0">${roles.map((r) => `<button class="btn small ${r === S.rid ? "" : "ghost"}" data-file="${r}">${E.roleInfo(r).icon} ${esc(E.roleInfo(r).name)}</button>`).join("")}</div>`;
  }

  function viewFile(R) {
    const roles = myRoles();
    if (!roles.includes(S.rid)) S.rid = roles.find((r) => !R.roles[r].done) || roles[0];
    const rid = S.rid;
    let html = roleChips(roles);
    const pk = E.currentPk(R, rid);
    if (pk) html += puzzleCard(R, rid, pk);
    else html += secretCard(R, rid);
    // adoption offer
    const orph = E.orphans(R);
    if (orph.length && roles.some((r) => R.roles[r].done) && R.meta.act === 2) {
      html += `<div class="frame card center"><h3>📂 תיק יתום</h3><p>${esc(C.story.orphan)}</p>
        <div class="btns" style="justify-content:center">${orph.map((r) => `<button class="btn orange" data-adopt="${r}">אימוץ התיק של ${E.roleInfo(r).icon} ${esc(E.roleInfo(r).name)}</button>`).join("")}</div></div>`;
    }
    return html;
  }

  function steps(R, rid) {
    const cur = E.currentPk(R, rid);
    return `<div class="steps">${E.PK.map((k) => `<i class="${R.roles[rid].p[k].s ? "done" : k === cur ? "cur" : ""}"></i>`).join("")}</div>`;
  }

  function hintBlock(R, h, hints, scope, key) {
    const left = E.hintsLeft(R);
    const shown = hints.slice(0, h || 0).map((t, i) => `<div class="hint"><b>רמז ${i + 1}:</b> ${esc(t)}</div>`).join("");
    const canMore = (h || 0) < 3;
    return `<div class="hint-row">
        <button class="btn ghost small" data-hint="${scope}|${key}" ${canMore && left > 0 ? "" : "disabled"}>💡 ${canMore ? "קבלת רמז " + ((h || 0) + 1) + "/3" : "כל הרמזים נפתחו"}</button>
        <span class="muted" style="font-size:14px">נותרו לצוות: <b style="color:var(--flame)">${left}</b> רמזים</span></div>
      ${left <= 0 && canMore ? `<p class="muted center" style="font-size:14px">הרמזים של הצוות נגמרו — אפשר לבקש עזרה ממנחה המשחק.</p>` : ""}
      <div class="hints">${shown}</div>`;
  }

  function puzzleCard(R, rid, pk) {
    const p = E.puzzle(rid, pk);
    const st = R.roles[rid].p[pk];
    let needs = "";
    if (p.needs) {
      const nr = E.roleInfo(p.needs);
      const sh = R.shared[p.needs + "_frag"];
      needs = `<div class="needs">🤝 חלק מהמידע לחידה הזו נמצא אצל <b>${nr.icon} ${esc(nr.name)}</b>${R.players[E.holder(R, p.needs)] ? " (" + esc(R.players[E.holder(R, p.needs)].name) + ")" : ""}.
        ${sh ? "<div style='margin-top:8px'>המידע כבר שותף עם הצוות:</div>" + itemHtml(E.items(R, p.needs).find((i) => i.item === "frag")) : " בקשו ממנו לשתף את הממצא שלו."}</div>`;
    }
    return `<div class="frame card" id="pzcard">
      <div class="pz-head"><div class="chips"><span class="chip">${esc(C.types[p.type])}</span><span class="chip ${p.diff}">${esc(C.diff[p.diff])}</span></div>${steps(R, rid)}</div>
      <div class="muted" style="font-size:14px">${E.roleInfo(rid).icon} ${esc(E.roleInfo(rid).name)} · חידה ${p.n} מתוך 3</div>
      <h2 class="pz-title">${esc(p.title)}</h2>
      <div class="pz-story">${rich(p.story)}</div>
      <div class="pz-text">${rich(p.text)}</div>
      ${p.visual || ""}
      ${needs}
      <div class="answer-box">
        <input type="text" id="ans-${p.id}" placeholder="התשובה שלכם" autocomplete="off" enterkeyhint="done">
        <button class="btn big" data-check="${rid}|${pk}">🔑 בדיקת תשובה</button>
        <div class="wrongmsg" id="wm-${p.id}">${esc(S.msg[p.id] || "")}</div>
      </div>
      ${hintBlock(R, st.h, p.hints, rid, pk)}
    </div>`;
  }

  function secretCard(R, rid) {
    const s = E.puzzle(rid, "p3").reward;
    return `<div class="frame secret">
      <div class="chest">🗝️</div>
      <h2>התיק של ${esc(E.roleInfo(rid).name)} פוענח!</h2>
      <p class="serif" style="font-size:18px">${esc(C.story.file_done)}</p>
      <div class="muted">האות הסודית שלך</div>
      <div class="big-letter">${esc(s.letter)}</div>
      <div class="item"><div class="item-title">רמז הנר שלך</div><p>${esc(s.clue)}</p></div>
      <div class="item"><div class="item-title">קלף אירוע</div><div class="event-card"><span class="ev-letter">${esc(s.event.letter)}</span><div>${esc(s.event.text)}</div></div></div>
      <p class="muted">${E.filesDone(R)}/8 תיקים פוענחו. ${R.meta.act === 2 ? "עזרו לחברים שעוד לא סיימו — ושתפו ממצאים!" : ""}</p>
    </div>`;
  }

  // ---------------------------------------------------------------- items / board
  function shareFooter(R, it) {
    const on = R.shared[it.rid + "_" + it.item];
    return `<div class="item-foot">${on ? `<span class="shared-tag">✓ שותף עם הצוות</span><button class="btn ghost tiny" data-unshare="${it.rid}|${it.item}">ביטול</button>`
      : `<button class="btn small" data-share="${it.rid}|${it.item}">📣 שתף עם הקבוצה</button>`}</div>`;
  }
  function viewItems(R) {
    let all = [];
    for (const rid of myRoles()) all = all.concat(E.items(R, rid));
    if (!all.length) return `<div class="frame card center"><p>עוד לא אספתם ממצאים. כל חידה שתפתרו תעניק לכם ממצא.</p></div>`;
    return `<p class="muted center">${esc(C.story.share_tip)}</p>` +
      all.map((it) => itemHtml(it, { showRole: myRoles().length > 1, footer: shareFooter(R, it) })).join("");
  }
  function sharedItems(R) {
    return Object.values(R.shared).sort((a, b) => a.at - b.at)
      .map((s) => E.items(R, s.rid).find((i) => i.item === s.item)).filter(Boolean);
  }
  function viewBoard(R) {
    const list = sharedItems(R);
    return `<div class="frame card"><h3>📜 לוח הממצאים של הצוות</h3><p class="muted">כל מה שחברי הצוות בחרו לשתף. מופיע גם על המסך המרכזי.</p></div>` +
      (list.length ? list.map((it) => itemHtml(it, { showRole: true })).join("") : `<p class="center muted">עדיין לא שותף שום דבר.</p>`);
  }

  // ---------------------------------------------------------------- act 3
  function viewRoom(R) {
    let html = `<div class="frame keeper-line"><span class="kav">🕵️</span><span>שלוש חידות קבוצתיות. כל אחת דורשת מידע מכמה חוקרים. דברו, שתפו, והקלידו את הפתרון מכל טלפון.</span></div>`;
    for (const g of ["g1", "g2", "g3"]) {
      const G = C.group[g], st = R.group[g];
      if (st.s) { html += `<div class="frame card"><h3>✅ ${esc(G.title)}</h3><p class="gsolved">נפתרה!</p>${g === "g3" ? `<p class="serif">ההודעה המפוענחת: "${esc(C.g3.plain)}"</p>` : ""}</div>`; continue; }
      html += `<div class="frame card" id="g-${g}">
        <div class="pz-head"><div class="chips"><span class="chip">${esc(C.types[G.type])}</span><span class="chip ${G.diff}">${esc(C.diff[G.diff])}</span></div></div>
        <h2 class="pz-title">${esc(G.title)}</h2>
        <div class="pz-story">${rich(G.story)}</div>
        <div class="pz-text">${rich(G.text)}</div>
        ${mineFor(R, g)}
        <div class="answer-box"><input type="text" id="ans-${g}" placeholder="הפתרון של הצוות" autocomplete="off">
          <button class="btn big" data-gcheck="${g}">🔑 בדיקה</button><div class="wrongmsg" id="wm-${g}">${esc(S.msg[g] || "")}</div></div>
        ${hintBlock(R, st.h, G.hints, "group", g)}
      </div>`;
    }
    return html;
  }
  function mineFor(R, g) {
    const want = { g1: ["event"], g2: ["art"], g3: ["key", "cipher"] }[g];
    let its = [];
    for (const rid of myRoles()) its = its.concat(E.items(R, rid).filter((i) => want.includes(i.item)));
    if (!its.length) return `<p class="muted">לחידה הזו אין לכם פריט משלכם — עזרו לחברים לחשוב!</p>`;
    return `<div class="muted" style="margin-top:10px">מה שיש לכם לחידה הזו:</div>` + its.map((it) => itemHtml(it, { footer: shareFooter(R, it) })).join("");
  }

  // ---------------------------------------------------------------- act 4
  function viewCandles(R) {
    const lit = R.group.g4.lit;
    const letters = [...C.candleWord.replace(/\s/g, "")];
    const mine = myRoles().map((r) => ({ r, ...C.candles[r] }));
    return `<div class="frame card"><div class="big-hk">${hanukkiah(lit, { letters, numbers: true })}</div>
        <p class="center serif" style="font-size:19px">${lit < 8 ? `דולקים ${lit} מתוך 8 נרות. עכשיו תורו של <b style="color:var(--flame)">נר ${lit + 1}</b>.` : "כל הנרות דולקים!"}</p></div>
      ${mine.map((m) => `<div class="frame card candle-me">
        <div class="muted">${E.roleInfo(m.r).icon} ${esc(E.roleInfo(m.r).name)} — האות שלך</div>
        <div class="big-letter">${esc(m.letter)}</div>
        <div class="item"><div class="item-title">רמז הנר שלך</div><p>${esc(m.clue)}</p></div></div>`).join("")}
      <div class="frame card candle-me">
        <p>כשמגיע תורכם — הקלידו את האות שלכם והדליקו. <br><span class="muted">טעות בתור תכבה את כל הנרות!</span></p>
        <div class="row"><input type="text" id="ans-candle" maxlength="2" placeholder="אות"><button class="btn orange" data-light="1" style="flex:none">🕯️ הדלקה</button></div>
        <div class="wrongmsg" id="wm-candle">${esc(S.msg.candle || "")}</div>
      </div>
      <div class="frame card">${hintBlock(R, R.group.g4.h, C.group.g4.hints, "group", "g4")}</div>`;
  }

  // ---------------------------------------------------------------- victory
  function viewVictory(R) {
    const st = E.stats(R, DB.now());
    setTimeout(() => sparkle(), 300);
    return `<div class="frame card victory">
      <div class="big-hk">${hanukkiah(8, { letters: [...C.candleWord.replace(/\s/g, "")] })}</div>
      <p class="serif" style="font-size:21px">${esc(C.story.act[5])}</p>
      <div class="title" style="font-size:30px">${esc(C.team)}</div>
      <div class="vstats">
        <div class="frame pill"><div class="v">${st.solved}/${st.total}</div><div class="l">חידות נפתרו</div></div>
        <div class="frame pill"><div class="v">${st.hints}</div><div class="l">רמזים</div></div>
        <div class="frame pill"><div class="v">${UI.fmtTime(st.ms)}</div><div class="l">זמן משחק</div></div>
      </div></div>`;
  }

  // ================================================================ events
  function bind() {
    $$("[data-tab]").forEach((b) => (b.onclick = () => { S.tab = b.dataset.tab; render(); scrollTo(0, 0); }));
    $$("[data-file]", app).forEach((b) => (b.onclick = () => { S.rid = b.dataset.file; render(); }));
    $$("[data-check]").forEach((b) => (b.onclick = () => checkPersonal(b)));
    $$("[data-gcheck]").forEach((b) => (b.onclick = () => checkGroup(b)));
    $$("[data-hint]").forEach((b) => (b.onclick = () => askHint(b)));
    $$("[data-share]").forEach((b) => (b.onclick = async () => {
      const [rid, item] = b.dataset.share.split("|");
      const r = await act(S.code, (R, now) => E.share(R, S.pid, rid, item, now));
      if (r.ok) toast("📣 הממצא שותף עם הצוות ומופיע על המסך המרכזי.", "ok");
    }));
    $$("[data-unshare]").forEach((b) => (b.onclick = async () => {
      const [rid, item] = b.dataset.unshare.split("|");
      await act(S.code, (R) => E.unshare(R, S.pid, rid, item));
    }));
    $$("[data-adopt]").forEach((b) => (b.onclick = async () => {
      const rid = b.dataset.adopt;
      if (!(await confirmBox(`לאמץ את התיק של <b>${esc(E.roleInfo(rid).name)}</b>? תצטרכו לפתור גם אותו, והאות והרמזים שלו יהיו באחריותכם.`, "כן, אני לוקח/ת"))) return;
      const r = await act(S.code, (R, now) => E.adopt(R, S.pid, rid, now));
      if (r.ok) { S.rid = rid; toast("📂 התיק אומץ! בהצלחה.", "ok"); render(); }
      else toast("מישהו אחר כבר אימץ את התיק.", "bad");
    }));
    $$("[data-light]").forEach((b) => (b.onclick = lightCandle));
    $$("input[id^=ans-]").forEach((i) => i.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      const btn = i.parentElement.querySelector("button");
      if (btn) btn.click();
    }));
  }

  async function checkPersonal(btn) {
    const [rid, pk] = btn.dataset.check.split("|");
    const p = E.puzzle(rid, pk);
    const input = $("#ans-" + p.id);
    const text = input.value.trim();
    if (!text || S.busy) return;
    S.busy = "check"; btn.disabled = true;
    const ok = await E.checkAnswer(p.id, text, p.h);
    if (ok) {
      const rect = btn.getBoundingClientRect();
      sparkle(rect.left + rect.width / 2, rect.top);
      input.value = "";
      const r = await act(S.code, (R, now) => E.solve(R, S.pid, rid, pk, now));
      S.busy = false;
      if (!r.ok && r.err === "notplaying") { toast("המשחק בהשהיה.", "bad"); btn.disabled = false; return; }
      toast(`✨ ${pick(C.story.right)}`, "ok");
      if (r.fileDone) setTimeout(() => sparkle(undefined, undefined, 50), 400);
      scrollTo({ top: 0, behavior: "smooth" });
    } else {
      S.busy = false; btn.disabled = false;
      S.msg[p.id] = pick(C.story.wrong);
      const wm = $("#wm-" + p.id);
      if (wm) wm.textContent = S.msg[p.id];
      await act(S.code, (R) => E.wrong(R, rid, pk));
      shake($("#pzcard"));
    }
  }

  async function checkGroup(btn) {
    const g = btn.dataset.gcheck;
    const input = $("#ans-" + g);
    const text = input.value.trim();
    if (!text || S.busy) return;
    S.busy = "check"; btn.disabled = true;
    const ok = await E.checkAnswer(g, text, C.group[g].h);
    if (ok) {
      input.value = "";
      await act(S.code, (R, now) => E.solveGroup(R, g, now, S.pid));
      S.busy = false;
    } else {
      S.busy = false; btn.disabled = false;
      S.msg[g] = pick(C.story.wrong);
      const wm = $("#wm-" + g);
      if (wm) wm.textContent = S.msg[g];
      await act(S.code, (R) => E.wrong(R, "group", g));
      shake($("#g-" + g));
    }
  }

  async function askHint(btn) {
    const [scope, key] = btn.dataset.hint.split("|");
    const st = scope === "group" ? S.R.group[key] : S.R.roles[scope].p[key];
    const lvl = (st.h || 0) + 1;
    const ok = await confirmBox(`לפתוח את <b>רמז ${lvl}</b>?<br><span class="muted">הרמז יורד מהמכסה המשותפת של הצוות (נותרו ${E.hintsLeft(S.R)}).</span>`, "כן, פתחו רמז");
    if (!ok) return;
    S.busy = "hint";
    const r = await act(S.code, (R) => E.hint(R, scope, key));
    S.busy = false;
    if (!r.ok) toast(r.err === "quota" ? "נגמרו הרמזים של הצוות." : "אי אפשר לפתוח רמז כרגע.", "bad");
  }

  async function lightCandle() {
    const input = $("#ans-candle");
    const letter = input.value.trim();
    const wm = $("#wm-candle");
    if (!letter) return;
    const r = await act(S.code, (R, now) => E.light(R, S.pid, letter, now));
    input.value = "";
    if (r.ok) { S.msg.candle = ""; toast(`🕯️ נר ${r.lit} נדלק!`, "ok"); }
    else if (r.err === "notyourletter" || r.err === "oneletter") { S.msg.candle = "זו לא האות שלכם. הקלידו את האות הסודית שקיבלתם."; if (wm) wm.textContent = S.msg.candle; }
    else if (r.err === "act") toast("עוד לא הגיע הזמן להדליק.", "bad");
  }

  // ================================================================ boot
  (async function boot() {
    await initDB();
    UI.demoBanner();
    const s = load();
    const code = UI.roomParam();
    if (s.pid && s.code && (!code || code === s.code)) {
      const p = await DB.get(`rooms/${s.code}/players/${s.pid}`);
      if (p) { S.code = s.code; S.pid = s.pid; enter(); return; }
    }
    S.code = code;
    showJoin();
  })();

  window.Hanukkah = { S, render };
})();

/* Game rules. Pure functions that mutate a room object inside a DB transaction.
 * Room shape (rooms/{code}):
 *  meta:    {code,status:'lobby'|'playing'|'paused'|'won',act,created,startedAt,pausedAt,pausedMs,endedAt,pinHash,hintQuota,hintsUsed}
 *  players: {pid:{name,joinedAt,lastSeen}}
 *  roles:   {rid:{owner,adopter,p:{p1:{s,h,w},p2,p3},done}}
 *  group:   {g1:{s,h,w,by},g2,g3,g4:{lit,resets,h}}
 *  shared:  {rid_item:{rid,item,by,at}}
 *  feed:    {key:{at,kind,text}}
 */
(function () {
  const C = window.CONTENT;
  const ROLE_IDS = C.roles.map((r) => r.id);
  const PK = ["p1", "p2", "p3"];
  const FINALS = { "ך": "כ", "ם": "מ", "ן": "נ", "ף": "פ", "ץ": "צ" };

  // ---------------------------------------------------------------- answers
  function norm(s) {
    s = String(s || "").replace(/[֑-ׇ]/g, "").toLowerCase();
    s = s.replace(/[ךםןףץ]/g, (c) => FINALS[c]);
    return s.replace(/[^א-ת0-9a-z]/g, "");
  }
  const skel = (n) => (n ? n[0] + n.slice(1).replace(/[וי]/g, "") : n);
  function keys(s) {
    const n = norm(s);
    const out = new Set([skel(n)]);
    if (n.startsWith("ה") && n.length > 2) out.add(skel(n.slice(1)));
    out.delete("");
    return [...out];
  }
  async function sha(t) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 24);
  }
  async function checkAnswer(id, text, hashes) {
    for (const k of keys(text)) if (hashes.includes(await sha(C.salt + id + "|" + k))) return true;
    return false;
  }

  // ---------------------------------------------------------------- helpers
  const rnd = (n) => Math.floor(Math.random() * n);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const puzzle = (rid, pk) => C.puzzles[rid][PK.indexOf(pk)];
  const roleInfo = (rid) => C.roles.find((r) => r.id === rid);

  function fix(R) {
    R = R || {};
    R.meta = R.meta || {};
    R.players = R.players || {};
    R.roles = R.roles || {};
    for (const rid of ROLE_IDS) {
      const r = (R.roles[rid] = R.roles[rid] || {});
      r.p = r.p || {};
      for (const pk of PK) r.p[pk] = r.p[pk] || {};
    }
    R.group = R.group || {};
    for (const g of ["g1", "g2", "g3"]) R.group[g] = R.group[g] || {};
    R.group.g4 = R.group.g4 || {};
    R.group.g4.lit = R.group.g4.lit || 0;
    R.shared = R.shared || {};
    R.feed = R.feed || {};
    R.meta.hintQuota = R.meta.hintQuota == null ? 8 : R.meta.hintQuota;
    R.meta.hintsUsed = R.meta.hintsUsed || 0;
    R.meta.pausedMs = R.meta.pausedMs || 0;
    R.meta.act = R.meta.act || 1;
    return R;
  }

  function feed(R, text, kind, now) {
    const key = String(now).padStart(15, "0") + "_" + Math.random().toString(36).slice(2, 6);
    R.feed[key] = { at: now, kind: kind || "keeper", text };
    const ks = Object.keys(R.feed).sort();
    while (ks.length > 40) delete R.feed[ks.shift()];
  }

  // roles held by a player (owned or adopted)
  function rolesOf(R, pid) {
    return ROLE_IDS.filter((rid) => R.roles[rid].owner === pid || R.roles[rid].adopter === pid);
  }
  const holder = (R, rid) => R.roles[rid].owner || R.roles[rid].adopter || null;
  const orphans = (R) => ROLE_IDS.filter((rid) => !holder(R, rid));
  const solvedCount = (R, rid) => PK.filter((pk) => R.roles[rid].p[pk].s).length;
  const currentPk = (R, rid) => PK.find((pk) => !R.roles[rid].p[pk].s) || null;
  const filesDone = (R) => ROLE_IDS.filter((rid) => R.roles[rid].done).length;

  function elapsed(R, now) {
    const m = R.meta;
    if (!m.startedAt) return 0;
    const end = m.endedAt || now;
    const paused = m.pausedMs + (m.status === "paused" && m.pausedAt ? now - m.pausedAt : 0);
    return Math.max(0, end - m.startedAt - paused);
  }
  const hintsLeft = (R) => Math.max(0, R.meta.hintQuota - R.meta.hintsUsed);

  function stats(R, now) {
    let solved = 0;
    for (const rid of ROLE_IDS) solved += solvedCount(R, rid);
    for (const g of ["g1", "g2", "g3"]) if (R.group[g].s) solved++;
    if (R.group.g4.lit >= 8) solved++;
    const completed = Object.keys(R.players).filter((pid) => rolesOf(R, pid).some((rid) => R.roles[rid].done)).length;
    return { solved, total: 28, hints: R.meta.hintsUsed, ms: elapsed(R, now), players: Object.keys(R.players).length, completed };
  }

  // ---------------------------------------------------------------- actions (call inside DB.tx)
  function create(code, pinHash, now) {
    const R = fix({});
    R.meta = Object.assign(R.meta, { code, status: "lobby", act: 1, created: now, pinHash });
    feed(R, C.story.keeper_intro, "keeper", now);
    return R;
  }

  function join(R, pid, name, now) {
    name = String(name || "").trim().slice(0, 18);
    if (R.players[pid]) {
      if (name) R.players[pid].name = name;
      R.players[pid].lastSeen = now;
      return { ok: true, rejoin: true };
    }
    if (!name) return { ok: false, err: "name" };
    if (Object.values(R.players).some((p) => p.name === name)) return { ok: false, err: "taken" };
    const free = ROLE_IDS.filter((rid) => !holder(R, rid));
    if (!free.length) return { ok: false, err: "full" };
    const rid = free[rnd(free.length)];
    R.players[pid] = { name, joinedAt: now, lastSeen: now };
    R.roles[rid].owner = pid;
    feed(R, `${name} הצטרף/ה לצוות בתפקיד ${roleInfo(rid).name} ${roleInfo(rid).icon}`, "join", now);
    return { ok: true, rid };
  }

  function start(R, now) {
    const n = Object.keys(R.players).length;
    if (n < 1) return { ok: false, err: "noplayers" };
    if (R.meta.status !== "lobby") return { ok: false, err: "started" };
    R.meta.status = "playing";
    R.meta.act = 2;
    R.meta.startedAt = now;
    feed(R, C.story.act[2], "act", now);
    if (orphans(R).length) feed(R, C.story.orphan, "keeper", now);
    return { ok: true };
  }

  function pause(R, now) {
    if (R.meta.status !== "playing") return { ok: false };
    R.meta.status = "paused"; R.meta.pausedAt = now;
    return { ok: true };
  }
  function resume(R, now) {
    if (R.meta.status !== "paused") return { ok: false };
    R.meta.pausedMs += now - (R.meta.pausedAt || now);
    R.meta.pausedAt = null;
    R.meta.status = "playing";
    return { ok: true };
  }

  function advance(R, now) {
    const m = R.meta;
    if (m.status === "lobby" || m.status === "won") return;
    if (m.act === 2 && filesDone(R) === ROLE_IDS.length) {
      m.act = 3; feed(R, C.story.act[3], "act", now);
    }
    if (m.act === 3 && R.group.g1.s && R.group.g2.s && R.group.g3.s) {
      m.act = 4; feed(R, C.story.act[4], "act", now);
    }
    if (m.act === 4 && R.group.g4.lit >= 8) {
      m.act = 5; m.status = "won"; m.endedAt = now; feed(R, C.story.act[5], "act", now);
    }
  }

  function markSolved(R, rid, pk, now, by) {
    const st = R.roles[rid].p[pk];
    if (st.s) return { ok: true, already: true };
    st.s = now; st.by = by || null;
    let fileDone = false;
    if (solvedCount(R, rid) === 3 && !R.roles[rid].done) {
      R.roles[rid].done = now; fileDone = true;
      const who = R.players[holder(R, rid)];
      feed(R, `התיק של ${roleInfo(rid).name}${who ? " (" + who.name + ")" : ""} נפתח עד הסוף! ${filesDone(R)}/8 תיקים פוענחו.`, "file", now);
    }
    advance(R, now);
    return { ok: true, fileDone };
  }

  function solve(R, pid, rid, pk, now) {
    if (R.meta.status !== "playing") return { ok: false, err: "notplaying" };
    if (!rolesOf(R, pid).includes(rid)) return { ok: false, err: "notyours" };
    if (currentPk(R, rid) !== pk) return { ok: false, err: "order" };
    return markSolved(R, rid, pk, now, pid);
  }

  function wrong(R, scope, key) {
    const st = scope === "group" ? R.group[key] : R.roles[scope].p[key];
    st.w = (st.w || 0) + 1;
    return { ok: true };
  }

  function hint(R, scope, key, force) {
    if (!force && R.meta.status !== "playing") return { ok: false, err: "notplaying" };
    const st = scope === "group" ? R.group[key] : R.roles[scope].p[key];
    if ((st.h || 0) >= 3) return { ok: false, err: "max" };
    if (!force && hintsLeft(R) <= 0) return { ok: false, err: "quota" };
    st.h = (st.h || 0) + 1;
    if (!force) R.meta.hintsUsed++;
    return { ok: true, level: st.h };
  }

  function adopt(R, pid, rid, now) {
    if (holder(R, rid)) return { ok: false, err: "taken" };
    if (!rolesOf(R, pid).some((r) => R.roles[r].done)) return { ok: false, err: "notdone" };
    R.roles[rid].adopter = pid;
    feed(R, `${R.players[pid].name} אימץ/ה את התיק היתום של ${roleInfo(rid).name}. כל הכבוד!`, "join", now);
    return { ok: true };
  }

  // what a role has collected so far
  function items(R, rid) {
    const out = [];
    const st = R.roles[rid].p;
    const P = C.puzzles[rid];
    if (st.p1.s) out.push({ item: "frag", rid, ...P[0].reward });
    if (st.p2.s) out.push({ item: "art", rid, ...P[1].reward });
    if (st.p3.s) {
      const s = P[2].reward;
      out.push({ item: "event", rid, title: "קלף אירוע", letter: s.event.letter, text: s.event.text });
      out.push({ item: "candle", rid, title: "רמז הנר שלך", text: s.clue });
      if (rid === "decoder") out.push({ item: "key", rid, title: "מפתח הצופן", text: C.g3.key });
      if (rid === "keeper") out.push({ item: "cipher", rid, title: "ההודעה המוצפנת", text: C.g3.cipher, cipher: true });
    }
    return out;
  }

  function share(R, pid, rid, item, now) {
    if (!rolesOf(R, pid).includes(rid)) return { ok: false, err: "notyours" };
    if (!items(R, rid).some((i) => i.item === item)) return { ok: false, err: "noitem" };
    const id = rid + "_" + item;
    if (R.shared[id]) return { ok: true, already: true };
    R.shared[id] = { rid, item, by: pid, at: now };
    return { ok: true };
  }
  function unshare(R, pid, rid, item) {
    if (!rolesOf(R, pid).includes(rid)) return { ok: false };
    delete R.shared[rid + "_" + item];
    return { ok: true };
  }

  function solveGroup(R, gid, now, by) {
    if (R.meta.status !== "playing" && by !== "gm") return { ok: false, err: "notplaying" };
    if (R.meta.act !== 3 && by !== "gm") return { ok: false, err: "act" };
    const g = R.group[gid];
    if (g.s) return { ok: true, already: true };
    g.s = now; g.by = by || null;
    const name = by && R.players[by] ? R.players[by].name : "";
    feed(R, `החידה הקבוצתית "${C.group[gid].title}" נפתרה!${name ? " (הוקלד על ידי " + name + ")" : ""}`, "group", now);
    advance(R, now);
    return { ok: true };
  }

  // candle lighting: the right holder must type the right letter, in order 1..8
  function light(R, pid, letter, now) {
    if (R.meta.status !== "playing" || R.meta.act !== 4) return { ok: false, err: "act" };
    const g4 = R.group.g4;
    const next = g4.lit + 1;
    const rid = ROLE_IDS.find((r) => C.candles[r].pos === next);
    const mine = rolesOf(R, pid);
    const myTurnRole = mine.includes(rid);
    const typed = norm(letter);
    const myLetters = mine.map((r) => norm(C.candles[r].letter));
    if (!typed || typed.length !== 1) return { ok: false, err: "oneletter" };
    if (!myLetters.includes(typed)) return { ok: false, err: "notyourletter" };
    if (myTurnRole && typed === norm(C.candles[rid].letter)) {
      g4.lit = next;
      feed(R, `נר ${next} נדלק! 🕯️`, "candle", now);
      advance(R, now);
      return { ok: true, lit: next };
    }
    g4.lit = 0;
    g4.resets = (g4.resets || 0) + 1;
    feed(R, C.story.wind, "wind", now);
    return { ok: false, err: "wind" };
  }

  // ---------------------------------------------------------------- game-master actions
  const gm = {
    openAct(R, act, now) {
      R.meta.act = act;
      if (R.meta.status === "lobby") { R.meta.status = "playing"; R.meta.startedAt = now; }
      if (act === 5) { R.meta.status = "won"; R.meta.endedAt = now; R.group.g4.lit = 8; }
      else if (R.meta.status === "won") { R.meta.status = "playing"; R.meta.endedAt = null; }
      feed(R, C.story.act[act], "act", now);
      return { ok: true };
    },
    forceSolve(R, rid, pk, now) {
      for (const k of PK) { if (R.roles[rid].p[k].s) continue; markSolved(R, rid, k, now, "gm"); if (k === pk) break; }
      return { ok: true };
    },
    forceGroup(R, gid, now) { return solveGroup(R, gid, now, "gm"); },
    lightNext(R, now) {
      if (R.group.g4.lit >= 8) return { ok: false };
      R.group.g4.lit++;
      feed(R, `נר ${R.group.g4.lit} נדלק! 🕯️`, "candle", now);
      advance(R, now);
      return { ok: true };
    },
    hints(R, delta) { R.meta.hintQuota = Math.max(R.meta.hintsUsed, R.meta.hintQuota + delta); return { ok: true }; },
    pushHint(R, scope, key) { return hint(R, scope, key, true); },
    removePlayer(R, pid, now) {
      const p = R.players[pid];
      if (!p) return { ok: false };
      for (const rid of ROLE_IDS) {
        if (R.roles[rid].owner === pid) R.roles[rid].owner = null;
        if (R.roles[rid].adopter === pid) R.roles[rid].adopter = null;
      }
      delete R.players[pid];
      feed(R, `${p.name} יצא/ה מהמשחק.`, "join", now);
      return { ok: true };
    },
    // give role rid to player pid (as owner). If the role is held by someone else, they swap.
    assign(R, pid, rid) {
      const mineOwned = ROLE_IDS.find((r) => R.roles[r].owner === pid);
      const other = R.roles[rid].owner;
      if (mineOwned === rid) return { ok: true };
      R.roles[rid].owner = pid;
      if (R.roles[rid].adopter === pid) R.roles[rid].adopter = null;
      if (mineOwned) R.roles[mineOwned].owner = other || null;
      return { ok: true };
    },
    message(R, text, now) { feed(R, text, "keeper", now); return { ok: true }; },
    resetProgress(R, now) {
      const keep = { players: R.players, meta: R.meta, roles: {} };
      for (const rid of ROLE_IDS) keep.roles[rid] = { owner: R.roles[rid].owner || null };
      const N = fix(keep);
      N.meta = Object.assign({}, R.meta, { status: "lobby", act: 1, startedAt: null, pausedAt: null, pausedMs: 0, endedAt: null, hintsUsed: 0 });
      N.feed = {};
      feed(N, C.story.keeper_intro, "keeper", now);
      return N;
    },
  };

  window.Engine = {
    PK, ROLE_IDS, norm, keys, sha, checkAnswer, fix, uid, puzzle, roleInfo, rolesOf, holder, orphans,
    solvedCount, currentPk, filesDone, elapsed, hintsLeft, stats, items,
    create, join, start, pause, resume, solve, wrong, hint, adopt, share, unshare, solveGroup, light, advance, gm,
  };
})();

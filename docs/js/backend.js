/* Realtime storage with two interchangeable adapters:
 *   - Firebase Realtime Database (real game on many devices)
 *   - Local (localStorage + BroadcastChannel) for rehearsal / testing in tabs of one browser
 * API (all paths like "rooms/1234/meta"):
 *   DB.mode, DB.now(), DB.get(p), DB.set(p,v), DB.update(p,obj), DB.tx(p, fn), DB.on(p, cb) -> unsubscribe
 */
(function () {
  const FB_VER = "10.12.2";

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = () => rej(new Error("load failed: " + src));
      document.head.appendChild(s);
    });
  }

  // ------------------------------------------------------------------ Firebase
  async function firebaseAdapter(cfg) {
    await loadScript(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-app-compat.js`);
    await loadScript(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-database-compat.js`);
    const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(cfg);
    const db = app.database();
    let offset = 0;
    db.ref(".info/serverTimeOffset").on("value", (s) => { offset = s.val() || 0; });
    let connected = true;
    const connCbs = [];
    db.ref(".info/connected").on("value", (s) => { connected = !!s.val(); connCbs.forEach((f) => f(connected)); });
    return {
      mode: "firebase",
      now: () => Date.now() + offset,
      get: (p) => db.ref(p).get().then((s) => s.val()),
      set: (p, v) => db.ref(p).set(v),
      update: (p, o) => db.ref(p).update(o),
      tx: (p, fn) => db.ref(p).transaction((cur) => fn(cur)).then((r) => r.snapshot.val()),
      on: (p, cb) => { const r = db.ref(p); const h = r.on("value", (s) => cb(s.val())); return () => r.off("value", h); },
      onConnection: (cb) => { connCbs.push(cb); cb(connected); },
    };
  }

  // ------------------------------------------------------------------ Local
  function localAdapter() {
    const KEY = "hnk.localdb.v1";
    const chan = "BroadcastChannel" in window ? new BroadcastChannel("hnk-local") : null;
    const subs = new Set();
    const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
    const parts = (p) => p.split("/").filter(Boolean);
    function read(tree, p) {
      let n = tree;
      for (const k of parts(p)) { if (n == null || typeof n !== "object") return null; n = n[k]; }
      return n === undefined ? null : n;
    }
    function clean(v) { // drop null/empty like Firebase does
      if (v === null || v === undefined) return undefined;
      if (typeof v !== "object") return v;
      const o = {};
      for (const k of Object.keys(v)) { const c = clean(v[k]); if (c !== undefined) o[k] = c; }
      return Object.keys(o).length ? o : undefined;
    }
    function write(tree, p, v) {
      const ks = parts(p);
      if (!ks.length) return clean(v) || {};
      let n = tree;
      for (let i = 0; i < ks.length - 1; i++) {
        if (n[ks[i]] == null || typeof n[ks[i]] !== "object") n[ks[i]] = {};
        n = n[ks[i]];
      }
      const c = clean(JSON.parse(JSON.stringify(v === undefined ? null : v)));
      if (c === undefined) delete n[ks[ks.length - 1]]; else n[ks[ks.length - 1]] = c;
      return clean(tree) || {};
    }
    function commit(tree) {
      localStorage.setItem(KEY, JSON.stringify(tree));
      notify();
      if (chan) chan.postMessage("change");
    }
    function notify() {
      const tree = load();
      subs.forEach((s) => {
        const v = read(tree, s.p);
        const j = JSON.stringify(v);
        if (j !== s.last) { s.last = j; try { s.cb(v); } catch (e) { console.error(e); } }
      });
    }
    if (chan) chan.onmessage = notify;
    window.addEventListener("storage", (e) => { if (e.key === KEY) notify(); });
    return {
      mode: "local",
      now: () => Date.now(),
      get: async (p) => read(load(), p),
      set: async (p, v) => commit(write(load(), p, v)),
      update: async (p, o) => { let t = load(); for (const k of Object.keys(o)) t = write(t, p + "/" + k, o[k]); commit(t); },
      tx: async (p, fn) => {
        const t = load();
        const cur = read(t, p);
        const next = fn(cur === null ? null : JSON.parse(JSON.stringify(cur)));
        if (next === undefined) return cur;
        commit(write(t, p, next));
        return read(load(), p);
      },
      on: (p, cb) => {
        const s = { p, cb, last: undefined };
        subs.add(s);
        setTimeout(() => { const v = read(load(), p); s.last = JSON.stringify(v); cb(v); }, 0);
        return () => subs.delete(s);
      },
      onConnection: (cb) => cb(true),
      _wipe: () => { localStorage.removeItem(KEY); notify(); if (chan) chan.postMessage("change"); },
    };
  }

  window.initDB = async function () {
    if (window.DB) return window.DB;
    const forceLocal = /[?&]local=1/.test(location.search);
    const cfg = window.FIREBASE_CONFIG;
    if (cfg && !forceLocal) {
      try { window.DB = await firebaseAdapter(cfg); return window.DB; }
      catch (e) { console.error(e); alert("לא הצלחנו להתחבר לשרת המשחק. בדקו את החיבור לאינטרנט ורעננו."); throw e; }
    }
    window.DB = localAdapter();
    return window.DB;
  };
})();

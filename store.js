// Saves data. Two versions with the same functions: Firebase, or this device only.
// Data: meta (settings), items (budget lines), moves (money moved), worth (net worth).
(function () {
  const COLS = ['meta', 'items', 'moves', 'worth'];
  const empty = () => ({ meta: {}, items: {}, moves: {}, worth: {} });
  const V = '13.5.1'; // Firebase version

  // Applies { 'a.k2027011o': 700, 'r.o': undefined }; undefined removes.
  const apply = (doc, changes) => {
    for (const [path, v] of Object.entries(changes)) {
      const p = path.split('.'); let o = doc;
      while (p.length > 1) { const k = p.shift(); o = o[k] && typeof o[k] === 'object' ? o[k] : (o[k] = {}); }
      if (v === undefined) delete o[p[0]]; else o[p[0]] = v;
    }
    return doc;
  };

  function deviceStore(cb) {
    const NAME = 'osh-nobi-budget';
    let data = empty();
    try { data = { ...empty(), ...JSON.parse(localStorage.getItem(NAME) || '{}') }; } catch (e) { /* start blank */ }
    if (!data.meta.settings && window.SAMPLE_DATA) data = { ...empty(), ...JSON.parse(JSON.stringify(window.SAMPLE_DATA)) };
    const save = () => { try { localStorage.setItem(NAME, JSON.stringify(data)); } catch (e) { cb.error('This device could not save your change.'); } cb.data(data); };
    setTimeout(() => { cb.user({ local: true }); cb.data(data); });
    return {
      local: true,
      patch(col, id, changes) { data[col][id] = apply(data[col][id] || {}, changes); save(); },
      remove(col, id) { delete data[col][id]; save(); },
      put(col, id, doc) { data[col][id] = doc; save(); },
      replaceAll(d) { data = { ...empty(), ...JSON.parse(JSON.stringify(d)) }; save(); return Promise.resolve(); }
    };
  }

  async function cloudStore(cb) {
    const url = (n) => `https://www.gstatic.com/firebasejs/${V}/firebase-${n}.js`;
    const [A, U, F] = await Promise.all([import(url('app')), import(url('auth')), import(url('firestore'))]);
    const app = A.initializeApp(window.FIREBASE_CONFIG);
    const auth = U.getAuth(app);
    const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
    const ref = (col, id) => F.doc(db, 'households', 'main', col, id);
    const failed = (e) => cb.error(e && e.code === 'permission-denied' ? 'Not saved. This account does not have access.' : 'Not saved. ' + ((e && e.message) || 'Please try again.'));
    let stops = [], data = empty(), seen = new Set();
    const stop = () => { stops.forEach((f) => f()); stops = []; data = empty(); seen = new Set(); };
    U.onAuthStateChanged(auth, (u) => {
      stop(); cb.user(u ? { email: u.email, name: u.displayName } : null);
      if (!u) return;
      for (const col of COLS) stops.push(F.onSnapshot(F.collection(db, 'households', 'main', col), { includeMetadataChanges: true }, (snap) => {
        // An empty cached answer only means "not downloaded yet".
        if (snap.empty && snap.metadata.fromCache && !seen.has(col)) return;
        const d = {}; snap.forEach((x) => { d[x.id] = x.data(); });
        const first = !seen.has(col), changed = first || snap.docChanges().length > 0;
        data = { ...data, [col]: d }; seen.add(col);
        if (seen.size === COLS.length && changed) cb.data(data);
      }, (e) => { if (!auth.currentUser) return; cb.denied(e.code === 'permission-denied' ? 'denied' : e.message); }));
    });
    const nest = (changes) => { const o = {}; for (const [path, v] of Object.entries(changes)) apply(o, { [path]: v === undefined ? F.deleteField() : v }); return o; };
    return {
      signIn: () => { const p = new U.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return U.signInWithPopup(auth, p); },
      signOut: async () => { stop(); await U.signOut(auth); try { await F.terminate(db); await F.clearIndexedDbPersistence(db); } catch (e) { /* another tab is open */ } location.reload(); },
      patch(col, id, changes) { if (Object.keys(changes).length) F.setDoc(ref(col, id), nest(changes), { merge: true }).catch(failed); },
      remove(col, id) { F.deleteDoc(ref(col, id)).catch(failed); },
      put(col, id, doc) { F.setDoc(ref(col, id), doc).catch(failed); },
      async replaceAll(d) {
        // One batch: either everything is replaced or nothing is.
        const b = F.writeBatch(db);
        for (const col of COLS) {
          for (const id of Object.keys(data[col])) if (!(d[col] || {})[id]) b.delete(ref(col, id));
          for (const [id, doc] of Object.entries(d[col] || {})) b.set(ref(col, id), doc);
        }
        await b.commit();
      }
    };
  }

  window.openStore = (cb) => window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey ? cloudStore(cb) : Promise.resolve(deviceStore(cb));
})();

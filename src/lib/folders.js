// ---------- the app's folders, remembered between sessions (IndexedDB). The same file in Custom Kits, Technique Colours and
// Custom Characters: a change here goes to the three.
// A folder the browser still allows comes back by itself; the others wait in `waiting` for one click («Reconnect»).
// kinds: key -> { id, mode } of the folder window; T() and status() are the app's own
function folderMemory(dbName, store, kinds) {
  const waiting = {}, inUse = new Set();
  const db = (mode, f) => new Promise((ok, no) => {
    const r = indexedDB.open(dbName, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(store);
    r.onerror = () => no(r.error);
    r.onsuccess = () => { const tx = r.result.transaction(store, mode), q = f(tx.objectStore(store)); tx.oncomplete = () => { r.result.close(); ok(q.result); }; tx.onerror = () => no(tx.error); };
  });
  const isThere = async h => { for await (const _ of h.keys()) break; };   // throws when the folder was moved or deleted
  const inTime = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('no answer')), 4000))]);   // a folder that moved can leave the browser waiting
  const folders = {
    waiting,
    keep(key, h) { inUse.add(key); delete waiting[key]; return db('readwrite', s => s.put(h, key)).catch(() => { /* not remembered, that is all */ }); },
    // no asking: the remembered folder if the browser still allows it, else null
    async back(key) {
      try {
        const h = await db('readonly', s => s.get(key)); if (!h) return null;
        const allowed = await inTime(h.queryPermission(kinds[key])) === 'granted';
        if (allowed) await inTime(isThere(h));
        if (inUse.has(key)) return null;   // another one was chosen meanwhile
        if (allowed) return h;
        waiting[key] = h;
      } catch (e) { console.warn(`[folders] ${key}: ${e.message}`); }
      return null;
    },
    // in the click itself: nothing is awaited before the browser's question or window (it shows them only right after a click)
    open: key => waiting[key] ? folders.again(key) : folders.choose(key),
    async again(key) {
      const h = waiting[key];
      try {
        if (await h.requestPermission(kinds[key]) === 'granted') { await isThere(h); return h; }
        status(T('The browser did not allow «{name}». Click «Reconnect» again, or choose another folder.', { name: h.name }), 'err');
      } catch (e) { delete waiting[key]; status(T('«{name}» is not where it was: choose the folder again.', { name: h.name }), 'err'); }
      return null;
    },
    async choose(key) {
      const t0 = performance.now();
      try { return await window.showDirectoryPicker(kinds[key]); } catch (e) {
        // a person closing the window takes longer than a second: a faster «AbortError» is the browser refusing it
        if (e.name !== 'AbortError' || performance.now() - t0 < 1000) status(T('The browser did not open the folder window ({err}). Open the app by double-clicking {file} and try again.', { err: e.name, file: decodeURIComponent(location.pathname.split('/').pop()) }), 'err');
        return null;
      }
    },
  };
  return folders;
}

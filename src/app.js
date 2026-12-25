const MOVE = new Map(MOVES.map(m => [m.k, m]));
const moveName = m => m.en;   // the moves keep their English names (the user's choice)
// the bodies of each rig: a head is skinned to its own character's rig, so only bodies of that rig fit it
const BODIES = { c000101: ['body_male', 'body_female'], c000201: ['body_small', 'body_smallfemale', 'body_smallfat'], c000301: ['body_tall', 'body_tallmuscle', 'body_tallfemale'], c000401: ['body_big'] };
const BODY_N = b => T({ body_male: 'Boy', body_female: 'Girl', body_small: 'Small boy', body_smallfemale: 'Small girl', body_smallfat: 'Small, round', body_tall: 'Tall', body_tallmuscle: 'Tall, strong', body_tallfemale: 'Tall girl', body_big: 'Big' }[b] || 'Own body ({b})', { b });
const SKN = s => T({ c000101: 'normal', c000201: 'small', c000301: 'tall', c000401: 'big' }[s] || s);
const charLabel = c => c ? (c.name || c.code) : '';
const ELS = ['fire', 'wind', 'forest', 'mountain', 'void'], POS = ['gk', 'df', 'mf', 'fw'];
const ELN = e => T({ fire: 'Fire', wind: 'Wind', forest: 'Forest', mountain: 'Mountain', void: 'Void' }[e]);
const STATS = ['kick', 'control', 'technique', 'pressure', 'physical', 'intelligence', 'agility', 'stamina', 'luck'];
// VRFW 0.4.9 refuses a new card without its own stats, stamina included («has no … of its own»): every card writes them all,
// the ones never set with these values (stamina ~200 as Inazuma Fantasy's characters)
const statsOf = c => Object.fromEntries(STATS.map(s => [s, c && c.stats && c.stats[s] != null ? c.stats[s] : s === 'stamina' ? 200 : 250]));
const STN = s => T({ kick: 'Kick', control: 'Control', technique: 'Technique', pressure: 'Pressure', physical: 'Physical', intelligence: 'Intelligence', agility: 'Agility', stamina: 'Stamina', luck: 'Luck' }[s]);

// ---------- the mods folder and the mods made with the app
const FIRST_MOD = 'CustomCharacters', TAG = '# CUSTOMCHARS ';
const FILES_REV = 14;   // raise when generate() writes something new: every mod is written again once, when the folder is connected
let root = null, MOD = FIRST_MOD, allMods = [], state = null, cur = null;   // cur = { face (a CHARS entry), edit (a char of state) or null }
const modName = (m = { folder: MOD, state }) => m.state.name || (m.folder === FIRST_MOD ? 'Custom Characters' : m.folder);
const newUid = () => 'abcdefghijkmnpqrstuvwxyz'[Math.floor(Math.random() * 24)] + Math.random().toString(36).slice(2, 5).padEnd(3, '0');
// each character's code: c97 + the mod's block (3 digits) + its number (3 digits); the key CustomCharacters.char_<n>: both are
// kept in saves and never change
const rowOf = c => `c97${String(state.block).padStart(3, '0')}${String(c.n).padStart(3, '0')}`;
// 0.1 wrote char_<n>, the key the test mod had used too (a save took the new ones for the old ones): new characters carry their mod's uid
const idOf = c => c.id || `char_${String(c.n).padStart(3, '0')}`;
async function dirAt(parts, create, from = root) { let d = from; for (const p of parts) d = await d.getDirectoryHandle(p, { create }); return d; }
async function writeAt(path, data) { const parts = path.split('/'), d = await dirAt(parts.slice(0, -1), true), f = await d.getFileHandle(parts.at(-1), { create: true }), w = await f.createWritable(); await w.write(data); await w.close(); }
async function readState(folder) {
  try { const f = await (await dirAt([folder])).getFileHandle('mod.toml'), line = (await (await f.getFile()).text()).split('\n').find(l => l.startsWith(TAG)); return line ? JSON.parse(line.slice(TAG.length)) : null; }
  catch (e) { return null; }
}
const freeBlock = () => { const used = new Set(allMods.map(m => m.state.block)); for (;;) { const b = 1 + Math.floor(Math.random() * 999); if (!used.has(b)) return b; } };   // block 0: the rows of the 0.0.x tests
function fixState(st) {
  st.chars = st.chars || []; st.next = Math.max(st.next || 0, ...st.chars.map(c => c.n));
  if (!st.uid) st.uid = newUid();
  if (st.block == null) st.block = freeBlock();
  return st;
}
const writtenState = new Map();
window.addEventListener('beforeunload', e => { if (allMods.some(m => writtenState.get(m.folder) !== JSON.stringify(m.state))) { e.preventDefault(); e.returnValue = ''; } });
async function loadMods() {
  allMods = [];
  const folders = []; for await (const [name, h] of root.entries()) if (h.kind === 'directory') folders.push(name);
  for (const f of folders.sort()) { const st = await readState(f); if (st) allMods.push({ folder: f, state: st }); }
  if (!allMods.length) allMods.push({ folder: FIRST_MOD, state: {} });
  for (const m of allMods) { fixState(m.state); writtenState.set(m.folder, JSON.stringify(m.state)); }
  let want = null; try { want = localStorage.getItem('customchars-mod'); } catch (e) { /* none */ }
  useMod(allMods.find(m => m.folder === want) || allMods[0]);
}
function useMod(m) {
  MOD = m.folder; state = m.state; cur = null;
  try { localStorage.setItem('customchars-mod', MOD); } catch (e) { /* not remembered */ }
  renderModPick(); applyLang();
}
function renderModPick() {
  const sel = $('#modpick'); sel.textContent = '';
  for (const m of allMods) { const o = document.createElement('option'); o.value = m.folder; o.textContent = modName(m); sel.append(o); }
  sel.value = MOD; $('#modbar').hidden = !root;
}
$('#modpick').addEventListener('change', () => { const m = allMods.find(x => x.folder === $('#modpick').value); if (m && m.folder !== MOD) { useMod(m); status(T('Working on «{mod}» (mods\\{folder}).', { mod: modName(), folder: MOD }), 'ok'); } });
const folderFor = name => { let f = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join('').slice(0, 40); if (!/^[A-Za-z]/.test(f)) f = 'Chars' + f; return f; };
$('#modnew').addEventListener('click', async () => {
  if (!root) return;
  const name = (prompt(T('Name of the new mod, as the game will show it (for example «My Team»):')) || '').trim(); if (!name) return;
  const taken = async f => { if (allMods.some(m => m.folder.toLowerCase() === f.toLowerCase())) return true; try { await dirAt([f]); return true; } catch (e) { return false; } };
  let folder = folderFor(name), i = 2; while (await taken(folder)) folder = folderFor(name) + i++;
  const m = { folder, state: fixState({ name }) }; allMods.push(m); useMod(m);
  status(T('Mod «{name}» created: its characters go to mods\\{folder} when you click «Generate the mod».', { name, folder }), 'ok');
});
$('#modren').addEventListener('click', () => {
  const name = (prompt(T('New name of «{name}», as the game shows it:', { name: modName() }), modName()) || '').trim();
  if (!name || name === modName()) return;
  state.name = name; renderModPick(); status(T('Renamed (the folder stays mods\\{folder}). Click «Generate the mod» for the game to show it.', { folder: MOD }), 'ok');
});
const folders = folderMemory('customchars', 'dirs', { mods: { id: 'customchars-mods', mode: 'readwrite' }, faces: { id: 'customchars-faces', mode: 'read' } });
function folderButtons() {
  for (const [key, b, other, choose] of [['mods', '#pick', '#pickother', T('Choose the app\'s mods folder…')], ['faces', '#facepick', '#faceother', T('Choose the folder of the heads…')]]) {
    const w = folders.waiting[key];
    $(b).textContent = w ? T('Reconnect «{name}»', { name: w.name }) : choose;
    $(other).hidden = !w; $(other).textContent = T('Another folder…');
  }
}
async function connectFolders(mods, heads) {   // the heads first: connecting the mods may write them again
  if (!faces) heads = heads || await folders.back('faces');   // one permission may cover both
  if (!root) mods = mods || await folders.back('mods');
  await useFaces(heads); await useMods(mods); folderButtons();
}
for (const [id, how] of [['#pick', 'open'], ['#pickother', 'choose']]) $(id).onclick = async () => { const h = await folders[how]('mods'); if (h) await connectFolders(h, null); else folderButtons(); };
for (const [id, how] of [['#facepick', 'open'], ['#faceother', 'choose']]) $(id).onclick = async () => { const h = await folders[how]('faces'); if (h) await connectFolders(null, h); else folderButtons(); };
async function useMods(h) {
  if (!h) return;
  for (const n of ['VRFW.vrmod', 'VRFW']) { try { await h.getFileHandle(n); status(T('That is the game’s «mods» folder. Choose the «mods» folder next to custom-characters.html: the app links its mods into the game.'), 'err'); return; } catch (e) { try { await h.getDirectoryHandle(n); status(T('That is the game’s «mods» folder. Choose the «mods» folder next to custom-characters.html: the app links its mods into the game.'), 'err'); return; } catch (e2) { /* not this one */ } } }
  root = h; folders.keep('mods', h); $('#where').textContent = T('Folder: {name}', { name: root.name }); $('#pfwarn').hidden = true;
  await loadMods(); $('#write').disabled = false; $('#linkbar').hidden = false;
  try { $('#gamepathin').value = (await (await (await root.getFileHandle('game-path.txt')).getFile()).text()).trim(); } catch (e) { /* not given yet */ }
  $('#gamepathsave').onclick = async () => { await writeAt('game-path.txt', $('#gamepathin').value.trim().replace(/^"|"$/g, '')); status(T('Saved. The mods are linked in a few seconds.'), 'ok'); };
  watchLink(); if (!linkTimer) linkTimer = setInterval(watchLink, 5000);
  status(T('Mods folder connected.'), 'ok');
  for (const m of allMods.filter(x => x.state.filesRev !== FILES_REV && x.state.chars.length)) { useMod(m); await generate(true); }
  addPacks();
};
// tells link-mods.ps1 the app is open, and shows what it last wrote (mods\game-link.txt, every 3 s while it runs)
let linkTimer = null;
async function watchLink() {
  const box = $('#linkstate'); if (!box || !root) return;
  try { await writeAt('.app-open', String(Date.now())); } catch (e) { /* only a sign of life */ }
  let f = null; try { f = await (await root.getFileHandle('game-link.txt')).getFile(); } catch (e) { /* the script never ran */ }
  if (!f || Date.now() - f.lastModified > 20000) { box.className = 'hint err'; box.textContent = T('The mods are not linked to the game: open the app with «Custom Characters.bat» (while the app is open, it links them).'); return; }
  const out = []; let ok = 0;
  for (const l of (await f.text()).replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean)) {
    const [what, mod, ...rest] = l.split(' ');
    if (what === 'nogame') out.push(T('Paste the game’s «mods» folder below (copy it from the address bar of the File Explorer), so the app can link its mods into it.'));
    else if (what === 'badgame') out.push(T('That is not the game’s «mods» folder: it must be the «mods» folder next to nie.exe.'));
    else if (what === 'linked') ok++;
    else if (what === 'exists') out.push(T('«{mod}» is not linked: the game’s mods folder already has a folder with that name (an older copy). Delete that folder.', { mod }));
    else if (what === 'error') out.push(T('«{mod}» could not be linked: {err}', { mod, err: rest.join(' ') }));
  }
  box.className = 'hint ' + (out.length ? 'err' : 'ok'); box.textContent = out.length ? out.join(' ') : T('Linked to the game: {n} mod(s).', { n: ok });
}

// ---------- the folder of the game's heads (face\<code>_<Name>\common\…, dx11\…: the game's own paths), for the icons and the recoloured heads
let faces = null;   // code -> folder handle
const OWNACC = new Map(), SKELS = ['c000101', 'c000201', 'c000301', 'c000401'];   // accessory packs by id; the rigs by VRFW.LookExmesh's number
// the model's cell an accessory goes in: a pack's hair and glasses take some of the three; none free = no accessory
const accSlot = f => f.pack ? ['exmesh_1', 'exmesh_2', 'exmesh_3'].find(k => !+f.pack.cells[k] && typeof f.pack.cells[k] !== 'string') : 'exmesh_1';
const FACE_FILES = code => ({ md: ['common', 'chr', '_face', '*', code, code + '.g4md'], mg: ['common', 'chr', '_face', '*', code, code + '.g4mg'], tx: ['dx11', 'chr', '_face', '*', code, code + '.g4tx'], icon: ['dx11', 'menu', '200_icon', '10_icon_chr', 'face', code + '_l.g4tx'] });
async function faceFile(code, kind, acc) {   // bytes of one of a head's files, or null ('*' = the series folder, whatever its name)
  const top = faces && faces.get(code); if (!top) return null;
  const walk = async (d, parts) => {
    if (parts.length === 1) { try { return new Uint8Array(await (await (await d.getFileHandle(parts[0])).getFile()).arrayBuffer()); } catch (e) { return null; } }
    if (parts[0] === '*') { for await (const [, h] of d.entries()) if (h.kind === 'directory') { const r = await walk(h, parts.slice(1)); if (r) return r; } return null; }
    try { return await walk(await d.getDirectoryHandle(parts[0]), parts.slice(1)); } catch (e) { return null; }
  };
  const parts = FACE_FILES(code)[kind]; if (acc) parts.push(parts.pop().replace('.g4tx', `_${acc}.g4tx`));
  return walk(top, parts);
}
// a head's meshes and where its eyes are (null: no whites on its sheet, as a mask or closed eyes); no meshes without its files
async function headShape(code) {
  const [md, mg, tx] = await Promise.all(['md', 'mg', 'tx'].map(k => faceFile(code, k))); if (!md || !mg || !tx) return { meshes: [], eye: null };
  const e = G4TX.parse(tx).ents.find(x => x.name === code + '_10' || x.name === code + '_parts_10'), img = e && G4TX.decodeEntry(tx, e), meshes = parseG4M(md.buffer, mg.buffer);   // parts: an avatar's
  return { meshes, eye: img ? HEAD.eyesAt(meshes, img) : null };
}
async function useFaces(h) {
  if (!h) return;
  const m = new Map(); for await (const [n, d] of h.entries()) { const c = /^(c\d{8})(?:_|$)/.exec(n); if (c && d.kind === 'directory') m.set(c[1], d); }
  if (!m.size) { status(T('No head folders there: choose the «face» folder that holds one folder per character (c01001900_Byron_Love …).'), 'err'); return; }
  // avatar packs: a head folder with an avatar.json (an editor avatar turned into a head, hair and glasses of its own, made
  // outside the app) is listed as a head like the game's; its files are copied into the mod as they are
  for (const [code, d] of m) { if (BY.has(code)) continue; try {
    const pack = JSON.parse(await (await (await d.getFileHandle('avatar.json')).getFile()).text());
    if (!/^0x[0-9A-F]{8}$/i.test(pack.from || '') || typeof pack.cells !== 'object') throw new Error('bad avatar.json');
    const c = { code, name: d.name.slice(10).replace(/_/g, ' '), body: pack.body || 'body_male', sk: pack.sk || 'c000101', ex: [], card: 0, pack }; CHARS.push(c); BY.set(code, c);
  } catch (e) { /* not a pack */ } }
  // accessory packs: a folder h<9 digits>_<Name> with an accessory.json, a model made outside the app; offered to the heads of its rig (those of the normal rig to all)
  for await (const [n, d] of h.entries()) { const id = (/^(h\d{9})(?:_|$)/.exec(n) || [])[1]; if (!id || d.kind !== 'directory') continue; try {
    const a = JSON.parse(await (await (await d.getFileHandle('accessory.json')).getFile()).text());
    if (!Array.isArray(a.names) || a.names.length !== 3 || !SKELS.includes(a.sk) || typeof a.model !== 'string' || typeof a.tex !== 'string') throw new Error('bad accessory.json');
    if (a.fit && ![a.fit.centre, a.fit.radii].every(v => Array.isArray(v) && v.length === 3 && v.every(x => Number.isFinite(x))) || a.fit && !a.fit.radii.every(x => x > 0) || 'eyes' in a && !Number.isFinite(a.eyes) || 'models' in a && !(Array.isArray(a.models) && a.models.length === SKELS.length && a.models.every(m => typeof m === 'string'))) throw new Error('bad accessory.json');
    if (!OWNACC.has(id)) ACCS.unshift({ id, file: id }); OWNACC.set(id, { id, model: a.model, tex: a.tex, group: SKELS.indexOf(a.sk), dir: d, fit: a.fit, eyes: a.eyes, models: a.models }); ACCNAME[id] = [...a.names, a.sk];
  } catch (e) { /* not an accessory */ } }
  faces = m; folders.keep('faces', h); icons.clear(); $('#facewhere').textContent = T('Heads: {n} character(s) in «{name}».', { n: m.size, name: h.name });
  for (const [code, d] of m) { const c = BY.get(code), nm = d.name.slice(10).replace(/_/g, ' '); if (c && !c.name && nm) c.name = nm; }
  applyLang(); addPacks();
};
// icons: the head-only picture of each portrait (<code>_2_l00), decoded when its row is on screen
// a head without a portrait of its own (variants like c01000101, c11010221: the game has none) shows its base version's
// (same code ending in 0, else another folder of the same name)
// with an accessory pack on (acc): the head's own picture wearing it, if its folder has one (<code>_l_<accessory>.g4tx)
async function portraitOf(code, acc) {
  if (!faces) return { code, bytes: null };   // generating before the heads folder is chosen: the game's own portrait
  if (OWNACC.has(acc)) { const d = await faceFile(code, 'icon', acc); if (d) return { code, bytes: d }; }
  const top = faces && faces.get(code), name = top ? top.name.slice(10) : '';
  const tries = [code, code.slice(0, 8) + '0', ...[...faces.entries()].filter(([c, d]) => c !== code && name && d.name.slice(10) === name).map(([c]) => c)];
  for (const c of [...new Set(tries)]) { const d = await faceFile(c, 'icon'); if (d) return { code: c, bytes: d }; }
  return null;
}
const icons = new Map();
async function iconOf(code, acc = '') {
  if (icons.has(code + acc)) return icons.get(code + acc);
  const p = (async () => { const pr = await portraitOf(code, acc); if (!pr || !pr.bytes) return null; const d = pr.bytes, ents = G4TX.parse(d).ents, e = ents.find(x => x.name.endsWith('_2_l00')) || ents.at(-1), img = G4TX.decodeEntry(d, e); return img ? new ImageData(img.data, img.w, img.h) : null; })().catch(() => null);
  icons.set(code + acc, p); return p;
}
function drawInto(canvas, img) { const c = canvas.getContext('2d'); c.clearRect(0, 0, canvas.width, canvas.height); if (!img) return; const t = document.createElement('canvas'); t.width = img.width; t.height = img.height; t.getContext('2d').putImageData(img, 0, 0); c.drawImage(t, 0, 0, canvas.width, canvas.height); }
const seen = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { seen.unobserve(e.target); iconOf(e.target.dataset.code).then(img => drawInto(e.target, img)); } }, { root: $('#list') });

// ---------- the list of the game's characters (the head of a new one)
function renderList() {
  const q = $('#search').value.trim().toLowerCase(), list = $('#list'); list.textContent = '';
  // the heads folder is required: it is the selection of characters the app offers (their pictures and head files)
  if (!faces) { list.innerHTML = `<div class="empty">${T('Choose the folder of the heads first (the button above).')}</div>`; return; }
  const hit = CHARS.filter(c => faces.has(c.code) && (c.card || c.pack) && (   // variants without a card of their own (c01000101) look and colour wrong: left out
    !q || c.code.includes(q) || (c.name || '').toLowerCase().includes(q))).sort((a, b) => (!a.name - !b.name) || a.code.localeCompare(b.code)).slice(0, 200);
  for (const c of hit) {
    const r = document.createElement('div'); r.className = 'row' + (cur && cur.face === c && !cur.edit ? ' on' : '');
    const cv = document.createElement('canvas'); cv.className = 'ico'; cv.width = cv.height = 40; cv.dataset.code = c.code;
    const name = document.createElement('span'); name.textContent = charLabel(c);
    const sm = document.createElement('small'); sm.textContent = `${SKN(c.sk)} · ${c.code}`;
    r.append(cv, name, sm); r.onclick = () => open(c, null); list.append(r);
    if (faces && faces.has(c.code)) seen.observe(cv);
  }
}
$('#search').addEventListener('input', renderList);

// ---------- the editor of one character
// a variant without a card of its own (c01000101 …) can lend its head, not its card: VRFW refuses the character («has no card»)
const defaults = face => ({ name: face.pack ? face.name : '', short: '', desc: '', face: face.code, body: face.body, height: face.pack && face.pack.height || 1, skin: '', acc: '', voice: face.card ? face.code : face.pack && face.pack.voice || '', el: '', pos: '', stats: null, moves: [], look2: null, ...(face.pack ? { el: face.pack.el || '', pos: face.pack.pos || '', passive: face.pack.passive || '' } : {}) });
let previewToken = 0;
// the one suggestion list of the passive and the moves: under the field, only while typing in it or after a click on its ▾; a pick,
// Escape, a scroll or leaving the field closes it (a list always open pushed the form about)
function suggest(inp, fill, pick) {
  let box = document.getElementById('picklist');
  if (!box) {
    box = document.createElement('select'); box.id = 'picklist'; box.className = 'picklist'; box.size = 8; box.hidden = true; document.body.append(box);
    const take = () => { const o = box.owner; if (!box.value || !o) return; box.hidden = true; o.pick(box.value); o.inp.focus(); };
    box.addEventListener('click', take);
    box.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); take(); } else if (e.key === 'Escape') { box.hidden = true; box.owner.inp.focus(); } });
    box.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== box.owner.inp) box.hidden = true; }, 150));
    document.addEventListener('scroll', e => { if (e.target !== box) box.hidden = true; }, true);
  }
  box.hidden = true;   // the editor drawn again
  const mine = () => !box.hidden && box.owner && box.owner.inp === inp;
  const show = () => { box.owner = { inp, pick }; box.innerHTML = fill(); const r = inp.getBoundingClientRect();
    Object.assign(box.style, { left: r.left + scrollX + 'px', top: r.bottom + scrollY + 2 + 'px', width: Math.max(r.width, 320) + 'px' }); box.hidden = false; };
  inp.addEventListener('input', show);
  inp.addEventListener('keydown', e => { if (e.key === 'Escape') box.hidden = true; else if (e.key === 'ArrowDown' && mine()) { e.preventDefault(); box.focus(); if (box.selectedIndex < 0) box.selectedIndex = 0; } });
  inp.addEventListener('blur', () => setTimeout(() => { if (mine() && document.activeElement !== box) box.hidden = true; }, 150));
  const arrow = inp.nextElementSibling;
  arrow.onmousedown = e => e.preventDefault();   // the field keeps the focus
  arrow.onclick = () => { if (mine()) box.hidden = true; else { inp.focus(); show(); } };
}
function open(face, edit) {
  if (!state) { status(T('Choose the app\'s mods folder first (on the left).'), 'err'); return; }
  cur = { face, edit, fixes: [...(edit && edit.look2 && edit.look2.fix || [])] }; const p = edit || defaults(face), files = faces && faces.has(face.code) && !face.pack, ed = $('#editor');
  const bodies = [...new Set([...(BODIES[face.sk] || []), face.body])];
  ed.innerHTML = `<h3></h3><p class="hint">${T('Head of {name} ({code}); the body is one of the same size, because a head only fits the rig it was made for.', { name: esc(charLabel(face)), code: face.code })}</p>
    <div class="flex" style="align-items:flex-start"><canvas id="portrait" width="192" height="192"></canvas><canvas id="portrait2" width="192" height="192" style="cursor:crosshair" ${files ? '' : 'hidden'}></canvas><canvas id="view3d" ${face.pack ? 'hidden' : ''} style="width:192px;height:192px" title="${esc(T('Drag to turn, wheel to zoom'))}"></canvas>
    <fieldset style="flex:1"><legend>${T('Look')}</legend><div class="grid">
      <label>${T('Body')}</label><select id="body">${bodies.map(b => `<option value="${b}" ${b === p.body ? 'selected' : ''}>${esc(BODY_N(b))}${b === face.body ? ' ' + esc(T('(its own)')) : ''}</option>`).join('')}</select>
      <label>${T('Height')}</label><span class="flex"><input type="range" id="height" min="0.9" max="1.1" step="0.01" value="${p.height}"><span id="heightv"></span></span>
      <label>${T('Body skin')}</label><span class="flex"><label class="flex"><input type="checkbox" id="skinon" ${p.skin ? 'checked' : ''}>${T('own colour')}</label><input type="color" id="skin" value="${p.skin || '#e8b98f'}"><span class="hint">${T('The face keeps its own skin unless you recolour the head below.')}</span></span>
      ${face.pack && face.pack.hair ? `<label>${T('Hair colour')}</label><input type="color" id="packhair" value="${p.packHair || face.pack.hair}">` : ''}
      <label>${T('Accessory')}</label><select id="acc" ${accSlot(face) ? '' : `disabled title="${esc(T('This avatar has no free slot: its hair and glasses use the three the game has.'))}"`}><option value="">${T('None (its own, if any)')}</option>${p.acc && !ACCNAME[p.acc] ? `<option value="${p.acc}" selected>${p.acc}</option>` : ''}${ACCS.filter(a => !OWNACC.has(a.id) || ['c000101', face.sk].includes(ACCNAME[a.id][3])).map(a => `<option value="${a.id}" ${a.id === p.acc ? 'selected' : ''}>${esc(accName(a))} · ${esc(a.file)}${ACCNAME[a.id][3] === face.sk || OWNACC.has(a.id) ? '' : ' · ' + esc(T('untested'))}</option>`).join('')}</select>
    </div></fieldset></div>
    <fieldset ${files ? '' : 'hidden'}><legend>${T('Head colours')}</legend><div class="grid">
      <label>${T('Recolour the head')}</label><label class="flex"><input type="checkbox" id="l2on" ${p.look2 || !edit ? 'checked' : ''}><span class="hint">${T('A copy of the head with these colours (needs the head files: they are copied into the mod).')}</span></label>
    </div><div class="grid" id="palrows"></div><p class="hint">${T('The colours of this head, as the game\'s textures hold them: change any of them. ')}</p></fieldset>
    ${files ? '' : `<p class="hint">${T('To recolour this head, connect the folder of the heads with its files (on the left).')}</p>`}
    <fieldset><legend>${T('Card')}</legend><div class="grid">
      <label>${T('Voice and card of')}</label><span class="flex"><input id="voice" list="charsdl" style="flex:1" value="${p.voice ? esc(charLabel(BY.get(p.voice))) + ' · ' + p.voice : ''}" placeholder="${esc(T('Choose a character with a card…'))}"><span class="hint">${T('rank, growth and moves come from this card')}</span></span>
      <label>${T('Own passive')}</label><span><span class="flex pick"><input id="passive" type="search" autocomplete="off" value="${p.passive ? esc(passText(p.passive).split('\n')[0]) + ' · ' + p.passive : ''}" placeholder="${esc(T('The card\'s character\'s (VictoryRoadDeluxe, «Own passives» on)'))}"><button type="button" class="drop" tabindex="-1" aria-label="${esc(T('Show the list'))}">▾</button></span><span class="hint" id="passtxt" style="white-space:pre-line"></span></span>
      <label>${T('Element')}</label><select id="el"><option value="">${T('The card\'s')}</option>${ELS.map(e => `<option value="${e}" ${p.el === e ? 'selected' : ''}>${ELN(e)}</option>`).join('')}</select>
      <label>${T('Position')}</label><select id="pos"><option value="">${T('The card\'s')}</option>${POS.map(e => `<option value="${e}" ${p.pos === e ? 'selected' : ''}>${e.toUpperCase()}</option>`).join('')}</select>
      <label>${T('Stats (level 200)')}</label><span></span>
    </div>
    <div class="stats" id="stats">${STATS.map(s => `<label class="hint">${STN(s)}</label><input type="number" id="st_${s}" min="1" max="999" value="${statsOf(p)[s]}">`).join('')}</div>
    <p class="hint">${T('The game adds a bonus for the position to these numbers. At level 200: GK Physical +10, Agility +13; DF Pressure +6, Physical +10, Intelligence +7; MF Technique +6, Control +10, Intelligence +7; FW Kick +13, Control +10.')}</p>
    <p class="hint">${T('Moves: leave them all empty to keep the card\'s. The 9th is the keshin / totem slot.')}</p>
    <div class="moves">${[...Array(9).keys()].map(i => { const m = p.moves[i], mv = m && MOVE.get(m[0]); return `<span class="hint">${i + 1}</span><span class="flex pick"><input id="mv${i}" type="search" autocomplete="off" value="${mv ? esc(moveName(mv)) + ' · ' + mv.k : m ? m[0] : ''}"><button type="button" class="drop" tabindex="-1" aria-label="${esc(T('Show the list'))}">▾</button></span>`; }).join('')}</div></fieldset>
    <fieldset><legend>${T('Texts')}</legend><div class="grid">
      <label>${T('Name')}</label><input id="cname" maxlength="30" value="${esc(p.name)}">
      <label>${T('Short name (matches)')}</label><input id="cshort" maxlength="16" value="${esc(p.short)}">
      <label>${T('Description')}</label><textarea id="cdesc" rows="3" maxlength="200">${esc(p.desc)}</textarea>
    </div></fieldset>
    <div class="flex"><button id="apply" class="primary">${edit ? T('Save') : T('Create character')}</button>${edit ? `<button id="drop" class="danger">${T('Delete')}</button>` : ''}</div>`;
  ed.querySelector('h3').textContent = edit ? edit.name : T('New character with the head of {name}', { name: charLabel(face) });
  if (!document.getElementById('charsdl')) { const dl = document.createElement('datalist'); dl.id = 'charsdl'; dl.innerHTML = CHARS.filter(c => c.name && c.card).map(c => `<option value="${esc(c.name)} · ${c.code}"></option>`).join(''); document.body.append(dl); }
  const hv = () => { $('#heightv').textContent = (+$('#height').value).toFixed(2); }; hv(); $('#height').oninput = hv;
  const pt = () => { const m = / · (\S+)$/.exec($('#passive').value.trim()), id = m && PASS.passives[m[1]] ? m[1] : PASS.chars[codeIn($('#voice').value)] || ''; $('#passtxt').textContent = id ? passText(id) : T('The card\'s character has no own passive.'); };
  // a list of its own: a browser's datalist does not open with thousands of entries
  const plain = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), passives = [...new Map(Object.keys(PASS.passives).map(k => [passText(k), k]))].map(([t, k]) => [k, t.replace(/\n/g, ' · '), plain(t + ' ' + k)]).sort((a, b) => a[1].localeCompare(b[1]));
  const passList = () => { const q = plain($('#passive').value).split(/[\s·]+/).filter(Boolean), hit = passives.filter(x => q.every(w => x[2].includes(w)));
    return hit.slice(0, 300).map(x => `<option value="${x[0]}" title="${esc(x[1])}">${esc(x[1])}</option>`).join('') + (hit.length > 300 ? `<option disabled>${T('… and {n} more: type part of the name or of the effect', { n: hit.length - 300 })}</option>` : hit.length ? '' : `<option disabled>${T('No passive found')}</option>`); };
  suggest($('#passive'), passList, k => { $('#passive').value = passText(k).split('\n')[0] + ' · ' + k; pt(); });
  // moves: typing in a slot lists the moves holding every word typed (name or code); a click puts it in that slot
  const moves = MOVES.map(m => [m.k, `${moveName(m)} · ${m.k}`, plain(`${moveName(m)} ${m.k}`)]).sort((a, b) => a[1].localeCompare(b[1]));
  const moveList = i => { const q = plain($('#mv' + i).value).split(/[\s·]+/).filter(Boolean), hit = moves.filter(x => q.every(w => x[2].includes(w)));
    return hit.slice(0, 300).map(x => `<option value="${x[0]}">${esc(x[1])}</option>`).join('') + (hit.length > 300 ? `<option disabled>${T('… and {n} more: type part of the name', { n: hit.length - 300 })}</option>` : hit.length ? '' : `<option disabled>${T('No move found')}</option>`);
  };
  for (let i = 0; i < 9; i++) suggest($('#mv' + i), () => moveList(i), k => { const m = MOVE.get(k); if (m) $('#mv' + i).value = `${moveName(m)} · ${m.k}`; });
  pt(); $('#passive').addEventListener('input', pt); $('#voice').addEventListener('input', pt);
  $('#acc').onchange = () => preview(face);
  $('#l2on').onchange = () => preview(face); if (!face.pack) paletteRows(face, p.look2);   // a pack has no palette: its colours are its cells
  $('#apply').onclick = () => save(face, edit); if (edit) $('#drop').onclick = () => drop(edit);
  preview(face); renderList(); renderChanges();
}
// the head's palette (its hair texture _20 and face sheet _10, see head.js), read once per head
const palCache = new Map();
async function headPalette(code) {
  if (!palCache.has(code)) palCache.set(code, (async () => { const t = await headTex(code); if (!t) return null; const p = HEAD.palette((t._20 || {}).data || new Uint8ClampedArray(4), (t._10 || {}).data || new Uint8ClampedArray(4), (t._10 || {}).w, t._30 && t._30.data); palCache.get(code).__v = p; return p; })().catch(() => null));
  return palCache.get(code);
}
// the open head's _10 and _20 decoded once (only the last head is kept: a face sheet is 8 MB)
let texCache = null;
async function headTex(code) {
  if (!texCache || texCache.code !== code) texCache = { code, p: (async () => { const d = await faceFile(code, 'tx'); if (!d) return null; const ents = G4TX.parse(d).ents, o = {}; for (const k of ['_10', '_20', '_30']) { const e = ents.find(x => x.name === code + k); if (e) o[k] = G4TX.decodeEntry(d, e); } return o; })().catch(() => null) };
  return texCache.p;
}
// colours saved by app 0.1 (hair / eyes / skin) on the palette's groups
function targetsOf(look2, pal) {
  if (!look2) return {}; if (look2.to) return look2.to;
  const to = {}, hair = pal.find(g => g.kind === 'hair'), skin = pal.find(g => g.kind === 'skin'), eye = pal.filter(g => g.kind === 'face' || g.kind === 'iris').sort((a, b) => Math.max(...b.rgb) - Math.min(...b.rgb) - (Math.max(...a.rgb) - Math.min(...a.rgb)))[0];
  if (look2.hair && hair) to[hair.id] = look2.hair; if (look2.skin && skin) to[skin.id] = look2.skin; if (look2.eyes && eye) to[eye.id] = look2.eyes;
  return to;
}
// one row per colour: the same colour in both textures is one thing (Nathan Jones's mask: d5c5b5 in _20 and _10; only near-equal: Johan Tassman's eye white is close to his skin), changed together
const palRows = pal => { const rows = []; for (const g of pal) { const r = g.kind !== 'iris' && rows.find(r => r.every(x => x.tex !== g.tex) && Math.hypot(...r[0].rgb.map((c, k) => c - g.rgb[k])) < 8); if (r) r.push(g); else rows.push([g]); } return rows; };
// numbers: a mask, a helmet or a bandana sits in the hair's or the skin's texture too, so a name would mislead; only the irises are sure
const rowNames = rows => rows.map((r, i) => T('Colour {n}', { n: i + 1 }) + (r[0].kind === 'iris' ? ' ' + T('(eyes)') : ''));
const hexOf = c => '#' + c.map(x => x.toString(16).padStart(2, '0')).join('');
async function paletteRows(face, look2) {
  const box = $('#palrows'), pal = await headPalette(face.code); if (!box || !pal || cur.face !== face) return;
  const to = targetsOf(look2, pal); box.dataset.code = face.code;
  const rows = palRows(pal.filter(g => g.shown)), skinG = pal.find(g => g.kind === 'skin');   // an open mouth's colours are not shown: they stay
  const names = rowNames(rows);
  box.innerHTML = rows.map((r, i) => { const g = r[0], t = r.map(x => to[x.id]).find(Boolean); return `<label>${names[i]}</label><span class="flex"><i class="sw" style="background:${hexOf(g.rgb)}"></i>→<input type="color" id="pc${i}" value="${t || hexOf(g.rgb)}"><label class="flex"><input type="checkbox" id="pon${i}" ${t ? 'checked' : ''}>${T(r.some(x => x.kind === 'skin') ? 'change (the body takes it too)' : r.every(x => HEAD.follows(x, skinG)) ? 'change (else it follows the skin)' : 'change')}</label></span>`; }).join('');
  // fixes of the recoloured picture by hand (an ear's inside taken for hair): the patch clicked takes the colour chosen here
  box.insertAdjacentHTML('beforeend', `<label>${T('Fix the picture')}</label><span class="flex"><select id="fixto">${rows.map((r, i) => `<option value="${r[0].id}" ${r.some(x => x.kind === 'skin') ? 'selected' : ''}>${names[i]}</option>`).join('')}<option value="">${T('its own colour')}</option></select><button id="fixundo">${T('Undo')}</button><span class="hint">${T('Click a patch of the recoloured picture (the middle one) to give it this colour: {n} fix(es).', { n: '<b id="fixn">' + cur.fixes.length + '</b>' })}</span></span>`);
  let wait; const later = () => { clearTimeout(wait); wait = setTimeout(() => preview(face), 150); };   // a colour picker sends many changes while it is dragged
  rows.forEach((g, i) => { $('#pc' + i).oninput = () => { $('#pon' + i).checked = true; later(); }; $('#pon' + i).onchange = later; });
  const out = $('#portrait2'), fixn = () => { $('#fixn').textContent = cur.fixes.length; preview(face); };
  out.onclick = e => { const r = out.getBoundingClientRect(), n = 256; cur.fixes.push([Math.floor((e.clientX - r.left) / r.width * n), Math.floor((e.clientY - r.top) / r.height * n), $('#fixto').value]); fixn(); };   // the portrait is 256 x 256
  $('#fixundo').onclick = () => { cur.fixes.pop(); fixn(); };
  preview(face);
}
// the colours chosen: { to: { group id: #rrggbb }, skin: the face's new skin (the body takes it) }
function look2Of() {
  if (!$('#l2on') || !$('#l2on').checked || !faces || !faces.has(cur.face.code) || cur.face.pack) return null;
  const pal = palCache.get(cur.face.code), box = $('#palrows'); if (!box || box.dataset.code !== cur.face.code) return cur.edit && cur.edit.look2 || { to: {} };
  const to = {}; let skin = ''; const rows = palRows((pal && pal.__v || []).filter(g => g.shown));
  box.querySelectorAll('input[type=color]').forEach((el, i) => { if (rows[i] && $('#pon' + i).checked) for (const g of rows[i]) { to[g.id] = el.value; if (g.kind === 'skin') skin = el.value; } });
  return { to, skin, ...(cur.fixes.length ? { fix: cur.fixes } : {}) };
}
// the head in 3D (the game's mesh, rest pose) with the textures as they will be: one viewer, the meshes read once per head
let viewer = null; const meshCache = new Map();
async function headMeshes(code) {
  if (!meshCache.has(code)) meshCache.set(code, (async () => { const [md, mg] = await Promise.all([faceFile(code, 'md'), faceFile(code, 'mg')]); return md && mg ? parseG4M(md.buffer, mg.buffer, false) : null; })().catch(() => null));
  return meshCache.get(code);
}
const toCanvas = img => { const c = document.createElement('canvas'); c.width = img.w; c.height = img.h; c.getContext('2d').putImageData(new ImageData(img.data, img.w, img.h), 0, 0); return c; };
// the groups of the head's 3D model laid on a portrait (HEAD.portraitLabels: the portrait's shading, the model's parts); null
// when the model does not match the picture. The editor's picture is worked out once per head.
async function portraitLab(code, img) {
  const [meshes, tex, pal] = await Promise.all([headMeshes(code), headTex(code), headPalette(code)]); if (!meshes || !tex || !pal) return null;
  try { return HEAD.portraitLabels(meshes, tex, pal, { w: img.width || img.w, data: img.data }); } catch (e) { return null; }
}
const labCache = new Map(), previewLab = (code, img) => { if (!labCache.has(code)) labCache.set(code, portraitLab(code, img)); return labCache.get(code); };
async function preview3d(face, l2, pal, token) {
  const cv = $('#view3d'); if (!cv) return;
  const [meshes, tex] = await Promise.all([headMeshes(face.code), headTex(face.code)]);
  if (token !== previewToken || !meshes || !tex) return;
  if (!viewer || viewer.canvas !== cv) { viewer = Viewer3D.create(cv); if (!viewer) { cv.hidden = true; return; } viewer.canvas = cv; }
  for (const k of ['_10', '_20', '_30']) { if (!tex[k]) continue; const img = { ...tex[k], data: new Uint8ClampedArray(tex[k].data) }; if (l2 && pal) HEAD.recolorTexture(img.data, pal.filter(g => '_' + g.tex === k), targetsOf(l2, pal)); viewer.setTexture(k, toCanvas(img)); }
  viewer.setParts(meshes.map(m => ({ mesh: m, tex: tex[m.part] ? m.part : '_20', uvScale: HEAD.faceUv(m) })));
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (const m of meshes) for (let i = 0; i < m.pos.length; i += 3) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], m.pos[i + c]); mx[c] = Math.max(mx[c], m.pos[i + c]); }
  viewer.frame(mn.map((a, i) => (a + mx[i]) / 2), Math.max(...mx.map((a, i) => a - mn[i])) * 2);
}
async function preview(face) {
  const token = ++previewToken, img = await iconOf(face.code, $('#acc') ? $('#acc').value : ''), l2 = look2Of();
  if (token !== previewToken || !$('#portrait')) return;
  drawInto($('#portrait'), img);
  if (!img) { const c = $('#portrait').getContext('2d'); c.fillStyle = '#93a0bb'; c.font = '13px Segoe UI'; c.fillText(T('no picture'), 60, 100); }
  const out = $('#portrait2'); if (!out || out.hidden) return;
  const pal = await headPalette(face.code); if (token !== previewToken) return;
  preview3d(face, l2, pal, token);
  if (!l2 || !img || !pal) { drawInto(out, null); return; }
  const lab = await previewLab(face.code, img); if (token !== previewToken) return;
  const px = new Uint8ClampedArray(img.data); HEAD.recolorPortrait(px, img.width, img.height, pal, targetsOf(l2, pal), l2.fix || [], lab); drawInto(out, new ImageData(px, img.width, img.height));
}
const codeIn = v => { const m = /(c\d{8})\s*$/.exec(v || ''); return m && BY.has(m[1]) ? m[1] : null; };
const moveIn = v => { const m = /(w[a-z]{2}\d{5})\s*$/.exec(v || ''); return m ? m[1] : null; };
// a new character takes the lowest number no character has: a deleted one's (same key and row), so the team slot it left in a
// save is filled again instead of staying an empty slot that cannot be moved
function newChar() {
  let free = 1; while (state.chars.some(x => x.n === free)) free++;
  if (free > 999) return null;
  state.next = Math.max(state.next, free); return { n: free, id: `cc_${state.uid}_${String(free).padStart(3, '0')}` };
}
// once both folders are connected, the avatar packs no mod has yet join the current one; those deleted from a list (noAdd: their
// folders' names) stay out while their folder is there
function addPacks() {
  if (!root || !state || !faces) return;
  const names = new Set([...faces.values()].map(d => d.name)), added = [];
  for (const { state: s } of allMods) if (s.noAdd) s.noAdd = s.noAdd.filter(n => names.has(n));
  for (const [code, d] of faces) {
    const f = BY.get(code); if (!f || !f.pack || !(BY.get(f.pack.voice) || {}).card || allMods.some(m => m.state.chars.some(c => c.face === code) || (m.state.noAdd || []).includes(d.name))) continue;
    const c = newChar(); if (!c) break;
    state.chars.push({ ...defaults(f), ...c, short: f.name.split(' ')[0] }); added.push(f.name);
  }
  if (added.length) { applyLang(); status(T('Avatars added to the list: {names}. Click «Generate the mod» to write them for the game.', { names: added.join(', ') }), 'ok'); }
}
function save(face, edit) {
  const name = $('#cname').value.trim(); if (!name) { status(T('Give the character a name.'), 'err'); $('#cname').focus(); return; }
  const pv = $('#passive').value.trim(), passive = pv ? (/ · (\S+)$/.exec(pv) || [])[1] : ''; if (pv && !PASS.passives[passive]) { status(T('Own passive: choose it from the list, or leave it empty for the card\'s.'), 'err'); $('#passive').focus(); return; }
  const voice = codeIn($('#voice').value); if (!voice || !BY.get(voice).card) { status(T('Choose the voice and card from the list (a name · code): only characters with a card of their own.'), 'err'); $('#voice').focus(); return; }
  const moves = []; for (let i = 0; i < 9; i++) { const v = $('#mv' + i).value.trim(); if (!v) continue; const k = moveIn(v); if (!k) { status(T('Move {n}: choose it from the list.', { n: i + 1 }), 'err'); $('#mv' + i).focus(); return; } moves.push([k, 1]); }
  const stats = Object.fromEntries(STATS.map(s => [s, Math.max(1, Math.min(999, Math.round(+$('#st_' + s).value) || 1))]));
  const c = edit || newChar(); if (!c) { status(T('A mod holds at most 999 characters: make another with «+ New».'), 'err'); return; }
  Object.assign(c, { name, short: $('#cshort').value.trim() || name.split(' ')[0], desc: $('#cdesc').value.trim(), face: face.code, body: $('#body').value, height: +(+$('#height').value).toFixed(2),
    skin: $('#skinon').checked ? $('#skin').value : '', acc: $('#acc').value, voice, passive, el: $('#el').value, pos: $('#pos').value, stats, moves, look2: look2Of(), ...(face.pack && $('#packhair') ? { packHair: $('#packhair').value } : {}) });
  if (!edit) state.chars.push(c);
  open(face, c); status(T('Saved in the app. Click «Generate the mod» to write it for the game.'), 'ok');
}
function drop(c) {
  if (!confirm(T('Delete «{name}»? If it is in a team, take it out first. If you forget, its place stays empty: the next character you create in this mod takes its number and fills it.', { name: c.name }))) return;
  const d = faces && faces.get(c.face); if (d && BY.get(c.face)?.pack) state.noAdd = [...new Set([...(state.noAdd || []), d.name])];
  state.chars = state.chars.filter(x => x !== c); cur = null; applyLang(); status(T('Deleted in the app. Click «Generate the mod» to remove it from the game.'), 'ok');
}
function renderChanges() {
  const box = $('#changes'); box.textContent = '';
  if (!state || !state.chars.length) { box.innerHTML = `<span class="hint">${T('None yet.')}</span>`; return; }
  for (const c of state.chars) {
    const f = BY.get(c.face), r = document.createElement('div'); r.className = 'row' + (cur && cur.edit === c ? ' on' : '');
    const cv = document.createElement('canvas'); cv.className = 'ico'; cv.width = cv.height = 40; iconOf(c.face, c.acc).then(img => drawInto(cv, img));
    const nm = document.createElement('span'); nm.textContent = c.name;
    const sm = document.createElement('small'); sm.textContent = T('head of {face} · card of {voice}{l2}', { face: charLabel(f), voice: charLabel(BY.get(c.voice)), l2: c.look2 ? ' · ' + T('recoloured') : '' });
    r.append(cv, nm, sm); box.append(r);
    // its head's folder was deleted: there is nothing to edit, it can only be deleted
    r.onclick = () => f ? open(f, c) : faces ? drop(c) : status(T('Choose the folder of the heads first (the button above).'), 'err');
  }
}

// ---------- the mod's files
const tomlError = files => { for (const [file, text] of Object.entries(files)) { if (typeof text !== 'string' || !file.endsWith('.toml') || !text) continue; try { TOML.parse(text); } catch (e) { return { file, err: String(e.message).split('\n')[0] }; } } return null; };
const gameFileToml = path => `type = "VRFW.Game.File"\nschema = 1\n\n[[add]]\ngame_path = "${path}"\n`;
const bodyValue = b => /^0x/.test(b) ? b : tstr(b);
const bodyCrc = b => /^0x/.test(b) ? b : hex32(HEAD.crc32(b));
const FACE_DIR = '97_CUSTOM';
// the miximax colour keys of a recoloured head (VRFW.Character.MiximaxPalette): VRFW only finds the head textures of the game's
// own models, so without them a fusion with this character as the base fails («no head texture»)
const mainHair = pal => pal.filter(g => g.tex === '20' && g.kind === 'hair').sort((a, b) => b.share - a.share)[0];
function mxColours(pal, to, body) {
  const fin = g => g ? (to[g.id] || hexOf(g.rgb)).toUpperCase() : '', face = fin(pal.find(g => g.kind === 'skin'));
  return { hair: fin(mainHair(pal)), face, iris: fin(pal.find(g => g.kind === 'iris')), skin: (body || face).toUpperCase() };
}
// its painted zones, from the same groups the app recolours: face sheet (_10) green = skin, blue = irises, red = brows of the hair's
// colour (November's: the same colour as the hair, as the palette rows join them); hair (_20) red = the hair
function zonePng(lab, w, h, pal, k) {
  const hair = mainHair(pal), d = new Uint8ClampedArray(w * h * 4), brow = g => hair && g.kind === 'face' && Math.hypot(...g.rgb.map((x, n) => x - hair.rgb[n])) < 8;
  for (let i = 0; i < lab.length; i++) { const g = pal[lab[i]], c = !g ? null : k === '10' ? (g.kind === 'skin' ? [0, 255, 0] : g.kind === 'iris' ? [0, 0, 255] : brow(g) ? [255, 0, 0] : null) : g === hair ? [255, 0, 0] : null; if (c) d.set(c, 4 * i); d[4 * i + 3] = 255; }
  const cv = new OffscreenCanvas(w, h); cv.getContext('2d').putImageData(new ImageData(d, w, h), 0, 0); return cv.convertToBlob({ type: 'image/png' });
}
async function rmEntry(parts) { try { await (await dirAt(parts.slice(0, -1))).removeEntry(parts.at(-1), { recursive: true }); } catch (e) { /* not there */ } }
// The game asks a card for the kit's picture with a raised collar (…/uniform/<name>_01_l) for a character with one (col_12), in
// every kit missing from chara_uniform_menu_resource; most outfits have no such picture and the card lost its shoulders. They are
// added there as kits without a collar: the cards take the usual picture, the 3D model keeps its collar.
// NOCOLLAR: [kits without it for the normal and tall bodies, kits without it only for the small and big ones]
// shortcut: the kits of game 7.2.1, VRFW and VictoryRoadDeluxe 0.5.0; make data/no_collar.json again when they add kits
function noCollarToml(chars) {
  const collar = chars.filter(c => c.collar); if (!collar.length) return '';
  const ids = [...NOCOLLAR[0], ...(collar.some(c => !/^body_(male|female|tall|tallfemale)$/.test(c.body)) ? NOCOLLAR[1] : [])];
  return 'type = "VRFW.Game.TableEdit"\nschema = 1\ngame_path = "common/gamedata/menu/chara_uniform_menu_resource"\nlist = "m_CharaUniformMenuResourceList"\n# kits without a raised-collar card picture: the cards take the usual one\n'
    + ids.map(id => `\n[[add]]\nid = ${hex32(id)}\nfrom = 0x55CB3260\ncells = {}\n`).join('');
}
async function generate(auto) {
  if (!root || $('#write').dataset.busy) return false;
  // nothing can be changed or clicked again until it ends: it takes a few seconds per head
  const lock = on => { for (const q of ['aside', '#editor', '#changes']) $(q).inert = on; $('#write').disabled = on; $('#write').dataset.busy = on ? '1' : ''; };
  const tell = async (k, v) => { status('⏳ ' + T(k, v), ''); await new Promise(ok => setTimeout(ok, 30)); };   // the pause lets the browser show it
  lock(true);
  try {
    await tell('Generating the mod…');
    // a helmet (an accessory pack with a fit) needs the head's own copy too, its hair pressed inside: as a recoloured head without new colours
    const worn = new Map(), fitOf = c => { const a = worn.get(c) || OWNACC.get(c.acc); return a && accSlot(BY.get(c.face) || {}) && a.fit; };
    const list = state.chars.map(c => c.look2 || !fitOf(c) || (BY.get(c.face) || { pack: 1 }).pack ? c : { ...c, look2: { to: {} } });
    // an avatar with a helmet: its files are copied under codes of its own, as other characters of the same avatar wear theirs unpressed
    const packOf = c => {
      const p = (BY.get(c.face) || {}).pack; if (!p || !fitOf(c)) return p;
      const ids = new Map([[c.face, rowOf(c)], ...(p.exmesh || []).map((x, k) => [x.id, `h98${rowOf(c).slice(3)}${k}`])]);
      return { ...JSON.parse([...ids].reduce((t, [a, b]) => t.replaceAll(a, b), JSON.stringify(p))), ids };
    };
    const files = {}, bins = {}, own = list.filter(c => c.look2);
    // characters saved before the voice had to have a card (VRFW would refuse them: «has no card»)
    const nocard = list.filter(c => !(BY.get(c.voice) || {}).card);
    if (nocard.length) { status(T('Nothing was written: {names} take the voice and card of a character without a card. Open them and choose another one.', { names: nocard.map(c => '«' + c.name + '»').join(', ') }), 'err'); return false; }
    const packs = list.filter(c => !BY.has(c.face) || BY.get(c.face).pack);   // a pack is only known once the heads folder is read
    const ownAcc = c => /^h\d{9}$/.test(c.acc || '');
    const missing = list.filter(c => (own.includes(c) || packs.includes(c)) && !(faces && faces.has(c.face)) || ownAcc(c) && !OWNACC.has(c.acc));
    if (missing.length) { status(T('Connect the folder of the heads first: {names} have recoloured heads.', { names: missing.map(c => '«' + c.name + '»').join(', ') }), 'err'); return false; }
    const date = new Date().toISOString().slice(0, 10);
    state.filesRev = FILES_REV;
    files['mod.toml'] = `id = "${MOD}"\nname = ${tstr(modName())}\nversion = "1.0.${state.next}"\nvrfw = "0.4.6"\nauthor = "local"\ndescription = ${tstr('Characters made with the Custom Characters app, in the «Fantasy» tab of the bank.')}\npriority = 0\ntags = ["Content/Characters"]\nupdated = "${date}"\nprefix = "${MOD}"\nconflicts = []\n# starts switched OFF: turned on in the Mods screen\ndefault_enabled = false\n${TAG}${JSON.stringify(state)}\n\n[dependencies]\nVRFW = ">=0.4.6"\nInazumaFantasy = ">=0.4.6"\n\n[dependencies.VictoryRoadDeluxe]\noptional = true\n`;
    let chars = `type = "VRFW.Character"\nschema = 3\nlanguage = "en"\n# made with the Custom Characters app: one [[add]] per character (its id and row are kept in saves: never changed)\n`;
    let looks = `type = "VRFW.Look"\nschema = 2\n# the menu portrait of each character without a recoloured head: a copy of its head's character's\n`, nLooks = 0;
    let scale = `type = "VRFW.Game.TableEdit"\nschema = 1\ngame_path = "common/gamedata/character/chara_scale"\nlist = "m_charaScaleList"\n# each character's height: its body's row times its own factor\n`, nScale = 0;
    // an accessory pack is modelled for the normal rig: a head of another size, or with its eyes elsewhere, wears a copy of the model fitted to it
    for (const c of list) {
      const a = ownAcc(c) && accSlot(BY.get(c.face) || {}) && OWNACC.get(c.acc), group = Math.max(0, SKELS.indexOf((BY.get(c.face) || {}).sk)); if (!a || a.group) continue;
      if (a.models) { if (group) worn.set(c, { ...a, id: `h98${rowOf(c).slice(3)}9`, group, model: a.models[group] }); continue; }   // a piece of the body: the pack has a model for each rig, nothing to fit
      const at = async ext => { let d = a.dir; const ps = ['common', 'chr', ...a.model.replace(/g4md$/, ext).split('/')], n = ps.pop(); for (const p of ps) d = await d.getDirectoryHandle(p); return new Uint8Array(await (await (await d.getFileHandle(n)).getFile()).arrayBuffer()); };
      const md = await at('g4md'), mg = await at('g4mg'), { meshes, eye } = await headShape(c.face).catch(() => ({ meshes: [], eye: null })), to = HEAD.place(meshes, eye, group, a, parseG4M(md.buffer, mg.buffer)), { scale, y0, y1, dz } = to;
      if (!group && Math.abs(y1 - y0) < 0.001 && dz < 0.001 && scale.every(s => s < 1.005)) continue;
      const id = `h98${rowOf(c).slice(3)}9`, fit = a.fit && { ...a.fit, centre: a.fit.centre.map((x, i) => (x - (i === 1 ? y0 : 0)) * scale[i] + (i === 1 ? y1 : 0)), radii: a.fit.radii.map((x, i) => x * scale[i]), size: scale[1] };
      worn.set(c, { ...a, id, group, fit, model: a.model.replaceAll(a.id, id), ...HEAD.move(md, mg, to) });   // 9: the copies of a pack's own pieces end in 0 to 2
    }
    for (const c of list) {
      const row = rowOf(c), face = { ...(BY.get(c.face) || { code: c.face, body: c.body }), pack: packOf(c) };
      const skin = (c.look2 && c.look2.skin) || c.skin, slot = c.acc && accSlot(face);
      chars += `\n# ${c.name}: head of ${charLabel(face)} (${c.face}), card of ${charLabel(BY.get(c.voice))} (${c.voice})\n[[add]]\nid = "${idOf(c)}"\nrow = "${row}"\ntemplate = "${c.voice}"\norder = ${5000 + c.n}\n`
        + `name = { all = ${tstr(c.name)} }\nshort = { all = ${tstr(c.short)} }\nupper = { all = ${tstr(c.name.toUpperCase())} }\n` + (c.desc ? `description = { all = ${tstr(c.desc)} }\n` : '')
        + `team = 0\n\n[add.base_row]\nteam_2 = 0\nteam_3 = "evt_belong_team_fantasy"  # the bank's «Fantasy» tab\n`
        // a row with its own name gets no bank from VRFW, and voice_bank 0 would mean one named like the new row: silent
        + (OWNVOICE.has(c.voice) ? `voice_bank = "${c.voice}"\n` : '') + `\n[add.new_model]\n`
        + (face.pack ? `from = ${face.pack.from}  # avatar pack ${c.face}: the editor model it is built on\n` : `from = "${c.face}"  # the head's own model row: its rig and face motion\n`)
        // as the Fantasy's editor-made players: with its code VRFW knows the hair pieces and eyes the miximax recolours
        + (face.pack && face.pack.code ? `avatar_code = ${tstr(face.pack.code.replace(/\s+/g, '').match(/.{1,4}/g).join(' '))}\n` : '') + `[add.new_model.cells]\nbody = ${bodyValue(c.body)}\n`
        + (face.pack ? Object.entries({ ...face.pack.cells, ...Object.fromEntries([...(face.pack.hairCells || []), 'col_17'].map(k => [k, 0])) }).filter(([k]) => !(skin && k === 'skin_color') && k !== slot).map(([k, v]) => `${k} = ${typeof v === 'string' && !/^0x[0-9A-F]+$/i.test(v) ? tstr(v) : v}\n`).join('') : '')
        // hair and eye colour cells 0, as the Fantasy's editor-made players: a set colour cell kept the fringe (and the eyes) out of the
        // miximax recolour; the colours stay in the hair materials (packHair writes them there) and the face texture
        + (skin ? `skin_color = "${skin.toUpperCase()}"\n` : '') + (slot ? `${slot} = ${ownAcc(c) ? tstr((worn.get(c) || { id: c.acc }).id) : c.acc}\n` : '')
        + (c.look2 ? `head_mesh_path = "_face/${FACE_DIR}/${row}/${row}.g4md"  # Characters/Faces/${row}: a recoloured copy of ${c.face}\n` : '')
        + `\n[[add.cards]]\nid = "${idOf(c)}_card"\nfrom = "${c.voice}"\norder = ${5000 + c.n}\n` + (c.el ? `element = "${c.el}"\n` : '') + (c.pos ? `position = "${c.pos}"\n` : '')
        + `stats = { ${Object.entries(statsOf(c)).map(([s, v]) => `${s} = ${v}`).join(', ')} }\n`
        // every chosen move from level 1 (owner, 21/12): a later level showed the card's own move in that slot until then
        + (c.moves.length ? `moves = [\n${c.moves.map(([k]) => `    { move = "${k}", level = 1 },  # ${(MOVE.get(k) || { en: '' }).en}`).join('\n')}\n  ]\n` : '')
        // its own passive, as Inazuma Fantasy gives one to its characters: read only with VictoryRoadDeluxe and its «Own passives» on
        + (passOf(c) ? `\n[[add.embed]]\ntype = "VRFW.Passive"\nschema = 1\nif_mod = "VictoryRoadDeluxe"\nif_option = "VictoryRoadDeluxe.own_passives"\n\n[[add.embed.VRFW.Character]]\ncharacter = "${MOD}.${idOf(c)}"\npassive_of = "${/^c\d{8}(_\d{4})?/.exec(passOf(c))[0]}"  # ${passText(passOf(c)).split('\n')[0]}\n` : '');
      if (c.look2) { const pal = await headPalette(c.face); if (pal) { const mx = mxColours(pal, targetsOf(c.look2, pal), skin);
        chars += `\n# its miximax colours: as a partner it gives them, as a base its own head (this copy) takes the partner's\n[[add.embed]]\ntype = "VRFW.Character.MiximaxPalette"\nif_mod = "VictoryRoadDeluxe"\n\n[[add.embed.add]]\ncharacter = "${row}"\nid = "${hex32(HEAD.crc32(row))}"\nhead = "_face/${FACE_DIR}/${row}/${row}.g4tx"\n`
          + ['hair', 'face', 'iris', 'skin'].map(k => `${k} = "${mx[k]}"\n`).join('') + `zones = { face = "Miximax/${row}_face.png"${mx.hair ? `, hair = "Miximax/${row}_hair.png"` : ''} }\n`; } }
      else if (face.pack && !face.pack.code && face.pack.cells.head_texture_path) {   // a pack made before the converter kept the code
        const k = face.pack.cells, rgb = v => v ? '#' + String(v).replace(/^0x|^#/i, '').slice(0, 6).toUpperCase() : '', sk = rgb(skin || k.skin_color);
        // a pack's head is a mod file too (97_CUSTOM), so VRFW needs its colour keys as well; no zones: the keys decide
        // shortcut: a two-coloured pair of eyes gives its first colour only; paint zones from the converter if a fusion looks wrong
        chars += `\n# its miximax colours (avatar pack): as a partner it gives them, as a base its head takes the partner's\n[[add.embed]]\ntype = "VRFW.Character.MiximaxPalette"\nif_mod = "VictoryRoadDeluxe"\n\n[[add.embed.add]]\ncharacter = "${row}"\nid = "${hex32(HEAD.crc32(row))}"\nhead = "${k.head_texture_path}"\n`
          + `hair = "${rgb(c.packHair || face.pack.hair)}"\nface = "${sk}"\niris = "${rgb(k.col_17)}"\nskin = "${sk}"\n`; }
      const pr = await portraitOf(c.face);
      if (!c.look2 && !face.pack && pr) { looks += `\n[[VRFW.LookSprite]]\nface = "${row}"\nfrom = "${pr.code}"\n`; nLooks++; }
      if (c.height !== 1) { const big = /^body_(big|muscle)/.test(c.body); /* the game's own row draws these at 0.9 in the menus */ scale += `\n[[add]]\nid = ${hex32(HEAD.crc32(row))}  # ${row}\nfrom = ${bodyCrc(c.body)}\ncells = { ${['field', 'soccer', 'menu', 'menuLooksFirst', 'follower', 'addchara', 'rpgBattle', 'menuLooksVS'].map(k => `${k} = ${(c.height * (big && k.startsWith('menu') ? 0.9 : 1)).toFixed(3)}`).join(', ')} }\n`; nScale++; }
    }
    files['Characters/characters.toml'] = list.length ? chars : '';
    files['Characters/characters.looks.toml'] = nLooks ? looks : '';
    // the packs' hair and glasses: their models and textures, as VRFW.LookExmesh (one per exmesh id, whichever character uses it)
    const exm = new Map(); for (const c of packs) for (const x of (packOf(c).exmesh || [])) exm.set(x.id, x);
    const accs = [...new Set(list.filter(c => ownAcc(c) && accSlot(BY.get(c.face) || {})).map(c => c.acc))].map(id => OWNACC.get(id)); for (const x of [...accs, ...worn.values()]) exm.set(x.id, x);
    files['Characters/avatars.looks.toml'] = exm.size ? `type = "VRFW.Look"\n# the hair and glasses of the avatar packs, and the accessory packs\n` + [...exm.values()].map(x => `\n[[VRFW.LookExmesh]]\nid = ${tstr(x.id)}\nrows = [\n  [${tstr(x.model)}, ${tstr(x.tex)}, ${x.group || 0}],  # last cell: skeleton of the body (0 normal, 1 small, 2 tall)\n]\n`).join('') : '';
    files['Characters/characters.scale.toml'] = nScale ? scale : '';
    files['Characters/no_collar.toml'] = noCollarToml(packs.map(c => ({ collar: packOf(c).cells.col_12, body: c.body })));
    // the recoloured heads: the head files copied under the character's code, the face sheet / hair / portrait recoloured
    for (const [i, c] of own.entries()) {
      await tell('Generating {n} of {t}: {what}…', { n: i + 1, t: own.length, what: c.name });
      const row = rowOf(c), [md, mg, tx] = await Promise.all(['md', 'mg', 'tx'].map(k => faceFile(c.face, k))), pr = await portraitOf(c.face);
      if (!md || !mg || !tx) throw new Error(T('the head files of {code} are not complete in the folder of the heads', { code: c.face }));
      const t = HEAD.copyG4tx(tx, c.face, row), pal = await headPalette(c.face), to = targetsOf(c.look2, pal || []);
      if (!pal) throw new Error(T('the head files of {code} are not complete in the folder of the heads', { code: c.face }));
      const zones = {};
      for (const e of G4TX.parse(t.bytes).ents) for (const k of ['10', '20', '30']) if (e.name.endsWith('_' + k)) { const img = G4TX.decodeEntry(t.bytes, e); if (img && k !== '30' && !zones[k]) zones[k] = await zonePng(HEAD.labelTexture(img.data, pal, k, img.w), img.w, img.h, pal, k); if (img) G4TX.replaceEntry(t.bytes, e, HEAD.recolorTexture(img.data, pal.filter(g => g.tex === k), to)); }
      const dir = `Characters/Faces/${row}`;
      if (zones['10']) bins[`Characters/Miximax/${row}_face.png`] = zones['10']; if (zones['20'] && mainHair(pal)) bins[`Characters/Miximax/${row}_hair.png`] = zones['20'];
      bins[`${dir}/${row}.g4md`] = HEAD.copyG4md(md, c.face, row, t.names); bins[`${dir}/${row}.g4mg`] = fitOf(c) ? HEAD.fitHead(md, mg, fitOf(c)) : mg; bins[`${dir}/${row}.g4tx`] = t.bytes;
      files[`${dir}/game_file.toml`] = gameFileToml(`chr/_face/${FACE_DIR}/${row}`);
      if (pr && pr.bytes) { const p = HEAD.copyG4tx(pr.bytes, pr.code, row).bytes; for (const e of G4TX.parse(p).ents) { const img = G4TX.decodeEntry(p, e); if (img) G4TX.replaceEntry(p, e, HEAD.recolorPortrait(img.data, img.w, img.h, pal, to, c.look2 && c.look2.fix || [], await portraitLab(c.face, img))); } bins[`Characters/Faces/face/${row}_l.g4tx`] = p; }
    }
    // the avatar packs: their portrait under the character's code, their files copied as they are (one game folder each); the accessory packs (dir): only the files
    for (const c of [...packs, ...accs]) {
      if (!c.dir) { const row = rowOf(c), pr = await portraitOf(c.face, c.acc); if (pr && pr.bytes) bins[`Characters/Faces/face/${row}_l.g4tx`] = HEAD.copyG4tx(pr.bytes, pr.code, row).bytes; }
      const ids = !c.dir && packOf(c).ids;
      const walk = async (d, path) => { for await (const [n, h] of d.entries()) {
        if (h.kind === 'directory') await walk(h, [...path, n]);
        else if (path.length > 2 && !path.includes('menu')) {   // common|dx11 / <game folder…> / file; the portrait is written above
          const id = path.at(-1), to = ids && ids.get(id) || id, gp = [...path.slice(1, -1), to].join('/'), dir = `Characters/Avatars/${to}`;
          let b = new Uint8Array(await (await h.getFile()).arrayBuffer()); const rel = [...path, n].join('/');
          for (const m of c.packHair && BY.get(c.face).pack.hairMaterials || []) if (m.file === rel) { const dv = new DataView(b.buffer), hc = [1, 3, 5].map(k => parseInt(c.packHair.slice(k, k + 2), 16) / 255); m.scale.forEach((f, k) => dv.setFloat32(m.at + 4 * k, Math.min(1, hc[k] * f), true)); }
          if (!c.dir && fitOf(c) && n.endsWith('.g4mg')) b = HEAD.fitHead(new Uint8Array(await (await (await d.getFileHandle(n.replace('.g4mg', '.g4md'))).getFile()).arrayBuffer()), b, fitOf(c));
          bins[`${dir}/${n.replace(id, to)}`] = b; bins[`${dir}/game_file.toml`] = gameFileToml(gp);   // bins: written after the Avatars folder is cleared
        } } };
      // shortcut: two characters of one pack share its files, so the last one's hair colour wins for both; give each its own copy if that is wanted
      const top = c.dir || faces.get(c.face); for (const k of ['common', 'dx11']) { try { await walk(await top.getDirectoryHandle(k), [k]); } catch (e) { /* none */ } }
    }
    for (const { id, model, md, mg } of worn.values()) {   // the texture stays the pack's
      if (!md) continue;   // one of the pack's own models, copied above
      const dir = `Characters/Avatars/${id}`; bins[`${dir}/${id}.g4md`] = md; bins[`${dir}/${id}.g4mg`] = mg; bins[`${dir}/game_file.toml`] = gameFileToml(`chr/${model.split('/').slice(0, -1).join('/')}`);
    }
    if ([...own, ...packs].some(c => bins[`Characters/Faces/face/${rowOf(c)}_l.g4tx`])) files['Characters/Faces/face/game_file.toml'] = gameFileToml('menu/200_icon/10_icon_chr/face');
    const bad = tomlError(files); if (bad) { status(T('Nothing was written: {file} is not valid ({err}).', bad), 'err'); return false; }
    await tell('Writing the files…');
    for (const [p, text] of Object.entries(files)) { if (text) await writeAt(`${MOD}/${p}`, text); else await rmEntry([MOD, ...p.split('/')]); }
    await rmEntry([MOD, 'Characters', 'Miximax']);   // zones of characters deleted
    await rmEntry([MOD, 'Characters', 'Avatars']);   // the packs' files, written again below
    for (const [p, b] of Object.entries(bins)) await writeAt(`${MOD}/${p}`, b);
    // heads and portraits of characters deleted (or no longer recoloured)
    try { const d = await dirAt([MOD, 'Characters', 'Faces']), keep = new Set([...own, ...packs].map(rowOf)), old = []; for await (const [n, h] of d.entries()) if (h.kind === 'directory' && /^c97\d{6}$/.test(n) && !keep.has(n)) old.push(n); for (const n of old) await d.removeEntry(n, { recursive: true });
      const fd = await d.getDirectoryHandle('face'), gone = []; for await (const [n] of fd.entries()) if (/_l\.g4tx$/.test(n) && !bins[`Characters/Faces/face/${n}`]) gone.push(n); for (const n of gone) await fd.removeEntry(n);
      if (!files['Characters/Faces/face/game_file.toml']) await d.removeEntry('face', { recursive: true }); } catch (e) { /* nothing there */ }
    writtenState.set(MOD, JSON.stringify(state));
    if (auto) status(T('Mods folder connected.'), 'ok'); else status('✓ ' + T('Mod generated in mods\\{mod} with {n} character(s). Switch it on in the launcher; they are in the «Fantasy» tab of the bank.', { mod: MOD, n: list.length }), 'ok');
    return true;
  } catch (e) { console.error(e); status(T('Could not write: ') + e.message, 'err'); return false; } finally { lock(false); }
}
$('#write').onclick = () => generate(false);

function applyLang() {
  document.documentElement.lang = LANG; $('#lang').value = LANG;
  $('#sub').textContent = T('New players with the head, body and card you choose, for Inazuma Fantasy (needs VRFW)');
  folderButtons(); $('#gplbl').textContent = T('Game’s «mods» folder'); $('#gamepathsave').textContent = T('Save the folder'); watchLink();
  if (!faces) $('#facewhere').textContent = T('Required: the «face» folder that came with the app, one folder per character with the game\'s files of its head.');
  $('#search').placeholder = T('Search the head: name or code…');
  if (root) $('#where').textContent = T('Folder: {name}', { name: root.name });
  $('#pfwarn').hidden = !!root; $('#pfwarn').textContent = T('⚠ Edge and Chrome cannot open folders inside Program Files (or Windows / AppData). Keep this app, with its «mods» folder, outside them (for example in C:\\Games). The game can stay where it is: the app links its mods into the game\'s «mods» folder.');
  $('#yours').textContent = T('Your characters'); $('#write').textContent = T('Generate the mod');
  $('#writehint').innerHTML = T('Writes <b>mods\\{mod}</b>. Close the game first.', { mod: MOD });
  $('#modlbl').textContent = T('Mod'); $('#modnew').textContent = T('+ New'); $('#modren').textContent = T('Rename');
  $('#about').textContent = T('Each character uses the head of a game character on a body of the same size (a head only fits its own rig), with the voice and card of a character you choose, your stats, moves and texts. With the head files it can also get a recoloured copy of the head. They are in the «Fantasy» tab of the bank.');
  if (cur && state) open(cur.face, cur.edit); else $('#editor').innerHTML = `<div class="empty">${root ? T('Choose on the left the character whose head the new one will have.') : T('Choose the app\'s mods folder first (on the left).')}</div>`;
  renderList(); renderChanges();
}
$('#lang').addEventListener('change', () => { LANG = $('#lang').value; try { localStorage.setItem('customchars-lang', LANG); } catch (e) { /* not kept */ } applyLang(); });
applyLang();
connectFolders(null, null);   // the folders of the last session: straight back if the browser still allows them, else a «Reconnect» button

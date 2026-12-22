// Google Sheets sync: what to send, when, and what counts as synced. No page code: the panel in ui/sync-panel.js shows
// view() and passes on what the owner chose.
//
// Two numbers, never mixed up. `acked` is the ledger revision (it goes up with every saved change on this phone) that
// the sheet has confirmed. `rev` is the sheet's own count of the copies it has taken. A push names the `rev` it builds
// on, and the sheet refuses it when something else got there first.
export const SYNC_KEY = 'pocket-ledger:sync';
export const OLD_SYNC_KEY = 'pocket-ledger:sheet';
const PROTOCOL = 2;
const QUIET = 2500; // after a change, wait for the next one
const WAITS = [5000, 15000, 60000, 300000, 900000]; // then it waits for a change, the connection, or the app opening
const REDRAWS = [15000, 60000, 300000];
// Nothing is sent again after these until the owner has decided something.
const HOLDS = new Set(['conflict', 'behind', 'would-erase', 'other-device', 'not-linked', 'bad-data', 'bad-request', 'too-large', 'old-app', 'version', 'stored-damaged']);
// The answer got lost, so the push may have been saved all the same. The next try asks before it sends.
const UNSURE = new Set(['unreachable', 'timeout', 'offline', 'script-error']);

export const problem = (code, data) => Object.assign(new Error(code), { code, data: data || null });

async function sha256(text) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return btoa(String.fromCharCode(...bytes));
}

// call(url, body, signal): one request; gives the answer or throws { code }.
// ledger(): { ready, rev, text() } of what is saved on this phone, never of something that is only on screen.
// withLock(fn): runs fn while no other window is syncing, or gives undefined when one is.
export function createSync({ call, store, urlOk, ledger, deviceCode, newId, onChange = () => {}, withLock = (fn) => fn(), clock = globalThis, now = () => Date.now(), digest = sha256 }) {
  let config = null;
  const run = { busy: false, again: false, timer: 0, tries: 0, redraws: 0, retryAt: 0, error: null, connects: 0, probed: false, abort: null };

  const readConfig = () => {
    const raw = store.get(SYNC_KEY);
    return raw && typeof raw === 'object' && typeof raw.id === 'string' && urlOk(raw.url) && typeof raw.code === 'string' && raw.code.length >= 20 ? raw : null;
  };
  const patch = (changes) => {
    Object.assign(config, changes);
    store.set(SYNC_KEY, config);
  };
  const same = (id) => Boolean(config) && config.id === id;
  const pending = () => Boolean(config) && ledger().ready && config.acked !== ledger().rev;
  const stopTimer = () => {
    clock.clearTimeout(run.timer);
    run.timer = 0;
    run.retryAt = 0;
  };
  const later = (ms) => {
    stopTimer();
    run.retryAt = now() + ms;
    run.timer = clock.setTimeout(() => push(), ms);
  };
  function forgetRun() {
    stopTimer();
    if (run.abort) run.abort.abort();
    Object.assign(run, { busy: false, again: false, tries: 0, redraws: 0, error: null, probed: false, abort: null });
  }

  // Reads what was saved, and takes over the settings of a version before revisions. Its old key goes away, so an old
  // copy of the app that is still open somewhere stops sending its older ledger.
  function load() {
    config = readConfig();
    const old = config ? null : store.get(OLD_SYNC_KEY);
    if (old && typeof old === 'object' && urlOk(old.url) && typeof old.code === 'string' && old.code.length >= 20) {
      const next = { id: newId(), url: old.url, code: old.code, name: old.name || '', link: old.link || '', last: old.last || 0, v: 0, rev: 0, acked: null, inflight: null, hold: null };
      if (store.set(SYNC_KEY, next)) config = readConfig();
    }
    if (config) store.remove(OLD_SYNC_KEY);
  }
  // Another window changed the connection, or synced.
  function reload() {
    const before = config && config.id;
    config = readConfig();
    if (!config || config.id !== before) forgetRun();
    onChange();
  }

  // An answer that comes back after disconnecting, or after moving to another sheet, says nothing about this one.
  async function ask(id, action, extra) {
    const abort = run.abort || (run.abort = new AbortController());
    let r = null;
    let failed = null;
    try {
      r = await call(config.url, { v: PROTOCOL, action, code: config.code, ...(extra || {}) }, abort.signal);
    } catch (err) {
      failed = err;
    }
    if (!same(id)) throw problem('stale');
    if (failed) throw failed;
    return r;
  }
  // Which script the sheet runs. Asked without the key, so an address that isn't the owner's never sees it.
  async function protocolOf(url) {
    try {
      const r = await call(url, { v: PROTOCOL, action: 'version' });
      return Number(r.protocol) || 0;
    } catch (err) {
      if (err.code === 'bad-request') return 1; // the first version doesn't know the question
      throw err;
    }
  }

  async function send(id, { manual, force }) {
    if (!force && config.acked != null && ledger().rev < config.acked) throw problem('behind');
    if (config.v !== PROTOCOL && (!run.probed || manual || !config.v)) {
      const v = await protocolOf(config.url);
      if (!same(id)) throw problem('stale');
      if (v > PROTOCOL) throw problem('version');
      run.probed = true;
      patch({ v });
    }
    if (config.inflight) {
      // The last push was never answered. Ask what became of it before sending anything else.
      const { id: requestId, rev } = config.inflight;
      const r = await ask(id, 'status', { requestId });
      patch(r.done != null ? { rev: r.done, acked: rev, inflight: null, last: now() } : { inflight: null });
    }
    const l = ledger();
    if (!manual && !force && config.acked === l.rev) {
      if (config.tabsDue) patch({ tabsDue: (await ask(id, 'redraw')).tabs !== true });
      return;
    }
    const data = l.text();
    if (config.v < PROTOCOL) {
      const r = await ask(id, 'push', { backup: JSON.parse(data), force: force || undefined, v: undefined });
      patch({ acked: l.rev, last: now(), name: nameOf(r) || config.name, hold: null, held: null });
      return;
    }
    const baseRev = force ? (await ask(id, 'hello')).rev : config.rev;
    const sum = await digest(data);
    if (!same(id)) throw problem('stale');
    const requestId = newId();
    patch({ inflight: { id: requestId, rev: l.rev } });
    const r = await ask(id, 'push', { requestId, baseRev, sum, data, force: force || undefined });
    patch({ rev: r.rev, acked: l.rev, inflight: null, last: now(), name: nameOf(r) || config.name, hold: null, held: null, tabsDue: r.tabs === false });
  }
  const nameOf = (r) => (typeof r.sheet === 'string' ? r.sheet.slice(0, 120) : '');

  // manual: the owner asked, so send even when nothing changed. force: replace what the sheet has.
  async function push({ manual = false, force = false } = {}) {
    if (!config || !ledger().ready || (config.hold && !force)) return false;
    if (run.busy) {
      run.again = true;
      return false;
    }
    stopTimer();
    run.busy = true;
    if (manual) run.tries = 0;
    const { id } = config;
    onChange();
    let ok = false;
    try {
      const done = await withLock(async () => {
        // Another window may have synced since: go on from what it saved, never from what this one remembers.
        const saved = readConfig();
        if (saved && saved.id === id) config = saved;
        if ((config.hold && !force) || !ledger().ready) return 'held';
        await send(id, { manual, force });
        return 'sent';
      });
      if (!done) throw Object.assign(problem('busy'), { turn: true });
      ok = done === 'sent';
      Object.assign(run, { error: null, tries: 0 });
      run.redraws = config.tabsDue ? run.redraws : 0;
    } catch (err) {
      if (!same(id) || err.code === 'stale') return false;
      failed(err);
    } finally {
      if (same(id) || !config) {
        run.busy = false;
        const again = run.again;
        run.again = false;
        if (config && !config.hold && !run.timer) {
          if (again || (ok && pending())) later(QUIET);
          else if (ok && config.tabsDue && run.redraws < REDRAWS.length) later(REDRAWS[run.redraws++]);
        }
      }
      onChange();
    }
    return ok;
  }
  function failed(err) {
    const code = err.code || 'script-error';
    run.error = err.code ? err : problem(code);
    if (code === 'bad-request' && config.v === PROTOCOL && !run.probed) {
      // The owner may have gone back to the earlier script. Look again, once.
      patch({ v: 0, inflight: null });
      later(1000);
      return;
    }
    if (HOLDS.has(code)) {
      patch({ hold: code, held: (err.data && err.data.stored) || null, inflight: null });
      return;
    }
    // Another window is syncing: what it is saving now isn't this one's to change.
    if (!UNSURE.has(code) && !err.turn) patch({ inflight: null });
    if (run.tries < WAITS.length) later(WAITS[run.tries++]);
  }

  // Every saved change lands here: a few seconds of quiet, then one sync with everything.
  function soon(ms = QUIET) {
    if (!config || !ledger().ready) return;
    if (!config.hold && pending() && !run.busy) later(ms);
    else if (run.busy) run.again = true;
    onChange();
  }
  // The app came back, or the connection did: a fresh set of tries.
  function wake() {
    if (!config || config.hold || run.busy || !ledger().ready) return;
    run.tries = 0;
    if (pending() || config.inflight || config.tabsDue) push();
  }

  // Links this phone. pin: the one-time code from the sheet's menu; without one it only works for a phone the sheet
  // already knows. Nothing is saved here before the sheet has accepted it.
  async function connect({ url, pin }) {
    const mine = (run.connects += 1);
    const current = (r) => {
      if (mine !== run.connects) throw problem('stale');
      return r;
    };
    const v = current(await protocolOf(url));
    if (v < PROTOCOL) throw problem('old-script');
    if (v > PROTOCOL) throw problem('version');
    const code = deviceCode();
    if (!code) throw problem('no-key');
    const hello = current(await call(url, { v: PROTOCOL, action: pin ? 'pair' : 'hello', code, ...(pin ? { pin } : {}) }));
    const held = hello.stored || {};
    const has = held.entries > 0 || held.bills > 0;
    forgetRun();
    // With a ledger already in the sheet, nothing is sent until that one has been brought in.
    config = { id: newId(), url, code, name: nameOf(hello) || 'your sheet', link: /^https:\/\/docs\.google\.com\//.test(hello.url || '') ? hello.url : '', last: 0, v, rev: hello.rev, acked: null, inflight: null, hold: has ? 'restore' : null, held: has ? held : null };
    store.set(SYNC_KEY, config);
    store.remove(OLD_SYNC_KEY);
    onChange();
    return { has };
  }
  // Links an already connected phone again, after the sheet let go of it.
  async function relink(pin) {
    const { id } = config;
    const hello = await ask(id, 'pair', { pin });
    run.error = null;
    if (hello.rev === config.rev) patch({ hold: null, held: null });
    else patch({ hold: 'conflict', held: hello.stored || null });
    soon(0);
    onChange();
  }

  // The sheet's copy as text (null when it has none), or an earlier one. Checked whole before anyone reads it.
  async function pull(copy) {
    const { id } = config;
    const r = await ask(id, 'pull', copy ? { copy } : undefined);
    if (config.v < PROTOCOL) return { id, rev: 0, text: r.backup ? JSON.stringify(r.backup) : null };
    if (r.data != null && (await digest(r.data)) !== r.sum) throw problem('stored-damaged');
    if (!same(id)) throw problem('stale');
    return { id, rev: r.rev, text: r.data };
  }
  const copies = async () => (await ask(config.id, 'copies')).copies || [];
  // The sheet's ledger is now part of the one on this phone, and saved here. From here on this phone can send again.
  function broughtIn({ id, rev }) {
    if (!same(id)) return;
    run.error = null;
    // This phone may have synced again while the copy was being looked over.
    patch({ rev: config.hold ? rev : Math.max(rev, config.rev), hold: null, held: null, acked: null, inflight: null });
    soon(0);
  }
  function hold(reason) {
    if (!config) return;
    stopTimer();
    patch({ hold: reason, held: null, inflight: null });
    onChange();
  }
  // The owner has put right whatever stopped it.
  function retry() {
    if (!config) return Promise.resolve(false);
    run.error = null;
    run.probed = false;
    patch({ hold: null, held: null });
    return push({ manual: true });
  }
  // Gives back the connection, so a delete can be undone.
  function disconnect() {
    const was = config ? { ...config } : null;
    run.connects += 1;
    forgetRun();
    config = null;
    store.remove(SYNC_KEY);
    store.remove(OLD_SYNC_KEY);
    onChange();
    return was;
  }
  function reconnect(was) {
    if (!was) return;
    config = { ...was, acked: null };
    store.set(SYNC_KEY, config);
    soon();
  }

  return {
    load, reload, soon, push, wake, connect, relink, pull, copies, broughtIn, hold, retry, disconnect, reconnect,
    get linked() { return Boolean(config); },
    // hold: why nothing is sent until the owner decides. pending: saved here, not confirmed by the sheet.
    view: () => config && {
      name: config.name || 'your sheet', link: config.link, last: config.last, oldScript: config.v === 1, tabsDue: Boolean(config.tabsDue),
      busy: run.busy, pending: pending(), hold: config.hold || null, held: config.held || null, error: run.error, retrying: run.retryAt > 0 && Boolean(run.error),
    },
  };
}

// =========================================================
// SYNC.JS — Fase 4: outbox e envio (push) local → Supabase
// - Fila persistente, coalescência, tombstones, retry/backoff.
// - Somente push: nunca lê dados remotos nem aplica no local.
// - Roda apenas com a sessão do usuário dono da fila (RLS).
// - Sem service_role; o app continua funcionando offline.
// =========================================================
(function () {
  'use strict';

  var OUTBOX_KEY = 'atelier_sync_outbox';
  var SEEN_KEY = 'atelier_sync_seen';
  var DEVICE_KEY = 'atelier_sync_device_id';
  var OWNER_KEY = 'atelier_sync_owner';
  var CURSORS_KEY = 'atelier_sync_cursors';
  var SEEDID_KEY = 'atelier_sync_seedId';
  var SETTINGS_CU_KEY = 'atelier_sync_settings_cu';
  var RECONCILE_KEY = 'atelier_sync_last_reconcile';
  var CURSOR_LOOKBACK_MS = 60000;
  var FULL_RECONCILE_INTERVAL_MS = 4 * 60 * 60 * 1000;

  var ORDER = (window.__importer && window.__importer.ORDER
    ? window.__importer.ORDER.slice()
    : ['user_settings','labels','areas','skills','clients','projects','tasks','contacts','applications','goals','work_logs']);
  if (ORDER.indexOf('active_timer') === -1) ORDER.push('active_timer');

  // Tabela → chave da coleção em S; null = caso especial (linha única por usuário).
  var S_KEYS = { user_settings: null, active_timer: null, labels: 'labels', areas: 'areas', skills: 'skills', clients: 'clients', projects: 'projects', tasks: 'tasks', contacts: 'contacts', applications: 'applications', goals: 'goals', work_logs: 'workLogs' };
  var HAS_DELETED = { user_settings: false, active_timer: false, labels: false, areas: false, skills: true, clients: true, projects: true, tasks: true, contacts: true, applications: true, goals: true, work_logs: false };

  var state = { status: 'idle', pending: 0, lastError: null, lastFlushAt: null, lastPullAt: null, lastConfirmedAt: null, localDirty: false, owner: null, deviceId: null, inFlight: false, hydrated: false, enqTimer: null, flushTimer: null, flushAt: null };

  /* ---------------- storage ---------------- */
  function readJSON(key, dflt) {
    try {
      var r = localStorage.getItem(key);
      // v195: outbox durável — se a cópia principal sumir/corromper, recupera a cópia de segurança.
      if (!r && key === OUTBOX_KEY) r = localStorage.getItem(OUTBOX_KEY + '_bak');
      if (!r) return dflt;
      try { return JSON.parse(r); }
      catch (e) {
        if (key === OUTBOX_KEY) {
          var b = localStorage.getItem(OUTBOX_KEY + '_bak');
          if (b) { try { return JSON.parse(b); } catch (e2) {} }
        }
        return dflt;
      }
    } catch (e) { return dflt; }
  }
  function writeJSON(key, v) {
    try {
      var raw = JSON.stringify(v);
      localStorage.setItem(key, raw);
      if (key === OUTBOX_KEY) { try { localStorage.setItem(OUTBOX_KEY + '_bak', raw); } catch (e2) {} }
      return true;
    } catch (e) { return false; }
  }

  /* ---------------- lock (cross-tab + fallback serial em memória) ---------------- */
  var memLock = Promise.resolve();
  function withLock(fn) {
    if (typeof navigator !== 'undefined' && navigator.locks && navigator.locks.request) {
      return navigator.locks.request('atelier_sync_v1', { mode: 'exclusive' }, function () { return fn(); });
    }
    var next = memLock.then(function () { return fn(); }, function () { return fn(); });
    memLock = next.catch(function () {});
    return next;
  }

  /* ---------------- helpers ---------------- */
  function isoMs(ms) { return (typeof ms === 'number' && isFinite(ms)) ? new Date(ms).toISOString() : null; }
  function hashStr(s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; } return h.toString(36); }
  function canonicalJson(v) {
    if (v === null || v === undefined || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(canonicalJson).join(',') + ']';
    var keys = Object.keys(v).sort();
    var parts = [];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (v[k] === undefined) continue;
      parts.push(JSON.stringify(k) + ':' + canonicalJson(v[k]));
    }
    return '{' + parts.join(',') + '}';
  }
  function tableRank(t) { var r = ORDER.indexOf(t); return r === -1 ? 999 : r; }
  function sortOps(a, b) { var r = tableRank(a.table) - tableRank(b.table); return r !== 0 ? r : a.seq - b.seq; }
  function backoffMs(attempts) {
    var base = [5000, 20000, 120000, 600000, 1800000][Math.min(attempts, 4)] || 1800000;
    return Math.round(base * (1 + (Math.random() * 0.4 - 0.2)));
  }
  // Erros permanentes/de dados (SQLSTATE) → fallback linha a linha; o resto é transiente (rede/auth/rate).
  function isDataError(err) {
    if (!err) return false;
    var c = err.code;
    if (c) return /^(22|23|42|42501|42601|42703|42883)/.test(String(c));
    return false;
  }

  function authUser() {
    try { var a = window.__auth && window.__auth.getState ? window.__auth.getState() : null; return (a && a.user && a.user.id) ? a.user : null; } catch (e) { return null; }
  }
  function getClient() {
    try { return (window.__auth && window.__auth.getClient) ? window.__auth.getClient() : null; } catch (e) { return null; }
  }

  /* ---------------- entidades ---------------- */
  function entitiesFor(table, S) {
    if (table === 'user_settings') return [{ id: 'settings', obj: S }];
    if (table === 'active_timer') return [{ id: 'timer', obj: S }];
    var arr = S[S_KEYS[table]];
    if (!Array.isArray(arr)) return [];
    return arr.map(function (e) { return { id: e.id, obj: e }; });
  }
  function findEntity(table, S, id) {
    if (table === 'user_settings' || table === 'active_timer') return S;
    var arr = S[S_KEYS[table]];
    if (!Array.isArray(arr)) return null;
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }
  function versionOf(table, S, obj) {
    if (table === 'user_settings') {
      try { return hashStr(JSON.stringify(window.__importer.settingsPayload(S))); } catch (e) { return hashStr(JSON.stringify(S.cfg)); }
    }
    if (table === 'active_timer') {
      try { return hashStr(JSON.stringify(window.__importer.timerPayload(S))); } catch (e) { return hashStr(JSON.stringify(S.timer)); }
    }
    return hashStr(JSON.stringify(obj));
  }
  function rowFor(table, S, uid, entity) {
    if (table === 'user_settings') return window.__importer.settingsRow(S, uid);
    if (table === 'active_timer') return window.__importer.timerRow(S, uid);
    return window.__importer.mapOne(table, entity, uid);
  }

  /* ---------------- outbox ops ---------------- */
  function opKey(o) { return o.table + '|' + o.id; }
  function removeOp(store, table, id) { store.ops = store.ops.filter(function (o) { return !(o.table === table && o.id === id); }); }
  function pushOp(store, table, id, kind) {
    removeOp(store, table, id);
    store.ops.push({ seq: ++store.seq, table: table, id: id, kind: kind, ts: Date.now(), attempts: 0, nextAttemptAt: 0, lastError: null });
  }

  function buildBaseline(S) {
    var seen = {};
    ORDER.forEach(function (table) {
      seen[table] = {};
      entitiesFor(table, S).forEach(function (en) {
        seen[table][en.id] = { h: versionOf(table, S, en.obj), flushed: true };
      });
    });
    return seen;
  }

  /* ---------------- enqueue (diff) ---------------- */
  function enqueueAll() {
    if (typeof S === 'undefined' || !S || !Array.isArray(S.tasks)) return;
    var store = readJSON(OUTBOX_KEY, { seq: 0, ops: [] });
    var seen = readJSON(SEEN_KEY, null);
    if (seen === null) {
      // Primeira execução: adota o estado atual como baseline (pós-importação da Fase 3).
      writeJSON(SEEN_KEY, buildBaseline(S));
      state.localDirty = false;
      if (!store.ops.length) { state.pending = 0; renderSync(); return; }
      // se já havia ops (ex.: recarga), mantém e segue
    }
    var changed = false;
    ORDER.forEach(function (table) {
      seen[table] = seen[table] || {};
      var current = {};
      entitiesFor(table, S).forEach(function (en) {
        current[en.id] = true;
        var h = versionOf(table, S, en.obj);
        var prev = seen[table][en.id];
        if (!prev || prev.h !== h) {
          pushOp(store, table, en.id, 'upsert');
          seen[table][en.id] = { h: h, flushed: false };
          changed = true;
        }
      });
      // v100: estado local ausente NUNCA vira exclusão remota.
      // Exclusões são explícitas (markDeleted / softDelete); aqui só esquecemos a entidade.
      Object.keys(seen[table]).forEach(function (id) {
        if (current[id]) return;
        var prev = seen[table][id];
        if (prev && prev.h === 'DELETED') return; // tombstone já registrado
        removeOp(store, table, id); // criou e sumiu antes de enviar: descarta a op
        delete seen[table][id];
        changed = true;
      });
    });
    if (changed) {
      if (!writeJSON(OUTBOX_KEY, store)) { state.localDirty = true; setStatus('error', 'Falha ao gravar a fila'); return; }
      writeJSON(SEEN_KEY, seen);
    }
    state.localDirty = false;
    state.pending = store.ops.length;
    renderSync();
  }

  /* ---------------- flush ---------------- */
  async function doFlush(client, user, force) {
    if (typeof S === 'undefined' || !S) return;
    var store = readJSON(OUTBOX_KEY, { seq: 0, ops: [] });
    var seen = readJSON(SEEN_KEY, null) || {};
    var reconciled = false;
    if (!store.ops.length) { setStatus('synced'); return; }

    var now = Date.now();
    /* force (botão "Tentar agora"/"Enviar agora"): ignora o backoff das ops. */
    var due = store.ops.filter(function (o) { return force || !o.nextAttemptAt || o.nextAttemptAt <= now; }).sort(sortOps);
    if (!due.length) { setStatus('pending'); return; }

    var byTable = {};
    due.forEach(function (o) { (byTable[o.table] = byTable[o.table] || []).push(o); });

    setStatus('sending');
    /* ETAPA 1.1: o estado final do flush é decidido ao sair do loop (antes o
       status ficava preso em 'sending' para sempre e o contador divergia). */
    var flushError = null;
    var anySuccess = false;
    for (var t = 0; t < ORDER.length; t++) {
      var table = ORDER[t];
      var ops = byTable[table];
      if (!ops || !ops.length) continue;

      // monta itens {op,row,sentHash} na ordem das ops
      var items = [];
      ops.forEach(function (o) {
        if (o.kind === 'tombstone') {
          items.push({ op: o, row: { user_id: user.id, id: o.id, deleted_at: isoMs(o.ts), client_updated_at: o.ts }, sentHash: 'DELETED' });
          return;
        }
        var ent = findEntity(table, S, o.id);
        if (!ent) {
          // v88: NÃO fabricar exclusão no envio. Descarta a op; se a entidade sumiu
          // de verdade, o próximo enqueueAll decide (e o tombstone só sai quando a
          // entidade já tinha sido enviada antes).
          removeOp(store, o.table, o.id);
          return;
        }
        var row = rowFor(table, S, user.id, ent);
        if (table === 'work_logs' && row.task_id) row.id = window.__merge.workLogId(row.task_id, row.date || '');
        items.push({ op: o, row: row, ent: ent, sentHash: versionOf(table, S, ent) });
      });

      if (!items.length) { markDone(store, seen, ops); continue; }

      // v95/v161/v179/v210: LWW + merge pré-push unificado para tarefas.
      // Aplica exclusões e atualizações remotas mais novas no estado local (em vez
      // de apenas descartar a op) e garante que conclusões/logs locais mesclados
      // subam com client_updated_at estritamente maior que o remoto.
      if (table === 'tasks') {
        var remoteCu = await fetchRemoteVersions(client, user, table, items);
        if (remoteCu) {
          var remoteRows = remoteCu.__rows;
          var kept = [];
          if (remoteRows) {
            items.forEach(function (it) {
              if (!it.row || it.row.deleted_at) { kept.push(it); return; }
              var rr = remoteRows[it.row.id];
              if (!rr || !it.ent) { kept.push(it); return; }
              try {
                var mergeRow = (rr.title === undefined && it.row)
                  ? Object.assign({}, it.row, rr)
                  : rr;
                var merged = window.__merge.mergeEntity('tasks', it.ent, mergeRow);
                if (merged && merged.action === 'delete') {
                  if (typeof S !== 'undefined' && S && Array.isArray(S.tasks)) {
                    var delLen = S.tasks.length;
                    S.tasks = S.tasks.filter(function (x) { return x.id !== it.op.id; });
                    if (S.tasks.length !== delLen) reconciled = true;
                  }
                  markDone(store, seen, [it.op]);
                  if (seen.tasks) delete seen.tasks[it.op.id];
                  return;
                }
                if (merged && merged.action === 'set' && merged.entity) {
                  var remoteEnt = window.__merge.fromRow('tasks', mergeRow);
                  var sameAsRemote = false;
                  try {
                    if (window.__importer && window.__importer.mapOne) {
                      sameAsRemote = canonicalJson(window.__importer.mapOne('tasks', merged.entity, user.id)) ===
                        canonicalJson(window.__importer.mapOne('tasks', remoteEnt, user.id));
                    } else {
                      sameAsRemote = canonicalJson(merged.entity) === canonicalJson(remoteEnt);
                    }
                  } catch (eqErr) { sameAsRemote = false; }
                  var mergedHash = versionOf('tasks', S, merged.entity);
                  var rcuNum = numVal(rr.client_updated_at, 0);
                  if (!sameAsRemote && rcuNum > 0 && numVal(merged.entity.updatedAt, 0) <= rcuNum) {
                    merged.entity = Object.assign({}, merged.entity, { updatedAt: Math.max(Date.now(), rcuNum + 1) });
                    mergedHash = versionOf('tasks', S, merged.entity);
                  }
                  if (typeof S !== 'undefined' && S && Array.isArray(S.tasks)) {
                    var li = -1;
                    for (var si = 0; si < S.tasks.length; si++) { if (S.tasks[si].id === merged.entity.id) { li = si; break; } }
                    if (li >= 0 && JSON.stringify(S.tasks[li]) !== JSON.stringify(merged.entity)) {
                      S.tasks[li] = merged.entity;
                      reconciled = true;
                    }
                  }
                  if (sameAsRemote) {
                    seen.tasks = seen.tasks || {};
                    seen.tasks[merged.entity.id] = { h: mergedHash, flushed: true };
                    markDone(store, seen, [it.op]);
                    return;
                  }
                  it.ent = merged.entity;
                  it.sentHash = mergedHash;
                  if (window.__importer && window.__importer.mapOne) {
                    it.row = window.__importer.mapOne('tasks', merged.entity, user.id);
                  }
                }
              } catch (e) {}
              kept.push(it);
            });
          } else {
            // Fallback para mocks legados sem __rows
            items.forEach(function (it) {
              if (!it.row || it.row.deleted_at) { kept.push(it); return; }
              var rcu = remoteCu[it.row.id];
              if (rcu != null && Number(rcu) > Number(it.row.client_updated_at || 0)) {
                markDone(store, seen, [it.op]);
                return;
              }
              kept.push(it);
            });
          }
          items = kept;
          if (!items.length) continue;
        }
      }

      var onConflict = (table === 'user_settings' || table === 'active_timer') ? 'user_id' : 'user_id,id';
      var batch = await tryUpsert(client, table, items.map(function (i) { return i.row; }), onConflict);

      if (!batch.error) {
        // v195: só marca como enviado depois de reler no Supabase e confirmar que as linhas existem.
        var confBatch = await verifyUpserted(client, table, user, items);
        if (confBatch) { markItemsDone(store, seen, items); anySuccess = true; state.lastConfirmedAt = Date.now(); continue; }
        ops.forEach(function (o) { markFailed(store, o, { message: 'confirmação no Supabase falhou' }); });
        flushError = 'Confirmação no Supabase falhou para ' + table;
        break;
      }

      if (isDataError(batch.error)) {
        // fallback linha a linha para isolar o registro problemático
        for (var i = 0; i < items.length; i++) {
          var one = await tryUpsert(client, table, [items[i].row], onConflict);
          if (!one.error) {
            var confOne = await verifyUpserted(client, table, user, [items[i]]);
            if (confOne) { markItemsDone(store, seen, [items[i]]); anySuccess = true; state.lastConfirmedAt = Date.now(); }
            else { markFailed(store, items[i].op, { message: 'confirmação no Supabase falhou' }); flushError = 'Confirmação no Supabase falhou para ' + table; }
          }
          else if (table === 'work_logs' && one.error.code === '23505') { await reconcileWorkLog23505(client, user, items[i].row, store, seen, items[i].op); anySuccess = true; }
          else { markFailed(store, items[i].op, one.error); flushError = String((one.error && one.error.message) || one.error || 'erro ao enviar'); }
        }
      } else {
        // falha transiente (rede/auth/rate): mantém tudo e para
        ops.forEach(function (o) { markFailed(store, o, batch.error); });
        flushError = String((batch.error && batch.error.message) || batch.error || 'falha de rede');
        break;
      }
    }

    if (reconciled) {
      try { if (typeof save === 'function') save({ silentSync: true }); } catch (e) {}
      try {
        if (typeof window !== 'undefined' && typeof window.requestSyncRender === 'function') window.requestSyncRender();
        else if (typeof render === 'function') render();
      } catch (e) {}
    }
    if (anySuccess) state.lastFlushAt = Date.now();
    // v179: preserva ops mais novas gravadas na outbox durante um await lento.
    var freshOutbox = readJSON(OUTBOX_KEY, { seq: 0, ops: [] });
    if (freshOutbox && Array.isArray(freshOutbox.ops)) {
      freshOutbox.ops.forEach(function (fo) {
        var inStore = store.ops.some(function (so) { return so.table === fo.table && so.id === fo.id; });
        if (!inStore && fo.seq > store.seq) {
          store.ops.push(fo);
          if (fo.seq > store.seq) store.seq = fo.seq;
        }
      });
    }
    var wroteOutbox = writeJSON(OUTBOX_KEY, store);
    writeJSON(SEEN_KEY, seen);
    state.pending = store.ops.length;
    if (!wroteOutbox) setStatus('error', 'Falha ao gravar a fila');
    else if (store.ops.length) { if (flushError) setStatus('error', flushError); else setStatus('pending'); }
    else setStatus('synced');
    renderSync();
    scheduleRetry();
  }

  // v95: busca `client_updated_at` remoto das linhas do lote (feature-detect: se o
  // cliente não tiver `select` — harnesses antigos — devolve null e o push segue).
  // v98 (K26): divide os ids em lotes curtos para não estourar a URL do PostgREST
  // (ex.: "Reenviar tudo"). Cada lote consulta e agrega no mesmo mapa.
  var REMOTE_VERSION_CHUNK = 100;
  function fetchRemoteVersions(client, user, table, items) {
    var ids = [];
    var seenIds = {};
    items.forEach(function (it) {
      var id = it.row && it.row.id;
      if (!id || seenIds[id]) return;
      seenIds[id] = true;
      ids.push(id);
    });
    if (!ids.length) return Promise.resolve(null);
    try { var probe = client.from(table); if (!probe || typeof probe.select !== 'function') return Promise.resolve(null); } catch (e) { return Promise.resolve(null); }
    return new Promise(function (resolve) {
      var done = false;
      var finish = function (v) { if (done) return; done = true; clearTimeout(timer); resolve(v); };
      var timer = setTimeout(function () { finish(null); }, 8000);
      (async function () {
        var map = {};
        var rows = {};
        for (var i = 0; i < ids.length; i += REMOTE_VERSION_CHUNK) {
          if (done) return;
          var chunk = ids.slice(i, i + REMOTE_VERSION_CHUNK);
          // v161/v179: traz a linha completa (*) para o merge pré-push nunca
          // sobrescrever título/dia/área/projeto em empate de client_updated_at.
          var r = await client.from(table).select('*').eq('user_id', user.id).in('id', chunk);
          if (!r || r.error) { finish(null); return; }
          (r.data || []).forEach(function (x) { map[x.id] = x.client_updated_at; rows[x.id] = x; });
        }
        // Não enumerável para não quebrar consumidores que contam as versões.
        try { Object.defineProperty(map, '__rows', {value: rows}); } catch (e) { map.__rows = rows; }
        finish(map);
      })().catch(function () { finish(null); });
    });
  }

  // v195: confirmação de persistência no Supabase por releitura (PostgREST/RLS do dono).
  // Mocks legados sem select/in continuam funcionando (retorna true quando não há como consultar).
  async function verifyUpserted(client, table, user, items) {
    try {
      var probe = client.from(table);
      if (!probe || typeof probe.select !== 'function') return true;
      if (table === 'user_settings' || table === 'active_timer') {
        var q = client.from(table).select('*');
        if (!q || typeof q.eq !== 'function') return true;
        var r = await q.eq('user_id', user.id);
        if (r && r.error) return false;
        return !!(r && Array.isArray(r.data) && r.data.length);
      }
      var ids = [];
      items.forEach(function (it) { var id = it.row && it.row.id; if (id && ids.indexOf(id) < 0) ids.push(id); });
      if (!ids.length) return true;
      var q2 = client.from(table).select('*');
      if (!q2 || typeof q2.eq !== 'function') return true;
      var chain = q2.eq('user_id', user.id);
      if (!chain || typeof chain.in !== 'function') return true;
      var rr = await chain.in('id', ids);
      if (rr && rr.error) return false;
      var got = {};
      ((rr && rr.data) || []).forEach(function (x) { if (x && x.id) got[x.id] = true; });
      return ids.every(function (id) { return !!got[id]; });
    } catch (e) { return false; }
  }

  function tryUpsert(client, table, rows, onConflict) {    var deadline = Date.now() + 20000;
    return new Promise(function (resolve) {
      var timer = setTimeout(function () { resolve({ error: { code: null, message: 'timeout' } }); }, 20000);
      Promise.resolve(client.from(table).upsert(rows, { onConflict: onConflict, ignoreDuplicates: false }))
        .then(function (r) { clearTimeout(timer); resolve({ error: r.error || null }); })
        .catch(function (e) { clearTimeout(timer); resolve({ error: e || { message: 'fetch' } }); });
    });
  }

  async function reconcileWorkLog23505(client, user, row, store, seen, op) {
    try {
      var r = await client.from('work_logs').select('*').eq('user_id', user.id).eq('task_id', row.task_id).eq('date', row.date).maybeSingle();
      if (r.error || !r.data) { markFailed(store, op, r.error || { message: 'sem linha remota' }); return; }
      var remote = r.data;
      var localWins = numVal(row.client_updated_at, 0) > numVal(remote.client_updated_at, 0);
      if (localWins) {
        // local vence: renomeia a linha remota para o id determinístico e aplica o conteúdo local
        var upd = await client.from('work_logs').update(Object.assign({}, row, { id: window.__merge.workLogId(row.task_id, row.date || '') })).eq('user_id', user.id).eq('id', remote.id);
        if (upd.error) { markFailed(store, op, upd.error); return; }
      }
      var winner = applyWorkLogRow(localWins ? row : remote);
      markDone(store, seen, [op]);
      seen['work_logs'] = seen['work_logs'] || {};
      delete seen['work_logs'][op.id];
      if (winner && winner.id) seen['work_logs'][winner.id] = { h: hashStr(JSON.stringify(winner)), flushed: true };
      if (typeof save === 'function') save();
    } catch (e) { markFailed(store, op, e); }
  }

  function markDone(store, seen, ops) {
    ops.forEach(function (o) {
      removeOp(store, o.table, o.id);
      if (seen[o.table] && seen[o.table][o.id]) {
        if (o.kind === 'tombstone') delete seen[o.table][o.id];
        else seen[o.table][o.id].flushed = true;
      }
    });
  }
  // v179: só remove da outbox se a entidade não foi editada novamente durante o
  // await do upsert; edições feitas em voo continuam na fila para o próximo envio.
  function markItemsDone(store, seen, items) {
    items.forEach(function (it) {
      var o = it.op;
      if (o.kind !== 'tombstone' && it.sentHash) {
        var cur = findEntity(o.table, S, o.id);
        if (cur && versionOf(o.table, S, cur) !== it.sentHash) {
          seen[o.table] = seen[o.table] || {};
          seen[o.table][o.id] = { h: versionOf(o.table, S, cur), flushed: false };
          return; // mantém na fila para reenviar a versão mais nova
        }
      }
      markDone(store, seen, [o]);
    });
  }
  function markFailed(store, op, err) {
    var o = null;
    for (var i = 0; i < store.ops.length; i++) if (store.ops[i].table === op.table && store.ops[i].id === op.id) { o = store.ops[i]; break; }
    if (!o) return;
    o.attempts = (o.attempts || 0) + 1;
    o.nextAttemptAt = Date.now() + backoffMs(o.attempts);
    o.lastError = String((err && err.message) || err || 'erro');
  }

  /* ---------------- exclusão explícita ---------------- */
  // v88: exclusão de tarefa (del/histDel) enfileira o tombstone na hora, mesmo que
  // a entidade nunca tenha sido enviada. Antes, apagar uma tarefa recém-editada
  // podia não propagar (ou propagar por ausência, sem intenção).
  function markDeleted(table, id) {
    if (!HAS_DELETED[table] || !id) return;
    var store = readJSON(OUTBOX_KEY, { seq: 0, ops: [] });
    pushOp(store, table, id, 'tombstone');
    var seen = readJSON(SEEN_KEY, null);
    if (seen && seen[table]) seen[table][id] = { h: 'DELETED', flushed: true };
    if (!writeJSON(OUTBOX_KEY, store)) return;
    if (seen) writeJSON(SEEN_KEY, seen);
    state.pending = store.ops.length;
    renderSync();
  }

  /* ---------------- propriedade da conta ---------------- */
  // Adota uma nova conta: limpa apenas metadados de sync por-conta; NÃO toca em S
  // nem na outbox. Cursores já são por-account (isolados por uid), sem necessidade de limpeza.
  function adoptAccount(newUid) {
    localStorage.setItem(OWNER_KEY, newUid);
    localStorage.removeItem(SEEN_KEY);        // força re-baseline via pull inicial (merge seguro)
    localStorage.removeItem(SETTINGS_CU_KEY); // nova conta: user_settings podem aplicar
    localStorage.removeItem(SEEDID_KEY);      // reavalia o seed para a nova conta
    localStorage.removeItem(RECONCILE_KEY);
    state.owner = newUid;
    state.hydrated = false;
    // v186: o aparelho passa a valer pela conta NOVA. O estado local era da conta
    // anterior (que continua na nuvem dela); volta ao seed para o pull inicial
    // substituir pelo remoto da conta nova, sem misturar os dois universos.
    try {
      var keepTheme = (typeof S !== 'undefined' && S && S.cfg && S.cfg.theme) || 'obsidian';
      var keepAccent = (typeof S !== 'undefined' && S && S.cfg) ? S.cfg.accentColor : null;
      if (typeof seed === 'function') S = seed();
      if (S && S.cfg) { S.cfg.theme = keepTheme; S.cfg.accentColor = keepAccent; }
      if (typeof applyTheme === 'function') applyTheme();
      if (typeof save === 'function') save();
      if (typeof render === 'function') render();
    } catch (e) {}
  }
  // Resolve o dono da fila. Retorna { owner, blocked }.
  // Regra (v186): UID diferente → adota na hora (fila da conta anterior é
  // descartada); blocked fica sempre false para os chamadores existentes.
  function resolveOwner(user) {
    var owner = localStorage.getItem(OWNER_KEY) || null;
    if (!owner) { localStorage.setItem(OWNER_KEY, user.id); state.owner = user.id; return { owner: user.id, blocked: false }; }
    if (owner === user.id) { state.owner = owner; return { owner: owner, blocked: false }; }
    var store = readJSON(OUTBOX_KEY, { seq: 0, ops: [] });
    // v186: troca de conta adota na hora, sem travar esperando ação manual. A fila
    // pendente era da conta anterior: enviá-la com o login novo poluia a conta
    // errada no servidor. Descarta só a fila (o estado local volta ao seed no
    // adoptAccount e o pull inicial traz a conta nova por inteiro).
    if (store.ops.length) { localStorage.removeItem(OUTBOX_KEY); state.pending = 0; }
    adoptAccount(user.id);
    return { owner: user.id, blocked: false };
  }
  // Destrava a sincronização para a conta atual: descarta a fila pendente da conta
  // anterior e os metadados de sync por-conta. NÃO toca em S nem nos dados remotos.
  // Só deve ser chamado após confirmação explícita do usuário.
  function clearSyncQueue() {
    localStorage.removeItem(OUTBOX_KEY);
    localStorage.removeItem(OWNER_KEY);
    localStorage.removeItem(SEEN_KEY);
    localStorage.removeItem(SETTINGS_CU_KEY);
    localStorage.removeItem(SEEDID_KEY);
    localStorage.removeItem(RECONCILE_KEY);
    state.pending = 0;
    state.owner = null;
    state.hydrated = false;
    setStatus('pending');
  }
  // Reconstroi o estado local a partir da conta autenticada: descarta o S local
  // (dados de teste/offline) e os metadados de sync, preserva autenticação/deviceId/owner,
  // e re-puxa o remoto (pull inicial com seed → substituição). NÃO altera o Supabase.
  // Roda sob o lock e faz o pull diretamente (sem depender de timer), com retry em falha.
  function resetLocalData() {
    return withLock(async function () {
      var user = authUser();
      if (!user) { setStatus('paused'); return; }
      // v97 (K22): exige cliente/online ANTES de tocar no local. Se o pull falhar,
      // desfaz tudo (S + fila + metadados) — nada de perder alteração não enviada.
      var client = await getClient();
      if (!client) { setStatus(navigator && navigator.onLine === false ? 'offline' : 'paused'); return; }
      var own = resolveOwner(user);
      if (own.blocked) { setStatus('paused-account'); return; }
      // v100: até o pull concluir, nada de push.
      state.hydrated = false;
      var prevS = (typeof S !== 'undefined') ? S : null;
      var KEYS = [OUTBOX_KEY, SEEN_KEY, SETTINGS_CU_KEY, SEEDID_KEY, CURSORS_KEY, RECONCILE_KEY];
      var prev = {};
      KEYS.forEach(function (k) { prev[k] = localStorage.getItem(k); });
      KEYS.forEach(function (k) { localStorage.removeItem(k); });
      state.pending = 0;
      var keepTheme = (typeof S !== 'undefined' && S && S.cfg && S.cfg.theme) || 'obsidian';
      var keepAccent = (typeof S !== 'undefined' && S && S.cfg) ? S.cfg.accentColor : null;
      if (typeof S !== 'undefined' && typeof seed === 'function') { try { S = seed(); } catch (e) {} }
      if (S && S.cfg) { S.cfg.theme = keepTheme; S.cfg.accentColor = keepAccent; } // preferências locais
      if (typeof applyTheme === 'function') applyTheme();
      if (typeof save === 'function') save();
      if (typeof render === 'function') render();
      state.inFlight = true;
      try { await doPull(client, user); }
      catch (e) {
        if (prevS) S = prevS;
        KEYS.forEach(function (k) {
          if (prev[k] == null) localStorage.removeItem(k); else localStorage.setItem(k, prev[k]);
        });
        state.pending = readJSON(OUTBOX_KEY, { seq: 0, ops: [] }).ops.length;
        if (typeof applyTheme === 'function') applyTheme();
        if (typeof save === 'function') save();
        if (typeof render === 'function') render();
        setStatus('error', 'Não foi possível baixar os dados; nada foi alterado');
        scheduleFlush(30000);
      }
      finally { state.inFlight = false; }
    });
  }

  // v97 (K20): depois de substituir S por importação/restauração de cópia, zera o
  // rastro de sync e regrava o baseline do estado novo. Sem isso, entidades do
  // baseline antigo que sumiram viram tombstone e apagam o remoto.
  function resetStateBaseline() {
    localStorage.removeItem(OUTBOX_KEY);
    localStorage.removeItem(SEEN_KEY);
    localStorage.removeItem(CURSORS_KEY);
    localStorage.removeItem(RECONCILE_KEY);
    if (typeof S !== 'undefined' && S) writeJSON(SEEN_KEY, buildBaseline(S));
    state.pending = 0;
    renderSync();
  }

  /* ---------------- recuperação de excluídas (v101) ----------------
     O usuário não precisa de SQL: busca no servidor as linhas com deleted_at
     recente, restaura (deleted_at=null + client_updated_at novo) e aplica local. */
  var RECOVER_TABLES = ['tasks', 'projects', 'clients', 'contacts', 'applications', 'goals', 'skills'];
  var RECOVER_LABEL = { tasks: 'Tarefa', projects: 'Projeto', clients: 'Cliente', contacts: 'Contato', applications: 'Vaga', goals: 'Meta', skills: 'Habilidade' };
  function recoverTitle(table, r) {
    if (table === 'tasks') return r.title || r.t || '(sem título)';
    if (table === 'applications') return (r.client || '') + (r.role ? ' · ' + r.role : '') || '(sem título)';
    return r.name || r.n || r.title || r.client || '(sem título)';
  }
  async function fetchDeleted(days) {
    var user = authUser();
    if (!user) throw new Error('Entre na conta');
    var client = await getClient();
    if (!client) throw new Error('Sem conexão');
    var since = new Date(Date.now() - Math.max(1, days || 30) * 86400000).toISOString();
    var out = [];
    for (var i = 0; i < RECOVER_TABLES.length; i++) {
      var table = RECOVER_TABLES[i];
      var res = await client.from(table).select('*').eq('user_id', user.id)
        .not('deleted_at', 'is', null).gte('deleted_at', since)
        .order('deleted_at', { ascending: false }).limit(200);
      if (res && res.error) throw res.error;
      (res && res.data || []).forEach(function (r) {
        out.push({ table: table, id: r.id, title: recoverTitle(table, r), deletedAt: r.deleted_at, kind: RECOVER_LABEL[table] });
      });
    }
    out.sort(function (a, b) { return String(b.deletedAt).localeCompare(String(a.deletedAt)); });
    return out.slice(0, 300);
  }
  function recoverDeleted(items) {
    return withLock(async function () {
      var user = authUser();
      if (!user) throw new Error('Entre na conta');
      var client = await getClient();
      if (!client) throw new Error('Sem conexão');
      var now = Date.now();
      var restored = [];
      for (var i = 0; i < (items || []).length; i++) {
        var it = items[i];
        if (!it || !it.table || !it.id) continue;
        var up = await client.from(it.table).update({ deleted_at: null, client_updated_at: now }).eq('user_id', user.id).eq('id', it.id);
        if (up && up.error) throw up.error;
        var rr = await client.from(it.table).select('*').eq('user_id', user.id).eq('id', it.id).limit(1);
        if (rr && rr.error) throw rr.error;
        var row = rr && rr.data && rr.data[0];
        if (row && typeof applyRemoteRow === 'function') { applyRemoteRow(it.table, row); restored.push(it); }
      }
      // seen de DELETED pendente bloquearia o pull (v92): re-baseline dos restaurados
      var seen = readJSON(SEEN_KEY, null) || buildBaseline(S);
      restored.forEach(function (it) {
        var e = findEntity(it.table, S, it.id);
        if (e) { seen[it.table] = seen[it.table] || {}; seen[it.table][it.id] = { h: versionOf(it.table, S, e), flushed: true }; }
      });
      writeJSON(SEEN_KEY, seen);
      var store = readJSON(OUTBOX_KEY, { seq: 0, ops: [] });
      restored.forEach(function (it) { removeOp(store, it.table, it.id); });
      writeJSON(OUTBOX_KEY, store);
      state.pending = store.ops.length;
      state.hydrated = false; // próximo ciclo puxa antes de qualquer envio
      if (typeof save === 'function') save();
      if (typeof render === 'function') render();
      scheduleFlush(300);
      return restored.length;
    });
  }

  async function flushOnce(force) {
    if (state.inFlight) return;
    var user = authUser();
    if (!user) { setStatus('paused'); return; }
    var client = await getClient();
    if (!client) { setStatus(navigator && navigator.onLine === false ? 'offline' : 'paused'); scheduleRetry(); return; }
    // isolamento por conta (mesma regra em push e pull)
    var own = resolveOwner(user);
    if (own.blocked) { setStatus('paused-account'); return; }
    // v100: nunca fazer push antes da hidratação remota. Um local vazio/seed não
    // pode preceder o pull; o próximo syncCycle puxa e então envia.
    if (!state.hydrated) { setStatus('pending'); scheduleFlush(1500); return; }
    state.inFlight = true;
    try {
      // v196: drena a outbox antes de encerrar o ciclo. Em modo forçado (Enviar
      // agora / API / MCP), repete enquanto houver pendência e nenhum erro; sem
      // force, só continua enquanto cada passada reduce a fila (respeita backoff).
      var prevPending = freshPending();
      for (var round = 0; round < 8; round++) {
        await doFlush(client, user, force);
        var p = freshPending();
        if (p === 0 || state.status === 'error') break;
        if (!force && p >= prevPending) break;
        prevPending = p;
      }
    }
    catch (e) { setStatus('error', String(e && e.message || e)); }
    finally { state.inFlight = false; }
  }

  /* ---------------- FASE 5: pull ---------------- */
  function numVal(v, d) { var n = Number(v); return isFinite(n) ? n : (d == null ? null : d); }
  function readCursors() { return readJSON(CURSORS_KEY, {}); }
  function writeCursors(c) { writeJSON(CURSORS_KEY, c); }
  function cursorFor(c, uid, table) { return (c[uid] && c[uid][table]) || null; }
  function setCursor(c, uid, table, v) { c[uid] = c[uid] || {}; c[uid][table] = v; }
  function cursorForQuery(cursorIso) {
    if (!cursorIso) return cursorIso;
    var ms = Date.parse(cursorIso);
    if (!isFinite(ms)) return cursorIso;
    return new Date(Math.max(0, ms - CURSOR_LOOKBACK_MS)).toISOString();
  }

  function isPristineSeed() {
    try {
      if (!S || !S._seedId) return false;
      if (!Array.isArray(S.tasks) || S.tasks.length !== 1) return false;
      if (!Array.isArray(S.projects) || S.projects.length !== 1) return false;
      if (!Array.isArray(S.goals) || S.goals.length !== 1) return false;
      if ((S.clients || []).length || (S.contacts || []).length || (S.applications || []).length || (S.workLogs || []).length) return false;
      return S.tasks[0].t === 'Bloco A: prospecção ativa' && S.projects[0].id === 'p1' && S.goals[0].id === 'g1';
    } catch (e) { return false; }
  }

  function countSeen(seen) {
    var n = 0;
    if (!seen) return 0;
    ORDER.forEach(function (t) { n += Object.keys(seen[t] || {}).length; });
    return n;
  }

  // v100 (BUG 1): local "pristine seed" + memória de sync existente = perda de
  // estado local (cache/corrupção/reload no meio). Nunca é uma exclusão: zera o
  // rastro de sync e deixa o pull hidratar do remoto. Nada remoto é apagado.
  function guardStateLoss() {
    if (typeof S === 'undefined' || !S) return false;
    if (!isPristineSeed()) return false;
    var seen = readJSON(SEEN_KEY, null);
    if (!seen || !countSeen(seen)) return false;
    localStorage.removeItem(SEEN_KEY);
    localStorage.removeItem(OUTBOX_KEY);
    localStorage.removeItem(CURSORS_KEY);
    localStorage.removeItem(SETTINGS_CU_KEY);
    state.pending = 0;
    state.hydrated = false;
    setStatus('pending');
    return true;
  }

  // v153: pomodoros são append-only e não podem sumir por LWW do settings.
  // Faz união também quando o blob remoto é "velho" (pode conter um pomodoro
  // que este aparelho ainda não viu) e sobe o contador local do dia.
  function mergePomodorosFromSettings(data) {
    if (!data || !Array.isArray(data.pomodoros)) return false;
    var before = Array.isArray(S.pomodoros) ? S.pomodoros : [];
    var merged = (window.__merge && window.__merge.mergePomodoros)
      ? window.__merge.mergePomodoros(before, data.pomodoros)
      : data.pomodoros.slice();
    var changed = merged.length !== before.length || JSON.stringify(merged) !== JSON.stringify(before);
    // v153: se o local tem pomodoro que o remoto não tem, o remoto precisa
    // recebê-lo. Sem enfileirar, o merge ficaria só neste aparelho (o seen
    // marcaria o blob mesclado como "já enviado").
    var remoteIds = {};
    data.pomodoros.forEach(function (p) { if (p && p.id != null) remoteIds[String(p.id)] = 1; });
    var localOnly = before.some(function (p) { return p && p.id != null && !remoteIds[String(p.id)]; });
    if (localOnly) {
      var store = readJSON(OUTBOX_KEY, { seq: 0, ops: [] });
      pushOp(store, 'user_settings', 'settings', 'upsert');
      writeJSON(OUTBOX_KEY, store);
      state.pending = store.ops.length;
    }
    if (changed) S.pomodoros = merged;
    try {
      if (typeof ensureFocusBank === 'function' && typeof dedupePomodoros === 'function') {
        var today = (typeof iso === 'function') ? iso(new Date()) : new Date().toISOString().slice(0, 10);
        var n = dedupePomodoros((S.pomodoros || []).filter(function (p) { return p.date === today; })).length;
        var bank = ensureFocusBank();
        if (n > (bank.count || 0)) { bank.count = n; bank.updatedAt = Date.now(); changed = true; }
      }
    } catch (e) {}
    return changed;
  }

  // v180: favoritos de Pessoas convergem por contato (LWW em orbitFavMeta).
  // Uma remoção local nunca revive por um pull atrasado de user_settings.
  function mergeOrbitFavoritesFromSettings(data) {
    if (!data || !data.cfg || typeof data.cfg !== 'object') return false;
    if (!S || !S.cfg) return false;
    var rFavs = Array.isArray(data.cfg.orbitFavorites) ? data.cfg.orbitFavorites : [];
    var rMeta = (data.cfg.orbitFavMeta && typeof data.cfg.orbitFavMeta === 'object' && !Array.isArray(data.cfg.orbitFavMeta)) ? data.cfg.orbitFavMeta : {};
    var lFavs = Array.isArray(S.cfg.orbitFavorites) ? S.cfg.orbitFavorites : [];
    var lMeta = (S.cfg.orbitFavMeta && typeof S.cfg.orbitFavMeta === 'object' && !Array.isArray(S.cfg.orbitFavMeta)) ? S.cfg.orbitFavMeta : {};
    if (!window.__merge || !window.__merge.mergeOrbitFavorites) return false;
    var res = window.__merge.mergeOrbitFavorites(lFavs, lMeta, rFavs, rMeta);
    var changed = JSON.stringify(lFavs) !== JSON.stringify(res.favorites) || JSON.stringify(lMeta) !== JSON.stringify(res.meta);
    var remoteDiffers = JSON.stringify(rFavs) !== JSON.stringify(res.favorites) || JSON.stringify(rMeta) !== JSON.stringify(res.meta);
    if (changed) {
      S.cfg.orbitFavorites = res.favorites;
      S.cfg.orbitFavMeta = res.meta;
    }
    if (remoteDiffers) {
      var store = readJSON(OUTBOX_KEY, { seq: 0, ops: [] });
      pushOp(store, 'user_settings', 'settings', 'upsert');
      writeJSON(OUTBOX_KEY, store);
      state.pending = store.ops.length;
    }
    return changed;
  }

  // v185: marcas de "limpar concluídas" convergem por tarefa (id -> ts).
  // Positivo = limpa em ts; negativo = "mostrar" desfez em |ts|. Vence o maior
  // |ts| por id, nos dois sentidos (limpar e desfazer propagam entre aparelhos).
  function mergeClearedDoneFromSettings(data) {
    if (!data || !data.clearedDone || typeof data.clearedDone !== 'object' || Array.isArray(data.clearedDone)) return false;
    if (!S) return false;
    var before = (S.clearedDone && typeof S.clearedDone === 'object' && !Array.isArray(S.clearedDone)) ? S.clearedDone : {};
    var merged = Object.assign({}, before);
    Object.keys(data.clearedDone).forEach(function (id) {
      var rv = numVal(data.clearedDone[id], 0);
      if (!Object.prototype.hasOwnProperty.call(merged, id) || Math.abs(rv) > Math.abs(numVal(merged[id], 0))) merged[id] = rv;
    });
    var changed = JSON.stringify(merged) !== JSON.stringify(before);
    var remoteDiffers = JSON.stringify(merged) !== JSON.stringify(data.clearedDone);
    if (changed) S.clearedDone = merged;
    if (remoteDiffers) {
      var store = readJSON(OUTBOX_KEY, { seq: 0, ops: [] });
      pushOp(store, 'user_settings', 'settings', 'upsert');
      writeJSON(OUTBOX_KEY, store);
      state.pending = store.ops.length;
    }
    return changed;
  }

  function applyUserSettings(row) {
    var cu = numVal(row.client_updated_at, 0);
    var last = numVal(localStorage.getItem(SETTINGS_CU_KEY), 0);
    var data = row.data || {};
    // v180: se há alteração local mais nova pendente em user_settings (ex.:
    // desmarcar favorito 100ms antes do pull), não sobrescrever S.cfg inteiro;
    // converge apenas os campos CRDT/append-only (pomodoros e favoritos).
    var store = readJSON(OUTBOX_KEY, { seq: 0, ops: [] });
    var hasPendingSettings = store.ops.some(function (o) { return o.table === 'user_settings'; });
    var localCu = numVal((typeof S !== 'undefined' && S) ? S.lastModified : 0, 0);
    /* ETAPA 1.1: xpPool é monotônico no merge (um settings velho de outro aparelho
       não zera XP ganho aqui). Só um reset explícito mais novo (cfg.xpResetAt)
       pode baixar o pool. */
    function poolFromSettings() {
      var remotePool = numVal(data.xpPool, 0);
      var remoteResetAt = numVal((data.cfg || {}).xpResetAt, 0);
      var localResetAt = numVal(S && S.cfg ? S.cfg.xpResetAt : 0, 0);
      if (remoteResetAt > localResetAt) { if (S && S.cfg) S.cfg.xpResetAt = remoteResetAt; return remotePool; }
      return Math.max(numVal(S ? S.xpPool : 0, 0), remotePool);
    }
    if ((last && cu <= last) || (hasPendingSettings && localCu >= cu)) {
      var pCh = mergePomodorosFromSettings(data);
      var fCh = mergeOrbitFavoritesFromSettings(data);
      var cCh = mergeClearedDoneFromSettings(data);
      var poolCh = false;
      if (S) { var np = poolFromSettings(); if (np !== numVal(S.xpPool, 0)) { S.xpPool = np; poolCh = true; } }
      return !!(pCh || fCh || cCh || poolCh);
    }
    var prevFavs = (S.cfg && Array.isArray(S.cfg.orbitFavorites)) ? S.cfg.orbitFavorites.slice() : [];
    var prevFavMeta = (S.cfg && S.cfg.orbitFavMeta && typeof S.cfg.orbitFavMeta === 'object') ? Object.assign({}, S.cfg.orbitFavMeta) : {};
    var cfg = Object.assign({}, data.cfg || {});
    // v100 (BUG 3): recolhimento de seções é preferência LOCAL (não vai no pull).
    var localSections = (S.cfg && S.cfg.sectionsCollapsed) || null;
    var localPalette = (S.cfg && S.cfg.themePalette !== undefined) ? S.cfg.themePalette : true;
    cfg.lastBackupAt = (S.cfg && S.cfg.lastBackupAt) || null;
    cfg.backupReminderDismissedAt = (S.cfg && S.cfg.backupReminderDismissedAt) || 0;
    // preferências visuais são LOCAIS: não sobrescrever com o valor remoto
    var localTheme = (S.cfg && S.cfg.theme) || 'obsidian';
    var localAccent = (S.cfg && S.cfg.accentColor != null) ? S.cfg.accentColor : null;
    var newPool = poolFromSettings();
    S.cfg = cfg; S.energy = data.energy || {}; S.xpPool = newPool;
    S.commands = Array.isArray(data.commands) ? data.commands : [];
    // Fase 4: S.pomodoros viaja no blob de user_settings (JSONB), sem tabela nova.
    mergePomodorosFromSettings(data);
    mergeClearedDoneFromSettings(data);
    // v180: restaura os favoritos locais antes do merge por contato para não
    // perder nenhuma remoção recente do aparelho atual.
    S.cfg.orbitFavorites = prevFavs;
    S.cfg.orbitFavMeta = prevFavMeta;
    mergeOrbitFavoritesFromSettings(data);
    S.cfg.theme = localTheme;
    S.cfg.accentColor = localAccent;
    if (localSections) S.cfg.sectionsCollapsed = localSections;
    S.cfg.themePalette = localPalette;
    localStorage.setItem(SETTINGS_CU_KEY, String(cu));
    return true;
  }

  // Aplica a sessão de timer remota (LWW por client_updated_at). Não registra minutos:
  // os minutos são gravados apenas pelo dispositivo que encerra a fase localmente.
  function applyTimerRow(row) {
    var remoteCu = numVal(row.client_updated_at, 0);
    var localTimer = (S && S.timer) || null;
    var localCu = localTimer ? numVal(localTimer.updatedAt, 0) : numVal((S && S.timerStoppedAt) || 0, 0);
    if (remoteCu <= localCu) return false; // local vence ou empate → mantém
    var had = !!localTimer;
    var next = window.__merge.fromTimer(row); // null = sem sessão
    if (!next) {
      // v98 (K25): grava o marcador da parada remota. Sem isso, o próximo pull
      // compara de novo com o timestamp antigo e reaplica save()+render() em loop.
      S.timerStoppedAt = remoteCu;
      S.timer = null;
      if (had && typeof toast === 'function') {
        toast('Sessão encerrada em outro dispositivo'); // aviso discreto, sem sair do modo foco
      }
      return true;
    }
    S.timer = next;
    return true;
  }

  function applyWorkLogRow(row) {
    var list = S.workLogs || (S.workLogs = []);
    var local = null;
    if (row.task_id) {
      local = list.find(function (l) { return l.taskId === row.task_id && l.date === (row.date || ''); }) || null;
    } else {
      local = list.find(function (l) { return l.id === row.id; }) || null;
    }
    var winner = window.__merge.mergeWorkLog(local, row);
    var changed = !local || JSON.stringify(local) !== JSON.stringify(winner);
    S.workLogs = list.filter(function (l) { return !(row.task_id && l.taskId === row.task_id && l.date === (row.date || '')) && l.id !== winner.id; });
    S.workLogs.push(winner);
    return { winner: winner, changed: changed, id: winner.id };
  }

  // Retorna { changed: bool, id: string|null, appliedHash?: string|null, needsPush?: bool } — id da entidade afetada (ou 'settings').
  function applyRemoteRow(table, row, uid) {
    if (table === 'user_settings') { return { changed: applyUserSettings(row), id: 'settings', appliedHash: null, needsPush: false }; }
    if (table === 'active_timer') { return { changed: applyTimerRow(row), id: 'timer', appliedHash: null, needsPush: false }; }
    if (table === 'work_logs') { var wl = applyWorkLogRow(row); return { changed: wl.changed, id: wl.id, appliedHash: null, needsPush: false }; }
    var key = S_KEYS[table];
    if (!key) return { changed: false, id: null, appliedHash: null, needsPush: false };
    var list = S[key];
    if (!Array.isArray(list)) return { changed: false, id: null, appliedHash: null, needsPush: false };
    var idx = -1;
    for (var i = 0; i < list.length; i++) { if (list[i].id === row.id) { idx = i; break; } }
    // v179: se houver duplicata acidental do mesmo id no array local, colapsa.
    if (idx >= 0) {
      for (var j = list.length - 1; j > idx; j--) { if (list[j].id === row.id) list.splice(j, 1); }
    }
    var local = idx >= 0 ? list[idx] : null;
    /* ETAPA 1.1: XP monotônico no merge, exceto quando a linha veio DEPOIS de um
       reset explícito (cfg.xpResetAt) — aí o zero do reset é respeitado. */
    var allowDec = (table === 'skills' && S && S.cfg && numVal(S.cfg.xpResetAt, 0) > 0 && numVal(row.client_updated_at, 0) >= numVal(S.cfg.xpResetAt, 0));
    var res = window.__merge.mergeEntity(table, local, row, allowDec ? { allowXpDecrease: true } : null);
    if (res.action === 'delete') { if (idx >= 0) { list.splice(idx, 1); return { changed: true, id: row.id, appliedHash: null, needsPush: false }; } return { changed: false, id: row.id, appliedHash: null, needsPush: false }; }
    if (res.action === 'set') {
      // v92: só conta como mudança se o conteúdo realmente mudou. Sem isso, o pull
      // re-aplicava a linha de borda (cursor gte) e disparava save()+render() em loop
      // — o contador "N pend" piscava sem parar.
      var changed = !local || JSON.stringify(local) !== JSON.stringify(res.entity);
      if (idx >= 0) list[idx] = res.entity; else list.push(res.entity);
      var appliedHash = versionOf(table, S, res.entity);
      var needsPush = false;
      if (local) {
        try {
          var remoteOnly = window.__merge.fromRow(table, row);
          if (window.__importer && window.__importer.mapOne && row.deleted_at == null) {
            var cmpUid = uid || 'cmp';
            var mMap = window.__importer.mapOne(table, res.entity, cmpUid);
            var rMap = window.__importer.mapOne(table, remoteOnly, cmpUid);
            if (mMap && rMap) needsPush = canonicalJson(mMap) !== canonicalJson(rMap);
            else needsPush = canonicalJson(res.entity) !== canonicalJson(remoteOnly);
          } else {
            needsPush = canonicalJson(res.entity) !== canonicalJson(remoteOnly);
          }
        } catch (e) { needsPush = false; }
      }
      return { changed: changed, id: row.id, appliedHash: appliedHash, needsPush: needsPush };
    }
    return { changed: false, id: row.id, appliedHash: local ? versionOf(table, S, local) : null, needsPush: !!local };
  }

  function fetchRows(client, user, table, cursor, offset) {
    // v89: só ordena por `id` nas tabelas que têm essa coluna — user_settings e
    // active_timer são singleton por user_id e o PostgREST rejeitava a ordenação
    // ("column user_settings.id does not exist"), derrubando o pull inteiro.
    var hasId = (table !== 'user_settings' && table !== 'active_timer');
    var q = client.from(table).select('*').eq('user_id', user.id).order('updated_at', { ascending: true });
    if (hasId) q = q.order('id', { ascending: true });
    q = q.limit(500);
    if (cursor) q = q.gte('updated_at', cursor);
    if (offset) q = q.range(offset, offset + 499);
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { reject({ message: 'timeout no pull de ' + table }); }, 20000);
      Promise.resolve(q).then(function (r) {
        clearTimeout(timer);
        if (r.error) reject(r.error); else resolve(r.data || []);
      }).catch(function (e) { clearTimeout(timer); reject(e); });
    });
  }

  // v103: resíduo do seed após o pull (cache limpo → seed + remoto mesclado).
  // Remove a tarefa de exemplo e os objetos p1/g1 SÓ quando o estado se identifica
  // como seed e já existe conteúdo real. Não gera tombstone (não apaga no servidor).
  function cleanupSeedLeftovers() {
    try {
      if (!S || !S._seedId) return false;
      var isSeedTask = function (t) { return t && t.t === 'Bloco A: prospecção ativa' && t.proj === 'p1' && t.est === 45 && t.pr === 0 && t.section === 'work' && t.type === 'comunicacao'; };
      var real = (S.tasks || []).filter(function (t) { return !isSeedTask(t); });
      if (!real.length) return false;
      var removed = false;
      S.tasks = (S.tasks || []).filter(function (t) { if (isSeedTask(t)) { removed = true; return false; } return true; });
      if (S.projects) { var bp = S.projects.length; S.projects = S.projects.filter(function (p) { return !(p.id === 'p1' && p.n === 'Prospecção internacional'); }); if (S.projects.length !== bp) removed = true; }
      if (S.goals) { var bg = S.goals.length; S.goals = S.goals.filter(function (g) { return g.id !== 'g1'; }); if (S.goals.length !== bg) removed = true; }
      if (removed) { delete S._seedId; localStorage.removeItem(SEEDID_KEY); }
      return removed;
    } catch (e) { return false; }
  }

  async function doPull(client, user, opts) {
    if (typeof S === 'undefined' || !S) return;
    var wasHydrated = state.hydrated;
    var seen = readJSON(SEEN_KEY, null);
    var store = readJSON(OUTBOX_KEY, { seq: 0, ops: [] });
    var changedList = [];
    var pushBackList = [];

    if (seen === null) {
      // primeira ativação: só com a outbox vazia (flush prévio ok)
      if (store.ops.length) { setStatus('pending'); return; }
      var pristine = isPristineSeed();
      var remoteIdsByTable = {};
      var initCursors = readCursors();
      for (var ti = 0; ti < ORDER.length; ti++) {
        var table = ORDER[ti];
        // v186: pagina por offset até esgotar (antes o teto de 500 linhas por
        // tabela truncava silenciosamente contas maiores no aparelho novo).
        var rows = [];
        for (var off0 = 0; ; off0 += 500) {
          var pg0 = await fetchRows(client, user, table, null, off0);
          rows = rows.concat(pg0);
          if (pg0.length < 500) break;
        }
        if (rows.length) {
          var lastInit = rows[rows.length - 1].updated_at;
          if (lastInit) setCursor(initCursors, user.id, table, lastInit);
        }
        if (table === 'user_settings') { if (rows.length) applyUserSettings(rows[0]); continue; }
        if (table === 'active_timer') { if (rows.length) applyTimerRow(rows[0]); continue; }
        var key = S_KEYS[table];
        if (!key) continue;
        // v97 (K21): o caminho pristine ignora tombstones e os descarta (antes uma
        // linha excluída virava tarefa viva e podia ser "des-excluída" ao editar).
        if (pristine) { S[key] = rows.filter(function (r) { return r.deleted_at == null; }).map(function (r) { return window.__merge.fromRow(table, r); }); }
        else {
          var rSet = {};
          rows.forEach(function (r) {
            rSet[r.id] = 1;
            var x = applyRemoteRow(table, r, user.id);
            if (x.changed) changedList.push({ table: table, id: x.id, appliedHash: x.appliedHash, needsPush: !!x.needsPush });
            if (x.needsPush) pushBackList.push({ table: table, id: x.id });
          });
          remoteIdsByTable[table] = rSet;
        }
      }
      if (cleanupSeedLeftovers() && typeof toast === 'function') toast('Tarefa de exemplo removida');
      if (typeof save === 'function') save({ silentSync: true });
      var baseline = buildBaseline(S);
      // v203 (K18): dados locais criados antes do primeiro login e ausentes no
      // Supabase não podem ser marcados como já sincronizados — enfileira upsert.
      var k18Queued = 0;
      if (!pristine) {
        var nowStore = readJSON(OUTBOX_KEY, { seq: 0, ops: [] });
        Object.keys(remoteIdsByTable).forEach(function (tb) {
          var sk = S_KEYS[tb];
          if (!sk || !Array.isArray(S[sk])) return;
          var rIds = remoteIdsByTable[tb];
          S[sk].forEach(function (ent) {
            if (!ent || !ent.id || ent.deletedAt || rIds[ent.id]) return;
            pushOp(nowStore, tb, ent.id, 'upsert');
            k18Queued++;
            baseline[tb] = baseline[tb] || {};
            baseline[tb][ent.id] = { h: versionOf(tb, S, ent), flushed: false };
          });
        });
        pushBackList.forEach(function (pb) {
          if (baseline[pb.table] && baseline[pb.table][pb.id] && baseline[pb.table][pb.id].h === 'DELETED') return;
          pushOp(nowStore, pb.table, pb.id, 'upsert');
          k18Queued++;
          var sk2 = S_KEYS[pb.table];
          var curEnt = sk2 && findEntity(pb.table, S, pb.id);
          if (curEnt) {
            baseline[pb.table] = baseline[pb.table] || {};
            baseline[pb.table][pb.id] = { h: versionOf(pb.table, S, curEnt), flushed: false };
          }
        });
        if (k18Queued > 0) writeJSON(OUTBOX_KEY, nowStore);
      }
      writeJSON(SEEN_KEY, baseline);
      writeCursors(initCursors);
      localStorage.setItem(RECONCILE_KEY, String(Date.now()));
      if (S._seedId) localStorage.setItem(SEEDID_KEY, S._seedId);
      state.pending = readJSON(OUTBOX_KEY, { seq: 0, ops: [] }).ops.length;
      if (typeof reconcileTimerTask === 'function') reconcileTimerTask();
      if (typeof applyTheme === 'function') applyTheme();
      if (typeof window !== 'undefined' && typeof window.requestSyncRender === 'function') window.requestSyncRender();
      else if (typeof render === 'function') render();
      state.lastPullAt = Date.now();
      state.hydrated = true;
      if (!wasHydrated && typeof ensureAllRecurringHorizon === 'function') {
        try {
          if (ensureAllRecurringHorizon() > 0) {
            if (typeof save === 'function') save();
            if (typeof window !== 'undefined' && typeof window.requestSyncRender === 'function') window.requestSyncRender();
          }
        } catch (e) {}
      }
      renderSync();
      if (k18Queued > 0) scheduleFlush(200);
      return;
    }

    // incremental por tabela, cursor com lookback de 60s e reconciliação periódica de tasks
    var cursors = readCursors();
    var lastRec = numVal(localStorage.getItem(RECONCILE_KEY), 0);
    var shouldReconcileTasks = !!(opts && opts.reconcileTasks) || !lastRec || (Date.now() - lastRec) >= FULL_RECONCILE_INTERVAL_MS;
    for (var t2 = 0; t2 < ORDER.length; t2++) {
      var tb = ORDER[t2];
      var cursor = cursorFor(cursors, user.id, tb);
      var queryCursor = (tb === 'tasks' && shouldReconcileTasks) ? null : cursorForQuery(cursor);
      var maxUpd = cursor;
      // v186: pagina por offset dentro do filtro do cursor (antes, avançar o
      // cursor para o updated_at da última linha da página perdia as linhas
      // restantes com o mesmo updated_at quando a página enchia).
      for (var off2 = 0; ; off2 += 500) {
        var page = await fetchRows(client, user, tb, queryCursor, off2);
        if (!page.length) break;
        for (var pi = 0; pi < page.length; pi++) {
          var r = page[pi];
          // v92: tombstone local pendente não pode ser "ressuscitado" por um pull que
          // rodou antes do flush (o servidor ainda tem a linha viva).
          if (seen && seen[tb] && seen[tb][r.id] && seen[tb][r.id].h === 'DELETED') continue;
          var x = applyRemoteRow(tb, r, user.id);
          if (x.changed) changedList.push({ table: tb, id: x.id, appliedHash: x.appliedHash, needsPush: !!x.needsPush });
          if (x.needsPush) pushBackList.push({ table: tb, id: x.id });
        }
        var last = page[page.length - 1].updated_at;
        if (last && (!maxUpd || last > maxUpd)) maxUpd = last;
        if (page.length < 500) break;
      }
      if (maxUpd) setCursor(cursors, user.id, tb, maxUpd);
    }

    var seenNow = readJSON(SEEN_KEY, null) || {};
    var seenChanged = false;
    var queuedPushBack = 0;
    if (changedList.length) {
      if (typeof save === 'function' && !save({ silentSync: true })) return; // não avança cursor se falhou a gravação
      // v210: só marca flushed:true quando a entidade atual ainda bate com o appliedHash
      // aplicado no loop; se o usuário editou/concluiu durante um await posterior ou se
      // o merge manteve dados locais (needsPush), mantém flushed:false e enfileira upsert.
      changedList.forEach(function (ch) {
        seenChanged = true;
        if (ch.table === 'user_settings') {
          seenNow.user_settings = seenNow.user_settings || {};
          seenNow.user_settings.settings = { h: hashStr(JSON.stringify(window.__importer.settingsPayload(S))), flushed: true };
          return;
        }
        if (ch.table === 'active_timer') {
          seenNow.active_timer = seenNow.active_timer || {};
          seenNow.active_timer.timer = { h: versionOf('active_timer', S, S), flushed: true };
          return;
        }
        seenNow[ch.table] = seenNow[ch.table] || {};
        if (seenNow[ch.table][ch.id] && seenNow[ch.table][ch.id].h === 'DELETED') return;
        var key = S_KEYS[ch.table];
        var e = null;
        if (key) { var arr = S[key] || []; for (var i = 0; i < arr.length; i++) if (arr[i].id === ch.id) { e = arr[i]; break; } }
        if (!e) { delete seenNow[ch.table][ch.id]; return; }
        var curHash = versionOf(ch.table, S, e);
        if (!ch.needsPush && ch.appliedHash && curHash === ch.appliedHash) {
          seenNow[ch.table][ch.id] = { h: curHash, flushed: true };
        } else {
          seenNow[ch.table][ch.id] = { h: curHash, flushed: false };
          pushBackList.push({ table: ch.table, id: ch.id });
        }
      });
    }
    if (pushBackList.length) {
      var pbSeen = {};
      var outStore = readJSON(OUTBOX_KEY, { seq: 0, ops: [] });
      pushBackList.forEach(function (pb) {
        var pk = pb.table + '|' + pb.id;
        if (pbSeen[pk]) return;
        pbSeen[pk] = 1;
        if (seenNow[pb.table] && seenNow[pb.table][pb.id] && seenNow[pb.table][pb.id].h === 'DELETED') return;
        var ent = findEntity(pb.table, S, pb.id);
        if (!ent) return;
        pushOp(outStore, pb.table, pb.id, 'upsert');
        seenNow[pb.table] = seenNow[pb.table] || {};
        seenNow[pb.table][pb.id] = { h: versionOf(pb.table, S, ent), flushed: false };
        queuedPushBack++;
        seenChanged = true;
      });
      if (queuedPushBack > 0) writeJSON(OUTBOX_KEY, outStore);
    }
    if (seenChanged) writeJSON(SEEN_KEY, seenNow);
    if (changedList.length) {
      if (typeof applyTheme === 'function') applyTheme();
      if (typeof window !== 'undefined' && typeof window.requestSyncRender === 'function') window.requestSyncRender();
      else if (typeof render === 'function') render();
      // v97/v179: se o pull mudou (ou apagou) a tarefa em foco, o overlay reflete
      // respeitando edição ativa de subtarefa.
      try {
        if (typeof window !== 'undefined' && typeof window.requestFocusSyncRender === 'function') window.requestFocusSyncRender();
        else if (typeof renderFocus === 'function' && typeof focusTaskId !== 'undefined' && focusTaskId && document.getElementById('focusOverlay')) renderFocus();
      } catch (e) {}
    }
    writeCursors(cursors);
    if (shouldReconcileTasks) localStorage.setItem(RECONCILE_KEY, String(Date.now()));
    state.pending = readJSON(OUTBOX_KEY, { seq: 0, ops: [] }).ops.length;
    if (typeof reconcileTimerTask === 'function') reconcileTimerTask();
    state.lastPullAt = Date.now();
    state.hydrated = true;
    if (!wasHydrated && typeof ensureAllRecurringHorizon === 'function') {
      try {
        if (ensureAllRecurringHorizon() > 0) {
          if (typeof save === 'function') save();
          if (typeof window !== 'undefined' && typeof window.requestSyncRender === 'function') window.requestSyncRender();
        }
      } catch (e) {}
    }
    if (cleanupSeedLeftovers()) {
      if (typeof save === 'function') save({ silentSync: true });
      if (typeof window !== 'undefined' && typeof window.requestSyncRender === 'function') window.requestSyncRender();
      else if (typeof render === 'function') render();
      if (typeof toast === 'function') toast('Tarefa de exemplo removida');
    }
    renderSync();
    if (queuedPushBack > 0) scheduleFlush(200);
  }

  async function pullOnce(opts) {
    if (state.inFlight) return true;
    var user = authUser();
    if (!user) { setStatus('paused'); return true; }
    var client = await getClient();
    if (!client) { setStatus(navigator && navigator.onLine === false ? 'offline' : 'paused'); scheduleFlush(30000); return false; }
    var own = resolveOwner(user);
    if (own.blocked) { setStatus('paused-account'); return true; }
    state.inFlight = true;
    try { await doPull(client, user, opts); return true; }
    catch (e) { setStatus('error', String(e && e.message || e)); scheduleFlush(30000); return false; }
    finally { state.inFlight = false; }
  }

  // v179: sempre materializa pendências locais na outbox antes de puxar/enviar,
  // eliminando a corrida entre scheduleEnqueue (80ms) e online/visibility (50–100ms).
  async function syncCycle(force) {
    if (state.enqTimer) { clearTimeout(state.enqTimer); state.enqTimer = null; }
    if (!guardStateLoss() && readJSON(SEEN_KEY, null) !== null) enqueueAll();
    var ok = await pullOnce({ reconcileTasks: !!force });
    if (ok) await flushOnce(force);
  }

  function forceFullSync() {
    return withLock(function () {
      var store = readJSON(OUTBOX_KEY, { seq: 0, ops: [] });
      // limpa a fila e reenfileira tudo como baseline a ser enviado
      store.ops = [];
      writeJSON(OUTBOX_KEY, store);
      // v88: `seen` VAZIO (não null) → enqueueAll enfileira todas as entidades.
      // Com null, o enqueueAll fazia o baseline e o botão não enviava nada.
      writeJSON(SEEN_KEY, {});
      return enqueueAll();
    }).then(function () { scheduleFlush(100); });
  }

  /* ---------------- agendamento e UI ---------------- */
  function scheduleEnqueue() { if (state.enqTimer) return; state.enqTimer = setTimeout(function () { state.enqTimer = null; withLock(enqueueAll); }, 80); }
  function scheduleFlush(ms) {
    var delay = (ms == null ? 600 : ms);
    var target = Date.now() + delay;
    // Se já há um flush agendado para antes, mantém (debounce).
    if (state.flushTimer && state.flushAt && state.flushAt <= target) return;
    if (state.flushTimer) clearTimeout(state.flushTimer);
    state.flushAt = target;
    state.flushTimer = setTimeout(function () { state.flushTimer = null; state.flushAt = null; withLock(syncCycle); }, delay);
  }
  function flushOnHide() {
    try {
      if (state.enqTimer) { clearTimeout(state.enqTimer); state.enqTimer = null; }
      if (!guardStateLoss() && readJSON(SEEN_KEY, null) !== null) enqueueAll();
      if (freshPending() > 0) withLock(function () { return flushOnce(false); });
    } catch (e) {}
  }
  function scheduleRetry() {
    var store = readJSON(OUTBOX_KEY, { seq: 0, ops: [] });
    var earliest = null;
    store.ops.forEach(function (o) { if (o.nextAttemptAt && (earliest === null || o.nextAttemptAt < earliest)) earliest = o.nextAttemptAt; });
    if (!earliest) return; // nada em backoff: não deixa um polling pendente
    scheduleFlush(Math.max(5000, Math.min(earliest - Date.now(), 30000)));
  }

  function setStatus(status, error) {
    state.status = status;
    state.lastError = error || null;
    // v91: marcador do header só aparece para erro PERSISTENTE (ver pillMarker).
    if (status === 'error') { if (state.errorSince == null) state.errorSince = Date.now(); }
    else state.errorSince = null;
    renderSync();
  }

  // v91/v92: política do marcador remoto do #syncPill. Devolve 'error' | 'paused' | null.
  // - erro só com ALTERAÇÃO PENDENTE e depois de persistir ~30s (falha transitória de
  //   pull sem fila não acende nada);
  // - conta pausada (ação necessária) aparece na hora;
  // - pending/sending/synced/offline e pulls normais NUNCA acendem.
  var ERROR_MARKER_DELAY_MS = 30000;
  function pillMarker(status, hasUser, errorSince, pending, now) {
    if (hasUser === false) return null;
    if (status === 'paused-account') return 'paused';
    var p = (typeof pending === 'number' && isFinite(pending)) ? pending : 0;
    var t = (now == null) ? Date.now() : now;
    if (status === 'error' && p > 0 && errorSince && (t - errorSince) >= ERROR_MARKER_DELAY_MS) return 'error';
    return null;
  }

  function pad2(n) { return ('0' + n).slice(-2); }

  // Data/hora absoluta. Não usa timer: é recalculada quando o painel renderiza
  // (abertura da Config, mudança de estado ou evento de rede).
  function formatStamp(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    var now = new Date();
    var hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) {
      return 'hoje às ' + hm;
    }
    var yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (d.getFullYear() === yesterday.getFullYear() && d.getMonth() === yesterday.getMonth() && d.getDate() === yesterday.getDate()) {
      return 'ontem às ' + hm;
    }
    var date = pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1);
    if (d.getFullYear() !== now.getFullYear()) date += '/' + d.getFullYear();
    return date + ' às ' + hm;
  }

  var VISUAL_STATES = { synced: 1, pending: 1, sending: 1, error: 1, paused: 1, 'paused-account': 1, offline: 1 };
  function statusVisual(status, pending) {
    if (VISUAL_STATES[status]) return status;
    return pending > 0 ? 'pending' : 'synced';
  }

  /* ETAPA 1: estados explícitos (texto, nunca só cor) + último sync + retry. */
  var STATE_LABELS = { synced: 'sincronizado', sending: 'enviando', pending: 'pendente', error: 'erro', offline: 'offline', idle: 'pendente', paused: 'pendente', 'paused-account': 'pendente' };
  function nextRetryAt() {
    try {
      var store = readJSON(OUTBOX_KEY, { ops: [] });
      var best = null;
      (store.ops || []).forEach(function (o) { if (o.nextAttemptAt && (!best || o.nextAttemptAt < best)) best = o.nextAttemptAt; });
      return best;
    } catch (e) { return null; }
  }
  /* ETAPA 1.1: a contagem exibida vem SEMPRE da outbox (fonte da verdade),
     nunca de state.pending memorizado — era a divergência entre painel, pill e banner. */
  function freshPending() {
    try { var s = readJSON(OUTBOX_KEY, { ops: [] }); return (s && Array.isArray(s.ops)) ? s.ops.length : state.pending; }
    catch (e) { return state.pending; }
  }
  /* v197: contador único exibido em todos os painéis (sync, Agente, Backup).
     Fonte da verdade = outbox; enquanto o save local aguarda o enqueue (80ms),
     conta 1 alteração local para nunca mostrar "0 pendente" com estado pendente. */
  function pendingCount() {
    var p = freshPending();
    return p + (state.localDirty && p === 0 ? 1 : 0);
  }
  /* Estado único e honesto: nunca diz "sincronizado" se há outbox pendente
     ou alteração local aguardando entrar na fila. Painel, banner, header e
     modo agente leem daqui. */
  function derivedStatus() {
    var user = authUser();
    if (!user) return 'paused';
    var raw = state.status;
    if (raw === 'error' || raw === 'paused-account' || raw === 'offline' || raw === 'sending' || raw === 'paused') return raw;
    if (pendingCount() > 0) return 'pending';
    if (raw === 'synced' || raw === 'idle' || raw === 'pending') return 'synced';
    return raw;
  }
  function statusSnapshot() {
    var lastSyncAt = Math.max(state.lastFlushAt || 0, state.lastPullAt || 0) || null;
    var st = derivedStatus();
    var p = pendingCount();
    return {
      status: st,
      rawStatus: state.status,
      stateLabel: STATE_LABELS[st] || 'pendente',
      pending: p,
      localDirty: !!state.localDirty,
      synced: !!(authUser() && st === 'synced' && p === 0 && !state.localDirty),
      lastError: state.lastError,
      errorSince: state.errorSince,
      lastFlushAt: state.lastFlushAt,
      lastPullAt: state.lastPullAt,
      lastConfirmedAt: state.lastConfirmedAt || state.lastFlushAt || null,
      lastSyncAt: lastSyncAt,
      nextRetryAt: nextRetryAt(),
      owner: state.owner,
      deviceId: state.deviceId,
      inFlight: state.inFlight,
      hasUser: !!authUser()
    };
  }

  // Evento apenas de leitura para o header; não altera outbox/pull/flush.
  function emitStatus() {
    if (typeof window === 'undefined' || !window.dispatchEvent) return;
    var detail = statusSnapshot();
    try {
      var ev;
      if (typeof CustomEvent === 'function') {
        ev = new CustomEvent('atelier:sync-status', { detail: detail });
      } else if (typeof Event === 'function') {
        ev = new Event('atelier:sync-status');
        ev.detail = detail;
      } else {
        return;
      }
      window.dispatchEvent(ev);
    } catch (e) {}
  }

  // O header mantém apenas o #syncPill (gravação local). O estado detalhado
  // da sincronização remota vive na seção "Sincronização" da aba Config.
  function renderSync() {
    // Emite antes do return: o painel pode não existir, mas o header precisa
    // limpar/atualizar o marcador remoto mesmo fora da aba Config.
    emitStatus();
    var el = document.getElementById('syncStatusPanel');
    if (el) el.innerHTML = statusHTML();
    // v197: Agente e Backup leem o mesmo snapshot e atualizam junto com o painel.
    try { if (typeof window !== 'undefined' && typeof window.refreshSyncSurfaces === 'function') window.refreshSyncSurfaces(); } catch (e) {}
  }

  function statusHTML() {
    var user = authUser();
    var pRaw = freshPending();
    var p = pendingCount();
    if (!user) return '<div class="msg">Entre na Conta para sincronizar as alterações locais.</div>';
    var st = derivedStatus();
    // Erros/pausas continuam visíveis mesmo offline; o offline vence apenas
    // estados neutros (idle/synced/pending).
    var priority = { sending: 1, error: 2, 'paused-account': 3, paused: 4 };
    if (!priority[st] && navigator && navigator.onLine === false) st = 'offline';
    var visual = statusVisual(st, p);
    function escHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
    var label = {
      synced: 'Sincronizado — nenhuma alteração pendente.',
      pending: 'Pendente — ' + p + ' alteração(ões) ' + (pRaw ? 'na fila.' : 'aguardando envio.'),
      sending: 'Enviando…',
      paused: 'Pendente — sincronização pausada (sem conta).',
      'paused-account': 'Pendente — sincronização pausada: há operações de outra conta. Ação necessária abaixo.',
      error: 'Erro ao sincronizar' + (state.lastError ? ': ' + escHtml(state.lastError) : '.') + (p > 0 ? ' ' + p + ' alteração(ões) na fila.' : '') + ' Seus dados locais continuam salvos neste aparelho.',
      offline: 'Offline — sem conexão. As alterações ficam na fila.'
    }[st] || (p > 0 ? 'Pendente — ' + p + ' alteração(ões) na fila.' : 'Sincronizado — nenhuma alteração pendente.');
    var unlock = (st === 'paused-account')
      ? '<div class="acts" style="margin-top:6px"><button data-a="syncClearQueue">Descartar fila pendente e usar esta conta</button></div>' +
        '<div class="msg">Apaga apenas a fila pendente da conta anterior; seus dados locais e os dados do Supabase não são alterados.</div>'
      : '';
    var stampFlush = formatStamp(state.lastFlushAt);
    var stampPull = formatStamp(state.lastPullAt);
    var lastSyncAt = Math.max(state.lastFlushAt || 0, state.lastPullAt || 0);
    var stampSync = formatStamp(lastSyncAt || null);
    var stamps = '';
    if (stampSync) stamps += '<span class="sync-last" data-testid="sync-last">Última sincronização: ' + stampSync + '</span>';
    if (stampFlush) stamps += '<span class="sync-last">Último envio: ' + stampFlush + '</span>';
    if (stampPull) stamps += '<span class="sync-last">Último pull: ' + stampPull + '</span>';
    var retryAt = nextRetryAt();
    var retryInfo = (retryAt && retryAt > Date.now() && (st === 'error' || st === 'pending'))
      ? '<div class="msg" data-testid="sync-next-retry">Próxima tentativa automática: ' + formatStamp(retryAt) + '. Você também pode tentar agora.</div>' : '';
    var retryBtn = (st === 'error') ? '<button data-a="syncFlushNow" data-testid="sync-retry">Tentar agora</button>' : '';
    var isErr = st === 'error';
    return '<div class="sync-status" data-state="' + visual + '" data-sync-state="' + (STATE_LABELS[st] || 'pendente') + '" data-testid="sync-status"' + (isErr ? ' data-error="true"' : '') + ' role="' + (isErr ? 'alert' : 'status') + '" aria-live="' + (isErr ? 'assertive' : 'polite') + '">' +
        '<span class="sync-status-dot" aria-hidden="true"></span>' +
        '<span class="sync-status-text" data-testid="' + (isErr ? 'sync-error' : 'sync-status-text') + '">' + label + '</span>' +
      '</div>' +
      (stamps ? '<div class="sync-last-row">' + stamps + '</div>' : '') +
      retryInfo +
      unlock +
      '<div class="acts" style="margin-top:6px">' + retryBtn + '<button data-a="syncFlushNow" data-testid="sync-flush-now">Enviar agora</button><button data-a="syncForceFull" data-testid="sync-force-full">Reenviar tudo</button><button data-a="syncResetLocal" data-testid="sync-reset-local">Restaurar dados da conta</button><button data-a="recoverOpen" data-testid="sync-recover">Recuperar excluídas</button><button data-a="dupesOpen" data-testid="sync-dupes">Verificar duplicadas</button></div>';
  }

  function onSave() {
    // Marca pendente na hora: o save local já aconteceu, mesmo antes do
    // enqueueAll (debounce de 80ms). Nunca mostra "sincronizado" nesse intervalo.
    state.localDirty = true;
    if (state.status === 'synced' || state.status === 'idle') state.status = 'pending';
    renderSync();
    scheduleEnqueue();
    scheduleFlush();
  }
  function onAuth() { scheduleFlush(100); }

  /* ---------------- init ---------------- */
  function init() {
    var dev = localStorage.getItem(DEVICE_KEY);
    if (!dev) { dev = 'dev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); localStorage.setItem(DEVICE_KEY, dev); }
    state.deviceId = dev;
    state.owner = localStorage.getItem(OWNER_KEY) || null;
    // v100 (BUG 1): se o local é o seed mas já houve sync, NÃO enfileirar nada —
    // trata como perda de estado e deixa o pull hidratar.
    guardStateLoss();
    // adota baseline e enfileira o que for necessário (sem rede)
    withLock(enqueueAll);
    scheduleFlush(800);
    // v186: sincronização automática contínua enquanto o app está aberto e
    // visível (antes só puxava ao abrir/voltar ao foco ou ao salvar). Sem
    // login ou offline, não faz nada.
    if (!state.autoTimer && typeof setInterval === 'function') {
      state.autoTimer = setInterval(function () {
        if (typeof document !== 'undefined' && document.hidden) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (!authUser()) return;
        scheduleFlush(150);
      }, 60000);
      if (state.autoTimer && typeof state.autoTimer === 'object' && state.autoTimer.unref) state.autoTimer.unref();
    }
    emitStatus();
  }

  window.__sync = {
    onSave: onSave,
    onAuth: onAuth,
    flushNow: function () { return withLock(flushOnce); },
    syncNow: function () { return withLock(function () { return syncCycle(true); }); },
    markDeleted: markDeleted,
    resetStateBaseline: resetStateBaseline,
    fetchDeleted: fetchDeleted,
    recoverDeleted: recoverDeleted,
    clearSyncQueue: clearSyncQueue,
    resetLocalData: resetLocalData,
    forceFullSync: forceFullSync,
    getState: statusSnapshot,
    statusHTML: statusHTML,
    pillMarker: pillMarker,
    _test: {
      enqueueAll: enqueueAll, doFlush: doFlush, hashStr: hashStr, isoMs: isoMs,
      guardStateLoss: guardStateLoss, state: state, fetchDeleted: fetchDeleted, recoverDeleted: recoverDeleted, cleanupSeedLeftovers: cleanupSeedLeftovers,
      buildBaseline: buildBaseline, readJSON: readJSON, writeJSON: writeJSON,
      OUTBOX_KEY: OUTBOX_KEY, SEEN_KEY: SEEN_KEY, DEVICE_KEY: DEVICE_KEY, OWNER_KEY: OWNER_KEY,
      CURSORS_KEY: CURSORS_KEY, SEEDID_KEY: SEEDID_KEY, SETTINGS_CU_KEY: SETTINGS_CU_KEY, RECONCILE_KEY: RECONCILE_KEY,
      CURSOR_LOOKBACK_MS: CURSOR_LOOKBACK_MS, FULL_RECONCILE_INTERVAL_MS: FULL_RECONCILE_INTERVAL_MS,
      ORDER: ORDER, HAS_DELETED: HAS_DELETED, S_KEYS: S_KEYS,
      setStatus: setStatus, pillMarker: pillMarker, ERROR_MARKER_DELAY_MS: ERROR_MARKER_DELAY_MS,
      scheduleFlush: scheduleFlush, scheduleRetry: scheduleRetry, flushOnHide: flushOnHide, cursorForQuery: cursorForQuery,
      pullOnce: pullOnce, doPull: doPull, syncCycle: syncCycle, applyRemoteRow: applyRemoteRow, applyTimerRow: applyTimerRow, isPristineSeed: isPristineSeed,
      versionOf: versionOf, rowFor: rowFor, markDeleted: markDeleted, fetchRows: fetchRows, resetStateBaseline: resetStateBaseline,
      fetchRemoteVersions: fetchRemoteVersions, REMOTE_VERSION_CHUNK: REMOTE_VERSION_CHUNK,
      resolveOwner: resolveOwner, adoptAccount: adoptAccount, clearSyncQueue: clearSyncQueue, resetLocalData: resetLocalData,
      STATE_LABELS: STATE_LABELS, nextRetryAt: nextRetryAt, formatStamp: formatStamp, freshPending: freshPending, pendingCount: pendingCount, renderSync: renderSync
    }
  };
  window.syncFlushNow = function () { return window.__sync.syncNow(); };
  window.syncClearQueue = function () {
    if (confirm('Descartar a fila de sincronização pendente e usar a conta atual? Os dados locais NÃO são apagados.')) {
      window.__sync.clearSyncQueue();
      window.__sync.syncNow();
    }
  };
  window.syncResetLocal = function () {
    if (confirm('Apagar TODOS os dados locais deste dispositivo e baixar novamente da conta Supabase?\n\nIsso NÃO altera os dados do Supabase. Dados locais de teste serão perdidos.')) {
      window.__sync.resetLocalData();
    }
  };
  window.syncForceFull = function () { if (confirm('Reenviar todo o estado local para a conta?')) window.__sync.forceFullSync(); };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('online', function () { scheduleFlush(50); renderSync(); });
    window.addEventListener('offline', function () { setStatus('offline'); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) flushOnHide();
      else scheduleFlush(100);
    });
    window.addEventListener('pagehide', flushOnHide);
    window.addEventListener('pageshow', function (ev) { if (ev && ev.persisted) scheduleFlush(100); });
  }
})();

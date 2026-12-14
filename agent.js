// =========================================================
// AGENT.JS - ETAPA 2: modo agente (leitura + escrita auditavel)
// window.ATELIER_AGENT.execute(...) / .list(...) / .historySummary(...)
// Contrato: docs/AGENT-MODE.md
// Escrita aprovada pelo dono (2026-12-11): operationId idempotente,
// auditoria antes/depois, desfazer; delecao sempre em 2 fases.
// Seguranca: sessao do usuario via __auth; sem login =
// unauthenticated. Nenhum token exposto. Sem service_role.
// =========================================================
(function () {
  'use strict';
  var VERSION = 1;
  var MAX_ITEMS_DEFAULT = 200;
  var MAX_ITEMS_CAP = 500;
  var RATE_LIMIT_PER_MIN = 60;
  var callLog = [];

  function nowIso() { return new Date().toISOString(); }
  function err(code, message, extra) {
    var e = { code: code, message: message };
    if (extra) Object.assign(e, extra);
    return { ok: false, error: e, mode: 'agent', at: nowIso() };
  }
  function ok(op, data) {
    return { ok: true, op: op, mode: 'agent', version: VERSION, at: nowIso(), data: data };
  }
  function authUser() {
    try {
      var w = (typeof window !== 'undefined') ? window : null;
      if (w && w.__auth && typeof w.__auth.getState === 'function') {
        var st = w.__auth.getState();
        if (st && st.configured === false) return undefined;
        return (st && st.user) ? st.user : null;
      }
    } catch (e) { /* sem auth */ }
    return undefined; // ausente (harness) - em producao auth.js sempre carrega
  }
  function requireAuth() {
    if (authUser() === null) return err('unauthenticated', 'Modo agente exige usuario logado. Faca login no app e tente de novo.');
    return null;
  }
  function rateLimited() {
    var t = Date.now(), cutoff = t - 60000;
    callLog = callLog.filter(function (x) { return x > cutoff; });
    if (callLog.length >= RATE_LIMIT_PER_MIN) return true;
    callLog.push(t);
    return false;
  }
  function getS() { try { return (typeof S !== 'undefined' && S) ? S : null; } catch (e) { return null; } }
  function isoLocal(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function todayStr() { return isoLocal(new Date()); }
  function addDaysStr(isoStr, n) {
    try { if (typeof addDaysIso === 'function') return addDaysIso(isoStr, n); } catch (e) {}
    var d = new Date(isoStr + 'T00:00:00'); d.setDate(d.getDate() + n); return isoLocal(d);
  }
  function taskDateOf(t) {
    try { return (typeof taskDate === 'function') ? taskDate(t) : ((t && t.scheduled_date) || ''); }
    catch (e) { return (t && t.scheduled_date) || ''; }
  }
  function clampLimit(opts) {
    var n = parseInt(opts && opts.limit, 10);
    if (!isFinite(n) || n < 1) n = MAX_ITEMS_DEFAULT;
    return Math.min(n, MAX_ITEMS_CAP);
  }
  function aliveArr(arr) {
    try { if (typeof alive === 'function') return alive(arr); } catch (e) {}
    return (arr || []).filter(function (x) { return x && !x.deletedAt; });
  }
  function areaName(id) {
    try { if (typeof areaLabel === 'function') return areaLabel(id); } catch (e) {}
    return id || '';
  }
  function projName(id) {
    try { if (typeof projectNameById === 'function') return projectNameById(id); } catch (e) {}
    var s = getS(); var p = s && (s.projects || []).find(function (x) { return x.id === id; });
    return p ? p.n : '';
  }
  function minutesOf(t) {
    try { if (typeof taskMinutes === 'function') return taskMinutes(t); } catch (e) {}
    return (t.logs || []).reduce(function (a, l) { return a + (+l.minutes || 0); }, 0);
  }
  function xpOf(t) {
    try {
      if (t.xpClaimed && typeof isPersonalSection === 'function' && !isPersonalSection(t) && typeof taskBaseXp === 'function') return taskBaseXp(t);
    } catch (e) {}
    return 0;
  }

  // --- saída compacta (economia de tokens: só campos úteis/preenchidos) ---
  function compactTask(t) {
    var subs = (t.subs || []).filter(function (s) { return !s.deletedAt; });
    var out = { id: t.id, t: t.t, date: taskDateOf(t) || null, done: !!t.done };
    var pn = t.proj ? projName(t.proj) : '';
    if (pn) { out.proj = pn; out.projId = t.proj; }
    var an = areaName(t.area);
    if (an) out.area = an;
    if (t.pr != null) out.pr = t.pr;
    if (t.est) out.estMin = t.est;
    var mins = minutesOf(t);
    if (mins) out.min = mins;
    var xp = xpOf(t);
    if (xp) out.xp = xp;
    if (t.due) out.due = t.due;
    if (t.time) out.time = t.time;
    if (subs.length) out.subs = subs.filter(function (s) { return s.d; }).length + '/' + subs.length;
    if (t.postponedCount) out.postponed = t.postponedCount;
    if (t.section) out.section = t.section;
    return out;
  }
  function page(items, opts) {
    var lim = clampLimit(opts);
    var total = items.length;
    var slice = items.slice(0, lim);
    return { total: total, count: slice.length, truncated: total > lim, items: slice };
  }
  function byDateThenOrder(a, b) {
    var da = taskDateOf(a), db = taskDateOf(b);
    if (da !== db) return da < db ? -1 : 1;
    return (a.order || 0) - (b.order || 0);
  }

  // --- resumo do Histórico (fonte ÚNICA: agente + tela Histórico) ---
  // Entrada: tarefas concluídas já filtradas (ou todas, se opts filtrar).
  // Saída: totais + por dia + por projeto + por área (avulsas) + sem data.
  function summarizeHistory(tasks, opts) {
    opts = opts || {};
    var list = (tasks || []).filter(function (t) { return t && t.done; });
    var byDay = {}, byProj = {}, byArea = {}, unknown = [];
    var totals = { tasks: 0, minutes: 0, xp: 0 };
    list.forEach(function (t) {
      var mins = minutesOf(t), xp = xpOf(t);
      totals.tasks++; totals.minutes += mins; totals.xp += xp;
      var day = '';
      if (t.doneAt) { var d = new Date(t.doneAt); if (!isNaN(d.getTime())) day = isoLocal(d); }
      if (day) {
        if (!byDay[day]) byDay[day] = { date: day, tasks: 0, minutes: 0, xp: 0, items: [] };
        byDay[day].tasks++; byDay[day].minutes += mins; byDay[day].xp += xp;
        byDay[day].items.push({ id: t.id, t: t.t, min: mins || undefined, xp: xp || undefined, at: new Date(t.doneAt).toTimeString().slice(0, 5) });
      } else {
        unknown.push({ id: t.id, t: t.t, min: mins || undefined, xp: xp || undefined });
      }
      if (t.proj) {
        var pk = t.proj;
        if (!byProj[pk]) byProj[pk] = { projId: pk, name: projName(pk) || '(projeto removido)', tasks: 0, minutes: 0, xp: 0 };
        byProj[pk].tasks++; byProj[pk].minutes += mins; byProj[pk].xp += xp;
      } else {
        var ak = t.area || '—';
        if (!byArea[ak]) byArea[ak] = { area: ak, label: areaName(ak), tasks: 0, minutes: 0, xp: 0 };
        byArea[ak].tasks++; byArea[ak].minutes += mins; byArea[ak].xp += xp;
      }
    });
    var days = Object.keys(byDay).sort().reverse().map(function (d) { return byDay[d]; });
    var projects = Object.values(byProj).sort(function (a, b) { return b.minutes - a.minutes || b.tasks - a.tasks; });
    var areas = Object.values(byArea).sort(function (a, b) { return b.minutes - a.minutes || b.tasks - a.tasks; });
    return { totals: totals, byDay: days, byProject: projects, byArea: areas, unknown: unknown, unknownCount: unknown.length };
  }

  function historySummary(opts) {
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var today = todayStr();
    var from = (opts && opts.from) || '', to = (opts && opts.to) || '';
    if (!from && opts && opts.days) from = addDaysStr(today, -(parseInt(opts.days, 10) || 7) + 1);
    if (!from) from = addDaysStr(today, -29);
    if (!to) to = today;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
      return err('invalid_args', 'Período inválido. Use {from,to} como YYYY-MM-DD ou {days:N}.', { from: from, to: to });
    }
    var fromMs = new Date(from + 'T00:00:00').getTime();
    var toMs = new Date(to + 'T23:59:59.999').getTime();
    var done = aliveArr(s.tasks).filter(function (t) { return t.done && t.doneAt && t.doneAt >= fromMs && t.doneAt <= toMs; });
    var lim = clampLimit(opts);
    var sum = summarizeHistory(done);
    // corta itens por dia para economizar tokens, mantendo totais exatos
    sum.byDay = sum.byDay.slice(0, 366).map(function (d) {
      return { date: d.date, tasks: d.tasks, minutes: d.minutes, xp: d.xp, items: d.items.slice(0, lim) };
    });
    return ok('historico', { period: { from: from, to: to }, totals: sum.totals, byDay: sum.byDay, byProject: sum.byProject, byArea: sum.byArea, unknownCount: sum.unknownCount });
  }

  // --- listagens ---
  function weekRange(refIso) {
    var d = new Date((refIso || todayStr()) + 'T00:00:00');
    var off = (d.getDay() + 6) % 7;
    var mon = new Date(d); mon.setDate(mon.getDate() - off);
    var sun = new Date(mon); sun.setDate(sun.getDate() + 6);
    return { from: isoLocal(mon), to: isoLocal(sun) };
  }
  function list(scope, opts) {
    opts = opts || {};
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var today = todayStr();
    var tasks = aliveArr(s.tasks);
    var pend = tasks.filter(function (t) { return !t.done; });
    var key = String(scope || '').toLowerCase();
    var alias = { hoje: 'hoje', today: 'hoje', semana: 'semana', week: 'semana', atrasadas: 'atrasadas', overdue: 'atrasadas', fila: 'fila', queue: 'fila', projetos: 'projetos', projects: 'projetos', contatos: 'contatos', contacts: 'contatos', vagas: 'vagas', jobs: 'vagas', historico: 'historico', history: 'historico', resumo: 'resumo', summary: 'resumo', status: 'resumo', tudo: 'resumo', all: 'resumo' };
    var sc = alias[key];
    if (!sc) return err('unknown_scope', 'Escopo desconhecido. Use: hoje, semana, atrasadas, fila, projetos, contatos, vagas, historico, resumo.', { scope: scope });

    if (sc === 'historico') return historySummary(opts);
    if (sc === 'resumo') return ok('resumo', statusData(s, today));
    if (sc === 'projetos') {
      var projs = aliveArr(s.projects).filter(function (p) { return !p.archived; }).map(function (p) {
        var pt = tasks.filter(function (t) { return t.proj === p.id; });
        var o = { id: p.id, name: p.n, area: p.area ? areaName(p.area) : undefined, open: pt.filter(function (t) { return !t.done; }).length, done: pt.filter(function (t) { return t.done; }).length };
        if (p.completedAt) o.completed = true;
        return o;
      });
      return ok('projetos', page(projs, opts));
    }
    if (sc === 'contatos') {
      var cons = aliveArr(s.contacts).filter(function (c) { return !c.archived; }).map(function (c) {
        var o = { id: c.id, name: c.n, type: c.type || undefined, cat: c.cat || undefined };
        if (c.nextAction) o.nextAction = c.nextAction;
        if (c.nextContact) o.nextContact = c.nextContact;
        if (c.lastContact) o.lastContact = c.lastContact;
        if (c.waitingFor) o.waitingFor = true;
        return o;
      });
      return ok('contatos', page(cons, opts));
    }
    if (sc === 'vagas') {
      var jobs = aliveArr(s.applications).map(function (j) {
        var o = { id: j.id, client: j.client, role: j.role || undefined, stage: j.stage, platform: j.platform || undefined };
        if (j.nextFollowUp) o.nextFollowUp = j.nextFollowUp;
        if (j.url) o.url = j.url;
        return o;
      });
      return ok('vagas', page(jobs, opts));
    }

    var ref = opts.date && /^\d{4}-\d{2}-\d{2}$/.test(opts.date) ? opts.date : today;
    var dateOf = function (t) { return taskDateOf(t); };
    var sel;
    if (sc === 'hoje') sel = pend.filter(function (t) { return dateOf(t) === ref; });
    else if (sc === 'semana') { var wr = weekRange(ref); sel = pend.filter(function (t) { var d = dateOf(t); return d >= wr.from && d <= wr.to; }); }
    else if (sc === 'atrasadas') sel = pend.filter(function (t) { var d = dateOf(t); return d && d < today; });
    else sel = pend.filter(function (t) { return !dateOf(t); }); // fila
    sel = sel.slice().sort(byDateThenOrder);
    var data = page(sel.map(compactTask), opts);
    if (sc === 'semana') data.period = weekRange(ref);
    if (sc === 'hoje') data.date = ref;
    return ok(sc, data);
  }

  function statusData(s, today) {
    today = today || todayStr();
    var tasks = aliveArr(s.tasks);
    var pend = tasks.filter(function (t) { return !t.done; });
    var dateOf = function (t) { return taskDateOf(t); };
    var sync = null;
    try {
      var w = (typeof window !== 'undefined') ? window : null;
      if (w && w.__sync && typeof w.__sync.getState === 'function') sync = w.__sync.getState();
    } catch (e) { sync = null; }
    var out = {
      date: today,
      counts: {
        open: pend.length,
        today: pend.filter(function (t) { return dateOf(t) === today; }).length,
        overdue: pend.filter(function (t) { var d = dateOf(t); return d && d < today; }).length,
        queue: pend.filter(function (t) { return !dateOf(t); }).length,
        doneTotal: tasks.filter(function (t) { return t.done; }).length,
        projects: aliveArr(s.projects).filter(function (p) { return !p.archived; }).length,
        contacts: aliveArr(s.contacts).filter(function (c) { return !c.archived; }).length,
        jobs: aliveArr(s.applications).length
      },
      loggedIn: authUser() !== null
    };
    if (sync) out.sync = { state: sync.stateLabel || sync.status || null, pending: sync.pending != null ? sync.pending : null, lastSyncAt: sync.lastSyncAt || null };
    return out;
  }
  function status() {
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    return ok('status', statusData(s));
  }

  // --- duplicadas: proposta dry-run (nunca apaga nesta fase) ---
  function proposeDuplicates() {
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var groups = [];
    try { if (typeof findDuplicateGroups === 'function') groups = findDuplicateGroups(s.tasks) || []; } catch (e) { groups = []; }
    var out = groups.map(function (g) {
      var keeper = null;
      g.forEach(function (t) {
        var score = (t.done && t.xpClaimed) ? 3 : (t.done ? 2 : 1);
        if (!keeper || score > keeper.score || (score === keeper.score && (t.doneAt || Infinity) < (keeper.t.doneAt || Infinity))) keeper = { t: t, score: score };
      });
      return {
        keeper: keeper ? compactTask(keeper.t) : null,
        candidates: g.map(function (t) { return { id: t.id, t: t.t, done: !!t.done, xpClaimed: !!t.xpClaimed, date: taskDateOf(t) || null }; }),
        action: 'dry-run: nada foi apagado. Exclusão exige confirmação explícita do dono (Fase 2).'
      };
    });
    return ok('propostaDuplicadas', { groups: out.length, tasksInGroups: groups.reduce(function (a, g) { return a + g.length; }, 0), proposals: out, deleted: 0 });
  }


  // --- ETAPA 2 Fase 2: ESCRITA auditável (aprovada pelo dono em 2026-12-11) ---
  // Toda escrita: exige login, operationId idempotente, auditoria com antes/depois
  // (localStorage atelier_agent_audit) e desfazer/restaurar. Deleção é em 2 fases:
  // proporExclusao (dry-run + token) -> confirmarExclusao. Apagar direto nunca executa.
  var AUDIT_KEY = 'atelier_agent_audit', OPS_KEY = 'atelier_agent_ops', PROP_KEY = 'atelier_agent_proposals';
  var WRITE_LIMIT_PER_MIN = 30;
  var writeLog = [];
  function lsGet(k, fb) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch (e) { return fb; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function newId(p) { try { if (typeof uid === 'function') return uid(); } catch (e) {} return (p || 'id') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function writeRateLimited() {
    var t = Date.now(); writeLog = writeLog.filter(function (x) { return x > t - 60000; });
    if (writeLog.length >= WRITE_LIMIT_PER_MIN) return true;
    writeLog.push(t); return false;
  }
  function normTitle(s) { return String(s || '').toLowerCase().trim().replace(/\s+/g, ' '); }
  function captureXp(s) {
    var skills = {};
    (s.skills || []).forEach(function (k) { skills[k.id] = k.xp; });
    return { pool: s.xpPool || 0, skills: skills };
  }
  function restoreXp(s, xp) {
    if (!xp) return;
    s.xpPool = xp.pool || 0;
    (s.skills || []).forEach(function (k) { if (k.id in xp.skills) k.xp = xp.skills[k.id]; });
  }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function findTask(ref) {
    var s = getS(); if (!s || !ref) return null;
    var tasks = aliveArr(s.tasks);
    var byId = tasks.find(function (t) { return t.id === ref; });
    if (byId) return byId;
    var nt = normTitle(ref);
    return tasks.find(function (t) { return normTitle(t.t) === nt; }) || null;
  }
  function resolveProj(ref) {
    if (!ref) return '';
    var s = getS(); var ps = aliveArr(s.projects);
    var p = ps.find(function (x) { return x.id === ref; }) || ps.find(function (x) { return normTitle(x.n) === normTitle(ref); }) || ps.find(function (x) { return normTitle(x.n).indexOf(normTitle(ref)) === 0; });
    return p ? p.id : '';
  }
  function parseDateArg(v) {
    if (!v || v === 'fila' || v === 'queue') return v ? null : '';
    var str = String(v);
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    try { if (typeof parsePtBrDate === 'function') return parsePtBrDate(str); } catch (e) {}
    return '';
  }
  function persistState() {
    try { if (typeof save === 'function') save(); } catch (e) {}
  }
  function auditAdd(entry) {
    var log = lsGet(AUDIT_KEY, []);
    log.push(entry);
    if (log.length > 200) log = log.slice(-200);
    lsSet(AUDIT_KEY, log);
    return entry;
  }
  function opSeen(opId) { var ops = lsGet(OPS_KEY, {}); return ops[opId] || null; }
  function opStore(opId, result) { var ops = lsGet(OPS_KEY, {}); ops[opId] = result; lsSet(OPS_KEY, ops); }
  function writeEnvelope(op, data) {
    return { ok: true, op: op, mode: 'agent-write', version: VERSION, at: nowIso(), data: data };
  }
  function beginWrite(op, args) {
    args = args || {};
    if (writeRateLimited()) return { error: err('rate_limited', 'Limite de escritas do modo agente atingido (30/min). Aguarde um minuto.') };
    var u = requireAuth();
    if (u) return { error: u };
    var opId = args.operationId || args.operation_id || args.opId || newId('op');
    var seen = opSeen(opId);
    if (seen) {
      var again = clone(seen); again.data = again.data || {}; again.data.deduped = true; again.data.operationId = opId;
      return { error: null, dedupedResult: again, operationId: opId };
    }
    return { error: null, operationId: opId };
  }
  function finishWrite(op, operationId, entityType, entityId, before, xpBefore, data) {
    var s = getS();
    var after = null;
    if (entityType === 'tasks') { var t = (s.tasks || []).find(function (x) { return x.id === entityId; }); after = t ? compactTask(t) : null; }
    var audit = {
      operationId: operationId, op: op, entityType: entityType, entityId: entityId,
      actor: (authUser() && authUser().id) || 'local-session',
      at: nowIso(), before: before ? clone(before) : null, after: after,
      xpBefore: xpBefore || null
    };
    auditAdd(audit);
    data = data || {};
    data.operationId = operationId;
    if (entityId) data.entityId = entityId;
    data.audit = { op: op, at: audit.at, before: before ? (entityType === 'tasks' ? compactTask(before) : before) : null, after: after };
    var res = writeEnvelope(op, data);
    res.data.undo = 'ATELIER_AGENT.undo({operationId:"' + operationId + '"})';
    opStore(operationId, res);
    persistState();
    return res;
  }
  function needTask(args) {
    var ref = args.id || args.taskId || args.tarefaId || args.tarefa || args.ref || '';
    var t = findTask(ref);
    if (!t) return { error: err('not_found', 'Tarefa não encontrada: ' + (ref || '(sem id/título)'), {}) };
    return { task: t };
  }
  function touchTask(t) { try { if (typeof touch === 'function') touch(t); else t.updatedAt = Date.now(); } catch (e) { t.updatedAt = Date.now(); } }
  function setDate(t, isoStr) {
    try { if (typeof setTaskDate === 'function') { setTaskDate(t, isoStr); return; } } catch (e) {}
    t.scheduled_date = isoStr || ''; t.day = isoStr ? ((new Date(isoStr + 'T00:00:00').getDay() + 6) % 7) : null;
  }
  function orderFor(dateStr, s, excludeId) {
    return aliveArr(s.tasks).filter(function (x) { return x.id !== excludeId && taskDateOf(x) === dateStr; }).length;
  }

  function wCriarTarefa(args) {
    var b = beginWrite('criarTarefa', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var titulo = String(args.titulo || args.title || args.t || args._free || '').trim();
    var data = null;
    if (args._free && !args.data && !args.date) {
      var m = args._free.match(/(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})\s*$/);
      if (m) { data = parseDateArg(m[1]); titulo = args._free.slice(0, m.index).trim(); }
      var mp = titulo.match(/#(\S+)/);
      if (mp && !args.projeto && !args.proj) { args.projeto = mp[1]; titulo = titulo.replace(mp[0], '').trim(); }
    }
    if (args.data || args.date) data = parseDateArg(args.data || args.date);
    if (data === '') return err('invalid_args', 'Data inválida. Use YYYY-MM-DD ou dd/mm/aaaa.');
    if (!titulo) return err('invalid_args', 'criarTarefa exige titulo.');
    if (titulo.length > 200) return err('invalid_args', 'Título excede 200 caracteres.');
    var projId = resolveProj(args.projeto || args.proj || args.projectId || '');
    if ((args.projeto || args.proj) && !projId) return err('invalid_args', 'Projeto não encontrado: ' + (args.projeto || args.proj));
    var dateStr = data || '';
    var dup = aliveArr(s.tasks).find(function (t) { return normTitle(t.t) === normTitle(titulo) && taskDateOf(t) === dateStr && (t.proj || '') === projId; });
    if (dup) {
      return finishWrite('criarTarefa', b.operationId, 'tasks', dup.id, clone(dup), captureXp(s), { task: compactTask(dup), deduped: true, note: 'Mesmo título+data+projeto já existe; nada foi criado.' });
    }
    var mk = null;
    try { if (typeof mkTask === 'function') mk = mkTask(titulo, { proj: projId, area: args.area || 'Carreira', pr: parseInt(args.prioridade != null ? args.prioridade : (args.pr != null ? args.pr : 1), 10), est: parseInt(args.estimativaMin || args.est || 0, 10) || 0, due: args.prazo || args.due || '', section: args.section || '', scheduled_date: dateStr, order: orderFor(dateStr, s) }); } catch (e) {}
    if (!mk) return err('mk_unavailable', 'Não foi possível criar a tarefa (mkTask indisponível).');
    s.tasks.push(mk);
    return finishWrite('criarTarefa', b.operationId, 'tasks', mk.id, null, captureXp(s), { task: compactTask(mk) });
  }
  function wEditarTarefa(args) {
    var b = beginWrite('editarTarefa', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); var f = needTask(args); if (f.error) return f.error;
    var t = f.task, before = clone(t), xpB = captureXp(s);
    var patch = args.patch || args;
    if (patch.titulo || patch.title || patch.t) t.t = String(patch.titulo || patch.title || patch.t).trim();
    if (patch.descricao || patch.desc) t.desc = patch.descricao || patch.desc;
    if (patch.prioridade != null || patch.pr != null) t.pr = parseInt(patch.prioridade != null ? patch.prioridade : patch.pr, 10);
    if (patch.estimativaMin != null || patch.est != null) t.est = parseInt(patch.estimativaMin != null ? patch.estimativaMin : patch.est, 10) || 0;
    if (patch.area) t.area = patch.area;
    if (patch.projeto || patch.proj) { var pid = resolveProj(patch.projeto || patch.proj); if (!pid) return err('invalid_args', 'Projeto não encontrado.'); t.proj = pid; }
    if (patch.prazo || patch.due) t.due = patch.prazo || patch.due;
    if (patch.data || patch.date || patch.data === 'fila') { var d = parseDateArg(patch.data || patch.date); if (d === '') return err('invalid_args', 'Data inválida.'); setDate(t, d); t.order = d ? orderFor(d, s, t.id) : 0; }
    touchTask(t);
    return finishWrite('editarTarefa', b.operationId, 'tasks', t.id, before, xpB, { task: compactTask(t) });
  }
  function wMoverTarefa(args, op) {
    op = op || 'moverTarefa';
    var b = beginWrite(op, args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); var f = needTask(args); if (f.error) return f.error;
    var t = f.task, before = clone(t), xpB = captureXp(s);
    var target = parseDateArg(args.data || args.date || args.destino || args.modo || '');
    if (target === '') return err('invalid_args', 'moverTarefa exige data (YYYY-MM-DD, dd/mm/aaaa) ou destino "fila".');
    setDate(t, target); t.order = target ? orderFor(target, s, t.id) : 0; touchTask(t);
    return finishWrite(op, b.operationId, 'tasks', t.id, before, xpB, { task: compactTask(t) });
  }
  function wAdiarTarefa(args) {
    var b = beginWrite('adiarTarefa', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); var f = needTask(args); if (f.error) return f.error;
    var t = f.task, before = clone(t), xpB = captureXp(s);
    var modo = String(args.modo || args.offset || args.em || args.para || 'amanha').toLowerCase();
    var today = todayStr(); var target;
    if (modo === 'fila' || modo === 'queue') target = null;
    else if (modo === '+' + '1d' || modo === '1' || modo === 'amanha' || modo === 'amanhã' || modo === 'tomorrow') target = addDaysStr(today, 1);
    else if (modo === '+' + '7d' || modo === '7') target = addDaysStr(taskDateOf(t) || today, 7);
    else { target = parseDateArg(modo); if (target === '') return err('invalid_args', 'adiarTarefa: use amanha, +1d, +7d, fila ou uma data.'); }
    setDate(t, target);
    t.postponedCount = (t.postponedCount || 0) + 1; t.lastPostponedAt = Date.now(); touchTask(t);
    if (target) t.order = orderFor(target, s, t.id);
    return finishWrite('adiarTarefa', b.operationId, 'tasks', t.id, before, xpB, { task: compactTask(t) });
  }
  function wConcluirTarefa(args) {
    var b = beginWrite('concluirTarefa', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); var f = needTask(args); if (f.error) return f.error;
    var t = f.task;
    if (t.done) return finishWrite('concluirTarefa', b.operationId, 'tasks', t.id, clone(t), captureXp(s), { task: compactTask(t), deduped: true, note: 'Já estava concluída; XP não foi concedido de novo.' });
    var before = clone(t), xpB = captureXp(s);
    if (args.concluirSubs !== false) (t.subs || []).forEach(function (sb) { if (!sb.deletedAt) sb.d = true; });
    try { if (s.timer && s.timer.taskId === t.id && typeof stopTimer === 'function') stopTimer(); } catch (e) {}
    t.done = true; t.doneAt = Date.now(); t.next = false; touchTask(t);
    try { if (typeof awardTaskXp === 'function') awardTaskXp(t); } catch (e) {}
    return finishWrite('concluirTarefa', b.operationId, 'tasks', t.id, before, xpB, { task: compactTask(t) });
  }
  function wDuplicarTarefa(args) {
    var b = beginWrite('duplicarTarefa', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); var f = needTask(args); if (f.error) return f.error;
    var src = f.task, xpB = captureXp(s);
    var target = (args.data || args.date) ? parseDateArg(args.data || args.date) : taskDateOf(src);
    if (target === '') return err('invalid_args', 'Data de destino inválida.');
    var copy = clone(src);
    copy.id = newId(); copy.done = false; copy.doneAt = null; copy.xpClaimed = false; copy.next = false;
    copy.logs = []; copy.postponedCount = 0; copy.lastPostponedAt = null;
    copy.createdAt = Date.now(); copy.updatedAt = Date.now();
    copy.subs = (src.subs || []).filter(function (x) { return !x.deletedAt; }).map(function (x) { var c = clone(x); c.id = newId(); c.d = false; c.xpClaimed = false; c.logs = []; c.deletedAt = null; return c; });
    setDate(copy, target || null); copy.order = target ? orderFor(target, s) : aliveArr(s.tasks).filter(function (x) { return !taskDateOf(x); }).length;
    s.tasks.push(copy);
    return finishWrite('duplicarTarefa', b.operationId, 'tasks', copy.id, null, xpB, { task: compactTask(copy), fromId: src.id });
  }

  function wRegistrarVaga(args) {
    var b = beginWrite('registrarVaga', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var client = String(args.cliente || args.client || args.empresa || '').trim();
    if (!client) return err('invalid_args', 'registrarVaga exige cliente/empresa.');
    var url = String(args.url || args.link || '').trim();
    var role = String(args.cargo || args.role || args.vaga || '').trim();
    var dup = aliveArr(s.applications).find(function (j) {
      var sameUrl = url && String(j.url || '').toLowerCase().replace(/\/$/, '') === url.toLowerCase().replace(/\/$/, '');
      return sameUrl || (normTitle(j.client) === normTitle(client) && normTitle(j.role || '') === normTitle(role));
    });
    if (dup) return finishWrite('registrarVaga', b.operationId, 'applications', dup.id, clone(dup), captureXp(s), { job: { id: dup.id, client: dup.client, role: dup.role, stage: dup.stage }, deduped: true, note: 'Vaga com mesma URL ou cliente+cargo já existe.' });
    var job = null;
    try { if (typeof mkJob === 'function') job = mkJob({ client: client, role: role, url: url, platform: args.plataforma || args.platform || '', area: args.area || '', priority: parseInt(args.prioridade || args.priority || 1, 10) || 1, stage: args.estagio || args.stage || 'prospect', notes: args.notas || args.notes || '' }); } catch (e) {}
    if (!job) return err('mk_unavailable', 'Não foi possível registrar a vaga (mkJob indisponível).');
    s.applications.push(job);
    return finishWrite('registrarVaga', b.operationId, 'applications', job.id, null, captureXp(s), { job: { id: job.id, client: job.client, role: job.role, stage: job.stage, url: job.url || undefined } });
  }
  function wProporExclusao(args) {
    var unauth = requireAuth(); if (unauth) return unauth;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var items = [];
    if (args.duplicatas) {
      var pr = proposeDuplicates();
      ((pr.data && pr.data.proposals) || []).forEach(function (g) {
        (g.candidates || []).forEach(function (c) { if (!g.keeper || c.id !== g.keeper.id) items.push(c); });
      });
    } else {
      var refs = args.ids || (args.id ? [args.id] : (args.titulo ? [args.titulo] : []));
      refs.forEach(function (r) { var t = findTask(r); if (t) items.push({ id: t.id, t: t.t, done: !!t.done, xpClaimed: !!t.xpClaimed, date: taskDateOf(t) || null }); });
    }
    if (!items.length) return err('invalid_args', 'Nenhuma tarefa encontrada para propor exclusão.');
    var proposalId = newId('prop'), token = newId('tok');
    var props = lsGet(PROP_KEY, {});
    props[proposalId] = { token: token, items: items, expiresAt: Date.now() + 10 * 60000, createdAt: nowIso() };
    lsSet(PROP_KEY, props);
    return writeEnvelope('proporExclusao', {
      dryRun: true, deleted: 0, proposalId: proposalId, tokenConfirmacao: token, expiresInMin: 10,
      items: items,
      confirmacao: 'Exclusão só acontece com confirmarExclusao({proposalId, token}) — neste formato, a confirmação explícita do dono.'
    });
  }
  function wConfirmarExclusao(args) {
    var b = beginWrite('confirmarExclusao', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var props = lsGet(PROP_KEY, {});
    var prop = props[args.proposalId];
    if (!prop) return err('invalid_args', 'Proposta não encontrada ou já usada. Gere uma nova com proporExclusao.');
    if (Date.now() > prop.expiresAt) { delete props[args.proposalId]; lsSet(PROP_KEY, props); return err('proposal_expired', 'Proposta expirada (10 min). Gere uma nova.'); }
    if (!args.token && !args.tokenConfirmacao) return err('confirmation_required', 'Exclusão exige o token de confirmação da proposta (confirmação explícita do dono).');
    if ((args.token || args.tokenConfirmacao) !== prop.token) return err('invalid_args', 'Token de confirmação inválido.');
    var beforeAll = [];
    prop.items.forEach(function (it) {
      var t = (s.tasks || []).find(function (x) { return x.id === it.id; });
      if (!t) return;
      beforeAll.push(clone(t));
      try { var w = (typeof window !== 'undefined') ? window : null; if (w && w.__sync && typeof w.__sync.markDeleted === 'function') w.__sync.markDeleted('tasks', t.id); } catch (e) {}
      s.trash = s.trash || []; s.trash.unshift({ id: newId(), task: clone(t), deletedAt: Date.now() });
    });
    var ids = beforeAll.map(function (t) { return t.id; });
    s.tasks = (s.tasks || []).filter(function (x) { return ids.indexOf(x.id) < 0; });
    delete props[args.proposalId]; lsSet(PROP_KEY, props);
    var first = beforeAll[0] || null;
    return finishWrite('confirmarExclusao', b.operationId, 'tasks', first && first.id, first, captureXp(s), { deletedIds: ids, deleted: ids.length, restoredViaTrash: true, note: 'Itens vão para a lixeira do app e podem ser restaurados pela UI ou por undo.' });
  }
  function wUndo(args) {
    var unauth = requireAuth(); if (unauth) return unauth;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var opId = args.operationId || args.opId || '';
    var log = lsGet(AUDIT_KEY, []);
    var entry = null;
    for (var i = log.length - 1; i >= 0; i--) { if (log[i].operationId === opId) { entry = log[i]; break; } }
    if (!entry) return err('not_found', 'Operação não encontrada no log de auditoria: ' + opId);
    if (entry.undone) return err('invalid_args', 'Esta operação já foi desfeita.', { operationId: opId });
    var arr = entry.entityType === 'applications' ? s.applications : s.tasks;
    var idx = arr.findIndex(function (x) { return x.id === entry.entityId; });
    if (entry.before == null) { if (idx >= 0) arr.splice(idx, 1); }
    else if (entry.op === 'confirmarExclusao') {
      // before guardado é só o 1º item; restaura também os demais a partir da lixeira
      (s.trash || []).forEach(function (tr) { if (tr.task && !arr.some(function (x) { return x.id === tr.task.id; })) arr.push(clone(tr.task)); });
      if (idx < 0) arr.push(clone(entry.before));
    } else if (idx >= 0) arr[idx] = clone(entry.before);
    else arr.push(clone(entry.before));
    restoreXp(s, entry.xpBefore);
    entry.undone = true; entry.undoneAt = nowIso();
    lsSet(AUDIT_KEY, log);
    persistState();
    return writeEnvelope('desfazer', { operationId: opId, undone: entry.op, entityType: entry.entityType, entityId: entry.entityId });
  }
  function auditList(args) {
    var unauth = requireAuth(); if (unauth) return unauth;
    var lim = clampLimit(args || {});
    var log = lsGet(AUDIT_KEY, []).slice(-lim).reverse().map(function (e) {
      return { operationId: e.operationId, op: e.op, entity: e.entityType + ':' + e.entityId, at: e.at, actor: e.actor, undone: !!e.undone };
    });
    return ok('auditoria', { total: lsGet(AUDIT_KEY, []).length, items: log });
  }
  function runWrite(op, args) {
    args = args || {};
    if (rateLimited()) return err('rate_limited', 'Limite de chamadas do modo agente atingido (60/min).');
    var n = normOp(op);
    if (n === 'criartarefa' || n === 'criar' || n === 'tarefa' || n === 'create') return wCriarTarefa(args);
    if (n === 'editartarefa' || n === 'editar') return wEditarTarefa(args);
    if (n === 'mover' || n === 'moverdata' || n === 'movertarefa') return wMoverTarefa(args, 'moverTarefa');
    if (n === 'adiar' || n === 'adiartarefa' || n === 'postpone') return wAdiarTarefa(args);
    if (n === 'concluir' || n === 'concluirtarefa' || n === 'complete') return wConcluirTarefa(args);
    if (n === 'duplicar' || n === 'duplicartarefa') return wDuplicarTarefa(args);
    if (n === 'registrarvaga' || n === 'criarvaga' || n === 'vaga') return wRegistrarVaga(args);
    if (n === 'proporlimpeza' || n === 'propostaduplicadas') return proposeDuplicates();
    if (n === 'proporexclusao' || n === 'apagar' || n === 'apagartarefa' || n === 'excluir' || n === 'excluirtarefa' || n === 'deletar' || n === 'deletartarefa' || n === 'limpar' || n === 'delete') return wProporExclusao(args);
    if (n === 'confirmarexclusao') return wConfirmarExclusao(args);
    if (n === 'desfazer' || n === 'undo') return wUndo(args);
    if (n === 'auditoria') return auditList(args);
    return err('unknown_op', 'Operação de escrita desconhecida: ' + op, {});
  }

  // --- comandos de texto [ATELIER:...] e JSON ---
  var WRITE_OPS = ['criar', 'criartarefa', 'tarefa', 'mover', 'adiar', 'concluir', 'duplicar', 'apagar', 'excluir', 'deletar', 'limpar', 'create', 'move', 'postpone', 'complete', 'delete'];
  function normOp(s) { return String(s || '').toLowerCase().replace(/[^a-z]/g, ''); }
  function parseTextCmd(text) {
    var m = String(text || '').match(/\[ATELIER:([^\]]+)\]/i);
    if (!m) return null;
    var inner = m[1].trim();
    var parts = inner.split(/\s+/);
    var op = parts[0], args = {};
    parts.slice(1).forEach(function (p) {
      var kv = p.split('=');
      if (kv.length === 2) args[kv[0].toLowerCase()] = kv[1];
    });
    if (op.toUpperCase() === 'TAREFA' && !args.titulo && !args.title) {
      // [ATELIER:TAREFA texto livre da tarefa] - formato legado de criação
      args._free = inner.slice(parts[0].length).trim();
      return { op: 'criarTarefa', args: args, raw: inner };
    }
    return { op: op, args: args, raw: inner };
  }
  function capabilities() {
    return {
      ok: true, mode: 'agent', version: VERSION, write: true, phase: 'etapa2',
      readOps: ['hoje', 'semana', 'atrasadas', 'fila', 'projetos', 'contatos', 'vagas', 'historico', 'resumo', 'status', 'propostaDuplicadas', 'auditoria'],
      writeOps: ['criarTarefa', 'editarTarefa', 'moverTarefa', 'adiarTarefa', 'concluirTarefa', 'duplicarTarefa', 'registrarVaga', 'proporExclusao', 'confirmarExclusao', 'desfazer'],
      textCommands: ['[ATELIER:HOJE]', '[ATELIER:SEMANA]', '[ATELIER:ATRASADAS]', '[ATELIER:FILA]', '[ATELIER:PROJETOS]', '[ATELIER:CONTATOS]', '[ATELIER:VAGAS]', '[ATELIER:HISTORICO dias=7]', '[ATELIER:RESUMO]', '[ATELIER:TAREFA texto livre]', '[ATELIER:ADIAR id=... em=+7d]'],
      rules: 'Toda escrita exige login, aceita operationId idempotente, grava auditoria (antes/depois) e pode ser desfeita. Delecao e em 2 fases: proporExclusao -> confirmarExclusao com token.',
      limits: { maxItemsDefault: MAX_ITEMS_DEFAULT, maxItemsCap: MAX_ITEMS_CAP, ratePerMinute: RATE_LIMIT_PER_MIN, writePerMinute: WRITE_LIMIT_PER_MIN }
    };
  }
  function execute(cmd) {
    if (rateLimited()) return err('rate_limited', 'Limite de chamadas do modo agente atingido (60/min). Aguarde um minuto.');
    var op = '', args = {}, parsed = null;
    if (typeof cmd === 'string') {
      parsed = parseTextCmd(cmd);
      if (!parsed) return err('invalid_args', 'Comando de texto não reconhecido. Use [ATELIER:HOJE] etc. ou um objeto {op, args}.');
      op = parsed.op; args = parsed.args || {};
    } else if (cmd && typeof cmd === 'object') {
      op = cmd.op || cmd.command || '';
      args = cmd.args || cmd.params || {};
      if (cmd.operationId && !args.operationId) args.operationId = cmd.operationId;
    } else {
      return err('invalid_args', 'Use texto [ATELIER:...] ou objeto {op, args}.');
    }
    var n = normOp(op);
    // capabilities não exige login (não expõe dado)
    if (n === 'capabilities' || n === 'capacidades' || n === 'ajuda' || n === 'help') return ok('capabilities', capabilities());
    var unauth = requireAuth();
    if (unauth) return unauth;
    var WRITE_NORMS = ['criar','criartarefa','tarefa','create','editar','editartarefa','mover','moverdata','movertarefa','adiar','adiartarefa','postpone','concluir','concluirtarefa','complete','duplicar','duplicartarefa','registrarvaga','criarvaga','vaga','proporexclusao','confirmarexclusao','apagar','apagartarefa','excluir','excluirtarefa','deletar','deletartarefa','limpar','delete','desfazer','undo','auditoria'];
    if (WRITE_NORMS.indexOf(n) >= 0) return runWrite(op, args);
    var alias = { hoje: 'hoje', today: 'hoje', semana: 'semana', week: 'semana', atrasadas: 'atrasadas', overdue: 'atrasadas', fila: 'fila', queue: 'fila', projetos: 'projetos', projects: 'projetos', contatos: 'contatos', contacts: 'contatos', vagas: 'vagas', jobs: 'vagas', historico: 'historico', history: 'historico', resumo: 'resumo', status: 'resumo', tudo: 'resumo', duplicadas: 'propostaDuplicadas', propostas: 'propostaDuplicadas', propostaduplicadas: 'propostaDuplicadas' };
    var sc = alias[n];
    if (!sc) return err('unknown_op', 'Operação desconhecida: ' + op + '. Use capabilities para ver as operações.', { op: op });
    if (sc === 'propostaDuplicadas') return proposeDuplicates();
    return list(sc, args);
  }

  var api = {
    version: VERSION,
    mode: 'agent',
    capabilities: capabilities,
    status: status,
    list: function (scope, opts) {
      if (rateLimited()) return err('rate_limited', 'Limite de chamadas do modo agente atingido (60/min).');
      var u = requireAuth(); if (u) return u;
      return list(scope, opts || {});
    },
    historySummary: function (opts) {
      if (rateLimited()) return err('rate_limited', 'Limite de chamadas do modo agente atingido (60/min).');
      var u = requireAuth(); if (u) return u;
      return historySummary(opts || {});
    },
    proposeDuplicates: function () {
      var u = requireAuth(); if (u) return u;
      return proposeDuplicates();
    },
    execute: execute,
    criarTarefa: function (a) { return runWrite('criarTarefa', a || {}); },
    editarTarefa: function (a) { return runWrite('editarTarefa', a || {}); },
    moverTarefa: function (a) { return runWrite('moverTarefa', a || {}); },
    adiarTarefa: function (a) { return runWrite('adiarTarefa', a || {}); },
    concluirTarefa: function (a) { return runWrite('concluirTarefa', a || {}); },
    duplicarTarefa: function (a) { return runWrite('duplicarTarefa', a || {}); },
    registrarVaga: function (a) { return runWrite('registrarVaga', a || {}); },
    proporExclusao: function (a) { return runWrite('proporExclusao', a || {}); },
    confirmarExclusao: function (a) { return runWrite('confirmarExclusao', a || {}); },
    desfazer: function (a) { return runWrite('desfazer', a || {}); },
    undo: function (a) { return runWrite('desfazer', a || {}); },
    auditLog: function (a) { return runWrite('auditoria', a || {}); },
    parseText: parseTextCmd,
    summarizeHistory: summarizeHistory,
    _test: { compactTask: compactTask, weekRange: weekRange, authUser: authUser }
  };
  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  root.ATELIER_AGENT = api;
  if (root) root.__atelierAgent = api;
})();

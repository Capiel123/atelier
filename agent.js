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
  var VERSION = 2; // contrato v2: HOJE completo, VAGAS follow-up, AUDITORIA dias=, semana por dia; formato {ok,op,mode,version,at,data} mantido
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
    if (subs.length) out.subItems = subs.map(function (s) { var o = { t: s.t, done: !!s.d }; var sd = s.desc || s.note || s.notes; if (sd) o.desc = sd; if (s.est) o.estMin = s.est; return o; });
    if (t.desc) out.desc = t.desc;
    if (t.postponedCount) out.postponed = t.postponedCount;
    if (t.section) out.section = t.section;
    if (t.recurrence && typeof normRecurrence === 'function') {
      var rr = normRecurrence(t.recurrence);
      if (rr) {
        out.recurrence = { freq: rr.freq, interval: rr.interval };
        if (rr.days && rr.days.length) out.recurrence.days = rr.days.slice();
        if (rr.until) out.recurrence.until = rr.until;
        out.rec = recurrenceShort(rr);
      }
    }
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

  // --- semana dividida por dia da semana (seg–dom): fonte ÚNICA tela Histórico × agente ---
  var WEEKDAY_NAMES = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  function weekByWeekday(tasks, anchorIso) {
    var anchor = (anchorIso && /^\d{4}-\d{2}-\d{2}$/.test(anchorIso)) ? anchorIso : todayStr();
    var wr = weekRange(anchor);
    var byDate = {};
    (tasks || []).forEach(function (t) {
      if (!t || !t.done || t.deletedAt || !t.doneAt) return;
      var d = new Date(t.doneAt); if (isNaN(d.getTime())) return;
      var day = isoLocal(d);
      if (day < wr.from || day > wr.to) return;
      var mins = minutesOf(t), xp = xpOf(t);
      if (!byDate[day]) byDate[day] = { tasks: 0, minutes: 0, xp: 0 };
      byDate[day].tasks++; byDate[day].minutes += mins; byDate[day].xp += xp;
    });
    var days = [], totals = { tasks: 0, minutes: 0, xp: 0 }, activeDays = 0;
    for (var i = 0; i < 7; i++) {
      var date = addDaysStr(wr.from, i);
      var c = byDate[date] || { tasks: 0, minutes: 0, xp: 0 };
      if (c.tasks) activeDays++;
      totals.tasks += c.tasks; totals.minutes += c.minutes; totals.xp += c.xp;
      days.push({ date: date, weekday: i, weekdayName: WEEKDAY_NAMES[i], tasks: c.tasks, minutes: c.minutes, xp: c.xp });
    }
    var r1 = function (n) { return Math.round(n * 10) / 10; };
    return {
      period: { from: wr.from, to: wr.to },
      days: days,
      totals: totals,
      activeDays: activeDays,
      averages: { perDay7: { tasks: r1(totals.tasks / 7), minutes: r1(totals.minutes / 7), xp: r1(totals.xp / 7) }, perActiveDay: activeDays ? { tasks: r1(totals.tasks / activeDays), minutes: r1(totals.minutes / activeDays), xp: r1(totals.xp / activeDays) } : null }
    };
  }
  function historyWeek(opts) {
    opts = opts || {};
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var anchor = opts.date || opts.data || opts.week || opts.anchor || todayStr();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(anchor))) return err('invalid_args', 'Âncora inválida. Use data=YYYY-MM-DD (qualquer dia da semana desejada).');
    return ok('historicoSemana', weekByWeekday(aliveArr(s.tasks), anchor));
  }

  function historySummary(opts) {
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var today = todayStr();
    var from = (opts && opts.from) || '', to = (opts && opts.to) || '';
    if (!from && opts && (opts.days || opts.dias)) from = addDaysStr(today, -(parseInt(opts.days || opts.dias, 10) || 7) + 1); // [ATELIER:HISTORICO dias=7] e {days:7} valem igual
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
    return ok('historico', { period: { from: from, to: to }, totals: sum.totals, byDay: sum.byDay, byProject: sum.byProject, byArea: sum.byArea, unknownCount: sum.unknownCount, byWeekday: weekByWeekday(aliveArr(s.tasks), to) }); // mesma divisão seg–dom da tela; semana de `to`, independente do período filtrado
  }

  // --- VAGAS: saída completa de follow-up + filtros combináveis (stage/followup/priority) ---
  function jobLastContact(j) {
    if (j.lastContact) return j.lastContact;
    if (j.lastInteractionAt) { var d = new Date(j.lastInteractionAt); if (!isNaN(d.getTime())) return isoLocal(d); }
    return '';
  }
  function jobFollowUpsDone(j) {
    try { if (typeof jobCycleFollowUps === 'function') return jobCycleFollowUps(j); } catch (e) {}
    if (typeof j.followUpsDone === 'number' && isFinite(j.followUpsDone)) return j.followUpsDone;
    return (j.interactions || []).filter(function (i) { return !i || !i.kind || i.kind === 'followup'; }).length;
  }
  function jobEverResponded(j) {
    try { if (typeof hasJobResponded === 'function') return hasJobResponded(j); } catch (e) {}
    return !!(j && (j.firstResponseAt || ['screening', 'interview', 'challenge', 'offer', 'negotiation', 'accepted', 'rejected'].indexOf(j.stage) >= 0));
  }
  function jobGhostedAfterReply(j) {
    try { if (typeof isJobGhostedAfterReply === 'function') return isJobGhostedAfterReply(j); } catch (e) {}
    return !!(j && j.stage === 'ghosted' && jobEverResponded(j));
  }
  function jobDaysInStage(j) {
    try { if (typeof daysInJobStage === 'function') return daysInJobStage(j); } catch (e) {}
    var sh = j.stageHistory || []; var last = sh[sh.length - 1];
    return last ? Math.max(0, Math.floor((Date.now() - (+last.at || Date.now())) / 86400000)) : 0;
  }
  function jobFollowUpStatus(j) {
    var terminal = false;
    try { terminal = (typeof isJobTerminal === 'function') ? isJobTerminal(j) : ['accepted', 'rejected', 'ghosted', 'withdrawn'].indexOf(j.stage) >= 0; } catch (e) {}
    if (terminal) return 'terminal';
    var max = (typeof JOB_FOLLOWUP_MAX !== 'undefined') ? JOB_FOLLOWUP_MAX : 2;
    if (jobFollowUpsDone(j) >= max) return 'none';
    if (!j.nextFollowUp) return 'none';
    var td = todayStr();
    if (j.nextFollowUp < td) return 'overdue';
    if (j.nextFollowUp === td) return 'today';
    return 'scheduled';
  }
  function enforceFollowUpCap(j, ghostCold) {
    if (!j) return;
    var max = (typeof JOB_FOLLOWUP_MAX !== 'undefined') ? JOB_FOLLOWUP_MAX : 2;
    if (jobFollowUpsDone(j) < max) return;
    j.nextFollowUp = '';
    if (ghostCold && (j.stage === 'prospect' || j.stage === 'applied')) {
      var terminal = false;
      try { terminal = (typeof isJobTerminal === 'function') ? isJobTerminal(j) : ['accepted', 'rejected', 'ghosted', 'withdrawn'].indexOf(j.stage) >= 0; } catch (e) {}
      if (!terminal) {
        j.stageHistory = Array.isArray(j.stageHistory) ? j.stageHistory : [];
        j.stageHistory.push({ stage: 'ghosted', at: Date.now() });
        j.stage = 'ghosted';
      }
    }
  }
  function validEmail(v) { return (typeof isValidEmail === 'function') ? isValidEmail(v) : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim()); }
  function isHandle(v) { return (typeof isDiscordHandle === 'function') ? isDiscordHandle(v) : /^@[A-Za-z0-9_.-]{2,32}$/.test(String(v || '').trim()); }
  function jobEmailOf(j) {
    var a = String(j.contactInfo || '').trim(), b = String(j.email || '').trim();
    if (validEmail(a)) return a;
    if (validEmail(b)) return b;
    return '';
  }
  function jobDiscordOf(j) {
    var raw = String(j.contato_discord || j.contactInfo || j.email || '').trim();
    if (!raw) return '';
    if (validEmail(raw)) return '';
    return isHandle(raw) ? raw.replace(/^discord:/i, '') : '';
  }
  // v196: contato canônico da vaga. E-mail válido tem prioridade; se não houver,
  // handle/canal vai para contato_info e canal, nunca para o campo email.
  function jobContactChannel(j) {
    var email = jobEmailOf(j);
    var discord = jobDiscordOf(j);
    var raw = String(j.contactInfo || j.email || '').trim();
    if (email) return { email: email, discord: discord, info: email, canal: 'email' };
    if (discord) return { email: '', discord: discord, info: discord, canal: 'discord' };
    if (raw && !validEmail(raw)) return { email: '', discord: '', info: raw, canal: 'outro' };
    return { email: '', discord: '', info: '', canal: '' };
  }
  function jobFollowUpBlock(j) {
    var terminal = false;
    try { terminal = (typeof isJobTerminal === 'function') ? isJobTerminal(j) : ['accepted', 'rejected', 'ghosted', 'withdrawn'].indexOf(j.stage) >= 0; } catch (e) {}
    if (terminal || ['accepted', 'rejected', 'ghosted', 'withdrawn'].indexOf(j.stage) >= 0) return 'closed';
    if (j.stage === 'prospect') return 'not_applied';
    var max = (typeof JOB_FOLLOWUP_MAX !== 'undefined') ? JOB_FOLLOWUP_MAX : 2;
    if (jobFollowUpsDone(j) >= max) return 'exhausted';
    if (j.firstResponseAt || ['screening', 'interview', 'challenge', 'offer', 'negotiation'].indexOf(j.stage) >= 0) return 'responded';
    var cc = jobContactChannel(j);
    var plat = String(j.platform || '').toLowerCase().replace(/^@/, '');
    var board = /yt\s?jobs|ytjobs|roster|upwork/.test(plat);
    if (!cc.info) return 'no_contact';
    if (board && !cc.email && !cc.discord) return 'no_contact';
    return '';
  }
  function jobFollowUpEligible(j) { return jobFollowUpBlock(j) === ''; }
  function jobOut(j) {
    var prNames = ['alta', 'media', 'baixa'];
    var o = { id: j.id, client: j.client, role: j.role || '', stage: j.stage, priority: j.priority };
    if (j.platform) o.platform = j.platform;
    if (j.area) o.area = j.area;
    if (j.subarea) o.subarea = j.subarea;
    if (j.ticket) o.ticket = j.ticket;
    var contact = j.contactName || j.contact || '';
    var cc = jobContactChannel(j);
    o.contact = contact || '';
    o.contactInfo = cc.info;
    o.email = cc.email;
    o.email_valid = !!cc.email;
    o.contato_info = cc.info;
    o.canal = cc.canal;
    o.contato_canal = cc.canal;
    o.contato_discord = cc.discord;
    o.tem_contato = !!cc.info;
    if (j.notes) o.notes = j.notes;
    var lc = jobLastContact(j); if (lc) o.lastContact = lc;
    o.followUpsDone = jobFollowUpsDone(j);
    o.cycleFollowUps = jobFollowUpsDone(j);
    o.everResponded = jobEverResponded(j);
    o.ghostedAfterResponse = jobGhostedAfterReply(j);
    try {
      var lrs = (typeof jobLastResponseStage === 'function') ? jobLastResponseStage(j) : null;
      if (lrs && lrs.id) o.lastResponseStage = lrs.id;
    } catch (e) {}
    o.daysInStage = jobDaysInStage(j);
    o.followUpStatus = jobFollowUpStatus(j);
    var block = jobFollowUpBlock(j);
    o.followUpEligible = block === '';
    if (block) o.followUpBlock = block;
    var maxFu = (typeof JOB_FOLLOWUP_MAX !== 'undefined') ? JOB_FOLLOWUP_MAX : 2;
    var terminal = false;
    try { terminal = (typeof isJobTerminal === 'function') ? isJobTerminal(j) : ['accepted', 'rejected', 'ghosted', 'withdrawn'].indexOf(j.stage) >= 0; } catch (e) {}
    if (j.nextFollowUp && !terminal && jobFollowUpsDone(j) < maxFu && o.followUpStatus !== 'terminal' && o.followUpStatus !== 'none') o.nextFollowUp = j.nextFollowUp;
    if (j.url) o.url = j.url;
    if (j.foundAt) o.foundAt = new Date(j.foundAt).toISOString();
    if (j.appliedAt) o.appliedAt = new Date(j.appliedAt).toISOString();
    if (j.firstResponseAt) o.firstResponseAt = new Date(j.firstResponseAt).toISOString();
    // Contrato v2 (Triagem/Ateliê): aliases em português completos para exportação e leitura externa.
    o.atelier_id = j.id;
    o.cliente = j.client || '';
    o.vaga = j.role || '';
    o.link = j.url || '';
    o.estagio = j.stage || 'prospect';
    o.prioridade = prNames[+j.priority] || 'media';
    o.ticket = Number(j.ticket) || 0;
    o.email = cc.email;
    o.email_valid = !!cc.email;
    o.contato_info = cc.info;
    o.canal = cc.canal;
    o.contato_canal = cc.canal;
    o.contato_discord = cc.discord;
    o.contato = contact || '';
    o.tem_contato = !!cc.info;
    o.origem = 'atelier';
    return o;
  }
  function vagasFilter(opts) {
    opts = opts || {};
    var stageId = null;
    var stageRaw = opts.stage || opts.estagio;
    if (stageRaw) {
      try { if (typeof jobStageFromToken === 'function') stageId = jobStageFromToken(String(stageRaw)); } catch (e) {}
      if (!stageId) stageId = String(stageRaw).toLowerCase();
    }
    var fu = null;
    var fuRaw = String(opts.followup || opts.followUp || '').toLowerCase();
    if (fuRaw) {
      var map = { vencido: 'overdue', atrasado: 'overdue', overdue: 'overdue', hoje: 'today', today: 'today', futuro: 'scheduled', agendado: 'scheduled', scheduled: 'scheduled', emdia: 'scheduled', sem: 'none', nenhum: 'none', none: 'none', todas: null, all: null, '': null };
      if (!(fuRaw in map)) return { error: err('invalid_args', 'followup inválido. Use vencido, hoje, futuro/agendado, sem ou todas.', { followup: fuRaw }) };
      fu = map[fuRaw];
    }
    var pr = null;
    var prRaw = opts.priority != null ? String(opts.priority).toLowerCase() : '';
    if (prRaw && prRaw !== 'all' && prRaw !== 'todas') {
      var pm = { '0': 0, alta: 0, high: 0, a: 0, '1': 1, media: 1, média: 1, medium: 1, m: 1, '2': 2, baixa: 2, low: 2, b: 2 };
      if (!(prRaw in pm)) return { error: err('invalid_args', 'priority inválida. Use alta/media/baixa (ou 0/1/2).', { priority: prRaw }) };
      pr = pm[prRaw];
    }
    var fuCount = null;
    var fcRaw = opts.followupCount != null ? String(opts.followupCount).toLowerCase().trim() : '';
    if (fcRaw && fcRaw !== 'all' && fcRaw !== 'todas') {
      if (fcRaw === '0') fuCount = 0;
      else if (fcRaw === '1') fuCount = 1;
      else if (fcRaw === '2' || fcRaw === 'sem_resposta' || fcRaw === 'semresposta' || fcRaw === 'ghosted') fuCount = 2;
      else return { error: err('invalid_args', 'followupCount inválido. Use 0, 1, 2 ou sem_resposta.', { followupCount: fcRaw }) };
    }
    var ghostSub = null;
    var gsRaw = opts.ghostSub != null ? String(opts.ghostSub).toLowerCase().trim() : '';
    if (gsRaw && gsRaw !== 'all' && gsRaw !== 'todas') {
      if (gsRaw === 'cold' || gsRaw === 'frio' || gsRaw === 'nunca') ghostSub = 'cold';
      else if (gsRaw === 'after_reply' || gsRaw === 'pos_conversa' || gsRaw === 'posconversa' || gsRaw === 'respondeu') ghostSub = 'after_reply';
      else return { error: err('invalid_args', 'ghostSub inválido. Use cold/frio ou after_reply/pos_conversa.', { ghostSub: gsRaw }) };
    }
    return { fn: function (j) {
      if (stageId && j.stage !== stageId) return false;
      if (fu && jobFollowUpStatus(j) !== fu) return false;
      // v195: followup=vencido só lista vagas elegíveis (aplicada, aberta, com contato direto, abaixo de 2/2 e sem resposta).
      if (fu === 'overdue' && !jobFollowUpEligible(j)) return false;
      if (fuCount === 0 && (['accepted', 'rejected', 'ghosted', 'withdrawn'].indexOf(j.stage) >= 0 || j.stage === 'prospect' || jobFollowUpsDone(j) !== 0)) return false;
      if (fuCount === 1 && (['accepted', 'rejected', 'ghosted', 'withdrawn'].indexOf(j.stage) >= 0 || j.stage === 'prospect' || jobFollowUpsDone(j) !== 1)) return false;
      if (fuCount === 2 && j.stage !== 'ghosted') return false;
      if (ghostSub === 'cold' && (j.stage !== 'ghosted' || jobEverResponded(j))) return false;
      if (ghostSub === 'after_reply' && !jobGhostedAfterReply(j)) return false;
      if (pr != null && (+j.priority) !== pr) return false;
      return true;
    } };
  }
  function resolveContactFields(emailRaw, contactRaw, discordRaw) {
    var email = '', info = '', disc = '';
    var e = String(emailRaw || '').trim();
    var c = String(contactRaw || '').trim();
    var d = String(discordRaw || '').trim();
    if (e) {
      if (validEmail(e)) email = e;
      else if (isHandle(e)) { if (!d) d = e; }
      else if (e.indexOf('@') >= 0) return { error: 'invalid_email', message: 'E-mail inválido: ' + e + '. Use um endereço como nome@dominio.com.' };
      else info = e;
    }
    if (c) {
      if (validEmail(c)) { if (!email) email = c; }
      else if (isHandle(c)) { if (!d) d = c; }
      else if (c.indexOf('@') >= 0) return { error: 'invalid_email', message: 'E-mail inválido: ' + c + '. Use um endereço como nome@dominio.com.' };
      else info = c;
    }
    if (d) {
      if (!isHandle(d) && !validEmail(d)) return { error: 'invalid_contact', message: 'Handle Discord inválido: ' + d + '. Use @usuario.' };
      if (!email) {
        var clean = String(d).replace(/^discord:/i, '');
        info = /^@/.test(clean) || /#\d{4}$/.test(clean) ? clean : '@' + clean.replace(/^@+/, '');
      }
    }
    if (email) info = email;
    return { email: email, contactInfo: info || (email || c || e || '') };
  }

  // --- HOJE completo: pending + done do dia + overdue + totals pela MESMA função da UI (sectionProgress) ---
  function todayData(s, ref, opts) {
    var tasks = aliveArr(s.tasks);
    var wr = weekRange(ref);
    var monMs = new Date(wr.from + 'T00:00:00').getTime();
    var doneFn = function (t) { return !!(t && t.done && t.doneAt && t.doneAt >= monMs); };
    var inScope = function (t) {
      try { if (typeof isClearedFromMetrics === 'function' && isClearedFromMetrics(t)) return false; } catch (e) {}
      return !t.done || doneFn(t);
    };
    var scope = tasks.filter(function (t) { return taskDateOf(t) === ref && inScope(t); });
    var pend = scope.filter(function (t) { return !t.done; }).sort(byDateThenOrder);
    var doneList = scope.filter(function (t) { return doneFn(t); }).sort(byDateThenOrder);
    var overdue = tasks.filter(function (t) { var d = taskDateOf(t); return !t.done && d && d < ref; }).sort(byDateThenOrder);
    var prog = null;
    try { if (typeof sectionProgress === 'function') prog = sectionProgress(scope, doneFn); } catch (e) {}
    if (!prog) {
      var wOf = function (t) { try { if (typeof taskWeight === 'function') return taskWeight(t); } catch (e) {} return t.est > 0 ? t.est : (t.subs || []).length ? t.subs.length * 15 : 15; };
      var tw = scope.reduce(function (a, t) { return a + wOf(t); }, 0);
      var dw = scope.filter(doneFn).reduce(function (a, t) { return a + wOf(t); }, 0);
      prog = { totalWeight: tw, doneWeight: dw, inProgressWeight: 0, pct: tw ? Math.round(dw / tw * 100) : 0 };
    }
    var wsNow = null;
    try { if (typeof weekStart === 'function') wsNow = weekStart().getTime(); } catch (e) {}
    var spent = scope.filter(function (t) { return !t.done || doneFn(t); }).reduce(function (a, t) {
      if (wsNow === monMs) { try { if (typeof taskMinutesThisWeek === 'function') return a + taskMinutesThisWeek(t); } catch (e) {} }
      return a + ((t.logs || []).filter(function (l) { return l.end != null && l.end >= monMs && l.end < monMs + 7 * 86400000; }).reduce(function (x, l) { return x + (+l.minutes || 0); }, 0));
    }, 0);
    var pendPage = page(pend.map(compactTask), opts);
    return {
      date: ref,
      items: pendPage.items, total: pendPage.total, count: pendPage.count, truncated: pendPage.truncated,
      pending: pendPage,
      doneToday: { total: doneList.length, items: doneList.map(compactTask) },
      overdue: page(overdue.map(compactTask), opts),
      totals: { estimateMin: prog.totalWeight, spentMin: spent, doneEstimateMin: prog.doneWeight, inProgressMin: prog.inProgressWeight, pct: prog.pct, pending: pend.length, done: doneList.length, total: scope.length }
    };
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
    var alias = { hoje: 'hoje', today: 'hoje', semana: 'semana', week: 'semana', atrasadas: 'atrasadas', overdue: 'atrasadas', fila: 'fila', queue: 'fila', projetos: 'projetos', projects: 'projetos', contatos: 'contatos', contacts: 'contatos', vagas: 'vagas', jobs: 'vagas', historico: 'historico', history: 'historico', historicosemana: 'historicoSemana', semanahistorico: 'historicoSemana', resumo: 'resumo', summary: 'resumo', status: 'resumo', tudo: 'resumo', all: 'resumo' };
    var sc = alias[key];
    if (!sc) return err('unknown_scope', 'Escopo desconhecido. Use: hoje, semana, atrasadas, fila, projetos, contatos, vagas, historico, resumo.', { scope: scope });

    if (sc === 'historico') return historySummary(opts);
    if (sc === 'historicoSemana') return historyWeek(opts);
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
      var vf = vagasFilter(opts);
      if (vf.error) return vf.error;
      var jobs = aliveArr(s.applications).map(jobOut).filter(vf.fn);
      return ok('vagas', page(jobs, opts));
    }

    var ref = opts.date && /^\d{4}-\d{2}-\d{2}$/.test(opts.date) ? opts.date : today;
    if (sc === 'hoje') return ok('hoje', todayData(s, ref, opts));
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
    if (sync) out.sync = { state: sync.stateLabel || sync.status || null, status: sync.status || null, pending: sync.pending != null ? sync.pending : null, confirmed: !!sync.synced, localDirty: !!sync.localDirty, lastError: sync.lastError || null, errorSince: sync.errorSince || null, lastSyncAt: sync.lastSyncAt || null, lastConfirmedAt: sync.lastConfirmedAt || null };
    try { var alog = lsGet(AUDIT_KEY, []); out.auditPending = (alog || []).filter(function (e) { return e && !e._remote; }).length; } catch (e) { out.auditPending = null; }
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
    var byTitle = tasks.filter(function (t) { return normTitle(t.t) === nt; });
    if (!byTitle.length) return null;
    var pend = byTitle.filter(function (t) { return !t.done; }).sort(byDateThenOrder);
    return pend.length ? pend[0] : byTitle.sort(byDateThenOrder)[0];
  }
  function resolveProj(ref) {
    if (!ref) return '';
    var s = getS(); var ps = aliveArr(s.projects);
    var p = ps.find(function (x) { return x.id === ref; }) || ps.find(function (x) { return normTitle(x.n) === normTitle(ref); }) || ps.find(function (x) { return normTitle(x.n).indexOf(normTitle(ref)) === 0; });
    return p ? p.id : '';
  }
  // v191: aceita também datas relativas (hoje, amanha, +7d, +2s, +1m, proximaSemana)
  // e dias da semana (segunda..domingo = próxima ocorrência). 'fila'/'queue' => null.
  function parseDateArg(v) {
    if (!v || v === 'fila' || v === 'queue') return v ? null : '';
    var str = String(v).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    var td = todayStr();
    var w = '';
    try { w = str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ''); } catch (e) { w = str.toLowerCase(); }
    if (w === 'hoje' || w === 'today' || w === 'agora') return td;
    if (w === 'amanha' || w === 'tomorrow' || w === '+1d' || w === '1d') return addDaysStr(td, 1);
    if (w === 'depoisdeamanha' || w === '+2d' || w === '2d') return addDaysStr(td, 2);
    if (w === 'proximasemana' || w === 'proxima-semana' || w === 'semanaquevem' || w === 'semana' || w === '+7d' || w === '7d' || w === '+1s' || w === '+1sem') return addDaysStr(td, 7);
    var dm = w.match(/^\+(\d+)(d|dias?|s|sem|semanas?|m|mes|meses?)$/);
    if (dm) {
      var n = parseInt(dm[1], 10) || 0; var un = dm[2];
      if (/^d/.test(un)) return addDaysStr(td, n);
      if (/^s/.test(un)) return addDaysStr(td, 7 * n);
      var base = parseIsoLocal ? parseIsoLocal(td) : new Date(td + 'T00:00:00');
      if (!base) base = new Date(td + 'T00:00:00');
      var day0 = base.getDate(); base.setDate(1); base.setMonth(base.getMonth() + n);
      var last = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
      base.setDate(Math.min(day0, last));
      return base.getFullYear() + '-' + String(base.getMonth() + 1).padStart(2, '0') + '-' + String(base.getDate()).padStart(2, '0');
    }
    var WD = { domingo: 6, dom: 6, segunda: 0, seg: 0, terca: 1, ter: 1, quarta: 2, qua: 2, quinta: 3, qui: 3, sexta: 4, sex: 4, sabado: 5, sab: 5 };
    if (w in WD) {
      var d0 = parseIsoLocal ? parseIsoLocal(td) : new Date(td + 'T00:00:00');
      if (d0) {
        var cur = (d0.getDay() + 6) % 7;
        var diff = (WD[w] - cur + 7) % 7; if (diff === 0) diff = 7;
        return addDaysStr(td, diff);
      }
    }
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
    syncAuditEntry(entry);
    return entry;
  }
  // Auditoria sincronizada (Supabase, RLS): grava antes/depois na tabela
  // agent_audit_log com a sessão do dono. Append-only por operationId (upsert
  // idempotente). Sem rede/tabela ainda (pré-migration): falha silenciosa e a
  // cópia local segue válida; na próxima abertura as pendentes são reenviadas.
  function auditRemoteRow(entry, userId) {
    var before = entry.before || null;
    try { if (before && entry.entityType === 'tasks') before = compactTask(before); else if (before && entry.entityType === 'applications') before = jobOut(before); } catch (e) {}
    return {
      user_id: userId, id: entry.operationId, operation_id: entry.operationId, op: entry.op,
      entity_type: entry.entityType, entity_id: entry.entityId, actor: entry.actor,
      before: before, after: entry.after || null, xp_before: entry.xpBefore || null,
      at: entry.at, undone: !!entry.undone, undone_at: entry.undoneAt || null,
      client_created_at: entry.operationId ? Date.now() : Date.now()
    };
  }
  function syncAuditEntry(entry) {
    if (!entry || entry._remote || !entry.operationId) return;
    try {
      var w = (typeof window !== 'undefined') ? window : null;
      if (!w || !w.__auth || typeof w.__auth.getClient !== 'function') return;
      var u = authUser(); if (!u || !u.id) return;
      w.__auth.getClient().then(function (client) {
        if (!client) return null;
        return client.from('agent_audit_log').upsert(auditRemoteRow(entry, u.id), { onConflict: 'user_id,id' });
      }).then(function (res) {
        if (res && !res.error) {
          var log = lsGet(AUDIT_KEY, []);
          for (var i = 0; i < log.length; i++) if (log[i].operationId === entry.operationId) log[i]._remote = true;
          lsSet(AUDIT_KEY, log);
        }
      }).catch(function () {});
    } catch (e) {}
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
  function finishWrite(op, operationId, entityType, entityId, before, xpBefore, data, extraAudit) {
    var s = getS();
    var after = null;
    if (entityType === 'tasks') { var t = (s.tasks || []).find(function (x) { return x.id === entityId; }); after = t ? compactTask(t) : null; }
    if (entityType === 'applications') { var jb = (s.applications || []).find(function (x) { return x.id === entityId; }); after = jb ? jobOut(jb) : null; }
    if (entityType === 'goals') { var gg = (s.goals || []).find(function (x) { return x.id === entityId; }); after = gg ? clone(gg) : null; }
    var audit = {
      operationId: operationId, op: op, entityType: entityType, entityId: entityId,
      actor: (authUser() && authUser().id) || 'local-session',
      at: nowIso(), before: before ? clone(before) : null, after: after,
      xpBefore: xpBefore || null
    };
    // v191: operações compostas (duplicar em lote, concluir recorrente criando a
    // próxima, repetir/parar série) registram os ids criados e os irmãos alterados
    // para o desfazer restaurar tudo — não só a entidade principal.
    if (extraAudit && Array.isArray(extraAudit.createdTaskIds) && extraAudit.createdTaskIds.length) audit.createdTaskIds = extraAudit.createdTaskIds.slice();
    if (extraAudit && Array.isArray(extraAudit.related) && extraAudit.related.length) audit.related = extraAudit.related.map(function (r) { var o = { id: r.id, before: r.before ? clone(r.before) : null }; if (r.collection) o.collection = r.collection; return o; });
    auditAdd(audit);
    data = data || {};
    data.operationId = operationId;
    if (entityId) data.entityId = entityId;
    data.audit = { op: op, at: audit.at, before: before ? (entityType === 'tasks' ? compactTask(before) : (entityType === 'applications' ? jobOut(before) : before)) : null, after: after };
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

  // v191: recorrência, duplicação e séries — helpers compartilhados com logica.js
  function recurrenceInput(args) {
    if (!args) return null;
    var src = args.recorrencia != null ? args.recorrencia : (args.recurrence != null ? args.recurrence : null);
    if (src && typeof src === 'object') return src;
    var f = src != null ? src : (args.frequencia != null ? args.frequencia : (args.freq != null ? args.freq : (args.repetir != null ? args.repetir : null)));
    var days = args.dias != null ? args.dias : (args.days != null ? args.days : (args.diasSemana != null ? args.diasSemana : (args.weekdays != null ? args.weekdays : undefined)));
    if ((f == null || f === '') && days === undefined) return null;
    var out = { freq: f, interval: args.intervalo != null ? args.intervalo : (args.interval != null ? args.interval : undefined), until: args.ate != null ? args.ate : (args.until != null ? args.until : (args.fim != null ? args.fim : '')) };
    if (days !== undefined) out.days = days;
    return out;
  }
  function seriesSnapshot(t) {
    var s = getS(); if (!s || !t) return [];
    var sid = (t.recurrence && t.recurrence.seriesId) || t.id;
    return aliveArr(s.tasks).filter(function (x) { return x === t || (x.recurrence && (x.recurrence.seriesId || x.id) === sid); }).map(function (x) { return { id: x.id, before: clone(x) }; });
  }
  function seriesRelated(snap, mainId) {
    var s = getS(); if (!s) return [];
    return (snap || []).filter(function (r) { return r.id !== mainId; }).map(function (r) {
      var cur = (s.tasks || []).find(function (x) { return x.id === r.id; });
      return { id: r.id, before: r.before, after: cur ? compactTask(cur) : null };
    });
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
    var recIn = recurrenceInput(args);
    var createdIds = [];
    var extraOut = { task: compactTask(mk) };
    if (recIn) {
      var parsedRec = (typeof recurrenceFromInput === 'function') ? recurrenceFromInput(recIn) : { ok: false, error: 'unavailable' };
      var setRec = parsedRec.ok && (typeof setTaskRecurrence === 'function') ? setTaskRecurrence(mk, parsedRec) : null;
      if (!setRec || !setRec.ok) {
        s.tasks = s.tasks.filter(function (x) { return x !== mk; });
        return err('invalid_args', 'Recorrência inválida: ' + ((setRec && setRec.error) || parsedRec.error || 'invalid') + '. Use freq=diario|semanal|quinzenal|mensal e ate=YYYY-MM-DD (opcional).');
      }
      touchTask(mk);
      createdIds = (setRec.created || []).map(function (x) { return x.id; });
      extraOut.task = compactTask(mk);
      if (createdIds.length) {
        extraOut.scheduledCount = createdIds.length;
        extraOut.nextDates = (setRec.created || []).map(function (x) { return taskDateOf(x); });
      }
    }
    return finishWrite('criarTarefa', b.operationId, 'tasks', mk.id, null, captureXp(s), extraOut, createdIds.length ? { createdTaskIds: createdIds } : null);
  }
  function wEditarTarefa(args) {
    var b = beginWrite('editarTarefa', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); var f = needTask(args); if (f.error) return f.error;
    var t = f.task, before = clone(t), xpB = captureXp(s);
    var patch = args.patch || args;
    var recIn = recurrenceInput(args) || recurrenceInput(patch);
    var seriesSnap = recIn ? seriesSnapshot(t) : null;
    if (patch.titulo || patch.title || patch.t) t.t = String(patch.titulo || patch.title || patch.t).trim();
    if (patch.descricao || patch.desc) t.desc = patch.descricao || patch.desc;
    if (patch.prioridade != null || patch.pr != null) t.pr = parseInt(patch.prioridade != null ? patch.prioridade : patch.pr, 10);
    if (patch.estimativaMin != null || patch.est != null) t.est = parseInt(patch.estimativaMin != null ? patch.estimativaMin : patch.est, 10) || 0;
    if (patch.area) t.area = patch.area;
    if (patch.projeto || patch.proj) { var pid = resolveProj(patch.projeto || patch.proj); if (!pid) return err('invalid_args', 'Projeto não encontrado.'); t.proj = pid; }
    if (patch.prazo || patch.due) t.due = patch.prazo || patch.due;
    if (patch.data || patch.date || patch.data === 'fila') { var d = parseDateArg(patch.data || patch.date); if (d === '') return err('invalid_args', 'Data inválida.'); setDate(t, d); t.order = d ? orderFor(d, s, t.id) : 0; }
    var editCreatedIds = [];
    if (recIn) {
      var wrec = String((typeof recIn === 'object' ? (recIn.freq != null ? recIn.freq : recIn.frequencia) : recIn) || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (['none', 'off', 'nunca', 'nao', 'parar', 'remover'].indexOf(wrec) >= 0) {
        try { stopTaskRecurrence(t); } catch (e) {}
      } else {
        var pr = recurrenceFromInput(recIn);
        var sr = pr.ok ? setTaskRecurrence(t, pr) : null;
        if (!sr || !sr.ok) {
          (seriesSnap || []).forEach(function (r) { var cur = (s.tasks || []).find(function (x) { return x.id === r.id; }); if (cur) { Object.keys(cur).forEach(function (k) { delete cur[k]; }); Object.assign(cur, clone(r.before)); } });
          return err('invalid_args', 'Recorrência inválida: ' + ((sr && sr.error) || pr.error || 'invalid') + '.');
        }
        editCreatedIds = (sr.created || []).map(function (x) { return x.id; });
      }
    }
    touchTask(t);
    var editExtra = recIn ? { createdTaskIds: editCreatedIds, related: seriesRelated(seriesSnap, t.id) } : null;
    return finishWrite('editarTarefa', b.operationId, 'tasks', t.id, before, xpB, { task: compactTask(t) }, editExtra);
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
    var createdTail = null;
    try { if (typeof createNextOccurrence === 'function') createdTail = createNextOccurrence(t); } catch (e) { createdTail = null; }
    var upcoming = [];
    try { if (typeof pendingSeriesSiblings === 'function') upcoming = pendingSeriesSiblings(t).sort(byDateThenOrder); } catch (e) { upcoming = []; }
    var nextT = upcoming[0] || createdTail || null;
    var out = { task: compactTask(t) };
    if (nextT) { out.nextTask = compactTask(nextT); out.nextTaskId = nextT.id; }
    return finishWrite('concluirTarefa', b.operationId, 'tasks', t.id, before, xpB, out, createdTail ? { createdTaskIds: [createdTail.id] } : null);
  }
  function wDuplicarTarefa(args) {
    var b = beginWrite('duplicarTarefa', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); var f = needTask(args); if (f.error) return f.error;
    var src = f.task, xpB = captureXp(s);
    var rawTarget = args.para != null ? args.para : (args.destino != null ? args.destino : (args.dia != null ? args.dia : (args.data != null ? args.data : (args.date != null ? args.date : (args.target != null ? args.target : undefined)))));
    var target;
    if (rawTarget === undefined) target = taskDateOf(src);
    else {
      target = parseDateArg(rawTarget);
      if (target === '') return err('invalid_args', 'Data de destino inválida: ' + rawTarget + '. Use YYYY-MM-DD, dd/mm/aaaa, hoje, amanha, +7d, segunda..domingo, proximaSemana ou fila.');
    }
    if (typeof duplicateTaskTo === 'function') {
      var copy = duplicateTaskTo(src, target, { keepRecurrence: false });
      if (!copy) return err('invalid_args', 'Data de destino inválida.');
      return finishWrite('duplicarTarefa', b.operationId, 'tasks', copy.id, null, xpB, { task: compactTask(copy), fromId: src.id, targetDate: target || 'fila', createdTaskIds: [copy.id] });
    }
    var cp = clone(src);
    cp.id = newId(); cp.done = false; cp.doneAt = null; cp.xpClaimed = false; cp.next = false;
    cp.logs = []; cp.postponedCount = 0; cp.lastPostponedAt = null; cp.recurrence = null; cp.deletedAt = null;
    cp.createdAt = Date.now(); cp.updatedAt = Date.now();
    cp.subs = (src.subs || []).filter(function (x) { return !x.deletedAt; }).map(function (x) { var c = clone(x); c.id = newId(); c.d = false; c.xpClaimed = false; c.logs = []; c.deletedAt = null; return c; });
    setDate(cp, target || null); cp.order = target ? orderFor(target, s) : aliveArr(s.tasks).filter(function (x) { return !taskDateOf(x); }).length;
    s.tasks.push(cp);
    return finishWrite('duplicarTarefa', b.operationId, 'tasks', cp.id, null, xpB, { task: compactTask(cp), fromId: src.id, targetDate: target || 'fila', createdTaskIds: [cp.id] });
  }
  function wRepetirTarefa(args) {
    var b = beginWrite('repetirTarefa', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); var f = needTask(args); if (f.error) return f.error;
    var t = f.task, before = clone(t), xpB = captureXp(s);
    var input = recurrenceInput(args) || args;
    var pr = (typeof recurrenceFromInput === 'function') ? recurrenceFromInput(input) : { ok: false, error: 'unavailable' };
    if (!pr.ok) return err('invalid_args', 'repetirTarefa: ' + pr.error + '. Use freq/frequencia=diario|semanal|quinzenal|mensal, intervalo (1..52) e ate (opcional).');
    var snap = seriesSnapshot(t);
    var sr = (typeof setTaskRecurrence === 'function') ? setTaskRecurrence(t, pr) : null;
    if (!sr || !sr.ok) return err('invalid_args', 'repetirTarefa: ' + ((sr && sr.error) || 'invalid') + '.');
    var createdIds = (sr.created || []).map(function (x) { return x.id; });
    var nextDates = (sr.created || []).map(function (x) { return taskDateOf(x); });
    touchTask(t);
    return finishWrite('repetirTarefa', b.operationId, 'tasks', t.id, before, xpB, {
      task: compactTask(t),
      scheduledToday: !!sr.scheduledToday,
      createdCount: createdIds.length,
      createdTaskIds: createdIds,
      nextDates: nextDates,
      note: 'Próximas ocorrências agendadas automaticamente no horizonte da série (ids determinísticos rec_<serie>_<data>).'
    }, { createdTaskIds: createdIds, related: seriesRelated(snap, t.id) });
  }
  function wPararRecorrencia(args) {
    var b = beginWrite('pararRecorrencia', args, 'pararrecorrencia'); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); var f = needTask(args); if (f.error) return f.error;
    var t = f.task, before = clone(t), xpB = captureXp(s);
    if (!t.recurrence) return finishWrite('pararRecorrencia', b.operationId, 'tasks', t.id, before, xpB, { task: compactTask(t), stopped: 0, removedFuture: 0, note: 'A tarefa não tinha recorrência.' });
    var snap = seriesSnapshot(t);
    var det = { stopped: 0, removedIds: [] };
    try {
      if (typeof stopTaskRecurrenceDetails === 'function') det = stopTaskRecurrenceDetails(t);
      else if (typeof stopTaskRecurrence === 'function') det.stopped = stopTaskRecurrence(t);
    } catch (e) { det = { stopped: 0, removedIds: [] }; }
    touchTask(t);
    return finishWrite('pararRecorrencia', b.operationId, 'tasks', t.id, before, xpB, { task: compactTask(t), stopped: det.stopped, removedFuture: det.removedIds.length }, { related: seriesRelated(snap, t.id) });
  }

  function wRegistrarVaga(args) {
    var b = beginWrite('registrarVaga', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var client = String(args.cliente || args.client || args.empresa || '').trim();
    if (!client) return err('invalid_args', 'registrarVaga exige cliente/empresa.');
    var url = String(args.url || args.link || '').trim();
    var role = String(args.cargo || args.role || args.vaga || '').trim();
    var rc = resolveContactFields(args.email, args.contato_info != null ? args.contato_info : args.contactInfo, args.contato_discord || args.discord);
    if (rc.error) return err(rc.error, rc.message);
    var contactInfo = rc.contactInfo;
    var dup = aliveArr(s.applications).find(function (j) {
      var sameUrl = url && String(j.url || '').toLowerCase().replace(/\/$/, '') === url.toLowerCase().replace(/\/$/, '');
      return sameUrl || (normTitle(j.client) === normTitle(client) && normTitle(j.role || '') === normTitle(role));
    });
    if (dup) return finishWrite('registrarVaga', b.operationId, 'applications', dup.id, clone(dup), captureXp(s), { job: jobOut(dup), deduped: true, note: 'Vaga com mesma URL ou cliente+cargo já existe.' });
    var job = null;
    var lcArg = args.ultimoContato || args.lastContact || args.ultimo_contato || '';
    var lcParsed = lcArg ? parseDateArg(lcArg) : '';
    if (lcParsed === '') lcParsed = '';
    var prioArg = args.prioridade != null ? args.prioridade : (args.priority != null ? args.priority : 1);
    var prioVal = (typeof jobPriorityValue === 'function') ? jobPriorityValue(prioArg) : (parseInt(prioArg, 10) || 0);
    try { if (typeof mkJob === 'function') job = mkJob({ client: client, role: role, url: url, platform: args.plataforma || args.platform || '', area: args.area || '', subarea: args.subarea || '', ticket: parseFloat(args.ticket) || 0, priority: prioVal, stage: args.estagio || args.stage || 'prospect', notes: args.notas || args.notes || '', contactName: args.contato || args.contact || args.contactName || '', contactInfo: contactInfo, nextFollowUp: args.proximoFollowUp || args.nextFollowUp || '', lastContact: lcParsed || '', followUpsDone: parseInt(args.followUpsDone || args.followupFeitos || 0, 10) || 0 }); } catch (e) {}
    if (!job) return err('mk_unavailable', 'Não foi possível registrar a vaga (mkJob indisponível).');
    enforceFollowUpCap(job, true);
    s.applications.push(job);
    return finishWrite('registrarVaga', b.operationId, 'applications', job.id, null, captureXp(s), { job: jobOut(job) });
  }
  function findJob(ref) {
    var s = getS(); if (!s || !ref) return null;
    var jobs = aliveArr(s.applications);
    return jobs.find(function (j) { return j.id === ref; }) || jobs.find(function (j) { return normTitle(j.client) === normTitle(ref) || normTitle(j.role || '') === normTitle(ref); }) || null;
  }
  function touchJob(j) { try { if (typeof touch === 'function') touch(j); else j.updatedAt = Date.now(); } catch (e) { j.updatedAt = Date.now(); } }
  function wEditarVaga(args) {
    var b = beginWrite('editarVaga', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var ref = args.id || args.jobId || args.cliente || args.client || '';
    var j = findJob(ref);
    if (!j) return err('not_found', 'Vaga não encontrada: ' + (ref || '(sem id/cliente)'));
    var patch = args.patch || args;
    var before = clone(j), xpB = captureXp(s);
    if (patch.cliente || patch.client) j.client = String(patch.cliente || patch.client).trim();
    if (patch.cargo || patch.role) j.role = String(patch.cargo || patch.role).trim();
    if (patch.url != null) j.url = String(patch.url).trim();
    if (patch.plataforma || patch.platform) j.platform = patch.plataforma || patch.platform;
    if (patch.area != null) j.area = patch.area;
    if (patch.subarea != null) j.subarea = patch.subarea;
    if (patch.ticket != null) j.ticket = parseFloat(patch.ticket) || 0;
    if (patch.prioridade != null || patch.priority != null) j.priority = parseInt(patch.prioridade != null ? patch.prioridade : patch.priority, 10) || 0;
    if (patch.contato || patch.contact || patch.contactName) j.contactName = patch.contato || patch.contact || patch.contactName;
    if (patch.email != null || patch.contato_info != null || patch.contactInfo != null || patch.contato_discord != null) {
      var rcp = resolveContactFields(patch.email != null ? patch.email : '', patch.contato_info != null ? patch.contato_info : (patch.contactInfo != null ? patch.contactInfo : ''), patch.contato_discord);
      if (rcp.error) return err(rcp.error, rcp.message);
      j.contactInfo = rcp.contactInfo;
    }
    if (patch.notas != null || patch.notes != null) j.notes = patch.notas != null ? patch.notas : patch.notes;
    if (patch.proximoFollowUp != null || patch.nextFollowUp != null) j.nextFollowUp = String(patch.proximoFollowUp != null ? patch.proximoFollowUp : patch.nextFollowUp).trim();
    var lc = patch.ultimoContato || patch.lastContact;
    if (lc != null) {
      if (lc === '') { j.lastContact = ''; }
      else { var lp = parseDateArg(lc); if (lp === '') return err('invalid_args', 'lastContact inválido. Use YYYY-MM-DD ou dd/mm/aaaa.'); j.lastContact = lp; j.lastInteractionAt = new Date(lp + 'T12:00:00').getTime(); }
    }
    if (patch.followUpsDone != null || patch.followupFeitos != null) { var fd = parseInt(patch.followUpsDone != null ? patch.followUpsDone : patch.followupFeitos, 10); if (!isFinite(fd) || fd < 0) return err('invalid_args', 'followUpsDone deve ser inteiro >= 0.'); j.followUpsDone = fd; }
    var stg = patch.estagio || patch.stage;
    if (stg && stg !== j.stage) { try { if (typeof changeJobStage === 'function') changeJobStage(j, stg); else { j.stage = stg; } } catch (e) { j.stage = stg; } }
    enforceFollowUpCap(j, !stg);
    touchJob(j);
    return finishWrite('editarVaga', b.operationId, 'applications', j.id, before, xpB, { job: jobOut(j) });
  }
  function wRegistrarFollowUp(args) {
    var b = beginWrite('registrarFollowUp', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var ref = args.id || args.jobId || args.cliente || args.client || '';
    var j = findJob(ref);
    if (!j) return err('not_found', 'Vaga não encontrada: ' + (ref || '(sem id/cliente)'));
    var before = clone(j), xpB = captureXp(s);
    var prevCount = jobFollowUpsDone(before);
    var maxFu = (typeof JOB_FOLLOWUP_MAX !== 'undefined') ? JOB_FOLLOWUP_MAX : 2;
    if (prevCount >= maxFu) return err('limit_reached', 'Limite de 2 follow-ups atingido para esta vaga. Mova o estágio manualmente se quiser reabrir.');
    var used = false;
    var note = args.nota || args.note || '';
    var channel = args.canal || args.channel || '';
    try { if (typeof recordJobInteraction === 'function') { used = recordJobInteraction(j, { note: note, channel: channel, silent: true }); } } catch (e) {}
    if (!used) {
      var rawDone = (typeof j.followUpsDone === 'number' && isFinite(j.followUpsDone)) ? j.followUpsDone : 0;
      j.lastInteractionAt = Date.now();
      j.lastContact = todayStr();
      j.followUpsDone = Math.max(rawDone, prevCount) + 1;
      j.interactions = j.interactions || [];
      j.interactions.unshift({ at: Date.now(), note: String(note || '').trim() || ('Follow-up ' + (prevCount + 1) + '/' + maxFu), kind: 'followup', step: prevCount + 1, channel: String(channel || '').trim(), stage: j.stage });
      if (prevCount + 1 >= maxFu) {
        j.stageHistory = Array.isArray(j.stageHistory) ? j.stageHistory : [];
        j.stageHistory.push({ stage: 'ghosted', at: Date.now() });
        j.stage = 'ghosted';
        j.nextFollowUp = '';
      } else {
        try { if (typeof updateJobNextFollowUp === 'function') updateJobNextFollowUp(j); } catch (e) {}
      }
    }
    touchJob(j);
    return finishWrite('registrarFollowUp', b.operationId, 'applications', j.id, before, xpB, { job: jobOut(j), followUpsDone: jobFollowUpsDone(j) });
  }
  /* =========================================================
     METAS (v201) — leitura, acompanhamento e escrita completas
     Espelha a aba Metas: listar/detalhar, lacunas, modelos,
     criar, editar campos, status/foco, marcos, aportes, hábito,
     check-in, vínculos, tarefa de hoje e relatório Markdown.
     ========================================================= */
  function normLoose(v) { return String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  function numArg(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var str = String(v == null ? '' : v).trim();
    if (!str) return NaN;
    str = str.replace(/[^\d,.-]/g, '');
    if (str.indexOf(',') >= 0 && str.indexOf('.') >= 0) str = str.replace(/\./g, '').replace(',', '.');
    else if (str.indexOf(',') >= 0) str = str.replace(',', '.');
    var n = Number(str);
    return isFinite(n) ? n : NaN;
  }
  function boolArg(v) {
    if (typeof v === 'boolean') return v;
    var s = normLoose(v);
    if (['true', '1', 'sim', 's', 'yes', 'y', 'on'].indexOf(s) >= 0) return true;
    if (['false', '0', 'nao', 'n', 'no', 'off'].indexOf(s) >= 0) return false;
    return null;
  }
  function goalStatusLabel(st) { return ({ active: 'Ativa', paused: 'Pausada', done: 'Concluída', archived: 'Arquivada' })[st] || st || 'Ativa'; }
  function goalConfLabel(c) { return ({ on_track: 'No trilho', risk: 'Atenção', off: 'Travada' })[c] || c || 'No trilho'; }
  function goalKindById(id) { try { if (typeof GOAL_KINDS !== 'undefined') { var k = GOAL_KINDS.find(function (x) { return x.id === id; }); if (k) return k; } } catch (e) {} return { id: id, n: id || 'Marco', short: id || 'Marco' }; }
  function goalHorizonById(id) { try { if (typeof GOAL_HORIZONS !== 'undefined') { var k = GOAL_HORIZONS.find(function (x) { return x.id === id; }); if (k) return k; } } catch (e) {} return { id: id, n: id || 'Anual', short: id || 'Anual' }; }
  function normGoalKindArg(v) {
    var s = normLoose(v).replace(/[^a-z]/g, '');
    if (!s) return '';
    if (['milestone', 'marco', 'marcos', 'projeto', 'projetos', 'project'].indexOf(s) >= 0) return 'milestone';
    if (['purchase', 'compra', 'compras', 'financeira', 'financeiro'].indexOf(s) >= 0) return 'purchase';
    if (['numeric', 'numerica', 'numerico', 'numero', 'numeros'].indexOf(s) >= 0) return 'numeric';
    if (['habit', 'habito', 'habitos', 'habitosemanal', 'rotina'].indexOf(s) >= 0) return 'habit';
    if (['learning', 'estudo', 'estudos', 'aprendizado', 'skill', 'habilidade', 'habilidades'].indexOf(s) >= 0) return 'learning';
    return null;
  }
  function normGoalHorizonArg(v) {
    var s = normLoose(v).replace(/[^a-z0-9]/g, '');
    if (!s) return '';
    if (['sprint', 'curto', 'curtoprazo', '30', '30d', '30dias', 'mensal', 'mes'].indexOf(s) >= 0) return 'sprint';
    if (['quarter', 'ciclo', '90', '90d', '90dias', 'trimestre', 'trimestral'].indexOf(s) >= 0) return 'quarter';
    if (['year', 'anual', 'ano', 'yearly'].indexOf(s) >= 0) return 'year';
    if (['multi', 'longo', 'longoprazo', '2anos', 'plurianual', 'multianual'].indexOf(s) >= 0) return 'multi';
    return null;
  }
  function normGoalConfArg(v) {
    var s = normLoose(v).replace(/[^a-z]/g, '');
    if (!s) return '';
    if (['ontrack', 'notrilho', 'ok', 'tranquila', 'bem'].indexOf(s) >= 0) return 'on_track';
    if (['risk', 'atencao', 'risco', 'alerta'].indexOf(s) >= 0) return 'risk';
    if (['off', 'travada', 'travado', 'parada', 'difícil', 'dificil'].indexOf(s) >= 0) return 'off';
    return null;
  }
  function goalTemplateDefaults(tpl, yNow) {
    var y = yNow || new Date().getFullYear();
    var map = {
      purchase: { titulo: 'Reserva para upgrade do setup', tipo: 'purchase', horizonte: 'year', ano: y, area: 'Trabalho', prazo: y + '-12-15', valorAlvo: 4500, valorAtual: 0, moeda: 'BRL', resultado: 'Trabalhar mais rápido e com mais conforto.', obstaculo: 'Gastos impulsivos no fim do mês', planoSeEntao: 'Se receber um projeto pago, então reservo 15% na hora.', acaoSemanal: 'Separar aporte mensal', vezesPorSemana: 1 },
      quarter: { titulo: 'Fechar ciclo de 90 dias do portfólio', tipo: 'milestone', horizonte: 'quarter', ano: y, area: 'Carreira', resultado: 'Ter portfólio forte para fechar projetos melhores.', obstaculo: 'Perfeccionismo atrasando a publicação', planoSeEntao: 'Se eu travar no polimento, então publico a versão 80% hoje.', acaoSemanal: 'Avançar 1 bloco de portfólio', vezesPorSemana: 3, marcos: ['Selecionar 3 projetos principais', 'Escrever estudos de caso curtos', 'Publicar e divulgar'] },
      habit: { titulo: 'Rotina consistente de prospecção', tipo: 'habit', horizonte: 'quarter', ano: y, area: 'Negócio', resultado: 'Manter pipeline ativo sem depender de sorte.', obstaculo: 'Dias cheios de edição', planoSeEntao: 'Se a manhã estiver lotada, então envio ao menos 1 mensagem após o almoço.', acaoSemanal: 'Bloco de prospecção', vezesPorSemana: 4 },
      career: { titulo: 'Subir nível profissional em ' + (y + 1), tipo: 'learning', horizonte: 'multi', ano: y + 1, area: 'Carreira', resultado: 'Conquistar projetos recorrentes e maior valor por hora.', obstaculo: 'Estudar sem aplicar em peças reais', planoSeEntao: 'Se eu assistir uma aula, então aplico em 1 exercício curto no mesmo dia.', acaoSemanal: 'Prática deliberada', vezesPorSemana: 2, marcos: ['Definir trilha de estudo principal', 'Entregar 2 estudos práticos'] }
    };
    return map[normLoose(tpl)] || null;
  }
  function modelosMetaData() {
    var y = new Date().getFullYear();
    return {
      modelos: [
        { id: 'purchase', nome: 'Compra planejada', descricao: 'Valor alvo, aportes e ritmo mensal.', camposPadrao: goalTemplateDefaults('purchase', y) },
        { id: 'quarter', nome: 'Meta de 90 dias', descricao: 'Marcos claros + plano Se–Então.', camposPadrao: goalTemplateDefaults('quarter', y) },
        { id: 'habit', nome: 'Hábito semanal', descricao: 'Consistência visual de 6 semanas.', camposPadrao: goalTemplateDefaults('habit', y) },
        { id: 'career', nome: 'Visão 2026–2027', descricao: 'Meta maior com habilidade ligada.', camposPadrao: goalTemplateDefaults('career', y) }
      ],
      comoUsar: 'Chame criarMeta com modelo:"purchase"|"quarter"|"habit"|"career" e sobrescreva os campos que quiser (ex.: titulo, prazo, valorAlvo).'
    };
  }
  function resolveAreaArg(v) {
    var s = getS(); var raw = String(v == null ? '' : v).trim();
    if (!raw) return '';
    var areas = (s && Array.isArray(s.areas)) ? s.areas : [];
    var hit = areas.find(function (a) { return a.id === raw; }) || areas.find(function (a) { return normLoose(a.n) === normLoose(raw); });
    return hit ? hit.id : null;
  }
  function resolveSkillArg(v) {
    var s = getS(); var raw = String(v == null ? '' : v).trim();
    if (!raw) return null;
    var skills = aliveArr((s && s.skills) || []).filter(function (x) { return !x.archived; });
    var hit = skills.find(function (x) { return x.id === raw; }) || skills.find(function (x) { return normLoose(x.n) === normLoose(raw); });
    if (hit) return hit;
    var pref = skills.filter(function (x) { return normLoose(x.n).indexOf(normLoose(raw)) === 0; });
    return pref.length === 1 ? pref[0] : null;
  }
  function findGoal(ref) {
    var s = getS(); if (!s || !ref) return null;
    var goals = aliveArr(s.goals || []);
    var raw = String(ref).trim();
    var byId = goals.find(function (g) { return g.id === raw; });
    if (byId) return byId;
    var nt = normTitle(raw);
    var exact = goals.filter(function (g) { return normTitle(g.t) === nt; });
    if (exact.length) return exact[0];
    var pref = goals.filter(function (g) { return normTitle(g.t).indexOf(nt) === 0; });
    return pref.length === 1 ? pref[0] : null;
  }
  function needGoal(args) {
    args = args || {};
    var ref = args.id || args.metaId || args.goalId || args.meta || args.ref || args.titulo || args.title || '';
    var g = findGoal(ref);
    if (!g) return { error: err('not_found', 'Meta não encontrada: ' + (ref || '(sem id/título)') + '. Use atelier_metas para listar os ids.', {}) };
    return { goal: g, ref: ref };
  }
  function touchGoal(g) { try { if (typeof touch === 'function') touch(g); else g.updatedAt = Date.now(); } catch (e) { g.updatedAt = Date.now(); } }
  function restoreGoal(g, before) {
    Object.keys(g).forEach(function (k) { delete g[k]; });
    Object.keys(before).forEach(function (k) { g[k] = clone(before[k]); });
  }
  function goalMissingFields(g) {
    var out = [];
    var add = function (campo, rotulo, dica, essencial, ferramenta) {
      out.push({ campo: campo, rotulo: rotulo, dica: dica, essencial: !!essencial, ferramenta: ferramenta || 'atelier_meta_editar' });
    };
    var kind = g.kind || 'milestone';
    if (!g.area) add('area', 'Área', 'Escolha uma área existente (ex.: Carreira, Trabalho, Pessoal).', false);
    if (!String(g.outcome || '').trim()) add('resultado', 'Resultado desejado (WOOP)', 'Por que essa meta importa? O que melhora quando ela for concluída?', true);
    if (!String(g.obstacle || '').trim()) add('obstaculo', 'Principal obstáculo (WOOP)', 'O que costuma te travar (interno ou externo)?', true);
    if (!String(g.ifThen || '').trim()) add('planoSeEntao', 'Plano Se–Então (WOOP)', 'Se acontecer X, então farei Y.', true);
    if (!g.due) add('prazo', 'Prazo exato (ou ano alvo)', 'Data limite em YYYY-MM-DD ou dd/mm/aaaa.', !goalEffectiveYear(g));
    if (kind === 'purchase') {
      if (!(num(g.targetVal) > 0)) add('valorAlvo', 'Valor alvo', 'Quanto custa o item? Ex.: 4500.', true);
      if (!(num(g.currentVal) > 0) && !(g.contributions || []).length) add('valorAtual', 'Valor já guardado', 'Quanto você já tem guardado hoje?', false);
      if (!String(g.url || '').trim()) add('link', 'Link do produto', 'URL opcional para consultar o item.', false);
    } else if (kind === 'numeric') {
      if (!(num(g.targetVal) > 0)) add('valorAlvo', 'Valor alvo', 'Número que quer atingir. Ex.: 5.', true);
      if (!String(g.unit || '').trim()) add('unidade', 'Unidade', 'Ex.: clientes, livros, vídeos.', true);
      if (!(num(g.currentVal) > 0)) add('valorAtual', 'Valor atual', 'Onde você está hoje.', false);
    } else if (kind === 'habit') {
      if (!String(g.leadAction || '').trim()) add('acaoSemanal', 'Ação semanal', 'O que você faz toda semana (o que controla).', true);
      if (!(num(g.leadPerWeek) > 0)) add('vezesPorSemana', 'Vezes por semana', 'Meta de frequência semanal (1 a 14).', true);
    } else {
      if (!(g.milestones || []).length) add('marcos', 'Marcos / submetas', 'Quebre em passos pequenos e verificáveis.', true, 'atelier_meta_marco');
      if (!String(g.leadAction || '').trim()) add('acaoSemanal', 'Ação semanal', 'O que você faz toda semana para avançar.', true);
      if (!(num(g.leadPerWeek) > 0)) add('vezesPorSemana', 'Vezes por semana', 'Meta de frequência semanal (1 a 14).', false);
    }
    if (kind !== 'habit' && String(g.leadAction || '').trim() && !(num(g.leadPerWeek) > 0)) add('vezesPorSemana', 'Vezes por semana', 'Quantas vezes por semana a ação deve acontecer?', false);
    if (!(g.projectIds || []).length && !(g.taskIds || []).length) add('vinculos', 'Vínculos', 'Ligue a meta a um projeto ou tarefa para aproximar a execução.', false, 'atelier_meta_vinculo');
    return out;
  }
  function goalOut(g) {
    if (!g) return null;
    var s = getS() || {};
    var now = new Date();
    var today = todayStr();
    var prog = (typeof goalProgress === 'function') ? goalProgress(g, now) : { pct: num(g.p) || 0, mode: 'manual', label: (num(g.p) || 0) + '%', sublabel: '', remaining: 0, monthlyPace: 0, milestonesDone: 0, milestonesTotal: 0 };
    var clar = (typeof goalClarity === 'function') ? goalClarity(g) : { score: 0, max: 5, items: [] };
    var yr = (typeof goalEffectiveYear === 'function') ? goalEffectiveYear(g) : g.year;
    var cons = (typeof goalWeeklyConsistency === 'function') ? goalWeeklyConsistency(g, 6) : null;
    var gById = {}, pMap = {}, skMap = {}, tMap = {};
    aliveArr(s.goals || []).forEach(function (x) { gById[x.id] = x; });
    aliveArr(s.projects || []).forEach(function (p) { pMap[p.id] = p; });
    aliveArr(s.skills || []).forEach(function (k) { skMap[k.id] = k; });
    aliveArr(s.tasks || []).forEach(function (t) { tMap[t.id] = t; });
    var ms = (g.milestones || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    var msOut = ms.map(function (m, i) {
      return { id: m.id, titulo: m.t || '', feito: !!m.d, prazo: m.due || '', ordem: m.order != null ? m.order : i, concluidoEm: m.doneAt ? new Date(m.doneAt).toISOString() : null, xpConcedido: !!m.xpClaimed };
    });
    var nextMs = msOut.filter(function (m) { return !m.feito; })[0] || null;
    var parent = g.parentId ? gById[g.parentId] : null;
    var submetas = aliveArr(s.goals || []).filter(function (x) { return x.parentId === g.id; }).map(function (x) {
      var xp = (typeof goalProgress === 'function') ? goalProgress(x, now) : { pct: num(x.p) || 0 };
      return { id: x.id, titulo: x.t || '', status: x.status || 'active', statusLabel: goalStatusLabel(x.status || 'active'), progressoPct: xp.pct };
    });
    var contribs = (g.contributions || []).slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).map(function (c) { return { id: c.id, data: c.date, valor: num(c.amount) || 0, nota: c.note || '' }; });
    var totalAportes = contribs.reduce(function (a, c) { return a + c.valor; }, 0);
    var leadLogs = (g.leadLogs || []).slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).map(function (l) { return { id: l.id, data: l.date, semana: l.week || '', quantidade: Math.max(1, Math.round(num(l.count) || 1)), nota: l.note || '' }; });
    var checkins = (g.checkIns || []).slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); }).map(function (c) {
      return { id: c.id, em: c.at ? new Date(c.at).toISOString() : null, confianca: c.confidence || 'on_track', confiancaLabel: goalConfLabel(c.confidence), progresso: c.p != null ? c.p : null, nota: c.note || '' };
    });
    var linkedTasks = (g.taskIds || []).map(function (id) { return tMap[id]; }).filter(Boolean).map(function (t) {
      return { id: t.id, titulo: t.t || '', feita: !!t.done, concluidaEm: t.doneAt ? new Date(t.doneAt).toISOString() : null };
    });
    var linkedProjs = (g.projectIds || []).map(function (id) { return pMap[id]; }).filter(Boolean).map(function (p) { return { id: p.id, nome: p.n || '' }; });
    var linkedSkills = (g.skillIds || []).map(function (id) { return skMap[id]; }).filter(Boolean).map(function (k) { return { id: k.id, nome: k.n || '' }; });
    var km = goalKindById(g.kind), hm = goalHorizonById(g.horizon);
    var diasRestantes = null;
    if (g.due && /^\d{4}-\d{2}-\d{2}$/.test(g.due)) {
      diasRestantes = Math.round((new Date(g.due + 'T00:00:00') - new Date(today + 'T00:00:00')) / 86400000);
    }
    var out = {
      id: g.id,
      titulo: g.t || '',
      status: g.status || 'active',
      statusLabel: goalStatusLabel(g.status || 'active'),
      tipo: g.kind || 'milestone',
      tipoLabel: km.n || km.short || g.kind || 'Marco',
      horizonte: g.horizon || 'year',
      horizonteLabel: hm.n || g.horizon || 'Anual',
      ano: yr || null,
      area: g.area || '',
      areaNome: g.area ? areaName(g.area) : '',
      prazo: g.due || '',
      diasRestantes: diasRestantes,
      foco: !!(g.pinned && g.status !== 'done' && g.status !== 'archived'),
      confianca: g.confidence || 'on_track',
      confiancaLabel: goalConfLabel(g.confidence || 'on_track'),
      clareza: {
        pontuacao: clar.score, max: clar.max || 5,
        faltando: (clar.items || []).filter(function (x) { return !x.ok; }).map(function (x) { return x.label; }),
        criterios: (clar.items || []).map(function (x) { return { chave: x.key, ok: !!x.ok, rotulo: x.label }; })
      },
      progresso: {
        pct: prog.pct, modo: prog.mode, rotulo: prog.label, subrotulo: prog.sublabel,
        restante: prog.remaining, ritmoMensal: prog.monthlyPace,
        marcosFeitos: prog.milestonesDone, marcosTotal: prog.milestonesTotal
      },
      resultado: g.outcome || '',
      obstaculo: g.obstacle || '',
      planoSeEntao: g.ifThen || '',
      alvo: num(g.targetVal) || 0,
      atual: num(g.currentVal) || 0,
      unidade: g.unit || '',
      moeda: g.currency || 'BRL',
      link: g.url || '',
      acaoSemanal: g.leadAction || '',
      vezesPorSemana: Math.round(num(g.leadPerWeek) || 0),
      estaSemana: (typeof goalWeekLeadCount === 'function') ? goalWeekLeadCount(g) : 0,
      consistencia: cons ? {
        acertos: cons.hitCount, total: cons.total, sequencia: cons.streak, meta: cons.target,
        serie: cons.series.map(function (x) { return { semana: x.week, feito: x.count, meta: x.target, bateu: x.hit, atual: x.isCurrent }; })
      } : null,
      registrosSemanais: leadLogs,
      marcos: msOut,
      proximoMarco: nextMs,
      submetas: submetas,
      metaPai: parent ? { id: parent.id, titulo: parent.t || '' } : null,
      projetos: linkedProjs,
      habilidades: linkedSkills,
      tarefas: linkedTasks,
      aportes: contribs,
      totalAportes: totalAportes,
      checkins: checkins,
      criadaEm: g.createdAt ? new Date(g.createdAt).toISOString() : null,
      atualizadaEm: g.updatedAt ? new Date(g.updatedAt).toISOString() : null,
      concluidaEm: g.completedAt ? new Date(g.completedAt).toISOString() : null,
      xpConcedido: !!g.xpClaimed,
      xpConclusao: (typeof goalCompletionXp === 'function') ? goalCompletionXp(g) : null
    };
    out.camposFaltando = goalMissingFields(g);
    out.sugestoesPreenchimento = out.camposFaltando.filter(function (x) { return !x.essencial; }).map(function (x) { return x.campo; });
    return out;
  }
  function parseGoalMilestonesInput(v) {
    var raw = v;
    if (typeof raw === 'string') raw = raw.split(/\r?\n|;/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (!raw) return { items: [] };
    if (!Array.isArray(raw)) return { error: 'Marcos devem ser uma lista ou texto com um marco por linha.' };
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var it = raw[i], title = '', done = false, due = '', doneAt = null, id = '', xpClaimed = false, order = i;
      if (typeof it === 'string') title = it.trim();
      else if (it && typeof it === 'object') {
        title = String(it.titulo != null ? it.titulo : (it.t != null ? it.t : (it.title != null ? it.title : (it.nome != null ? it.nome : '')))).trim();
        var bv = it.feito != null ? it.feito : (it.done != null ? it.done : it.d);
        done = boolArg(bv) === true;
        var dv = it.prazo != null ? it.prazo : it.due;
        if (dv != null && String(dv).trim() !== '') { due = parseDateArg(dv); if (!due) return { error: 'Prazo inválido no marco ' + (i + 1) + '.' }; }
        id = it.id ? String(it.id) : '';
        doneAt = done ? (Number(it.doneAt) || Date.now()) : null;
        xpClaimed = !!it.xpClaimed;
        if (it.ordem != null || it.order != null) { var o = parseInt(it.ordem != null ? it.ordem : it.order, 10); if (isFinite(o)) order = o; }
      } else return { error: 'Marco inválido na posição ' + (i + 1) + '.' };
      if (!title) return { error: 'Marco sem título na posição ' + (i + 1) + '.' };
      out.push({ id: id || newId('ms'), t: title, d: done, due: due, order: order, doneAt: doneAt, xpClaimed: xpClaimed });
    }
    return { items: out };
  }
  function applyGoalFields(g, p, opts) {
    opts = opts || {};
    p = p || {};
    var s = getS();
    var has = function (k) { return Object.prototype.hasOwnProperty.call(p, k) && p[k] !== undefined; };
    var firstVal = function (keys) { for (var i = 0; i < keys.length; i++) { if (has(keys[i])) return { found: true, key: keys[i], value: p[keys[i]] }; } return { found: false }; };
    var f;

    f = firstVal(['titulo', 'title', 't', 'nome', 'name']);
    if (f.found) {
      var tt = String(f.value == null ? '' : f.value).trim();
      if (!tt) return { code: 'invalid_args', message: 'O título da meta não pode ficar vazio.' };
      if (tt.length > 200) return { code: 'invalid_args', message: 'Título da meta excede 200 caracteres.' };
      g.t = tt;
    } else if (opts.requireTitle) return { code: 'invalid_args', message: 'Informe titulo.' };

    f = firstVal(['tipo', 'kind', 'type']);
    if (f.found) {
      var kd = normGoalKindArg(f.value);
      if (!kd) return { code: 'invalid_args', message: 'Tipo inválido: ' + f.value + '. Use milestone (marco/projeto), purchase (compra), numeric (numérica), habit (hábito) ou learning (estudo).' };
      g.kind = kd;
    }
    f = firstVal(['horizonte', 'horizon', 'prazoTipo']);
    if (f.found) {
      var hd = normGoalHorizonArg(f.value);
      if (!hd) return { code: 'invalid_args', message: 'Horizonte inválido: ' + f.value + '. Use sprint (curto prazo), quarter (90 dias), year (anual) ou multi (longo prazo).' };
      g.horizon = hd;
    }
    f = firstVal(['ano', 'year', 'targetYear', 'anoAlvo']);
    if (f.found) {
      if (f.value === '' || f.value === null) g.year = null;
      else {
        var yv = Number(String(f.value).replace(/[^\d]/g, ''));
        if (!isFinite(yv) || yv < 2020 || yv > 2100) return { code: 'invalid_args', message: 'Ano inválido: ' + f.value + '. Use um ano entre 2020 e 2100.' };
        g.year = Math.round(yv);
      }
    }
    f = firstVal(['area', 'área']);
    if (f.found) {
      var rawArea = f.value == null ? '' : String(f.value).trim();
      if (!rawArea) g.area = '';
      else {
        var aid = resolveAreaArg(rawArea);
        if (aid === null) {
          var areaNames = ((s && s.areas) || []).filter(function (a) { return !a.archived; }).map(function (a) { return a.n || a.id; });
          return { code: 'invalid_args', message: 'Área não encontrada: ' + rawArea + '. Áreas disponíveis: ' + areaNames.join(', ') };
        }
        g.area = aid;
      }
    }
    f = firstVal(['prazo', 'due', 'dataLimite']);
    if (f.found) {
      if (f.value === '' || f.value === null) g.due = '';
      else {
        var pd = parseDateArg(f.value);
        if (!pd) return { code: 'invalid_args', message: 'Prazo inválido: ' + f.value + '. Use YYYY-MM-DD, dd/mm/aaaa, hoje, amanha, +Nd, +Ns ou +Nm.' };
        g.due = pd;
      }
    }
    f = firstVal(['resultado', 'resultadoDesejado', 'outcome', 'porQue', 'porque']);
    if (f.found) g.outcome = String(f.value == null ? '' : f.value).trim();
    f = firstVal(['obstaculo', 'obstacle']);
    if (f.found) g.obstacle = String(f.value == null ? '' : f.value).trim();
    f = firstVal(['planoSeEntao', 'plano', 'seEntao', 'ifThen']);
    if (f.found) g.ifThen = String(f.value == null ? '' : f.value).trim();
    f = firstVal(['valorAlvo', 'alvo', 'targetVal', 'target']);
    if (f.found) {
      var tv = numArg(f.value);
      if (!isFinite(tv) || tv < 0) return { code: 'invalid_args', message: 'valorAlvo inválido: use um número >= 0.' };
      g.targetVal = tv;
    }
    f = firstVal(['valorAtual', 'atual', 'currentVal', 'current', 'guardado', 'valorGuardado']);
    if (f.found) {
      var cv = numArg(f.value);
      if (!isFinite(cv) || cv < 0) return { code: 'invalid_args', message: 'valorAtual inválido: use um número >= 0.' };
      g.currentVal = cv;
    }
    f = firstVal(['unidade', 'unit']);
    if (f.found) g.unit = String(f.value == null ? '' : f.value).trim();
    f = firstVal(['moeda', 'currency']);
    if (f.found) {
      var cur = String(f.value || '').trim().toUpperCase();
      if (!cur || typeof CURRENCIES === 'undefined' || !CURRENCIES[cur]) return { code: 'invalid_args', message: 'Moeda inválida: ' + f.value + '. Use BRL, USD, EUR etc.' };
      g.currency = cur;
    }
    f = firstVal(['link', 'url']);
    if (f.found) {
      var u = String(f.value == null ? '' : f.value).trim();
      if (u && !/^https?:\/\//i.test(u)) return { code: 'invalid_args', message: 'Link inválido: use uma URL começando com http:// ou https://.' };
      g.url = u;
    }
    f = firstVal(['acaoSemanal', 'actionSemanal', 'leadAction', 'indicadorSemanal']);
    if (f.found) g.leadAction = String(f.value == null ? '' : f.value).trim();
    f = firstVal(['vezesPorSemana', 'vezes', 'frequenciaSemanal', 'leadPerWeek', 'vezesSemana']);
    if (f.found) {
      var lw = numArg(f.value);
      if (!isFinite(lw) || lw < 0 || lw > 14) return { code: 'invalid_args', message: 'vezesPorSemana deve ser um número entre 0 e 14.' };
      g.leadPerWeek = Math.round(lw);
    }
    f = firstVal(['metaPai', 'pai', 'parentId', 'parent', 'metaMaior']);
    if (f.found) {
      var pv = f.value == null ? '' : String(f.value).trim();
      if (!pv) g.parentId = '';
      else {
        var pg = findGoal(pv);
        if (!pg) return { code: 'invalid_args', message: 'Meta maior não encontrada: ' + pv + '.' };
        if (pg.id === g.id) return { code: 'invalid_args', message: 'Uma meta não pode ser pai dela mesma.' };
        if (opts.isCreate) { /* sem ciclo possível antes de existir; ainda assim valida cadeia */ }
        var curP = pg.parentId, guard = 0;
        while (curP && guard < 50) {
          if (curP === g.id) return { code: 'invalid_args', message: 'Ciclo de metas: a meta escolhida como pai já é submeta desta meta.' };
          var nx = aliveArr((s && s.goals) || []).find(function (x) { return x.id === curP; });
          curP = nx ? nx.parentId : '';
          guard++;
        }
        g.parentId = pg.id;
      }
    }
    f = firstVal(['confianca', 'confidence']);
    if (f.found) {
      var cf = normGoalConfArg(f.value);
      if (!cf) return { code: 'invalid_args', message: 'Confiança inválida: ' + f.value + '. Use on_track (no trilho), risk (atenção) ou off (travada).' };
      g.confidence = cf;
    }
    f = firstVal(['foco', 'pinned', 'fixada', 'pin']);
    if (f.found) {
      var pn = boolArg(f.value);
      if (pn === null) return { code: 'invalid_args', message: 'foco deve ser true/false (sim/não).' };
      if (pn && g.status !== 'done' && g.status !== 'archived' && !g.pinned) {
        var pinnedCount = aliveArr((s && s.goals) || []).filter(function (x) { return x.id !== g.id && x.pinned && x.status !== 'done' && x.status !== 'archived'; }).length;
        if (pinnedCount >= 3) return { code: 'focus_limit', message: 'Máximo de 3 metas em foco (ciência: menos metas = mais execução). Desafixe uma antes.' };
      }
      g.pinned = !!(pn && g.status !== 'done' && g.status !== 'archived');
    }
    f = firstVal(['progresso', 'progress', 'p']);
    if (f.found) {
      var pv2 = numArg(f.value);
      if (!isFinite(pv2) || pv2 < 0 || pv2 > 100) return { code: 'invalid_args', message: 'progresso deve ser um número entre 0 e 100.' };
      g.p = Math.max(0, Math.min(100, Math.round(pv2)));
    }
    var parseIdList = function (v) {
      if (v == null) return [];
      if (Array.isArray(v)) return v;
      return String(v).split(/[,;\n]/).map(function (x) { return x.trim(); }).filter(Boolean);
    };
    f = firstVal(['projetos', 'projectIds', 'projetoIds']);
    if (f.found) {
      var plist = parseIdList(f.value); var pids = [];
      for (var i = 0; i < plist.length; i++) {
        var pid = resolveProj(plist[i]);
        if (!pid) return { code: 'invalid_args', message: 'Projeto não encontrado: ' + plist[i] + '.' };
        if (pids.indexOf(pid) < 0) pids.push(pid);
      }
      g.projectIds = pids;
    }
    f = firstVal(['habilidades', 'skillIds', 'habilidadeIds']);
    if (f.found) {
      var slist = parseIdList(f.value); var sids = [];
      for (var j = 0; j < slist.length; j++) {
        var sk = resolveSkillArg(slist[j]);
        if (!sk) return { code: 'invalid_args', message: 'Habilidade não encontrada: ' + slist[j] + '.' };
        if (sids.indexOf(sk.id) < 0) sids.push(sk.id);
      }
      g.skillIds = sids;
    }
    f = firstVal(['tarefas', 'taskIds', 'tarefasVinculadas', 'tarefaIds']);
    if (f.found) {
      var tlist = parseIdList(f.value); var tids = [];
      for (var k = 0; k < tlist.length; k++) {
        var ft = findTask(tlist[k]);
        if (!ft) return { code: 'invalid_args', message: 'Tarefa não encontrada: ' + tlist[k] + '.' };
        if (tids.indexOf(ft.id) < 0) tids.push(ft.id);
      }
      g.taskIds = tids;
    }
    var mf = firstVal(['marcos', 'milestones']);
    var mt = firstVal(['marcosTexto', 'primeirosMarcos', 'marcosIniciais']);
    if (mf.found || mt.found) {
      if (opts.isCreate || opts.replaceMilestones) {
        var parsed = parseGoalMilestonesInput(mf.found ? mf.value : mt.value);
        if (parsed.error) return { code: 'invalid_args', message: parsed.error };
        g.milestones = parsed.items;
      } else {
        return { code: 'invalid_args', message: 'Para alterar marcos use marcoMeta (adicionar, concluir, reabrir, alternar, editar, excluir, mover) ou envie substituirMarcos:true para trocar a lista inteira.' };
      }
    }
    return null;
  }

  /* ---- leitura de metas ---- */
  function filterGoals(args) {
    args = args || {};
    var s = getS();
    var rawGoals = aliveArr((s && s.goals) || []);
    var goals = rawGoals.map(function (g) { return (typeof normalizeGoal === 'function') ? normalizeGoal(g) : g; }).filter(Boolean);
    var stRaw = args.status != null ? args.status : (args.escopo != null ? args.escopo : (args.scope != null ? args.scope : 'active'));
    var st = normLoose(stRaw);
    if (!st) st = 'active';
    if (['ativas', 'ativa', 'active', 'andamento', 'emandamento', 'abertas'].indexOf(st) >= 0) st = 'active';
    else if (['concluidas', 'concluida', 'concluidos', 'done'].indexOf(st) >= 0) st = 'done';
    else if (['pausadas', 'pausada', 'paused'].indexOf(st) >= 0) st = 'paused';
    else if (['arquivadas', 'arquivada', 'archived'].indexOf(st) >= 0) st = 'archived';
    else if (['todas', 'todos', 'all', 'tudo'].indexOf(st) >= 0) st = 'all';
    else return { error: err('invalid_args', 'status/escopo inválido: ' + stRaw + '. Use active (ativas + pausadas), paused, done, archived ou all.') };
    if (st === 'active') goals = goals.filter(function (g) { return g.status === 'active' || g.status === 'paused'; });
    else if (st !== 'all') goals = goals.filter(function (g) { return g.status === st; });

    if (args.ano != null && args.ano !== '' && normLoose(args.ano) !== 'all' && normLoose(args.ano) !== 'todos' && normLoose(args.ano) !== 'todas') {
      var ya = normLoose(args.ano);
      if (ya === 'none' || ya === 'semano' || ya === 'sem') goals = goals.filter(function (g) { return !goalEffectiveYear(g); });
      else { var yn = parseInt(args.ano, 10); goals = goals.filter(function (g) { return Number(goalEffectiveYear(g)) === yn; }); }
    }
    if (args.tipo != null && args.tipo !== '' && normLoose(args.tipo) !== 'all' && normLoose(args.tipo) !== 'todos' && normLoose(args.tipo) !== 'todas') {
      var kk = normGoalKindArg(args.tipo);
      if (!kk) return { error: err('invalid_args', 'tipo inválido: ' + args.tipo) };
      goals = goals.filter(function (g) { return g.kind === kk; });
    }
    if (args.horizonte != null && args.horizonte !== '' && normLoose(args.horizonte) !== 'all' && normLoose(args.horizonte) !== 'todos' && normLoose(args.horizonte) !== 'todas') {
      var hh = normGoalHorizonArg(args.horizonte);
      if (!hh) return { error: err('invalid_args', 'horizonte inválido: ' + args.horizonte) };
      goals = goals.filter(function (g) { return g.horizon === hh; });
    }
    if (args.area != null && args.area !== '' && normLoose(args.area) !== 'all' && normLoose(args.area) !== 'todas') {
      var aid = resolveAreaArg(args.area);
      if (aid === null) return { error: err('invalid_args', 'Área não encontrada: ' + args.area) };
      goals = goals.filter(function (g) { return g.area === aid; });
    }
    if (args.confianca != null && args.confianca !== '') {
      var cf = normGoalConfArg(args.confianca);
      if (!cf) return { error: err('invalid_args', 'confianca inválida: ' + args.confianca) };
      goals = goals.filter(function (g) { return (g.confidence || 'on_track') === cf; });
    }
    if (args.foco != null) {
      var fb = boolArg(args.foco);
      if (fb !== null) goals = goals.filter(function (g) { return (!!g.pinned && g.status !== 'done' && g.status !== 'archived') === fb; });
    }
    if (args.pai != null && args.pai !== '') {
      var pg = findGoal(args.pai);
      goals = pg ? goals.filter(function (g) { return g.parentId === pg.id; }) : [];
    }
    var q = normLoose(args.texto || args.q || args.busca || args.buscar || '');
    if (q) {
      goals = goals.filter(function (g) {
        var hay = normLoose([g.t, g.outcome, g.obstacle, g.ifThen, g.leadAction, g.unit, g.area ? areaName(g.area) : '', g.id, String(goalEffectiveYear(g) || '')].join(' '));
        return hay.indexOf(q) >= 0;
      });
    }
    if (boolArg(args.comLacunas) === true) {
      goals = goals.filter(function (g) { return goalMissingFields(g).some(function (x) { return x.essencial; }); });
    }
    goals.sort(function (a, b) {
      var pa = (a.pinned && a.status !== 'done' && a.status !== 'archived') ? 0 : 1;
      var pb = (b.pinned && b.status !== 'done' && b.status !== 'archived') ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return String(a.t || '').localeCompare(String(b.t || ''), 'pt-BR');
    });
    return { goals: goals, status: st };
  }
  function goalsResumo(list) {
    var r = { total: list.length, ativas: 0, pausadas: 0, concluidas: 0, arquivadas: 0, noTrilho: 0, atencao: 0, travadas: 0, comLacunas: 0, focadas: 0, marcosTotal: 0, marcosFeitos: 0, acaoSemanalFeita: 0, acaoSemanalMeta: 0, clarezaMedia: 0 };
    var sumClar = 0;
    list.forEach(function (m) {
      if (m.status === 'active') r.ativas++; else if (m.status === 'paused') r.pausadas++; else if (m.status === 'done') r.concluidas++; else if (m.status === 'archived') r.arquivadas++;
      if (m.status === 'active' || m.status === 'paused') {
        if (m.confianca === 'on_track') r.noTrilho++; else if (m.confianca === 'risk') r.atencao++; else r.travadas++;
        r.acaoSemanalFeita += m.estaSemana || 0;
        r.acaoSemanalMeta += m.vezesPorSemana || 0;
        if (m.foco) r.focadas++;
      }
      if (m.camposFaltando && m.camposFaltando.some(function (x) { return x.essencial; })) r.comLacunas++;
      sumClar += m.clareza ? m.clareza.pontuacao : 0;
      (m.marcos || []).forEach(function (ms) { r.marcosTotal++; if (ms.feito) r.marcosFeitos++; });
    });
    r.clarezaMedia = list.length ? Math.round((sumClar / list.length) * 10) / 10 : 0;
    return r;
  }
  function metasListData(args) {
    args = args || {};
    var flt = filterGoals(args);
    if (flt.error) return flt.error;
    var out = flt.goals.map(goalOut);
    var resumo = goalsResumo(out);
    var lim = clampLimit(args);
    var off = Math.max(0, parseInt(args.offset, 10) || 0);
    var slice = out.slice(off, off + lim);
    return ok('metas', {
      total: out.length, count: slice.length, offset: off, truncated: off + slice.length < out.length,
      filtros: { status: flt.status, ano: args.ano != null ? args.ano : null, tipo: args.tipo || null, horizonte: args.horizonte || null, area: args.area || null, texto: args.texto || args.q || null },
      resumo: resumo, metas: slice
    });
  }
  function metasResumoData(args) {
    args = args || {};
    var a = Object.assign({}, args);
    if (a.status == null && a.escopo == null && a.scope == null) a.status = 'all';
    var flt = filterGoals(a);
    if (flt.error) return flt.error;
    var out = flt.goals.map(goalOut);
    var atencao = out.filter(function (m) { return (m.status === 'active' || m.status === 'paused' || m.status === 'done') && (m.confianca !== 'on_track' || (m.diasRestantes != null && m.diasRestantes < 0 && m.status !== 'done') || (m.camposFaltando || []).some(function (x) { return x.essencial; })); }).map(function (m) {
      var motivos = [];
      if (m.status !== 'done' && m.confianca !== 'on_track') motivos.push('confiança: ' + m.confiancaLabel);
      if (m.status !== 'done' && m.diasRestantes != null && m.diasRestantes < 0) motivos.push('prazo vencido há ' + (-m.diasRestantes) + ' dia(s)');
      var ess = (m.camposFaltando || []).filter(function (x) { return x.essencial; }).map(function (x) { return x.campo; });
      if (ess.length) motivos.push('campos essenciais faltando: ' + ess.join(', '));
      return { id: m.id, titulo: m.titulo, status: m.status, motivos: motivos };
    });
    return ok('resumoMetas', { total: out.length, resumo: goalsResumo(out), atencao: atencao });
  }
  function lacunasMetasData(args) {
    args = args || {};
    var a = Object.assign({}, args);
    if (a.status == null && a.escopo == null && a.scope == null) a.status = 'active';
    var flt = filterGoals(a);
    if (flt.error) return flt.error;
    var list = flt.goals.map(goalOut).map(function (m) {
      var essenciais = (m.camposFaltando || []).filter(function (x) { return x.essencial; });
      var opcionais = (m.camposFaltando || []).filter(function (x) { return !x.essencial; });
      return { id: m.id, titulo: m.titulo, status: m.status, clareza: m.clareza.pontuacao, totalLacunas: (m.camposFaltando || []).length, essenciais: essenciais, opcionais: opcionais };
    }).filter(function (m) { return m.totalLacunas > 0; });
    return ok('lacunasMetas', {
      total: list.length, metasComLacunas: list.length,
      metas: list,
      comoPreencher: 'Para cada meta, chame atelier_meta_editar com o id e os campos (ex.: resultado, obstaculo, planoSeEntao, prazo, area, valorAlvo, unidade, acaoSemanal, vezesPorSemana, link). Para marcos use atelier_meta_marco; para vínculos use atelier_meta_vinculo. Campos essenciais primeiro.'
    });
  }
  function goalsReportData(args) {
    args = args || {};
    var scRaw = normLoose(args.escopo != null ? args.escopo : (args.scope != null ? args.scope : (args.status != null ? args.status : 'active')));
    var sc = 'active';
    if (['done', 'concluidas', 'concluida', 'concluidos'].indexOf(scRaw) >= 0) sc = 'done';
    else if (['all', 'todas', 'todos', 'tudo'].indexOf(scRaw) >= 0) sc = 'all';
    var fmt = normLoose(args.formato || args.format || 'md');
    var md = (typeof goalsReportMarkdown === 'function') ? goalsReportMarkdown(sc) : '';
    var metas = (typeof goalsReportScopeGoals === 'function') ? goalsReportScopeGoals(sc).map(goalOut) : [];
    var fname = (typeof goalsReportFilename === 'function') ? goalsReportFilename(sc) : ('atelier-metas-' + sc + '.md');
    var resumo = goalsResumo(metas);
    if (['json', 'dados', 'data'].indexOf(fmt) >= 0) {
      return ok('relatorioMetas', { escopo: sc, formato: 'json', nomeArquivo: fname, total: metas.length, resumo: resumo, metas: metas });
    }
    return ok('relatorioMetas', { escopo: sc, formato: 'markdown', nomeArquivo: fname, total: metas.length, resumo: resumo, markdown: md });
  }

  /* ---- escrita de metas ---- */
  function wCriarMeta(args) {
    var b = beginWrite('criarMeta', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    s.goals = Array.isArray(s.goals) ? s.goals : [];
    var input = Object.assign({}, args);
    var tplKey = args.modelo || args.template || args.model;
    if (tplKey) {
      var tpl = goalTemplateDefaults(tplKey, new Date().getFullYear());
      if (!tpl) return err('invalid_args', 'Modelo desconhecido: ' + tplKey + '. Use purchase, quarter, habit ou career.', { modelos: ['purchase', 'quarter', 'habit', 'career'] });
      var merged = Object.assign({}, tpl);
      Object.keys(args).forEach(function (k) { if (args[k] !== undefined) merged[k] = args[k]; });
      if (args.titulo === undefined) {
        if (args.title !== undefined) merged.titulo = args.title;
        else if (args.t !== undefined) merged.titulo = args.t;
        else if (args.nome !== undefined) merged.titulo = args.nome;
      }
      input = merged;
    }
    if (input.ano === undefined && input.year === undefined && input.targetYear === undefined && input.anoAlvo === undefined) input.ano = new Date().getFullYear();
    var titleRaw = input.titulo != null ? input.titulo : (input.title != null ? input.title : (input.t != null ? input.t : (input.nome != null ? input.nome : '')));
    var title = String(titleRaw == null ? '' : titleRaw).trim();
    if (!title) return err('invalid_args', 'criarMeta exige titulo.');
    if (title.length > 200) return err('invalid_args', 'Título da meta excede 200 caracteres.');
    var allowDup = boolArg(input.permitirDuplicada) === true;
    if (!allowDup) {
      var dup = aliveArr(s.goals).find(function (g) { return normTitle(g.t) === normTitle(title) && g.status !== 'archived'; });
      if (dup) return err('duplicate_goal', 'Já existe uma meta com esse título: ' + dup.t + ' (' + dup.id + '). Use editarMeta para alterá-la ou envie permitirDuplicada:true.', { id: dup.id });
    }
    var g = (typeof mkGoal === 'function') ? mkGoal({ t: title }) : { id: newId('g'), t: title, p: 0, due: '', kind: 'milestone', horizon: 'year', year: null, area: '', status: 'active', pinned: false, outcome: '', obstacle: '', ifThen: '', targetVal: 0, currentVal: 0, unit: '', currency: 'BRL', url: '', contributions: [], leadAction: '', leadPerWeek: 0, leadLogs: [], milestones: [], projectIds: [], skillIds: [], taskIds: [], parentId: '', confidence: 'on_track', checkIns: [], completedAt: null, xpClaimed: false, order: 0, deletedAt: null, createdAt: Date.now(), updatedAt: Date.now() };
    var e = applyGoalFields(g, input, { isCreate: true, requireTitle: true });
    if (e) return err(e.code || 'invalid_args', e.message);
    if (typeof goalSyncProgressField === 'function') goalSyncProgressField(g);
    touchGoal(g);
    g.order = aliveArr(s.goals).length;
    s.goals.push(g);
    return finishWrite('criarMeta', b.operationId, 'goals', g.id, null, captureXp(s), { meta: goalOut(g) });
  }
  function wEditarMeta(args) {
    var b = beginWrite('editarMeta', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var f = needGoal(args); if (f.error) return f.error;
    var g = f.goal, before = clone(g), xpB = captureXp(s);
    var patch = (args.campos && typeof args.campos === 'object' && !Array.isArray(args.campos)) ? args.campos : ((args.patch && typeof args.patch === 'object' && !Array.isArray(args.patch)) ? args.patch : args);
    var rep = boolArg(args.substituirMarcos) === true;
    var e = applyGoalFields(g, patch, { replaceMilestones: rep });
    if (e) { restoreGoal(g, before); return err(e.code || 'invalid_args', e.message, e.id ? { id: e.id } : null); }
    if (typeof goalSyncProgressField === 'function') goalSyncProgressField(g);
    touchGoal(g);
    return finishWrite('editarMeta', b.operationId, 'goals', g.id, before, xpB, { meta: goalOut(g) });
  }
  function wStatusMeta(args) {
    var b = beginWrite('statusMeta', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var f = needGoal(args); if (f.error) return f.error;
    var g = f.goal, before = clone(g), xpB = captureXp(s);
    var acaoRaw = args.acao != null ? args.acao : (args.action != null ? args.action : (args.operacao != null ? args.operacao : args.status));
    var a = normOp(acaoRaw);
    var now = Date.now();
    var dedupe = function (data) {
      if (typeof goalSyncProgressField === 'function') goalSyncProgressField(g);
      touchGoal(g);
      return finishWrite('statusMeta', b.operationId, 'goals', g.id, before, xpB, Object.assign({ meta: goalOut(g), acao: a, deduped: true }, data || {}));
    };
    if (['concluir', 'concluirmeta', 'done', 'complete', 'finalizar', 'marcarconcluida', 'concluida'].indexOf(a) >= 0) {
      if (g.status === 'done') return dedupe({ note: 'Meta já estava concluída; XP não foi concedido de novo.' });
      g.status = 'done'; g.pinned = false; g.p = 100; g.completedAt = now; g.deletedAt = null;
      if (typeof goalSyncProgressField === 'function') goalSyncProgressField(g);
      var xpRes = { awarded: false, xp: 0, leveledUp: false, prevLv: 0, newLv: 0 };
      try { if (typeof awardGoalXp === 'function') xpRes = awardGoalXp(g) || xpRes; } catch (e) {}
      touchGoal(g);
      return finishWrite('statusMeta', b.operationId, 'goals', g.id, before, xpB, {
        meta: goalOut(g), acao: 'concluir',
        xp: { concedido: !!xpRes.awarded, pontos: xpRes.xp || 0, subiuNivel: !!xpRes.leveledUp, nivelAnterior: xpRes.prevLv || null, nivelNovo: xpRes.newLv || null }
      });
    }
    if (['reabrir', 'reabrirmeta', 'reopen', 'reativar', 'ativar'].indexOf(a) >= 0) {
      if (g.status === 'active') return dedupe({ note: 'Meta já estava ativa.' });
      g.status = 'active'; g.completedAt = null; g.deletedAt = null;
      if (typeof goalSyncProgressField === 'function') goalSyncProgressField(g);
      touchGoal(g);
      return finishWrite('statusMeta', b.operationId, 'goals', g.id, before, xpB, { meta: goalOut(g), acao: 'reabrir' });
    }
    if (['pausar', 'pausarmeta', 'pause', 'pausada'].indexOf(a) >= 0) {
      if (g.status === 'done') return err('invalid_state', 'Meta concluída: use reabrir antes de pausar.');
      if (g.status === 'archived') return err('invalid_state', 'Meta arquivada: use restaurar antes de pausar.');
      if (g.status === 'paused') return dedupe({ note: 'Meta já estava pausada.' });
      g.status = 'paused'; g.pinned = false; touchGoal(g);
      return finishWrite('statusMeta', b.operationId, 'goals', g.id, before, xpB, { meta: goalOut(g), acao: 'pausar' });
    }
    if (['retomar', 'retomarmeta', 'resume', 'despausar', 'continuar'].indexOf(a) >= 0) {
      if (g.status === 'done') return err('invalid_state', 'Meta concluída: use reabrir.');
      if (g.status === 'archived') return err('invalid_state', 'Meta arquivada: use restaurar.');
      if (g.status === 'active') return dedupe({ note: 'Meta já estava ativa.' });
      g.status = 'active'; touchGoal(g);
      return finishWrite('statusMeta', b.operationId, 'goals', g.id, before, xpB, { meta: goalOut(g), acao: 'retomar' });
    }
    if (['arquivar', 'arquivarmeta', 'archive', 'arquivada'].indexOf(a) >= 0) {
      if (g.status === 'archived') return dedupe({ note: 'Meta já estava arquivada.' });
      g.status = 'archived'; g.pinned = false; touchGoal(g);
      return finishWrite('statusMeta', b.operationId, 'goals', g.id, before, xpB, { meta: goalOut(g), acao: 'arquivar' });
    }
    if (['restaurar', 'restaurarmeta', 'restore', 'desarquivar', 'unarchive'].indexOf(a) >= 0) {
      if (g.status !== 'archived') return dedupe({ note: 'Meta não estava arquivada.' });
      g.status = 'active'; g.completedAt = null;
      if (typeof goalSyncProgressField === 'function') goalSyncProgressField(g);
      touchGoal(g);
      return finishWrite('statusMeta', b.operationId, 'goals', g.id, before, xpB, { meta: goalOut(g), acao: 'restaurar' });
    }
    if (['fixar', 'fixarmeta', 'pin', 'focar', 'foco'].indexOf(a) >= 0) {
      if (g.status === 'done') return err('invalid_state', 'Meta concluída não entra no foco: reabra antes.');
      if (g.status === 'archived') return err('invalid_state', 'Meta arquivada não entra no foco: restaure antes.');
      if (g.pinned) return dedupe({ note: 'Meta já estava em foco.' });
      var pinnedCount = aliveArr(s.goals).filter(function (x) { return x.id !== g.id && x.pinned && x.status !== 'done' && x.status !== 'archived'; }).length;
      if (pinnedCount >= 3) return err('focus_limit', 'Máximo de 3 metas em foco (ciência: menos metas = mais execução). Desafixe uma meta antes.');
      g.pinned = true; touchGoal(g);
      return finishWrite('statusMeta', b.operationId, 'goals', g.id, before, xpB, { meta: goalOut(g), acao: 'fixar' });
    }
    if (['desafixar', 'desafixarmeta', 'unpin', 'tirardofoco', 'removerfoco'].indexOf(a) >= 0) {
      if (!g.pinned) return dedupe({ note: 'Meta não estava em foco.' });
      g.pinned = false; touchGoal(g);
      return finishWrite('statusMeta', b.operationId, 'goals', g.id, before, xpB, { meta: goalOut(g), acao: 'desafixar' });
    }
    if (['excluir', 'excluirmeta', 'apagar', 'apagarmeta', 'deletar', 'deletarmeta', 'delete', 'remover', 'removermeta'].indexOf(a) >= 0) {
      g.deletedAt = now; g.pinned = false; touchGoal(g);
      return finishWrite('statusMeta', b.operationId, 'goals', g.id, before, xpB, { meta: goalOut(g), acao: 'excluir', nota: 'Meta movida para a lixeira. Use desfazer com o operationId para restaurar.' });
    }
    return err('invalid_args', 'Ação desconhecida: ' + (acaoRaw == null ? '(vazia)' : acaoRaw) + '. Use concluir, reabrir, pausar, retomar, arquivar, restaurar, fixar, desafixar ou excluir.');
  }
  function findMilestone(g, ref) {
    if (!g || !ref) return null;
    var ms = Array.isArray(g.milestones) ? g.milestones : [];
    var raw = String(ref).trim();
    var byId = ms.find(function (m) { return m && m.id === raw; });
    if (byId) return byId;
    var nt = normTitle(raw);
    var exact = ms.filter(function (m) { return m && normTitle(m.t) === nt; });
    if (exact.length) return exact[0];
    var pref = ms.filter(function (m) { return m && normTitle(m.t).indexOf(nt) === 0; });
    return pref.length === 1 ? pref[0] : null;
  }
  function reorderMilestones(g) {
    var ms = Array.isArray(g.milestones) ? g.milestones : (g.milestones = []);
    ms.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    ms.forEach(function (m, i) { m.order = i; });
    return ms;
  }
  function createTaskFromGoal(g, title, args) {
    args = args || {};
    var s = getS();
    var queue = boolArg(args.fila != null ? args.fila : (args.queue != null ? args.queue : args.paraFila)) === true;
    var dataStr = '';
    if (!queue && (args.data != null || args.date != null)) {
      dataStr = parseDateArg(args.data != null ? args.data : args.date);
      if (!dataStr) return { error: err('invalid_args', 'Data inválida para a tarefa. Use YYYY-MM-DD, dd/mm/aaaa, hoje, amanha, +Nd, +7d etc.') };
    }
    var prRaw = args.prioridade != null ? args.prioridade : (args.pr != null ? args.pr : 1);
    var pr = parseInt(prRaw, 10); if (!isFinite(pr)) pr = 1;
    var dayIdx = (typeof todayI === 'function') ? todayI() : 0;
    var task = null;
    if (typeof goalCreateLinkedTask === 'function') {
      task = goalCreateLinkedTask(g, { title: title, pr: pr, queue: queue, day: dataStr ? ((new Date(dataStr + 'T00:00:00').getDay() + 6) % 7) : dayIdx });
    }
    if (!task && typeof mkTask === 'function') {
      task = mkTask(title, { area: g.area || 'Carreira', proj: (g.projectIds || [])[0] || '', skills: (g.skillIds || []).slice(0, 1), pr: pr, section: g.area === 'Pessoal' ? 'personal' : 'work', scheduled_date: dataStr || (queue ? '' : todayStr()) });
      s.tasks.push(task);
      g.taskIds = Array.isArray(g.taskIds) ? g.taskIds : [];
      if (g.taskIds.indexOf(task.id) < 0) g.taskIds.push(task.id);
    }
    if (!task) return { error: err('mk_unavailable', 'Não foi possível criar a tarefa (mkTask/goalCreateLinkedTask indisponível).') };
    var targetDate = queue ? '' : (dataStr || todayStr());
    try { if (typeof setTaskDate === 'function') setTaskDate(task, targetDate); else { task.scheduled_date = targetDate; task.day = targetDate ? ((new Date(targetDate + 'T00:00:00').getDay() + 6) % 7) : null; } } catch (e) { task.scheduled_date = targetDate; }
    touchTask(task);
    return { task: task, targetDate: targetDate || 'fila' };
  }
  function wMarcoMeta(args) {
    var b = beginWrite('marcoMeta', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var f = needGoal(args); if (f.error) return f.error;
    var g = f.goal, before = clone(g), xpB = captureXp(s);
    var ms = Array.isArray(g.milestones) ? g.milestones : (g.milestones = []);
    var mref = args.marcoId || args.idMarco || args.milestoneId || args.marco || args.refMarco || args.tituloMarco || '';
    var acaoRaw = args.acao != null ? args.acao : args.action;
    var a = normOp(acaoRaw);
    if (!a) a = mref ? 'alternar' : 'adicionar';
    var syncAndFinish = function (data, extra) {
      if (typeof goalSyncProgressField === 'function') goalSyncProgressField(g);
      touchGoal(g);
      return finishWrite('marcoMeta', b.operationId, 'goals', g.id, before, xpB, Object.assign({ meta: goalOut(g) }, data || {}), extra || null);
    };
    if (['adicionar', 'add', 'novo', 'criar', 'criarmarco', 'adicionarmarco'].indexOf(a) >= 0) {
      var title = String(args.titulo != null ? args.titulo : (args.title != null ? args.title : (args.texto != null ? args.texto : (args.t != null ? args.t : (args.nome != null ? args.nome : ''))))).trim();
      if (!title) return err('invalid_args', 'Informe titulo para adicionar um marco.');
      if (title.length > 200) return err('invalid_args', 'Título do marco excede 200 caracteres.');
      var due = '';
      if ((args.prazo != null && args.prazo !== '') || (args.due != null && args.due !== '')) {
        var dv = args.prazo != null ? args.prazo : args.due;
        due = parseDateArg(dv);
        if (!due) return err('invalid_args', 'Prazo inválido para o marco: ' + dv);
      }
      var mk = { id: args.marcoId || newId('ms'), t: title, d: false, due: due, order: ms.length ? Math.max.apply(null, ms.map(function (m) { return m.order || 0; })) + 1 : 0, doneAt: null, xpClaimed: false };
      ms.push(mk);
      return syncAndFinish({ marco: { id: mk.id, titulo: mk.t, feito: false, prazo: mk.due, ordem: mk.order }, acao: 'adicionar' });
    }
    if (a === 'editar' || a === 'renomear' || a === 'atualizar' || a === 'editarmarco') {
      var mE = findMilestone(g, mref); if (!mE) return err('not_found', 'Marco não encontrado: ' + (mref || '(sem referência)'));
      var nt = args.novoTitulo != null ? args.novoTitulo : (args.novo != null ? args.novo : (args.titulo != null ? args.titulo : (args.texto != null ? args.texto : (args.t != null ? args.t : null))));
      var changed = false;
      if (nt != null) { var ntt = String(nt).trim(); if (!ntt) return err('invalid_args', 'Título do marco não pode ficar vazio.'); if (ntt.length > 200) return err('invalid_args', 'Título do marco excede 200 caracteres.'); mE.t = ntt; changed = true; }
      if (args.prazo !== undefined || args.due !== undefined) {
        var pdv = args.prazo !== undefined ? args.prazo : args.due;
        if (pdv === '' || pdv === null) { mE.due = ''; changed = true; }
        else { var pd2 = parseDateArg(pdv); if (!pd2) return err('invalid_args', 'Prazo inválido para o marco: ' + pdv); mE.due = pd2; changed = true; }
      }
      if (!changed) return err('invalid_args', 'Informe titulo (ou novoTitulo) e/ou prazo para editar o marco.');
      return syncAndFinish({ marco: { id: mE.id, titulo: mE.t, feito: !!mE.d, prazo: mE.due, ordem: mE.order }, acao: 'editar' });
    }
    if (a === 'excluir' || a === 'excluirmarco' || a === 'remover' || a === 'deletar' || a === 'delete' || a === 'removermarco') {
      var mD = findMilestone(g, mref); if (!mD) return err('not_found', 'Marco não encontrado: ' + (mref || '(sem referência)'));
      var idxD = g.milestones.indexOf(mD);
      g.milestones.splice(idxD, 1);
      reorderMilestones(g);
      return syncAndFinish({ acao: 'excluir', marcoId: mD.id, titulo: mD.t, note: 'Marco removido. O snapshot before da auditoria permite desfazer tudo com desfazer.' });
    }
    if (a === 'mover' || a === 'subir' || a === 'descer' || a === 'reordenar' || a === 'movermarco') {
      var mM = findMilestone(g, mref); if (!mM) return err('not_found', 'Marco não encontrado: ' + (mref || '(sem referência)'));
      var arr = reorderMilestones(g);
      var idx = arr.indexOf(mM);
      var target = idx;
      var dirRaw = normLoose(args.direcao != null ? args.direcao : (args.direction != null ? args.direction : (a === 'subir' ? 'subir' : (a === 'descer' ? 'descer' : ''))));
      if (args.posicao != null || args.ordem != null) {
        var pos = parseInt(args.posicao != null ? args.posicao : args.ordem, 10);
        if (!isFinite(pos)) return err('invalid_args', 'posicao deve ser um número (1 = primeiro).');
        target = Math.max(0, Math.min(arr.length - 1, pos - 1));
      } else if (['subir', 'cima', 'up', '-1', 'anterior'].indexOf(dirRaw) >= 0) target = idx - 1;
      else if (['descer', 'baixo', 'down', '+1', '1', 'proximo', 'próximo'].indexOf(dirRaw) >= 0) target = idx + 1;
      else return err('invalid_args', 'Informe direcao (subir|descer) ou posicao (1 = primeiro).');
      if (target < 0 || target >= arr.length) return err('invalid_args', 'O marco já está no limite da lista.');
      if (target === idx) return syncAndFinish({ marco: { id: mM.id, titulo: mM.t, ordem: mM.order }, acao: 'mover', deduped: true });
      arr.splice(idx, 1); arr.splice(target, 0, mM);
      arr.forEach(function (mm, mi) { mm.order = mi; });
      g.milestones = arr;
      return syncAndFinish({ marco: { id: mM.id, titulo: mM.t, ordem: mM.order }, acao: 'mover' });
    }
    if (['paraHoje', 'parahoje', 'tarefa', 'criartarefa', 'criartarefahoje', 'tarefahoje'].indexOf(a) >= 0) {
      var mT = findMilestone(g, mref); if (!mT) return err('not_found', 'Marco não encontrado: ' + (mref || '(sem referência)'));
      var resT = createTaskFromGoal(g, mT.t, args);
      if (resT.error) return resT.error;
      touchGoal(g);
      return finishWrite('marcoMeta', b.operationId, 'tasks', resT.task.id, null, xpB, {
        tarefa: compactTask(resT.task), meta: goalOut(g), marco: { id: mT.id, titulo: mT.t, feito: !!mT.d }, acao: 'paraHoje', data: resT.targetDate
      }, { related: [{ id: g.id, collection: 'goals', before: before }] });
    }
    // concluir / reabrir / alternar
    var m = findMilestone(g, mref);
    if (!m) return err('not_found', 'Marco não encontrado: ' + (mref || '(sem referência)') + '. Informe marcoId ou o título do marco.');
    var wantDone;
    if (a === 'concluir' || a === 'done' || a === 'marcar' || a === 'concluirmarco') wantDone = true;
    else if (a === 'reabrir' || a === 'reopen' || a === 'desmarcar' || a === 'reabrirmarco') wantDone = false;
    else if (a === 'alternar' || a === 'toggle') wantDone = !m.d;
    else return err('invalid_args', 'Ação de marco desconhecida: ' + (acaoRaw == null ? a : acaoRaw) + '. Use adicionar, concluir, reabrir, alternar, editar, excluir, mover, subir, descer ou paraHoje.');
    if (!!m.d === wantDone) return syncAndFinish({ marco: { id: m.id, titulo: m.t, feito: !!m.d }, acao: wantDone ? 'concluir' : 'reabrir', deduped: true, note: 'Marco já estava nesse estado; nada mudou.' });
    m.d = wantDone;
    if (wantDone) {
      m.doneAt = Date.now();
      var mxp = { awarded: false, xp: 0, leveledUp: false, prevLv: 0, newLv: 0 };
      try { if (typeof awardGoalMilestoneXp === 'function') mxp = awardGoalMilestoneXp(g, m) || mxp; } catch (e) {}
      return syncAndFinish({ marco: { id: m.id, titulo: m.t, feito: true, concluidoEm: new Date(m.doneAt).toISOString() }, acao: 'concluir', xp: { concedido: !!mxp.awarded, pontos: mxp.xp || 0, subiuNivel: !!mxp.leveledUp } });
    }
    m.doneAt = null;
    return syncAndFinish({ marco: { id: m.id, titulo: m.t, feito: false }, acao: 'reabrir' });
  }
  function wAporteMeta(args) {
    var b = beginWrite('aporteMeta', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var f = needGoal(args); if (f.error) return f.error;
    var g = f.goal, before = clone(g), xpB = captureXp(s);
    if ((g.kind || 'milestone') !== 'purchase') return err('invalid_args', 'Aportes são para metas do tipo compra (purchase). Para metas numéricas use editarMeta com valorAtual.');
    var vRaw = args.valor != null ? args.valor : (args.amount != null ? args.amount : (args.quantia != null ? args.quantia : (args.valorAporte != null ? args.valorAporte : null)));
    if (vRaw == null) return err('invalid_args', 'Informe valor do aporte (ex.: 500 ou "3500,50").');
    var amt = numArg(vRaw);
    if (!isFinite(amt) || amt === 0) return err('invalid_args', 'Valor de aporte inválido: ' + vRaw + '. Use um número diferente de zero.');
    var dateStr = todayStr();
    if (args.data != null || args.date != null) {
      var pd = parseDateArg(args.data != null ? args.data : args.date);
      if (!pd) return err('invalid_args', 'Data do aporte inválida: ' + (args.data != null ? args.data : args.date));
      dateStr = pd;
    }
    var note = String(args.nota != null ? args.nota : (args.note != null ? args.note : (args.descricao != null ? args.descricao : ''))).trim();
    g.contributions = Array.isArray(g.contributions) ? g.contributions : [];
    var entry = { id: newId('ap'), date: dateStr, amount: amt, note: note };
    g.contributions.push(entry);
    g.currentVal = Math.max(0, (num(g.currentVal) || 0) + amt);
    if (typeof goalSyncProgressField === 'function') goalSyncProgressField(g);
    touchGoal(g);
    return finishWrite('aporteMeta', b.operationId, 'goals', g.id, before, xpB, { meta: goalOut(g), aporte: { id: entry.id, data: entry.date, valor: entry.amount, nota: entry.note, totalAportes: goalOut(g).totalAportes } });
  }
  function wHabitoMeta(args) {
    var b = beginWrite('habitoMeta', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var f = needGoal(args); if (f.error) return f.error;
    var g = f.goal, before = clone(g), xpB = captureXp(s);
    var cRaw = args.quantidade != null ? args.quantidade : (args.count != null ? args.count : (args.vezes != null ? args.vezes : 1));
    var cnt = parseInt(cRaw, 10);
    if (!isFinite(cnt) || cnt < 1 || cnt > 50) return err('invalid_args', 'quantidade deve ser um inteiro entre 1 e 50.');
    var dateStr = todayStr();
    if (args.data != null || args.date != null) {
      var pd = parseDateArg(args.data != null ? args.data : args.date);
      if (!pd) return err('invalid_args', 'Data inválida: ' + (args.data != null ? args.data : args.date));
      dateStr = pd;
    }
    var week = '';
    try { week = iso(weekStart(parseIsoLocal(dateStr))); } catch (e) { week = ''; }
    var note = String(args.nota != null ? args.nota : (args.note != null ? args.note : '')).trim();
    g.leadLogs = Array.isArray(g.leadLogs) ? g.leadLogs : [];
    var entry = { id: newId('lg'), date: dateStr, week: week, count: cnt, note: note };
    g.leadLogs.push(entry);
    if (typeof goalSyncProgressField === 'function') goalSyncProgressField(g);
    touchGoal(g);
    return finishWrite('habitoMeta', b.operationId, 'goals', g.id, before, xpB, { meta: goalOut(g), registro: { id: entry.id, data: entry.date, semana: entry.week, quantidade: entry.count, nota: entry.note }, estaSemana: (typeof goalWeekLeadCount === 'function' ? goalWeekLeadCount(g) : null) });
  }
  function wCheckinMeta(args) {
    var b = beginWrite('checkinMeta', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var f = needGoal(args); if (f.error) return f.error;
    var g = f.goal, before = clone(g), xpB = captureXp(s);
    var confRaw = args.confianca != null ? args.confianca : (args.confidence != null ? args.confidence : (args.conf != null ? args.conf : (g.confidence || 'on_track')));
    var conf = normGoalConfArg(confRaw);
    if (!conf) return err('invalid_args', 'confianca inválida: ' + confRaw + '. Use on_track (no trilho), risk (atenção) ou off (travada).');
    var note = String(args.nota != null ? args.nota : (args.note != null ? args.note : (args.comentario != null ? args.comentario : ''))).trim();
    var at = Date.now();
    if (args.data != null || args.date != null || args.quando != null) {
      var qv = args.data != null ? args.data : (args.date != null ? args.date : args.quando);
      var pd = parseDateArg(qv);
      if (!pd) return err('invalid_args', 'Data do check-in inválida: ' + qv);
      at = new Date(pd + 'T12:00:00').getTime();
    }
    if (args.progresso != null || args.p != null) {
      var pv = numArg(args.progresso != null ? args.progresso : args.p);
      if (!isFinite(pv) || pv < 0 || pv > 100) return err('invalid_args', 'progresso do check-in deve ser um número entre 0 e 100.');
      g.p = Math.max(0, Math.min(100, Math.round(pv)));
    }
    g.confidence = conf;
    if (typeof goalSyncProgressField === 'function') goalSyncProgressField(g);
    g.checkIns = Array.isArray(g.checkIns) ? g.checkIns : [];
    var entry = { id: newId('ci'), at: at, confidence: conf, note: note, p: Math.max(0, Math.min(100, Math.round(num(g.p) || 0))) };
    g.checkIns.push(entry);
    touchGoal(g);
    return finishWrite('checkinMeta', b.operationId, 'goals', g.id, before, xpB, { meta: goalOut(g), checkin: { id: entry.id, em: new Date(entry.at).toISOString(), confianca: entry.confidence, confiancaLabel: goalConfLabel(entry.confidence), nota: entry.note, progresso: entry.p } });
  }
  function wVinculoMeta(args) {
    var b = beginWrite('vinculoMeta', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var f = needGoal(args); if (f.error) return f.error;
    var g = f.goal, before = clone(g), xpB = captureXp(s);
    var aRaw = args.acao != null ? args.acao : (args.action != null ? args.action : (args.operacao != null ? args.operacao : 'ligar'));
    var a = normOp(aRaw);
    var ligar = ['ligar', 'adicionar', 'add', 'vincular', 'conectar', 'link', 'incluir'].indexOf(a) >= 0;
    var desligar = ['desligar', 'remover', 'desvincular', 'removervinculo', 'unlink', 'excluir', 'tirar'].indexOf(a) >= 0;
    if (!ligar && !desligar) return err('invalid_args', 'ação inválida: ' + aRaw + '. Use ligar ou desligar.');
    var tipoRaw = normOp(args.tipo != null ? args.tipo : (args.type != null ? args.type : (args.entidade != null ? args.entidade : '')));
    var tipo = '';
    if (tipoRaw.indexOf('projet') >= 0 || tipoRaw === 'proj' || tipoRaw === 'project') tipo = 'projeto';
    else if (tipoRaw.indexOf('habilidade') >= 0 || tipoRaw.indexOf('skill') >= 0) tipo = 'habilidade';
    else if (tipoRaw.indexOf('tarefa') >= 0 || tipoRaw.indexOf('task') >= 0) tipo = 'tarefa';
    else return err('invalid_args', 'tipo inválido: informe projeto, habilidade ou tarefa.');
    var ref = args.referencia != null ? args.referencia : (args.ref != null ? args.ref : (args.alvo != null ? args.alvo : (tipo === 'projeto' ? (args.projeto != null ? args.projeto : (args.projectId != null ? args.projectId : '')) : (tipo === 'habilidade' ? (args.habilidade != null ? args.habilidade : (args.skill != null ? args.skill : (args.skillId != null ? args.skillId : ''))) : (args.tarefa != null ? args.tarefa : (args.taskId != null ? args.taskId : args.tituloTarefa != null ? args.tituloTarefa : ''))))));
    if (!ref) return err('invalid_args', 'Informe referencia (id ou nome do projeto/habilidade/tarefa).');
    var id = '';
    if (tipo === 'projeto') { id = resolveProj(ref); if (!id) return err('not_found', 'Projeto não encontrado: ' + ref); }
    else if (tipo === 'habilidade') { var sk = resolveSkillArg(ref); if (!sk) return err('not_found', 'Habilidade não encontrada: ' + ref); id = sk.id; }
    else { var tk = findTask(ref); if (!tk) return err('not_found', 'Tarefa não encontrada: ' + ref); id = tk.id; }
    var field = tipo === 'projeto' ? 'projectIds' : (tipo === 'habilidade' ? 'skillIds' : 'taskIds');
    g[field] = Array.isArray(g[field]) ? g[field] : [];
    var idx = g[field].indexOf(id);
    if (ligar) {
      if (idx >= 0) {
        touchGoal(g);
        return finishWrite('vinculoMeta', b.operationId, 'goals', g.id, before, xpB, { meta: goalOut(g), vinculo: { tipo: tipo, id: id, acao: 'ligar', deduped: true, note: 'Vínculo já existia.' } });
      }
      g[field].push(id);
    } else {
      if (idx < 0) {
        touchGoal(g);
        return finishWrite('vinculoMeta', b.operationId, 'goals', g.id, before, xpB, { meta: goalOut(g), vinculo: { tipo: tipo, id: id, acao: 'desligar', deduped: true, note: 'Vínculo não existia.' } });
      }
      g[field].splice(idx, 1);
    }
    if (typeof goalSyncProgressField === 'function') goalSyncProgressField(g);
    touchGoal(g);
    return finishWrite('vinculoMeta', b.operationId, 'goals', g.id, before, xpB, { meta: goalOut(g), vinculo: { tipo: tipo, id: id, acao: ligar ? 'ligar' : 'desligar' } });
  }
  function wTarefaMeta(args) {
    var b = beginWrite('tarefaMeta', args); if (b.error) return b.error; if (b.dedupedResult) return b.dedupedResult;
    var s = getS(); if (!s) return err('no_state', 'Estado do app indisponível.');
    var f = needGoal(args); if (f.error) return f.error;
    var g = f.goal, before = clone(g), xpB = captureXp(s);
    var title = '';
    var mref = args.marcoId || args.idMarco || args.milestoneId || args.marco || args.refMarco || args.tituloMarco || '';
    if (mref) { var mm = findMilestone(g, mref); if (!mm) return err('not_found', 'Marco não encontrado: ' + mref); title = mm.t; }
    if (!title) title = String(args.titulo != null ? args.titulo : (args.title != null ? args.title : (args.g ? '' : (args.leadAction ? '' : (g.leadAction || g.t || ''))))).trim();
    if (!title) return err('invalid_args', 'Não foi possível definir o título da tarefa.');
    if (title.length > 200) return err('invalid_args', 'Título da tarefa excede 200 caracteres.');
    var res = createTaskFromGoal(g, title, args);
    if (res.error) return res.error;
    touchGoal(g);
    return finishWrite('tarefaMeta', b.operationId, 'tasks', res.task.id, null, xpB, {
      tarefa: compactTask(res.task), meta: goalOut(g), data: res.targetDate,
      note: 'Tarefa criada e vinculada à meta' + (mref ? ' (marco).' : '.')
    }, { related: [{ id: g.id, collection: 'goals', before: before }] });
  }
  function goalsRead(args) {
    args = args || {};
    var acao = normLoose(args.acao || args.action || '');
    if (acao === 'modelos' || acao === 'templates' || acao === 'template' || boolArg(args.modelos) === true) return ok('modelosMeta', modelosMetaData());
    if (acao === 'lacunas' || acao === 'lacuna' || acao === 'faltando' || acao === 'camposfaltando') return lacunasMetasData(args);
    if (acao === 'resumo' || acao === 'summary' || acao === 'panorama') return metasResumoData(args);
    if (acao === 'relatorio' || acao === 'report' || acao === 'relatóriometas') return goalsReportData(args);
    if (acao === 'detalhe' || acao === 'detalhar' || acao === 'ver' || acao === 'meta' || args.id || args.metaId || args.goalId || args.ref) {
      var ref = args.id || args.metaId || args.goalId || args.ref;
      if (!ref) return err('invalid_args', 'Informe id/metaId da meta para ver o detalhe.');
      var g = findGoal(ref);
      if (!g) return err('not_found', 'Meta não encontrada: ' + ref);
      return ok('meta', { meta: goalOut(g) });
    }
    return metasListData(args);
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
    var exRelated = [];
    prop.items.forEach(function (it) {
      var t = (s.tasks || []).find(function (x) { return x.id === it.id; });
      if (!t) return;
      beforeAll.push(clone(t));
      if (t.recurrence && typeof recordSeriesExdate === 'function') {
        seriesSnapshot(t).forEach(function (sr) {
          if (sr.id !== t.id && !exRelated.some(function (e) { return e.id === sr.id; })) exRelated.push(sr);
        });
        try { recordSeriesExdate(t); } catch (e) {}
      }
      try { var w = (typeof window !== 'undefined') ? window : null; if (w && w.__sync && typeof w.__sync.markDeleted === 'function') w.__sync.markDeleted('tasks', t.id); } catch (e) {}
      s.trash = s.trash || []; s.trash.unshift({ id: newId(), task: clone(t), deletedAt: Date.now() });
    });
    var ids = beforeAll.map(function (t) { return t.id; });
    s.tasks = (s.tasks || []).filter(function (x) { return ids.indexOf(x.id) < 0; });
    delete props[args.proposalId]; lsSet(PROP_KEY, props);
    var first = beforeAll[0] || null;
    return finishWrite('confirmarExclusao', b.operationId, 'tasks', first && first.id, first, captureXp(s), { deletedIds: ids, deleted: ids.length, restoredViaTrash: true, note: 'Itens vão para a lixeira do app e podem ser restaurados pela UI ou por undo.' }, exRelated.length ? { related: exRelated } : null);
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
    var arr = entry.entityType === 'applications' ? s.applications : (entry.entityType === 'goals' ? s.goals : s.tasks);
    var idx = arr.findIndex(function (x) { return x.id === entry.entityId; });
    if (entry.before == null) { if (idx >= 0) arr.splice(idx, 1); }
    else if (entry.op === 'confirmarExclusao') {
      // before guardado é só o 1º item; restaura também os demais a partir da lixeira
      (s.trash || []).forEach(function (tr) { if (tr.task && !arr.some(function (x) { return x.id === tr.task.id; })) arr.push(clone(tr.task)); });
      if (idx < 0) arr.push(clone(entry.before));
    } else if (idx >= 0) arr[idx] = clone(entry.before);
    else arr.push(clone(entry.before));
    // v191: desfaz também efeitos colaterais registrados na auditoria
    // (próxima ocorrência criada pela recorrência, irmãos da série alterados).
    if (Array.isArray(entry.createdTaskIds)) {
      entry.createdTaskIds.forEach(function (cid) {
        for (var k = arr.length - 1; k >= 0; k--) if (arr[k] && arr[k].id === cid) arr.splice(k, 1);
      });
    }
    if (Array.isArray(entry.related)) {
      entry.related.forEach(function (r) {
        var targetArr = r.collection === 'goals' ? s.goals : (r.collection === 'applications' ? s.applications : arr);
        if (!Array.isArray(targetArr)) return;
        var j = targetArr.findIndex(function (x) { return x && x.id === r.id; });
        if (r.before == null) { if (j >= 0) targetArr.splice(j, 1); }
        else if (j >= 0) targetArr[j] = clone(r.before);
        else targetArr.push(clone(r.before));
      });
    }
    restoreXp(s, entry.xpBefore);
    entry.undone = true; entry.undoneAt = nowIso(); entry._remote = false;
    lsSet(AUDIT_KEY, log);
    syncAuditEntry(entry);
    persistState();
    return writeEnvelope('desfazer', { operationId: opId, undone: entry.op, entityType: entry.entityType, entityId: entry.entityId });
  }
  function auditList(args) {
    var unauth = requireAuth(); if (unauth) return unauth;
    args = args || {};
    var lim = clampLimit(args);
    var ndays = parseInt(args.dias || args.days || 0, 10);
    var cutoff = ndays > 0 ? Date.now() - ndays * 86400000 : 0;
    var all = lsGet(AUDIT_KEY, []);
    var snap = function (entityType, v) {
      if (!v) return null;
      try { if (entityType === 'tasks') return compactTask(v); if (entityType === 'applications') return jobOut(v); } catch (e) {}
      return v;
    };
    var items = all.filter(function (e) { return !cutoff || (Date.parse(e.at || '') || 0) >= cutoff; }).slice(-lim).reverse().map(function (e) {
      return { operationId: e.operationId, op: e.op, entity: e.entityType + ':' + e.entityId, at: e.at, actor: e.actor, undone: !!e.undone, before: snap(e.entityType, e.before), after: snap(e.entityType, e.after), remoteSynced: !!e._remote };
    });
    return ok('auditoria', { total: all.length, days: ndays || null, remoteSynced: items.length ? items.every(function (i) { return i.remoteSynced; }) : true, items: items });
  }
  var WRITE_NORMS = ['criar','criartarefa','tarefa','create','editar','editartarefa','mover','moverdata','movertarefa','adiar','adiartarefa','postpone','concluir','concluirtarefa','complete','duplicar','duplicartarefa','copiar','copiartarefa','repetir','repetirtarefa','recorrencia','recorrenciatarefa','definirrecorrencia','pararrecorrencia','pararrecorrencias','pararrepeticao','pararrepetir','removerrecorrencia','removerrepeticao','registrarvaga','criarvaga','vaga','editarvaga','registrarfollowup','followup','faleihoje','proporexclusao','confirmarexclusao','apagar','apagartarefa','excluir','excluirtarefa','deletar','deletartarefa','limpar','delete','desfazer','undo','auditoria','criarmeta','novameta','criarobjetivo','editarmeta','atualizarmeta','preenchermeta','statusmeta','acaometa','concluirmeta','reabrirmeta','pausarmeta','retomarmeta','arquivarmeta','restaurarmeta','fixarmeta','desafixarmeta','excluirmeta','apagarmeta','marcometa','adicionarmarco','concluirmarco','reabrirmarco','editarmarco','excluirmarco','removermarco','movermarco','parahojemarco','aportemeta','aportar','registraraporte','habitometa','registrarhabito','registrarexecucao','registraracao','checkinmeta','registrarcheckin','fazercheckin','vinculometa','ligarmeta','desligarmeta','vincularmeta','desvincularmeta','tarefameta','criartarefameta','tarefadameta'];
  function isWriteOpName(op) { var nn = normOp(op); return nn !== 'auditoria' && WRITE_NORMS.indexOf(nn) >= 0; }
  function runWrite(op, args) {
    args = args || {};
    if (rateLimited()) return err('rate_limited', 'Limite de chamadas do modo agente atingido (60/min).');
    var n = normOp(op);
    if (n === 'criartarefa' || n === 'criar' || n === 'tarefa' || n === 'create') return wCriarTarefa(args);
    if (n === 'editartarefa' || n === 'editar') return wEditarTarefa(args);
    if (n === 'mover' || n === 'moverdata' || n === 'movertarefa') return wMoverTarefa(args, 'moverTarefa');
    if (n === 'adiar' || n === 'adiartarefa' || n === 'postpone') return wAdiarTarefa(args);
    if (n === 'concluir' || n === 'concluirtarefa' || n === 'complete') return wConcluirTarefa(args);
    if (n === 'duplicar' || n === 'duplicartarefa' || n === 'copiar' || n === 'copiartarefa') return wDuplicarTarefa(args);
    if (n === 'repetir' || n === 'repetirtarefa' || n === 'recorrencia' || n === 'recorrenciatarefa' || n === 'definirrecorrencia') return wRepetirTarefa(args);
    if (n === 'pararrecorrencia' || n === 'pararrecorrencias' || n === 'pararrepeticao' || n === 'pararrepetir' || n === 'removerrecorrencia' || n === 'removerrepeticao') return wPararRecorrencia(args);
    if (n === 'registrarvaga' || n === 'criarvaga' || n === 'vaga') return wRegistrarVaga(args);
    if (n === 'editarvaga' || n === 'editarvagax') return wEditarVaga(args);
    if (n === 'registrarfollowup' || n === 'followup' || n === 'faleihoje') return wRegistrarFollowUp(args);
    if (n === 'proporlimpeza' || n === 'propostaduplicadas') return proposeDuplicates();
    if (n === 'proporexclusao' || n === 'apagar' || n === 'apagartarefa' || n === 'excluir' || n === 'excluirtarefa' || n === 'deletar' || n === 'deletartarefa' || n === 'limpar' || n === 'delete') return wProporExclusao(args);
    if (n === 'confirmarexclusao') return wConfirmarExclusao(args);
    if (n === 'desfazer' || n === 'undo') return wUndo(args);
    if (n === 'auditoria') return auditList(args);
    if (n === 'criarmeta' || n === 'novameta' || n === 'criarobjetivo') return wCriarMeta(args);
    if (n === 'editarmeta' || n === 'atualizarmeta' || n === 'preenchermeta') return wEditarMeta(args);
    if (['statusmeta', 'acaometa', 'concluirmeta', 'reabrirmeta', 'pausarmeta', 'retomarmeta', 'arquivarmeta', 'restaurarmeta', 'fixarmeta', 'desafixarmeta', 'excluirmeta', 'apagarmeta'].indexOf(n) >= 0) {
      var inferredStatus = { concluirmeta: 'concluir', reabrirmeta: 'reabrir', pausarmeta: 'pausar', retomarmeta: 'retomar', arquivarmeta: 'arquivar', restaurarmeta: 'restaurar', fixarmeta: 'fixar', desafixarmeta: 'desafixar', excluirmeta: 'excluir', apagarmeta: 'excluir' }[n];
      if (inferredStatus && args.acao == null && args.action == null && args.operacao == null && args.status == null) args = Object.assign({}, args, { acao: inferredStatus });
      return wStatusMeta(args);
    }
    if (['marcometa', 'adicionarmarco', 'concluirmarco', 'reabrirmarco', 'editarmarco', 'excluirmarco', 'removermarco', 'movermarco', 'parahojemarco'].indexOf(n) >= 0) {
      var inferredMarco = { adicionarmarco: 'adicionar', concluirmarco: 'concluir', reabrirmarco: 'reabrir', editarmarco: 'editar', excluirmarco: 'excluir', removermarco: 'excluir', movermarco: 'mover', parahojemarco: 'paraHoje' }[n];
      if (inferredMarco && args.acao == null && args.action == null) args = Object.assign({}, args, { acao: inferredMarco });
      return wMarcoMeta(args);
    }
    if (n === 'aportemeta' || n === 'aportar' || n === 'registraraporte') return wAporteMeta(args);
    if (n === 'habitometa' || n === 'registrarhabito' || n === 'registrarexecucao' || n === 'registraracao') return wHabitoMeta(args);
    if (n === 'checkinmeta' || n === 'registrarcheckin' || n === 'fazercheckin') return wCheckinMeta(args);
    if (['vinculometa', 'ligarmeta', 'desligarmeta', 'vincularmeta', 'desvincularmeta'].indexOf(n) >= 0) {
      if ((n === 'ligarmeta' || n === 'vincularmeta') && args.acao == null && args.action == null && args.operacao == null) args = Object.assign({}, args, { acao: 'ligar' });
      if ((n === 'desligarmeta' || n === 'desvincularmeta') && args.acao == null && args.action == null && args.operacao == null) args = Object.assign({}, args, { acao: 'desligar' });
      return wVinculoMeta(args);
    }
    if (n === 'tarefameta' || n === 'criartarefameta' || n === 'tarefadameta') return wTarefaMeta(args);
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
      contract: VERSION,
      readOps: ['hoje', 'semana', 'atrasadas', 'fila', 'projetos', 'contatos', 'vagas', 'historico', 'historicoSemana', 'resumo', 'status', 'propostaDuplicadas', 'auditoria', 'metas', 'meta', 'lacunasMetas', 'resumoMetas', 'modelosMeta', 'relatorioMetas'],
      writeOps: ['criarTarefa', 'editarTarefa', 'moverTarefa', 'adiarTarefa', 'concluirTarefa', 'duplicarTarefa', 'repetirTarefa', 'pararRecorrencia', 'registrarVaga', 'editarVaga', 'registrarFollowUp', 'proporExclusao', 'confirmarExclusao', 'desfazer', 'criarMeta', 'editarMeta', 'statusMeta', 'marcoMeta', 'aporteMeta', 'habitoMeta', 'checkinMeta', 'vinculoMeta', 'tarefaMeta'],
      goals: {
        leitura: 'metas aceita acao=listar|detalhe|lacunas|resumo|modelos, id/metaId, status=active|paused|done|archived|all, ano, tipo, horizonte, area, texto, confianca, foco, comLacunas, limit/offset. relatorioMetas aceita escopo=active|done|all e formato=md|json (md devolve o Markdown pronto para baixar/colar).',
        escrita: 'criarMeta: titulo + tipo (milestone|purchase|numeric|habit|learning), horizonte (sprint|quarter|year|multi), ano, area, prazo, resultado, obstaculo, planoSeEntao, valorAlvo, valorAtual, unidade, moeda, link, acaoSemanal, vezesPorSemana, metaPai, foco, confianca, marcos (lista/texto) ou modelo (purchase|quarter|habit|career). editarMeta: id + os mesmos campos (string vazia limpa; progresso p/ manual; projetos/habilidades/tarefas substituem listas; substituirMarcos:true troca marcos). statusMeta: id + acao concluir|reabrir|pausar|retomar|arquivar|restaurar|fixar|desafixar|excluir. marcoMeta: id + acao adicionar|concluir|reabrir|alternar|editar|excluir|mover|subir|descer|paraHoje + marcoId/titulo/prazo/direcao/posicao. aporteMeta: id + valor, data, nota. habitoMeta: id + quantidade, data, nota. checkinMeta: id + confianca, nota, progresso, data. vinculoMeta: id + acao ligar|desligar + tipo projeto|habilidade|tarefa + referencia. tarefaMeta: id + marcoId/titulo, data, fila, prioridade.',
        regras: 'Metas usam operationId idempotente, auditoria antes/depois e desfazer. Concluir meta concede XP uma vez (awardGoalXp); concluir marco concede +15 XP uma vez; no máximo 3 metas em foco; excluirMeta move para a lixeira e pode ser desfeita.'
      },
      textCommands: ['[ATELIER:HOJE]', '[ATELIER:SEMANA]', '[ATELIER:ATRASADAS]', '[ATELIER:FILA]', '[ATELIER:PROJETOS]', '[ATELIER:CONTATOS]', '[ATELIER:VAGAS]', '[ATELIER:VAGAS followup=vencido]', '[ATELIER:VAGAS stage=applied priority=alta]', '[ATELIER:HISTORICO dias=7]', '[ATELIER:SEMANA-HISTORICO]', '[ATELIER:AUDITORIA dias=7]', '[ATELIER:RESUMO]', '[ATELIER:TAREFA texto livre]', '[ATELIER:ADIAR id=... em=+7d]', '[ATELIER:DUPLICAR id=... para=+7d]', '[ATELIER:REPETIR id=... freq=semanal intervalo=2 ate=2027-01-31]', '[ATELIER:PARARREPETICAO id=...]', '[ATELIER:METAS]', '[ATELIER:METAS status=concluidas]', '[ATELIER:METAS acao=lacunas]', '[ATELIER:RELATORIO-METAS escopo=ativas]', '[ATELIER:RESUMO-METAS]'],
      duplicateTargets: 'duplicarTarefa aceita data/date/para/destino/dia: YYYY-MM-DD, dd/mm/aaaa, hoje, amanha, +Nd, +Ns, +Nm, proximaSemana, segunda..domingo (próxima ocorrência) ou fila. A cópia nasce sem recorrência.',
      recurrence: 'repetirTarefa define {freq: daily|weekly|monthly, interval: 1..52, days?: [0..6], until?} (aceita diario, dias uteis/weekdays, fim de semana/weekend, semanal, quinzenal, mensal; days 0=Seg..6=Dom). As próximas ocorrências são agendadas automaticamente no horizonte da série (estendidas ao avançar semanas ou concluir), com ids determinísticos rec_<serie>_<data>; pararRecorrencia encerra a série e remove futuras intocadas.',
      rules: 'Toda escrita exige login, aceita operationId idempotente, grava auditoria (antes/depois) e pode ser desfeita. Delecao e em 2 fases: proporExclusao -> confirmarExclusao com token. Cada vaga aceita no maximo 2 follow-ups: ao bater 2/2 o proximo follow-up e limpo; vaga aplicada/prospecto sem resposta vai para ghosted (Sem resposta).',
      followUpMax: (typeof JOB_FOLLOWUP_MAX !== 'undefined') ? JOB_FOLLOWUP_MAX : 2,
      appVersion: (typeof APP_RELEASE !== 'undefined' && APP_RELEASE.version) ? APP_RELEASE.version : null,
      appBuild: (typeof APP_RELEASE !== 'undefined' && APP_RELEASE.build) ? APP_RELEASE.build : null,
      externalApi: 'API/MCP externo autenticado em tools/atelier-agent-mcp.js e tools/atelier-agent-server.js. Escritas externas exigem dryRun e confirm=true; auditoria/idempotencia por operationId; email so aceita endereco valido (email_valid), handle/canal vai em contato_info/canal, e VAGAS sempre traz contato com vazio explicito.',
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
    if (isWriteOpName(op) || n === 'auditoria') return runWrite(op, args);
    if (n === 'metas' || n === 'meta' || n === 'objetivos' || n === 'goals' || n === 'listarmetas' || n === 'minhasmetas') return goalsRead(args);
    if (n === 'lacunasmetas' || n === 'metaslacunas' || n === 'camposfaltandometa' || n === 'metasfaltando') { args = Object.assign({}, args, { acao: 'lacunas' }); return goalsRead(args); }
    if (n === 'relatoriometas' || n === 'relatoriometa' || n === 'metasrelatorio' || n === 'relatoriodemetas' || n === 'exportarmetas') return goalsReportData(args);
    if (n === 'resumometas' || n === 'metasresumo') { args = Object.assign({}, args, { acao: 'resumo' }); return goalsRead(args); }
    if (n === 'modelosmeta' || n === 'modelosmetas' || n === 'modelos') { args = Object.assign({}, args, { acao: 'modelos' }); return goalsRead(args); }
    var alias = { hoje: 'hoje', today: 'hoje', semana: 'semana', week: 'semana', atrasadas: 'atrasadas', overdue: 'atrasadas', fila: 'fila', queue: 'fila', projetos: 'projetos', projects: 'projetos', contatos: 'contatos', contacts: 'contatos', vagas: 'vagas', jobs: 'vagas', historico: 'historico', history: 'historico', historicosemana: 'historicoSemana', semanahistorico: 'historicoSemana', resumo: 'resumo', status: 'resumo', tudo: 'resumo', duplicadas: 'propostaDuplicadas', propostas: 'propostaDuplicadas', propostaduplicadas: 'propostaDuplicadas' };
    var sc = alias[n];
    if (!sc) return err('unknown_op', 'Operação desconhecida: ' + op + '. Use capabilities para ver as operações.', { op: op });
    if (sc === 'propostaDuplicadas') return proposeDuplicates();
    if (sc === 'historicoSemana') return historyWeek(args);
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
    isWriteOp: isWriteOpName,
    metas: function (a) { var u = requireAuth(); if (u) return u; return goalsRead(a || {}); },
    relatorioMetas: function (a) { var u = requireAuth(); if (u) return u; return goalsReportData(a || {}); },
    criarMeta: function (a) { return runWrite('criarMeta', a || {}); },
    editarMeta: function (a) { return runWrite('editarMeta', a || {}); },
    statusMeta: function (a) { return runWrite('statusMeta', a || {}); },
    marcoMeta: function (a) { return runWrite('marcoMeta', a || {}); },
    aporteMeta: function (a) { return runWrite('aporteMeta', a || {}); },
    habitoMeta: function (a) { return runWrite('habitoMeta', a || {}); },
    checkinMeta: function (a) { return runWrite('checkinMeta', a || {}); },
    vinculoMeta: function (a) { return runWrite('vinculoMeta', a || {}); },
    tarefaMeta: function (a) { return runWrite('tarefaMeta', a || {}); },
    criarTarefa: function (a) { return runWrite('criarTarefa', a || {}); },
    editarTarefa: function (a) { return runWrite('editarTarefa', a || {}); },
    moverTarefa: function (a) { return runWrite('moverTarefa', a || {}); },
    adiarTarefa: function (a) { return runWrite('adiarTarefa', a || {}); },
    concluirTarefa: function (a) { return runWrite('concluirTarefa', a || {}); },
    duplicarTarefa: function (a) { return runWrite('duplicarTarefa', a || {}); },
    repetirTarefa: function (a) { return runWrite('repetirTarefa', a || {}); },
    pararRecorrencia: function (a) { return runWrite('pararRecorrencia', a || {}); },
    pararRepeticao: function (a) { return runWrite('pararRecorrencia', a || {}); },
    registrarVaga: function (a) { return runWrite('registrarVaga', a || {}); },
    editarVaga: function (a) { return runWrite('editarVaga', a || {}); },
    registrarFollowUp: function (a) { return runWrite('registrarFollowUp', a || {}); },
    proporExclusao: function (a) { return runWrite('proporExclusao', a || {}); },
    confirmarExclusao: function (a) { return runWrite('confirmarExclusao', a || {}); },
    desfazer: function (a) { return runWrite('desfazer', a || {}); },
    undo: function (a) { return runWrite('desfazer', a || {}); },
    auditLog: function (a) { return runWrite('auditoria', a || {}); },
    syncAudit: function () {
      try { lsGet(AUDIT_KEY, []).filter(function (e) { return e && !e._remote; }).slice(-20).forEach(syncAuditEntry); } catch (e) {}
      return { ok: true };
    },
    parseText: parseTextCmd,
    summarizeHistory: summarizeHistory,
    weekByWeekday: weekByWeekday,
    historyWeek: function (opts) {
      if (rateLimited()) return err('rate_limited', 'Limite de chamadas do modo agente atingido (60/min).');
      var u = requireAuth(); if (u) return u;
      return historyWeek(opts || {});
    },
    _test: { compactTask: compactTask, weekRange: weekRange, authUser: authUser, jobOut: jobOut, todayData: todayData, goalOut: goalOut, goalMissingFields: goalMissingFields }
  };
  // Reenvia auditorias locais ainda não sincronizadas (ex.: criadas offline).
  try { setTimeout(function () { try { lsGet(AUDIT_KEY, []).filter(function (e) { return e && !e._remote; }).slice(-20).forEach(syncAuditEntry); } catch (e) {} }, 1500); } catch (e) {}
  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  root.ATELIER_AGENT = api;
  if (root) root.__atelierAgent = api;
})();

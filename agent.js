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
    if (typeof j.followUpsDone === 'number' && isFinite(j.followUpsDone)) return j.followUpsDone;
    return (j.interactions || []).length;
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
    return { fn: function (j) {
      if (stageId && j.stage !== stageId) return false;
      if (fu && jobFollowUpStatus(j) !== fu) return false;
      // v195: followup=vencido só lista vagas elegíveis (aplicada, aberta, com contato direto, abaixo de 2/2 e sem resposta).
      if (fu === 'overdue' && !jobFollowUpEligible(j)) return false;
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
    if (extraAudit && Array.isArray(extraAudit.related) && extraAudit.related.length) audit.related = extraAudit.related.map(function (r) { return { id: r.id, before: r.before ? clone(r.before) : null }; });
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
    if (f == null || f === '') return null;
    return { freq: f, interval: args.intervalo != null ? args.intervalo : (args.interval != null ? args.interval : undefined), until: args.ate != null ? args.ate : (args.until != null ? args.until : (args.fim != null ? args.fim : '')) };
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
    var prevCount = (typeof before.followUpsDone === 'number' && isFinite(before.followUpsDone)) ? before.followUpsDone : (before.interactions || []).length;
    var maxFu = (typeof JOB_FOLLOWUP_MAX !== 'undefined') ? JOB_FOLLOWUP_MAX : 2;
    if (prevCount >= maxFu) return err('limit_reached', 'Limite de 2 follow-ups atingido para esta vaga. Mova o estágio manualmente se quiser reabrir.');
    var used = false;
    try { if (typeof recordJobInteraction === 'function') { recordJobInteraction(j); used = true; } } catch (e) {}
    if (!used) {
      j.lastInteractionAt = Date.now(); j.interactions = j.interactions || [];
      j.interactions.unshift({ at: Date.now(), note: args.nota || args.note || 'Interação' });
      try { if (typeof updateJobNextFollowUp === 'function') updateJobNextFollowUp(j); } catch (e) {}
    }
    j.lastContact = todayStr();
    if (!used || j.followUpsDone !== prevCount + 1) j.followUpsDone = prevCount + 1;
    enforceFollowUpCap(j, true);
    touchJob(j);
    return finishWrite('registrarFollowUp', b.operationId, 'applications', j.id, before, xpB, { job: jobOut(j), followUpsDone: j.followUpsDone });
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
    var arr = entry.entityType === 'applications' ? s.applications : s.tasks;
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
    if (Array.isArray(entry.related) && entry.entityType === 'tasks') {
      entry.related.forEach(function (r) {
        var j = arr.findIndex(function (x) { return x && x.id === r.id; });
        if (r.before == null) { if (j >= 0) arr.splice(j, 1); }
        else if (j >= 0) arr[j] = clone(r.before);
        else arr.push(clone(r.before));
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
      readOps: ['hoje', 'semana', 'atrasadas', 'fila', 'projetos', 'contatos', 'vagas', 'historico', 'historicoSemana', 'resumo', 'status', 'propostaDuplicadas', 'auditoria'],
      writeOps: ['criarTarefa', 'editarTarefa', 'moverTarefa', 'adiarTarefa', 'concluirTarefa', 'duplicarTarefa', 'repetirTarefa', 'pararRecorrencia', 'registrarVaga', 'editarVaga', 'registrarFollowUp', 'proporExclusao', 'confirmarExclusao', 'desfazer'],
      textCommands: ['[ATELIER:HOJE]', '[ATELIER:SEMANA]', '[ATELIER:ATRASADAS]', '[ATELIER:FILA]', '[ATELIER:PROJETOS]', '[ATELIER:CONTATOS]', '[ATELIER:VAGAS]', '[ATELIER:VAGAS followup=vencido]', '[ATELIER:VAGAS stage=applied priority=alta]', '[ATELIER:HISTORICO dias=7]', '[ATELIER:SEMANA-HISTORICO]', '[ATELIER:AUDITORIA dias=7]', '[ATELIER:RESUMO]', '[ATELIER:TAREFA texto livre]', '[ATELIER:ADIAR id=... em=+7d]', '[ATELIER:DUPLICAR id=... para=+7d]', '[ATELIER:REPETIR id=... freq=semanal intervalo=2 ate=2027-01-31]', '[ATELIER:PARARREPETICAO id=...]'],
      duplicateTargets: 'duplicarTarefa aceita data/date/para/destino/dia: YYYY-MM-DD, dd/mm/aaaa, hoje, amanha, +Nd, +Ns, +Nm, proximaSemana, segunda..domingo (próxima ocorrência) ou fila. A cópia nasce sem recorrência.',
      recurrence: 'repetirTarefa define {freq: daily|weekly|monthly, interval: 1..52, until?} (aceita diario, semanal, quinzenal, mensal). As próximas ocorrências são agendadas automaticamente no horizonte da série (estendidas ao avançar semanas ou concluir), com ids determinísticos rec_<serie>_<data>; pararRecorrencia encerra a série e remove futuras intocadas.',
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
    var WRITE_NORMS = ['criar','criartarefa','tarefa','create','editar','editartarefa','mover','moverdata','movertarefa','adiar','adiartarefa','postpone','concluir','concluirtarefa','complete','duplicar','duplicartarefa','copiar','copiartarefa','repetir','repetirtarefa','recorrencia','recorrenciatarefa','definirrecorrencia','pararrecorrencia','pararrecorrencias','pararrepeticao','pararrepetir','removerrecorrencia','removerrepeticao','registrarvaga','criarvaga','vaga','editarvaga','registrarfollowup','followup','faleihoje','proporexclusao','confirmarexclusao','apagar','apagartarefa','excluir','excluirtarefa','deletar','deletartarefa','limpar','delete','desfazer','undo','auditoria'];
    if (WRITE_NORMS.indexOf(n) >= 0) return runWrite(op, args);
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
    _test: { compactTask: compactTask, weekRange: weekRange, authUser: authUser, jobOut: jobOut, todayData: todayData }
  };
  // Reenvia auditorias locais ainda não sincronizadas (ex.: criadas offline).
  try { setTimeout(function () { try { lsGet(AUDIT_KEY, []).filter(function (e) { return e && !e._remote; }).slice(-20).forEach(syncAuditEntry); } catch (e) {} }, 1500); } catch (e) {}
  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  root.ATELIER_AGENT = api;
  if (root) root.__atelierAgent = api;
})();

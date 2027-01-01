// =========================================================
// MERGE.JS — Fase 5: mapeamento reverso (remoto→local) e
// políticas de merge/conflito. Sem rede; funções puras.
// =========================================================
(function () {
  'use strict';

  function num(v, d) { var n = Number(v); return isFinite(n) ? n : (d == null ? null : d); }
  function isoMs(v) { if (v == null || v === '') return null; if (typeof v === 'number') return v; var t = Date.parse(v); return isFinite(t) ? t : null; }
  function str(v, d) { return (v == null || v === '') ? (d == null ? '' : d) : String(v); }
  function nullStr(v) { return (v == null || v === '') ? null : String(v); }
  function arr(v) { return Array.isArray(v) ? v : []; }
  /* ETAPA 1: scheduled_date remoto (YYYY-MM-DD) → local. Helper próprio
     (merge.js roda isolado nos harnesses, sem estado.js). */
  function fmtLocal(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function isIsoStr(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var d = new Date(+s.slice(0,4), +s.slice(5,7) - 1, +s.slice(8,10));
    return fmtLocal(d) === s;
  }
  function weekdayOfIso(s) { var d = new Date(+s.slice(0,4), +s.slice(5,7) - 1, +s.slice(8,10)); return (d.getDay() + 6) % 7; }
  function schedFromRow(r) {
    if (isIsoStr(r.scheduled_date)) return r.scheduled_date;
    if (r.day == null || r.day === '') return '';
    if (r.done && r.done_at) { var dd = new Date(r.done_at); if (!isNaN(dd.getTime())) return fmtLocal(dd); }
    var d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + (+r.day)); return fmtLocal(d);
  }
  function fnv(s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; } return h.toString(36); }
  // v134 — tags canônicas (minúsculas, sem vírgula interna, sem duplicata).
  // Cópia local de `tagList` (logica.js) para este arquivo seguir autônomo nos testes.
  function normTagList(v) {
    var arr = Array.isArray(v) ? v : String(v == null ? '' : v).split(',');
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var k = String(arr[i] == null ? '' : arr[i]).replace(/,/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
      if (k && out.indexOf(k) < 0) out.push(k);
    }
    return out;
  }

  // LWW determinístico: vence o maior client_updated_at; empate → updated_at (servidor);
  // empate final → 0 (o chamador decide, normalmente o remoto vence).
  function decide(aCu, aU, bCu, bU) {
    var acu = num(aCu, 0), bcu = num(bCu, 0);
    if (acu !== bcu) return acu > bcu ? 1 : -1;
    var au = Date.parse(aU || 0) || 0, bu = Date.parse(bU || 0) || 0;
    if (au !== bu) return au > bu ? 1 : -1;
    return 0;
  }

  function unionById(a, b, keyFn) {
    var map = {};
    arr(a).forEach(function (x) { var k = keyFn(x); if (k != null && k !== '') map[k] = x; });
    arr(b).forEach(function (x) { var k = keyFn(x); if (k != null && k !== '') map[k] = x; }); // b vence no mesmo id
    return Object.keys(map).map(function (k) { return map[k]; });
  }

  // v153 — pomodoros são append-only: o pull faz UNIÃO por id, nunca substituição.
  // O mesmo id remoto atualiza o local; ids só do local permanecem. Ordena por ts
  // para o payload/hash ficar estável entre dispositivos.
  function pomodoroKey(p) {
    if (!p) return '';
    if (p.id != null && p.id !== '') return 'id:' + String(p.id);
    if (p.sessionId) return 's:' + String(p.sessionId);
    return 't:' + [p.date || '', p.ts || 0, p.taskId || '', p.subId || ''].join('|');
  }
  function mergePomodoros(local, remote) {
    var out = unionById(local, remote, pomodoroKey);
    return out.sort(function (a, b) {
      return ((a.ts || 0) - (b.ts || 0)) || String(a.id || '').localeCompare(String(b.id || ''));
    });
  }

  // v180 — favoritos de Pessoas (LWW por contactId).
  // Cada toggle grava { on: bool, at: ms } em orbitFavMeta. Na convergência entre
  // dispositivos, o maior `at` vence; uma remoção explícita ({ on:false, at>0 })
  // sempre vence uma entrada legada sem meta (at=0), evitando que o favorito reviva.
  function mergeOrbitFavorites(localFavs, localMeta, remoteFavs, remoteMeta) {
    var lf = Array.isArray(localFavs) ? localFavs : [];
    var rf = Array.isArray(remoteFavs) ? remoteFavs : [];
    var lm = (localMeta && typeof localMeta === 'object' && !Array.isArray(localMeta)) ? localMeta : {};
    var rm = (remoteMeta && typeof remoteMeta === 'object' && !Array.isArray(remoteMeta)) ? remoteMeta : {};
    var ids = {};
    lf.forEach(function (id) { if (id) ids[String(id)] = 1; });
    rf.forEach(function (id) { if (id) ids[String(id)] = 1; });
    Object.keys(lm).forEach(function (id) { if (id) ids[id] = 1; });
    Object.keys(rm).forEach(function (id) { if (id) ids[id] = 1; });

    var mergedMeta = {};
    var mergedFavs = [];
    Object.keys(ids).sort().forEach(function (id) {
      var le = lm[id] && typeof lm[id] === 'object' ? { on: !!lm[id].on, at: num(lm[id].at, 0) } : null;
      var re = rm[id] && typeof rm[id] === 'object' ? { on: !!rm[id].on, at: num(rm[id].at, 0) } : null;
      var inL = lf.indexOf(id) >= 0;
      var inR = rf.indexOf(id) >= 0;
      var win = null;
      if (le && re) {
        if (le.at > re.at) win = le;
        else if (re.at > le.at) win = re;
        else win = (!le.on || !re.on) ? { on: false, at: le.at } : le; // empate exato: remoção vence
      } else if (le) {
        win = le;
      } else if (re) {
        win = re;
      } else {
        // Legado sem meta dos dois lados: mantém se presente em algum array
        if (inL || inR) mergedFavs.push(id);
        return;
      }
      mergedMeta[id] = win;
      if (win.on) mergedFavs.push(id);
    });
    return { favorites: mergedFavs, meta: mergedMeta };
  }

  function workLogId(taskId, date) { return 'wl_' + fnv(String(taskId || '') + '|' + String(date || '')); }
  function workLogKey(taskId, date) { return String(taskId || '') + '|' + String(date || ''); }

  /* ---------- mapeamento reverso (remoto → local) ---------- */
  function fromTask(r) {
    var logs = arr(r.logs);
    return {
      id: r.id, t: str(r.title), desc: str(r.description), pr: num(r.priority, 1),
      est: num(r.estimate_minutes, 0),
      spent: logs.reduce(function (a, l) { return a + num(l.minutes, 0); }, 0),
      day: (function () { var sd = schedFromRow(r); return sd ? weekdayOfIso(sd) : ((r.day == null || r.day === '') ? null : num(r.day, 0)); })(),
      scheduled_date: schedFromRow(r), order: num(r.sort_order, 0),
      next: !!r.is_next, done: !!r.done, doneAt: isoMs(r.done_at),
      area: str(r.area, 'Carreira'), skills: arr(r.skills), proj: nullStr(r.project_id) || '',
      due: nullStr(r.due_date) || '', time: (nullStr(r.due_time) || '').replace(/^(\d{2}:\d{2}):00$/, '$1'), section: str(r.section),
      subs: arr(r.subs), logs: logs, xpClaimed: !!r.xp_claimed,
      type: str(r.type), color: str(r.color), labels: arr(r.labels),
      createdAt: isoMs(r.created_at) || Date.now(), updatedAt: num(r.client_updated_at, 0),
      postponedCount: num(r.postponed_count, 0), lastPostponedAt: isoMs(r.last_postponed_at), deletedAt: isoMs(r.deleted_at),
      recurrence: (function () {
        var rec = r.recurrence;
        if (typeof rec === 'string') { try { rec = JSON.parse(rec); } catch (e) { rec = null; } }
        if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return null;
        if (typeof normRecurrence === 'function') return normRecurrence(rec);
        return (['daily', 'weekly', 'monthly'].indexOf(rec.freq) >= 0) ? rec : null;
      })()
    };
  }
  function fromProject(r) {
    var study = (r.study && typeof r.study === 'object' && !Array.isArray(r.study)) ? r.study : null;
    var kind = (r.kind === 'course' || (!r.kind && study)) ? 'course' : 'project';
    return {
      id: r.id, n: str(r.name), area: str(r.area, 'Carreira'), due: nullStr(r.due_date) || '',
      reward: str(r.reward), claimed: !!r.claimed, archived: !!r.archived,
      clientId: nullStr(r.client_id) || '', client: str(r.legacy_client),
      billingType: str(r.billing_type, 'none'), billingValue: num(r.billing_value, 0),
      actualValue: (r.actual_value == null) ? null : num(r.actual_value, 0),
      completedAt: isoMs(r.completed_at),
      manualHours: (r.manual_hours == null) ? null : num(r.manual_hours, 0),
      currency: str(r.currency, 'BRL'), goals: arr(r.goals),
      kind: kind, study: kind === 'course' ? study : null,
      deletedAt: isoMs(r.deleted_at), createdAt: isoMs(r.created_at) || Date.now(), updatedAt: num(r.client_updated_at, 0)
    };
  }
  function fromClient(r) { return { id: r.id, n: str(r.name), notes: str(r.notes), deletedAt: isoMs(r.deleted_at), createdAt: isoMs(r.created_at) || Date.now(), updatedAt: num(r.client_updated_at, 0) }; }
  function fromContact(r) {
    return {
      id: r.id, n: str(r.name), type: str(r.type, 'pro'), cat: str(r.category, 'Prospect'),
      where: str(r.where_), url: str(r.url), role: str(r.role), context: str(r.context),
      interests: str(r.interests), notes: str(r.notes), priority: num(r.priority, 1),
      lastContact: nullStr(r.last_contact) || '', nextContact: nullStr(r.next_contact) || '', nextAction: str(r.next_action),
      cadence: num(r.cadence, 30), archived: !!r.archived, lastConversation: str(r.last_conversation),
      waitingFor: !!r.waiting_for, waitingSince: isoMs(r.waiting_since), tags: normTagList(r.tags),
      birthday: str(r.birthday), importantDates: arr(r.important_dates),
      snoozedUntil: nullStr(r.snoozed_until) || '', snoozeReason: str(r.snooze_reason),
      interactions: arr(r.interactions), sentCount: num(r.sent_count, 0), receivedCount: num(r.received_count, 0),
      clientId: nullStr(r.client_id) || '', deletedAt: isoMs(r.deleted_at), createdAt: isoMs(r.created_at) || Date.now(), updatedAt: num(r.client_updated_at, 0)
    };
  }
  function fromApplication(r) {
    return {
      id: r.id, client: str(r.client), role: str(r.role), url: str(r.url),
      contactName: str(r.contact_name), contactInfo: str(r.contact_info), platform: str(r.platform),
      area: str(r.area), subarea: str(r.subarea), ticket: num(r.ticket, 0), priority: num(r.priority, 1),
      notes: str(r.notes), stage: str(r.stage, 'prospect'), stageHistory: arr(r.stage_history),
      foundAt: isoMs(r.found_at) || Date.now(), appliedAt: isoMs(r.applied_at), firstResponseAt: isoMs(r.first_response_at),
      nextFollowUp: nullStr(r.next_follow_up) || '', lastContact: nullStr(r.last_contact) || (r.last_interaction_at ? fmtLocal(new Date(r.last_interaction_at)) : ''), followUpsDone: (r.follow_ups_done == null ? arr(r.interactions).length : num(r.follow_ups_done, 0)), lastInteractionAt: isoMs(r.last_interaction_at),
      linkedTaskId: nullStr(r.linked_task_id) || '', projectId: nullStr(r.project_id) || '', interactions: arr(r.interactions),
      deletedAt: isoMs(r.deleted_at), createdAt: isoMs(r.created_at) || Date.now(), updatedAt: num(r.client_updated_at, 0)
    };
  }
  function fromSkill(r) { return { id: r.id, n: str(r.name), color: str(r.color, '#9a94a3'), archived: !!r.archived, xp: num(r.xp, 0), order: num(r.sort_order, 0), deletedAt: isoMs(r.deleted_at), createdAt: isoMs(r.created_at) || Date.now(), updatedAt: num(r.client_updated_at, 0) }; }
  function fromGoal(r) {
    var det = (r.details && typeof r.details === 'object' && !Array.isArray(r.details)) ? r.details : {};
    var yr = (r.target_year == null || r.target_year === '') ? null : num(r.target_year, null);
    var status = str(r.status, num(r.progress, 0) >= 100 ? 'done' : 'active');
    return {
      id: r.id,
      t: str(r.title),
      p: num(r.progress, 0),
      due: nullStr(r.due_date) || '',
      kind: str(r.kind, 'milestone'),
      horizon: str(r.horizon, 'year'),
      year: yr,
      area: str(r.area),
      status: status,
      pinned: !!det.pinned,
      outcome: str(det.outcome),
      obstacle: str(det.obstacle),
      ifThen: str(det.ifThen),
      targetVal: num(det.targetVal, 0),
      currentVal: num(det.currentVal, 0),
      unit: str(det.unit),
      currency: str(det.currency, 'BRL'),
      url: str(det.url),
      contributions: arr(det.contributions),
      leadAction: str(det.leadAction),
      leadPerWeek: num(det.leadPerWeek, 0),
      leadLogs: arr(det.leadLogs),
      milestones: arr(det.milestones),
      projectIds: arr(det.projectIds),
      skillIds: arr(det.skillIds),
      taskIds: arr(det.taskIds),
      linksAt: num(det.linksAt, 0),
      parentId: str(det.parentId),
      confidence: str(det.confidence, 'on_track'),
      checkIns: arr(det.checkIns),
      completedAt: isoMs(det.completedAt),
      xpClaimed: !!det.xpClaimed,
      order: num(det.order, 0),
      deletedAt: isoMs(r.deleted_at),
      createdAt: isoMs(r.created_at) || Date.now(),
      updatedAt: num(r.client_updated_at, 0)
    };
  }
  function mergeGoal(local, remoteRow) {
    var remote = fromGoal(remoteRow);
    if (!local) return remote;
    var d = decide(local.updatedAt || 0, 0, remote.updatedAt || 0, remoteRow.updated_at);
    var base = (d >= 0) ? local : remote;
    var merged = Object.assign({}, base);
    var idKey = function (x) { return x && x.id; };
    var uniqStr = function (a, b) {
      var seen = {}, out = [];
      arr(a).concat(arr(b)).forEach(function (v) { var s = String(v || ''); if (s && !seen[s]) { seen[s] = 1; out.push(s); } });
      return out;
    };
    // Quando o mesmo id existe dos dois lados, vence a cópia da meta com LWW mais novo (d >= 0 → local vence).
    merged.contributions = (d >= 0) ? unionById(remote.contributions, local.contributions, idKey) : unionById(local.contributions, remote.contributions, idKey);
    merged.leadLogs = (d >= 0) ? unionById(remote.leadLogs, local.leadLogs, idKey) : unionById(local.leadLogs, remote.leadLogs, idKey);
    merged.checkIns = (d >= 0) ? unionById(remote.checkIns, local.checkIns, idKey) : unionById(local.checkIns, remote.checkIns, idKey);
    merged.milestones = (d >= 0) ? unionById(remote.milestones, local.milestones, idKey) : unionById(local.milestones, remote.milestones, idKey);
    var lla = num(local.linksAt, 0), rla = num(remote.linksAt, 0);
    if (lla > 0 || rla > 0) {
      // Quando linksAt existe, respeita desvinculações por LWW em vez de ressuscitar via união cega.
      var linkWinner = (lla >= rla) ? local : remote;
      merged.projectIds = uniqStr(linkWinner.projectIds, []);
      merged.skillIds = uniqStr(linkWinner.skillIds, []);
      merged.taskIds = uniqStr(linkWinner.taskIds, []);
      merged.linksAt = Math.max(lla, rla);
    } else {
      merged.projectIds = uniqStr(local.projectIds, remote.projectIds);
      merged.skillIds = uniqStr(local.skillIds, remote.skillIds);
      merged.taskIds = uniqStr(local.taskIds, remote.taskIds);
      merged.linksAt = 0;
    }
    merged.xpClaimed = !!(local.xpClaimed || remote.xpClaimed);
    return merged;
  }
  function fromLabel(r) { return { id: r.id, n: str(r.name), color: str(r.color), order: num(r.sort_order, 0) }; }
  function fromArea(r) { return { id: r.id, n: str(r.name), color: str(r.color), archived: !!r.archived, order: num(r.sort_order, 0), updatedAt: num(r.client_updated_at, 0) }; }
  function fromWorkLog(r) {
    return {
      id: r.id, date: nullStr(r.date) || '', ts: num(r.client_updated_at, 0) || isoMs(r.ts) || Date.now(),
      taskId: nullStr(r.task_id) || '', taskTitle: str(r.task_title), projId: nullStr(r.project_id) || '',
      projName: str(r.project_name), area: str(r.area), text: str(r.text)
    };
  }
  // active_timer → S.timer (ou null quando task_id é nulo = "sem sessão").
  function fromTimer(r) {
    if (r == null || r.task_id == null || r.task_id === '') return null;
    return {
      taskId: str(r.task_id), subId: nullStr(r.sub_id) || null,
      startedAt: isoMs(r.started_at), accumulated: num(r.accumulated_seconds, 0),
      subStartedAt: isoMs(r.sub_started_at), subAccumulated: num(r.sub_accumulated_seconds, 0),
      paused: !!r.paused, targetMin: (r.target_min == null) ? null : num(r.target_min, 0),
      phase: nullStr(r.phase) || null, focusMin: (r.focus_min == null) ? null : num(r.focus_min, 0),
      restMin: (r.rest_min == null) ? null : num(r.rest_min, 0), cycleCount: num(r.cycle_count, 0),
      updatedAt: num(r.client_updated_at, 0)
    };
  }

  function fromRow(table, row) {
    switch (table) {
      case 'tasks': return fromTask(row);
      case 'projects': return fromProject(row);
      case 'clients': return fromClient(row);
      case 'contacts': return fromContact(row);
      case 'applications': return fromApplication(row);
      case 'skills': return fromSkill(row);
      case 'goals': return fromGoal(row);
      case 'labels': return fromLabel(row);
      case 'areas': return fromArea(row);
      case 'work_logs': return fromWorkLog(row);
      case 'active_timer': return fromTimer(row);
    }
    return null;
  }

  function logKey(l) { return l.id; }
  function subKey(s) { return s.id; }
  function interactionKey(i) { return (i.at || '') + '|' + (i.type || '') + '|' + (i.direction || ''); }
  function stageKey(s) { return (s.stage || '') + '|' + (s.at || ''); }

  function unionLogs(a, b) { return unionById(a, b, logKey); }
  function unionSubs(a, b, winnerIsA) {
    var map = {};
    arr(a).forEach(function (s) { if (s.id != null) map[s.id] = s; });
    arr(b).forEach(function (s) {
      if (s.id == null) return;
      if (map[s.id]) {
        var prev = map[s.id];
        // logs são append-only; demais campos seguem o vencedor LWW da tarefa (não reverte reordenação).
        var merged = winnerIsA
          ? Object.assign({}, s, prev, { logs: unionById(prev.logs, s.logs, logKey) })
          : Object.assign({}, prev, s, { logs: unionById(prev.logs, s.logs, logKey) });
        // Tombstone de exclusão: subtarefa excluída não deve "ressuscitar" por uma versão antiga.
        if (prev.deletedAt || s.deletedAt) merged.deletedAt = Math.max(prev.deletedAt || 0, s.deletedAt || 0);
        map[s.id] = merged;
      } else {
        map[s.id] = s;
      }
    });
    return Object.keys(map).map(function (k) { return map[k]; });
  }

  // Merge de uma tarefa: campos escalares por LWW; logs/subs por união (append-only, com tombstone em subs).
  function mergeTask(local, remoteRow) {
    var remote = fromTask(remoteRow);
    if (!local) return remote;
    var d = decide(local.updatedAt, 0, remote.updatedAt, remoteRow.updated_at);
    var base = (d >= 0) ? local : remote; // >=0 → local vence; -1 → remoto vence; empate 0 → local (empate final: local não é pior; escalares idênticos)
    var merged = Object.assign({}, base);
    // Estado de conclusão é "final": edição comum (updatedAt) não reabre uma
    // tarefa concluída. Só uma reabertura explícita muda o estado; ela grava
    // doneAt=agora com done=false. Assim uma cópia pendente antiga que só foi
    // editada (dia, timer, seção) não "ressuscita" o card no celular.
    var ld = !!local.done, rd = !!remote.done;
    if (ld !== rd) {
      var doneSide = ld ? local : remote;
      var notDoneSide = ld ? remote : local;
      var doneStamp = num(doneSide.doneAt, 0) || num(doneSide.updatedAt, 0);
      var reopenStamp = num(notDoneSide.doneAt, 0); // 0 = pendente que nunca foi reaberto
      // v161: compara o carimbo da mudança de estado, não o updatedAt da edição.
      var keepDone = doneStamp >= reopenStamp;
      /* ETAPA 1.1: conclusão RECENTE sem xpClaimed não é confiável — todo caminho
         local de concluir (tog, foco, revisão) chama awardTaskXp, que marca claimed
         antes de salvar. done=true+claimed=false de hoje é artefato de merge/import;
         ele NÃO pode transformar a cópia pendente em concluída. Conclusões antigas
         sem claimed (legado pré-XP) seguem a regra v161 normal pelos carimbos. */
      var recentUnclaimed = doneSide.done && !doneSide.xpClaimed && doneStamp > 0 && doneStamp <= Date.now() && (Date.now() - doneStamp) < 3 * 86400000;
      if (keepDone && recentUnclaimed) {
        keepDone = false;
        merged.doneAt = Math.max(reopenStamp, doneStamp) || null;
      } else {
        merged.doneAt = keepDone ? doneSide.doneAt : notDoneSide.doneAt;
      }
      merged.done = keepDone;
      if (keepDone) {
        merged.next = false;
        merged.xpClaimed = !!(local.xpClaimed || remote.xpClaimed);
      }
    } else if (ld && rd) {
      merged.doneAt = Math.max(num(local.doneAt, 0), num(remote.doneAt, 0));
      merged.next = false;
      merged.xpClaimed = !!(local.xpClaimed || remote.xpClaimed);
    } else {
      // Os dois pendentes: preserva o marcador de reabertura mais recente.
      merged.doneAt = Math.max(num(local.doneAt, 0), num(remote.doneAt, 0)) || null;
    }
    if (merged.recurrence && local.recurrence && remote.recurrence) {
      var lrec = local.recurrence, rrec = remote.recurrence, mrec = merged.recurrence;
      var sameSid = lrec.seriesId && rrec.seriesId && lrec.seriesId === rrec.seriesId;
      var sameCad = lrec.freq === rrec.freq && num(lrec.interval, 1) === num(rrec.interval, 1) && JSON.stringify(arr(lrec.days)) === JSON.stringify(arr(rrec.days));
      if (sameSid && sameCad && (arr(lrec.exdates).length || arr(rrec.exdates).length)) {
        var exMap = {};
        arr(lrec.exdates).concat(arr(rrec.exdates)).forEach(function (d) { if (isIsoStr(d)) exMap[d] = 1; });
        var exMerged = Object.keys(exMap).sort().slice(-60);
        if (exMerged.length) {
          merged.recurrence = Object.assign({}, mrec, { exdates: exMerged });
        }
      }
    }
    merged.logs = unionLogs(local.logs, remote.logs);
    merged.subs = unionSubs(local.subs, remote.subs, d >= 0);
    merged.spent = merged.logs.reduce(function (a, l) { return a + num(l.minutes, 0); }, 0);
    return merged;
  }

  // v139 — mesmo teto de `trimInteractions` (logica.js): a união não ressuscita histórico antigo.
  function trimInteractions(c) {
    var arr = Array.isArray(c.interactions) ? c.interactions.slice() : [];
    var sorted = arr.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    var cutoff = Date.now() - 120 * 86400000;
    var recent = [], older = [];
    for (var i = 0; i < sorted.length; i++) { ((sorted[i].at || 0) >= cutoff ? recent : older).push(sorted[i]); }
    var out = recent.slice(0, 25);
    if (out.length < 25) out = out.concat(older.slice(0, 25 - out.length));
    c.interactions = out;
    return sorted.length - out.length;
  }

  function mergeContact(local, remoteRow) {
    var remote = fromContact(remoteRow);
    if (!local) return remote;
    var d = decide(local.updatedAt, 0, remote.updatedAt, remoteRow.updated_at);
    var base = (d >= 0) ? local : remote;
    var merged = Object.assign({}, base);
    merged.interactions = unionById(local.interactions, remote.interactions, interactionKey);
    merged.tags = normTagList(merged.tags); // v134 — "Motion" do local × "motion" do remoto = 1 tag
    trimInteractions(merged);               // v139 — teto/poda também depois da união
    return merged;
  }

  function minPositive(a, b) {
    var an = num(a, 0) || 0, bn = num(b, 0) || 0;
    if (an > 0 && bn > 0) return Math.min(an, bn);
    return an > 0 ? an : (bn > 0 ? bn : null);
  }
  function unionStageHistory(a, b) {
    var map = {};
    var add = function (x) {
      if (!x) return;
      var k = stageKey(x);
      if (!k) return;
      if (map[k]) {
        var prev = map[k];
        map[k] = Object.assign({}, prev, x);
        if (prev.resetFollowUp || x.resetFollowUp) map[k].resetFollowUp = true;
      } else {
        map[k] = Object.assign({}, x);
      }
    };
    arr(a).forEach(add);
    arr(b).forEach(add);
    return Object.keys(map).map(function (k) { return map[k]; });
  }
  function mergeApplication(local, remoteRow) {
    var remote = fromApplication(remoteRow);
    if (!local) return remote;
    var d = decide(local.updatedAt, 0, remote.updatedAt, remoteRow.updated_at);
    var base = (d >= 0) ? local : remote;
    var merged = Object.assign({}, base);
    merged.interactions = unionById(local.interactions, remote.interactions, interactionKey);
    merged.stageHistory = unionStageHistory(local.stageHistory, remote.stageHistory);
    /* v202: datas de envio/1ª resposta são monotônicas (nunca apagam no sync). */
    merged.appliedAt = minPositive(local.appliedAt, remote.appliedAt);
    merged.firstResponseAt = minPositive(local.firstResponseAt, remote.firstResponseAt);
    /* follow-up: contador monotônico (nunca cai no merge, como o XP) e apenas
       interações de follow-up (não reply/note) entram no piso; último contato
       = a data mais recente conhecida entre as duas cópias. */
    var fuCount = merged.interactions.filter(function (i) { return !i || !i.kind || i.kind === 'followup'; }).length;
    merged.followUpsDone = Math.max(num(local.followUpsDone, 0) || 0, num(remote.followUpsDone, 0) || 0, fuCount);
    var lc = [local.lastContact || '', remote.lastContact || ''].sort().pop();
    if (lc) merged.lastContact = lc;
    return merged;
  }

  // mergeEntity(table, localEntityOrNull, remoteRow) → { action:'set'|'delete'|'keep', entity } 
  // 'set' → substitui local por entity; 'delete' → remove local; 'keep' → mantém local.
  function mergeEntity(table, local, remoteRow, opts) {
    // tombstone (deleted_at não nulo) apenas em tabelas com deleted_at
    var hasDeleted = ['tasks','projects','clients','contacts','applications','skills','goals'].indexOf(table) >= 0;
    if (hasDeleted && remoteRow.deleted_at != null) {
      if (!local) return { action: 'keep', entity: null };
      var d = decide(local.updatedAt || 0, 0, num(remoteRow.client_updated_at, 0), remoteRow.updated_at);
      return (d > 0) ? { action: 'keep', entity: local } : { action: 'delete', entity: null };
    }
    var merged;
    if (table === 'tasks') merged = mergeTask(local, remoteRow);
    else if (table === 'contacts') merged = mergeContact(local, remoteRow);
    else if (table === 'applications') merged = mergeApplication(local, remoteRow);
    else if (table === 'goals') merged = mergeGoal(local, remoteRow);
    else {
      var remote = fromRow(table, remoteRow);
      if (!local) return { action: 'set', entity: remote };
      var dd = decide(local.updatedAt || 0, 0, remote.updatedAt || 0, remoteRow.updated_at);
      merged = (dd >= 0) ? local : remote;
      /* ETAPA 1.1: XP de skill é monotônico no merge — uma cópia velha de outro
         aparelho nunca derruba o XP já ganho (era o 1817 -> 1804). Único jeito
         de baixar é o reset explícito do usuário, sinalizado via opts. */
      if (table === 'skills' && !(opts && opts.allowXpDecrease)) {
        merged = Object.assign({}, merged);
        merged.xp = Math.max(num(local.xp, 0), num(remote.xp, 0));
      }
      if (table === 'projects') {
        merged = Object.assign({}, merged);
        merged.xpClaimed = !!(local.xpClaimed || remote.xpClaimed);
      }
    }
    return { action: 'set', entity: merged };
  }

  // Merge de work_logs: dedupe por (task_id, date); vence o mais novo; id determinístico (só quando task_id existe).
  function mergeWorkLog(local, remoteRow) {
    var remote = fromWorkLog(remoteRow);
    if (!local) { if (remote.taskId) remote.id = workLogId(remote.taskId, remote.date); return remote; }
    var d = decide(local.ts || 0, 0, remote.ts || 0, remoteRow.updated_at);
    var winner = (d >= 0) ? local : remote;
    if (winner.taskId) winner.id = workLogId(winner.taskId, winner.date);
    return winner;
  }

  window.__merge = {
    decide: decide, fromRow: fromRow, fromTimer: fromTimer, mergeEntity: mergeEntity, mergeWorkLog: mergeWorkLog,
    workLogId: workLogId, workLogKey: workLogKey,
    unionLogs: unionLogs, unionSubs: unionSubs, mergePomodoros: mergePomodoros, mergeOrbitFavorites: mergeOrbitFavorites,
    _test: { fromTask: fromTask, fromProject: fromProject, fromContact: fromContact, fromWorkLog: fromWorkLog, fromTimer: fromTimer }
  };
})();

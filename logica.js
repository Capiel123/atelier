// =========================================================
// LOGICA.JS — Regras de negócio
// XP, scores, contatos, projetos, vagas, timer, filtros.
// Nada aqui gera HTML — apenas cálculos e mutações em S.
// =========================================================

/* --- XP E NÍVEIS --- */
function xpToNextLevel(level) { return Math.round(LEVEL_XP * (1 + (level - 1) * 0.2)); }
function levelInfo(xp) {
  xp = num(xp);
  let acc = 0, lvl = 1;
  while (acc + xpToNextLevel(lvl) <= xp && lvl < 1000) {acc += xpToNextLevel(lvl); lvl++;}
  const inLevel = xp - acc;
  const forLevel = xpToNextLevel(lvl);
  return {lv: lvl, inLevel, forLevel, toNext: Math.round(forLevel - inLevel), progress: Math.min(1, inLevel / forLevel)};
}
function levelOf(xp) {return levelInfo(xp).lv;}
function levelProgress(xp) {return levelInfo(xp).progress;}
function globalXp() { return (num(S.xpPool)) + S.skills.reduce((a,s) => a + num(s.xp), 0); }
function taskBaseXp(t) {
  const prIdx = [0, 1, 2].includes(Number(t && t.pr)) ? Number(t.pr) : 1;
  const base = [30, 20, 10][prIdx] + Math.round(((t && t.est) || 0) / 10);
  const cutoff = Date.now() - 30 * 86400000;
  const norm = ((t && t.t) || '').toLowerCase().trim();
  const repeated = S.tasks.some(other => other.id !== (t && t.id) && other.done && other.doneAt && other.doneAt >= cutoff && (other.t || '').toLowerCase().trim() === norm);
  return Math.round(base * (repeated ? 0.5 : 1));
}
function subXp(sb, task) {
  if (!task) return 5 + Math.min(10, Math.round((sb.est || 0) / 10));
  const subsCount = Math.max(1, (task.subs || []).length);
  return Math.round(taskBaseXp(task) / subsCount);
}
function isPersonalSection(t) {
  const s = t.section || (t.time ? 'commitment' : (t.area === 'Pessoal' ? 'personal' : 'work'));
  return s === 'personal' || s === 'commitment';
}
function awardTaskXp(t) {
  if (t.xpClaimed) return false;
  t.xpClaimed = true;
  if (isPersonalSection(t)) return false;
  const subs = t.subs || [];
  if (subs.length > 0) { subs.forEach(sb => awardSubXp(t, sb, true)); return true; }
  const xp = taskBaseXp(t);
  const valid = (t.skills || []).map(id => S.skills.find(x => x.id === id && !x.deletedAt)).filter(Boolean);
  if (valid.length) valid.forEach(sk => {sk.xp = num(sk.xp) + xp / valid.length; touch(sk);});
  else S.xpPool = num(S.xpPool) + xp;
  return true;
}
function awardSubXp(t, sb, silent) {
  if (sb.xpClaimed) return false;
  sb.xpClaimed = true;
  if (isPersonalSection(t)) return false;
  const totalXp = taskBaseXp(t);
  const subsCount = Math.max(1, (t.subs || []).length);
  const xp = totalXp / subsCount;
  const valid = (t.skills || []).map(id => S.skills.find(x => x.id === id && !x.deletedAt)).filter(Boolean);
  if (valid.length) valid.forEach(sk => {sk.xp = num(sk.xp) + xp / valid.length; touch(sk);});
  else S.xpPool = num(S.xpPool) + xp;
  return true;
}

/* --- XP DE PROJETOS, METAS E MARCOS (v199) --- */
function xpAwardToPoolOrSkills(xp, skillIds) {
  const amt = Math.max(0, Math.round(num(xp)));
  if (!amt) return 0;
  const valid = (Array.isArray(skillIds) ? skillIds : [])
    .map(id => S.skills.find(x => x.id === id && !x.deletedAt))
    .filter(Boolean);
  if (valid.length) valid.forEach(sk => { sk.xp = num(sk.xp) + amt / valid.length; touch(sk); });
  else S.xpPool = num(S.xpPool) + amt;
  return amt;
}
function projectCompletionXp(p) {
  const doneGoals = ((p && p.goals) || []).filter(g => g.d).length;
  return 60 + Math.min(60, doneGoals * 10);
}
function awardProjectXp(p) {
  if (!p || p.xpClaimed || p.kind === 'course') return { awarded: false, xp: 0, leveledUp: false, prevLv: 0, newLv: 0 };
  const prevLv = levelInfo(globalXp()).lv;
  p.xpClaimed = true;
  const xp = xpAwardToPoolOrSkills(projectCompletionXp(p), []);
  const newLv = levelInfo(globalXp()).lv;
  return { awarded: true, xp, leveledUp: newLv > prevLv, prevLv, newLv };
}
function goalCompletionXp(g) {
  const baseMap = { sprint: 80, short: 80, quarter: 120, year: 180, multi: 250, long: 250 };
  const base = baseMap[g && g.horizon] || 120;
  const bonus = (typeof goalClarity === 'function' && goalClarity(g).score >= 4) ? 20 : 0;
  return base + bonus;
}
function awardGoalXp(g) {
  if (!g || g.xpClaimed) return { awarded: false, xp: 0, leveledUp: false, prevLv: 0, newLv: 0 };
  const prevLv = levelInfo(globalXp()).lv;
  g.xpClaimed = true;
  const xp = xpAwardToPoolOrSkills(goalCompletionXp(g), g.skillIds || []);
  const newLv = levelInfo(globalXp()).lv;
  return { awarded: true, xp, leveledUp: newLv > prevLv, prevLv, newLv };
}
function awardGoalMilestoneXp(g, m) {
  if (!g || !m || m.xpClaimed) return { awarded: false, xp: 0, leveledUp: false, prevLv: 0, newLv: 0 };
  const prevLv = levelInfo(globalXp()).lv;
  m.xpClaimed = true;
  const xp = xpAwardToPoolOrSkills(15, g.skillIds || []);
  const newLv = levelInfo(globalXp()).lv;
  return { awarded: true, xp, leveledUp: newLv > prevLv, prevLv, newLv };
}

/* --- MÉTRICAS DE TAREFA / HABILIDADE / PROJETO --- */
function taskMinutes(t) {return (t.logs || []).reduce((a,l) => a + (+l.minutes || 0), 0);}
function subMinutes(t, subId) {return (t.logs || []).filter(l => l.subId === subId).reduce((a,l) => a + (+l.minutes || 0), 0);}
function skillMinutes(sid, days) {let m = 0; S.tasks.forEach(t => {if (!t.skills || !t.skills.includes(sid)) return; const total = taskMinutes(t); if (!total) return; if (days) {const cutoff = Date.now() - days * 86400000; const inPeriod = (t.logs || []).filter(l => (l.start && l.start >= cutoff) || (l.end && l.end >= cutoff) || (!l.start && !l.end)).reduce((a,l) => a + (+l.minutes || 0), 0); if (!inPeriod) return; m += inPeriod / t.skills.length;} else m += total / t.skills.length;}); return Math.round(m);}
function skillTaskCount(sid) {return S.tasks.filter(t => t.done && (t.skills||[]).includes(sid)).length;}
function skillProjectCount(sid) {const pids = new Set(); S.tasks.forEach(t => {if (t.proj && (t.skills||[]).includes(sid)) pids.add(t.proj);}); return pids.size;}
function skillStreak(sid) {const today = new Date(); const todayStr = iso(today); const yStr = iso(new Date(today.getTime() - 86400000)); const active = dStr => S.tasks.some(t => t.done && t.doneAt && (t.skills||[]).includes(sid) && iso(new Date(t.doneAt)) === dStr); let startOffset = 0; if (!active(todayStr)) {if (!active(yStr)) return 0; startOffset = 1;} let streak = 0; for (let i = startOffset; i < 90; i++) {const d = new Date(today.getTime() - i * 86400000); if (active(iso(d))) streak++; else break;} return streak;}
function projMinutes(pId) {return S.tasks.filter(t => t.proj === pId).reduce((a,t) => a + taskMinutes(t), 0);}
function projEstTotal(pId) {return S.tasks.filter(t => t.proj === pId).reduce((a,t) => a + (t.est || 0), 0);}
function projEstDone(pId) {return S.tasks.filter(t => t.proj === pId && t.done).reduce((a,t) => a + (t.est || 0), 0);}
function projTaskCount(pId) {return S.tasks.filter(t => t.proj === pId).length;}
function projDoneCount(pId) {return S.tasks.filter(t => t.proj === pId && t.done).length;}
function projGoalsTotal(p) {return (p.goals || []).length;}
function projGoalsDone(p) {return (p.goals || []).filter(g => g.d).length;}
/* v172 — estado visual do projeto: concluído/arquivado, prazo próximo/atrasado,
   futuro (sem progresso e prazo distante) ou em andamento. */
function projectStatus(p) {
  if (!p) return {id:'active', label:'Em andamento', color:'var(--ac)', days:null};
  if (p.completedAt) return {id:'done', label:'Concluído', color:'var(--ok)', days:null};
  if (p.archived) return {id:'archived', label:'Arquivado', color:'var(--mu)', days:null};
  const days = p.due ? daysBetween(iso(new Date()), p.due) : null;
  if (days != null && days < 0) return {id:'late', label:`Atrasado ${-days}d`, color:'var(--er)', days};
  if (days != null && days <= 7) return {id:'soon', label:days === 0 ? 'Vence hoje' : `Vence em ${days}d`, color:'var(--wr)', days};
  const ts = S.tasks.filter(t => t.proj === p.id);
  const hasProgress = ts.some(t => t.done || taskMinutes(t) > 0) || (p.goals || []).some(g => g.d) || projMinutes(p.id) > 0;
  if (!hasProgress && days != null && days > 7) return {id:'future', label:'Futuro', color:'var(--bu)', days};
  return {id:'active', label:'Em andamento', color:'var(--ac)', days};
}

/* --- SEÇÕES E PESOS --- */
function taskSection(t) {
  if (t.section) return t.section;
  if (t.time) return 'commitment';
  if (t.area === 'Pessoal') return 'personal';
  return 'work';
}
function sectionMeta(s) {return SECTION_META[s] || SECTION_META.work;}
function taskWeight(t) {
  if (t.est > 0) return t.est;
  if ((t.subs||[]).length) return t.subs.length * 15;
  return 15;
}
// `doneFn` escolhe a régua de "feita":
// - padrão `isDoneThisWeek` → métricas (barra do resumo, dashboard, relatório);
// - `isDone` → progresso visual de uma seção na lista (coerente com os cards).
function sectionProgress(tasks, doneFn = isDoneThisWeek) {
  const done = typeof doneFn === 'function' ? doneFn : isDoneThisWeek;
  const totalWeight = tasks.reduce((a,t) => a + taskWeight(t), 0);
  const doneWeight = tasks.filter(t => done(t)).reduce((a,t) => a + taskWeight(t), 0);
  const inProgressWeight = tasks.filter(t => !done(t)).reduce((a,t) => { const w = taskWeight(t); const spent = taskMinutesThisWeek(t); return a + Math.min(w, spent); }, 0);
  const pct = totalWeight > 0 ? Math.round(((doneWeight + inProgressWeight) / totalWeight) * 100) : 0;
  return {pct, totalWeight, doneWeight, inProgressWeight};
}
// Estado de conclusão PERSISTENTE: é o que o card/seções exibem (checkbox, riscado,
// "Concluídas"). Uma tarefa feita continua feita na semana seguinte.
function isDone(t) { return !!(t && t.done); }
// Conclusão "desta semana": usada SÓ em métricas (dashboard, progresso, relatório, XP).
// Nunca use para decidir o visual do card nem para esconder a tarefa de pendentes.
function isDoneThisWeek(t) { return !!(t && t.done && t.doneAt && t.doneAt >= weekStart().getTime()); }
// Tarefa oculta da seção "Concluídas" por "Limpar concluídas" (sem tocar em done/doneAt).
// Só vale para tarefa CONCLUÍDA: pendente nunca é "limpa" (reabrir não deixa resíduo).
function isClearedFromDone(t) { return !!(t && t.done && t.doneAt && S.clearedDone && S.clearedDone[t.id] && S.clearedDone[t.id] >= t.doneAt); }
/* v165 — “limpar” é visual no mesmo dia da conclusão: o trabalho de hoje
   continua nos números. Limpar depois (outro dia) também tira a tarefa do
   progresso/estimativa daquela semana. Histórico/logs/XP nunca mudam. */
function sameLocalDay(a, b) {
  if (a == null || b == null) return false;
  const da = new Date(+a), db = new Date(+b);
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
}
function isClearedFromMetrics(t) {
  if (!isClearedFromDone(t)) return false;
  const at = S.clearedDone && S.clearedDone[t.id];
  return !sameLocalDay(at, t.doneAt);
}
/* v166 — “Mostrar ocultas” só olha a semana atual e a anterior. Conclusões
   mais antigas continuam ocultas e vivem no Histórico; não voltam ao board. */
function isRecentCompletion(t) {
  if (!t || !t.doneAt) return false;
  const cutoff = weekStart().getTime() - 7 * 86400000; // segunda da semana anterior
  return t.doneAt >= cutoff;
}
// Escopo da semana (planejamento): pendentes + concluídas NESTA semana, menos as
// ocultas por "Limpar concluídas". Concluídas de semanas anteriores ficam fora
// dos números (o card continua marcado em "Concluídas" e no Histórico).
// Usado por faixa dos dias, seções, contador da lista e resumo do dia.
function inWeekScope(t) { return !!(t && !isClearedFromMetrics(t) && (!isDone(t) || isDoneThisWeek(t))); }
// Minutos registrados nesta semana (logs com `end` dentro da semana atual).
function taskMinutesThisWeek(t) { const ws = weekStart().getTime(); return ((t && t.logs) || []).filter(l => l.end != null && l.end >= ws).reduce((a,l) => a + (+l.minutes || 0), 0); }

/* --- PROJETOS E CLIENTES --- */
function projectEarnings(p) {
  const ts = S.tasks.filter(t => t.proj === p.id);
  const estMin = ts.reduce((a,t) => a + (t.est || 0), 0);
  const actualMin = ts.reduce((a,t) => a + taskMinutes(t), 0);
  const hours = (p.manualHours != null && p.manualHours > 0) ? p.manualHours : (actualMin > 0 ? actualMin / 60 : (estMin > 0 ? estMin / 60 : 0));
  let total = 0;
  const v = +p.billingValue || 0;
  const cur = p.currency || 'BRL';
  if (p.billingType === 'fixed') total = p.actualValue != null ? +p.actualValue : v;
  else if (p.billingType === 'hourly') total = p.actualValue != null ? +p.actualValue : v * hours;
  else if (p.billingType === 'minute') total = p.actualValue != null ? +p.actualValue : v * hours * 60;
  const ratePerHour = hours > 0 ? total / hours : 0;
  return {total, currency: cur, hours, ratePerHour, estMin, actualMin, taskCount: ts.length, doneCount: ts.filter(t => t.done).length};
}
function clientById(id) {const c = (S.clients||[]).find(c => c.id === id && !c.deletedAt); return c;}
function projectsByClient(cid) {return alive(S.projects).filter(p => p.kind !== 'course' && p.clientId === cid);}
function clientName(p) {if (p.clientId) {const c = clientById(p.clientId); if (c) return c.n;} return p.client || '(sem cliente)';}
/* --- DISCIPLINAS (E1) ---
   Cálculo puro de notas; não gera HTML e não depende de S. O card da E3 formata
   o retorno. `p.study` é o objeto descrito em docs/_refs/ui/PLANO-DISCIPLINAS.md §3. */
function studyEvalPoints(ev) {
  if (!ev || typeof ev !== 'object') return 0;
  const w = Math.max(0, num(ev.w));
  const max = num(ev.max);
  const gotNum = Number(ev.got);
  if (ev.got == null || ev.got === '' || !isFinite(gotNum)) return 0;
  if (max > 0) return Math.max(0, Math.min(gotNum, max)) / max * w;
  return Math.max(0, Math.min(gotNum, w));
}
function studyNextEval(evals) {
  const list = (Array.isArray(evals) ? evals : []).filter(ev => {
    if (!ev || typeof ev !== 'object') return false;
    const gotNum = Number(ev.got);
    if (ev.got != null && ev.got !== '' && isFinite(gotNum)) return false;
    return isIsoDate(ev.date);
  });
  list.sort((a,b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  return list[0] || null;
}
function studyStatus(p, today) {
  if (!p || p.kind !== 'course') return null;
  const st = (p.study && typeof p.study === 'object' && !Array.isArray(p.study)) ? p.study : {};
  const totalNum = Number(st.total);
  const total = (st.total != null && st.total !== '' && isFinite(totalNum) && totalNum > 0) ? totalNum : 100;
  const minNum = Number(st.min);
  const minRaw = (st.min != null && st.min !== '' && isFinite(minNum)) ? minNum : 60;
  const min = Math.max(0, Math.min(minRaw, total));
  const evals = (Array.isArray(st.evals) ? st.evals : []).filter(ev => ev && typeof ev === 'object' && !Array.isArray(ev)).map(ev => {
    const max = num(ev.max);
    const gotNum = Number(ev.got);
    const got = (ev.got == null || ev.got === '' || !isFinite(gotNum)) ? null : gotNum;
    return {id: ev.id || '', t: String(ev.t == null ? '' : ev.t), date: isIsoDate(ev.date) ? ev.date : '', w: Math.max(0, num(ev.w)), max, got};
  });
  const launched = evals.filter(ev => ev.got != null);
  const unlaunched = evals.filter(ev => ev.got == null);
  const atual = launched.reduce((a,ev) => a + studyEvalPoints(ev), 0);
  const pesoTotal = evals.reduce((a,ev) => a + ev.w, 0);
  const pesoRestante = unlaunched.reduce((a,ev) => a + ev.w, 0);
  const alcancavel = atual + pesoRestante;
  const falta = Math.max(0, min - atual);
  const faltamPesos = pesoTotal < total - 0.01;
  const pesosAcima = pesoTotal > total + 0.01;
  const next = studyNextEval(unlaunched);
  let depois = 0, neededRaw = 0, needed = 0, nota = 0, pct = 0;
  if (next) {
    depois = unlaunched.filter(ev => ev !== next && ev.date && ev.date >= next.date).reduce((a,ev) => a + ev.w, 0);
    neededRaw = falta - depois;
    needed = Math.max(0, Math.min(neededRaw, next.w));
    if (next.w > 0) {
      nota = next.max > 0 ? needed / next.w * next.max : needed;
      pct = next.max > 0 ? nota / next.max : 0;
    }
  }
  let state;
  if (!evals.length) state = 'sem-avaliacoes';
  else if (pesoTotal <= 0) state = 'sem-peso';
  else if (launched.length && atual >= min) state = 'aprovada';
  else if (!launched.length) state = 'sem-nota';
  else if (!faltamPesos && alcancavel < min) state = 'sem-como-passar';
  else state = 'em-risco';
  const todayIso = today || iso(new Date());
  return {
    state, total, min, atual, falta, pesoTotal, pesoRestante, alcancavel,
    faltamPesos, pesosAcima, launched: launched.length, evals,
    next: next ? Object.assign({}, next, {
      depois, needed, neededRaw, nota, pct,
      overdue: !!(next.date && next.date < todayIso)
    }) : null
  };
}

/* --- CALENDÁRIO DE PRAZOS (E4 — docs/_refs/ui/CALENDARIO-PRAZOS.md) ---
   Função pura: devolve [{d, t, kind}] ordenado por data. Só prazos pendentes
   entram (tarefa, projeto de trabalho, meta < 100%, avaliação não lançada);
   follow-ups, aniversários e itens concluídos/arquivados/excluídos ficam fora. */
function calendarEvents(state) {
  const st = state || (typeof S !== 'undefined' ? S : null);
  if (!st) return [];
  const e = [];
  const seen = new Set();
  const push = (d, t, kind, uidKey) => {
    if (!isIsoDate(d)) return;
    const k = uidKey ? `${kind}:${uidKey}:${d}` : `${kind}:${d}:${t}`;
    if (seen.has(k)) return;
    seen.add(k);
    e.push({d, t, kind});
  };
  (Array.isArray(st.tasks) ? st.tasks : []).forEach(t => {
    if (!t || t.deletedAt || t.done || !isIsoDate(t.due)) return;
    push(t.due, 'Tarefa: ' + (t.t || ''), 'task', t.id);
  });
  (Array.isArray(st.projects) ? st.projects : []).forEach(p => {
    if (!p || p.deletedAt || p.archived || p.completedAt) return;
    if (p.kind === 'course') {
      const evals = (p.study && Array.isArray(p.study.evals)) ? p.study.evals : [];
      evals.forEach(ev => {
        if (!ev || typeof ev !== 'object') return;
        const gotNum = Number(ev.got);
        const hasGot = ev.got != null && ev.got !== '' && isFinite(gotNum);
        if (hasGot || !isIsoDate(ev.date)) return;
        const label = ev.t ? `${p.n || ''} — ${ev.t}` : (p.n || 'Avaliação');
        push(ev.date, 'Prova: ' + label, 'eval', `${p.id}:${ev.id || ev.t || ''}`);
      });
      return;
    }
    if (isIsoDate(p.due)) push(p.due, 'Projeto: ' + (p.n || ''), 'project', p.id);
  });
  (Array.isArray(st.goals) ? st.goals : []).forEach(g => {
    if (!g || g.deletedAt || !isIsoDate(g.due)) return;
    if (g.status === 'done' || g.status === 'archived') return;
    if (num(g.p) >= 100) return;
    push(g.due, 'Meta: ' + (g.t || ''), 'goal', g.id);
  });
  return e.sort((a,b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.t.localeCompare(b.t, 'pt-BR'));
}

function getFocusDurations() {return (S.cfg.focusDurations && S.cfg.focusDurations.length) ? S.cfg.focusDurations : POMODORO_OPTIONS;}

/* --- ENERGIA POR SLOT --- */
function currentEnergySlot() {const h = new Date().getHours(); if (h >= 6 && h < 12) return 'morning'; if (h >= 12 && h < 18) return 'afternoon'; return 'evening';}
function defaultEnergyForSlot(slot) {return slot === 'morning' ? 'high' : slot === 'afternoon' ? 'med' : 'low';}
function getTodayEnergy() {const today = iso(new Date()); const dayE = S.energy[today] || {}; return {morning: dayE.morning || defaultEnergyForSlot('morning'), afternoon: dayE.afternoon || defaultEnergyForSlot('afternoon'), evening: dayE.evening || defaultEnergyForSlot('evening')};}
function currentEnergy() {return getTodayEnergy()[currentEnergySlot()];}
function setEnergy(slot, level) {const today = iso(new Date()); if (!S.energy[today]) S.energy[today] = {}; S.energy[today][slot] = level;}

/* --- SCORE DE TAREFA --- */
function computeTaskScore(t, ctx) {
  if (t.done) return -1000;
  if (t.next) return 10000;
  let score = 0;
  score += [40, 25, 12][t.pr] ?? 15;
  if (t.due) {const days = Math.ceil((new Date(t.due) - new Date(ctx.today)) / 86400000); if (days < 0) score += 80; else if (days === 0) score += 55; else if (days === 1) score += 40; else if (days <= 3) score += 25; else if (days <= 7) score += 12; else score += 4;}
  // v173 — Tipo = energia/esforço; Labels = modificadores de contexto.
  // A energia decide o encaixe no estado atual e na janela restante. Labels
  // que repetem a taxonomia do Tipo (legados) não somam de novo.
  const type = TASK_TYPES.find(x => x.id === t.type);
  if (type) {
    const rank = {low:1, med:2, high:3};
    const diff = Math.abs((rank[type.energy]||2) - (rank[ctx.energy]||2));
    score += diff === 0 ? 20 : diff === 1 ? 4 : -12;
    if (type.energy === 'high' && ctx.remainingMin < 25) score -= 6;
    else if ((type.id === 'admin' || type.id === 'manutencao') && ctx.remainingMin < 30) score += 6;
  }
  const isQuick = t.est && t.est <= 10;
  const lbls = t.labels || [];
  if (isQuick) score += 8;
  if (lbls.includes('l_easy')) score += 6;
  if (lbls.includes('l_quick')) score += 6;
  if (lbls.includes('l_blocked')) score -= 18;
  if (isQuick && ctx.remainingMin < 45) score += 12;
  let timePenalty = 0;
  if (t.est && ctx.remainingMin < t.est) {
    timePenalty = type && type.energy === 'high' ? 18 : type && type.energy === 'low' ? 5 : 10;
    score -= timePenalty;
  }
  score += Math.min(36, (t.postponedCount || 0) * 12);
  const ageDays = (Date.now() - (t.createdAt || Date.now())) / 86400000;
  if (ageDays > 7) score += Math.min(30, Math.round((ageDays - 7) * 3));
  if (t.proj) {const proj = S.projects.find(p => p.id === t.proj); if (proj?.due) {const days = Math.ceil((new Date(proj.due) - new Date(ctx.today)) / 86400000); if (days >= 0) {if (days <= 3) score += 30; else if (days <= 7) score += 15;}}}
  return Math.round(score);
}
function scoreBreakdown(t, ctx) {
  if (t.done) return 'concluída';
  if (t.next) return 'marcada como próxima';
  const parts = [];
  parts.push('prioridade ' + PR[t.pr].toLowerCase() + ' +' + [40,25,12][t.pr]);
  if (t.due) {const days = Math.ceil((new Date(t.due) - new Date(ctx.today)) / 86400000); const bonus = days < 0 ? 80 : days === 0 ? 55 : days === 1 ? 40 : days <= 3 ? 25 : days <= 7 ? 12 : 4; parts.push('prazo ' + (days < 0 ? 'vencido' : days === 0 ? 'hoje' : 'em '+days+'d') + ' +' + bonus);}
  const type = TASK_TYPES.find(x => x.id === t.type);
  if (type) {
    const rank = {low:1, med:2, high:3};
    const diff = Math.abs((rank[type.energy]||2) - (rank[ctx.energy]||2));
    const fit = diff === 0 ? 'encaixa na energia' : diff === 1 ? 'energia vizinha' : 'energia distante';
    parts.push('demanda ' + type.n.toLowerCase() + ' · ' + fit + ' ' + (diff === 0 ? '+20' : diff === 1 ? '+4' : '-12'));
    if (type.energy === 'high' && ctx.remainingMin < 25) parts.push('janela curta para alta demanda -6');
    else if ((type.id === 'admin' || type.id === 'manutencao') && ctx.remainingMin < 30) parts.push('baixa demanda cabe na janela +6');
    if (t.est && ctx.remainingMin < t.est) {
      const penalty = type.energy === 'high' ? 18 : type.energy === 'low' ? 5 : 10;
      parts.push('não cabe na janela -' + penalty);
    }
  }
  const lbls = t.labels || [];
  if (lbls.includes('l_easy')) parts.push('fácil +6');
  if (lbls.includes('l_quick')) parts.push('rápida +6');
  if (lbls.includes('l_blocked')) parts.push('bloqueada -18');
  if (t.postponedCount >= 2) parts.push('adiada ' + t.postponedCount + 'x +' + Math.min(36, t.postponedCount * 12));
  const ageDays = Math.floor((Date.now() - (t.createdAt || Date.now())) / 86400000);
  if (ageDays > 7) parts.push('parada ' + ageDays + 'd +' + Math.min(30, Math.round((ageDays - 7) * 3)));
  parts.push('total ' + computeTaskScore(t, ctx));
  return parts.join(' · ');
}
function scoreClass(score) {if (score >= 75) return 'hot'; if (score >= 50) return 'warm'; if (score < 25) return 'cold'; return '';}
function buildCtx() {
  const cap = S.cfg.cap || 360;
  const spent = dayTasks(day).filter(t => taskSection(t) === 'work').reduce((a,t) => a + taskMinutes(t), 0);
  return {today: iso(new Date()), energy: currentEnergy(), cap, remainingMin: Math.max(0, cap - spent)};
}
function isStuck(t) {if (t.done) return false; const p = t.postponedCount || 0; if (p >= 3) return true; if (p >= 2 && t.due) {const d = Math.ceil((new Date(t.due) - new Date()) / 86400000); if (d <= 3) return true;} return false;}
function isUrgentStuck(t) {if (!isStuck(t) || !t.due) return false; const d = Math.ceil((new Date(t.due) - new Date()) / 86400000); return d <= 3;}
function isOverEstimate(t) {return t.est > 0 && taskMinutes(t) > t.est * 2 && !t.done;}

/* --- VAGAS --- */
function isFollowUpInteraction(i) {
  return !i || !i.kind || i.kind === 'followup';
}
function jobFollowUpCycleResetAt(app) {
  const hist = Array.isArray(app && app.stageHistory) ? app.stageHistory : [];
  let maxAt = 0;
  for (let i = 0; i < hist.length; i++) {
    const h = hist[i];
    if (h && h.resetFollowUp === true && (+h.at || 0) > maxAt) maxAt = +h.at;
  }
  return maxAt;
}
function jobCycleFollowUps(app) {
  if (!app) return 0;
  const ints = Array.isArray(app.interactions) ? app.interactions : [];
  const resetAt = jobFollowUpCycleResetAt(app);
  if (resetAt > 0) {
    return ints.filter(i => isFollowUpInteraction(i) && (+i.at || 0) > resetAt).length;
  }
  if (typeof app.followUpsDone === 'number' && isFinite(app.followUpsDone)) return Math.max(0, app.followUpsDone);
  return ints.filter(isFollowUpInteraction).length;
}
function hasJobResponded(app) {
  if (!app) return false;
  if (app.firstResponseAt) return true;
  if (JOB_RESPONSE_STAGES.includes(app.stage)) return true;
  if (Array.isArray(app.stageHistory) && app.stageHistory.some(h => h && JOB_RESPONSE_STAGES.includes(h.stage))) return true;
  if (Array.isArray(app.interactions) && app.interactions.some(i => i && i.kind === 'reply')) return true;
  return false;
}
function hasJobApplied(app) {
  if (!app) return false;
  if (app.appliedAt) return true;
  if (hasJobResponded(app)) return true;
  if (app.stage && app.stage !== 'prospect' && app.stage !== 'withdrawn') return true;
  if (Array.isArray(app.stageHistory) && app.stageHistory.some(h => h && h.stage && h.stage !== 'prospect' && h.stage !== 'withdrawn')) return true;
  return false;
}
function jobLastResponseStage(app) {
  const hist = Array.isArray(app && app.stageHistory) ? app.stageHistory.slice().sort((a, b) => (+a.at || 0) - (+b.at || 0)) : [];
  for (let i = hist.length - 1; i >= 0; i--) {
    const st = hist[i] && hist[i].stage;
    if (JOB_CONVERSATION_STAGES.includes(st)) return JOB_STAGES.find(s => s.id === st) || null;
  }
  if (JOB_CONVERSATION_STAGES.includes(app && app.stage)) return JOB_STAGES.find(s => s.id === app.stage) || null;
  for (let i = hist.length - 1; i >= 0; i--) {
    const st = hist[i] && hist[i].stage;
    if (JOB_RESPONSE_STAGES.includes(st)) return JOB_STAGES.find(s => s.id === st) || null;
  }
  return null;
}
function isJobGhostedAfterReply(app) {
  return !!(app && app.stage === 'ghosted' && hasJobResponded(app));
}
function jobDaysSinceLastTouch(app) {
  if (!app) return 0;
  let ref = 0;
  if (app.lastContact && isIsoDate(app.lastContact)) {
    const d = parseIsoLocal(app.lastContact);
    if (d) ref = d.getTime();
  }
  if (!ref && app.lastInteractionAt) ref = +app.lastInteractionAt || 0;
  if (!ref && Array.isArray(app.stageHistory) && app.stageHistory.length) ref = +app.stageHistory[app.stageHistory.length - 1].at || 0;
  if (!ref) ref = +app.foundAt || +app.createdAt || Date.now();
  return Math.max(0, Math.floor((Date.now() - ref) / 86400000));
}
function jobFollowUpState(app, todayIso) {
  if (!app) return 'none';
  if (isJobTerminal(app)) return 'terminal';
  if (app.stage === 'prospect') return 'prospect';
  if (jobCycleFollowUps(app) >= JOB_FOLLOWUP_MAX) return 'exhausted';
  if (!app.nextFollowUp || !isIsoDate(app.nextFollowUp)) return 'none';
  const td = todayIso || iso(new Date());
  if (app.nextFollowUp < td) return 'overdue';
  if (app.nextFollowUp === td) return 'today';
  return 'scheduled';
}
function isJobFollowUpDue(app, onlyOverdue, todayIso) {
  if (!app || isJobTerminal(app) || app.stage === 'prospect') return false;
  if (jobCycleFollowUps(app) >= JOB_FOLLOWUP_MAX) return false;
  if (!app.nextFollowUp || !isIsoDate(app.nextFollowUp)) return false;
  const td = todayIso || iso(new Date());
  return onlyOverdue ? app.nextFollowUp < td : app.nextFollowUp <= td;
}
function jobDefaultTemplateId(app) {
  if (hasJobResponded(app) && JOB_CONVERSATION_STAGES.includes(app && app.stage)) return 'nego';
  if (jobCycleFollowUps(app) >= 1) return 'fu2';
  return 'fu1';
}
function jobFollowUpTemplateText(app, tplId) {
  const list = (typeof JOB_FOLLOWUP_TEMPLATES !== 'undefined' && Array.isArray(JOB_FOLLOWUP_TEMPLATES)) ? JOB_FOLLOWUP_TEMPLATES : [];
  const tpl = list.find(t => t.id === tplId) || list[0];
  if (!tpl) return '';
  const contactRaw = String((app && app.contactName) || '').trim();
  const firstName = contactRaw ? contactRaw.split(/\s+/)[0] : '';
  const nome = firstName || 'pessoal';
  const cliente = String((app && app.client) || '').trim() || 'sua equipe';
  const vaga = String((app && app.role) || '').trim() || 'esta oportunidade';
  return tpl.body
    .replace(/\{\{nome\}\}/g, nome)
    .replace(/\{\{cliente\}\}/g, cliente)
    .replace(/\{\{vaga\}\}/g, vaga);
}
function daysInJobStage(app) {const last = app.stageHistory?.slice(-1)[0]; if (!last) return 0; return Math.floor((Date.now() - last.at) / 86400000);}
function jobStage(app) {return JOB_STAGES.find(s => s.id === app.stage) || JOB_STAGES[0];}
function isJobTerminal(app) {return JOB_TERMINAL.includes(app.stage);}
function jobScore(app) {const base = {prospect:20,applied:35,screening:55,interview:70,challenge:65,offer:90,negotiation:95}[app.stage]; if (base == null) return -1000; let score = base; if (app.nextFollowUp) {const today = iso(new Date()); if (app.nextFollowUp < today) score += 30; else if (app.nextFollowUp === today) score += 20; else {const d = Math.ceil((new Date(app.nextFollowUp) - new Date(today)) / 86400000); if (d <= 3) score += 10;}} const tk = app.ticket || 0; if (tk >= 5000) score += 15; else if (tk >= 2000) score += 10; else if (tk >= 500) score += 5; score += [15, 5, 0][app.priority] ?? 0; const days = daysInJobStage(app); if (days >= 21) score -= 10; else if (days >= 14) score -= 5; return Math.round(score);}
function updateJobNextFollowUp(app) {const st = jobStage(app); const done = jobCycleFollowUps(app); if (app.stage === 'prospect' || !st.cadence || done >= JOB_FOLLOWUP_MAX) {app.nextFollowUp = ''; return;} const base = app.lastInteractionAt || app.stageHistory?.slice(-1)[0]?.at || Date.now(); const d = new Date(base); d.setDate(d.getDate() + st.cadence); app.nextFollowUp = iso(d);}
function changeJobStage(app, newStage, opts) {
  if (!app || app.stage === newStage) return;
  const o = opts || {};
  const prevStage = app.stage;
  const now = Date.now();
  const shouldReset = !!o.resetFollowUp
    || (prevStage === 'ghosted' && !JOB_TERMINAL.includes(newStage))
    || ((prevStage === 'prospect' || prevStage === 'applied') && JOB_CONVERSATION_STAGES.includes(newStage));
  app.stageHistory = Array.isArray(app.stageHistory) ? app.stageHistory : [];
  const entry = {stage: newStage, at: now};
  if (shouldReset) entry.resetFollowUp = true;
  app.stageHistory.push(entry);
  app.stage = newStage;
  app.lastInteractionAt = now;
  if (newStage !== 'prospect' && newStage !== 'withdrawn' && !app.appliedAt) app.appliedAt = now;
  if (!app.firstResponseAt && JOB_RESPONSE_STAGES.includes(newStage)) app.firstResponseAt = now;
  updateJobNextFollowUp(app);
  touch(app);
  if (!o.silent) toast('Estágio: ' + jobStage(app).n);
}
function recordJobInteraction(app, opts) {
  if (!app) return false;
  const o = opts || {};
  const cycleDone = jobCycleFollowUps(app);
  if (isJobTerminal(app) || cycleDone >= JOB_FOLLOWUP_MAX) {toast('Limite de 2 follow-ups atingido', true); return false;}
  const now = Date.now();
  const nextStep = cycleDone + 1;
  const respondedBefore = hasJobResponded(app);
  app.lastInteractionAt = now;
  app.lastContact = iso(new Date(now));
  const rawDone = (typeof app.followUpsDone === 'number' && isFinite(app.followUpsDone)) ? app.followUpsDone : 0;
  app.followUpsDone = Math.max(rawDone, cycleDone) + 1;
  app.interactions = Array.isArray(app.interactions) ? app.interactions : [];
  app.interactions.unshift({
    at: now,
    note: String(o.note || '').trim() || ('Follow-up ' + nextStep + '/' + JOB_FOLLOWUP_MAX),
    kind: 'followup',
    step: nextStep,
    channel: String(o.channel || '').trim(),
    stage: app.stage
  });
  if (nextStep >= JOB_FOLLOWUP_MAX) {
    // 2/2 em qualquer etapa ativa move para Sem resposta preservando appliedAt/firstResponseAt.
    changeJobStage(app, 'ghosted', {silent: true});
    app.nextFollowUp = '';
    touch(app);
    if (!o.silent) toast(respondedBefore ? 'Follow-up 2/2 · Sem resposta (taxa de resposta mantida)' : 'Follow-up 2/2 · Sem resposta (encerrado)');
    return true;
  }
  if (o.nextDate && isIsoDate(o.nextDate)) app.nextFollowUp = o.nextDate;
  else updateJobNextFollowUp(app);
  touch(app);
  if (!o.silent) toast('Follow-up ' + nextStep + '/' + JOB_FOLLOWUP_MAX + (app.nextFollowUp ? ' · próximo ' + fmtDate(app.nextFollowUp) : ''));
  return true;
}
function markJobResponded(app, targetStage, note) {
  if (!app) return false;
  const validTarget = targetStage && JOB_STAGES.some(s => s.id === targetStage) && !JOB_TERMINAL.includes(targetStage) && targetStage !== 'prospect';
  const st = validTarget ? targetStage : ((app.stage === 'applied' || app.stage === 'prospect' || isJobTerminal(app)) ? 'screening' : app.stage);
  const now = Date.now();
  if (!app.appliedAt) app.appliedAt = app.foundAt || now;
  if (!app.firstResponseAt) app.firstResponseAt = now;
  const stObj = JOB_STAGES.find(s => s.id === st);
  app.interactions = Array.isArray(app.interactions) ? app.interactions : [];
  app.interactions.unshift({
    at: now,
    note: String(note || '').trim() || ('Cliente respondeu → ' + (stObj ? stObj.n : st)),
    kind: 'reply',
    stage: st
  });
  app.lastContact = iso(new Date(now));
  app.lastInteractionAt = now;
  if (app.stage !== st) {
    changeJobStage(app, st, {silent: true, resetFollowUp: true});
  } else {
    app.stageHistory = Array.isArray(app.stageHistory) ? app.stageHistory : [];
    app.stageHistory.push({stage: st, at: now, resetFollowUp: true});
    updateJobNextFollowUp(app);
  }
  touch(app);
  toast('Resposta registrada · ' + jobStage(app).n);
  return true;
}
function snoozeJobFollowUp(app, daysOrIso) {
  if (!app) return false;
  if (isJobTerminal(app) || jobCycleFollowUps(app) >= JOB_FOLLOWUP_MAX) {toast('Limite de 2 follow-ups atingido', true); return false;}
  const raw = String(daysOrIso == null ? '' : daysOrIso).trim();
  if (isIsoDate(raw)) {
    app.nextFollowUp = raw.slice(0, 10);
  } else {
    const days = Math.max(1, parseInt(raw, 10) || 3);
    const d = new Date(); d.setDate(d.getDate() + days);
    app.nextFollowUp = iso(d);
  }
  touch(app);
  toast('Follow-up adiado para ' + fmtDate(app.nextFollowUp));
  return true;
}
/* v136 — captura de vaga tolerante. Aceita, em qualquer ordem:
   `Cliente - Vaga` (ou `–`/`|`), URL em qualquer posição, `~ticket` (3.5k/R$ 3.500),
   `!a|!m|!b`, `@plataforma`, `#área` e `+estágio`. Nunca mais injeta "undefined". */
const JOB_STAGE_ALIASES = {
  prospecto:'prospect', prospect:'prospect', prospectivo:'prospect',
  aplicada:'applied', aplicado:'applied', applied:'applied',
  triagem:'screening', screening:'screening',
  entrevista:'interview', interview:'interview',
  teste:'challenge', challenge:'challenge', desafio:'challenge',
  oferta:'offer', offer:'offer',
  negociacao:'negotiation', negotiation:'negotiation',
  aceito:'accepted', aceita:'accepted', accepted:'accepted',
  rejeitado:'rejected', rejeitada:'rejected', rejected:'rejected',
  semresposta:'ghosted', ghosted:'ghosted', fantasma:'ghosted',
  desisti:'withdrawn', desistiu:'withdrawn', withdrawn:'withdrawn'
};
function normLoose(s) {return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');}
function jobStageFromToken(tok) {
  const k = normLoose(tok);
  if (!k) return null;
  if (JOB_STAGE_ALIASES[k]) return JOB_STAGE_ALIASES[k];
  const byName = JOB_STAGES.find(s => normLoose(s.n) === k);
  if (byName) return byName.id;
  return JOB_STAGES.find(s => s.id === k)?.id || null;
}
function cleanJobUrl(raw) {
  let u = String(raw || '').trim().replace(/[),.;]+$/, '');
  if (!u) return '';
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+/i.test(u)) return u.split('?')[0].trim();
  if (/^www\./i.test(u)) u = 'https://' + u;
  if (!/^https?:\/\//i.test(u)) return '';
  try {
    const url = new URL(u);
    ['utm_source','utm_medium','utm_campaign','utm_term','utm_content','utm_id','fbclid','gclid','ref','ref_src','trackingId'].forEach(k => url.searchParams.delete(k));
    return url.toString();
  } catch (e) { return u; }
}
function jobTicketFromToken(tok) {
  let s = String(tok || '').toLowerCase().replace(/[^\dk.,]/g, '');
  if (!s) return 0;
  const thousands = /k$/.test(s);
  if (thousands) {
    s = s.replace(/k$/, '').replace(',', '.');
    const nk = parseFloat(s);
    return isFinite(nk) ? Math.round(nk * 1000) : 0;
  }
  s = s.replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.');
  const n = parseFloat(s);
  return isFinite(n) ? Math.round(n) : 0;
}
function parseJobInput(s) {
  if (s == null || !String(s).trim()) return null;
  let rest = String(s);
  const warnings = [];
  let url = '', ticket = 0, priority = 1, platform = '', area = '', stage = '';

  const urlMatch = rest.match(/(https?:\/\/|www\.|mailto:)[^\s|]+/i);
  if (urlMatch) {
    const cleaned = cleanJobUrl(urlMatch[0]);
    if (cleaned) { url = cleaned; rest = rest.replace(urlMatch[0], ' '); }
    else warnings.push('link inválido ignorado');
  }
  rest = rest.replace(/~\s*([^\s]+)/g, (m, tok) => {
    const v = jobTicketFromToken(tok);
    if (v) { ticket = v; return ' '; }
    return m;
  });
  rest = rest.replace(/!\s*([amb])\b/gi, (m, x) => {priority = {a:0, m:1, b:2}[x.toLowerCase()]; return ' ';});
  rest = rest.replace(/\+\s*([^\s]+)/g, (m, tok) => {
    const st = jobStageFromToken(tok);
    if (st) { stage = st; return ' '; }
    warnings.push('estágio "' + tok + '" não reconhecido');
    return m;
  });
  rest = rest.replace(/@([^\s]+)/g, (m, tok) => {
    const k = normLoose(tok);
    const f = jobPlatforms().find(x => normLoose(x).startsWith(k) || k.startsWith(normLoose(x)));
    if (f) { platform = f; }
    else { platform = tok; warnings.push('plataforma "' + tok + '" não está na lista (salva como está)'); }
    return ' ';
  });
  rest = rest.replace(/#([^\s]+)/g, (m, tok) => {
    const k = normLoose(tok);
    const f = jobAreas().find(x => normLoose(x).startsWith(k));
    if (f) { area = f; }
    else { area = tok; warnings.push('área "' + tok + '" não está na lista (salva como está)'); }
    return ' ';
  });

  const parts = rest.replace(/\s+/g, ' ').trim()
    .split(/\s*[|–—]\s*|\s+-\s+/)
    .map(x => x.replace(/^[\s:]+|[\s:]+$/g, '').trim()).filter(Boolean);
  const client = parts[0] || '';
  if (!client) return null;
  const role = parts.slice(1).join(' - ');
  return {job: mkJob({client, role, url, platform, area, ticket, priority, stage: stage || 'prospect'}), warnings};
}
function parseJobLine(s) {const r = parseJobInput(s); return r ? r.job : null;}
function jobFeedbackText(r) {
  if (!r || !r.job) return '';
  const j = r.job;
  const bits = [j.client, j.role, j.platform, jobStage(j).n, j.ticket ? fmtBRL(j.ticket) : '', j.url ? 'link ✓' : ''].filter(Boolean);
  const warn = (r.warnings && r.warnings.length) ? ' · ' + r.warnings[0] : '';
  return bits.join(' · ') + warn;
}
/* Identidade para detectar duplicata: URL normalizada ou (cliente + cargo). */
function jobUrlKey(u) {
  const c = cleanJobUrl(u);
  if (!c) return '';
  if (/^mailto:/i.test(c)) return c.toLowerCase();
  return c.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/#.*$/, '').replace(/\/+$/, '');
}
function jobDupeKey(j) {
  if (!j) return '';
  const u = jobUrlKey(j.url);
  if (u) return 'u:' + u;
  return 'n:' + normLoose(j.client) + '|' + normLoose(j.role);
}
function findDupeJob(job, pool) {
  const list = pool || alive(S.applications);
  const uKey = jobUrlKey(job && job.url);
  if (uKey) {
    const byUrl = list.find(a => jobUrlKey(a.url) === uKey);
    if (byUrl) return byUrl;
  }
  const cKey = normLoose(job && job.client);
  const rKey = normLoose(job && job.role);
  if (!cKey && !rKey) return null;
  const nKey = cKey + '|' + rKey;
  return list.find(a => {
    const aKey = normLoose(a.client) + '|' + normLoose(a.role);
    if (aKey !== nKey) return false;
    const au = jobUrlKey(a.url);
    return !uKey || !au || au === uKey;
  }) || null;
}
function inferJobPlatformFromUrl(u) {
  const s = String(u || '').toLowerCase();
  if (!s) return '';
  if (s.startsWith('mailto:')) return 'E-mail';
  const hints = [
    ['linkedin', 'LinkedIn'], ['gupy', 'Gupy'], ['indeed', 'Indeed'],
    ['catho', 'Catho'], ['trabalhabrasil', 'Trabalha Brasil'],
    ['discord', 'Discord'], ['twitter.com', 'Twitter/X'], ['x.com', 'Twitter/X'],
    ['instagram', 'Instagram'], ['ytjobs', 'YTJobs']
  ];
  for (const [needle, label] of hints) {
    if (s.includes(needle)) {
      const matched = jobPlatforms().find(p => normLoose(p) === normLoose(label));
      return matched || label;
    }
  }
  return '';
}
function jobPriorityValue(v) {
  if (v === 0 || v === '0') return 0;
  if (v === 2 || v === '2') return 2;
  const k = normLoose(v);
  if (k.startsWith('alt') || k === 'high') return 0;
  if (k.startsWith('baix') || k === 'low') return 2;
  return 1;
}
function exportJobsPayload(apps) {
  const list = (apps || alive(S.applications)).filter(a => a && !a.deletedAt);
  const prioNames = ['alta', 'media', 'baixa'];
  const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim());
  const maxFu = (typeof JOB_FOLLOWUP_MAX !== 'undefined') ? JOB_FOLLOWUP_MAX : 2;
  const statusOf = a => {
    if (JOB_TERMINAL.includes(a.stage)) return 'terminal';
    const done = (typeof a.followUpsDone === 'number' && isFinite(a.followUpsDone)) ? a.followUpsDone : (a.interactions || []).length;
    if (done >= maxFu) return 'none';
    if (!a.nextFollowUp || !isIsoDate(a.nextFollowUp)) return 'none';
    const td = iso(new Date());
    if (a.nextFollowUp < td) return 'overdue';
    if (a.nextFollowUp === td) return 'today';
    return 'scheduled';
  };
  return {
    format: 'atelier-vagas',
    version: 2,
    exportedAt: new Date().toISOString(),
    sync: true,
    direcao: 'atelier-para-triagem',
    vagas: list.map(a => {
      const done = (typeof a.followUpsDone === 'number' && isFinite(a.followUpsDone)) ? a.followUpsDone : (a.interactions || []).length;
      const contactRaw = String(a.contactInfo || '').trim();
      const email = emailOk(contactRaw) ? contactRaw : '';
      const discord = (!email && typeof isDiscordHandle === 'function' && isDiscordHandle(contactRaw)) ? contactRaw : '';
      const contatoInfo = email || discord || contactRaw || '';
      const canal = email ? 'email' : (discord ? 'discord' : (contatoInfo ? 'outro' : ''));
      const hist = (a.interactions || []).map((h, i) => ({
        em: h && h.at ? iso(new Date(h.at)) : '',
        numero: i + 1,
        canal: String((h && h.channel) || ''),
        tipo: String((h && h.kind) || ''),
        step: (h && h.step != null) ? h.step : null,
        mensagem: String((h && (h.note || h.mensagem)) || 'Interação')
      }));
      return {
        atelier_id: a.id || '',
        id: a.id || '',
        cliente: a.client || '',
        vaga: a.role || '',
        link: a.url || '',
        url: a.url || '',
        plataforma: a.platform || '',
        area: a.area || '',
        subarea: a.subarea || '',
        expectativa_ganho: Number(a.ticket) || 0,
        ticket: Number(a.ticket) || 0,
        prioridade: prioNames[a.priority] || 'media',
        priority: a.priority != null ? a.priority : 1,
        estagio: a.stage || 'prospect',
        origem: 'atelier',
        contato: a.contactName || '',
        contato_info: contatoInfo,
        contato_canal: canal,
        canal,
        contato_discord: discord,
        email,
        email_valid: !!email,
        tem_contato: !!contatoInfo,
        notas: a.notes || '',
        descricao: '',
        followup: a.nextFollowUp || '',
        nextFollowUp: a.nextFollowUp || '',
        followUpsDone: done,
        cycleFollowUps: jobCycleFollowUps(a),
        everResponded: hasJobResponded(a),
        ghostedAfterResponse: isJobGhostedAfterReply(a),
        lastContact: a.lastContact || '',
        followUpStatus: statusOf(a),
        followup_historico: hist,
        encontrada_em: a.foundAt || a.createdAt || null,
        aplicada_em: a.appliedAt || null,
        primeira_resposta_em: a.firstResponseAt || null
      };
    })
  };
}
function importJobsPayload(payload) {
  const arr = Array.isArray(payload) ? payload
    : (payload && Array.isArray(payload.vagas)) ? payload.vagas
    : (payload && Array.isArray(payload.jobs)) ? payload.jobs
    : (payload && Array.isArray(payload.applications)) ? payload.applications : null;
  if (!arr) return {ok: false, error: 'JSON deve ser uma lista ou ter o campo "vagas"'};
  let added = 0, updated = 0, skipped = 0, invalid = 0;
  const pool = alive(S.applications);
  arr.forEach(raw => {
    if (!raw || typeof raw !== 'object') { invalid++; return; }
    const url = cleanJobUrl(raw.link || raw.url || '');
    const client = String(raw.cliente ?? raw.empresa ?? raw.client ?? '').trim();
    const role = String(raw.vaga ?? raw.cargo ?? raw.role ?? '').trim();
    if (!client && !role && !url) { invalid++; return; }
    const rawPlat = String(raw.plataforma ?? raw.platform ?? '').trim();
    const platMatch = rawPlat ? jobPlatforms().find(p => normLoose(p) === normLoose(rawPlat)) : null;
    const platform = platMatch || rawPlat || inferJobPlatformFromUrl(url);
    const rawArea = String(raw.area ?? raw.categoria ?? '').trim();
    const areaMatch = rawArea ? jobAreas().find(a => normLoose(a) === normLoose(rawArea)) : null;
    const area = areaMatch || rawArea;
    const rawSub = String(raw.subarea ?? '').trim();
    const subMatch = rawSub ? jobSubareas().find(s => normLoose(s) === normLoose(rawSub)) : null;
    const subarea = subMatch || rawSub;
    const ticket = Math.max(0, Math.round(Number(raw.expectativa_ganho ?? raw.ticket ?? 0) || 0));
    const priority = jobPriorityValue(raw.prioridade ?? raw.priority);
    const stageRaw = raw.estagio ?? raw.stage ?? '';
    const stage = (stageRaw && jobStageFromToken(stageRaw)) || 'prospect';
    const contactName = String(raw.contato ?? raw.contactName ?? '').trim();
    const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim());
    const rawEmail = String(raw.email ?? '').trim();
    const rawContactInfo = String(raw.contato_info ?? raw.contactInfo ?? '').trim();
    const rawDiscord = String(raw.contato_discord ?? raw.discord ?? '').trim();
    const handleOk = v => (typeof isDiscordHandle === 'function' ? isDiscordHandle(v) : /^@[A-Za-z0-9_.-]{2,32}$/.test(String(v || '').trim()));
    let contactInfo = '';
    if (emailOk(rawEmail)) contactInfo = rawEmail;
    else if (emailOk(rawContactInfo)) contactInfo = rawContactInfo;
    else if (rawDiscord && handleOk(rawDiscord)) contactInfo = rawDiscord;
    else if (handleOk(rawEmail)) contactInfo = rawEmail;
    else if (handleOk(rawContactInfo)) contactInfo = rawContactInfo;
    else contactInfo = rawContactInfo; // nunca promove texto inválido a e-mail
    if (!contactInfo && /^mailto:/i.test(url)) {
      const mail = url.replace(/^mailto:/i, '').split('?')[0].trim();
      if (emailOk(mail)) contactInfo = mail;
    }
    const descParts = [raw.notas ?? raw.notes, raw.descricao ?? raw.description].map(x => String(x || '').trim()).filter(Boolean);
    const notes = [...new Set(descParts)].join('\n\n');
    const nextFollowUp = isIsoDate(String(raw.followup ?? raw.nextFollowUp ?? '')) ? String(raw.followup ?? raw.nextFollowUp).slice(0, 10) : '';
    const followUpsDone = Math.max(0, parseInt(raw.followUpsDone ?? raw.followupFeitos ?? 0, 10) || 0);
    const lastContactRaw = String(raw.lastContact ?? raw.ultimoContato ?? '').trim();
    const lastContact = isIsoDate(lastContactRaw) ? lastContactRaw.slice(0, 10) : '';
    const rawHist = Array.isArray(raw.followup_historico) ? raw.followup_historico : (Array.isArray(raw.interactions) ? raw.interactions : []);
    const interactions = rawHist.map(h => {
      const it = {at: Number(h && h.at) || (isIsoDate(String(h && (h.em || h.date) || '')) ? new Date(String(h.em || h.date) + 'T12:00:00').getTime() : Date.now()), note: String((h && (h.mensagem || h.note)) || 'Interação')};
      if (h && (h.tipo || h.kind)) it.kind = String(h.tipo || h.kind);
      if (h && h.step != null && isFinite(Number(h.step))) it.step = Number(h.step);
      if (h && (h.canal || h.channel)) it.channel = String(h.canal || h.channel);
      return it;
    }).slice(0, 30);
    const appliedAt = Number(raw.aplicada_em ?? raw.appliedAt) || null;
    const firstResponseAt = Number(raw.primeira_resposta_em ?? raw.firstResponseAt) || null;
    const foundAt = Number(raw.encontrada_em ?? raw.foundAt) || Date.now();
    const candidate = mkJob({
      client: client || role || 'Cliente não informado',
      role, url, platform, area, subarea, ticket, priority,
      contactName, contactInfo, notes, stage, nextFollowUp,
      followUpsDone, lastContact, lastInteractionAt: interactions[0]?.at || null, interactions,
      foundAt,
      appliedAt: appliedAt || ((stage !== 'prospect' && stage !== 'withdrawn') ? (foundAt || Date.now()) : null),
      firstResponseAt: firstResponseAt || (JOB_RESPONSE_STAGES.includes(stage) ? Date.now() : null),
      stageHistory: [{stage, at: Date.now()}]
    });
    if (followUpsDone >= JOB_FOLLOWUP_MAX) {
      candidate.nextFollowUp = '';
      if (stage === 'prospect' || stage === 'applied') {
        candidate.stage = 'ghosted';
        candidate.stageHistory = [{stage: 'ghosted', at: Date.now()}];
      }
    } else if (stage !== 'prospect' && !candidate.nextFollowUp) updateJobNextFollowUp(candidate);
    const existing = findDupeJob(candidate, pool);
    if (existing) {
      let changed = false;
      [['url', url], ['platform', platform], ['area', area], ['subarea', subarea], ['contactName', contactName], ['notes', notes], ['nextFollowUp', nextFollowUp]].forEach(([k, val]) => {
        if (!existing[k] && val) { existing[k] = val; changed = true; }
      });
      if (contactInfo && (!existing.contactInfo || (emailOk(contactInfo) && !emailOk(existing.contactInfo)))) {
        existing.contactInfo = contactInfo; changed = true;
      }
      if (!existing.ticket && ticket > 0) { existing.ticket = ticket; changed = true; }
      if (followUpsDone > (existing.followUpsDone || 0)) { existing.followUpsDone = followUpsDone; changed = true; }
      if (lastContact && (!existing.lastContact || lastContact > existing.lastContact)) { existing.lastContact = lastContact; changed = true; }
      if (interactions.length && (!Array.isArray(existing.interactions) || existing.interactions.length < interactions.length)) { existing.interactions = interactions; changed = true; }
      if (nextFollowUp && !existing.nextFollowUp && (existing.followUpsDone || 0) < JOB_FOLLOWUP_MAX) { existing.nextFollowUp = nextFollowUp; changed = true; }
      if ((existing.followUpsDone || 0) >= JOB_FOLLOWUP_MAX) {
        if (existing.nextFollowUp) { existing.nextFollowUp = ''; changed = true; }
        if (existing.stage === 'prospect' || existing.stage === 'applied') {
          existing.stage = 'ghosted';
          existing.stageHistory = existing.stageHistory || [];
          existing.stageHistory.push({stage: 'ghosted', at: Date.now()});
          changed = true;
        }
      }
      if (stage !== 'prospect' && existing.stage === 'prospect') {
        existing.stage = stage;
        existing.stageHistory = existing.stageHistory || [];
        existing.stageHistory.push({stage, at: Date.now()});
        existing.lastInteractionAt = Date.now();
        if (!existing.appliedAt && candidate.appliedAt) existing.appliedAt = candidate.appliedAt;
        if (!existing.firstResponseAt && candidate.firstResponseAt) existing.firstResponseAt = candidate.firstResponseAt;
        if (!existing.nextFollowUp) updateJobNextFollowUp(existing);
        changed = true;
      }
      if (changed) { touch(existing); updated++; }
      else skipped++;
      return;
    }
    S.applications.push(candidate);
    pool.push(candidate);
    added++;
  });
  return {ok: true, added, updated, skipped, invalid};
}
/* Lote: uma vaga por linha. Devolve o status de cada linha para a prévia.
   Marca duplicata contra o que já existe e também contra uma linha anterior do mesmo lote. */
function parseJobLines(text) {
  const seen = new Set();
  return String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(line => {
    const r = parseJobInput(line);
    if (!r) return {line, job: null, warnings: [], error: 'não deu para ler', dupe: null};
    const key = jobDupeKey(r.job);
    const existing = findDupeJob(r.job);
    const sameInBatch = !existing && seen.has(key);
    seen.add(key);
    return {line, job: r.job, warnings: r.warnings, error: '', dupe: existing || (sameInBatch ? {sameInBatch: true} : null)};
  });
}
function addJobFromInput(text) {
  // v138 — colou só o link? Não some: avisa e abre o formulário com o link preenchido.
  if (/^\s*(https?:\/\/|www\.)\S*\s*$/i.test(String(text || ''))) {
    return {ok: false, reason: 'urlOnly', url: cleanJobUrl(String(text).trim())};
  }
  const r = parseJobInput(text);
  if (!r) return {ok: false, reason: 'empty'};
  if (findDupeJob(r.job)) return {ok: false, reason: 'dupe', job: r.job};
  S.applications.push(r.job);
  return {ok: true, job: r.job, warnings: r.warnings};
}
/* v121 — taxonomia editável de Vagas. Sem cfg.jobAreas, deriva das habilidades;
   depois que o usuário edita, a lista dele manda (inclusive vazia). */
function jobAreas() {
  if (Array.isArray(S.cfg && S.cfg.jobAreas)) return S.cfg.jobAreas.slice();
  return alive(S.skills).filter(s => !s.archived).map(s => s.n);
}
function jobSubareas() {
  if (Array.isArray(S.cfg && S.cfg.jobSubareas)) return S.cfg.jobSubareas.slice();
  return JOB_SUBAREAS.slice();
}
function jobAreaOptions(current) {
  const list = jobAreas();
  if (current && !list.includes(current)) list.push(current);
  return list;
}
function jobSubareaOptions(current) {
  const list = jobSubareas();
  if (current && !list.includes(current)) list.push(current);
  return list;
}
function jobPlatforms() {
  if (Array.isArray(S.cfg && S.cfg.jobPlatforms)) return S.cfg.jobPlatforms.slice();
  return JOB_PLATFORMS.slice();
}
function jobPlatformOptions(current) {
  const list = jobPlatforms();
  if (current && !list.includes(current)) list.push(current);
  return list;
}
/* Opções de filtro incluem valores em uso mesmo que tenham sido removidos da
   taxonomia (ex.: vaga criada no PC com área que o mobile não tem). Não muda S. */
function jobAreaFilterOptions() {
  return [...new Set([...jobAreaOptions(), ...alive(S.applications).map(a => a.area).filter(Boolean)])];
}
function jobPlatformFilterOptions() {
  return [...new Set([...jobPlatformOptions(), ...alive(S.applications).map(a => a.platform).filter(Boolean)])];
}
function createFollowUpTask(app) {
  const done = jobCycleFollowUps(app);
  if (isJobTerminal(app) || done >= JOB_FOLLOWUP_MAX) {toast('Limite de 2 follow-ups atingido', true); return null;}
  const sched = isIsoDate(app.nextFollowUp) ? app.nextFollowUp : iso(new Date()); const d = isoWeekdayOf(parseIsoLocal(sched)); const skillId = app.area ? (S.skills.find(s => s.n === app.area)?.id || '') : ''; const t = mkTask(`Follow-up: ${app.role || app.client} @ ${app.client}`, {pr: app.priority, est: 15, area: 'Carreira', skills: skillId ? [skillId] : [], type: 'comunicacao', day: d, scheduled_date: sched, due: app.nextFollowUp || '', order: S.tasks.filter(x => taskDate(x) === sched).length, section:'work'}); S.tasks.push(t); app.linkedTaskId = t.id; touch(app); toast('Tarefa criada'); return t;}
function jobStats() {
  const all = alive(S.applications);
  const today = iso(new Date());
  const active = all.filter(a => !isJobTerminal(a));
  const applied = all.filter(a => hasJobApplied(a));
  const responded = applied.filter(a => hasJobResponded(a));
  const responseRate = applied.length ? responded.length / applied.length : 0;
  const timeToResponse = responded
    .filter(a => a.appliedAt && a.firstResponseAt && (a.firstResponseAt - a.appliedAt) > 60000)
    .map(a => (a.firstResponseAt - a.appliedAt) / 86400000)
    .sort((a, b) => a - b);
  const medianTime = timeToResponse.length ? timeToResponse[Math.floor(timeToResponse.length / 2)] : 0;
  const pipelineValue = active.reduce((sum, a) => sum + (a.ticket || 0) * (JOB_STAGE_PROB[a.stage] || 0), 0);
  const byStage = {}; JOB_STAGES.forEach(s => byStage[s.id] = 0); all.forEach(a => byStage[a.stage] = (byStage[a.stage] || 0) + 1);
  const byPlatform = {}; all.forEach(a => {if (!a.platform) return; if (!byPlatform[a.platform]) byPlatform[a.platform] = {applied:0, responded:0}; if (hasJobApplied(a)) byPlatform[a.platform].applied++; if (hasJobResponded(a)) byPlatform[a.platform].responded++;});
  const byArea = {}; all.forEach(a => {if (!a.area) return; if (!byArea[a.area]) byArea[a.area] = {count:0, ticket:0}; byArea[a.area].count++; byArea[a.area].ticket += a.ticket || 0;});
  const followUpOverdue = active.filter(a => isJobFollowUpDue(a, true, today)).length;
  const followUpToday = active.filter(a => a.stage !== 'prospect' && jobCycleFollowUps(a) < JOB_FOLLOWUP_MAX && a.nextFollowUp === today).length;
  const followUpDue = followUpOverdue + followUpToday;
  const followUp0 = active.filter(a => a.stage !== 'prospect' && jobCycleFollowUps(a) === 0).length;
  const followUp1 = active.filter(a => a.stage !== 'prospect' && jobCycleFollowUps(a) === 1).length;
  const ghostedAll = all.filter(a => a.stage === 'ghosted').length;
  const ghostedCold = all.filter(a => a.stage === 'ghosted' && !hasJobResponded(a)).length;
  const ghostedAfterReply = all.filter(a => a.stage === 'ghosted' && hasJobResponded(a)).length;
  const prospectCount = active.filter(a => a.stage === 'prospect').length;
  return {active, applied, responded, responseRate, medianTime, pipelineValue, byStage, byPlatform, byArea, followUpOverdue, followUpToday, followUpDue, followUp0, followUp1, ghostedAll, ghostedCold, ghostedAfterReply, prospectCount};
}

/* --- CONTATOS --- */
// v180 — prioridade de investimento relacional com vocabulário próprio por aba (Rede vs. Pessoal).
function contactInvestMeta(priority, type) {
  const p = (priority === 0 || priority === '0') ? 0 : (priority === 2 || priority === '2') ? 2 : 1;
  const isPro = type !== 'personal';
  if (isPro) {
    return [
      {level: 0, label: 'Priorizar', short: 'Priorizar', hint: 'Alto retorno · investir energia ativa'},
      {level: 1, label: 'Manter', short: 'Manter', hint: 'Ritmo regular · manter contato'},
      {level: 2, label: 'Segundo plano', short: '2º plano', hint: 'Baixo investimento · deixar mais de lado'}
    ][p];
  }
  return [
    {level: 0, label: 'Círculo íntimo', short: 'Íntimo', hint: 'Vínculo essencial · vale investir presença'},
    {level: 1, label: 'Cultivar', short: 'Cultivar', hint: 'Manter por perto no ritmo leve'},
    {level: 2, label: 'Esporádico', short: 'Esporádico', hint: 'Sem cobrança · deixar mais de lado'}
  ][p];
}
// v180 — parser seguro de rede social: aceita URL, domínio sem protocolo,
// "plataforma: @handle" ou "@handle". Bloqueia javascript: e devolve rótulo limpo.
function parseSocialLink(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return null;
  if (/^\s*javascript:/i.test(s) || /^\s*data:/i.test(s)) return null;
  const prefixMap = [
    [/^(?:ig|insta|instagram)\s*[:/]\s*@?([^\s/]+)$/i, 'Instagram', h => 'https://instagram.com/' + h, h => '@' + h],
    [/^(?:x|twitter|tw)\s*[:/]\s*@?([^\s/]+)$/i, 'X', h => 'https://x.com/' + h, h => '@' + h],
    [/^(?:li|linkedin)\s*[:/]\s*@?([^\s]+)$/i, 'LinkedIn', h => 'https://linkedin.com/in/' + h.replace(/^in\//i, ''), h => '@' + h.replace(/^in\//i, '')],
    [/^(?:be|behance)\s*[:/]\s*@?([^\s/]+)$/i, 'Behance', h => 'https://behance.net/' + h, h => '@' + h],
    [/^(?:art|artstation)\s*[:/]\s*@?([^\s/]+)$/i, 'ArtStation', h => 'https://artstation.com/' + h, h => '@' + h],
    [/^(?:gh|github)\s*[:/]\s*@?([^\s/]+)$/i, 'GitHub', h => 'https://github.com/' + h, h => '@' + h],
    [/^(?:yt|youtube)\s*[:/]\s*@?([^\s/]+)$/i, 'YouTube', h => 'https://youtube.com/@' + h, h => '@' + h],
    [/^(?:dc|discord)\s*[:/]\s*(.+)$/i, 'Discord', () => '', h => h.trim()],
    [/^(?:wa|whats|whatsapp)\s*[:/]\s*([+\d\s()-]+)$/i, 'WhatsApp', h => 'https://wa.me/' + h.replace(/\D/g, ''), h => h.trim()]
  ];
  for (const [re, platform, toHref, toHandle] of prefixMap) {
    const m = re.exec(s);
    if (m) {
      const handle = toHandle(m[1]);
      const href = toHref(m[1]);
      return {platform, handle, href, label: platform + ' · ' + handle, copyText: href || handle};
    }
  }
  const hasProto = /^https?:\/\//i.test(s);
  const looksLikeDomain = !hasProto && !s.startsWith('@') && /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(s);
  if (hasProto || looksLikeDomain) {
    const href = hasProto ? s : ('https://' + s);
    try {
      const u = new URL(href);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      const host = u.hostname.replace(/^www\./i, '').toLowerCase();
      const segs = u.pathname.split('/').filter(Boolean);
      const known = [
        ['instagram.com', 'Instagram', () => segs[0] ? '@' + segs[0].replace(/^@/, '') : ''],
        ['linkedin.com', 'LinkedIn', () => segs[1] ? segs[1] : (segs[0] || '')],
        ['x.com', 'X', () => segs[0] ? '@' + segs[0].replace(/^@/, '') : ''],
        ['twitter.com', 'X', () => segs[0] ? '@' + segs[0].replace(/^@/, '') : ''],
        ['behance.net', 'Behance', () => segs[0] ? '@' + segs[0] : ''],
        ['artstation.com', 'ArtStation', () => segs[0] ? '@' + segs[0] : ''],
        ['github.com', 'GitHub', () => segs[0] ? '@' + segs[0] : ''],
        ['youtube.com', 'YouTube', () => segs[0] || ''],
        ['wa.me', 'WhatsApp', () => segs[0] || ''],
        ['t.me', 'Telegram', () => segs[0] ? '@' + segs[0] : ''],
        ['tiktok.com', 'TikTok', () => segs[0] ? (segs[0].startsWith('@') ? segs[0] : '@' + segs[0]) : ''],
        ['vimeo.com', 'Vimeo', () => segs[0] || '']
      ];
      const hit = known.find(([dom]) => host === dom || host.endsWith('.' + dom));
      const platform = hit ? hit[1] : host;
      const handle = hit ? hit[2]() : (segs[0] ? '/' + segs[0] : '');
      const label = handle ? (platform + ' · ' + handle) : platform;
      return {platform, handle: handle || host, href: u.toString(), label, copyText: u.toString()};
    } catch (e) {}
  }
  return {platform: 'Social', handle: s, href: '', label: s, copyText: s};
}
function contactStatus(c) {const today = iso(new Date()); if (c.archived) return {k:'arquivado', label:'Arquivado', color:'#666'}; if (c.snoozedUntil && c.snoozedUntil > today) return {k:'snoozed', label:'Adiado até ' + fmtDate(c.snoozedUntil), color:'#7a7580'}; if (c.waitingFor && c.waitingSince) {const waitDays = (Date.now() - c.waitingSince) / 86400000; if (waitDays >= 10) return {k:'atrasado', label:'Aguardando há ' + Math.round(waitDays) + 'd', color:'#e0626a'}; if (waitDays >= 5) return {k:'aguardando', label:'Aguardando', color:'#6b3a5e'}; return {k:'aguardando', label:'Aguardando (recente)', color:'#6b3a5e'};} if (!c.lastContact && !c.nextContact) return {k:'novo', label:'Novo contato', color:'#9a94a3'}; if (c.nextContact && c.nextContact < today) return {k:'atrasado', label:'Follow-up atrasado', color:'#e0626a'}; if (c.nextContact && c.nextContact === today) return {k:'hoje', label:'Follow-up hoje', color:'#e0a33b'}; if (c.nextContact) return {k:'agendado', label:'Em dia', color:'#4fb3a2'}; if (c.lastContact) return {k:'interagido', label:'Sem próximo passo', color:'#9a94a3'}; return {k:'novo', label:'Novo contato', color:'#9a94a3'};}
function contactScore(c) {if (c.archived || c.deletedAt) return -1000; const today = iso(new Date()); if (c.snoozedUntil && c.snoozedUntil > today) return -500; const last = c.lastContact ? new Date(c.lastContact) : null; const days = last ? (Date.now() - last.getTime()) / 86400000 : 999; const cadence = c.cadence || 30; const ratio = days / cadence; let score = 0; if (ratio >= 2) score += 60; else if (ratio >= 1.5) score += 45; else if (ratio >= 1) score += 28; else if (ratio >= 0.7) score += 12; score += [15, 8, 0][c.priority] ?? 0; if (c.waitingFor && c.waitingSince) {const waitDays = (Date.now() - c.waitingSince) / 86400000; if (waitDays < 5) score *= 0.3; else if (waitDays >= 10) score += 12;} if ((c.sentCount || 0) >= 3) {const rate = (c.receivedCount || 0) / c.sentCount; if (rate >= 0.6) score += 10; else if (rate < 0.2) score -= 15;} if (c.type === 'personal') score *= 0.75; return Math.max(0, Math.round(score));}
function contactScoreBreakdown(c) {if (c.archived) return 'Arquivado'; const today = iso(new Date()); if (c.snoozedUntil && c.snoozedUntil > today) return 'Adiado até ' + fmtDate(c.snoozedUntil); const parts = []; const last = c.lastContact ? new Date(c.lastContact) : null; const days = last ? (Date.now() - last.getTime()) / 86400000 : 999; const cadence = c.cadence || 30; const ratio = days / cadence; if (ratio >= 2) parts.push('atrasado ' + (Math.round(ratio * 10) / 10) + 'x cadência'); else if (ratio >= 1) parts.push('cadência vencida'); else if (ratio >= 0.7) parts.push('em dia'); else parts.push('recente'); parts.push('prioridade ' + PR[c.priority].toLowerCase()); if (c.waitingFor) parts.push('aguardando'); if ((c.sentCount || 0) >= 3) {const rate = (c.receivedCount || 0) / c.sentCount; if (rate >= 0.6) parts.push('responde bem'); else if (rate < 0.2) parts.push('raramente responde');} if (c.type === 'personal') parts.push('pessoal × 0.75'); return parts.join(' · ');}
function connectionDepth(c) {const days = c.lastContact ? (Date.now() - new Date(c.lastContact).getTime()) / 86400000 : 999; const int90 = (c.interactions || []).filter(i => i.at > Date.now() - 90 * 86400000).length; if (days < 14 && int90 >= 3) return 1; if (days < 60 || int90 >= 2) return 2; return 3;}
/* v139 — retenção do histórico de contatos. Tocar "Enviei/Recebi" sem nota não cria
   registro (só contadores + datas); notas e interações tipadas ficam, com teto.
   Os últimos 120 dias são preservados mesmo acima do teto — connectionDepth (90d) não muda. */
const MAX_INTERACTIONS = 25;
const INTERACTION_KEEP_DAYS = 120;
function trimInteractions(c) {
  const arr = Array.isArray(c.interactions) ? c.interactions.slice() : [];
  const sorted = arr.sort((a, b) => (b.at || 0) - (a.at || 0));
  const cutoff = Date.now() - INTERACTION_KEEP_DAYS * 86400000;
  const recent = sorted.filter(i => (i.at || 0) >= cutoff);
  const older = sorted.filter(i => (i.at || 0) < cutoff);
  const out = recent.slice(0, MAX_INTERACTIONS);
  if (out.length < MAX_INTERACTIONS) out.push(...older.slice(0, MAX_INTERACTIONS - out.length));
  const removed = sorted.length - out.length;
  c.interactions = out;
  return removed;
}
function logInteraction(c, direction, type = 'msg', note = '', force = false) {
  const d = new Date();
  c.lastContact = iso(d);
  const nd = new Date(d);
  nd.setDate(nd.getDate() + (c.cadence || 30));
  c.nextContact = iso(nd);
  // v139: só guarda objeto quando há algo a lembrar (nota, tipo explícito ou log manual).
  if (force || String(note || '').trim() !== '' || type !== 'msg') {
    c.interactions = c.interactions || [];
    c.interactions.unshift({at: Date.now(), type, direction, outcome: direction === 'out' ? 'sent' : 'responded', note});
    trimInteractions(c);
  } else {
    c.interactions = c.interactions || [];
  }
  if (direction === 'out') {c.waitingFor = true; c.waitingSince = Date.now(); c.sentCount = (c.sentCount || 0) + 1;}
  else {c.waitingFor = false; c.waitingSince = null; c.receivedCount = (c.receivedCount || 0) + 1;}
  touch(c);
}
function snoozeContact(c, days, reason) {const d = new Date(); d.setDate(d.getDate() + days); c.snoozedUntil = iso(d); c.snoozeReason = reason; c.waitingFor = false; c.waitingSince = null; touch(c);}
/* v134 — tag canônica: minúscula, sem vírgula interna e com espaços colapsados.
   Um único funil para criar, editar, agrupar e filtrar (PLANO-REDE-AMIZADES-VAGAS §3.1). */
function tagKey(t) {return String(t == null ? '' : t).replace(/,/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();}
function tagList(v) {
  const arr = Array.isArray(v) ? v : String(v == null ? '' : v).split(',');
  const out = [];
  arr.forEach(t => {const k = tagKey(t); if (k && out.indexOf(k) < 0) out.push(k);});
  return out;
}
function contactAllTags() {const set = new Set(); alive(S.contacts).forEach(c => tagList(c.tags).forEach(t => set.add(t))); return [...set].sort((a,b) => a.localeCompare(b, 'pt-BR'));}
function contactResponseRate(c) {if (!c.sentCount) return null; return c.receivedCount / c.sentCount;}
function upcomingBirthdays(withinDays = 14) {const out = []; const today = new Date(); const todayIso = iso(today); alive(S.contacts).forEach(c => {if (!c.birthday || c.archived) return; const parts = c.birthday.split('-'); if (parts.length < 2) return; const mm = +parts[parts.length - 2], dd = +parts[parts.length - 1]; if (!mm || !dd) return; const y = today.getFullYear(); let next = new Date(y, mm - 1, dd); if (iso(next) < todayIso) next = new Date(y + 1, mm - 1, dd); const days = Math.round((next - today) / 86400000); if (days <= withinDays) out.push({contact: c, days, date: iso(next)});}); return out.sort((a,b) => a.days - b.days);}

/* --- TIMER --- */
function tfnv(s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; } return h.toString(36); }
// v126: banco global de foco. O alvo do bloco (10/25/50) é só um timebox;
// o Pomodoro é contado a cada 25 min de foco, independente de tarefa/subtarefa.
const POMODORO_SEC = 25 * 60;
function ensureFocusBank() {
  var today = iso(new Date());
  if (!S.focusBank || typeof S.focusBank !== 'object' || Array.isArray(S.focusBank) || S.focusBank.date !== today) {
    S.focusBank = {date: today, sec: 0, count: 0, updatedAt: Date.now()};
    if (S.timer && S.timer.phase === 'focus') S.timer.bankBaseSec = 0;
  }
  return S.focusBank;
}
function focusBankSec() {
  var b = ensureFocusBank();
  if (S.timer && S.timer.phase === 'focus') {
    var base = (S.timer.bankBaseSec != null) ? S.timer.bankBaseSec : (b.sec || 0);
    return Math.max(0, base + timerElapsedSec());
  }
  return Math.max(0, b.sec || 0);
}
function commitFocusBank() {
  var b = ensureFocusBank();
  if (S.timer && S.timer.phase === 'focus') {
    var sec = focusBankSec();
    b.sec = sec;
    S.timer.bankBaseSec = sec;
    b.updatedAt = Date.now();
  }
  return Math.max(0, b.sec || 0);
}
function awardFocusPomodoros() {
  if (!S.timer || S.timer.phase !== 'focus' || S.timer.paused) return 0;
  var b = ensureFocusBank();
  var n = 0;
  while (focusBankSec() >= POMODORO_SEC && n < 20) {
    var seq = (b.count || 0) + 1;
    var pomTs = Date.now();
    // v153: o id não pode ser só a sequência do dia (dois aparelhos podiam
    // criar pom_focus_data_7 para sessões diferentes e o sync colapsava).
    // A âncora é a sessão do timer + o número do pomodoro dentro do bloco.
    var sessionBase = (typeof pomodoroSessionId === 'function') ? pomodoroSessionId(S.timer) : '';
    var blockNo = (S.timer.blockPoms || 0) + 1;
    var sessionHash = tfnv(b.date + '|' + sessionBase + '|' + blockNo);
    var id = 'pom_focus_' + b.date + '_h' + sessionHash;
    var sessionId = 'focus:' + b.date + ':h' + sessionHash;
    if (!Array.isArray(S.pomodoros)) S.pomodoros = [];
    if (!S.pomodoros.some(function (p) { return p.id === id || p.sessionId === sessionId; })) {
      S.pomodoros.push(mkPomodoro({id: id, sessionId: sessionId, date: b.date, ts: pomTs, targetMin: 25, taskId: S.timer.taskId || null, subId: S.timer.subId || null}));
    }
    b.count = seq;
    b.lastPomodoroAt = pomTs;
    b.updatedAt = pomTs;
    S.timer.blockPoms = (S.timer.blockPoms || 0) + 1;
    S.timer.bankBaseSec = (S.timer.bankBaseSec || 0) - POMODORO_SEC;
    b.sec = Math.max(0, focusBankSec());
    n++;
    if (typeof toast === 'function') toast('🍅 Pomodoro ' + seq + ' batido!');
    if (typeof beep === 'function') beep('pomo');
  }
  if (n) save();
  return n;
}
function breakMinutesFor(awards) {
  var b = ensureFocusBank();
  var short = S.cfg.brk || 5;
  if ((b.count || 0) > 0 && b.count % 4 === 0) return S.cfg.longBrk || 15;
  return Math.max(short, (awards || 0) * short);
}
// Identidade determinística de um bloco de timer (idempotência dos logs entre
// dispositivos e em repetições). A âncora é o INÍCIO DO SEGMENTO da subtarefa
// (subStartedAt - subAccumulated*1000), não da fase — assim trocar de sub e
// voltar não colide o id. Fallback para startedAt/accumulated (timers antigos).
function timerBlockId(timer, taskId, subId) {
  var st = (timer && timer.subStartedAt != null) ? timer.subStartedAt : ((timer && timer.startedAt) || Date.now());
  var acc = (timer && timer.subAccumulated != null) ? timer.subAccumulated : ((timer && timer.accumulated) || 0);
  var segStart = Math.round(st - (acc * 1000));
  return 'tmr_' + tfnv(String(taskId || '') + '|' + String(subId || '') + '|' + segStart + '|' + ((timer && timer.cycleCount) || 0));
}
// v102: identidade determinística da SESSÃO de foco (para o Pomodoro não duplicar).
// Âncora = início do segmento (subStartedAt - subAccumulated), em minutos; inclui
// ciclo/tarefa/sub/alvo. Pausa/retomada mantém o mesmo início.
function pomodoroSessionId(timer) {
  if (!timer) return '';
  var st = (timer.subStartedAt != null) ? timer.subStartedAt : timer.startedAt;
  var acc = (timer.subAccumulated != null) ? timer.subAccumulated : (timer.accumulated || 0);
  var start = st ? (st - acc * 1000) : 0;
  return [timer.taskId || '', timer.subId || '', Math.round(start / 60000), timer.targetMin || '', timer.cycleCount || 0].join('|');
}
// v102: dedupe de leitura (não apaga histórico). Novos pomodoros têm sessionId
// exato; antigos (sem o campo) caem na heurística: mesmo tarefa/sub/alvo e ts a
// menos de 2 min um do outro = mesmo foco registrado em duplicidade.
function dedupePomodoros(list) {
  var out = [], seen = {};
  (list || []).slice().sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); }).forEach(function (p) {
    if (p.sessionId) { if (seen['s|' + p.sessionId]) return; seen['s|' + p.sessionId] = 1; out.push(p); return; }
    var last = null;
    for (var i = out.length - 1; i >= 0 && i >= out.length - 4; i--) {
      if (out[i].taskId === p.taskId && (out[i].subId || null) === (p.subId || null) && (out[i].targetMin == null ? null : out[i].targetMin) === (p.targetMin == null ? null : p.targetMin)) { last = out[i]; break; }
    }
    if (last && Math.abs((p.ts || 0) - (last.ts || 0)) < 120000) return;
    out.push(p);
  });
  return out;
}
// v153: total do dia a partir do histórico consolidado (fonte do KPI e do stack).
// O focusBank.count é progresso local; o histórico é a verdade sincronizada.
function pomodorosTodayCount(date) {
  var d = date || iso(new Date());
  var today = (S.pomodoros || []).filter(function (p) { return p.date === d; });
  return dedupePomodoros(today).length;
}
// v103: agrupa tarefas com o mesmo título normalizado (para o verificador de
// duplicadas da Config). Não altera nada; só devolve os grupos com 2+.
function taskDupKey(t) { return String((t && t.t) || '').trim().toLowerCase().replace(/\s+/g, ' '); }
/* ETAPA 1 (dry-run): chave = título normalizado + projeto (ou área se sem projeto).
   Mesmo título em projetos diferentes NÃO é duplicata presumida. */
function dupGroupKey(t) {
  var base = taskDupKey(t); if (!base) return '';
  var scope = (t && t.proj) ? 'p:' + t.proj : 'a:' + String((t && t.area) || '').trim().toLowerCase();
  if (t && t.recurrence) scope += '|rec:' + (typeof taskDate === 'function' ? taskDate(t) : (t.scheduled_date || ''));
  return base + '|' + scope;
}
/* ETAPA 1.1: quem é a cópia "manter" de um grupo. Concluída COM histórico/XP
   (done + xpClaimed) tem prioridade absoluta: ela nunca é sugerida para apagar.
   Sem nenhuma concluída, fica a mais antiga (createdAt). */
function dupKeeperIndex(group) {
  var best = -1;
  (group || []).forEach(function (t, i) {
    if (!t || !t.done || !t.xpClaimed) return;
    if (best < 0) { best = i; return; }
    var bt = group[best];
    if ((Number(t.doneAt) || Infinity) < (Number(bt.doneAt) || Infinity)) best = i;
  });
  if (best >= 0) return best;
  var oldest = Infinity;
  (group || []).forEach(function (t, i) { var c = Number(t && t.createdAt) || Infinity; if (c < oldest) { oldest = c; best = i; } });
  return best;
}
function findDuplicateGroups(tasks) {
  var map = {}, order = [];
  (tasks || []).forEach(function (t) {
    if (!t || t.deletedAt) return;
    var k = dupGroupKey(t); if (!k) return;
    if (!map[k]) { map[k] = []; order.push(k); }
    map[k].push(t);
  });
  return order.filter(function (k) { return map[k].length > 1; }).map(function (k) { return map[k]; });
}
// Divide [startMs, endMs) nas fronteiras de meia-noite local (datas corretas).
function splitByLocalDay(startMs, endMs) {
  var out = []; var cur = startMs;
  while (cur < endMs) {
    var d = new Date(cur); d.setHours(0, 0, 0, 0);
    var b = new Date(d); b.setDate(d.getDate() + 1);
    var segEnd = Math.min(endMs, b.getTime());
    out.push({ start: cur, end: segEnd });
    cur = segEnd;
  }
  return out.length ? out : [{ start: startMs, end: endMs }];
}
// Registra minutos em t.logs com id determinístico, dedupe por id e quebra por dia local.
function recordTimerMinutes(t, minutes, subId, note, timer) {
  if (!t || !(minutes > 0)) return;
  var end = Date.now();
  var start = end - Math.round(minutes * 60000);
  var parts = splitByLocalDay(start, end);
  var baseId = timerBlockId(timer, t.id, subId);
  var rest = minutes;
  parts.forEach(function (p, idx) {
    var dur = Math.round((p.end - p.start) / 60000);
    if (idx === parts.length - 1) dur = rest; // último segmento fecha o total exato
    if (dur <= 0) return;
    rest -= dur;
    var id = baseId + (parts.length > 1 ? '_' + idx : '');
    if (t.logs.some(function (l) { return l.id === id; })) return; // idempotência
    t.logs.push({ id: id, minutes: dur, start: p.start, end: p.end, subId: subId || null, note: note });
  });
  t.spent = taskMinutes(t);
  touch(t);
}
function timerElapsedSec() {if (!S.timer) return 0; const acc = S.timer.accumulated || 0; const run = S.timer.startedAt ? (Date.now() - S.timer.startedAt) / 1000 : 0; return acc + run;}
// Tempo decorrido no SEGMENTO atual da subtarefa (quadrado + atribuição de minutos).
// Congela durante o descanso (os minutos de foco já foram gravados ao concluir a fase).
function subElapsedSec() {
  if (!S.timer) return 0;
  if (S.timer.phase === 'rest') return (S.timer.subAccumulated != null) ? S.timer.subAccumulated : (S.timer.accumulated || 0);
  const acc = (S.timer.subAccumulated != null) ? S.timer.subAccumulated : (S.timer.accumulated || 0);
  const st = (S.timer.subStartedAt != null) ? S.timer.subStartedAt : (S.timer.startedAt || null);
  return acc + (st ? (Date.now() - st) / 1000 : 0);
}
const FREE_FOCUS_ID = '__free__';
function startTimer(taskId, subId, targetMin) {
  const normTaskId = (!taskId || taskId === FREE_FOCUS_ID) ? null : taskId;
  if (S.timer) {
    if ((S.timer.taskId || null) === normTaskId) {
      if (S.timer.paused) { resumeTimer(); return; }
      toast('Timer já rodando', true);
    } else if (S.timer.paused) toast('Timer pausado em outra tarefa. Pare-o antes de iniciar esta.', true);
    else toast('Timer ativo em outra tarefa. Pare-o antes de iniciar esta.', true);
    return;
  }
  const bank = ensureFocusBank();
  const tMin = targetMin ? Math.max(1, Math.round(+targetMin)) : null;
  S.timer = {taskId: normTaskId, subId: normTaskId ? (subId || null) : null, startedAt: Date.now(), accumulated: 0, paused: false, targetMin: tMin, phase: 'focus', focusMin: tMin, restMin: S.cfg.brk || 5, cycleCount: 0, subStartedAt: Date.now(), subAccumulated: 0, bankBaseSec: bank.sec || 0, blockPoms: 0, updatedAt: Date.now()};
  save(); renderTimer(); render();
  if (tMin) toast('▶ ' + (normTaskId ? 'Bloco' : 'Foco livre') + ' de ' + tMin + 'min iniciado');
  else toast(normTaskId ? 'Timer iniciado' : 'Foco livre iniciado');
}
function pauseTimer() {if (!S.timer || S.timer.paused) return; S.timer.accumulated = timerElapsedSec(); S.timer.subAccumulated = subElapsedSec(); S.timer.startedAt = null; S.timer.subStartedAt = null; S.timer.paused = true; S.timer.updatedAt = Date.now(); save(); renderTimer(); if (focusTaskId) renderFocus(); toast('⏸ Pausado');}
function resumeTimer() {if (!S.timer || !S.timer.paused) return; S.timer.startedAt = Date.now(); S.timer.subStartedAt = Date.now(); S.timer.paused = false; S.timer.updatedAt = Date.now(); save(); renderTimer(); if (focusTaskId) renderFocus(); toast('▶ Retomado');}
function advancePhase(isNatural = true) {
  if (!S.timer) return;
  // v102: chamada "natural" só age na fase de foco; descanso é tratado por
  // completeRest(). Evita que uma segunda chamada no mesmo instante inicie um
  // novo foco (e duplique Pomodoro).
  if (isNatural && S.timer.phase !== 'focus') return;
  const isFree = !S.timer.taskId;
  const t = isFree ? null : S.tasks.find(x => x.id === S.timer.taskId);
  // v96: tarefa excluída durante o timer não pode gerar pomodoro/descanso órfãos.
  // v208: foco livre (taskId null) segue normalmente sem ser interrompido.
  if (!isFree && (!t || isDone(t))) { stopTimer(); return; }
  if (S.timer.phase !== 'focus') {
    // descanso (ou bloco encerrado) → foco novamente
    const fromReview = !!S.timer.restFromReview;
    S.timer.phase = 'focus'; S.timer.targetMin = fromReview ? null : (S.timer.focusMin || focusTargetMin);
    S.timer.focusMin = fromReview ? null : S.timer.focusMin;
    S.timer.accumulated = 0; S.timer.startedAt = Date.now(); S.timer.paused = false;
    S.timer.subAccumulated = 0; S.timer.subStartedAt = Date.now();
    S.timer.blockPoms = 0;
    S.timer.restFromReview = false;
    S.timer.bankBaseSec = ensureFocusBank().sec || 0;
    beep('restEnd');
    toast('☀ De volta ao foco');
  } else {
    // v126: o alvo é só um timebox. O Pomodoro é o banco global de 25 min.
    awardFocusPomodoros();
    const targetSec = S.timer.targetMin ? S.timer.targetMin * 60 : null;
    if (isNatural && targetSec && timerElapsedSec() < targetSec - 2) return;
    const segSec = subElapsedSec();
    const el = Math.round(segSec / 60);
    const blockPoms = S.timer.blockPoms || 0;
    if (t && el > 0) {
      recordTimerMinutes(t, el, S.timer.subId, (isNatural && blockPoms > 0) ? 'pomodoro' : '', S.timer);
      toast('+' + el + 'min de foco registrados');
    }
    commitFocusBank();
    beep('focusEnd');
    S.timer.cycleCount = (S.timer.cycleCount || 0) + blockPoms;
    if (blockPoms > 0) {
      const breakMin = breakMinutesFor(blockPoms);
      S.timer.phase = 'rest';
      S.timer.targetMin = breakMin;
      S.timer.restMin = breakMin;
      S.timer.reviewPoms = blockPoms;
      S.timer.accumulated = 0; S.timer.startedAt = null; S.timer.paused = true;
      S.timer.subAccumulated = Math.round(segSec); S.timer.subStartedAt = null;
      toast('✓ ' + blockPoms + ' pomodoro' + (blockPoms > 1 ? 's' : '') + ' · pausa recomendada ' + breakMin + 'min');
    } else {
      // Bloco menor que 25: não é pomodoro e não recomenda pausa; ainda oferece
      // continuar, encerrar ou pausar por escolha do usuário.
      S.timer.phase = 'review';
      S.timer.reviewPoms = 0;
      S.timer.reviewMin = el;
      S.timer.targetMin = null;
      S.timer.accumulated = Math.round(segSec);
      S.timer.startedAt = null;
      S.timer.paused = true;
      S.timer.subAccumulated = Math.round(segSec); S.timer.subStartedAt = null;
      const remain = Math.max(0, Math.ceil((POMODORO_SEC - (focusBankSec() % POMODORO_SEC)) / 60));
      toast('Bloco concluído · ' + el + 'min · faltam ' + remain + 'min para 1 pomodoro');
    }
  }
  S.timer.updatedAt = Date.now();
  save(); renderTimer();
  if (focusTaskId) {renderFocus(); const overlay = document.getElementById('focusOverlay'); if (overlay) {overlay.classList.remove('flash'); void overlay.offsetWidth; overlay.classList.add('flash'); setTimeout(() => overlay.classList.remove('flash'), 1250);}}
}
// Escolhe o próximo timebox depois do descanso, preservando o banco.
function startFocusFromRest(min) {
  if (!S.timer || S.timer.phase !== 'rest' || !S.timer.paused) return;
  const target = Math.max(1, Math.round(+min || 0));
  const bank = ensureFocusBank();
  S.timer.phase = 'focus'; S.timer.targetMin = target; S.timer.focusMin = target;
  S.timer.accumulated = 0; S.timer.startedAt = Date.now(); S.timer.paused = false;
  S.timer.subAccumulated = 0; S.timer.subStartedAt = Date.now();
  S.timer.blockPoms = 0; S.timer.bankBaseSec = bank.sec || 0;
  S.timer.restFromReview = false; S.timer.updatedAt = Date.now();
  focusTargetMin = target;
  save(); renderTimer();
  if (focusTaskId) renderFocus();
  toast('▶ Bloco de ' + target + 'min iniciado');
}
// Troca de tarefa no foco sem perder banco nem o segmento já trabalhado.
// v208: aceita Livre ↔ Tarefa e Tarefa A ↔ Tarefa B.
function switchTimerTask(nextTaskId) {
  if (!S.timer || S.timer.phase !== 'focus') return false;
  const toFree = !nextTaskId || nextTaskId === FREE_FOCUS_ID;
  const targetId = toFree ? null : nextTaskId;
  if ((S.timer.taskId || null) === targetId) return false;
  const next = toFree ? null : S.tasks.find(x => x.id === targetId && !isDone(x) && !x.deletedAt);
  if (!toFree && !next) return false;
  const cur = S.timer.taskId ? S.tasks.find(x => x.id === S.timer.taskId) : null;
  const elapsed = Math.round(subElapsedSec() / 60);
  if (cur && elapsed > 0) recordTimerMinutes(cur, elapsed, S.timer.subId, '', S.timer);
  const firstPending = next ? activeSubs(next).filter(s => !s.d)[0] : null;
  S.timer.taskId = next ? next.id : null;
  S.timer.subId = firstPending ? firstPending.id : null;
  S.timer.subAccumulated = 0;
  S.timer.subStartedAt = S.timer.paused ? null : Date.now();
  S.timer.updatedAt = Date.now();
  if (typeof focusTaskId !== 'undefined') focusTaskId = next ? next.id : FREE_FOCUS_ID;
  save(); renderTimer();
  if (typeof renderFocus === 'function' && document.getElementById('focusOverlay')) renderFocus();
  toast(next ? ('⇄ ' + next.t.slice(0, 32) + (elapsed > 0 ? ' (+' + elapsed + 'min ant.)' : '')) : ('⇄ Foco livre' + (elapsed > 0 ? ' (+' + elapsed + 'min ant.)' : '')));
  return true;
}

// Continua o foco depois de um bloco encerrado, mantendo o banco de 25 min.
function continueFocus() {
  if (!S.timer || S.timer.phase !== 'review') return;
  S.timer.phase = 'focus'; S.timer.targetMin = null; S.timer.focusMin = null;
  S.timer.accumulated = 0; S.timer.startedAt = Date.now(); S.timer.paused = false;
  S.timer.subAccumulated = 0; S.timer.subStartedAt = Date.now();
  S.timer.blockPoms = 0;
  S.timer.bankBaseSec = ensureFocusBank().sec || 0;
  S.timer.updatedAt = Date.now();
  save(); renderTimer();
  if (focusTaskId) renderFocus();
  toast('▶ Foco retomado');
}
// Inicia o descanso escolhido (curto ou longo), só a partir do estado "descanso sugerido".
function startRest(long, minutes) {
  if (!S.timer || !['rest','review'].includes(S.timer.phase) || !S.timer.paused) return;
  const fromReview = S.timer.phase === 'review';
  const requested = (+minutes > 0) ? Math.round(+minutes) : null;
  S.timer.restMin = requested || (long ? (S.cfg.longBrk || 15) : (S.cfg.brk || 5));
  S.timer.targetMin = S.timer.restMin;
  S.timer.phase = 'rest';
  S.timer.restFromReview = fromReview;
  S.timer.accumulated = 0; S.timer.startedAt = Date.now(); S.timer.paused = false;
  S.timer.subAccumulated = 0; S.timer.subStartedAt = null;
  S.timer.updatedAt = Date.now();
  beep('restStart'); save(); renderTimer();
  if (focusTaskId) renderFocus();
  toast('☕ Descanso de ' + S.timer.targetMin + 'min');
}
// Quando o descanso chega ao fim, para e sugere voltar ao foco (não inicia sozinho).
function completeRest() {
  if (!S.timer || S.timer.phase !== 'rest' || S.timer.paused) return;
  S.timer.accumulated = (S.timer.targetMin || 0) * 60;
  S.timer.startedAt = null; S.timer.paused = true;
  S.timer.updatedAt = Date.now();
  beep('restEnd'); save(); renderTimer();
  if (focusTaskId) renderFocus();
  toast('☀ Descanso concluído');
}
function stopTimer(override) {
  if (!S.timer) return;
  const phase = S.timer.phase;
  const elapsed = override != null ? override : Math.round(subElapsedSec() / 60);
  const t = S.timer.taskId ? S.tasks.find(x => x.id === S.timer.taskId) : null;
  // Só a fase de foco gera log. Em review/descanso os minutos já foram gravados.
  if (t && elapsed > 0 && phase === 'focus') { recordTimerMinutes(t, elapsed, S.timer.subId, '', S.timer); toast('+' + elapsed + 'min'); }
  if (phase === 'focus') commitFocusBank();
  S.timerStoppedAt = Date.now();
  S.timer = null; save(); renderTimer();
  if (['week','skills','proj','stats'].includes(tab)) render();
}
// Consistência timer × tarefa: se a tarefa vinculada ao timer foi concluída ou removida,
// encerra o timer localmente (registra os minutos, sem duplicar) e desvincula a referência.
function reconcileTimerTask() {
  if (!S.timer || !S.timer.taskId) return;
  const t = S.tasks.find(x => x.id === S.timer.taskId);
  if (!t || t.done) stopTimer();
}
// Subtarefas ativas (não excluídas), ordenadas.
function activeSubs(t) { return ((t && t.subs) || []).filter(s => !s.deletedAt).sort((a,b) => (a.order||0)-(b.order||0)); }
function subIndex(t, subId) { return activeSubs(t).findIndex(s => s.id === subId); }
// Move a subtarefa subId para a posição toIndex (entre as ativas) e persiste a ordem.
function moveSubTo(t, subId, toIndex) {
  if (!t || !Array.isArray(t.subs)) return;
  const active = activeSubs(t);
  const deleted = (t.subs || []).filter(s => s.deletedAt).sort((a,b) => (a.order||0)-(b.order||0));
  const from = active.findIndex(s => s.id === subId);
  if (from < 0) return;
  const target = Math.max(0, Math.min(active.length - 1, toIndex));
  const [moved] = active.splice(from, 1);
  active.splice(target, 0, moved);
  active.forEach((s, ix) => s.order = ix);
  deleted.forEach((s, ix) => s.order = active.length + ix);
  t.subs = active.concat(deleted);
  touch(t); save(); render();
}
// Troca a subtarefa em foco, registrando o segmento atual na subtarefa anterior (atribuição por sub).
// NÃO zera startedAt/accumulated: o círculo (fase) continua; só o quadrado (segmento) reinicia.
function switchTimerSub(newSubId) {
  if (!S.timer) return;
  const t = S.tasks.find(x => x.id === S.timer.taskId);
  const elapsed = Math.round(subElapsedSec() / 60);
  if (t && elapsed > 0 && S.timer.phase !== 'rest') recordTimerMinutes(t, elapsed, S.timer.subId, '', S.timer);
  S.timer.subId = newSubId;
  S.timer.subAccumulated = 0;
  // v116: não reiniciar o relógio da subtarefa quando o timer está pausado
  // (o modal "Concluir tarefa" pode ficar aberto com o foco pausado).
  S.timer.subStartedAt = (S.timer.paused || S.timer.phase === 'rest') ? null : Date.now();
  S.timer.updatedAt = Date.now();
  save(); renderTimer();
}
// v98 (K24): concluir/excluir a subtarefa ativa move o timer para a próxima
// pendente (ou para a tarefa, sem sub), registrando o segmento atual.
// Retorna true apenas quando o timer estava nessa subtarefa e foi movido.
function reconcileTimerSub(t, changedSubId) {
  if (!S.timer || !t || S.timer.taskId !== t.id) return false;
  if (S.timer.subId !== changedSubId) return false;
  const nextPending = activeSubs(t).filter(s => !s.d)[0] || null;
  switchTimerSub(nextPending ? nextPending.id : null);
  return true;
}
// Conclui a tarefa a partir do modo foco (todas as subtarefas feitas): registra a sessão, marca done e fecha.
function completeTaskInFocus(t) {
  if (!t) return;
  const prevLv = levelInfo(globalXp()).lv;
  const wasClaimed = !!t.xpClaimed;
  const gainedXp = (!wasClaimed && !isPersonalSection(t)) ? taskBaseXp(t) : 0;
  try { if (S.timer && S.timer.taskId === t.id) stopTimer(); } catch (e) { S.timer = null; }
  t.done = true; t.doneAt = Date.now(); t.next = false; touch(t);
  try { awardTaskXp(t); } catch (e) {}
  try { if (typeof recordGoalTaskCheckIn === 'function') recordGoalTaskCheckIn(t); } catch (e) { console.error('goal checkin error', e); }
  try { createNextOccurrence(t); } catch (e) {}
  const newLv = levelInfo(globalXp()).lv;
  // Persistir a conclusão ANTES de fechar o overlay: se closeFocus/render falhar
  // (ou abrir o modal de saída no mobile), a tarefa já foi salva como concluída.
  save();
  try { closeFocus(); } catch (e) { focusTaskId = null; document.getElementById('focusOverlay')?.remove(); }
  // v153: depois de concluir no foco, volta para a tela inicial de Hoje.
  try { if (typeof goToTab === 'function') goToTab('week'); else tab = 'week'; } catch (e) { tab = 'week'; }
  try { if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo(0, 0); } catch (e) {}
  save(); render();
  try {
    if (typeof triggerBarSurge === 'function') triggerBarSurge();
    if (typeof pulseXpBar === 'function') pulseXpBar(gainedXp, newLv > prevLv);
    if (typeof celebrate === 'function') {
      const c = (typeof nextFxCombo === 'function') ? nextFxCombo() : 1;
      celebrate('task', { xp: gainedXp, combo: c });
      if (newLv > prevLv) celebrate('levelup', { level: newLv, delayMs: 320 });
    }
  } catch (e) {}
}
/* v208 — sino do Pomodoro reforçado. Fundamental (sine) + harmônico metálico
   (triangle 2.756x) com pico mais alto e dois toques em focusEnd/pomo para
   nunca passar batido. Um único AudioContext é reaproveitado. */
let _audioCtx = null;
function audioCtx() {
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    if (!_audioCtx) _audioCtx = new C();
    if (_audioCtx.state === 'suspended' && _audioCtx.resume) _audioCtx.resume();
    return _audioCtx;
  } catch (e) { return null; }
}
const BEEP_PATTERNS = {
  pomo:      [[783.99, 0, 0.55, 0.9], [1046.5, 0.24, 0.72, 0.9], [1046.5, 0.85, 0.85, 0.85]],
  focusEnd:  [[880.0, 0, 0.55, 0.95], [1318.51, 0.22, 0.75, 0.95], [880.0, 0.86, 0.55, 0.9], [1318.51, 1.08, 0.92, 0.9]],
  restStart: [[783.99, 0, 0.24, 0.55], [587.33, 0.20, 0.45, 0.55]],
  restEnd:   [[987.77, 0, 0.28, 0.8], [783.99, 0.22, 0.28, 0.8], [1046.5, 0.44, 0.65, 0.85]],
  done:      [[1046.5, 0, 0.20, 0.65], [1318.51, 0.16, 0.44, 0.7]]
};
function beep(kind) {
  const ctx = audioCtx();
  if (!ctx) return;
  const seq = BEEP_PATTERNS[kind] || BEEP_PATTERNS.pomo;
  const t0 = ctx.currentTime + 0.02;
  seq.forEach(function (s) {
    const freq = s[0], at = s[1], dur = s[2], peak = s[3] || 0.85;
    const start = t0 + at;
    // Fundamental (corpo quente do sino)
    const o1 = ctx.createOscillator(), g1 = ctx.createGain();
    o1.type = 'sine';
    o1.frequency.value = freq;
    g1.gain.setValueAtTime(0.0001, start);
    g1.gain.exponentialRampToValueAtTime(peak, start + 0.014);
    g1.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o1.connect(g1); g1.connect(ctx.destination);
    o1.start(start); o1.stop(start + dur + 0.04);
    // Harmônico metálico (brilho característico de sino de Pomodoro)
    const o2 = ctx.createOscillator(), g2 = ctx.createGain();
    o2.type = 'triangle';
    o2.frequency.value = Math.min(4800, freq * 2.756);
    g2.gain.setValueAtTime(0.0001, start);
    g2.gain.exponentialRampToValueAtTime(peak * 0.34, start + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0001, start + dur * 0.52);
    o2.connect(g2); g2.connect(ctx.destination);
    o2.start(start); o2.stop(start + dur * 0.55 + 0.03);
  });
}

/* --- HELPERS DE TAREFA --- */
const T = id => S.tasks.find(t => String(t.id) === String(id));
/* ETAPA 1: tarefas de um dia = data real daquele dia na semana em exibição
   (weekOffset). Sem refDate, usa a semana visível; `null` = Fila (sem data).
   Tarefas legadas só com `day` entram via taskDate() (derivação por semana). */
const dayTasks = (d, refDate) => {
  const ref = refDate instanceof Date ? refDate : (typeof viewRefDate === 'function' ? viewRefDate() : new Date());
  const target = (d == null || d === '') ? '' : isoForWeekday(+d, ref);
  return S.tasks.filter(t => taskDate(t, ref) === target).sort((a,b) => (a.order||0) - (b.order||0));
};
/* Status do prazo em texto (nunca só cor): vencido · hoje · amanhã · futuro. */
function dueStatus(t, todayIso) {
  const due = t && t.due;
  if (!isIsoDate(due)) return null;
  const td = todayIso || iso(new Date());
  if (due < td) return {k:'vencido', label:'vencido · ' + fmtPtBrDate(due)};
  if (due === td) return {k:'hoje', label:'vence hoje · ' + fmtPtBrDate(due)};
  if (due === addDaysIso(td, 1)) return {k:'amanha', label:'vence amanhã · ' + fmtPtBrDate(due)};
  return {k:'futuro', label:'prazo ' + fmtPtBrDate(due)};
}
const V = id => (document.getElementById(id) || {}).value ?? '';
const selOptions = (arr, cur) => arr.map(([v,l]) => `<option value="${esc(v)}"${String(v)===String(cur)?' selected':''}>${esc(l)}</option>`).join('');
const inp = (p, v, ty='text', ph='') => `<input data-p="${esc(p)}" type="${ty}" value="${esc(v??'')}" placeholder="${esc(ph)}">`;
function parseQuickLine(s, d) {let pr = 1, est = 0, proj = '', time = ''; s = s.replace(/!(a|m|b)\b/i, (_,x) => {pr = {a:0,m:1,b:2}[x.toLowerCase()]; return '';}); s = s.replace(/~(\d+)/, (_,n) => {est = +n; return '';}); s = s.replace(/#(\S+)/, (_,n) => {const p = alive(S.projects).find(p => !p.archived && !p.completedAt && p.n.toLowerCase().startsWith(n.toLowerCase())); if (p) proj = p.id; return p ? '' : '#' + n;}); s = s.replace(/@(\d{1,2}:\d{2})/, (_,t) => {time = t.padStart(5,'0'); return '';}); const title = s.trim(); if (!title) return null; return mkTask(title, {pr, est, proj, time, day: d, scheduled_date: d != null ? isoForWeekday(+d, (typeof viewRefDate === 'function' ? viewRefDate() : undefined)) : '', area: S.projects.find(p => p.id === proj)?.area || 'Carreira', order: d != null ? dayTasks(d).length : 0});}
function addQuick(d, text) {const t = parseQuickLine(text, d); if (t) S.tasks.push(t); return t;}
function addBulk(d, text) {text.split('\n').map(x => x.trim()).filter(Boolean).forEach(l => {const t = parseQuickLine(l, d); if (t) S.tasks.push(t);});}

/* --- v191/v210: CÓPIA INDEPENDENTE, CLIPBOARD E RECORRÊNCIA ---
   Regra de recorrência (task.recurrence): {freq:'daily'|'weekly'|'monthly', interval, days?, until?, seriesId, anchorDate?, exdates?}.
   `days`: array ordenado de inteiros 0..6 (0=Seg … 6=Dom), usado em freq='weekly'.
   Semântica: a regra vive na tarefa; o horizonte materializa as próximas ocorrências
   com id determinístico rec_<serie>_<data>. Cópias (menu/Ctrl+C/agente duplicar)
   nascem sem recorrência — repetição é opt-in de cada série. */
function cloneTaskData(obj) { return obj == null ? obj : JSON.parse(JSON.stringify(obj)); }
const _REC_WEEKDAY_MAP = {
  '0': 0, seg: 0, segunda: 0, 'segunda-feira': 0, mon: 0, monday: 0,
  '1': 1, ter: 1, terca: 1, 'terca-feira': 1, tue: 1, tuesday: 1,
  '2': 2, qua: 2, quarta: 2, 'quarta-feira': 2, wed: 2, wednesday: 2,
  '3': 3, qui: 3, quinta: 3, 'quinta-feira': 3, thu: 3, thursday: 3,
  '4': 4, sex: 4, sexta: 4, 'sexta-feira': 4, fri: 4, friday: 4,
  '5': 5, sab: 5, sabado: 5, sat: 5, saturday: 5,
  '6': 6, dom: 6, domingo: 6, sun: 6, sunday: 6
};
function normRecurrenceDays(raw) {
  if (raw == null || raw === '') return [];
  const items = Array.isArray(raw) ? raw : String(raw).split(/[,;/|\s]+/);
  const out = new Set();
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item == null || item === '') continue;
    if (typeof item === 'number' && Number.isInteger(item) && item >= 0 && item <= 6) {
      out.add(item);
      continue;
    }
    const k = _normWord(item);
    if (Object.prototype.hasOwnProperty.call(_REC_WEEKDAY_MAP, k)) out.add(_REC_WEEKDAY_MAP[k]);
  }
  return [...out].sort((a, b) => a - b);
}
function recurrenceDaysEqual(a, b) {
  const na = normRecurrenceDays(a);
  const nb = normRecurrenceDays(b);
  if (na.length !== nb.length) return false;
  for (let i = 0; i < na.length; i++) if (na[i] !== nb[i]) return false;
  return true;
}
function formatRecurrenceDays(days) {
  const d = normRecurrenceDays(days);
  if (!d.length) return '';
  const names = (typeof DAYS !== 'undefined' && Array.isArray(DAYS)) ? DAYS : ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  const lbl = i => String(names[i] || '').toLowerCase();
  if (d.length === 5 && d[0] === 0 && d[4] === 4) return 'seg–sex';
  if (d.length === 2 && d[0] === 5 && d[1] === 6) return 'sáb–dom';
  let contiguous = d.length >= 3;
  for (let i = 1; i < d.length; i++) if (d[i] !== d[i - 1] + 1) { contiguous = false; break; }
  if (contiguous) return lbl(d[0]) + '–' + lbl(d[d.length - 1]);
  return d.map(lbl).join(', ');
}
function normRecurrence(rec) {
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return null;
  let freq = ['daily', 'weekly', 'monthly'].includes(rec.freq) ? rec.freq : '';
  if (!freq) return null;
  let interval = parseInt(rec.interval, 10);
  if (!isFinite(interval) || interval < 1) interval = 1;
  if (interval > 52) interval = 52;
  let days = normRecurrenceDays(rec.days);
  if (freq === 'daily' && days.length > 0 && days.length < 7) {
    freq = 'weekly';
    interval = 1;
  } else if (freq === 'daily' && days.length === 7) {
    days = [];
  } else if (freq === 'weekly' && days.length === 7 && interval === 1) {
    freq = 'daily';
    days = [];
  } else if (freq === 'monthly') {
    days = [];
  }
  const out = {freq, interval};
  if (freq === 'weekly' && days.length) out.days = days;
  if (isIsoDate(rec.until)) out.until = rec.until;
  const sid = String(rec.seriesId || '').trim();
  if (sid) out.seriesId = sid;
  if (isIsoDate(rec.anchorDate)) out.anchorDate = rec.anchorDate;
  if (Array.isArray(rec.exdates) && rec.exdates.length) {
    const clean = [...new Set(rec.exdates.filter(d => isIsoDate(d)))].sort().slice(-60);
    if (clean.length) out.exdates = clean;
  }
  return out;
}
function recurrenceShort(rec) {
  rec = normRecurrence(rec); if (!rec) return '';
  const n = rec.interval;
  if (rec.freq === 'daily') return n === 1 ? 'diária' : 'a cada ' + n + ' dias';
  if (rec.freq === 'weekly') {
    if (rec.days && rec.days.length) {
      if (n === 1 && recurrenceDaysEqual(rec.days, [0, 1, 2, 3, 4])) return 'seg–sex';
      if (n === 1 && recurrenceDaysEqual(rec.days, [5, 6])) return 'sáb–dom';
      if (n === 1 && rec.days.length === 1) {
        const names = (typeof DAYS !== 'undefined' && Array.isArray(DAYS)) ? DAYS : ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
        return 'toda ' + String(names[rec.days[0]] || '').toLowerCase();
      }
      const dTxt = formatRecurrenceDays(rec.days);
      if (n === 1) return dTxt;
      if (n === 2) return 'quinz · ' + dTxt;
      return 'a cada ' + n + ' sem · ' + dTxt;
    }
    return n === 1 ? 'semanal' : n === 2 ? 'quinzenal' : 'a cada ' + n + ' semanas';
  }
  return n === 1 ? 'mensal' : 'a cada ' + n + ' meses';
}
function recurrenceLabel(rec) {
  rec = normRecurrence(rec); if (!rec) return '';
  const n = rec.interval;
  let base;
  if (rec.freq === 'daily') base = n === 1 ? 'todos os dias' : 'a cada ' + n + ' dias';
  else if (rec.freq === 'weekly') {
    if (rec.days && rec.days.length) {
      if (n === 1 && recurrenceDaysEqual(rec.days, [0, 1, 2, 3, 4])) base = 'dias úteis (seg–sex)';
      else if (n === 1 && recurrenceDaysEqual(rec.days, [5, 6])) base = 'fins de semana (sáb–dom)';
      else if (n === 1 && rec.days.length === 1) {
        const fullNames = (typeof DAYS_FULL !== 'undefined' && Array.isArray(DAYS_FULL)) ? DAYS_FULL : ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
        const wd = rec.days[0];
        base = (wd >= 5 ? 'todo ' : 'toda ') + String(fullNames[wd] || '').toLowerCase();
      } else {
        const dTxt = formatRecurrenceDays(rec.days);
        base = n === 1 ? 'toda semana (' + dTxt + ')' : 'a cada ' + n + ' semanas (' + dTxt + ')';
      }
    } else {
      base = n === 1 ? 'toda semana' : 'a cada ' + n + ' semanas';
    }
  }
  else base = n === 1 ? 'todo mês' : 'a cada ' + n + ' meses';
  if (rec.until) base += ' · até ' + fmtPtBrDate(rec.until);
  return base;
}
function recurNextDate(fromIso, rec) {
  rec = normRecurrence(rec); if (!rec) return '';
  const d = parseIsoLocal(fromIso); if (!d) return '';
  const n = rec.interval;
  if (rec.freq === 'daily') d.setDate(d.getDate() + n);
  else if (rec.freq === 'weekly') {
    if (Array.isArray(rec.days) && rec.days.length) {
      const curWd = isoWeekdayOf(d);
      const nextWd = rec.days.find(wd => wd > curWd);
      if (nextWd !== undefined) d.setDate(d.getDate() + (nextWd - curWd));
      else d.setDate(d.getDate() + (7 * n - curWd + rec.days[0]));
    } else {
      d.setDate(d.getDate() + 7 * n);
    }
  }
  else if (rec.freq === 'monthly') {
    const day = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + n);
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, lastDay));
  } else return '';
  return iso(d);
}
function recurFirstValidDate(fromIso, rec) {
  rec = normRecurrence(rec);
  if (!rec || !isIsoDate(fromIso)) return fromIso || '';
  if (rec.freq === 'weekly' && Array.isArray(rec.days) && rec.days.length) {
    const d = parseIsoLocal(fromIso);
    if (d && !rec.days.includes(isoWeekdayOf(d))) {
      return recurNextDate(fromIso, {...rec, interval: 1});
    }
  }
  return fromIso;
}
/* Traduz termos livres (PT/EN) para a regra canônica. Aceita:
   freq/frequencia: diario|diária|daily|dias uteis|weekdays|fim de semana|weekend|semanal|weekly|quinzenal|mensal|monthly
   days/dias/diasSemana/weekdays: [0..6] ou nomes (seg..dom) · intervalo/interval: 1..52 · ate/until/fim: ISO, dd/mm/aaaa, +Nd, +Nm, hoje/amanha */
function _normWord(v) { return String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
function recurrenceFromInput(a) {
  if (!a) return {ok: false, error: 'missing_rule'};
  if (typeof a === 'string') a = {freq: a};
  const rawDays = a.days != null ? a.days : (a.dias != null ? a.dias : (a.diasSemana != null ? a.diasSemana : (a.weekdays != null ? a.weekdays : null)));
  let days = normRecurrenceDays(rawDays);
  const raw = _normWord(a.freq != null ? a.freq : (a.frequencia != null ? a.frequencia : (a.recurrence != null ? a.recurrence : a.rec)));
  if (raw && ['none', 'off', 'nunca', 'nao', 'parar'].includes(raw)) return {ok: false, error: 'invalid_freq'};
  let freq = '', interval = null;
  if (['dias uteis', 'dia util', 'uteis', 'seg-sex', 'seg a sex', 'seg–sex', 'weekdays', 'weekday', 'workdays'].includes(raw)) {
    freq = 'weekly'; interval = 1; if (!days.length) days = [0, 1, 2, 3, 4];
  } else if (['fim de semana', 'fins de semana', 'finais de semana', 'sab-dom', 'sab–dom', 'weekend', 'weekends'].includes(raw)) {
    freq = 'weekly'; interval = 1; if (!days.length) days = [5, 6];
  } else if (['diario', 'diaria', 'daily', 'dia', 'dias', 'todo dia', 'todos os dias'].includes(raw)) freq = 'daily';
  else if (['semanal', 'weekly', 'semana', 'semanas', 'toda semana'].includes(raw)) freq = 'weekly';
  else if (['quinzenal', 'quinzena', '2sem', '2 semanas', 'a cada 2 semanas'].includes(raw)) { freq = 'weekly'; interval = 2; }
  else if (['mensal', 'monthly', 'mes', 'meses', 'todo mes'].includes(raw)) freq = 'monthly';
  else if (['bimestral'].includes(raw)) { freq = 'monthly'; interval = 2; }
  else if (['trimestral'].includes(raw)) { freq = 'monthly'; interval = 3; }
  else if (['semestral'].includes(raw)) { freq = 'monthly'; interval = 6; }
  else if (['anual', 'anualmente', 'yearly'].includes(raw)) { freq = 'monthly'; interval = 12; }
  else if ((!raw || raw === 'custom' || raw === 'personalizado') && days.length > 0) {
    freq = 'weekly'; interval = 1;
  } else if (raw) {
    // "a cada N dias/semanas/meses"
    const m = raw.match(/(\d+)\s*(dias?|semanas?|meses?|mês|dia|semana|mes)/);
    if (m) {
      const n = parseInt(m[1], 10) || 1;
      freq = /dia/.test(m[2]) ? 'daily' : (/semana/.test(m[2]) ? 'weekly' : 'monthly');
      interval = n;
    }
  }
  if (!freq) return {ok: false, error: 'invalid_freq'};
  const iv = a.interval != null ? a.interval : (a.intervalo != null ? a.intervalo : interval);
  if (iv != null && iv !== '') {
    interval = parseInt(iv, 10);
    if (!isFinite(interval) || interval < 1 || interval > 52) return {ok: false, error: 'invalid_interval'};
  } else if (!interval) interval = 1;
  if (freq === 'daily' && days.length > 0 && days.length < 7) {
    freq = 'weekly';
  } else if (freq === 'daily' && days.length === 7) {
    days = [];
  } else if (freq === 'weekly' && days.length === 7 && interval === 1) {
    freq = 'daily';
    days = [];
  } else if (freq === 'monthly') {
    days = [];
  }
  let until = a.until != null ? a.until : (a.ate != null ? a.ate : (a.fim != null ? a.fim : ''));
  until = String(until || '').trim();
  if (until) {
    let isoU = '';
    const w = _normWord(until);
    if (isIsoDate(until)) isoU = until;
    else if (typeof parsePtBrDate === 'function' && parsePtBrDate(until)) isoU = parsePtBrDate(until);
    else if (w === 'hoje' || w === 'today') isoU = iso(new Date());
    else if (w === 'amanha' || w === 'tomorrow') { const d = new Date(); d.setDate(d.getDate() + 1); isoU = iso(d); }
    else if (/^\+\d+\s*(d|dias?|sem|semanas?|m|mes|meses?)$/.test(w)) {
      const mm = w.match(/^\+(\d+)\s*(d|dias?|sem|semanas?|m|mes|meses?)$/);
      const n2 = parseInt(mm[1], 10) || 0; const d = new Date();
      if (/^d/.test(mm[2])) d.setDate(d.getDate() + n2);
      else if (/^sem/.test(mm[2])) d.setDate(d.getDate() + 7 * n2);
      else { const day0 = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n2); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day0, last)); }
      isoU = iso(d);
    }
    if (!isoU) return {ok: false, error: 'invalid_until'};
    until = isoU;
  }
  const res = {ok: true, freq, interval, until: until || ''};
  if (freq === 'weekly' && days.length) res.days = days;
  return res;
}

function nextOrderForDate(isoStr) {
  const target = (isoStr === '' || isoStr == null) ? '' : String(isoStr);
  return (S.tasks || []).filter(x => x && !x.deletedAt && taskDate(x) === target).reduce((m, x) => Math.max(m, (+x.order || 0) + 1), 0);
}
function recurrenceHorizonCount(rec) {
  rec = normRecurrence(rec); if (!rec) return 0;
  if (rec.freq === 'daily') return rec.interval === 1 ? 14 : 8;
  if (rec.freq === 'weekly') {
    if (rec.days && rec.days.length) {
      return rec.interval === 1
        ? Math.max(8, Math.min(14, rec.days.length * 2 + 2))
        : Math.max(6, Math.min(10, rec.days.length * 2));
    }
    return rec.interval === 1 ? 8 : 6;
  }
  return 6;
}
function isAutoUntouchedOccurrence(x, anchorDate) {
  if (!x || x.deletedAt || x.done) return false;
  if (!String(x.id || '').startsWith('rec_')) return false;
  const xd = taskDate(x);
  if (!xd || (anchorDate && xd <= anchorDate)) return false;
  if (x.logs && x.logs.length) return false;
  if ((x.subs || []).some(sb => sb && sb.d)) return false;
  return true;
}
function seriesDatesFrom(startIso, rec, opts) {
  opts = opts || {};
  rec = normRecurrence(rec); if (!rec || !isIsoDate(startIso)) return [];
  const todayIso = iso(new Date());
  const maxDate = addDaysIso(todayIso, 366);
  const throughIso = (opts.throughIso && isIsoDate(opts.throughIso)) ? (opts.throughIso < maxDate ? opts.throughIso : maxDate) : '';
  const targetCount = recurrenceHorizonCount(rec);
  const dates = [];
  let cand = recurNextDate(startIso, rec);
  let guard = 0;
  while (cand && cand <= todayIso && guard++ < 400) cand = recurNextDate(cand, rec);
  while (cand && guard++ < 450 && dates.length < 26) {
    if (cand > maxDate) break;
    if (rec.until && cand > rec.until) break;
    dates.push(cand);
    const hitCount = dates.length >= targetCount;
    const hitThrough = !throughIso || cand >= throughIso;
    if (hitCount && hitThrough) break;
    cand = recurNextDate(cand, rec);
  }
  return dates;
}
function buildOccurrenceTask(src, targetIso, rec, sid) {
  const safeSid = String(sid || src.id || '').replace(/[^A-Za-z0-9_-]/g, '');
  const newId = 'rec_' + safeSid + '_' + targetIso.replace(/-/g, '');
  const now = Date.now();
  const copy = cloneTaskData(src);
  copy.id = newId; copy.done = false; copy.doneAt = null; copy.xpClaimed = false; copy.next = false;
  copy.spent = 0; copy.logs = []; copy.postponedCount = 0; copy.lastPostponedAt = null;
  copy.createdAt = now; copy.updatedAt = now; copy.deletedAt = null;
  copy.skills = Array.isArray(src.skills) ? src.skills.slice() : [];
  copy.labels = Array.isArray(src.labels) ? src.labels.slice() : [];
  const srcDate = taskDate(src);
  if (src.due && isIsoDate(src.due) && srcDate && isIsoDate(srcDate) && src.due >= srcDate) {
    copy.due = addDaysIso(targetIso, daysBetween(srcDate, src.due));
  } else {
    copy.due = '';
  }
  copy.subs = (src.subs || []).filter(sb => sb && !sb.deletedAt).map((sb, idx) => ({
    ...cloneTaskData(sb),
    id: 'recsub_' + newId + '_' + idx,
    d: false, xpClaimed: false, logs: [], deletedAt: null
  }));
  copy.recurrence = cloneTaskData(rec);
  setTaskDate(copy, targetIso);
  copy.order = nextOrderForDate(targetIso);
  return copy;
}
function ensureSeriesOccurrences(t, opts) {
  if (!t || !t.recurrence) return [];
  const rec = normRecurrence(t.recurrence); if (!rec) return [];
  const sid = rec.seriesId || t.id; rec.seriesId = sid;
  const seriesAll = (S.tasks || []).filter(x => x && !x.deletedAt && x.recurrence && ((x.recurrence && x.recurrence.seriesId) || x.id) === sid);
  const existingIds = new Set();
  (S.tasks || []).forEach(x => { if (x && x.id) existingIds.add(x.id); });
  (S.trash || []).forEach(tr => { if (tr && tr.task && tr.task.id) existingIds.add(tr.task.id); });
  const existingDates = new Set();
  const excluded = new Set();
  seriesAll.forEach(x => {
    const d = taskDate(x); if (d) existingDates.add(d);
    if (x.recurrence && Array.isArray(x.recurrence.exdates)) {
      x.recurrence.exdates.forEach(ed => { if (isIsoDate(ed)) excluded.add(ed); });
    }
  });
  if (Array.isArray(rec.exdates)) rec.exdates.forEach(ed => { if (isIsoDate(ed)) excluded.add(ed); });
  const anchor = rec.anchorDate || taskDate(t) || iso(new Date());
  const desired = seriesDatesFrom(anchor, rec, opts);
  const templateSrc = (seriesAll.length
    ? seriesAll.slice().sort((a, b) => String(taskDate(b) || '').localeCompare(String(taskDate(a) || '')) || ((b.updatedAt || 0) - (a.updatedAt || 0)))[0]
    : t) || t;
  const safeSid = String(sid).replace(/[^A-Za-z0-9_-]/g, '');
  const created = [];
  S.tasks = S.tasks || [];
  desired.forEach(cand => {
    if (existingDates.has(cand) || excluded.has(cand)) return;
    const candId = 'rec_' + safeSid + '_' + cand.replace(/-/g, '');
    if (existingIds.has(candId)) return;
    const copy = buildOccurrenceTask(templateSrc, cand, rec, sid);
    S.tasks.push(copy);
    existingIds.add(copy.id);
    existingDates.add(cand);
    created.push(copy);
  });
  return created;
}
function ensureAllRecurringHorizon(throughIso) {
  if (typeof S === 'undefined' || !S || !Array.isArray(S.tasks)) return 0;
  const bySeries = new Map();
  S.tasks.forEach(t => {
    if (!t || t.deletedAt || !t.recurrence) return;
    const rec = normRecurrence(t.recurrence); if (!rec) return;
    const sid = rec.seriesId || t.id;
    if (!bySeries.has(sid)) bySeries.set(sid, []);
    bySeries.get(sid).push(t);
  });
  let total = 0;
  bySeries.forEach(list => {
    const sorted = list.slice().sort((a, b) => String(taskDate(b) || '').localeCompare(String(taskDate(a) || '')) || ((b.updatedAt || 0) - (a.updatedAt || 0)));
    const anchor = sorted[0];
    if (anchor) total += ensureSeriesOccurrences(anchor, throughIso ? {throughIso} : undefined).length;
  });
  return total;
}
function recordSeriesExdate(t) {
  if (!t || !t.recurrence) return 0;
  const td = taskDate(t); if (!isIsoDate(td)) return 0;
  const sid = (t.recurrence && t.recurrence.seriesId) || t.id;
  let n = 0;
  (S.tasks || []).forEach(x => {
    if (!x || x === t || x.deletedAt || x.done || !x.recurrence) return;
    const xsid = (x.recurrence && x.recurrence.seriesId) || x.id;
    if (xsid !== sid) return;
    const cur = normRecurrence(x.recurrence); if (!cur) return;
    const ex = new Set(Array.isArray(cur.exdates) ? cur.exdates : []);
    if (!ex.has(td)) {
      ex.add(td);
      cur.exdates = [...ex].sort().slice(-60);
      x.recurrence = cur;
      touch(x);
      n++;
    }
  });
  return n;
}
function clearSeriesExdate(t) {
  if (!t || !t.recurrence) return 0;
  const td = taskDate(t); if (!isIsoDate(td)) return 0;
  const sid = (t.recurrence && t.recurrence.seriesId) || t.id;
  let n = 0;
  (S.tasks || []).forEach(x => {
    if (!x || x.deletedAt || !x.recurrence) return;
    const xsid = (x.recurrence && x.recurrence.seriesId) || x.id;
    if (xsid !== sid) return;
    const cur = normRecurrence(x.recurrence); if (!cur || !Array.isArray(cur.exdates)) return;
    const next = cur.exdates.filter(d => d !== td);
    if (next.length !== cur.exdates.length) {
      if (next.length) cur.exdates = next;
      else delete cur.exdates;
      x.recurrence = cur;
      touch(x);
      n++;
    }
  });
  return n;
}
function setTaskRecurrence(t, rule) {
  if (!t) return {ok: false, error: 'not_found'};
  rule = rule || {};
  const rawFreq = String(rule.freq || rule.frequencia || '').toLowerCase();
  const rawDays = rule.days != null ? rule.days : (rule.dias != null ? rule.dias : null);
  const normDays = normRecurrenceDays(rawDays);
  if (!['daily', 'weekly', 'monthly'].includes(rawFreq)) return {ok: false, error: 'invalid_freq'};
  let interval = parseInt(rule.interval != null ? rule.interval : (rule.intervalo != null ? rule.intervalo : 1), 10);
  if (!isFinite(interval) || interval < 1 || interval > 52) return {ok: false, error: 'invalid_interval'};
  let until = rule.until || rule.ate || '';
  if (until) {
    if (!isIsoDate(until)) {
      const p = (typeof parsePtBrDate === 'function') ? parsePtBrDate(String(until)) : '';
      if (!p) return {ok: false, error: 'invalid_until'};
      until = p;
    }
  }
  const previewRec = normRecurrence({freq: rawFreq, interval, days: normDays, until});
  if (!previewRec) return {ok: false, error: 'invalid_freq'};
  let scheduledToday = false;
  let scheduledDate = taskDate(t);
  const todayIso = iso(new Date());
  if (!scheduledDate) {
    const firstDate = recurFirstValidDate(todayIso, previewRec);
    setTaskDate(t, firstDate);
    t.order = nextOrderForDate(firstDate);
    scheduledDate = firstDate;
    scheduledToday = (firstDate === todayIso);
  }
  const start = scheduledDate;
  if (until && until < start) return {ok: false, error: 'until_before_start'};
  const prevRec = normRecurrence(t.recurrence);
  const sid = (prevRec && prevRec.seriesId)
    ? prevRec.seriesId
    : (String(t.id || '').startsWith('rec_')
      ? ((typeof uid === 'function') ? uid() : ('s_' + Date.now().toString(36)))
      : t.id);
  const sameCadence = !!(
    prevRec &&
    prevRec.freq === previewRec.freq &&
    prevRec.interval === previewRec.interval &&
    recurrenceDaysEqual(prevRec.days, previewRec.days)
  );
  let exdates = [];
  if (sameCadence) {
    const exSet = new Set();
    (S.tasks || []).forEach(x => {
      if (!x || x.deletedAt || !x.recurrence) return;
      const xsid = (x.recurrence && x.recurrence.seriesId) || x.id;
      if (xsid !== sid) return;
      if (Array.isArray(x.recurrence.exdates)) x.recurrence.exdates.forEach(ed => { if (isIsoDate(ed)) exSet.add(ed); });
    });
    exdates = [...exSet].sort().slice(-60);
  }
  const rec = normRecurrence({freq: previewRec.freq, interval: previewRec.interval, days: previewRec.days, until: previewRec.until, seriesId: sid, anchorDate: start, exdates});
  if (!rec) return {ok: false, error: 'invalid_freq'};
  t.recurrence = rec;
  touch(t);
  const validDates = new Set(seriesDatesFrom(start, rec));
  const removed = [];
  const recJson = JSON.stringify(rec);
  (S.tasks || []).slice().forEach(x => {
    if (!x || x === t || x.deletedAt || !x.recurrence) return;
    const xsid = (x.recurrence && x.recurrence.seriesId) || x.id;
    if (xsid !== sid) return;
    const xd = taskDate(x);
    if (!x.done && isAutoUntouchedOccurrence(x, start) && (!validDates.has(xd) || (until && xd > until))) {
      removed.push(x.id);
      if (typeof window !== 'undefined' && window.__sync && typeof window.__sync.markDeleted === 'function') {
        try { window.__sync.markDeleted('tasks', x.id); } catch (e) {}
      }
      S.tasks = S.tasks.filter(y => y !== x);
      return;
    }
    if (JSON.stringify(x.recurrence) !== recJson) {
      x.recurrence = cloneTaskData(rec);
      touch(x);
    }
  });
  const created = ensureSeriesOccurrences(t);
  return {ok: true, rec, scheduledToday, scheduledDate, created, removed};
}
function stopTaskRecurrenceDetails(t) {
  if (!t) return {stopped: 0, removedIds: []};
  const sid = (t.recurrence && t.recurrence.seriesId) || t.id;
  const anchorDate = taskDate(t) || iso(new Date());
  let stopped = 0;
  const removedIds = [];
  (S.tasks || []).slice().forEach(x => {
    if (!x || x.deletedAt) return;
    const xsid = (x.recurrence && x.recurrence.seriesId) || x.id;
    if (xsid !== sid && x !== t) return;
    if (x !== t && isAutoUntouchedOccurrence(x, anchorDate)) {
      removedIds.push(x.id);
      if (typeof window !== 'undefined' && window.__sync && typeof window.__sync.markDeleted === 'function') {
        try { window.__sync.markDeleted('tasks', x.id); } catch (e) {}
      }
      S.tasks = S.tasks.filter(y => y !== x);
      return;
    }
    if (x.recurrence && (x === t || xsid === sid)) {
      x.recurrence = null;
      touch(x);
      stopped++;
    }
  });
  return {stopped, removedIds};
}
function stopTaskRecurrence(t) {
  return stopTaskRecurrenceDetails(t).stopped;
}
function pendingSeriesSiblings(t) {
  if (!t || !t.recurrence) return [];
  const sid = (t.recurrence && t.recurrence.seriesId) || t.id;
  return (S.tasks || []).filter(x => x && x !== t && !x.deletedAt && !x.done && x.recurrence && ((x.recurrence && x.recurrence.seriesId) || x.id) === sid);
}
function createNextOccurrence(t) {
  if (!t || !t.recurrence) return null;
  const created = ensureSeriesOccurrences(t);
  return created.length ? created[0] : null;
}
function buildCopiedTask(src, targetIso, opts) {
  opts = opts || {};
  if (!src || typeof src !== 'object') return null;
  const target = (targetIso === '' || targetIso == null) ? '' : String(targetIso);
  if (target && !isIsoDate(target)) return null;
  const now = Date.now();
  const copy = cloneTaskData(src);
  copy.id = (typeof uid === 'function') ? uid() : ('t-' + now.toString(36) + Math.random().toString(36).slice(2, 8));
  copy.done = false; copy.doneAt = null; copy.xpClaimed = false; copy.next = false; copy.spent = 0;
  copy.logs = []; copy.postponedCount = 0; copy.lastPostponedAt = null;
  copy.createdAt = now; copy.updatedAt = now; copy.deletedAt = null;
  copy.skills = Array.isArray(src.skills) ? src.skills.slice() : [];
  copy.labels = Array.isArray(src.labels) ? src.labels.slice() : [];
  copy.subs = (src.subs || []).filter(sb => sb && !sb.deletedAt).map(sb => ({...cloneTaskData(sb), id: (typeof uid === 'function') ? uid() : ('s-' + now.toString(36) + Math.random().toString(36).slice(2, 7)), d: false, xpClaimed: false, logs: [], deletedAt: null}));
  copy.recurrence = opts.keepRecurrence ? normRecurrence(src.recurrence) : null;
  setTaskDate(copy, target);
  copy.order = nextOrderForDate(target);
  return copy;
}
function duplicateTaskTo(src, targetIso, opts) {
  const copy = buildCopiedTask(src, targetIso, opts);
  if (!copy) return null;
  S.tasks = S.tasks || []; S.tasks.push(copy);
  return copy;
}
const TASK_CLIP_KEY = 'atelier_task_clip_v1';
let _taskClipCache;
function _clipStoreRead() {
  try {
    const raw = (typeof localStorage !== 'undefined') ? localStorage.getItem(TASK_CLIP_KEY) : null;
    if (!raw) return null;
    const c = JSON.parse(raw);
    if (!c || !c.src || typeof c.src.t !== 'string' || !c.src.t.trim()) return null;
    return c;
  } catch (e) { return null; }
}
function getTaskClip() {
  if (_taskClipCache === undefined) _taskClipCache = _clipStoreRead();
  return _taskClipCache;
}
function copyTaskToClipboard(task) {
  if (!task || typeof task.t !== 'string') return null;
  const src = cloneTaskData(task); src.recurrence = null;
  const clip = {src, title: String(task.t), copiedAt: Date.now(), fromId: task.id || ''};
  _taskClipCache = clip;
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(TASK_CLIP_KEY, JSON.stringify(clip)); } catch (e) {}
  return clip;
}
function clearTaskClipboard() {
  _taskClipCache = null;
  try { if (typeof localStorage !== 'undefined') localStorage.removeItem(TASK_CLIP_KEY); } catch (e) {}
}
function pasteTaskClip(targetIso) {
  const clip = getTaskClip(); if (!clip) return null;
  const target = (targetIso === '' || targetIso == null) ? '' : String(targetIso);
  if (target && !isIsoDate(target)) return null;
  return duplicateTaskTo(clip.src, target, {keepRecurrence: false});
}
function pasteDateLabel(targetIso) {
  if (!targetIso) return 'Fila';
  const d = parseIsoLocal(targetIso);
  const wd = d && (typeof DAYS_FULL !== 'undefined' && Array.isArray(DAYS_FULL)) ? DAYS_FULL[isoWeekdayOf(d)] : '';
  return fmtPtBrDate(targetIso) + (wd ? ' · ' + wd : '');
}

/* --- BLOCO DA IA (v160) ---
   A IA externa devolve um bloco de texto; o app lê, mostra a prévia e cria a
   tarefa com subtarefas usando o mesmo parseQuickLine (tokens ~min e !prio).
   Sem API/rede, sem chave e sem mudar o modelo de dados. */
const AI_TASK_OPEN_RE = /\[\s*ATELIER\s*:\s*TAREFA\s*\]/i;
const AI_TASK_BLOCK_RE = /\[\s*ATELIER\s*:\s*TAREFA\s*\]([\s\S]*?)\[\s*\/\s*ATELIER\s*:\s*TAREFA\s*\]/gi;
const AI_MAX_TASKS = 20;
const AI_MAX_SUBS = 50;

/* Sinal forte de bloco da IA: envelope explícito ou checklist com subtarefa
   indentada. Evita interceptar um título normal colado na barra rápida. */
function looksLikeAiTaskBlock(text) {
  const s = String(text || '');
  if (!s.trim()) return false;
  if (AI_TASK_OPEN_RE.test(s)) return true;
  return /^\s*[-*•]\s+(?:\[[ xX]\]\s*)?\S.*\n(?:[ \t]+[-*•]\s+)/m.test(s);
}

function cleanAiLine(raw) {
  let s = String(raw || '').replace(/\s+$/, '');
  s = s.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '');
  s = s.replace(/^\[[ xX]\]\s*/, '');
  s = s.replace(/^\*\*(.*?)\*\*$/, '$1');
  s = s.replace(/^__(.*?)__$/, '$1');
  s = s.replace(/^`(.*?)`$/, '$1');
  return s.trim();
}

function parseAiBlockLines(body) {
  const lines = String(body || '').split(/\r?\n/);
  const specs = [];
  let current = null;
  let firstIsBullet = null;
  for (const raw of lines) {
    if (!raw || !raw.trim()) continue;
    if (/^\s*```/.test(raw)) continue;
    if (/^\s*[-*_]{3,}\s*$/.test(raw)) continue;
    if (/^\s*\[\s*\/?\s*ATELIER\s*:\s*TAREFA\s*\]\s*$/i.test(raw)) continue;
    const indent = (raw.match(/^[ \t]*/) || [''])[0].replace(/\t/g, '  ').length;
    const isBullet = /^\s*(?:[-*•]|\d+[.)])\s+/.test(raw);
    if (firstIsBullet === null) firstIsBullet = isBullet;
    const text = cleanAiLine(raw);
    if (!text) continue;
    if (!specs.length) {
      current = {titleLine: text, subs: []};
      specs.push(current);
      continue;
    }
    if (firstIsBullet && isBullet && indent === 0) {
      if (specs.length >= AI_MAX_TASKS) break;
      current = {titleLine: text, subs: []};
      specs.push(current);
      continue;
    }
    if (current && current.subs.length < AI_MAX_SUBS) current.subs.push(text);
  }
  return specs.filter(s => s && s.titleLine).slice(0, AI_MAX_TASKS);
}

/* Extrai um ou mais blocos. Se o envelope não vier, só aceita quando o texto
   tem cara de checklist; uma linha solta não vira tarefa por acidente. */
function parseAiTaskBlocks(text) {
  const src = String(text || '');
  const bodies = [];
  AI_TASK_BLOCK_RE.lastIndex = 0;
  let m;
  while ((m = AI_TASK_BLOCK_RE.exec(src))) bodies.push(m[1]);
  if (!bodies.length) {
    if (!AI_TASK_OPEN_RE.test(src) && !looksLikeAiTaskBlock(src)) return [];
    // Envelope sem fechamento: usa o que veio depois da abertura.
    const start = src.search(AI_TASK_OPEN_RE);
    if (start >= 0) {
      const after = src.slice(start).replace(AI_TASK_OPEN_RE, '');
      return parseAiBlockLines(after);
    }
    return parseAiBlockLines(src);
  }
  const specs = [];
  bodies.forEach(b => specs.push(...parseAiBlockLines(b)));
  return specs.slice(0, AI_MAX_TASKS);
}

function buildAiTask(spec, d) {
  if (!spec || !spec.titleLine) return null;
  const t = parseQuickLine(spec.titleLine, d);
  if (!t) return null;
  t.subs = (spec.subs || []).slice(0, AI_MAX_SUBS).map((s, i) => ({
    id: uid(), t: String(s), d: false, xpClaimed: false, est: 0, order: i, logs: [], deletedAt: null
  }));
  return t;
}

function addAiTasks(d, specs) {
  const created = [];
  (specs || []).forEach(spec => {
    const t = buildAiTask(spec, d);
    if (!t) return;
    t.order = dayTasks(d).length;
    S.tasks.push(t);
    created.push(t);
  });
  return created;
}

/* Contexto copiável + formato de resposta. Texto puro: o usuário cola no AI
   que preferir; nada sai do app automaticamente. */
/* Prompt genérico para a Fila: a pessoa copia, troca o tema e pede ao AI uma
   tarefa nova em qualquer assunto, já no formato que o app lê de volta. */
function aiNewTaskPrompt() {
  return [
    'Você vai criar uma tarefa para o app Ateliê.',
    'Tema: [substitua por qualquer tema, projeto ou objetivo que você quer transformar em tarefa]',
    '',
    'Transforme o tema em UMA tarefa concreta, com subtarefas acionáveis.',
    'As subtarefas DEVEM começar com dois espaços; sem essa indentação, cada linha vira uma tarefa separada.',
    'Responda apenas com o bloco abaixo, sem explicações:',
    '[ATELIER:TAREFA]',
    '- [ ] Título da tarefa ~45 !a',
    '  - [ ] Primeira subtarefa',
    '  - [ ] Segunda subtarefa',
    '[/ATELIER:TAREFA]',
    '',
    'Use !a (alta), !m (média) ou !b (baixa) e ~N para minutos. Máximo 8 subtarefas. Não inclua projeto, prazo ou hora.'
  ].join('\n');
}

function aiTaskContext(t) {
  if (!t) return '';
  const pr = PR[t.pr] || PR[1];
  const subs = activeSubs(t);
  const proj = t.proj ? ((alive(S.projects).find(p => p.id === t.proj) || {}).n || '') : '';
  const labels = (t.labels || []).map(id => (S.labels.find(l => l.id === id) || {}).n).filter(Boolean);
  const skills = (t.skills || []).map(id => (S.skills.find(s => s.id === id) || {}).n).filter(Boolean);
  const L = [];
  L.push('Contexto da tarefa (Ateliê)');
  L.push('Título: ' + t.t);
  if (proj) L.push('Projeto: ' + proj);
  L.push('Área: ' + areaLabel(t.area));
  L.push('Prioridade: ' + pr);
  L.push('Estimativa: ' + (t.est ? fmtMin(t.est) : 'não definida'));
  L.push('Status: ' + (isDone(t) ? 'concluída' : 'pendente'));
  if (t.due) L.push('Prazo: ' + fmtDate(t.due));
  if (t.time) L.push('Hora: ' + t.time);
  if (labels.length) L.push('Labels: ' + labels.join(', '));
  if (skills.length) L.push('Habilidades: ' + skills.join(', '));
  if (t.desc) { L.push('Descrição:'); L.push(t.desc); }
  L.push('Subtarefas:');
  if (subs.length) subs.forEach(s => L.push('- [' + (s.d ? 'x' : ' ') + '] ' + s.t));
  else L.push('- (nenhuma)');
  L.push('');
  L.push('Com base nesse contexto, proponha uma nova tarefa concreta (a próxima ação).');
  L.push('Substitua o exemplo abaixo pelo título e pelas subtarefas reais; ajuste a estimativa e a prioridade.');
  L.push('As subtarefas DEVEM começar com dois espaços; sem essa indentação, cada linha vira uma tarefa separada.');
  L.push('Responda apenas com o bloco abaixo, sem explicações:');
  L.push('[ATELIER:TAREFA]');
  L.push('- [ ] Título da nova tarefa ~45 !a');
  L.push('  - [ ] Primeira subtarefa');
  L.push('  - [ ] Segunda subtarefa');
  L.push('[/ATELIER:TAREFA]');
  L.push('Use !a (alta), !m (média) ou !b (baixa) e ~N para minutos. Não inclua projeto, prazo ou hora.');
  return L.join('\n');
}
/* ETAPA 1: adiar mexe na DATA REAL. '1' = amanhã (hoje+1); '7' = data atual
   +7d; 'date:AAAA-MM-DD' = data específica; 'queue' = Fila (sem data). */
function postponeTask(t, offset) {
  if (!t) return;
  const today = iso(new Date());
  let target = '';
  if (offset === 'queue') target = '';
  else if (offset === '1' || offset === 'tomorrow' || offset === 1) target = addDaysIso(today, 1);
  else if (offset === '7' || offset === 7) target = addDaysIso(taskDate(t) || today, 7);
  else if (typeof offset === 'string' && offset.indexOf('date:') === 0) {
    const raw = offset.slice(5);
    target = isIsoDate(raw) ? raw : parsePtBrDate(raw);
    if (!target) { toast('Data inválida: use dd/mm/aaaa (ex.: 14/12/2026)', true); return; }
  }
  else if (isIsoDate(offset)) target = offset;
  else return;
  setTaskDate(t, target || null);
  t.postponedCount = (t.postponedCount || 0) + 1; t.lastPostponedAt = Date.now(); touch(t);
  if (target) t.order = S.tasks.filter(x => x.id !== t.id && taskDate(x) === target).length;
  toast((target ? DAYS_FULL[t.day] + ' ' + fmtPtBrDate(target) : 'Fila') + ' · adiada ' + t.postponedCount + 'x');
  save(); render();
}
function reorderTask(t, delta) {
  const list = dayTasks(t.day);
  const idx = list.findIndex(x => x.id === t.id);
  const nidx = idx + delta;
  if (idx < 0 || nidx < 0 || nidx >= list.length) return;
  [list[idx], list[nidx]] = [list[nidx], list[idx]];
  list.forEach((x, ix) => x.order = ix);
  // A ordem manual só é visível com a prioridade automática desligada; sem isso
  // as setas mudam `order` mas a lista continua ordenada por score (F09 da auditoria).
  if (t.day !== null && S.cfg.autoPriority) {
    S.cfg.autoPriority = false;
    if (typeof toast === 'function') toast('Ordem manual ativada (⭐ Auto desligado)');
  }
  // LWW: as duas tarefas trocadas precisam de updatedAt novo para o push
  // enfileirar a nova ordem e o pull não revertê-la.
  touch(list[idx]); touch(list[nidx]);
  save(); render();
}

/* --- BUSCA --- */
function normalize(s) {return (s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
function globalSearch(q) {
  const nq = normalize(q);
  if (!nq) return null;
  const match = s => normalize(s).includes(nq);
  const out = {tasks:[],projects:[],clients:[],contacts:[],applications:[],skills:[],goals:[]};
  alive(S.tasks).forEach(t => {if (match(t.t) || match(t.desc)) out.tasks.push(t);});
  alive(S.projects).forEach(p => {if (match(p.n) || (p.kind === 'course' && p.study && match(p.study.inst))) out.projects.push(p);});
  alive(S.clients).forEach(c => {if (match(c.n)) out.clients.push(c);});
  alive(S.contacts).forEach(c => {if (match(c.n) || match(c.notes) || match(c.lastConversation)) out.contacts.push(c);});
  alive(S.applications).forEach(a => {if (match(a.client) || match(a.role) || match(a.notes)) out.applications.push(a);});
  alive(S.skills).forEach(s => {if (match(s.n)) out.skills.push(s);});
  alive(S.goals).forEach(g => {if (match(g.t) || match(g.outcome) || match(g.area) || match(g.unit) || match(String(g.year || ''))) out.goals.push(g);});
  Object.keys(out).forEach(k => out[k] = out[k].slice(0, 5));
  return out;
}

/* --- BACKUP REMINDER (ETAPA 1: coerente com o estado real) --- */
function syncSummaryForBackup() {
  try {
    const st = (typeof window !== 'undefined' && window.__sync && typeof window.__sync.getState === 'function') ? window.__sync.getState() : null;
    if (!st) return {logged:false, synced:false, lastSyncAt:0, pending:0};
    const lastSyncAt = st.lastSyncAt || st.lastFlushAt || st.lastPullAt || 0;
    const synced = (typeof st.synced === 'boolean')
      ? st.synced
      : !!(st.hasUser && !(+st.pending > 0) && !st.localDirty && (st.status === 'synced' || st.status === 'idle') && lastSyncAt);
    return {logged: !!st.hasUser, synced: !!(st.hasUser && synced && !(+st.pending > 0) && !st.localDirty), lastSyncAt: lastSyncAt, pending: +st.pending || 0};
  } catch (e) { return {logged:false, synced:false, lastSyncAt:0, pending:0}; }
}
function shouldShowBackupReminder() {
  const now = Date.now();
  if (S.cfg.backupReminderDismissedAt && now - S.cfg.backupReminderDismissedAt < 24 * 3600000) return false;
  const info = syncSummaryForBackup();
  if (!S.cfg.lastBackupAt) return S.tasks.length > 5; // texto do banner distingue local × conta sincronizada
  return now - S.cfg.lastBackupAt > (info.synced ? 30 : 7) * 86400000;
}

/* --- CALIBRAÇÃO / HEATMAP / NETWORK --- */
function calibrationStats() {const candidates = S.tasks.filter(t => t.done && t.est > 0 && taskMinutes(t) > 0 && t.doneAt && !isPersonalSection(t)).sort((a,b) => b.doneAt - a.doneAt); const sample = candidates.slice(0, 12); if (sample.length < 5) return {insufficient: true, count: sample.length, need: 5}; const ratios = sample.map(t => taskMinutes(t) / t.est).sort((a,b) => a-b); const median = ratios[Math.floor(ratios.length/2)]; const pct = Math.round((median - 1) * 100); return {insufficient: false, count: sample.length, median, pct};}
function heatmapData() {const today = new Date(); const start = new Date(today); start.setDate(start.getDate() - 12 * 7 - ((start.getDay() + 6) % 7)); const days = []; for (let i = 0; i < 91; i++) {const d = new Date(start); d.setDate(d.getDate() + i); const dStr = iso(d); const mins = S.tasks.flatMap(t => (t.logs||[]).filter(l => l.end && iso(new Date(l.end)) === dStr)).reduce((a,l) => a + (+l.minutes || 0), 0); const tasksDone = S.tasks.filter(t => t.done && t.doneAt && iso(new Date(t.doneAt)) === dStr).length; days.push({d, dStr, mins, tasksDone, isFuture: d > today, isToday: dStr === iso(today)});} return days;}
function networkStats(type) {
  const contacts = alive(S.contacts).filter(c => c.type === type && !c.archived);
  const td = iso(new Date());
  const total = contacts.length;
  const overdue = contacts.filter(c => contactStatus(c).k === 'atrasado').length;
  const waiting = contacts.filter(c => c.waitingFor).length;
  const snoozed = contacts.filter(c => c.snoozedUntil && c.snoozedUntil > td).length;
  const active30 = contacts.filter(c => c.lastContact && daysBetween(c.lastContact, td) <= 30).length;
  const depths = {1:0, 2:0, 3:0};
  contacts.forEach(c => depths[connectionDepth(c)]++);
  const withSent = contacts.filter(c => c.sentCount > 0);
  const avgRate = withSent.length ? withSent.reduce((a,c) => a + (c.receivedCount / c.sentCount), 0) / withSent.length : 0;
  const weeks = [];
  for (let i = 7; i >= 0; i--) {const end = new Date(); end.setDate(end.getDate() - i*7); end.setHours(0,0,0,0); const start = new Date(end); start.setDate(start.getDate() - 7); const count = contacts.reduce((a,c) => a + (c.interactions||[]).filter(it => it.at >= start.getTime() && it.at < end.getTime()).length, 0); weeks.push({count, label: iso(start).slice(5)});}
  const maxWeek = Math.max(1, ...weeks.map(w => w.count));
  const byPlatform = {};
  contacts.forEach(c => {if (c.where) byPlatform[c.where] = (byPlatform[c.where]||0) + 1;});
  const closest = contacts.filter(c => connectionDepth(c) === 1).sort((a,b) => (b.interactions||[]).length - (a.interactions||[]).length).slice(0, 5);
  const cooling = contacts.filter(c => connectionDepth(c) === 3 && (c.sentCount + c.receivedCount) >= 3).sort((a,b) => (a.lastContact||'0') < (b.lastContact||'0') ? -1 : 1).slice(0, 5);
  return {total, overdue, waiting, snoozed, active30, depths, avgRate, weeks, maxWeek, byPlatform, closest, cooling};
}
function xpProgression() {
  const gxp = globalXp();
  const info = levelInfo(gxp);
  const now = Date.now();
  const weekXp = S.tasks.filter(t => t.done && t.doneAt && (now - t.doneAt) <= 7*86400000 && !isPersonalSection(t)).reduce((a,t) => a + taskBaseXp(t), 0);
  const monthXp = S.tasks.filter(t => t.done && t.doneAt && (now - t.doneAt) <= 30*86400000 && !isPersonalSection(t)).reduce((a,t) => a + taskBaseXp(t), 0);
  const activeSkills = alive(S.skills).filter(s => !s.archived);
  const topSkills = [...activeSkills].sort((a,b) => num(b.xp) - num(a.xp)).slice(0, 6);
  const maxSkillXp = Math.max(1, ...topSkills.map(s => num(s.xp)));
  return {gxp, lv: info.lv, inLevel: info.inLevel, toNext: info.toNext, forLevel: info.forLevel, progress: info.progress, weekXp, monthXp, topSkills, maxSkillXp};
}

/* --- REGISTROS DE TRABALHO (resumos por tarefa/data) --- */
function workLogsForTask(taskId) {
  return (S.workLogs || []).filter(l => l.taskId === taskId).sort((a,b) => (b.ts || 0) - (a.ts || 0));
}
function saveWorkLog(taskId, text) {
  const today = iso(new Date());
  const trimmed = String(text || '').trim();
  if (!S.workLogs) S.workLogs = [];
  const idx = S.workLogs.findIndex(l => l.taskId === taskId && l.date === today);
  // Resumo vazio remove o registro do dia — nunca cria registro vazio acidental
  if (!trimmed) {
    if (idx >= 0) S.workLogs.splice(idx, 1);
    return null;
  }
  // Editar no mesmo dia atualiza o registro existente e PRESERVA os snapshots históricos
  if (idx >= 0) {
    const log = S.workLogs[idx];
    log.text = trimmed;
    log.ts = Date.now();
    return log;
  }
  const t = S.tasks.find(x => x.id === taskId);
  const proj = t && t.proj ? S.projects.find(p => p.id === t.proj) : null;
  const log = mkWorkLog({
    date: today,
    ts: Date.now(),
    taskId,
    taskTitle: t ? t.t : '',
    projId: t && t.proj ? t.proj : '',
    projName: proj ? proj.n : '',
    area: t ? t.area : '',
    text: trimmed
  });
  S.workLogs.push(log);
  return log;
}

/* --- RELATÓRIO SEMANAL --- */
function projectNameById(projId) {
  if (!projId) return '';
  const p = S.projects.find(x => x.id === projId);
  return p ? p.n : '';
}
function reportWeekRange() {
  const monday = weekStart(new Date());
  monday.setDate(monday.getDate() + (reportWeekOffset || 0) * 7);
  const sunday = new Date(monday);
  sunday.setDate(sunday.getDate() + 6);
  return {start: iso(monday), end: iso(sunday)};
}
function buildWeeklyReport(startDate, endDate) {
  const start = new Date(startDate + 'T00:00:00');
  const end = new Date(endDate + 'T23:59:59.999');
  const done = S.tasks.filter(t => t.done && t.doneAt && t.doneAt >= start.getTime() && t.doneAt <= end.getTime());
  const unknownTasks = S.tasks.filter(t => t.done && !t.doneAt);

  const logsByTask = {};
  (S.workLogs || []).forEach(l => { if (l.taskId) (logsByTask[l.taskId] = logsByTask[l.taskId] || []).push(l); });
  const summaryFor = t => {
    const logs = (logsByTask[t.id] || []).sort((a,b) => (b.ts || 0) - (a.ts || 0));
    const inWeek = logs.filter(l => l.date >= startDate && l.date <= endDate);
    return (inWeek.length ? inWeek[0] : logs[0]) || null;
  };

  const items = done.map(t => {
    const summary = summaryFor(t);
    const projName = t.proj ? (projectNameById(t.proj) || (summary && summary.projName) || '') : '';
    return {
      kind: 'task', title: t.t, summary: summary ? summary.text : '',
      summaryDate: summary ? summary.date : '',
      projId: t.proj || '', projName, area: t.area || '', timeMinutes: taskMinutes(t)
    };
  });

  // Registros preservados de tarefas removidas (snapshots), dentro da semana
  const taskIds = new Set(S.tasks.map(t => t.id));
  const orphans = (S.workLogs || []).filter(l => {
    if (!l.taskId || taskIds.has(l.taskId)) return false;
    const d = l.date || iso(new Date(l.ts || 0));
    return d >= startDate && d <= endDate;
  });
  orphans.forEach(l => items.push({
    kind: 'log', title: l.taskTitle || '(tarefa removida)', summary: l.text || '',
    summaryDate: l.date || iso(new Date(l.ts || 0)), projId: l.projId || '', projName: l.projName || projectNameById(l.projId), area: l.area || '', timeMinutes: null
  }));

  const byProject = {}, byArea = {};
  items.forEach(it => {
    if (it.projId || it.projName) {
      const key = it.projId || ('snapshot:' + it.projName);
      if (!byProject[key]) byProject[key] = {projId: it.projId || '', name: it.projName || projectNameById(it.projId) || '(sem nome)', items: []};
      byProject[key].items.push(it);
    } else {
      const area = it.area || '—';
      if (!byArea[area]) byArea[area] = {area, label: areaLabel(area), items: []};
      byArea[area].items.push(it);
    }
  });
  const projects = Object.values(byProject).sort((a,b) => a.name.localeCompare(b.name));
  const areas = Object.values(byArea).sort((a,b) => a.label.localeCompare(b.label));

  const doneTasks = items.filter(it => it.kind === 'task');
  const timeMinutes = doneTasks.reduce((a,it) => a + (it.timeMinutes || 0), 0);
  const withTime = doneTasks.filter(it => (it.timeMinutes || 0) > 0).length;
  const withoutTime = doneTasks.length - withTime;
  // Concluídas sem data registrada: listadas à parte, nunca atribuídas a uma semana
  const unknown = unknownTasks.map(t => ({id: t.id, kind: 'task', title: t.t, summary: (summaryFor(t) || {}).text || '', area: t.area || '', timeMinutes: taskMinutes(t)}));

  return {startDate, endDate, projects, areas, unknown, metrics: {done: doneTasks.length, timeMinutes, withTime, withoutTime, orphanCount: orphans.length, unknownCount: unknown.length}};
}
function weeklyReportMarkdown(r) {
  const L = [];
  const range = r.startDate.split('-').reverse().join('/') + ' a ' + r.endDate.split('-').reverse().join('/');
  L.push('# Relatório semanal · ' + range);
  L.push('');
  const line = it => {
    const time = it.timeMinutes != null ? ' · ' + fmtMin(it.timeMinutes) : '';
    const summary = it.summary ? ' — ' + it.summary : ' — _Sem resumo registrado._';
    return '- **' + it.title + '**' + time + summary;
  };
  if (r.projects.length) {
    L.push('## Resumo por projeto');
    L.push('');
    r.projects.forEach(g => {
      L.push('### ' + g.name);
      L.push('');
      g.items.forEach(it => L.push(line(it)));
      L.push('');
    });
  }
  if (r.areas.length) {
    L.push('## Atividades avulsas por área');
    L.push('');
    r.areas.forEach(g => {
      L.push('### ' + g.label);
      L.push('');
      g.items.forEach(it => L.push(line(it)));
      L.push('');
    });
  }
  if (r.unknown && r.unknown.length) {
    L.push('## Concluídas sem data registrada');
    L.push('');
    L.push('_(Concluídas antes de o app registrar a data; não atribuídas a uma semana.)_');
    L.push('');
    r.unknown.forEach(it => L.push(line(it)));
    L.push('');
  }
  L.push('## Métricas do período');
  L.push('');
  L.push('- Tarefas concluídas: ' + r.metrics.done);
  L.push('- Tempo registrado: ' + fmtMin(r.metrics.timeMinutes));
  if (r.metrics.withoutTime) L.push('- ' + r.metrics.withoutTime + ' tarefa(s) concluída(s) sem tempo registrado.');
  if (r.metrics.orphanCount) L.push('- ' + r.metrics.orphanCount + ' registro(s) de tarefas removidas (preservados).');
  if (r.metrics.unknownCount) L.push('- ' + r.metrics.unknownCount + ' tarefa(s) concluída(s) sem data registrada (fora do período).');
  L.push('');
  return L.join('\n');
}

/* =========================================================
   METAS CIENTÍFICAS (v198)
   Locke & Latham (especificidade + prazo), WOOP / Gollwitzer
   (resultado + obstáculo + plano Se–Então), indicadores de
   entrada (semanais), marcos/submetas e aportes de compra.
   ========================================================= */
function goalEffectiveYear(g) {
  if (!g) return null;
  if (g.year && isFinite(Number(g.year))) return Math.round(Number(g.year));
  if (g.due && isIsoDate(g.due)) return Number(g.due.slice(0, 4));
  return null;
}
function goalCurrentWeekIso(refDate) {
  const d = refDate instanceof Date ? refDate : new Date();
  return iso(weekStart(d));
}
function goalWeekLeadCount(g, weekIso) {
  if (!g) return 0;
  const w = weekIso || goalCurrentWeekIso();
  return (g.leadLogs || []).reduce((sum, l) => {
    if (!l) return sum;
    const lw = l.week || (l.date && isIsoDate(l.date) ? iso(weekStart(parseIsoLocal(l.date))) : '');
    return lw === w ? sum + Math.max(1, Math.round(num(l.count) || 1)) : sum;
  }, 0);
}
function goalWeeklyConsistency(g, weeks) {
  const n = Math.max(1, Math.min(12, Math.round(weeks || 6)));
  const target = Math.max(1, Math.round(num(g && g.leadPerWeek) || 1));
  const curMon = weekStart(new Date());
  const series = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(curMon);
    d.setDate(d.getDate() - i * 7);
    const w = iso(d);
    const count = goalWeekLeadCount(g, w);
    series.push({week: w, count, target, hit: count >= target, isCurrent: i === 0});
  }
  let streak = 0;
  for (let i = series.length - 1; i >= 0; i--) {
    if (series[i].hit) streak++;
    else if (i === series.length - 1) continue;
    else break;
  }
  const hitCount = series.filter(s => s.hit).length;
  return {series, streak, hitCount, total: series.length, target};
}
function goalProgress(g, refDate) {
  if (!g) return {pct: 0, mode: 'manual', label: '0%', sublabel: '', remaining: 0, monthlyPace: 0, milestonesDone: 0, milestonesTotal: 0};
  const ms = Array.isArray(g.milestones) ? g.milestones : [];
  const msDone = ms.filter(m => m && m.d).length;
  const msTotal = ms.length;
  const now = refDate instanceof Date ? refDate : new Date();
  const monthsLeft = (g.due && isIsoDate(g.due)) ? Math.max(1, Math.ceil(daysBetween(iso(now), g.due) / 30)) : 0;

  if (g.status === 'done') {
    if (g.kind === 'purchase' && num(g.targetVal) > 0) {
      return {pct: 100, mode: 'purchase', label: fmtMoney(Math.max(num(g.currentVal), num(g.targetVal)), g.currency || 'BRL'), sublabel: 'Meta concluída', remaining: 0, monthlyPace: 0, milestonesDone: msDone, milestonesTotal: msTotal};
    }
    return {pct: 100, mode: g.kind || 'manual', label: '100%', sublabel: 'Meta concluída', remaining: 0, monthlyPace: 0, milestonesDone: msDone, milestonesTotal: msTotal};
  }

  if (g.kind === 'purchase' && num(g.targetVal) > 0) {
    const target = num(g.targetVal);
    const cur = Math.max(0, num(g.currentVal));
    const pct = Math.max(0, Math.min(100, Math.round((cur / target) * 100)));
    const remaining = Math.max(0, target - cur);
    const monthlyPace = (remaining > 0 && monthsLeft > 0) ? Math.ceil(remaining / monthsLeft) : 0;
    const cSym = g.currency || 'BRL';
    const sublabel = remaining <= 0
      ? 'Valor atingido!'
      : (monthlyPace > 0 ? `Faltam ${fmtMoney(remaining, cSym)} · ${fmtMoney(monthlyPace, cSym)}/mês` : `Faltam ${fmtMoney(remaining, cSym)}`);
    return {pct, mode: 'purchase', label: `${fmtMoney(cur, cSym)} / ${fmtMoney(target, cSym)}`, sublabel, remaining, monthlyPace, milestonesDone: msDone, milestonesTotal: msTotal};
  }

  if (g.kind === 'numeric' && num(g.targetVal) > 0) {
    const target = num(g.targetVal);
    const cur = Math.max(0, num(g.currentVal));
    const pct = Math.max(0, Math.min(100, Math.round((cur / target) * 100)));
    const remaining = Math.max(0, target - cur);
    const u = g.unit ? ' ' + g.unit : '';
    const sublabel = remaining <= 0 ? 'Alvo atingido!' : `Faltam ${remaining}${u}`;
    return {pct, mode: 'numeric', label: `${cur} / ${target}${u}`, sublabel, remaining, monthlyPace: 0, milestonesDone: msDone, milestonesTotal: msTotal};
  }

  if (g.kind === 'habit') {
    const target = Math.max(1, Math.round(num(g.leadPerWeek) || 1));
    const cur = goalWeekLeadCount(g, goalCurrentWeekIso(now));
    const pct = Math.max(0, Math.min(100, Math.round((cur / target) * 100)));
    const cons = goalWeeklyConsistency(g, 6);
    const sublabel = `${cons.hitCount}/${cons.total} sem. na meta` + (cons.streak >= 2 ? ` · ${cons.streak} sem. seguidas` : '');
    return {pct, mode: 'habit', label: `${cur}/${target} esta semana`, sublabel, remaining: Math.max(0, target - cur), monthlyPace: 0, milestonesDone: msDone, milestonesTotal: msTotal};
  }

  if (msTotal > 0) {
    const pct = Math.max(0, Math.min(100, Math.round((msDone / msTotal) * 100)));
    return {pct, mode: 'milestones', label: `${msDone}/${msTotal} marcos`, sublabel: msDone === msTotal ? 'Todos os marcos feitos' : `${msTotal - msDone} marco${msTotal - msDone === 1 ? '' : 's'} restante${msTotal - msDone === 1 ? '' : 's'}`, remaining: msTotal - msDone, monthlyPace: 0, milestonesDone: msDone, milestonesTotal: msTotal};
  }

  const p = Math.max(0, Math.min(100, Math.round(num(g.p))));
  return {pct: p, mode: 'manual', label: `${p}%`, sublabel: 'Progresso manual', remaining: Math.max(0, 100 - p), monthlyPace: 0, milestonesDone: 0, milestonesTotal: 0};
}
function goalSyncProgressField(g) {
  if (!g) return 0;
  const info = goalProgress(g);
  g.p = Math.max(0, Math.min(100, Math.round(num(info.pct))));
  return g.p;
}
function goalClarity(g) {
  if (!g) return {score: 0, max: 5, items: []};
  const hasSpecific = (g.kind === 'purchase' || g.kind === 'numeric')
    ? num(g.targetVal) > 0
    : g.kind === 'habit'
      ? (num(g.leadPerWeek) > 0 && !!String(g.leadAction || '').trim())
      : ((Array.isArray(g.milestones) && g.milestones.length >= 1) || num(g.targetVal) > 0);
  const hasTime = !!(goalEffectiveYear(g) || (g.due && isIsoDate(g.due)));
  const hasOutcome = !!String(g.outcome || '').trim();
  const hasWoop = !!(String(g.obstacle || '').trim() && String(g.ifThen || '').trim());
  const hasAction = !!(
    (String(g.leadAction || '').trim() && num(g.leadPerWeek) > 0) ||
    (Array.isArray(g.projectIds) && g.projectIds.length > 0) ||
    (Array.isArray(g.taskIds) && g.taskIds.length > 0)
  );
  const items = [
    {key:'specific', ok:hasSpecific, label:'Específica e mensurável', tip:'Defina valor alvo, unidade, frequência ou ao menos 1 marco.'},
    {key:'time',     ok:hasTime,     label:'Prazo ou ano definido',   tip:'Escolha o ano (ex.: 2026 ou 2027) ou uma data limite.'},
    {key:'outcome',  ok:hasOutcome,  label:'Resultado desejado',      tip:'Escreva por que essa meta importa quando você conquistá-la (WOOP).'},
    {key:'woop',     ok:hasWoop,     label:'Plano Se–Então (WOOP)',   tip:'Nomeie o principal obstáculo e sua reação automática.'},
    {key:'action',   ok:hasAction,   label:'Ação semanal ou vínculo', tip:'Defina uma ação recorrente semanal ou ligue a um projeto/tarefa.'}
  ];
  return {score: items.filter(x => x.ok).length, max: 5, items};
}
function goalStaleDays(g, nowMs) {
  if (!g || g.status === 'done' || g.status === 'archived') return 0;
  const now = typeof nowMs === 'number' ? nowMs : Date.now();
  const checks = Array.isArray(g.checkIns) ? g.checkIns : [];
  const lastCheck = checks.reduce((mx, c) => Math.max(mx, num(c && c.at)), 0);
  const base = lastCheck || num(g.updatedAt) || num(g.createdAt) || now;
  return Math.max(0, Math.floor((now - base) / 86400000));
}
function goalPinnedCount() {
  if (!S || !Array.isArray(S.goals)) return 0;
  return alive(S.goals).filter(g => g.pinned && g.status !== 'done' && g.status !== 'archived').length;
}
function goalCreateLinkedTask(g, opts) {
  if (!g || typeof mkTask !== 'function') return null;
  opts = opts || {};
  const title = String(opts.title || g.leadAction || g.t || '').trim();
  if (!title) return null;
  const queue = !!opts.queue;
  const dayIdx = queue ? null : (opts.day != null ? +opts.day : todayI());
  const projId = (Array.isArray(g.projectIds) && g.projectIds.length) ? g.projectIds[0] : '';
  const area = g.area || 'Carreira';
  const sched = queue ? '' : (typeof isoForWeekday === 'function' ? isoForWeekday(dayIdx, typeof viewRefDate === 'function' ? viewRefDate() : undefined) : iso(new Date()));
  const task = mkTask(title, {
    area,
    proj: projId,
    skills: (Array.isArray(g.skillIds) && g.skillIds.length) ? [g.skillIds[0]] : [],
    day: dayIdx,
    scheduled_date: sched,
    pr: opts.pr != null ? +opts.pr : 1,
    section: area === 'Pessoal' ? 'personal' : 'work'
  });
  S.tasks.push(task);
  g.taskIds = Array.isArray(g.taskIds) ? g.taskIds : [];
  if (!g.taskIds.includes(task.id)) { g.taskIds.push(task.id); g.linksAt = Date.now(); }
  touch(g);
  return task;
}
/* v203 — vínculo tarefa ↔ meta e check-in automático com horas da tarefa */
function taskGoals(taskId) {
  if (!taskId || typeof S === 'undefined' || !S || !Array.isArray(S.goals)) return [];
  return alive(S.goals).filter(g => Array.isArray(g.taskIds) && g.taskIds.includes(taskId));
}
function taskMinutesForGoal(t) {
  if (!t) return 0;
  const mins = (typeof liveTaskMinutes === 'function') ? liveTaskMinutes(t) : num(t.spent);
  return Math.max(0, Math.round(Number(mins) || 0));
}
function fmtHoursMin(mins) {
  const m = Math.max(0, Math.round(Number(mins) || 0));
  if (!m) return '0min';
  const h = Math.floor(m / 60), r = m % 60;
  if (h && r) return h + 'h ' + r + 'min';
  if (h) return h + 'h';
  return r + 'min';
}
function setTaskGoalLink(taskId, goalId, linked) {
  if (!taskId || !goalId || typeof S === 'undefined' || !S || !Array.isArray(S.goals)) return false;
  const g = S.goals.find(x => x && x.id === goalId && !x.deletedAt);
  if (!g) return false;
  g.taskIds = Array.isArray(g.taskIds) ? g.taskIds : [];
  const has = g.taskIds.includes(taskId);
  if (linked && !has) {
    g.taskIds.push(taskId);
    g.linksAt = Date.now();
    touch(g);
    return true;
  }
  if (!linked && has) {
    g.taskIds = g.taskIds.filter(x => x !== taskId);
    g.linksAt = Date.now();
    touch(g);
    return true;
  }
  return false;
}
function recordGoalTaskCheckIn(t, opts) {
  if (!t || !t.id) return [];
  const goals = taskGoals(t.id);
  if (!goals.length) return [];
  const now = Number(opts && opts.at) || Number(t.doneAt) || Date.now();
  const mins = taskMinutesForGoal(t);
  const doneRef = Number(t.doneAt) || now;
  const touched = [];
  goals.forEach(g => {
    if (!g || g.status === 'archived') return;
    g.checkIns = Array.isArray(g.checkIns) ? g.checkIns : [];
    // Evita duplicar check-in da mesma conclusão (ex.: duplo clique rápido).
    const dup = g.checkIns.some(c => c && c.source === 'task' && c.taskId === t.id && Math.abs(Number(c.at) - doneRef) < 2000);
    if (dup) return;
    if (typeof goalSyncProgressField === 'function') goalSyncProgressField(g);
    g.checkIns.push({
      id: uid(),
      at: now,
      confidence: g.confidence || 'on_track',
      note: 'Tarefa concluída: ' + (t.t || '(sem título)'),
      p: g.p,
      source: 'task',
      taskId: t.id,
      taskTitle: t.t || '',
      minutes: mins
    });
    touch(g);
    touched.push(g);
  });
  return touched;
}
/* =========================================================
   RELATÓRIO DE METAS EM MARKDOWN (v200)
   Exporta metas ativas, concluídas (ou todas) com submetas,
   marcos, WOOP, indicadores semanais, aportes, check-ins e
   vínculos — pronto para acompanhamento por uma IA.
   ========================================================= */
function goalsReportStatusMeta(id) {
  return ({active:{n:'Ativa'}, paused:{n:'Pausada'}, done:{n:'Concluída'}, archived:{n:'Arquivada'}})[id] || {n:'Ativa'};
}
function goalsReportClean(v) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
}
function goalsReportDate(isoStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoStr || ''));
  return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
}
function goalsReportDateTime(ms) {
  const n = Number(ms);
  if (!n) return '';
  const d = new Date(n);
  const p = x => String(x).padStart(2, '0');
  return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
function goalsReportMoney(v, cur) {
  const sym = (typeof CURRENCIES !== 'undefined' && CURRENCIES[cur]) ? CURRENCIES[cur].sym : (cur || 'R$');
  const n = Number(v) || 0;
  const cents = Math.abs(n - Math.round(n)) > 0.004;
  return sym + ' ' + n.toLocaleString('pt-BR', {minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2});
}
function goalsReportKindMeta(id) {
  return (typeof GOAL_KINDS !== 'undefined' ? GOAL_KINDS : []).find(x => x.id === id) || {n: id || 'Marco', short: id || 'Marco'};
}
function goalsReportHorizonMeta(id) {
  return (typeof GOAL_HORIZONS !== 'undefined' ? GOAL_HORIZONS : []).find(x => x.id === id) || {n: id || 'Anual', short: id || 'Anual'};
}
function goalsReportConfMeta(id) {
  return (typeof GOAL_CONFIDENCE !== 'undefined' ? GOAL_CONFIDENCE : []).find(x => x.id === id) || {n: id || 'No trilho'};
}
function goalsReportScopeGoals(scope) {
  const all = alive((typeof S !== 'undefined' && S && S.goals) || []).map(g => normalizeGoal(g)).filter(Boolean);
  const sc = (scope === 'done' || scope === 'all') ? scope : 'active';
  if (sc === 'active') return all.filter(g => g.status === 'active' || g.status === 'paused');
  if (sc === 'done') return all.filter(g => g.status === 'done');
  return all;
}
function goalsReportFilename(scope, refNow) {
  const sc = (scope === 'done' || scope === 'all') ? scope : 'active';
  const d = iso(new Date(Number(refNow) || Date.now()));
  return 'atelier-metas-' + (sc === 'active' ? 'ativas' : sc === 'done' ? 'concluidas' : 'todas') + '-' + d + '.md';
}
function goalsReportMarkdown(scope, refNow) {
  const nowMs = Number(refNow) || Date.now();
  const now = new Date(nowMs);
  const todayIso = iso(now);
  const sc = (scope === 'done' || scope === 'all') ? scope : 'active';
  const scopeLabel = sc === 'active' ? 'Metas ativas' : sc === 'done' ? 'Metas concluídas' : 'Todas as metas';
  const goals = goalsReportScopeGoals(sc);
  const allAliveGoals = alive((typeof S !== 'undefined' && S && S.goals) || []).map(g => normalizeGoal(g)).filter(Boolean);
  const L = [];
  const byId = {}, projMap = {}, skillMap = {}, taskMap = {}, allKidsMap = {};
  goals.forEach(g => { byId[g.id] = g; });
  allAliveGoals.forEach(g => { if (g.parentId && g.parentId !== g.id) (allKidsMap[g.parentId] = allKidsMap[g.parentId] || []).push(g); });
  alive((typeof S !== 'undefined' && S && S.projects) || []).forEach(p => { projMap[p.id] = p; });
  alive((typeof S !== 'undefined' && S && S.skills) || []).forEach(s => { skillMap[s.id] = s; });
  alive((typeof S !== 'undefined' && S && S.tasks) || []).forEach(t => { taskMap[t.id] = t; });

  const pad = x => String(x).padStart(2, '0');
  L.push('# Relatório de metas — Ateliê');
  L.push('');
  L.push('> Gerado em ' + pad(now.getDate()) + '/' + pad(now.getMonth() + 1) + '/' + now.getFullYear() + ' às ' + pad(now.getHours()) + ':' + pad(now.getMinutes()) + ' · Escopo: **' + scopeLabel + '** · ' + goals.length + ' meta' + (goals.length === 1 ? '' : 's'));
  L.push('> Documento em Markdown para uma IA acompanhar suas metas. Cada meta traz ID, status, progresso, clareza científica, WOOP, marcos, submetas, indicador semanal, aportes, check-ins e vínculos.');
  L.push('');
  if (!goals.length) {
    L.push('Nenhuma meta neste escopo.');
    L.push('');
    return L.join('\n');
  }

  /* ---- Resumo ---- */
  const countByStatus = {active:0, paused:0, done:0, archived:0};
  goals.forEach(g => { countByStatus[g.status] = (countByStatus[g.status] || 0) + 1; });
  const working = goals.filter(g => g.status === 'active' || g.status === 'paused');
  const onTrack = working.filter(g => g.confidence === 'on_track').length;
  const attn = working.filter(g => g.confidence === 'risk').length;
  const stuck = working.filter(g => g.confidence === 'off').length;
  const clarityScores = goals.map(g => goalClarity(g).score);
  const avgClarity = clarityScores.reduce((a, b) => a + b, 0) / clarityScores.length;
  const allMs = goals.reduce((arr, g) => arr.concat(g.milestones || []), []);
  const msDone = allMs.filter(m => m && m.d).length;
  let leadDone = 0, leadTarget = 0, checkInCount = 0;
  working.forEach(g => {
    if (String(g.leadAction || '').trim() || Math.round(num(g.leadPerWeek) || 0) > 0) {
      leadDone += goalWeekLeadCount(g);
      leadTarget += Math.max(0, Math.round(num(g.leadPerWeek) || 0));
    }
  });
  goals.forEach(g => { checkInCount += (g.checkIns || []).length; });
  const contribByCur = {};
  goals.forEach(g => {
    (g.contributions || []).forEach(c => {
      const cur = g.currency || 'BRL';
      contribByCur[cur] = (contribByCur[cur] || 0) + num(c.amount);
    });
  });
  const kindCounts = {}, yearCounts = {};
  goals.forEach(g => {
    const kn = goalsReportKindMeta(g.kind).n;
    kindCounts[kn] = (kindCounts[kn] || 0) + 1;
    const yk = goalEffectiveYear(g) ? String(goalEffectiveYear(g)) : 'Sem ano';
    yearCounts[yk] = (yearCounts[yk] || 0) + 1;
  });
  const fmtCounts = obj => Object.keys(obj).map(k => k + ': ' + obj[k]).join(' · ');
  const statusBits = [];
  if (countByStatus.active) statusBits.push(countByStatus.active + ' ativa' + (countByStatus.active === 1 ? '' : 's'));
  if (countByStatus.paused) statusBits.push(countByStatus.paused + ' pausada' + (countByStatus.paused === 1 ? '' : 's'));
  if (countByStatus.done) statusBits.push(countByStatus.done + ' concluída' + (countByStatus.done === 1 ? '' : 's'));
  if (countByStatus.archived) statusBits.push(countByStatus.archived + ' arquivada' + (countByStatus.archived === 1 ? '' : 's'));

  const attention = [];
  working.forEach(g => {
    const reasons = [];
    if (g.confidence && g.confidence !== 'on_track') reasons.push('confiança: ' + goalsReportConfMeta(g.confidence).n);
    const stale = goalStaleDays(g, nowMs);
    if (stale >= 14) reasons.push(stale + ' dias sem check-in');
    if (g.due && isIsoDate(g.due)) {
      const dd = Math.round((new Date(g.due + 'T00:00:00') - new Date(todayIso + 'T00:00:00')) / 86400000);
      if (dd < 0) reasons.push('prazo vencido há ' + (-dd) + ' dia' + (-dd === 1 ? '' : 's'));
    }
    if (reasons.length) attention.push({g, reasons});
  });
  const pinned = working.filter(g => g.pinned);

  L.push('## Resumo');
  L.push('');
  L.push('- **Metas no recorte:** ' + goals.length + (statusBits.length ? ' (' + statusBits.join(' · ') + ')' : ''));
  L.push('- **Por tipo:** ' + fmtCounts(kindCounts));
  L.push('- **Por ano:** ' + fmtCounts(yearCounts));
  if (working.length) L.push('- **Confiança (metas em andamento):** ' + onTrack + ' no trilho · ' + attn + ' em atenção · ' + stuck + ' travada' + (stuck === 1 ? '' : 's'));
  L.push('- **Clareza científica média:** ' + avgClarity.toFixed(1).replace('.', ',') + '/5');
  if (allMs.length) L.push('- **Marcos:** ' + msDone + '/' + allMs.length + ' concluídos (' + Math.round((msDone / allMs.length) * 100) + '%)');
  if (leadTarget > 0) L.push('- **Ação semanal (semana atual):** ' + leadDone + '/' + leadTarget + ' execuções registradas');
  let totalLinkedTaskMins = 0;
  const countedTaskIds = new Set();
  goals.forEach(g => {
    (g.taskIds || []).forEach(tid => {
      if (countedTaskIds.has(tid)) return;
      const t = taskMap[tid];
      if (!t) return;
      countedTaskIds.add(tid);
      totalLinkedTaskMins += taskMinutesForGoal(t);
    });
  });
  if (totalLinkedTaskMins > 0) L.push('- **Tempo em tarefas vinculadas:** ' + fmtHoursMin(totalLinkedTaskMins));
  const curKeys = Object.keys(contribByCur);
  if (curKeys.length) L.push('- **Aportes registrados:** ' + curKeys.map(cur => goalsReportMoney(contribByCur[cur], cur) + ' (' + cur + ')').join(' · '));
  if (checkInCount) L.push('- **Check-ins registrados:** ' + checkInCount);
  L.push('- **Foco do ciclo:** ' + (pinned.length ? pinned.map(g => goalsReportClean(g.t) + ' (`' + g.id + '`)').join(' · ') : '—'));
  L.push('- **Precisam de atenção:** ' + (attention.length ? attention.map(a => goalsReportClean(a.g.t) + ' (`' + a.g.id + '`) — ' + a.reasons.join('; ')).join(' · ') : 'nenhuma meta em risco no momento'));
  L.push('');
  L.push('## Como usar com uma IA');
  L.push('');
  L.push('- Peça o acompanhamento por meta usando o **ID** entre crases como referência (ex.: "atualize a meta `' + goals[0].id + '`").');
  L.push('- A IA deve propor no máximo 1 próximo passo concreto por meta, respeitando o plano Se–Então e a ação semanal.');
  L.push('- Datas estão em dd/mm/aaaa; valores estão na moeda indicada em cada meta.');
  L.push('');

  /* ---- Renderização de uma meta + submetas ---- */
  const renderGoal = (g, depth, seen) => {
    if (!g || seen.has(g.id)) return;
    seen.add(g.id);
    const h = '#'.repeat(Math.max(1, Math.min(6, depth)));
    const km = goalsReportKindMeta(g.kind);
    const hm = goalsReportHorizonMeta(g.horizon);
    const cm = goalsReportConfMeta(g.confidence);
    const prog = goalProgress(g, now);
    const clar = goalClarity(g);
    const yr = goalEffectiveYear(g);
    const missing = clar.items.filter(x => !x.ok).map(x => x.label);
    const children = childrenMap[g.id] || [];
    const allKids = allKidsMap[g.id] || children;

    L.push(h + ' ' + (goalsReportClean(g.t) || '(Sem título)'));
    L.push('');
    L.push('- **ID:** `' + g.id + '` · **Status:** ' + goalsReportStatusMeta(g.status).n + ' · **Tipo:** ' + km.n + ' · **Horizonte:** ' + hm.n + ' · **Ano:** ' + (yr || 'sem ano') + ' · **Área:** ' + (g.area ? areaLabel(g.area) : '—'));
    const isFocus = g.pinned && g.status !== 'done' && g.status !== 'archived';
    L.push('- **Foco do ciclo:** ' + (isFocus ? 'sim' : 'não') + ' · **Confiança:** ' + cm.n + ' · **Clareza científica:** ' + clar.score + '/5' + (missing.length ? ' (faltando: ' + missing.join(', ') + ')' : ' (completa)'));
    if (g.due && isIsoDate(g.due)) {
      let dueTxt = goalsReportDate(g.due);
      if (g.status === 'active' || g.status === 'paused') {
        const dd = Math.round((new Date(g.due + 'T00:00:00') - new Date(todayIso + 'T00:00:00')) / 86400000);
        if (dd < 0) dueTxt += ' (vencido há ' + (-dd) + ' dia' + (-dd === 1 ? '' : 's') + ')';
        else if (dd === 0) dueTxt += ' (vence hoje)';
        else dueTxt += ' (faltam ' + dd + ' dia' + (dd === 1 ? '' : 's') + ')';
      }
      L.push('- **Prazo:** ' + dueTxt);
    } else {
      L.push('- **Prazo:** sem data exata' + (yr ? ' (ano alvo ' + yr + ')' : ''));
    }
    L.push('- **Progresso:** ' + prog.pct + '% — ' + prog.label + (prog.sublabel ? ' · ' + prog.sublabel : ''));

    if (g.kind === 'purchase') {
      L.push('- **Valor alvo:** ' + goalsReportMoney(g.targetVal, g.currency) + ' · **Já guardado:** ' + goalsReportMoney(g.currentVal, g.currency) + ' · **Moeda:** ' + (g.currency || 'BRL') + (g.url && /^https?:\/\//i.test(g.url) ? ' · **Link:** ' + g.url : ''));
    } else if (g.kind === 'numeric') {
      L.push('- **Valor alvo:** ' + (num(g.targetVal) || 0) + (g.unit ? ' ' + g.unit : '') + ' · **Valor atual:** ' + (num(g.currentVal) || 0) + (g.unit ? ' ' + g.unit : ''));
    }

    const perWeek = Math.round(num(g.leadPerWeek) || 0);
    if (String(g.leadAction || '').trim() || perWeek > 0) {
      const cur = goalWeekLeadCount(g, goalCurrentWeekIso(now));
      const cons = goalWeeklyConsistency(g, 6);
      L.push('- **Ação semanal (indicador de entrada):** ' + (goalsReportClean(g.leadAction) || '—') + ' · **Meta:** ' + perWeek + 'x/semana · **Esta semana:** ' + cur + '/' + Math.max(1, perWeek) + ' · **Consistência (6 semanas):** ' + cons.hitCount + '/' + cons.total + ' · **Sequência:** ' + cons.streak + ' semana' + (cons.streak === 1 ? '' : 's'));
    }
    if (goalsReportClean(g.outcome)) L.push('- **Resultado desejado (WOOP):** ' + goalsReportClean(g.outcome));
    if (goalsReportClean(g.obstacle)) L.push('- **Principal obstáculo (WOOP):** ' + goalsReportClean(g.obstacle));
    if (goalsReportClean(g.ifThen)) L.push('- **Plano Se–Então (WOOP):** ' + goalsReportClean(g.ifThen));

    /* Vínculos */
    const parent = g.parentId ? byId[g.parentId] : null;
    const linkedProjs = (g.projectIds || []).map(id => projMap[id]).filter(Boolean);
    const linkedSkills = (g.skillIds || []).map(id => skillMap[id]).filter(Boolean);
    const linkedTaskIds = g.taskIds || [];
    const linkedTaskObjs = linkedTaskIds.map(id => taskMap[id]).filter(Boolean);
    const linkedTasksDone = linkedTaskObjs.filter(t => t.done).length;
    const linkLines = [];
    if (parent) linkLines.push('- Meta maior: ' + goalsReportClean(parent.t) + ' (`' + parent.id + '`)');
    if (linkedProjs.length) linkLines.push('- Projetos: ' + linkedProjs.map(p => goalsReportClean(p.n) + ' (`' + p.id + '`)').join(', '));
    if (linkedSkills.length) linkLines.push('- Habilidades: ' + linkedSkills.map(s => goalsReportClean(s.n) + ' (`' + s.id + '`)').join(', '));
    if (linkedTaskIds.length) linkLines.push('- Tarefas vinculadas: ' + linkedTasksDone + '/' + linkedTaskIds.length + ' ' + (linkedTaskIds.length === 1 ? 'concluída' : 'concluídas'));
    if (linkLines.length) {
      L.push('');
      L.push('**Vínculos**');
      L.push('');
      linkLines.forEach(x => L.push(x));
    }
    if (linkedTaskIds.length) {
      let gTaskMins = 0;
      linkedTaskIds.forEach(tid => { const tk = taskMap[tid]; if (tk) gTaskMins += taskMinutesForGoal(tk); });
      L.push('');
      L.push('**Tarefas vinculadas' + (gTaskMins > 0 ? ' (total: ' + fmtHoursMin(gTaskMins) + ')' : '') + '**');
      L.push('');
      linkedTaskIds.forEach(tid => {
        const t = taskMap[tid];
        if (!t) { L.push('- [ ] `' + tid + '` — tarefa não encontrada'); return; }
        const tm = taskMinutesForGoal(t);
        let line = '- [' + (t.done ? 'x' : ' ') + '] ' + (goalsReportClean(t.t) || '(sem título)') + ' (`' + tid + '`)';
        const bits = [];
        if (t.done && t.doneAt) bits.push('concluída em ' + goalsReportDateTime(t.doneAt));
        if (tm > 0) bits.push(fmtHoursMin(tm));
        if (bits.length) line += ' — ' + bits.join(' · ');
        L.push(line);
      });
    }

    if (allKids.length) {
      L.push('');
      L.push('**Submetas (' + allKids.length + ')**');
      L.push('');
      allKids.forEach(c => {
        L.push('- ' + (goalsReportClean(c.t) || '(Sem título)') + ' (`' + c.id + '`) — ' + goalsReportStatusMeta(c.status).n + ' · ' + goalProgress(c, now).pct + '%' + (children.indexOf(c) < 0 ? ' · fora do escopo deste relatório' : ''));
      });
    }

    /* Marcos */
    const msSorted = (g.milestones || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
    if (msSorted.length) {
      const msDoneG = msSorted.filter(m => m.d).length;
      L.push('');
      L.push('**Marcos (' + msDoneG + '/' + msSorted.length + ')**');
      L.push('');
      msSorted.forEach(m => {
        let line = '- [' + (m.d ? 'x' : ' ') + '] ' + (goalsReportClean(m.t) || '(sem descrição)');
        const bits = [];
        if (m.d && m.doneAt) bits.push('concluído em ' + goalsReportDateTime(m.doneAt));
        if (m.due && isIsoDate(m.due)) bits.push('prazo ' + goalsReportDate(m.due));
        if (bits.length) line += ' — ' + bits.join(' · ');
        L.push(line);
      });
    }

    /* Aportes */
    const contribs = (g.contributions || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    if (contribs.length) {
      const totalC = contribs.reduce((a, c) => a + num(c.amount), 0);
      L.push('');
      L.push('**Aportes (' + contribs.length + ' · total ' + goalsReportMoney(totalC, g.currency) + ')**');
      L.push('');
      const shown = contribs.slice(0, 50);
      shown.forEach(c => {
        L.push('- ' + goalsReportDate(c.date) + ' · ' + goalsReportMoney(c.amount, g.currency) + (goalsReportClean(c.note) ? ' · ' + goalsReportClean(c.note) : ''));
      });
      if (contribs.length > shown.length) L.push('- _… e mais ' + (contribs.length - shown.length) + ' aporte(s) anterior(es) não listado(s) (total ' + goalsReportMoney(totalC, g.currency) + ')._');
    }

    /* Consistência semanal (hábitos / indicador semanal) */
    if (g.kind === 'habit' || perWeek > 0) {
      const cons = goalWeeklyConsistency(g, 6);
      L.push('');
      L.push('**Consistência das últimas 6 semanas (meta ' + Math.max(1, cons.target) + 'x/semana)**');
      L.push('');
      cons.series.forEach(s => {
        L.push('- Semana de ' + goalsReportDate(s.week) + (s.isCurrent ? ' (atual)' : '') + ': ' + s.count + '/' + s.target + (s.hit ? ' ✓' : ''));
      });
    }

    /* Registros da ação semanal */
    const logs = (g.leadLogs || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    if (logs.length) {
      const weeks = {};
      logs.forEach(l => {
        const w = l.week || (l.date && isIsoDate(l.date) ? iso(weekStart(parseIsoLocal(l.date))) : 'sem-semana');
        (weeks[w] = weeks[w] || []).push(l);
      });
      const wkeys = Object.keys(weeks).sort((a, b) => b.localeCompare(a));
      L.push('');
      L.push('**Registros da ação semanal (' + logs.length + ' em ' + wkeys.length + ' semana' + (wkeys.length === 1 ? '' : 's') + ')**');
      L.push('');
      const shownW = wkeys.slice(0, 30);
      shownW.forEach(w => {
        const arr = weeks[w];
        const cnt = arr.reduce((a, l) => a + Math.max(1, Math.round(num(l.count) || 1)), 0);
        const dates = arr.map(l => goalsReportDate(l.date)).filter(Boolean).join(', ');
        const notes = arr.map(l => goalsReportClean(l.note)).filter(Boolean).join('; ');
        L.push('- Semana de ' + goalsReportDate(w) + ': ' + cnt + (dates ? ' · ' + dates : '') + (notes ? ' · ' + notes : ''));
      });
      if (wkeys.length > shownW.length) L.push('- _… e mais ' + (wkeys.length - shownW.length) + ' semana(s) anterior(es)._');
    }

    /* Check-ins */
    const cis = (g.checkIns || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0));
    if (cis.length) {
      L.push('');
      L.push('**Check-ins (' + cis.length + ')**');
      L.push('');
      const shownC = cis.slice(0, 30);
      shownC.forEach(c => {
        const liveMins = (c && c.taskId && taskMap[c.taskId]) ? taskMinutesForGoal(taskMap[c.taskId]) : Math.max(0, Math.round(num(c && c.minutes) || 0));
        let line = '- ' + (goalsReportDateTime(c.at) || '—') + ' · ' + goalsReportConfMeta(c.confidence).n + ' · ' + (c.p != null ? c.p + '%' : '—');
        if (liveMins > 0) line += ' · ' + fmtHoursMin(liveMins);
        if (goalsReportClean(c.note)) line += ' · ' + goalsReportClean(c.note);
        L.push(line);
      });
      if (cis.length > shownC.length) L.push('- _… e mais ' + (cis.length - shownC.length) + ' check-in(s) anterior(es)._');
    }

    /* Datas */
    const dates = [];
    if (g.createdAt) dates.push('**Criada em:** ' + goalsReportDateTime(g.createdAt));
    if (g.updatedAt) dates.push('**Atualizada em:** ' + goalsReportDateTime(g.updatedAt));
    if (g.completedAt) dates.push('**Concluída em:** ' + goalsReportDateTime(g.completedAt));
    if (dates.length) {
      L.push('');
      L.push('- ' + dates.join(' · '));
    }
    L.push('');

    children.forEach(c => renderGoal(c, depth + 1, seen));
  };

  /* ---- Seções por status, com submetas aninhadas ---- */
  const sections = sc === 'active'
    ? [['active', 'Metas ativas'], ['paused', 'Metas pausadas']]
    : sc === 'done'
      ? [['done', 'Metas concluídas']]
      : [['active', 'Metas ativas'], ['paused', 'Metas pausadas'], ['done', 'Metas concluídas'], ['archived', 'Metas arquivadas']];
  const childrenMap = {};
  sections.forEach(([st]) => {
    const list = goals.filter(g => g.status === st);
    if (!list.length) return;
    const ids = new Set(list.map(g => g.id));
    const cMap = {};
    list.forEach(g => {
      if (g.parentId && g.parentId !== g.id && ids.has(g.parentId)) (cMap[g.parentId] = cMap[g.parentId] || []).push(g);
    });
    Object.keys(cMap).forEach(k => { childrenMap[k] = cMap[k]; });
  });

  sections.forEach(([st, title]) => {
    const list = goals.filter(g => g.status === st);
    if (!list.length) return;
    L.push('## ' + title + ' (' + list.length + ')');
    L.push('');
    const ids = new Set(list.map(g => g.id));
    const roots = list.filter(g => !(g.parentId && g.parentId !== g.id && ids.has(g.parentId)));
    const yearKeys = [...new Set(roots.map(g => goalEffectiveYear(g) || ''))].sort((a, b) => {
      if (a === '') return 1;
      if (b === '') return -1;
      return Number(a) - Number(b);
    });
    const seen = new Set();
    yearKeys.forEach(y => {
      L.push('### ' + (y || 'Sem ano'));
      L.push('');
      roots.filter(g => (goalEffectiveYear(g) || '') === y).forEach(g => renderGoal(g, 4, seen));
    });
  });

  return L.join('\n');
}

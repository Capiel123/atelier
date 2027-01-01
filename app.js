// =========================================================
// APP.JS — Maestro do app
// Liga eventos de clique/tecla/input, inicializa o app,
// registra o Service Worker, cria o FAB e o window.__atelier.
// =========================================================

/* --- AÇÕES QUE MUTAM S (disparam snapshot para Ctrl+Z) --- */
// 💡 Se criar uma nova ação que altere S, adicione o nome aqui — senão o undo não pega.
const MUTATING_ACTIONS = new Set(['tog','stog','log','del','sdel','subUp','subDown','cp','clrDone','focusCompleteYes','focusDone','padd','paddCourse','evalAdd','evalDel','pdel','gadd','gdel','gpin','gdone','greopen','gpause','garch','gstep','gcontrib','glead','gcheckin','gmadd','gmtog','gmdel','gmup','gmdown','gmToTask','gToTask','gLinkProj','gUnlinkProj','gLinkSkill','gUnlinkSkill','taskLinkGoal','taskUnlinkGoal','gTemplate','skillAdd','skillArch','skillRestore','cAdd','cDel','cArchive','cmdAdd','cmdAddFull','cmdDel','cmdUp','cmdDown','setTaskColor','setnext','moveUp','moveDown','setEnergy','postpone','sheetPostpone','moveToDay','qa','qaSheetSubmit','bulk','bulkSheetSubmit','qaJob','qaJobSheet','jobAddFull','jobSheetAddFull','jobAreaAdd','jobAreaDel','jobSubareaAdd','jobSubareaDel','jobPlatformAdd','jobPlatformDel','jobStage','jobApply','jobFollowUp','jobFollowUpSubmit','jobSnooze','jobSnoozeQuick','jobResponded','jobSheetStage','jobOpenApply','jobBulkAdd','jobSheetBulkAdd','jobCreateTask','jobDel','reviewJobFollowUp','reviewJobSnooze','reviewComplete','reviewArchive','reviewArchiveProj','reviewContactDone','reviewContactSnooze','reviewSavePriority','contactSend','contactReceive','contactSnooze','contactUnsnooze','contactClearWaiting','contactLog','contactOrbitFav','contactCycleInvest','snoozeApply','toggleTagFilter','clearTagFilter','setTheme','clearCustomAccent','logoRemove','focusDurAdd','focusDurRem','clientAdd','clientDel','pcomplete','puncomplete','histReopen','histCopy','histDel','workLogSave','pgadd','pgtog','pgdel','pgup','pgdown','areaAdd','areaArch','trashRestore','trashDelete','trashEmpty','contactConvert','jobConvert','contactsCompact','closeFocusStop','closeFocusConfirm','focusStopAndStartHere','toggleSection','resetXp','aiTaskSave','showClearedDone','completeActiveTask','pasteTask','pasteThisDay','setRepeat','applyRepeat','stopRepeat']);

function isMobileViewport() {
  return typeof window !== 'undefined' && window.innerWidth <= 640;
}

/* Proteção contra perda de clique em botões [data-a] quando um input/edit
   em foco dispara blur/change/focusout com render() entre pointerdown e click. */
let _pointerActionDown = false;
let _pointerActionTimer = null;
let _deferredBlurRender = false;
let _togRenderTmr = null;
function markPointerAction(ev) {
  const actEl = ev && ev.target && ev.target.closest && ev.target.closest('[data-a]');
  if (!actEl || ['INPUT','SELECT','TEXTAREA'].includes(actEl.tagName)) return;
  _pointerActionDown = true;
  clearTimeout(_pointerActionTimer);
  _pointerActionTimer = setTimeout(() => {
    _pointerActionDown = false;
    if (_deferredBlurRender && typeof render === 'function') { _deferredBlurRender = false; render(); }
  }, 500);
}
document.addEventListener('pointerdown', markPointerAction, true);
document.addEventListener('mousedown', markPointerAction, true);

/* v191 — cartão sob o ponteiro: alvo do Ctrl+C sem precisar clicar. */
document.addEventListener('pointerover', ev => {
  const card = ev.target && ev.target.closest && ev.target.closest('.card[data-card]');
  if (card && card.dataset.card) hoveredTaskId = card.dataset.card;
});
document.addEventListener('pointerout', ev => {
  const card = ev.target && ev.target.closest && ev.target.closest('.card[data-card]');
  if (!card) return;
  const to = ev.relatedTarget;
  if (to && card.contains(to)) return;
  if (hoveredTaskId === card.dataset.card) hoveredTaskId = null;
});

/* v179 — guarda de idempotência contra duplo disparo imediato no mobile
   (duplo toque em + / Agendar para / Enter + click em teclados IME). */
let _lastSubmitGuard = { key: '', at: 0 };
function isDuplicateSubmit(key, windowMs) {
  const now = Date.now();
  const win = windowMs || 600;
  if (key && _lastSubmitGuard.key === key && (now - _lastSubmitGuard.at) < win) return true;
  _lastSubmitGuard = { key: String(key || ''), at: now };
  return false;
}

/* v193 — aplica a repetição a uma tarefa e materializa imediatamente as
   próximas ocorrências no horizonte da série. */
function applyTaskRepeat(t, input) {
  if (!t) return {ok: false, error: 'not_found'};
  const parsed = (typeof recurrenceFromInput === 'function') ? recurrenceFromInput(input) : {ok: false, error: 'unavailable'};
  if (!parsed.ok) return parsed;
  const res = (typeof setTaskRecurrence === 'function') ? setTaskRecurrence(t, parsed) : null;
  if (!res || !res.ok) return res || {ok: false, error: 'invalid'};
  const curDate = (typeof taskDate === 'function') ? taskDate(t) : '';
  const upcoming = (typeof pendingSeriesSiblings === 'function' ? pendingSeriesSiblings(t) : [])
    .filter(x => { const d = taskDate(x); return d && (!curDate || d > curDate); })
    .sort((a, b) => String(taskDate(a) || '').localeCompare(String(taskDate(b) || '')));
  const nextDate = upcoming.length ? taskDate(upcoming[0]) : '';
  return {
    ok: true,
    rec: res.rec,
    scheduledToday: !!res.scheduledToday,
    scheduledDate: res.scheduledDate || curDate || '',
    created: res.created || [],
    removed: res.removed || [],
    nextDate
  };
}
function finalizeQuickAddWithRepeat(created) {
  let msg = 'Tarefa adicionada';
  if (created && typeof quickAddRepeat !== 'undefined' && quickAddRepeat) {
    const rRes = applyTaskRepeat(created, quickAddRepeat);
    quickAddRepeat = null;
    quickAddRepeatOpen = false;
    if (typeof renderQuickAddRepeatUi === 'function') renderQuickAddRepeatUi();
    if (rRes && rRes.ok) {
      const nextPart = (rRes.nextDate && rRes.scheduledDate && rRes.scheduledDate !== iso(new Date()) && quickAddSheetDay == null)
        ? ' · começa em ' + fmtPtBrDate(rRes.scheduledDate)
        : (rRes.nextDate ? ' · próxima em ' + fmtPtBrDate(rRes.nextDate) : '');
      msg = 'Tarefa adicionada · repete ' + recurrenceShort(rRes.rec) + nextPart;
    }
  }
  return msg;
}
function refreshRepeatPanelPreview(panel, opts) {
  if (!panel) return;
  const fromCustom = !!(opts && opts.fromCustom);
  const days = [...panel.querySelectorAll('[data-repeat-day][aria-pressed="true"]')]
    .map(b => parseInt(b.dataset.repeatDay, 10))
    .filter(n => isFinite(n) && n >= 0 && n <= 6)
    .sort((a, b) => a - b);
  const ivEl = panel.querySelector('[data-repeat-interval]');
  const freqEl = panel.querySelector('[data-repeat-freq]');
  const untilEl = panel.querySelector('[data-repeat-until]');
  const previewEl = panel.querySelector('[data-repeat-preview]');
  const applyBtn = panel.querySelector('.repeat-apply');
  let iv = ivEl ? parseInt(ivEl.value, 10) : 1;
  if (!isFinite(iv) || iv < 1) iv = 1;
  if (iv > 52) iv = 52;
  const eqDays = (typeof recurrenceDaysEqual === 'function')
    ? recurrenceDaysEqual
    : ((a, b) => JSON.stringify(a || []) === JSON.stringify(b || []));
  const curFreq = freqEl ? freqEl.value : 'weekly';
  const isAll7 = days.length === 7 && iv === 1;
  const isWk = days.length === 5 && eqDays(days, [0, 1, 2, 3, 4]) && iv === 1;
  let effectiveFreq = curFreq;
  if (!fromCustom) {
    if (isAll7) effectiveFreq = 'daily';
    else if (days.length > 0 && days.length < 7) effectiveFreq = 'weekly';
    if (freqEl) freqEl.value = effectiveFreq;
  }
  const effectiveDays = (effectiveFreq === 'weekly' && days.length > 0 && days.length < 7) ? days : undefined;
  panel.querySelectorAll('.repeat-presets button').forEach(pb => {
    const pf = pb.dataset.freq || '';
    const pi = parseInt(pb.dataset.interval, 10) || 1;
    const pd = pb.dataset.days ? pb.dataset.days.split(',').map(Number) : null;
    const on = (pd && effectiveFreq === 'weekly' && eqDays(days, pd) && iv === pi) ||
      (!pd && pf === 'daily' && pi === 1 && effectiveFreq === 'daily' && iv === 1) ||
      (!pd && pf === 'weekly' && pi === 1 && effectiveFreq === 'weekly' && (days.length === 1 || days.length === 0) && iv === 1) ||
      (!pd && pf === 'weekly' && pi === 2 && effectiveFreq === 'weekly' && days.length === 0 && iv === 2) ||
      (!pd && pf === 'monthly' && pi === 1 && effectiveFreq === 'monthly' && iv === 1);
    pb.classList.toggle('on', !!on);
    pb.setAttribute('aria-pressed', String(!!on));
  });
  if (previewEl) {
    if (effectiveFreq === 'weekly' && !days.length && panel.dataset.daysTouched === '1') {
      previewEl.textContent = 'Escolha ao menos 1 dia da semana';
    } else if (typeof normRecurrence === 'function' && typeof recurrenceLabel === 'function') {
      const rec = normRecurrence({
        freq: effectiveFreq,
        interval: iv,
        days: effectiveDays,
        until: untilEl ? String(untilEl.value || '').trim() : ''
      });
      previewEl.textContent = rec ? ('Repete: ' + recurrenceLabel(rec)) : 'Escolha os dias da semana';
    }
  }
  if (applyBtn) applyBtn.classList.add('needs-apply');
  if (!fromCustom && isWk && ivEl) ivEl.value = '1';
}
/* Dia de destino para colar no contexto atual: dia aberto na semana ou Fila. */
function currentPasteTarget() {
  if (typeof tab !== 'undefined' && tab === 'q') return '';
  return isoForWeekday(day, viewRefDate());
}
/* v191b — seleção visível da tarefa: clique/toque destaca o cartão; Ctrl+C copia
   a seleção (o destaque sobrevive ao render). */
function setSelectedTask(id) {
  id = id || '';
  if (selectedTaskId === id) return;
  selectedTaskId = id || null;
  document.querySelectorAll('.card[data-card]').forEach(card => {
    const on = !!id && card.dataset.card === id;
    card.classList.toggle('selected', on);
    if (on) card.setAttribute('data-selected', 'true');
    else card.removeAttribute('data-selected');
  });
}

/* --- NAVEGAÇÃO POR ÁREA (R3) ---
   A área não é um destino novo: abre a última tela usada do grupo (D9) ou o padrão.
   Usada pelo clique na primeira fileira e por Alt+1..6. */
function goToNavGroup(gid, restoreFocus) {
  const g = GROUP_BY_ID[gid];
  if (!g) return;
  const next = lastTabForGroup(g);
  if (!next) return;
  goToTab(next);
  hideMoreSheet();
  render();
  // Enter/Espaço na área recria a fileira; devolve o foco à nova área ativa.
  // O setTimeout deixa o clique terminar antes: o botão antigo saiu do DOM.
  if (restoreFocus) {
    const desktop = (typeof desktopNav === 'function') && desktopNav();
    focusNavSelector((desktop ? '#sideNav .side-group-btn' : '#nav .nav-area') + '[data-group="' + gid + '"]');
  }
}

/* v157 — devolve o foco ao item equivalente na navegação visível (sidebar no
   desktop, fileiras no tablet). */
function focusNavActive(tabId) {
  if (typeof desktopNav === 'function' && desktopNav()) {
    if (tabId === 'config') { focusNavSelector('#sideNav [data-a="tab"][data-t="config"]'); return; }
    if (typeof isSidebarCollapsed === 'function' && isSidebarCollapsed()) {
      focusNavSelector('#sideNav .side-rail-btn[data-t="' + tabId + '"]');
      return;
    }
    const gid = (typeof GROUP_OF_TAB !== 'undefined' && GROUP_OF_TAB[tabId]) || '';
    if (gid) { focusNavSelector('#sideNav .side-group-btn[data-group="' + gid + '"]'); return; }
    focusNavSelector('#sideNav .side-subitem.on');
    return;
  }
  focusNavSelector('#subnav .nav-subitem.on');
}

function focusNavSelector(selector) {
  setTimeout(() => {
    const el = document.querySelector(selector);
    if (el) el.focus();
  }, 0);
}

/* v160 — confirma a prévia e cria as tarefas do bloco da IA. O snapshot é
   feito pelo roteador (aiTaskSave está em MUTATING_ACTIONS). */
function saveAiTasks() {
  const ta = document.getElementById('aiTaskInput');
  const specs = (ta && typeof parseAiTaskBlocks === 'function') ? parseAiTaskBlocks(ta.value) : [];
  const d = aiTaskDraft ? aiTaskDraft.d : null;
  const created = (typeof addAiTasks === 'function') ? addAiTasks(d, specs) : [];
  if (!created.length) {toast('Nenhuma tarefa válida no bloco', true); return;}
  const subs = created.reduce((n, t) => n + (t.subs || []).length, 0);
  save();
  render();
  closeAiTaskSheet();
  toast(`${created.length} tarefa${created.length === 1 ? '' : 's'} criada${created.length === 1 ? '' : 's'}${subs ? ` · ${subs} subtarefa${subs === 1 ? '' : 's'}` : ''}`);
}

/* --- RASTREAR <details> ABERTOS (para persistir após render) --- */
// 💡 Sem isso, cada re-render fecharia o painel "Editar" que o usuário abriu.
document.addEventListener('toggle', ev => {
  const d = ev.target;
  if (d.tagName === 'DETAILS' && d.dataset.eid) {
    if (d.open) openEdits.add(d.dataset.eid);
    else openEdits.delete(d.dataset.eid);
  }
  if (d.matches && d.matches('details.act-menu') && d.open) {
    document.querySelectorAll('details.act-menu[open]').forEach(other => {
      if (other !== d) other.open = false;
    });
  }
}, true);

/* --- CLIQUE (grande roteador de ações) --- */
document.addEventListener('click', ev => {
  _pointerActionDown = false;
  clearTimeout(_pointerActionTimer);
  const hadDeferredBlurRender = _deferredBlurRender;
  _deferredBlurRender = false;
  const finishDeferred = () => {
    if (hadDeferredBlurRender && typeof render === 'function') render();
    else if (typeof flushPendingSyncRender === 'function') flushPendingSyncRender();
  };
  // Fechar overlays ao clicar fora deles
  if (ev.target.id === 'aiTaskModal') {closeAiTaskSheet(); return;}
  if (ev.target.classList.contains('shortcuts-modal')) {
    if (ev.target.id === 'focusCompleteModal' && window.__focusCompletePausedTimer) {
      window.__focusCompletePausedTimer = false;
      try { resumeTimer(); } catch (e) {}
    }
    ev.target.remove();
    if (typeof syncBodySheetClass === 'function') syncBodySheetClass();
    return;
  }
  if (ev.target.classList.contains('search-modal')) {closeSearch(); return;}
  if (ev.target.classList.contains('more-sheet')) {hideMoreSheet(); return;}
  if (ev.target.classList.contains('app-sheet')) {
    if (ev.target.id === 'taskSheet') closeTaskSheet();
    else if (ev.target.id === 'quickAddSheet') closeQuickAddSheet();
    else if (ev.target.id === 'weekFilterSheet') closeWeekFilterSheet();
    else if (ev.target.id === 'entitySheet') closeEntitySheet();
    return;
  }
  if (!ev.target.closest || !ev.target.closest('details.act-menu')) {
    document.querySelectorAll('details.act-menu[open]').forEach(m => { m.open = false; });
  }

  // Inputs de edição inline (título/estimativa) não podem expandir o card.
  if (ev.target.closest && ev.target.closest('input.inline-edit, textarea.inline-edit')) return;

  const btn = ev.target.closest('[data-a]');
  if (!btn || btn.tagName === 'INPUT' || btn.tagName === 'SELECT') {
    // v206 — no mobile, tocar no corpo do card em Pessoas, Projetos ou Metas abre o #entitySheet.
    if (isMobileViewport() && ev.target.closest && !ev.target.closest('button, a, input, select, textarea, label, summary, details, [contenteditable="true"], [data-a], #entitySheet, #taskSheet, #jobFollowUpSheet')) {
      const cc = ev.target.closest('.contact-card[data-contact-card]');
      if (cc) { openEntitySheet('contact', cc.dataset.contactCard); return; }
      const pc = ev.target.closest('.proj-card[data-proj-card]');
      if (pc) { openEntitySheet('project', pc.dataset.projCard); return; }
      const gc = ev.target.closest('.goal-card[data-goal-card]');
      if (gc) { openEntitySheet('goal', gc.dataset.goalCard); return; }
    }
    return;
  }
  const a = btn.dataset.a; const id = btn.dataset.id; const i = btn.dataset.i; const sub = btn.dataset.sub;
  // detail 0 = clique gerado por teclado (Enter/Espaço): as fileiras são recriadas
  // pelo render, então devolvemos o foco ao item ativo equivalente.
  const keyboardNav = ev.detail === 0 && !!btn.closest('#nav, #subnav, #sideNav');
  // v159 — clique na sidebar devolve o foco ao item equivalente; assim ←/→ seguem funcionando.
  const fromSide = !!(btn.closest && btn.closest('#sideNav'));
  // v171 — o flyout do rail vive em #subnav; escolher um destino também devolve o foco à sidebar.
  const fromFlyout = !!(btn.closest && btn.closest('#subnav.side-flyout'));
  const t = id && T(id); const c = id && S.contacts.find(x => x.id === id);
  // v191: o cartão tocado vira o alvo selecionado visível (e último alvo do Ctrl+C).
  const _cardHit = ev.target.closest && ev.target.closest('.card[data-card]');
  if (_cardHit && _cardHit.dataset.card) {
    hoveredTaskId = _cardHit.dataset.card;
    setSelectedTask(_cardHit.dataset.card);
  }

  // Card da Fila: alterna só quando o clique não é em controle interno nem no corpo expandido
  if (a === 'toggleQueueCard' && ev.target.closest('.queue-body, input, textarea, select, button, a, label, summary, [contenteditable="true"]')) { finishDeferred(); return; }
  if (a === 'tog' && btn.closest('.card')?.classList.contains('task-completing')) return;
  if (a === 'qa') {
    const qaEl = $('#qa');
    const qaRaw = qaEl ? qaEl.value.trim() : '';
    if (qaRaw && isDuplicateSubmit('qa:' + dv(qaEl.dataset.d) + ':' + qaRaw.toLowerCase(), 600)) return;
  }

  // Toda ação mutante tira um snapshot ANTES de executar (para Ctrl+Z)
  if (MUTATING_ACTIONS.has(a)) snapshot();

  switch (a) {
    case 'tab': if (btn.closest && btn.closest('#subnav.side-flyout') && typeof lockSideFlyoutFocus === 'function') lockSideFlyoutFocus(400); if (btn.dataset.t === 'people' && btn.dataset.seg) peopleMode = btn.dataset.seg === 'personal' ? 'personal' : 'pro'; closeJobFollowUpSheet(); if (typeof closeAllAppSheets === 'function') closeAllAppSheets(); goToTab(btn.dataset.t); hideMoreSheet(); hideAreaMenu(); break;
    case 'navArea': {
      hideAreaMenu();
      // v171 — no rail o clique abre o flyout de destinos (área → destino em 2 cliques).
      const railGroup = (typeof desktopNav === 'function' && desktopNav() && isSidebarCollapsed()) ? GROUP_BY_ID[btn.dataset.group] : null;
      if (railGroup && typeof groupHasMenu === 'function' && groupHasMenu(railGroup)) {
        showSideFlyout(railGroup.id, btn);
        if (keyboardNav) {
          const first = document.querySelector('#subnav.side-flyout .nav-subitem');
          if (first) first.focus();
        }
        return;
      }
      setSideGroupOpen(btn.dataset.group, true);
      goToNavGroup(btn.dataset.group, keyboardNav || fromSide);
      return;
    }
    case 'sidePeek': toggleSideGroup(btn.dataset.group); renderSideNav(); focusNavSelector('#sideNav .side-group-btn[data-group="' + btn.dataset.group + '"]'); return;
    case 'peopleSeg': {
      peopleMode = btn.dataset.type === 'personal' ? 'personal' : 'pro';
      revealedContacts.clear();
      orbitSelectedId = null;
      render();
      if (keyboardNav || fromSide || fromFlyout) focusNavSelector((typeof desktopNav === 'function' && desktopNav()) ? '#sideNav .side-subitem.on' : '#subnav .nav-subitem.on');
      return;
    }
    case 'sideCollapse': {
      const next = !isSidebarCollapsed();
      setSidebarCollapsed(next);
      applySidebarLayout(sidebarSideState(), next);
      renderSideNav();
      focusNavSelector('#sideNav [data-a="sideCollapse"]');
      return;
    }
    case 'sideFlip': {
      const next = sidebarSideState() === 'left' ? 'right' : 'left';
      setSidebarSide(next);
      applySidebarLayout(next, isSidebarCollapsed());
      renderSideNav();
      focusNavSelector('#sideNav [data-a="sideFlip"]');
      return;
    }
    case 'toggleDiscreet': setDiscreet(!discreet); revealedContacts.clear(); render(); return;
    case 'contactReveal': {
      if (!id) break;
      if (revealedContacts.has(id)) revealedContacts.delete(id); else revealedContacts.add(id);
      render(); return;
    }
    case 'contactOrbitMore': {contactView[btn.dataset.type] = 'list'; orbitSelectedId = null; saveContactView(); render(); return;}
    case 'contactsCompact': {
      const total = (S.contacts || []).reduce((n, c) => n + (c.interactions || []).length, 0);
      if (!total) {toast('Nada para compactar'); return;}
      if (!confirm('Remover os registros de interação mais antigos? Notas recentes, datas e contadores continuam. Baixe um backup antes.')) return;
      let removed = 0;
      (S.contacts || []).forEach(c => {removed += trimInteractions(c);});
      toast(removed ? removed + ' registro' + (removed > 1 ? 's' : '') + ' antigo' + (removed > 1 ? 's' : '') + ' compactado' + (removed > 1 ? 's' : '') : 'Nada para compactar');
      break;
    }
    case 'day': day = +i; if (S && S.cfg && S.cfg.sectionsCollapsed) S.cfg.sectionsCollapsed.done = true; break;
    case 'weekPrev': weekOffset = (weekOffset || 0) - 1; day = 0; break;
    case 'weekNext': {
      weekOffset = (weekOffset || 0) + 1;
      day = 0;
      if (typeof ensureAllRecurringHorizon === 'function') {
        try { ensureAllRecurringHorizon(isoForWeekday(6, viewRefDate())); } catch (e) {}
      }
      break;
    }
    case 'weekToday': weekOffset = 0; day = todayI(); break;
    case 'showShortcuts': showShortcutsHelp(); return;
    case 'closeShortcuts': document.getElementById('shortcutsModal')?.remove(); return;
    case 'moreOpen': showMoreSheet(); return;
    case 'closeMore': hideMoreSheet(); return;
    case 'closeTaskSheet': closeTaskSheet(); return;
    case 'openQuickAddSheet': openQuickAddSheet(btn.dataset.d === '' || btn.dataset.d == null ? null : dv(btn.dataset.d)); return;
    case 'closeQuickAddSheet': closeQuickAddSheet(); return;
    case 'openWeekFilterSheet': openWeekFilterSheet(); return;
    case 'closeWeekFilterSheet': closeWeekFilterSheet(); return;
    case 'closeEntitySheet': closeEntitySheet(); return;
    case 'openContactSheet': if (id) openEntitySheet('contact', id); return;
    case 'openProjectSheet': if (id) openEntitySheet('project', id); return;
    case 'openGoalSheet': if (id) openEntitySheet('goal', id); return;
    case 'qaJobSheet': {
      const inp = document.getElementById('qaJobSheet');
      const raw = inp ? inp.value.trim() : '';
      if (!raw) { if (undoStack.length) undoStack.pop(); return; }
      const res = addJobFromInput(raw);
      if (!res.ok) {
        if (undoStack.length) undoStack.pop();
        if (res.reason === 'dupe') toast('Essa vaga já está na lista', true);
        else if (res.reason === 'urlOnly') {
          inp.value = '';
          const uEl = document.getElementById('jsUrl');
          if (uEl) uEl.value = res.url;
          const det = document.querySelector('#entitySheet details.qa-sheet-more');
          if (det) det.open = true;
          toast('Link guardado — falta cliente e vaga');
        }
        return;
      }
      inp.value = '';
      closeEntitySheet(true);
      save(); render();
      toast(res.warnings.length ? res.warnings[0] : 'Vaga adicionada' + (res.job.url ? ' · link ✓' : ''), res.warnings.length > 0);
      return;
    }
    case 'jobSheetAddFull': {
      const client = V('jsClient');
      if (!client) { if (undoStack.length) undoStack.pop(); toast('Cliente obrigatório', true); return; }
      S.applications.push(mkJob({
        client, role: V('jsRole'), url: V('jsUrl'), platform: V('jsPlatform'),
        area: V('jsArea'), subarea: V('jsSubarea'), ticket: +V('jsTicket') || 0,
        priority: +V('jsPriority') || 1, contactName: V('jsContact'),
        contactInfo: V('jsContactInfo'), notes: V('jsNotes')
      }));
      closeEntitySheet(true);
      toast('Vaga adicionada');
      break;
    }
    case 'jobSheetBulkAdd': {
      const parsed = parseJobLines(V('jobBulkSheetText'));
      const add = parsed.filter(r => r.job && !r.dupe && !r.error);
      const skipped = parsed.length - add.length;
      if (!add.length) { if (undoStack.length) undoStack.pop(); toast('Nada para adicionar', true); return; }
      add.forEach(r => S.applications.push(r.job));
      closeEntitySheet(true);
      toast(add.length + ' vaga' + (add.length > 1 ? 's' : '') + ' adicionada' + (add.length > 1 ? 's' : '') + (skipped ? ' · ' + skipped + ' ignorada' + (skipped > 1 ? 's' : '') : ''));
      break;
    }
    case 'openActiveTimerFocus': if (S.timer && S.timer.taskId) openFocus(S.timer.taskId); return;
    case 'qaToken': {
      const inp = document.getElementById('qaSheetInput');
      const tok = btn.dataset.tok || '';
      if (inp && tok) {
        const cur = inp.value.trimEnd();
        inp.value = cur ? cur + ' ' + tok + ' ' : tok + ' ';
        try { inp.focus({preventScroll: true}); } catch (e) { inp.focus(); }
        try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {}
      }
      return;
    }
    case 'qaToggleRepeat': {
      quickAddRepeatOpen = !quickAddRepeatOpen;
      if (typeof renderQuickAddRepeatUi === 'function') renderQuickAddRepeatUi();
      return;
    }
    case 'qaSetRepeat': {
      const f = btn.dataset.freq || 'none';
      if (f === 'none') {
        quickAddRepeat = null;
      } else {
        const days = btn.dataset.days ? btn.dataset.days.split(',').map(Number) : undefined;
        quickAddRepeat = (typeof normRecurrence === 'function')
          ? normRecurrence({ freq: f, interval: parseInt(btn.dataset.interval, 10) || 1, days })
          : { freq: f, interval: parseInt(btn.dataset.interval, 10) || 1, days };
      }
      quickAddRepeatOpen = false;
      if (typeof renderQuickAddRepeatUi === 'function') renderQuickAddRepeatUi();
      return;
    }
    case 'qaToggleRepeatDay': {
      const wd = parseInt(btn.dataset.wd, 10);
      if (!isFinite(wd) || wd < 0 || wd > 6) return;
      const cur = (quickAddRepeat && typeof normRecurrence === 'function') ? normRecurrence(quickAddRepeat) : null;
      const fallbackWd = quickAddSheetDay != null ? +quickAddSheetDay : (typeof todayI === 'function' ? todayI() : 0);
      let days = [];
      if (cur && Array.isArray(cur.days) && cur.days.length) days = cur.days.slice();
      else if (cur && cur.freq === 'daily' && cur.interval === 1) days = [0, 1, 2, 3, 4, 5, 6];
      else if (cur && cur.freq === 'weekly' && !cur.days) days = [fallbackWd];
      if (days.includes(wd)) days = days.filter(x => x !== wd);
      else days.push(wd);
      days.sort((a, b) => a - b);
      if (!days.length) quickAddRepeat = null;
      else if (days.length === 7) quickAddRepeat = { freq: 'daily', interval: 1 };
      else quickAddRepeat = (typeof normRecurrence === 'function')
        ? normRecurrence({ freq: 'weekly', interval: 1, days })
        : { freq: 'weekly', interval: 1, days };
      if (typeof renderQuickAddRepeatUi === 'function') renderQuickAddRepeatUi();
      return;
    }
    case 'qaSheetSubmit': {
      const inp = document.getElementById('qaSheetInput');
      const raw = inp ? inp.value.trim() : '';
      if (!raw || isDuplicateSubmit('qaSheet:' + (quickAddSheetDay ?? 'q') + ':' + raw.toLowerCase(), 600)) {
        if (undoStack.length) undoStack.pop();
        return;
      }
      const created = addQuick(quickAddSheetDay, raw);
      if (!created) { if (undoStack.length) undoStack.pop(); return; }
      const msg = finalizeQuickAddWithRepeat(created);
      inp.value = '';
      save(); render();
      toast(msg);
      const next = document.getElementById('qaSheetInput');
      if (next) { try { next.focus({preventScroll: true}); } catch (e) { next.focus(); } }
      return;
    }
    case 'bulkSheetSubmit': {
      const ta = document.getElementById('bulkSheet');
      const raw = ta ? ta.value.trim() : '';
      if (!raw) { if (undoStack.length) undoStack.pop(); return; }
      addBulk(quickAddSheetDay, raw);
      ta.value = '';
      closeQuickAddSheet(true);
      save(); render();
      return;
    }
    case 'sheetPostpone': {
      if (!t) break;
      const off = btn.dataset.offset || '';
      if (off === 'custom') {
        const ans = (typeof window !== 'undefined' && window.prompt) ? window.prompt('Adiar para qual data? (dd/mm/aaaa)') : null;
        if (!ans) { if (undoStack.length) undoStack.pop(); return; }
        const isoD = parsePtBrDate(ans);
        if (!isoD) { if (undoStack.length) undoStack.pop(); toast('Data inválida: use dd/mm/aaaa (ex.: 14/12/2026)', true); return; }
        postponeTask(t, 'date:' + isoD);
      } else {
        postponeTask(t, off);
      }
      closeTaskSheet(true);
      return;
    }
    case 'toggleQuickAdd': showQuickAdd = !showQuickAdd; render(); if (showQuickAdd) focusQuickAdd(); return;
    case 'openQuickAdd': showQuickAdd = true; setDayHeadMode('full'); render(); focusQuickAdd(); return;
    case 'toggleFilters': showFilters = !showFilters; render(); return;
    case 'toggleContactFilters': showContactFilters = !showContactFilters; render(); return;
    case 'contactKpi': {const tp = btn.dataset.type, st = btn.dataset.status; const f = contactFilterState[tp]; f.status = (f.status === st) ? 'all' : st; render(); return;}
    case 'toggleJobFilters': showJobFilters = !showJobFilters; render(); return;
    case 'toggleEnergy': setEnergyCollapsed(!getEnergyCollapsed()); render(); return;
    case 'toggleTools': setToolsCollapsed(!getToolsCollapsed()); render(); return;
    case 'dayHeadCycle': {
      if (Date.now() - _daySwipedAt < 400) return; // swipe não deve ciclar o modo
      if (isMobileViewport() && typeof openWeekFilterSheet === 'function') { openWeekFilterSheet(); return; }
      const el = document.querySelector('.day-head');
      const cur = el ? el.dataset.mode : getDayHeadMode();
      const order = ['min', 'compact', 'full'];
      const next = order[(order.indexOf(cur) + 1) % order.length];
      setDayHeadMode(next);
      if (el) {
        el.dataset.mode = next;
        const b = el.querySelector('.day-head-cycle');
        if (b) b.setAttribute('aria-expanded', String(next !== 'min'));
      }
      return;
    }
    case 'dayHeadSet': {
      const m = btn.dataset.mode;
      if (!setDayHeadMode(m)) return;
      const el = document.querySelector('.day-head');
      if (el) {
        el.dataset.mode = m;
        const b = el.querySelector('.day-head-cycle');
        if (b) b.setAttribute('aria-expanded', String(m !== 'min'));
      }
      return;
    }
    case 'setTheme': S.cfg.theme = id; applyTheme(); save(); render(); toast('Tema: ' + THEMES[id].n); return;
    case 'setCustomAccent': return;
    case 'clearCustomAccent': S.cfg.accentColor = null; applyTheme(); save(); render(); toast('Accent do tema restaurado'); return;
    case 'logoRemove': S.cfg.logo = null; save(); applyLogo(); render(); toast('Logo removida'); return;
    case 'focusDurAdd': {const v = +V('focusDurAdd'); if (!v || v < 1) return; if (!S.cfg.focusDurations) S.cfg.focusDurations = []; if (!S.cfg.focusDurations.includes(v)) S.cfg.focusDurations.push(v); S.cfg.focusDurations.sort((a,b)=>a-b); break;}
    case 'focusDurRem': {const m = +btn.dataset.m; S.cfg.focusDurations = (S.cfg.focusDurations||[]).filter(x => x !== m); if (S.cfg.defaultFocus === m) S.cfg.defaultFocus = S.cfg.focusDurations[0] || 25; break;}
    case 'resetXp': {if (!confirm('Resetar XP de todas as habilidades e o pool? Isso não recupera níveis perdidos.')) return; S.xpPool = 0; S.cfg.xpResetAt = Date.now(); S.skills.forEach(sk => {sk.xp = 0; touch(sk);}); S.tasks.forEach(t => {if (!t.done) t.xpClaimed = false; (t.subs||[]).forEach(sb => {if (!sb.d) sb.xpClaimed = false;});}); toast('XP zerado'); break;}
    case 'areaAdd': {
      const n = V('newAreaName'); if (!n) return;
      const color = V('newAreaColor') || '#d4a84b';
      S.areas.push({id: uid(), n, color, archived:false, order:S.areas.length, updatedAt:Date.now()});
      break;
    }
    case 'areaArch': {
      const ar = S.areas.find(x => x.id === id); if (!ar) return;
      if (!ar.archived) {
        const using = S.tasks.filter(t => t.area === id && !t.done).length;
        if (using > 0 && !confirm(`${using} tarefa(s) pendente(s) usam esta área. Arquivar mesmo assim?`)) return;
      }
      ar.archived = !ar.archived;
      ar.updatedAt = Date.now();
      break;
    }
    case 'dismissBackup': S.cfg.backupReminderDismissedAt = Date.now(); save(); renderBackupBanner(); return;
    case 'dismissRecovery': recoveryNotice = null; renderBackupBanner(); return;
    // Aviso informativo dispensável: grava a preferência local (por semana, no
    // caso do review-hint) e remove só o nó — sem render(), sem snapshot e sem
    // entrar em MUTATING_ACTIONS (não altera S nem deve ser desfazível).
    case 'dismissNotice': {
      const noticeEl = btn.closest('.notice');
      const noticeId = btn.dataset.notice || '';
      if (noticeId) dismissNoticeStore(noticeId, noticeScopeFor(noticeId));
      if (noticeEl) noticeEl.remove();
      return;
    }
    case 'closeSearch': closeSearch(); return;
    case 'restoreSnapshot': {
      const info = readRestorableCopy('snapshot');
      if (!info || info.error) {toast('Cópia automática indisponível', true); return;}
      const when = info.ts ? new Date(info.ts).toLocaleString('pt-BR') : 'data desconhecida';
      if (!confirm(`Restaurar a cópia automática de ${when}?\n\nOs dados atuais serão substituídos. Uma cópia do estado atual será guardada antes.`)) return;
      const res = restoreCopy('snapshot', true);
      if (!res.ok) {
        const msg = res.error === 'storage' ? 'Não foi possível gravar. Seus dados atuais foram mantidos.' : res.error === 'missing' ? 'A cópia não foi encontrada. Nada foi alterado.' : 'A cópia está inválida. Nada foi alterado.';
        toast(msg, true); return;
      }
      applyTheme(); render(); toast('Cópia automática restaurada');
      return;
    }
    case 'restorePrev': {
      const info = readRestorableCopy('prev');
      if (!info || info.error) {toast('Cópia anterior indisponível', true); return;}
      const when = info.ts ? new Date(info.ts).toLocaleString('pt-BR') : 'data desconhecida';
      if (!confirm(`Restaurar a cópia anterior à importação (${when})?\n\nOs dados atuais serão substituídos. Uma cópia do estado atual será guardada antes.`)) return;
      const res = restoreCopy('prev', true);
      if (!res.ok) {
        const msg = res.error === 'storage' ? 'Não foi possível gravar. Seus dados atuais foram mantidos.' : res.error === 'missing' ? 'A cópia não foi encontrada. Nada foi alterado.' : 'A cópia está inválida. Nada foi alterado.';
        toast(msg, true); return;
      }
      applyTheme(); render(); toast('Cópia anterior restaurada');
      return;
    }
    case 'dlCorrupt': {
      const raw = readCorruptContent();
      if (!raw) {toast('Nada preservado', true); return;}
      const fn = 'atelier-conteudo-preservado-' + iso(new Date()) + '.json';
      if (downloadJSON(fn, raw)) toast('Conteúdo preservado baixado');
      else {copyTxt(raw); toast('Conteúdo preservado copiado');}
      return;
    }
    case 'authSendLink': {
      const el = document.getElementById('authEmail');
      const email = ((el && el.value) || '').trim();
      if (!email) {toast('Informe seu e-mail', true); return;}
      if (typeof authSendMagicLink === 'function') authSendMagicLink(email);
      else toast('Autenticação indisponível', true);
      return;
    }
    case 'authMode': {
      if (window.__auth && typeof window.__auth.setMode === 'function') window.__auth.setMode(btn.dataset.mode || 'login');
      return;
    }
    case 'authLogin': {
      const email = ((document.getElementById('authEmail') || {}).value || '').trim();
      const pass = ((document.getElementById('authPassword') || {}).value || '');
      if (typeof authPasswordLogin === 'function') authPasswordLogin(email, pass);
      else toast('Autenticação indisponível', true);
      return;
    }
    case 'authSignup': {
      const email = ((document.getElementById('authEmail') || {}).value || '').trim();
      const pass = ((document.getElementById('authPassword') || {}).value || '');
      const pass2 = ((document.getElementById('authPassword2') || {}).value || '');
      if (typeof authSignup === 'function') authSignup(email, pass, pass2);
      else toast('Autenticação indisponível', true);
      return;
    }
    case 'authReset': {
      const email = ((document.getElementById('authEmail') || {}).value || '').trim();
      if (typeof authResetPassword === 'function') authResetPassword(email);
      else toast('Autenticação indisponível', true);
      return;
    }
    case 'authUpdatePassword': {
      const pass = ((document.getElementById('authPassword') || {}).value || '');
      const pass2 = ((document.getElementById('authPassword2') || {}).value || '');
      if (typeof authUpdatePassword === 'function') authUpdatePassword(pass, pass2);
      else toast('Autenticação indisponível', true);
      return;
    }
    case 'authLogout': {
      if (typeof authLogout === 'function') authLogout();
      else toast('Autenticação indisponível', true);
      return;
    }
    case 'onboardingOpen': {
      if (typeof openOnboarding === 'function') openOnboarding({ force: true });
      else toast('Apresentação indisponível', true);
      return;
    }
    case 'dataImport': {
      if (typeof runDataImport === 'function') runDataImport();
      else toast('Importação indisponível', true);
      return;
    }
    case 'syncFlushNow': {
      if (typeof syncFlushNow === 'function') syncFlushNow();
      else toast('Sincronização indisponível', true);
      return;
    }
    case 'syncForceFull': {
      if (typeof syncForceFull === 'function') syncForceFull();
      else toast('Sincronização indisponível', true);
      return;
    }
    case 'syncClearQueue': {
      if (typeof syncClearQueue === 'function') syncClearQueue();
      else toast('Sincronização indisponível', true);
      return;
    }
    case 'syncResetLocal': {
      if (typeof syncResetLocal === 'function') syncResetLocal();
      else toast('Sincronização indisponível', true);
      return;
    }
    case 'recoverOpen': {
      if (typeof openRecoverSheet === 'function') openRecoverSheet();
      else toast('Recuperação indisponível', true);
      return;
    }
    case 'closeRecover': {
      document.getElementById('recoverModal')?.remove();
      return;
    }
    case 'dupesOpen': {
      if (typeof openDuplicatesSheet === 'function') openDuplicatesSheet();
      else toast('Verificação indisponível', true);
      return;
    }
    case 'closeDupes': {
      document.getElementById('dupesModal')?.remove();
      return;
    }
    case 'dupesApply': {
      const checks = Array.from(document.querySelectorAll('#dupesModal input[data-dupe]:checked'));
      if (!checks.length) { toast('Nada selecionado', true); return; }
      if (!confirm('Excluir ' + checks.length + ' tarefa(s) duplicada(s)?\n\nElas vão para o lixo e podem ser restauradas.')) return;
      snapshot();
      checks.forEach(c => {
        const rid = c.dataset.dupe;
        const tt = T(rid);
        if (!tt) return;
        if (window.__sync && window.__sync.markDeleted) window.__sync.markDeleted('tasks', rid);
        S.trash = S.trash || [];
        S.trash.unshift({id: uid(), task: tt, deletedAt: Date.now()});
        S.tasks = S.tasks.filter(x => x.id !== rid);
      });
      save(); render();
      document.getElementById('dupesModal')?.remove();
      toast(checks.length + ' duplicada(s) removida(s)');
      return;
    }
    case 'recoverApply': {
      const checks = Array.from(document.querySelectorAll('#recoverModal input[data-recover]:checked'));
      if (!checks.length) { toast('Nada selecionado', true); return; }
      if (!confirm('Restaurar ' + checks.length + ' item(ns) no servidor?\n\nEles voltam para todos os aparelhos. Itens excluídos de propósito também serão restaurados se estiverem marcados.')) return;
      const items = checks.map(c => { const [table, rid] = c.dataset.recover.split(':'); return {table, id: rid}; });
      const btnRec = btn;
      btnRec.disabled = true;
      (window.__sync && window.__sync.recoverDeleted ? window.__sync.recoverDeleted(items) : Promise.reject(new Error('Sincronização indisponível')))
        .then(n => { document.getElementById('recoverModal')?.remove(); toast(n + ' item(ns) restaurado(s)'); render(); })
        .catch(e => { btnRec.disabled = false; toast('Erro ao restaurar: ' + (e && e.message ? e.message : e), true); });
      return;
    }
    case 'openSearch': openSearch(); return;
    case 'searchGo': goToSearchResult(btn.dataset.tab, btn.dataset.target, btn.dataset.seg); return;
    case 'searchAction': {
      const act = btn.dataset.act;
      closeSearch();
      if (act === 'newTask') {showQuickAdd = true; setDayHeadMode('full'); goToTab('week'); render(); focusQuickAdd(); return;}
      if (act === 'newJob') {goToTab('jobs'); render(); const q = document.getElementById('qaJob'); if (q) {q.focus(); if (q.scrollIntoView) q.scrollIntoView({block: 'center'});} return;}
      if (act === 'newContact') {const pt = peopleMode === 'personal' ? 'personal' : 'pro'; goToTab('people'); openEdits.add('contactForm_' + pt); render(); const inp = document.getElementById('cN_' + pt); if (inp) {inp.focus(); if (inp.scrollIntoView) inp.scrollIntoView({block: 'center'});} return;}
      if (act === 'openReview') {goToTab('review'); render(); return;}
      return;
    }
    case 'toggleQueueCard': {
      if (!id) break;
      setSelectedTask(id);
      if (isMobileViewport() && typeof openTaskSheet === 'function') { openTaskSheet(id); return; }
      if (expandedTasks.has(id)) expandedTasks.delete(id);
      else {expandedTasks.add(id);} // v119: preserva o recolhimento de Fases ao reabrir
      if (typeof refreshTaskCard === 'function' && refreshTaskCard(id)) return;
      if (tab === 'q') {
        const ql = document.getElementById('queueList');
        const pending = dayTasks(null).filter(t => !isDone(t));
        if (ql) ql.innerHTML = pending.length ? pending.map(t => cardQueue(t)).join('') : '<div class="msg">Fila vazia.</div>';
      } else {
        refreshTaskList();
      }
      return;
    }
    case 'moveToDay': {
      const tt = T(id);
      if (tt) {
        tt.day = +i;
        setTaskDate(tt, isoForWeekday(+i, viewRefDate()));
        tt.order = dayTasks(tt.day).length;
        touch(tt);
        if (typeof taskSheetId !== 'undefined' && taskSheetId === id) closeTaskSheet(true);
        save(); render();
        toast('Movida para ' + DAYS[tt.day]);
      }
      break;
    }
    case 'expandTask': {
      if (!id) break;
      if (isMobileViewport() && typeof openTaskSheet === 'function') {
        setSelectedTask(id);
        openTaskSheet(id);
        return;
      }
      const wasCompact = (typeof isTaskCompact === 'function')
        ? isTaskCompact(id)
        : (getTaskCompactMode() ? !expandedTasks.has(id) : collapsedTasks.has(id));
      if (wasCompact) {
        expandedTasks.add(id);
        collapsedTasks.delete(id);
        subsCollapsed.delete(id);
      } else {
        expandedTasks.delete(id);
        collapsedTasks.add(id);
      }
      if (typeof refreshTaskCard !== 'function' || !refreshTaskCard(id)) refreshTaskList();
      return;
    }
    case 'selectTask': {
      if (!id) break;
      setSelectedTask(id);
      refreshTaskList();
      return;
    }
    case 'editInline': {
      if (!id) return;
      const kind = btn.dataset.kind === 'est' ? 'est' : 'title';
      const host = (btn.closest && btn.closest('.task-sheet-panel, [data-card]'))
        || document.querySelector('[data-card="' + id + '"]');
      if (!host) return;
      const target = kind === 'title' ? host.querySelector('.tt-title-text') : host.querySelector('.tm-est');
      if (target) startInlineEdit(kind, id, target);
      return;
    }
    case 'openTaskDetails': {
      if (!id) return;
      // No estado 2 (subs recolhidas) os detalhes não são renderizados: reabre
      // a lista e o formulário antes de localizar o <details>.
      if (subsCollapsed.has(id)) {
        subsCollapsed.delete(id);
        if (typeof refreshTaskCard !== 'function' || !refreshTaskCard(id)) refreshTaskList();
      }
      const det = document.querySelector(`details[data-eid="${id}"]`);
      if (!det) return;
      document.querySelectorAll('.act-menu[open]').forEach(m => {m.open = false;});
      det.open = true;
      openEdits.add(id);
      det.scrollIntoView({behavior:'smooth', block:'nearest'});
      return;
    }
    case 'showAllSubs': {
      if (!id) break;
      subsShowAll.add(id);
      if (typeof refreshTaskCard !== 'function' || !refreshTaskCard(id)) refreshTaskList();
      return;
    }
    case 'hideAllSubs': {
      if (!id) break;
      subsShowAll.delete(id);
      if (typeof refreshTaskCard !== 'function' || !refreshTaskCard(id)) refreshTaskList();
      return;
    }
    case 'toggleSubs': {
      if (!id) break;
      if (subsCollapsed.has(id)) subsCollapsed.delete(id);
      else subsCollapsed.add(id);
      if (typeof refreshTaskCard !== 'function' || !refreshTaskCard(id)) refreshTaskList();
      return;
    }
    case 'expandSubs': {
      if (!id) break;
      expandedSubs.add(id);
      subsCollapsed.delete(id);
      if (typeof refreshTaskCard !== 'function' || !refreshTaskCard(id)) refreshTaskList();
      return;
    }
      case 'collapseSubs': {
      if (!id) break;
      subsCollapsed.add(id);
      expandedSubs.delete(id);
      if (typeof refreshTaskCard !== 'function' || !refreshTaskCard(id)) refreshTaskList();
      return;
    }
    case 'collapseCard': {
      if (!id) break;
      expandedTasks.delete(id);
      collapsedTasks.add(id);
      expandedSubs.delete(id);
      subsCollapsed.add(id);
      subsShowAll.delete(id);
      if (typeof refreshTaskCard !== 'function' || !refreshTaskCard(id)) refreshTaskList();
      return;
    }
    case 'expandAll': {
      forcedCompact = false;
      expandedTasks.clear();
      collapsedTasks.clear();
      expandedSubs.clear();
      subsCollapsed.clear();
      subsShowAll.clear();
      render();
      return;
    }
    case 'collapseAll': {
      forcedCompact = true;
      expandedTasks.clear();
      collapsedTasks.clear();
      expandedSubs.clear();
      subsCollapsed.clear();
      subsShowAll.clear();
      render();
      return;
    }
    case 'toggleSection': {
      const sec = btn.dataset.section;
      if (!S.cfg.sectionsCollapsed) S.cfg.sectionsCollapsed = {};
      S.cfg.sectionsCollapsed[sec] = !S.cfg.sectionsCollapsed[sec];
      save(); refreshTaskList();
      return;
    }
    case 'gotoClient': {tab = 'clients'; render(); setTimeout(() => {const el = document.querySelector(`[data-p="clients:${id}:n"]`)?.closest('.client-card'); if (el) {el.scrollIntoView({behavior:'smooth', block:'center'}); el.classList.add('highlight'); setTimeout(() => el.classList.remove('highlight'), 2100);}}, 100); return;}
    case 'gotoProject': {projView = 'project'; tab = 'proj'; render(); setTimeout(() => {const el = document.querySelector(`[data-p="projects:${id}:n"]`)?.closest('.card'); if (el) {el.scrollIntoView({behavior:'smooth', block:'center'}); el.classList.add('highlight'); setTimeout(() => el.classList.remove('highlight'), 2100);}}, 100); return;}
    case 'clientAdd': {const n = V('clientN'); if (!n) return; S.clients.push(mkClient({n})); break;}
    case 'clientDel': if (!confirm('Excluir cliente? Ele vai para o lixo. Projetos vinculados ficam sem cliente.')) return; softDelete('clients', id); alive(S.projects).forEach(p => {if (p.clientId === id) {p.clientId = ''; touch(p);}}); alive(S.contacts).forEach(ct => {if (ct.clientId === id) {ct.clientId = null; touch(ct);}}); break;
    case 'pcomplete': {
      const p = S.projects.find(x => x.id === id);
      if (p && !p.completedAt) {
        if (!confirm('Marcar este projeto como concluído? Você pode reabrir depois.')) return;
        const orig = (typeof fxOrigin === 'function') ? fxOrigin(btn) : {};
        p.completedAt = Date.now(); touch(p);
        const res = awardProjectXp(p);
        toast('Projeto concluído' + (res.awarded ? ' · +' + res.xp + ' XP' : ''));
        save(); render();
        if (typeof pulseXpBar === 'function') pulseXpBar(res.xp, res.leveledUp);
        if (typeof celebrate === 'function') {
          celebrate('project', { x: orig.x, y: orig.y, title: p.n, xp: res.xp, reward: p.reward || '' });
          if (res.leveledUp) celebrate('levelup', { level: res.newLv, delayMs: 580 });
        }
        return;
      }
      break;
    }
    case 'puncomplete': {const p = S.projects.find(x => x.id === id); if (p) {p.completedAt = null; touch(p); toast('Reaberto');} break;}
    case 'pgadd': {
      const p = S.projects.find(x => x.id === id); if (!p) break;
      const scope = (btn.closest && btn.closest('#entitySheet')) || document;
      const inp = scope.querySelector('[data-pgadd="' + id + '"]');
      const txt = ((inp && inp.value) || '').trim(); if (!txt) break;
      p.goals = p.goals || [];
      p.goals.push({id: uid(), t: txt, d: false, order: p.goals.length});
      if (inp) inp.value = '';
      touch(p);
      break;
    }
    case 'pgtog': {
      const p = S.projects.find(x => x.id === id); if (!p) break;
      const g = (p.goals || []).find(x => x.id === btn.dataset.g); if (!g) break;
      const orig = (typeof fxOrigin === 'function') ? fxOrigin(btn) : {};
      g.d = !g.d; touch(p);
      if (g.d && typeof celebrate === 'function') celebrate('sub', { x: orig.x, y: orig.y, label: 'Etapa ✓' });
      break;
    }
    case 'pgdel': {
      const p = S.projects.find(x => x.id === id); if (!p) break;
      p.goals = (p.goals || []).filter(x => x.id !== btn.dataset.g); touch(p);
      break;
    }
    case 'pgup': case 'pgdown': {
      const p = S.projects.find(x => x.id === id); if (!p) break;
      const arr = [...(p.goals || [])].sort((a,b) => (a.order||0) - (b.order||0));
      const idx = arr.findIndex(x => x.id === btn.dataset.g);
      const nidx = idx + (a === 'pgup' ? -1 : 1);
      if (idx < 0 || nidx < 0 || nidx >= arr.length) break;
      [arr[idx], arr[nidx]] = [arr[nidx], arr[idx]];
      arr.forEach((x, ix) => x.order = ix);
      p.goals = arr; touch(p);
      break;
    }
    case 'histReopen': {const tt = T(id); if (tt && tt.done) {tt.done = false; tt.doneAt = Date.now(); touch(tt); toast('Tarefa reaberta');} break;}
    case 'histCopy': {const tt = T(id); if (!tt) return; const copy = {...tt, id: uid(), done: false, doneAt: null, xpClaimed: false, next: false, order: 0, spent: 0, logs: [], skills: Array.isArray(tt.skills)?[...tt.skills]:[], labels: Array.isArray(tt.labels)?[...tt.labels]:[], subs: (tt.subs||[]).filter(sb => !sb.deletedAt).map(sb => ({...sb, id: uid(), d:false, xpClaimed:false, logs:[], deletedAt:null})), day: todayI(), scheduled_date: iso(new Date()), recurrence: null, createdAt: Date.now(), updatedAt: Date.now(), postponedCount: 0}; S.tasks.push(copy); toast('Copiada para hoje'); break;}
    case 'histDel': if (!confirm('Excluir tarefa permanentemente do histórico?')) return; if (window.__sync && window.__sync.markDeleted) window.__sync.markDeleted('tasks', id); S.tasks = S.tasks.filter(x => x.id !== id); if (focusTaskId === id) { focusTaskId = null; document.getElementById('focusOverlay')?.remove(); } break;
    case 'earnFilter': earningsFilter = btn.dataset.v; render(); return;
    case 'histFilter': historyFilter = btn.dataset.v; render(); return;
    case 'openWorkLog': {openWorkLogSheet(id); return;}
    case 'closeWorkLog': {closeWorkLogSheet(); return;}
    case 'workLogSave': {if (!id) break; saveWorkLog(id, V('wlText')); closeWorkLogSheet(); toast('Resumo salvo'); break;}
    case 'reportOpen': {openReportSheet(); return;}
    case 'closeReport': {closeReportSheet(); return;}
    case 'reportCopy': {const rg = reportWeekRange(); copyTxt(weeklyReportMarkdown(buildWeeklyReport(rg.start, rg.end))); return;}
    /* --- Relatório de metas em Markdown (v200) --- */
    case 'goalsReportOpen': {openGoalsReportSheet(goalsReportScope || 'active'); return;}
    case 'closeGoalsReport': {closeGoalsReportSheet(); return;}
    case 'goalsReportScope': {openGoalsReportSheet(btn.dataset.v || 'active'); return;}
    case 'goalsReportCopy': {copyTxt(goalsReportMarkdown(goalsReportScope || 'active')); return;}
    case 'goalsReportDownload': {
      const md = goalsReportMarkdown(goalsReportScope || 'active');
      const fn = goalsReportFilename(goalsReportScope || 'active');
      if (!downloadText(fn, md, 'text/markdown;charset=utf-8')) copyTxt(md);
      else toast('Relatório .md baixado');
      return;
    }
    case 'reportWeekPrev': {reportWeekOffset--; render(); return;}
    case 'reportWeekNext': {reportWeekOffset++; render(); return;}
    case 'reportWeekToday': {reportWeekOffset = 0; render(); return;}
    case 'tog': {
      if (!t) break;
      // `t.done` é o estado persistente: concluída de semanas anteriores continua
      // concluída e o toque REABRE (não "conclui de novo"). Métricas usam isDoneThisWeek.
      if (!isDone(t)) {
        const taskId = t.id;
        const card = btn.closest('.card');
        const isReduced = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const hadTimerOnTask = !!(S.timer && S.timer.taskId === t.id);
        const orig = (typeof fxOrigin === 'function') ? fxOrigin(btn) : {};
        const prevLv = levelInfo(globalXp()).lv;
        const wasClaimed = !!t.xpClaimed;
        const gainedXp = (!wasClaimed && !isPersonalSection(t)) ? taskBaseXp(t) : 0;
        // Persiste imediatamente antes da animação para não perder a conclusão em sync/render/troca de aba.
        t.done = true; t.doneAt = Date.now(); t.next = false; touch(t);
        awardTaskXp(t);
        let goalCis = [];
        try { goalCis = (typeof recordGoalTaskCheckIn === 'function') ? recordGoalTaskCheckIn(t) : []; } catch (e) { console.error('goal checkin error', e); }
        if (!isPersonalSection(t)) {
          toast('+' + (gainedXp || taskBaseXp(t)) + ' XP' + (goalCis.length ? ' · Check-in em ' + goalCis[0].t : ''));
        } else {
          toast('Concluída (sem XP)' + (goalCis.length ? ' · Check-in em ' + goalCis[0].t : ''));
        }
        const newLv = levelInfo(globalXp()).lv;
        try { createNextOccurrence(t); } catch (e) {}
        if (S.timer && S.timer.taskId === t.id) stopTimer();
        if (focusTaskId === taskId) closeFocus();
        save();
        const combo = (typeof nextFxCombo === 'function') ? nextFxCombo() : 1;
        if (typeof triggerBarSurge === 'function') triggerBarSurge();
        if (typeof pulseXpBar === 'function') pulseXpBar(gainedXp, newLv > prevLv);
        if (typeof celebrate === 'function') {
          celebrate('task', { x: orig.x, y: orig.y, xp: gainedXp, combo });
          if (newLv > prevLv) celebrate('levelup', { level: newLv, delayMs: 260 });
        }
        if (card && !isReduced && !hadTimerOnTask) {
          card.classList.add('task-completing');
          btn.classList.add('checked');
          btn.textContent = '✓';
          clearTimeout(_togRenderTmr);
          _togRenderTmr = setTimeout(() => { _togRenderTmr = null; render(); }, 240);
          return;
        }
        render();
        return;
      } else {
        // v161: doneAt guarda o carimbo da mudança de estado (reabertura), não null.
        // O merge só reabre uma conclusão quando este marcador é mais novo.
        t.done = false; t.doneAt = Date.now(); touch(t);
        toast('Tarefa reaberta');
        break;
      }
    }
    case 'stog': {
      if (!t) break;
      const sb = (t.subs||[]).find(x => x.id === sub); if (!sb) break;
      sb.d = !sb.d;
      if (sb.d && !isPersonalSection(t)) {
        const prevLv = levelInfo(globalXp()).lv;
        const xp = subXp(sb, t);
        if (awardSubXp(t, sb)) {
          const newLv = levelInfo(globalXp()).lv;
          toast('+' + xp + ' XP');
          const orig = (typeof fxOrigin === 'function') ? fxOrigin(btn) : {};
          if (typeof pulseXpBar === 'function') pulseXpBar(xp, newLv > prevLv);
          if (typeof celebrate === 'function') {
            celebrate('sub', { x: orig.x, y: orig.y, xp });
            if (newLv > prevLv) celebrate('levelup', { level: newLv, delayMs: 260 });
          }
        }
      }
      else if (sb.d) {awardSubXp(t, sb);}
      // v98 (K24): concluir a subtarefa ativa move o timer para a próxima pendente.
      if (sb.d && reconcileTimerSub(t, sb.id) && typeof renderFocus === 'function' && document.getElementById('focusOverlay')) renderFocus();
      touch(t);
      break;
    }
    case 'log': if (!t) break; {
      const delta = +btn.dataset.m;
      const lastSub = delta < 0 ? [...(t.logs || [])].reverse().find(l => l.subId) : null;
      const sid = (S.timer && S.timer.taskId === t.id) ? S.timer.subId : (lastSub ? lastSub.subId : null);
      t.logs.push({id: uid(), minutes: delta, start: Date.now(), end: Date.now(), subId: sid || null, note: 'manual'});
      t.spent = taskMinutes(t); touch(t);
      break;
    }
    case 'startTimer': if (!t) break; startTimer(t.id, null); return;
    case 'startSubTimer': startTimer(t.id, btn.dataset.sub, S.cfg.defaultFocus || 25); return;
    case 'toggleTimerPause': {
      if (!S.timer) return;
      if (S.timer.paused) resumeTimer(); else pauseTimer();
      render();
      return;
    }
    case 'completeActiveTask': {
      const activeId = (S.timer && S.timer.taskId) || id;
      const tt = T(activeId);
      if (!tt) break;
      day = todayI();
      completeTaskInFocus(tt);
      toast('Tarefa concluída');
      return;
    }
    case 'stopTimer': stopTimer(); render(); return;
    case 'setnext': if (!t) break; if (t.next) {t.next = false; touch(t);} else {S.tasks.forEach(x => {if (x.next) {x.next = false; touch(x);}}); t.next = true; touch(t); toast('⭐');} break;
    case 'moveUp': case 'moveDown': if (!t) break; reorderTask(t, a === 'moveUp' ? -1 : 1); return;
    case 'setTaskColor': if (!t) break; t.color = btn.dataset.color || ''; touch(t); break;
    case 'cp': {
      if (!t) break;
      if (isDuplicateSubmit('cp:' + id + ':' + i, 500)) return;
      const targetIso = i === 'q' ? '' : isoForWeekday(+i, viewRefDate());
      const copy = (typeof duplicateTaskTo === 'function') ? duplicateTaskTo(t, targetIso, {keepRecurrence: false}) : null;
      if (!copy) break;
      toast(tab === 'q' ? (i === 'q' ? 'Duplicada na Fila' : 'Duplicada para ' + DAYS[+i] + ' · original na Fila') : 'Copiada');
      break;
    }
    case 'copyTask': {
      if (!t) break;
      if (!copyTaskToClipboard(t)) break;
      toast('Copiada · Ctrl+V cola no dia aberto, ou use ⋮ › Copiar');
      render();
      return;
    }
    case 'clearClip': clearTaskClipboard(); render(); return;
    case 'pasteTask': case 'pasteThisDay': {
      let target;
      if (a === 'pasteThisDay') target = currentPasteTarget();
      else target = (btn.dataset.d != null) ? btn.dataset.d : currentPasteTarget();
      if (target && !isIsoDate(target)) break;
      const copy = pasteTaskClip(target);
      if (!copy) { toast('Nada copiado ainda — use Copiar ou Ctrl+C', true); break; }
      toast('Colada em ' + pasteDateLabel(target));
      break;
    }
    case 'setRepeat': {
      if (!t) break;
      const hadDate = !!(typeof taskDate === 'function' && taskDate(t));
      const daysRaw = btn.dataset.days || '';
      const days = daysRaw ? daysRaw.split(',').map(Number).filter(n => isFinite(n) && n >= 0 && n <= 6) : undefined;
      const input = {freq: btn.dataset.freq, interval: parseInt(btn.dataset.interval, 10) || 1};
      if (days && days.length) input.days = days;
      const res = applyTaskRepeat(t, input);
      if (!res.ok) { if (undoStack.length) undoStack.pop(); toast('Repetição inválida', true); return; }
      if (btn.closest && btn.closest('#taskSheet')) openEdits.delete('tsr_' + t.id);
      const n = res.created.length;
      const prefix = res.scheduledToday
        ? 'Agendada para hoje · '
        : (!hadDate && res.scheduledDate && res.scheduledDate !== iso(new Date()) ? 'Começa em ' + fmtPtBrDate(res.scheduledDate) + ' · ' : '');
      if (n > 0) toast(prefix + 'Repete ' + recurrenceLabel(res.rec) + ' · ' + n + ' próxima' + (n > 1 ? 's' : '') + ' agendada' + (n > 1 ? 's' : '') + (res.nextDate ? ' (próxima em ' + fmtPtBrDate(res.nextDate) + ')' : ''));
      else if (res.nextDate) toast(prefix + 'Repete ' + recurrenceLabel(res.rec) + ' · próxima em ' + fmtPtBrDate(res.nextDate));
      else toast(prefix + 'Repete ' + recurrenceLabel(res.rec));
      break;
    }
    case 'toggleRepeatDay': {
      const panel = btn.closest('.repeat-panel');
      if (panel) panel.dataset.daysTouched = '1';
      const nextOn = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(nextOn));
      btn.classList.toggle('on', nextOn);
      refreshRepeatPanelPreview(panel);
      return;
    }
    case 'applyRepeat': {
      if (!t) break;
      const panel = btn.closest('.repeat-panel') || btn.closest('.act-menu-panel') || btn.closest('.queue-body');
      const q = sel => panel ? panel.querySelector(sel) : null;
      const freqEl = q('[data-repeat-freq]'), ivEl = q('[data-repeat-interval]'), untilEl = q('[data-repeat-until]');
      const until = untilEl ? String(untilEl.value || '').trim() : '';
      if (until && !isIsoDate(until)) { if (undoStack.length) undoStack.pop(); toast('Data "até" inválida', true); return; }
      let freq = freqEl ? freqEl.value : 'weekly';
      let iv = parseInt(ivEl ? ivEl.value : '1', 10);
      if (!isFinite(iv) || iv < 1) iv = 1;
      const applyInput = {freq, intervalo: iv, ate: until};
      const hasWeekdays = !!(panel && panel.querySelector('.repeat-weekdays'));
      if (freq === 'weekly' && hasWeekdays) {
        const selectedDays = [...panel.querySelectorAll('[data-repeat-day][aria-pressed="true"]')]
          .map(b => parseInt(b.dataset.repeatDay, 10))
          .filter(n => isFinite(n) && n >= 0 && n <= 6)
          .sort((a, b) => a - b);
        if (!selectedDays.length) {
          if (panel.dataset.daysTouched === '1') {
            if (undoStack.length) undoStack.pop();
            toast('Escolha ao menos um dia da semana', true);
            return;
          }
        } else if (selectedDays.length === 7 && iv === 1) {
          applyInput.freq = 'daily';
          applyInput.intervalo = 1;
        } else {
          applyInput.days = selectedDays;
        }
      }
      const res = applyTaskRepeat(t, applyInput);
      if (!res.ok) {
        if (undoStack.length) undoStack.pop();
        const msg = res.error === 'invalid_interval' ? 'Intervalo deve ser de 1 a 52' : (res.error === 'until_before_start' ? 'A data "até" precisa ser igual ou posterior à data da tarefa' : 'Repetição inválida');
        toast(msg, true);
        return;
      }
      if (btn.closest && btn.closest('#taskSheet')) openEdits.delete('tsr_' + t.id);
      const n = res.created.length;
      const prefix = res.scheduledToday ? 'Agendada para hoje · ' : '';
      if (n > 0) toast(prefix + 'Repete ' + recurrenceLabel(res.rec) + ' · ' + n + ' próxima' + (n > 1 ? 's' : '') + ' agendada' + (n > 1 ? 's' : '') + (res.nextDate ? ' (próxima em ' + fmtPtBrDate(res.nextDate) + ')' : ''));
      else if (res.nextDate) toast(prefix + 'Repete ' + recurrenceLabel(res.rec) + ' · próxima em ' + fmtPtBrDate(res.nextDate));
      else toast(prefix + 'Repete ' + recurrenceLabel(res.rec));
      break;
    }
    case 'stopRepeat': {
      if (!t) break;
      const det = (typeof stopTaskRecurrenceDetails === 'function') ? stopTaskRecurrenceDetails(t) : {stopped: stopTaskRecurrence(t), removedIds: []};
      if (btn.closest && btn.closest('#taskSheet')) openEdits.delete('tsr_' + t.id);
      toast(det.removedIds.length ? ('Repetição encerrada · ' + det.removedIds.length + ' futura' + (det.removedIds.length > 1 ? 's' : '') + ' removida' + (det.removedIds.length > 1 ? 's' : '')) : 'Repetição encerrada');
      break;
    }
    case 'del': if (!t) break; if (S.timer && S.timer.taskId === id) stopTimer(); if (t.recurrence && typeof recordSeriesExdate === 'function') recordSeriesExdate(t); if (window.__sync && window.__sync.markDeleted) window.__sync.markDeleted('tasks', id); S.trash = S.trash || []; S.trash.unshift({id: uid(), task: t, deletedAt: Date.now()}); S.tasks = S.tasks.filter(x => x.id !== id); if (focusTaskId === id) { focusTaskId = null; document.getElementById('focusOverlay')?.remove(); } if (typeof taskSheetId !== 'undefined' && taskSheetId === id) closeTaskSheet(true); break;
    case 'sdel': {
      if (!t) break;
      const sb = (t.subs||[]).find(x => x.id === sub); if (!sb) break;
      sb.deletedAt = Date.now(); touch(t);
      // v98 (K24): excluir a subtarefa ativa move o timer para a próxima pendente.
      reconcileTimerSub(t, sb.id);
      // v94: excluir de dentro do modo foco atualiza o overlay na hora
      if (typeof renderFocus === 'function' && document.getElementById('focusOverlay')) { save(); renderFocus(); return; }
      break;
    }
    case 'subUp': {if (!t) break; moveSubTo(t, sub, subIndex(t, sub) - 1); break;}
    case 'subDown': {if (!t) break; moveSubTo(t, sub, subIndex(t, sub) + 1); break;}
    case 'qa': {const el = $('#qa'); if (el && el.value.trim()) {const t = addQuick(dv(el.dataset.d), el.value); if (t) el.value = '';} break;}
    case 'bulk': {const el = $('#bulk'); if (el && el.value.trim()) {addBulk(dv(btn.dataset.d), el.value); el.value = '';} break;}
    case 'copyAiPrompt': copyTxt(aiNewTaskPrompt()); return;
    case 'openAiPaste': if (typeof closeQuickAddSheet === 'function') closeQuickAddSheet(true); showAiTaskSheet('', btn.dataset.d); return;
    case 'closeAiTask': closeAiTaskSheet(); return;
    case 'aiTaskMergeFlat': mergeAiTaskPreviewAsSubtasks(); return;
    case 'aiTaskSave': saveAiTasks(); return;
    case 'copyTaskForAI': {const tt = T(id); if (!tt) return; copyTxt(aiTaskContext(tt)); return;}
    case 'setEnergy': setEnergy(currentEnergySlot(), btn.dataset.e); break;
    case 'toggleLabelsFilter': filterState.showLabels = !filterState.showLabels; render(); return;
    case 'toggleLabelFilter': {const lid = btn.dataset.id; if (filterState.labels.includes(lid)) filterState.labels = filterState.labels.filter(x => x !== lid); else filterState.labels.push(lid); render(); return;}
    case 'clearFilters': filterState = {text:'', type:'', area:'', proj:'', labels:[], showLabels:false}; render(); return;
    case 'focusMode': if (!t) break; openFocus(t.id); return;
    case 'closeFocus': closeFocus(); return;
    case 'closeFocusCancel': document.getElementById('closeFocusModal')?.remove(); return;
    case 'closeFocusStop': document.getElementById('closeFocusModal')?.remove(); stopTimer(); focusTaskId = null; document.getElementById('focusOverlay')?.remove(); return;
    case 'closeFocusConfirm': {
      document.getElementById('closeFocusModal')?.remove();
      const tt = S.tasks.find(x => x.id === S.timer?.taskId);
      const sub = S.timer?.subId && tt?.subs.find(s => s.id === S.timer.subId);
      const lbl = sub ? sub.t : tt?.t || 'tarefa';
      focusTaskId = null;
      document.getElementById('focusOverlay')?.remove();
      toast('Timer continua em ' + lbl.slice(0,30) + ' · controle pela barra');
      return;
    }
    case 'quickFocusStart': {
      if (typeof audioCtx === 'function') audioCtx();
      if (S.timer) {
        openFocus(S.timer.taskId || (typeof FREE_FOCUS_ID !== 'undefined' ? FREE_FOCUS_ID : '__free__'));
        return;
      }
      const durSel = document.getElementById('quickFocusDur');
      const v = durSel ? durSel.value : '';
      if (v && v !== 'custom') focusTargetMin = Math.max(1, Math.min(240, Math.round(+v || 25)));
      openFocus(typeof FREE_FOCUS_ID !== 'undefined' ? FREE_FOCUS_ID : '__free__');
      if (v !== 'custom') {
        startTimer(null, null, focusTargetMin);
        renderFocus();
        beep('done');
      } else {
        setTimeout(() => { const inp = document.getElementById('focusCustomMin'); if (inp) { inp.focus(); inp.select?.(); } }, 60);
      }
      return;
    }
    case 'focusStart': {
      if (typeof audioCtx === 'function') audioCtx();
      const customInp = document.getElementById('focusCustomMin');
      if (customInp && customInp.value.trim()) {
        const cv = Math.max(1, Math.min(240, Math.round(+customInp.value || 0)));
        if (cv > 0) focusTargetMin = cv;
      }
      const isFreeStart = !focusTaskId || focusTaskId === (typeof FREE_FOCUS_ID !== 'undefined' ? FREE_FOCUS_ID : '__free__');
      const task = isFreeStart ? null : T(focusTaskId);
      if (!isFreeStart && !task) break;
      const firstPending = task ? (task.subs||[]).filter(s => !s.d && !s.deletedAt).sort((a,b) => (a.order||0)-(b.order||0))[0] : null;
      const hadTimer = !!S.timer;
      startTimer(task ? task.id : null, firstPending ? firstPending.id : null, focusTargetMin);
      renderFocus();
      if (!hadTimer && S.timer && S.timer.targetMin > 0) {
        beep('done');
        const ft = document.getElementById('focusTime');
        if (ft) {
          ft.classList.remove('focus-starting');
          void ft.offsetWidth;
          ft.classList.add('focus-starting');
          setTimeout(() => ft.classList.remove('focus-starting'), 650);
        }
      }
      return;
    }
    case 'focusPause': pauseTimer(); return;
    case 'focusResume': if (typeof audioCtx === 'function') audioCtx(); resumeTimer(); return;
    case 'focusGoToActiveTimer': if (S.timer) openFocus(S.timer.taskId || (typeof FREE_FOCUS_ID !== 'undefined' ? FREE_FOCUS_ID : '__free__')); return;
    case 'focusStopAndStartHere': {
      if (typeof audioCtx === 'function') audioCtx();
      const isFreeStart = !focusTaskId || focusTaskId === (typeof FREE_FOCUS_ID !== 'undefined' ? FREE_FOCUS_ID : '__free__');
      const task = isFreeStart ? null : T(focusTaskId);
      if (!isFreeStart && !task) break;
      stopTimer();
      const firstPending = task ? (task.subs||[]).filter(s => !s.d && !s.deletedAt).sort((a,b) => (a.order||0)-(b.order||0))[0] : null;
      startTimer(task ? task.id : null, firstPending ? firstPending.id : null, focusTargetMin);
      renderFocus();
      if (S.timer && S.timer.targetMin > 0) {
        beep('done');
        const ft = document.getElementById('focusTime');
        if (ft) {
          ft.classList.remove('focus-starting');
          void ft.offsetWidth;
          ft.classList.add('focus-starting');
          setTimeout(() => ft.classList.remove('focus-starting'), 650);
        }
      }
      return;
    }
    case 'focusSkip': advancePhase(false); return;
    case 'focusSkipRest': advancePhase(false); return;
    case 'focusPinPiP': if (typeof toggleFocusPiP === 'function') toggleFocusPiP(); return;
    case 'focusSetCustomTarget': {
      const inp = document.getElementById('focusCustomMin');
      const cv = inp ? Math.round(+inp.value || 0) : 0;
      if (cv < 1 || cv > 240) { toast('Informe entre 1 e 240 min', true); return; }
      focusTargetMin = cv;
      renderFocus();
      toast('Duração: ' + cv + 'min');
      return;
    }
    case 'focusContinue': continueFocus(); return;
    case 'focusStartFromRest': if (typeof audioCtx === 'function') audioCtx(); startFocusFromRest(+btn.dataset.m || 25); return;
    case 'focusSwitchToggle': S.cfg.focusSwitchHidden = !S.cfg.focusSwitchHidden; save(); if (focusTaskId) renderFocus(); return;
    case 'focusRest': if (typeof audioCtx === 'function') audioCtx(); startRest(btn.dataset.long === '1', +btn.dataset.min || 0); return;
    case 'focusStop': stopTimer(); if (focusTaskId) renderFocus(); return;
    case 'focusCompleteYes': {
      document.getElementById('focusCompleteModal')?.remove();
      window.__focusCompletePausedTimer = false;
      const ft = T(id) || T(focusTaskId);
      if (ft) completeTaskInFocus(ft);
      return;
    }
    case 'focusDone': {
      const ft = T(focusTaskId);
      if (ft) completeTaskInFocus(ft);
      return;
    }
    case 'focusCompleteNo': {
      document.getElementById('focusCompleteModal')?.remove();
      if (window.__focusCompletePausedTimer) {
        window.__focusCompletePausedTimer = false;
        try { resumeTimer(); } catch (e) {}
      }
      return;
    }
    case 'focusSetTarget': focusTargetMin = +btn.dataset.m; renderFocus(); return;
    case 'focusSelectSub': {
      const task = T(focusTaskId);
      if (!task) break;
      const subId = btn.dataset.sub;
      if (!subId) break;
      if (S.timer && S.timer.taskId === task.id) {
        if (S.timer.subId === subId) return; // já é a etapa ativa: não reinicia o segmento
        switchTimerSub(subId);
        renderFocus();
        toast('Etapa alterada');
      } else {
        startTimer(task.id, subId, focusTargetMin);
        renderFocus();
      }
      return;
    }
    case 'qaJob': {
      const el = $('#qaJob'); if (!el || !el.value.trim()) break;
      const res = addJobFromInput(el.value);
      if (!res.ok) {
        if (res.reason === 'dupe') toast('Essa vaga já está na lista', true);
        else if (res.reason === 'urlOnly') {el.value = ''; openJobFormWithUrl(res.url); toast('Link guardado — falta cliente e vaga'); return;}
        break;
      }
      el.value = '';
      toast(res.warnings.length ? res.warnings[0] : 'Vaga adicionada' + (res.job.url ? ' · link ✓' : ''), res.warnings.length > 0);
      break;
    }
    case 'jobAddLink': {
      if (!id) break;
      openEdits.add(id);
      render();
      const el = document.querySelector('[data-p="applications:' + id + ':url"]');
      if (el) {
        try {el.focus({preventScroll: true});} catch (e) {el.focus();}
        if (el.scrollIntoView) el.scrollIntoView({block: 'center', behavior: 'smooth'});
      }
      return;
    }
    case 'jobOpenApply': {
      const app = S.applications.find(x => x.id === id);
      if (!app || !app.url) break;
      try { window.open(app.url, '_blank', 'noopener'); } catch (e) {}
      if (app.stage === 'prospect') {changeJobStage(app, 'applied');}
      else toast('Vaga aberta');
      break;
    }
    case 'jobBulkAnalyze': {
      jobBulkPreview = parseJobLines(V('jobBulkText'));
      if (!jobBulkPreview.length) {toast('Cole uma vaga por linha', true); jobBulkPreview = null;}
      render(); return;
    }
    case 'jobBulkAdd': {
      if (!jobBulkPreview) jobBulkPreview = parseJobLines(V('jobBulkText'));
      const add = jobBulkPreview.filter(r => r.job && !r.dupe && !r.error);
      const skipped = jobBulkPreview.length - add.length;
      if (!add.length) {toast('Nada para adicionar', true); break;}
      add.forEach(r => S.applications.push(r.job));
      if (window.__atelierDraftClear) window.__atelierDraftClear('job:bulk');
      jobBulkPreview = null;
      toast(add.length + ' vaga' + (add.length > 1 ? 's' : '') + ' adicionada' + (add.length > 1 ? 's' : '') + (skipped ? ' · ' + skipped + ' ignorada' + (skipped > 1 ? 's' : '') : ''));
      break;
    }
    case 'jobAreaAdd': {const v = V('jobAreaNew').trim(); if (!v) break; const list = jobAreas().slice(); if (!list.includes(v)) list.push(v); S.cfg.jobAreas = list; save(); render(); return;}
    case 'jobAreaDel': {const v = btn.dataset.v || ''; S.cfg.jobAreas = jobAreas().filter(a => a !== v); save(); render(); return;}
    case 'jobSubareaAdd': {const v = V('jobSubareaNew').trim(); if (!v) break; const list = jobSubareas().slice(); if (!list.includes(v)) list.push(v); S.cfg.jobSubareas = list; save(); render(); return;}
    case 'jobSubareaDel': {const v = btn.dataset.v || ''; S.cfg.jobSubareas = jobSubareas().filter(a => a !== v); save(); render(); return;}
    case 'jobPlatformAdd': {const v = V('jobPlatformNew').trim(); if (!v) break; const list = jobPlatforms().slice(); if (!list.includes(v)) list.push(v); S.cfg.jobPlatforms = list; save(); render(); return;}
    case 'jobPlatformDel': {const v = btn.dataset.v || ''; S.cfg.jobPlatforms = jobPlatforms().filter(a => a !== v); save(); render(); return;}
    case 'jobAddFull': {const client = V('jClient'); if (!client) {toast('Cliente obrigatório', true); return;} S.applications.push(mkJob({client, role: V('jRole'), url: V('jUrl'), platform: V('jPlatform'), area: V('jArea'), subarea: V('jSubarea'), ticket: +V('jTicket') || 0, priority: +V('jPriority') || 1, contactName: V('jContact'), contactInfo: V('jContactInfo'), notes: V('jNotes')})); if (window.__atelierDraftClear) window.__atelierDraftClear('job:'); break;}
    case 'jobApply': {const app = S.applications.find(x => x.id === id); if (app && app.stage === 'prospect') {changeJobStage(app, 'applied'); closeJobFollowUpSheet(); toast('✓ Aplicada');} break;}
    case 'jobFollowUp': {const app = S.applications.find(x => x.id === id); if (app) recordJobInteraction(app); break;}
    case 'jobView': {
      const v = btn.dataset.v || 'active';
      jobFilter.view = v;
      if (v === 'ghosted') { jobFilter.stage = 'ghosted'; }
      else if (v === 'all') { jobFilter.stage = 'all'; jobFilter.ghostSub = 'all'; }
      else { jobFilter.stage = 'active'; jobFilter.ghostSub = 'all'; }
      render(); return;
    }
    case 'jobGhostSub': { jobFilter.ghostSub = btn.dataset.v || 'all'; render(); return; }
    case 'jobClearFilters': { jobFilter = {view:'active', stage:'active', ghostSub:'all', area:'', priority:'all', platform:'', text:''}; render(); return; }
    case 'jobOpenFu': { if (id) openJobFollowUpSheet(id, btn.dataset.mode || ''); return; }
    case 'jobQuickResponded': { if (id) openJobFollowUpSheet(id, 'responded'); return; }
    case 'closeJobFu': { closeJobFollowUpSheet(); return; }
    case 'jobFuTpl': {
      const app = S.applications.find(x => x.id === id);
      const ta = document.getElementById('jfuMsg');
      if (app && ta) {
        ta.value = jobFollowUpTemplateText(app, btn.dataset.tpl);
        document.querySelectorAll('#jobFollowUpSheet [data-a="jobFuTpl"]').forEach(b => {
          const on = b === btn; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
      }
      return;
    }
    case 'jobFuCopyMsg': {
      const ta = document.getElementById('jfuMsg');
      if (ta && ta.value) copyTxt(ta.value);
      return;
    }
    case 'jobCopyContact': {
      const app = S.applications.find(x => x.id === id);
      if (app && app.contactInfo) copyTxt(app.contactInfo);
      return;
    }
    case 'jobAddContactFocus': {
      const sheetDet = document.querySelector('#jobFollowUpSheet #jfuEditDetails');
      if (sheetDet && id) {
        sheetDet.open = true;
        openEdits.add('jfue_' + id);
        const el = sheetDet.querySelector('[data-p="applications:' + id + ':contactInfo"]');
        if (el) { try { el.focus({preventScroll:true}); } catch (e) { el.focus(); } if (el.scrollIntoView) el.scrollIntoView({block:'center', behavior:'smooth'}); }
        return;
      }
      closeJobFollowUpSheet();
      if (!id) return;
      openEdits.add(id); render();
      const el = document.querySelector('[data-p="applications:' + id + ':contactInfo"]');
      if (el) { try { el.focus({preventScroll:true}); } catch (e) { el.focus(); } if (el.scrollIntoView) el.scrollIntoView({block:'center', behavior:'smooth'}); }
      return;
    }
    case 'jobFuEditDetails': {
      const sheetDet = document.querySelector('#jobFollowUpSheet #jfuEditDetails');
      if (sheetDet && id) {
        sheetDet.open = true;
        openEdits.add('jfue_' + id);
        if (sheetDet.scrollIntoView) sheetDet.scrollIntoView({block:'start', behavior:'smooth'});
        return;
      }
      closeJobFollowUpSheet();
      if (!id) return;
      openEdits.add(id); render();
      const el = document.querySelector('[data-eid="' + id + '"]');
      if (el && el.scrollIntoView) el.scrollIntoView({block:'center', behavior:'smooth'});
      return;
    }
    case 'jobFuNextDays': {
      const inp = document.getElementById('jfuNextDays');
      if (inp) inp.value = String(btn.dataset.days || '0');
      document.querySelectorAll('#jobFollowUpSheet [data-a="jobFuNextDays"]').forEach(b => b.classList.toggle('on', b === btn));
      return;
    }
    case 'jobRespStage': {
      const inp = document.getElementById('jfuRespStage');
      if (inp) inp.value = String(btn.dataset.stage || 'screening');
      document.querySelectorAll('#jobFollowUpSheet [data-a="jobRespStage"]').forEach(b => b.classList.toggle('on', b === btn));
      return;
    }
    case 'jobFollowUpSubmit': {
      const app = S.applications.find(x => x.id === id);
      if (!app) break;
      const note = ((document.getElementById('jfuNote') || {}).value || '').trim();
      const daysVal = parseInt(((document.getElementById('jfuNextDays') || {}).value || '0'), 10) || 0;
      let nextDate = '';
      if (daysVal > 0) { const d = new Date(); d.setDate(d.getDate() + daysVal); nextDate = iso(d); }
      const channel = app.contactInfo ? (isValidEmail(app.contactInfo) ? 'email' : (isDiscordHandle(app.contactInfo) ? 'discord' : 'outro')) : '';
      recordJobInteraction(app, { note, channel, nextDate });
      closeJobFollowUpSheet();
      break;
    }
    case 'jobResponded': {
      const app = S.applications.find(x => x.id === id);
      if (!app) break;
      const stage = btn.dataset.stage || ((document.getElementById('jfuRespStage') || {}).value || 'screening');
      const note = ((document.getElementById('jfuNote') || {}).value || '').trim();
      markJobResponded(app, stage, note);
      closeJobFollowUpSheet();
      break;
    }
    case 'jobSnooze': {
      const app = S.applications.find(x => x.id === id);
      if (!app) break;
      const target = btn.dataset.days || ((document.getElementById('jfuSnoozeDate') || {}).value || '');
      if (!target) { toast('Escolha uma data para adiar', true); return; }
      snoozeJobFollowUp(app, target);
      closeJobFollowUpSheet();
      break;
    }
    case 'jobSnoozeQuick': {
      const app = S.applications.find(x => x.id === id);
      if (app) snoozeJobFollowUp(app, btn.dataset.days || 3);
      break;
    }
    case 'jobSheetStage': {
      const app = S.applications.find(x => x.id === id);
      const sel = document.getElementById('jfuStage');
      if (!app || !sel || !sel.value) { toast('Escolha um estágio', true); return; }
      changeJobStage(app, sel.value);
      closeJobFollowUpSheet();
      break;
    }
    case 'jobCreateTask': {const app = S.applications.find(x => x.id === id); if (app) { createFollowUpTask(app); closeJobFollowUpSheet(); } break;}
    case 'jobConvert': {
      const app = S.applications.find(x => x.id === id); if (!app || app.projectId) break;
      const proj = mkProject({n: `${app.client} — ${app.role || 'Projeto'}`, area: 'Carreira', due: '', reward:'', billingType: app.ticket ? 'fixed' : 'none', billingValue: app.ticket || 0, currency: 'BRL', completedAt: null});
      S.projects.push(proj);
      app.projectId = proj.id; touch(app);
      toast('Projeto criado: ' + proj.n);
      break;
    }
    case 'jobExportJson': {
      const payload = exportJobsPayload(alive(S.applications));
      const json = JSON.stringify(payload, null, 2);
      const filename = 'atelier-vagas-' + iso(new Date()) + '.json';
      if (downloadJSON(filename, json)) toast(payload.vagas.length + ' vaga(s) exportada(s) em JSON');
      else { copyTxt(json); toast('JSON das vagas copiado'); }
      return;
    }
    case 'jobImportJson': {
      const inp = document.getElementById('jobImportFile');
      if (inp) inp.click();
      return;
    }
    case 'jobDel': if (!confirm('Excluir vaga? Ela vai para o lixo.')) return; closeJobFollowUpSheet(); softDelete('applications', id); break;
    case 'reviewJobFollowUp': {const app = S.applications.find(x => x.id === id); if (app) recordJobInteraction(app); break;}
    case 'reviewJobSnooze': {const app = S.applications.find(x => x.id === id); if (app) snoozeJobFollowUp(app, 7); break;}
    case 'contactView': contactView[btn.dataset.type] = btn.dataset.mode; orbitSelectedId = null; saveContactView(); render(); return;
    case 'toggleTagFilter': {const tp = btn.dataset.type, tag = btn.dataset.tag; const arr = contactFilterState[tp].tags; if (arr.includes(tag)) contactFilterState[tp].tags = arr.filter(x => x !== tag); else contactFilterState[tp].tags.push(tag); render(); return;}
    case 'clearTagFilter': contactFilterState[btn.dataset.type].tags = []; render(); return;
    case 'contactFavFilter': {
      const tp = btn.dataset.type;
      contactFilterState[tp].fav = !contactFilterState[tp].fav;
      render(); return;
    }
    case 'contactInvestFilter': {
      const tp = btn.dataset.type;
      const v = btn.dataset.v || 'all';
      contactFilterState[tp].priority = (contactFilterState[tp].priority === v && v !== 'all') ? 'all' : v;
      render(); return;
    }
    case 'contactCycleInvest': {
      if (!c) break;
      const cur = (c.priority === 0 || c.priority === 2) ? c.priority : 1;
      const next = (cur + 1) % 3;
      c.priority = next;
      touch(c);
      const inv = contactInvestMeta(next, c.type);
      toast(inv.label);
      break;
    }
    case 'contactCopySocial': {
      if (!c || !c.url) return;
      const parsed = parseSocialLink(c.url);
      copyTxt((parsed && parsed.copyText) || c.url);
      return;
    }
    case 'clearContactFilters': {
      const tp = btn.dataset.type;
      contactFilterState[tp] = {text:'', cat:'', status:'all', tags:[], sort:'score', priority:'all', fav:false};
      render(); return;
    }
    case 'cAdd': {const type = btn.dataset.type; const n = V('cN_' + type); if (!n) {toast('Nome obrigatório', true); return;} const cad = +V('cCadence_' + type) || (type === 'pro' ? 30 : 21); const tags = tagList(V('cTags_' + type) || ''); const prioRaw = V('cPriority_' + type); const priority = ['0','1','2'].includes(String(prioRaw)) ? +prioRaw : 1; S.contacts.push(mkContact({n, type, cat: V('cCat_' + type) || (type === 'pro' ? 'Prospect' : 'Conhecido'), priority, where: V('cWhere_' + type), url: V('cUrl_' + type), role: V('cRole_' + type), birthday: V('cBirthday_' + type), interests: V('cInterests_' + type), context: V('cContext_' + type), notes: V('cNotes_' + type), lastConversation: V('cLastConv_' + type), nextAction: V('cNextAction_' + type), cadence: cad, tags})); if (window.__atelierDraftClear) window.__atelierDraftClear('contact:' + type + ':'); if (typeof entitySheet !== 'undefined' && entitySheet && entitySheet.kind === 'newContact') closeEntitySheet(true); toast(type === 'pro' ? 'Contato adicionado' : 'Pessoa adicionada'); break;}
    case 'contactSend': {if (!c) break; logInteraction(c, 'out', 'msg', ''); toast('Enviei · +' + (c.cadence || 30) + 'd'); break;}
    case 'contactReceive': {if (!c) break; logInteraction(c, 'in', 'msg', ''); toast('Resposta registrada'); break;}
    case 'contactConvert': {
      if (!c || c.clientId) break;
      const projs = alive(S.clients);
      const name = prompt('Nome do cliente (criar novo ou digitar existente):', c.n);
      if (!name) break;
      let existing = projs.find(x => x.n.toLowerCase() === name.toLowerCase());
      if (existing) {c.clientId = existing.id; touch(c); toast('Vinculado a cliente: ' + existing.n);}
      else {const cl = mkClient({n: name}); S.clients.push(cl); c.clientId = cl.id; touch(c); toast('Cliente criado: ' + name);}
      break;
    }
    case 'contactSnooze': {if (!c) break; showSnoozeMenu(c.id); return;}
    case 'snoozeApply': {if (!c) break; const days = +btn.dataset.days || 7; const reason = btn.dataset.reason || 'other'; snoozeContact(c, days, reason); closeSnoozeMenu(); toast('Adiado ' + days + 'd'); break;}
    case 'contactUnsnooze': {if (!c) break; c.snoozedUntil = ''; c.snoozeReason = ''; touch(c); toast('Adiamento cancelado'); break;}
    case 'contactClearWaiting': {if (!c) break; c.waitingFor = false; c.waitingSince = null; touch(c); toast('Cancelado'); break;}
    case 'contactLog': {if (!c) break; openInteractionSheet(c.id); return;}
    case 'contactOrbitClick': {
      if (!c) break;
      // O5: 1º toque abre o mini-card; 2º toque (ou "Abrir na lista") vai para a lista.
      if (orbitSelectedId === c.id) { openOrbitContact(c); return; }
      orbitSelectedId = c.id;
      render();
      // O5: no mobile o mini-card fica acima do SVG; garante que ele apareça
      // sem tirar o usuário do contexto da órbita. No teclado, devolve o foco
      // ao nó (o render recria o SVG).
      setTimeout(() => {
        const mini = document.querySelector('.orbit-mini');
        if (mini && mini.scrollIntoView) mini.scrollIntoView({block: 'nearest'});
        const node = document.querySelector('g[data-a="contactOrbitClick"][data-id="' + c.id + '"]');
        if (node && node.focus) { try { node.focus({preventScroll: true}); } catch (e) { node.focus(); } }
      }, 0);
      return;
    }
    case 'contactOrbitOpen': if (!c) break; openOrbitContact(c); return;
    case 'contactOrbitClose': orbitSelectedId = null; render(); return;
    case 'contactOrbitFav': {
      if (!c) break;
      const on = toggleOrbitFavorite(c.id);
      save(); render();
      toast(on ? '★ Favorito' : 'Favorito removido');
      return;
    }
    case 'orbitRing': case 'contactOrbitRing': {
      const tp = btn.dataset.type || 'pro';
      const d = +btn.dataset.depth || 0;
      orbitDepthFilter[tp] = orbitDepthFilter[tp] === d ? 0 : d;
      orbitSelectedId = null;
      render();
      setTimeout(() => {
        const ring = document.querySelector('.orbit-ring-hit[data-depth="' + d + '"]');
        if (ring && ring.focus) { try { ring.focus({preventScroll: true}); } catch (e) { ring.focus(); } }
      }, 0);
      return;
    }
    case 'cDel': if (!confirm('Excluir contato? Ele vai para o lixo.')) return; softDelete('contacts', id); if (typeof entitySheet !== 'undefined' && entitySheet && entitySheet.kind === 'contact' && entitySheet.id === id) closeEntitySheet(true); break;
    case 'cArchive': {if (!c) break; c.archived = !c.archived; touch(c); toast(c.archived ? 'Contato arquivado' : 'Contato restaurado'); break;}
    case 'projView': {
      projView = btn.dataset.kind === 'course' ? 'course' : 'project';
      projAddOpen = false;
      render();
      return;
    }
    case 'toggleProjAdd': {
      projAddOpen = !projAddOpen;
      render();
      if (projAddOpen && projView !== 'course') setTimeout(() => {const el = document.getElementById('pn'); if (el) {try {el.focus({preventScroll:true});} catch (e) {el.focus();}}}, 0);
      return;
    }
    case 'padd': {const n = V('pn'); if (!n) break; S.projects.push(mkProject({n, area: V('pa') || 'Carreira', due: V('pdu'), reward: V('prw'), clientId: V('pclient') || ''})); projAddOpen = false; if (typeof entitySheet !== 'undefined' && entitySheet && entitySheet.kind === 'newProject') closeEntitySheet(true); toast('Projeto criado'); break;}
    case 'paddCourse': {
      const n = V('cn'); if (!n) break;
      const type = ['grad','free','self'].includes(V('ctype')) ? V('ctype') : 'grad';
      S.projects.push(mkProject({
        n, area: '', kind: 'course',
        study: mkStudy({inst: V('cinst'), type, term: V('cterm'), teacher: V('cteacher')})
      }));
      projAddOpen = false;
      if (typeof entitySheet !== 'undefined' && entitySheet && entitySheet.kind === 'newProject') closeEntitySheet(true);
      toast('Disciplina criada');
      break;
    }
    case 'evalAdd': {
      const p = S.projects.find(x => x.id === id);
      if (!p || p.kind !== 'course') break;
      if (!p.study || typeof p.study !== 'object') p.study = mkStudy();
      if (!Array.isArray(p.study.evals)) p.study.evals = [];
      p.study.evals.push({id: uid(), t: '', date: '', w: 0, max: 100, got: null});
      openEdits.add('pe_' + p.id);
      touch(p);
      break;
    }
    case 'evalDel': {
      const p = S.projects.find(x => x.id === id);
      const evId = btn.dataset.ev;
      if (!p || p.kind !== 'course' || !evId) break;
      if (!p.study || !Array.isArray(p.study.evals)) break;
      p.study.evals = p.study.evals.filter(ev => ev && ev.id !== evId);
      touch(p);
      break;
    }
    case 'pdel': {
      const p = S.projects.find(x => x.id === id);
      const isCourse = p && p.kind === 'course';
      if (!confirm(isCourse ? 'Excluir disciplina? Ela vai para o lixo.' : 'Excluir projeto? Ele vai para o lixo.')) return;
      softDelete('projects', id);
      if (typeof entitySheet !== 'undefined' && entitySheet && entitySheet.kind === 'project' && entitySheet.id === id) closeEntitySheet(true);
      break;
    }
    case 'claim': {const p = S.projects.find(x => x.id === id); if (p) {p.claimed = true; touch(p);} break;}
    case 'parch': {
      const p = S.projects.find(x => x.id === id);
      if (p) {
        p.archived = !p.archived;
        touch(p);
        if (p.archived) openEdits.add('projArchived'); else openEdits.delete('projArchived');
        const isCourse = p.kind === 'course';
        toast(p.archived ? (isCourse ? 'Disciplina arquivada' : 'Projeto arquivado') : (isCourse ? 'Disciplina restaurada' : 'Projeto restaurado'));
      }
      break;
    }
    case 'cm': cal = new Date(cal.getFullYear(), cal.getMonth() + (+i), 1); break;
    /* --- Metas científicas (v198 / v199 rascunho persistente) --- */
    case 'goalToggleFilters': goalFiltersOpen = !goalFiltersOpen; render(); return;
    case 'goalClearFilters': goalFilter = {year:'all', horizon:'all', kind:'all', area:'', status:'active', text:''}; render(); return;
    case 'goalToggleAdd': goalAddOpen = !goalAddOpen; render(); if (goalAddOpen) setTimeout(() => { const el = document.getElementById('gn'); if (el) el.focus(); }, 0); return;
    case 'goalDraftKind': {
      goalDraftKind = btn.dataset.kind || 'milestone';
      if (typeof draftSet === 'function') draftSet('goal:kind', goalDraftKind);
      render();
      if (typeof entitySheet !== 'undefined' && entitySheet && entitySheet.kind === 'newGoal') renderEntitySheet(true, true);
      return;
    }
    case 'goalDiscardDraft': {
      if (window.__atelierDraftClear) window.__atelierDraftClear('goal:');
      goalDraftKind = 'milestone';
      openEdits.delete('goalWoopComposer');
      toast('Rascunho limpo');
      render();
      if (typeof entitySheet !== 'undefined' && entitySheet && entitySheet.kind === 'newGoal') renderEntitySheet(true, true);
      return;
    }
    case 'goalFilterYear': goalFilter.year = btn.dataset.v || 'all'; render(); return;
    case 'goalFilterHorizon': goalFilter.horizon = btn.dataset.v || 'all'; render(); return;
    case 'goalFilterKind': goalFilter.kind = btn.dataset.v || 'all'; render(); return;
    case 'goalFilterStatus': goalFilter.status = btn.dataset.v || 'active'; render(); return;
    case 'goalOpenCheckIn': goalCheckInId = goalCheckInId === id ? null : id; goalContribId = null; render(); return;
    case 'goalOpenContrib': goalContribId = goalContribId === id ? null : id; goalCheckInId = null; render(); return;
    case 'goalCloseInline': goalCheckInId = null; goalContribId = null; render(); return;
    case 'gadd': {
      const parsePtNum = raw => { const n = Number(String(raw == null ? '' : raw).trim().replace(',', '.')); return isFinite(n) ? n : 0; };
      const tt = V('gn'); if (!tt) { toast('Escreva um título claro para a meta', true); return; }
      const kindEl = document.getElementById('gHorizon');
      const rawLines = (document.getElementById('gInitMilestones') || {}).value || '';
      const initMs = rawLines.split('\n').map(x => x.trim()).filter(Boolean).map((mt, mi) => ({id: uid(), t: mt, d: false, due: '', order: mi, doneAt: null}));
      const yrVal = V('gYear');
      const skVal = V('gSkillId');
      const draftedKind = (typeof draftGet === 'function' && draftGet('goal:kind')) || goalDraftKind || 'milestone';
      const gNew = mkGoal({
        t: tt,
        kind: draftedKind,
        horizon: kindEl ? kindEl.value : 'quarter',
        year: yrVal ? +yrVal : null,
        area: V('gArea') || '',
        due: V('gd') || '',
        outcome: V('gOutcome') || '',
        obstacle: V('gObstacle') || '',
        ifThen: V('gIfThen') || '',
        targetVal: Math.max(0, parsePtNum(V('gTargetVal'))),
        currentVal: Math.max(0, parsePtNum(V('gCurrentVal'))),
        unit: V('gUnit') || '',
        currency: V('gCurrency') || 'BRL',
        url: V('gUrl') || '',
        leadAction: V('gLeadAction') || '',
        leadPerWeek: Math.max(0, Math.round(parsePtNum(V('gLeadPerWeek')))),
        parentId: V('gParentId') || '',
        milestones: initMs,
        skillIds: skVal ? [skVal] : []
      });
      goalSyncProgressField(gNew);
      S.goals.push(gNew);
      if (window.__atelierDraftClear) window.__atelierDraftClear('goal:');
      goalDraftKind = 'milestone';
      openEdits.delete('goalWoopComposer');
      goalAddOpen = false;
      if (typeof goalMatchesFilter === 'function' && !goalMatchesFilter(gNew)) {
        if (goalFilter.status !== 'active' && goalFilter.status !== 'all') goalFilter.status = 'active';
        const gy = typeof goalEffectiveYear === 'function' ? goalEffectiveYear(gNew) : gNew.year;
        if (goalFilter.year !== 'all' && ((goalFilter.year === 'none' && gy) || (goalFilter.year !== 'none' && String(gy || '') !== String(goalFilter.year)))) goalFilter.year = 'all';
        if (goalFilter.horizon !== 'all' && gNew.horizon !== goalFilter.horizon) goalFilter.horizon = 'all';
        if (goalFilter.kind !== 'all' && gNew.kind !== goalFilter.kind) goalFilter.kind = 'all';
        if (goalFilter.area && gNew.area !== goalFilter.area) goalFilter.area = '';
      }
      if (typeof entitySheet !== 'undefined' && entitySheet && entitySheet.kind === 'newGoal') closeEntitySheet(true);
      toast('Meta criada');
      save(); render();
      if (typeof celebrate === 'function') celebrate('goalStep', { label: 'Nova meta criada!' });
      return;
    }
    case 'gdel': if (!confirm('Excluir meta? Ela vai para o lixo.')) return; softDelete('goals', id); if (typeof entitySheet !== 'undefined' && entitySheet && entitySheet.kind === 'goal' && entitySheet.id === id) closeEntitySheet(true); break;
    case 'gpin': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      if (!g.pinned && goalPinnedCount() >= 3) { toast('Máximo de 3 metas em foco (ciência: menos metas = mais execução)', true); return; }
      g.pinned = !g.pinned; touch(g);
      toast(g.pinned ? 'Fixada no foco do ciclo' : 'Removida do foco');
      break;
    }
    case 'gdone': {
      const g = (S.goals || []).find(x => x.id === id); if (!g || g.status === 'done') break;
      const orig = (typeof fxOrigin === 'function') ? fxOrigin(btn) : {};
      g.status = 'done'; g.pinned = false; g.p = 100; g.completedAt = Date.now(); touch(g);
      const res = awardGoalXp(g);
      toast('Meta concluída!' + (res.awarded ? ' · +' + res.xp + ' XP' : ''));
      save(); render();
      if (typeof pulseXpBar === 'function') pulseXpBar(res.xp, res.leveledUp);
      if (typeof celebrate === 'function') {
        celebrate('goal', { x: orig.x, y: orig.y, title: g.t, xp: res.xp, kind: g.kind });
        if (res.leveledUp) celebrate('levelup', { level: res.newLv, delayMs: 650 });
      }
      return;
    }
    case 'greopen': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      g.status = 'active'; g.completedAt = null; goalSyncProgressField(g); touch(g);
      toast('Meta reaberta');
      break;
    }
    case 'gpause': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      g.status = g.status === 'paused' ? 'active' : 'paused';
      if (g.status === 'paused') g.pinned = false;
      touch(g); toast(g.status === 'paused' ? 'Meta pausada' : 'Meta retomada');
      break;
    }
    case 'garch': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      g.status = g.status === 'archived' ? 'active' : 'archived';
      if (g.status === 'archived') g.pinned = false;
      touch(g); toast(g.status === 'archived' ? 'Meta arquivada' : 'Meta restaurada');
      break;
    }
    case 'gstep': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      const delta = Number(btn.dataset.delta || 0);
      const orig = (typeof fxOrigin === 'function') ? fxOrigin(btn) : {};
      g.currentVal = Math.max(0, num(g.currentVal) + delta);
      goalSyncProgressField(g); touch(g);
      if (delta > 0 && typeof celebrate === 'function') celebrate('goalStep', { x: orig.x, y: orig.y, label: '+' + delta + (g.unit ? ' ' + g.unit : '') });
      break;
    }
    case 'gcontrib': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      const scope = (btn.closest && btn.closest('#entitySheet')) || document;
      const amtEl = scope.querySelector('#gcAmt_' + id) || document.getElementById('gcAmt_' + id);
      const amtRaw = btn.dataset.amt != null ? btn.dataset.amt : ((amtEl || {}).value || '');
      const amt = Number(String(amtRaw).replace(',', '.'));
      if (!isFinite(amt) || amt === 0) { toast('Informe um valor válido para o aporte', true); return; }
      const orig = (typeof fxOrigin === 'function') ? fxOrigin(btn) : {};
      const noteEl = scope.querySelector('#gcNote_' + id) || document.getElementById('gcNote_' + id);
      const note = ((noteEl || {}).value || '').trim();
      g.contributions = Array.isArray(g.contributions) ? g.contributions : [];
      g.contributions.push({id: uid(), date: iso(new Date()), amount: amt, note});
      g.currentVal = Math.max(0, num(g.currentVal) + amt);
      goalSyncProgressField(g); touch(g);
      if (window.__atelierDraftClear) {
        window.__atelierDraftClear('goalcard:cAmt:' + id);
        window.__atelierDraftClear('goalcard:cNote:' + id);
      }
      goalContribId = null;
      toast(g.p >= 100 && g.status !== 'done' ? '100% alcançado! Toque em ✓ para concluir a meta' : ('Aporte registrado: ' + fmtMoney(amt, g.currency || 'BRL')));
      if (amt > 0 && typeof celebrate === 'function') celebrate('goalStep', { x: orig.x, y: orig.y, label: '+' + fmtMoney(amt, g.currency || 'BRL') });
      break;
    }
    case 'glead': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      const orig = (typeof fxOrigin === 'function') ? fxOrigin(btn) : {};
      g.leadLogs = Array.isArray(g.leadLogs) ? g.leadLogs : [];
      g.leadLogs.push({id: uid(), date: iso(new Date()), week: goalCurrentWeekIso(), count: 1, note: ''});
      goalSyncProgressField(g); touch(g);
      toast('Ação registrada nesta semana');
      if (typeof celebrate === 'function') celebrate('goalStep', { x: orig.x, y: orig.y, label: '+1 esta semana' });
      break;
    }
    case 'gcheckin': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      const scope = (btn.closest && btn.closest('#entitySheet')) || document;
      const orig = (typeof fxOrigin === 'function') ? fxOrigin(btn) : {};
      const confEl = scope.querySelector('#gciConf_' + id) || document.getElementById('gciConf_' + id);
      const noteEl = scope.querySelector('#gciNote_' + id) || document.getElementById('gciNote_' + id);
      const conf = (confEl || {}).value || 'on_track';
      const note = ((noteEl || {}).value || '').trim();
      g.confidence = conf;
      goalSyncProgressField(g);
      g.checkIns = Array.isArray(g.checkIns) ? g.checkIns : [];
      g.checkIns.push({id: uid(), at: Date.now(), confidence: conf, note, p: g.p});
      touch(g);
      if (window.__atelierDraftClear) window.__atelierDraftClear('goalcard:ciNote:' + id);
      goalCheckInId = null;
      toast('Check-in salvo');
      if (typeof celebrate === 'function') celebrate('goalStep', { x: orig.x, y: orig.y, label: 'Check-in ✓' });
      break;
    }
    case 'gmadd': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      const scope = (btn.closest && btn.closest('#entitySheet')) || document;
      const inp = scope.querySelector('[data-gmadd="' + id + '"]') || document.querySelector('[data-gmadd="' + id + '"]');
      const txt = inp ? inp.value.trim() : ''; if (!txt) return;
      g.milestones = Array.isArray(g.milestones) ? g.milestones : [];
      g.milestones.push({id: uid(), t: txt, d: false, due: '', order: g.milestones.length, doneAt: null});
      goalSyncProgressField(g); touch(g);
      if (window.__atelierDraftClear) window.__atelierDraftClear('goalcard:msAdd:' + id);
      if (inp) inp.value = '';
      break;
    }
    case 'gmtog': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      const m = (g.milestones || []).find(x => x.id === btn.dataset.m); if (!m) break;
      const orig = (typeof fxOrigin === 'function') ? fxOrigin(btn) : {};
      m.d = !m.d; m.doneAt = m.d ? Date.now() : null;
      let res = { awarded: false, xp: 0, leveledUp: false, newLv: 0 };
      if (m.d) res = awardGoalMilestoneXp(g, m);
      goalSyncProgressField(g); touch(g);
      if (m.d) {
        if (g.p >= 100 && g.status !== 'done') toast('Todos os marcos concluídos! Toque em ✓ para celebrar a meta');
        else if (res.awarded) toast('Marco concluído · +' + res.xp + ' XP');
        if (typeof pulseXpBar === 'function' && res.awarded) pulseXpBar(res.xp, res.leveledUp);
        if (typeof celebrate === 'function') {
          celebrate('goalStep', { x: orig.x, y: orig.y, label: res.awarded ? 'Marco ✓ +' + res.xp + ' XP' : 'Marco ✓', xp: res.xp });
          if (res.leveledUp) celebrate('levelup', { level: res.newLv, delayMs: 320 });
        }
      }
      break;
    }
    case 'gmdel': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      g.milestones = (g.milestones || []).filter(x => x.id !== btn.dataset.m);
      goalSyncProgressField(g); touch(g);
      break;
    }
    case 'gmup': case 'gmdown': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      const arr = (g.milestones || []).slice().sort((x, y) => (x.order || 0) - (y.order || 0));
      const idx = arr.findIndex(x => x.id === btn.dataset.m);
      const nidx = idx + (a === 'gmup' ? -1 : 1);
      if (idx < 0 || nidx < 0 || nidx >= arr.length) return;
      [arr[idx], arr[nidx]] = [arr[nidx], arr[idx]];
      arr.forEach((x, ix) => { x.order = ix; });
      g.milestones = arr; touch(g);
      break;
    }
    case 'gmToTask': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      const m = (g.milestones || []).find(x => x.id === btn.dataset.m); if (!m) break;
      const tk = goalCreateLinkedTask(g, {title: m.t, day: todayI()});
      if (tk) toast('Marco enviado para Hoje');
      break;
    }
    case 'gToTask': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      const tk = goalCreateLinkedTask(g, {day: todayI()});
      if (tk) toast('Tarefa criada em Hoje');
      break;
    }
    case 'gLinkProj': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      const scope = (btn.closest && btn.closest('#entitySheet')) || document;
      const sel = scope.querySelector('#gAddProj_' + id) || document.getElementById('gAddProj_' + id);
      const ref = sel ? sel.value : ''; if (!ref) return;
      g.projectIds = Array.isArray(g.projectIds) ? g.projectIds : [];
      if (!g.projectIds.includes(ref)) { g.projectIds.push(ref); g.linksAt = Date.now(); }
      touch(g);
      break;
    }
    case 'gUnlinkProj': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      g.projectIds = (g.projectIds || []).filter(x => x !== btn.dataset.ref);
      g.linksAt = Date.now();
      touch(g);
      break;
    }
    case 'gLinkSkill': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      const scope = (btn.closest && btn.closest('#entitySheet')) || document;
      const sel = scope.querySelector('#gAddSkill_' + id) || document.getElementById('gAddSkill_' + id);
      const ref = sel ? sel.value : ''; if (!ref) return;
      g.skillIds = Array.isArray(g.skillIds) ? g.skillIds : [];
      if (!g.skillIds.includes(ref)) { g.skillIds.push(ref); g.linksAt = Date.now(); }
      touch(g);
      break;
    }
    case 'gUnlinkSkill': {
      const g = (S.goals || []).find(x => x.id === id); if (!g) break;
      g.skillIds = (g.skillIds || []).filter(x => x !== btn.dataset.ref);
      g.linksAt = Date.now();
      touch(g);
      break;
    }
    case 'taskUnlinkGoal': {
      const gid = btn.dataset.gid;
      if (id && gid && typeof setTaskGoalLink === 'function' && setTaskGoalLink(id, gid, false)) {
        toast('Meta desvinculada');
      }
      break;
    }
    case 'gTemplate': {
      const tpl = btn.dataset.tpl;
      const yNow = new Date().getFullYear();
      let gTpl = null;
      if (tpl === 'purchase') {
        gTpl = mkGoal({t: 'Reserva para upgrade do setup', kind: 'purchase', horizon: 'year', year: yNow, area: 'Trabalho', due: yNow + '-12-15', targetVal: 4500, currentVal: 0, currency: 'BRL', outcome: 'Trabalhar mais rápido e com mais conforto.', obstacle: 'Gastos impulsivos no fim do mês', ifThen: 'Se receber um projeto pago, então reservo 15% na hora.', leadAction: 'Separar aporte mensal', leadPerWeek: 1});
      } else if (tpl === 'quarter') {
        gTpl = mkGoal({t: 'Fechar ciclo de 90 dias do portfólio', kind: 'milestone', horizon: 'quarter', year: yNow, area: 'Carreira', outcome: 'Ter portfólio forte para fechar projetos melhores.', obstacle: 'Perfeccionismo atrasando a publicação', ifThen: 'Se eu travar no polimento, então publico a versão 80% hoje.', leadAction: 'Avançar 1 bloco de portfólio', leadPerWeek: 3, milestones: [{id: uid(), t: 'Selecionar 3 projetos principais', d: false, due: '', order: 0, doneAt: null}, {id: uid(), t: 'Escrever estudos de caso curtos', d: false, due: '', order: 1, doneAt: null}, {id: uid(), t: 'Publicar e divulgar', d: false, due: '', order: 2, doneAt: null}]});
      } else if (tpl === 'habit') {
        gTpl = mkGoal({t: 'Rotina consistente de prospecção', kind: 'habit', horizon: 'quarter', year: yNow, area: 'Negócio', outcome: 'Manter pipeline ativo sem depender de sorte.', obstacle: 'Dias cheios de edição', ifThen: 'Se a manhã estiver lotada, então envio ao menos 1 mensagem após o almoço.', leadAction: 'Bloco de prospecção', leadPerWeek: 4});
      } else if (tpl === 'career') {
        gTpl = mkGoal({t: 'Subir nível profissional em ' + (yNow + 1), kind: 'learning', horizon: 'multi', year: yNow + 1, area: 'Carreira', outcome: 'Conquistar projetos recorrentes e maior valor por hora.', obstacle: 'Estudar sem aplicar em peças reais', ifThen: 'Se eu assistir uma aula, então aplico em 1 exercício curto no mesmo dia.', leadAction: 'Prática deliberada', leadPerWeek: 2, milestones: [{id: uid(), t: 'Definir trilha de estudo principal', d: false, due: '', order: 0, doneAt: null}, {id: uid(), t: 'Entregar 2 estudos práticos', d: false, due: '', order: 1, doneAt: null}]});
      }
      if (gTpl) {
        goalSyncProgressField(gTpl);
        S.goals.push(gTpl);
        openEdits.add('ge_' + gTpl.id);
        toast('Modelo adicionado — ajuste os detalhes');
      }
      break;
    }
    case 'skillPeriod': skillsFilter = btn.dataset.v; break;
    case 'skillAdd': {const n = V('skillN'); if (!n) break; const newSkill = mkSkill(n, V('skillC') || '#6f8de0'); newSkill.order = S.skills.length; S.skills.push(newSkill); break;}
    case 'skillArch': {const s = S.skills.find(x => x.id === id); if (s) {s.archived = true; touch(s);} break;}
    case 'skillRestore': {const s = S.skills.find(x => x.id === id); if (s) {s.archived = false; touch(s);} break;}
    case 'cmdAdd': {const n = V('cmdN'); if (!n) break; const newCmd = mkCommand(n, V('cmdCat') || 'Geral', ''); newCmd.order = S.commands.length; S.commands.push(newCmd); break;}
    case 'cmdAddFull': {const n = V('cmdN2'); if (!n) break; const newCmd = mkCommand(n, V('cmdCat2') || 'Geral', V('cmdCmd') || '', V('cmdEx') || ''); newCmd.order = S.commands.length; S.commands.push(newCmd); break;}
    case 'cmdDel': S.commands = S.commands.filter(x => x.id !== id); break;
    case 'cmdUp': case 'cmdDown': {const sorted = [...S.commands].sort((a,b) => (a.order||0)-(b.order||0)); const idx = sorted.findIndex(x => x.id === id); const nidx = idx + (a === 'cmdUp' ? -1 : 1); if (idx < 0 || nidx < 0 || nidx >= sorted.length) break; [sorted[idx], sorted[nidx]] = [sorted[nidx], sorted[idx]]; sorted.forEach((x, ix) => x.order = ix); S.commands = sorted; break;}
    case 'reviewToggle': {const check = btn.dataset.check; S.cfg.reviewChecks = S.cfg.reviewChecks || {}; const wIso = iso(weekStart()); if (!S.cfg.reviewChecks[wIso]) S.cfg.reviewChecks[wIso] = {}; S.cfg.reviewChecks[wIso][check] = !S.cfg.reviewChecks[wIso][check]; break;}
    case 'reviewComplete': {const tt = T(id); if (tt) {tt.done = true; tt.doneAt = Date.now(); tt.next = false; touch(tt); awardTaskXp(tt); try { if (typeof recordGoalTaskCheckIn === 'function') recordGoalTaskCheckIn(tt); } catch (e) { console.error('goal checkin error', e); } try { createNextOccurrence(tt); } catch (e) {} if (S.timer && S.timer.taskId === tt.id) stopTimer();} break;}
    case 'reviewArchive': if (window.__sync && window.__sync.markDeleted) window.__sync.markDeleted('tasks', id); S.tasks = S.tasks.filter(x => x.id !== id); break;
    case 'reviewArchiveProj': {const p = S.projects.find(x => x.id === id); if (p) {p.archived = true; touch(p);} break;}
    case 'reviewContactDone': {if (c) logInteraction(c, 'out'); break;}
    case 'reviewContactSnooze': {if (c) snoozeContact(c, 7, 'not-a-good-moment'); break;}
    case 'reviewSavePriority': {S.cfg.weekPriority = S.cfg.weekPriority || {}; S.cfg.weekPriority[iso(weekStart())] = {text: V('reviewPriority'), savedAt: Date.now()}; toast('Salvo'); break;}
    case 'closeSnooze': closeSnoozeMenu(); return;
    case 'closeInteraction': closeInteractionSheet(); return;
    case 'trashRestore': {
      const type = btn.dataset.type;
      if (type === 'trash') {
        const tr = (S.trash||[]).find(x => x.task && x.task.id === id);
        if (tr) {
          // v96/v179: remove eventual duplicata do mesmo id e faz `touch` antes de
          // voltar — sem isso o LWW do push descartava a restauração.
          S.tasks = S.tasks.filter(x => x.id !== tr.task.id);
          touch(tr.task);
          if (tr.task.recurrence && typeof clearSeriesExdate === 'function') clearSeriesExdate(tr.task);
          S.tasks.push(tr.task);
          S.trash = S.trash.filter(x => x.id !== tr.id);
        }
      } else restoreItem(type, id);
      toast('Restaurado');
      break;
    }
    case 'trashDelete': {
      const type = btn.dataset.type;
      if (!confirm('Excluir permanentemente? Não pode ser desfeito.')) return;
      if (type === 'trash') {S.trash = (S.trash||[]).filter(x => !(x.task && x.task.id === id));}
      else hardDelete(type, id);
      toast('Excluído permanentemente');
      break;
    }
    case 'trashEmpty': {
      if (!confirm('Esvaziar lixo? Todos os itens deletados serão removidos permanentemente.')) return;
      if (!confirm('Confirmar mais uma vez: isso não pode ser desfeito.')) return;
      ['projects','clients','contacts','applications','skills','goals'].forEach(k => {S[k] = (S[k]||[]).filter(x => !x.deletedAt);});
      S.trash = [];
      toast('Lixo esvaziado');
      break;
    }
    case 'agentExec': { const raw = (document.getElementById('agentCmd') || {}).value || ''; const res = (typeof agentBridgeRun === 'function') ? agentBridgeRun(raw) : { ok: false, error: { code: 'agent_unavailable', message: 'Ponte do agente indisponível.' } }; if (typeof agentBridgeShow === 'function') agentBridgeShow(JSON.stringify(res, null, 2)); return; }
    case 'agentCopy': { const out = (typeof window !== 'undefined' && window.__agentBridgeOut) || ''; if (out) { copyTxt(out); toast('Retorno copiado'); } return; }
    case 'cpj': copyTxt(JSON.stringify(S)); S.cfg.lastBackupAt = Date.now(); save(); renderBackupBanner(); toast('Copiado'); return;
    case 'dl': {
      const filename = 'atelier-backup-' + iso(new Date()) + '.json';
      const content = JSON.stringify(S, null, 1);

      const fallbackDownload = () => {
        if (!downloadJSON(filename, content)) {
          toast('Download indisponível', true);
          copyTxt(content);
        } else {
          S.cfg.lastBackupAt = Date.now(); save(); renderBackupBanner(); toast('Backup baixado');
        }
      };

      // Mobile moderno: usa navigator.share (menu nativo de "Salvar em…").
      // 💡 Fallback para download tradicional se o navegador não suportar compartilhar arquivos.
      if (navigator.canShare) {
        try {
          const file = new File([content], filename, { type: 'application/json' });
          if (navigator.canShare({ files: [file] })) {
            navigator.share({ title: 'Backup Ateliê', files: [file] })
              .then(() => { S.cfg.lastBackupAt = Date.now(); save(); renderBackupBanner(); toast('Backup salvo'); })
              .catch(err => { console.warn(err); fallbackDownload(); });
            return;
          }
        } catch(e) {}
      }
      fallbackDownload();
      return;
    }
    case 'clrDone': {
      const targets = dayTasks(day).filter(t => isDone(t) && !isClearedFromDone(t) && isRecentCompletion(t));
      if (!targets.length) {toast('Nenhuma concluída para ocultar'); break;}
      const now = Date.now();
      const sameDay = targets.filter(t => t.doneAt && sameLocalDay(t.doneAt, now)).length;
      const older = targets.length - sameDay;
      let msg = 'Ocultar as tarefas concluídas deste dia?';
      if (sameDay && !older) msg += '\nElas saem da lista, mas continuam contando no tempo e no progresso de hoje. O Histórico não muda.';
      else if (!sameDay && older) msg += '\nElas saem da lista e do progresso/estimativa da semana. O Gasto real e o Histórico continuam.';
      else msg += '\nAs concluídas hoje continuam nos números; as de dias anteriores saem do progresso/estimativa. O Gasto real e o Histórico continuam.';
      if (!confirm(msg)) return;
      S.clearedDone = S.clearedDone || {};
      targets.forEach(t => { S.clearedDone[t.id] = now; });
      break;
    }
    case 'showClearedDone': {
      // v166 — só devolve ao board a semana atual e a anterior; o resto fica no Histórico.
      const hidden = dayTasks(day).filter(t => isDone(t) && isClearedFromDone(t) && isRecentCompletion(t));
      if (!hidden.length) {toast('Nenhuma concluída oculta recente'); break;}
      const undoAt = -Date.now(); // v185: negativo marca "desfeito" e sincroniza; delete sumia só neste aparelho
      hidden.forEach(t => { S.clearedDone[t.id] = undoAt; });
      toast('Concluídas recentes restauradas');
      break;
    }
    case 'imp': doImport(V('imp')); return;
    default: finishDeferred(); return;
  }
  save(); render();
  if (keyboardNav || fromSide || fromFlyout) focusNavActive(btn.dataset.t);
});

/* --- COLAR BLOCO DA IA NA BARRA RÁPIDA (v160) ---
   Só intercepta quando o texto tem envelope/checklist com subtarefas; um
   título normal continua sendo colado no input como antes. */
document.addEventListener('paste', ev => {
  const qa = ev.target;
  if (!qa || (qa.id !== 'qa' && qa.id !== 'qaSheetInput')) return;
  const text = ev.clipboardData && ev.clipboardData.getData('text');
  if (!text || typeof looksLikeAiTaskBlock !== 'function' || !looksLikeAiTaskBlock(text)) return;
  ev.preventDefault();
  const dest = qa.id === 'qaSheetInput' ? quickAddSheetDay : qa.dataset.d;
  if (qa.id === 'qaSheetInput' && typeof closeQuickAddSheet === 'function') closeQuickAddSheet(true);
  showAiTaskSheet(text, dest);
}, true);

/* --- MUDANÇA EM INPUTS/SELECTS (inclusive os data-p) --- */
document.addEventListener('change', ev => {
  const el = ev.target;
  if (el.id === 'logoInput') {
    const file = el.files[0]; if (!file) return;
    if (file.size > 500*1024) {toast('Máx 500KB', true); el.value = ''; return;}
    if (!/^image\/(png|svg\+xml|webp)$/.test(file.type)) {toast('Use PNG, SVG ou WEBP', true); el.value = ''; return;}
    const reader = new FileReader();
    reader.onload = () => {snapshot(); S.cfg.logo = reader.result; save(); applyLogo(); render(); toast('Logo atualizada');};
    reader.onerror = () => toast('Erro ao ler arquivo', true);
    reader.readAsDataURL(file);
    el.value = '';
    return;
  }
  if (el.id === 'importFileInput') {
    const file = el.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { doImport(reader.result); el.value = ''; };
    reader.onerror = () => { toast('Erro ao ler arquivo', true); el.value = ''; };
    reader.readAsText(file);
    return;
  }
  if (el.id === 'jobImportFile') {
    const file = el.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        snapshot();
        const res = importJobsPayload(parsed);
        if (!res.ok) { undoStack.pop(); toast(res.error || 'JSON de vagas inválido', true); el.value = ''; return; }
        save(); render();
        const parts = [];
        if (res.added) parts.push(res.added + ' importada' + (res.added > 1 ? 's' : ''));
        if (res.updated) parts.push(res.updated + ' atualizada' + (res.updated > 1 ? 's' : ''));
        if (res.skipped) parts.push(res.skipped + ' já existente' + (res.skipped > 1 ? 's' : ''));
        toast(parts.length ? parts.join(' · ') : 'Nenhuma vaga válida no arquivo');
      } catch (err) {
        toast('JSON inválido: ' + err.message, true);
      }
      el.value = '';
    };
    reader.onerror = () => { toast('Erro ao ler arquivo', true); el.value = ''; };
    reader.readAsText(file);
    return;
  }
  if (el.dataset.areaColor) {const a = S.areas.find(x => x.id === el.dataset.areaColor); if (a) {a.color = el.value; touch(a); save(); render();} return;}
  if (el.dataset.areaName) {const a = S.areas.find(x => x.id === el.dataset.areaName); if (a) {a.n = el.value.trim() || a.n; touch(a); save(); render();} return;}
  if (el.dataset.a === 'setCustomAccent') {snapshot(); S.cfg.accentColor = el.value; applyTheme(); save(); render(); toast('Accent: ' + el.value); return;}
  if (el.id === 'autoPriorityToggle') {S.cfg.autoPriority = el.checked; save(); refreshTaskList(); return;}
  if (el.id === 'autoPriorityToggleSheet') {S.cfg.autoPriority = el.checked; save(); render(); return;}
  if (el.matches && el.matches('[data-repeat-freq], [data-repeat-interval], [data-repeat-until]')) {
    refreshRepeatPanelPreview(el.closest('.repeat-panel'), { fromCustom: true });
    return;
  }
  if (el.id === 'filterType') {filterState.type = el.value; refreshTaskList(); return;}
  if (el.id === 'filterArea') {filterState.area = el.value; refreshTaskList(); return;}
  if (el.id === 'filterProj') {filterState.proj = el.value; refreshTaskList(); return;}
  if (el.id === 'filterTypeSheet') {filterState.type = el.value; render(); return;}
  if (el.id === 'filterAreaSheet') {filterState.area = el.value; render(); return;}
  if (el.id === 'filterProjSheet') {filterState.proj = el.value; render(); return;}
  if (el.id === 'goalFilterArea') {goalFilter.area = el.value; render(); return;}
  if (el.id === 'jobFilterStage') {
    jobFilter.stage = el.value;
    if (el.value === 'ghosted') jobFilter.view = 'ghosted';
    else if (el.value === 'all') { jobFilter.view = 'all'; jobFilter.ghostSub = 'all'; }
    else if (el.value === 'active') { jobFilter.view = 'active'; jobFilter.ghostSub = 'all'; }
    else if (JOB_TERMINAL.includes(el.value)) { jobFilter.view = 'all'; jobFilter.ghostSub = 'all'; }
    else if (jobFilter.view === 'ghosted' || jobFilter.view === 'all') { jobFilter.view = 'active'; jobFilter.ghostSub = 'all'; }
    render(); return;
  }
  if (el.id === 'jobFilterPriority') {jobFilter.priority = el.value; render(); return;}
  if (el.id === 'jobFilterPlatform') {jobFilter.platform = el.value; render(); return;}
  if (el.id === 'jobFilterArea') {jobFilter.area = el.value; render(); return;}
  if (el.id && el.id.startsWith('contactCatFilter_')) {const type = el.id.replace('contactCatFilter_',''); contactFilterState[type].cat = el.value; render(); return;}
  if (el.id && el.id.startsWith('contactStatusFilter_')) {const type = el.id.replace('contactStatusFilter_',''); contactFilterState[type].status = el.value; render(); return;}
  if (el.id && el.id.startsWith('contactPriorityFilter_')) {const type = el.id.replace('contactPriorityFilter_',''); contactFilterState[type].priority = el.value; render(); return;}
  if (el.id && el.id.startsWith('contactSortFilter_')) {const type = el.id.replace('contactSortFilter_',''); contactFilterState[type].sort = el.value; render(); return;}
  if (el.dataset.a === 'postpone') {const t = T(el.dataset.id); if (t && el.value) { if (el.value === 'custom') { const ans = (typeof window !== 'undefined' && window.prompt) ? window.prompt('Adiar para qual data? (dd/mm/aaaa)') : null; if (ans) { const isoD = parsePtBrDate(ans); if (isoD) { snapshot(); postponeTask(t, 'date:' + isoD); } else toast('Data inválida: use dd/mm/aaaa (ex.: 14/12/2026)', true); } } else { snapshot(); postponeTask(t, el.value); } } el.value = ''; return;}
  if (el.dataset.a === 'jobStage') {const app = S.applications.find(x => x.id === el.dataset.id); if (app && el.value) {snapshot(); changeJobStage(app, el.value); save(); render();} el.value = ''; return;}
  if (el.dataset.a === 'focusSwitch') {const nextId = el.value; el.value = ''; if (!nextId) return; if (S.timer) switchTimerTask(nextId); else {focusTaskId = nextId; renderFocus();} return;}
  if (el.dataset.a === 'quickFocusDur') {
    const v = el.value;
    if (v === 'custom') {
      openFocus(typeof FREE_FOCUS_ID !== 'undefined' ? FREE_FOCUS_ID : '__free__');
      setTimeout(() => { const inp = document.getElementById('focusCustomMin'); if (inp) { inp.focus(); inp.select?.(); } }, 60);
      return;
    }
    const m = Math.max(1, Math.min(240, Math.round(+v || 25)));
    focusTargetMin = m;
    return;
  }
  if (el.dataset.a === 'focusSub') {
    const t = S.tasks.find(x => x.id === focusTaskId);
    if (t) {
      const sb = el.dataset.sub ? (t.subs||[]).find(x => x.id === el.dataset.sub) : t.subs[+el.dataset.i];
      if (sb) {
        sb.d = el.checked;
        if (sb.d) awardSubXp(t, sb);
        if (sb.d && S.timer && S.timer.taskId === t.id && S.timer.subId === sb.id) {
          // conclui a subtarefa ativa: registra o segmento e avança para a próxima pendente
          const nextPending = activeSubs(t).filter(s => !s.d)[0];
          switchTimerSub(nextPending ? nextPending.id : null);
        }
        touch(t);
        save();
        renderFocus();
        // pergunta antes de concluir a tarefa principal (não conclui silenciosamente)
        if (sb.d && activeSubs(t).length && activeSubs(t).every(s => s.d)) {
          showFocusCompleteModal(t);
        }
      }
    }
    return;
  }
  if (el.dataset.c) {
    const key = el.dataset.c;
    if (['autoPriority','focusNoStop','themePalette'].includes(key)) S.cfg[key] = el.checked;
    else if (key === 'defaultFocus') {S.cfg[key] = +el.value || 25; if (!S.timer) focusTargetMin = S.cfg[key];}
    else if (key === 'usdRate') S.cfg[key] = +el.value || 5.2;
    else if (key === 'eurRate') S.cfg[key] = +el.value || 5.6;
    else if (key === 'primaryCurrency' || key === 'taskDensity') S.cfg[key] = el.value;
    else S.cfg[key] = Math.max(1, +el.value || 1);
    save(); render(); return;
  }
  if (el.dataset.skillTask) {const task = T(el.dataset.skillTask); if (!task) return; task.skills = task.skills || []; if (el.checked) {if (!task.skills.includes(el.dataset.skillId)) task.skills.push(el.dataset.skillId);} else task.skills = task.skills.filter(x => x !== el.dataset.skillId); touch(task); save(); render(); return;}
  if (el.dataset.labelTask) {const task = T(el.dataset.labelTask); if (!task) return; task.labels = task.labels || []; if (el.checked) {if (!task.labels.includes(el.dataset.labelId)) task.labels.push(el.dataset.labelId);} else task.labels = task.labels.filter(x => x !== el.dataset.labelId); touch(task); save(); render(); return;}
  if (el.dataset.eval) {
    const [pid, evId, field] = el.dataset.eval.split(':');
    const proj = (S.projects || []).find(x => x.id === pid);
    if (!proj || proj.kind !== 'course' || !proj.study || !Array.isArray(proj.study.evals)) return;
    const evObj = proj.study.evals.find(x => x && x.id === evId);
    if (!evObj) return;
    snapshot();
    if (field === 't') {
      evObj.t = String(el.value == null ? '' : el.value).trim();
    } else if (field === 'date') {
      const raw = String(el.value == null ? '' : el.value).trim();
      evObj.date = isIsoDate(raw) ? raw : '';
    } else if (field === 'w') {
      const n = Number(el.value);
      evObj.w = (el.value !== '' && isFinite(n)) ? Math.max(0, n) : 0;
    } else if (field === 'max') {
      const n = Number(el.value);
      evObj.max = (el.value !== '' && isFinite(n)) ? Math.max(0, n) : 0;
    } else if (field === 'got') {
      const raw = String(el.value == null ? '' : el.value).trim();
      if (raw === '') {
        evObj.got = null;
      } else {
        const n = Number(raw.replace(',', '.'));
        evObj.got = isFinite(n) ? n : null;
      }
    }
    touch(proj);
    save();
    const inEntitySheet = !!(el.closest && el.closest('#entitySheet'));
    const refocusEv = (document.activeElement === el && el.dataset && el.dataset.eval) ? el.dataset.eval : null;
    render();
    if (inEntitySheet && typeof renderEntitySheet === 'function') renderEntitySheet(true, true);
    if (refocusEv) {
      const nextEv = document.querySelector((inEntitySheet ? '#entitySheet ' : '') + '[data-eval="' + refocusEv.replace(/"/g, '\\"') + '"]');
      if (nextEv && typeof nextEv.focus === 'function') { try { nextEv.focus({preventScroll: true}); } catch (e) {} }
    }
    return;
  }
  if (el.dataset.taskGoalAdd) {
    const tid = el.dataset.taskGoalAdd, gid = el.value;
    if (tid && gid && typeof setTaskGoalLink === 'function') {
      snapshot();
      if (setTaskGoalLink(tid, gid, true)) { save(); toast('Tarefa associada à meta'); }
    }
    el.value = '';
    render();
    return;
  }
  const p = el.dataset.p;
  if (!p) return;
  const [col, id, key] = p.split(':');
  const obj = (S[col] || []).find(x => x.id === id); if (!obj) return;

  snapshot();

  if (col === 'projects' && key.startsWith('study.')) {
    const sk = key.slice(6);
    if (!obj.study || typeof obj.study !== 'object') obj.study = mkStudy();
    if (sk === 'total') {
      const numVal = Number(el.value);
      obj.study.total = (el.value !== '' && isFinite(numVal) && numVal > 0) ? numVal : 100;
      if (obj.study.min > obj.study.total) obj.study.min = obj.study.total;
    } else if (sk === 'min') {
      const numVal = Number(el.value);
      const tot = (isFinite(Number(obj.study.total)) && Number(obj.study.total) > 0) ? Number(obj.study.total) : 100;
      obj.study.min = (el.value !== '' && isFinite(numVal)) ? Math.max(0, Math.min(numVal, tot)) : Math.min(60, tot);
    } else if (sk === 'type') {
      obj.study.type = ['grad','free','self'].includes(el.value) ? el.value : 'grad';
    } else if (sk === 'inst' || sk === 'term' || sk === 'teacher') {
      obj.study[sk] = String(el.value == null ? '' : el.value).trim();
    }
    touch(obj);
    save(); render();
    return;
  }

  let v = el.value;
  if (el.type === 'number' || el.type === 'range') v = +v || 0;
  if (col === 'tasks' && key === 'pr') v = +v;
  if (col === 'applications' && key === 'priority') v = +v;
  if (col === 'contacts' && key === 'priority') v = +v;
  if (col === 'projects') {
    if (key === 'billingValue' || key === 'actualValue' || key === 'manualHours') {v = (v === '' || v == null) ? null : +v;}
  }
  if (key === 'day') v = dv(v);
  if (key === 'time') v = v || '';
  if (key === 'section') v = v || '';
  if (col === 'tasks' && key === 'proj' && v) {
    const pr = S.projects.find(x => x.id === v);
    if (pr && (pr.archived || pr.completedAt || pr.deletedAt)) {toast('Projeto concluído ou arquivado não pode ser associado', true); render(); return;}
  }
  /* ETAPA 1: campos da data real / prazo pt-BR (não são colunas cruas). */
  if (col === 'tasks' && key === 'day') { setTaskDate(obj, v == null ? null : isoForWeekday(+v, viewRefDate())); }
  else if (col === 'tasks' && key === 'scheduled_date') {
    if (v && !isIsoDate(v)) { toast('Data inválida.', true); render(); return; }
    setTaskDate(obj, v || null);
  }
  else if (col === 'tasks' && key === 'due_ptbr') {
    const raw = String(v == null ? '' : v).trim();
    if (!raw) obj.due = '';
    else { const isoD = parsePtBrDate(raw); if (!isoD) { toast('Prazo inválido: use dd/mm/aaaa (ex.: 14/12/2026)', true); render(); return; } obj.due = isoD; }
  }
  else if (col === 'contacts' && key === 'tagsStr') {obj.tags = tagList(v);}
  else if (col === 'goals') {
    if (key === 'year') obj.year = v === '' ? null : Math.round(+v || 0);
    else if (key === 'targetVal' || key === 'currentVal') obj[key] = Math.max(0, Number(String(v).replace(',', '.')) || 0);
    else if (key === 'leadPerWeek') obj.leadPerWeek = Math.max(0, Math.round(+v || 0));
    else obj[key] = v;
    if (key !== 'p' && typeof goalSyncProgressField === 'function') goalSyncProgressField(obj);
  }
  else if (col === 'applications' && key === 'followUpsDone') {
    const fd = Math.max(0, Math.round(Number(v) || 0));
    obj.followUpsDone = fd;
    if (fd >= JOB_FOLLOWUP_MAX) {
      obj.nextFollowUp = '';
      if (!isJobTerminal(obj)) changeJobStage(obj, 'ghosted', {silent: true});
    } else if (!isJobTerminal(obj) && obj.stage !== 'prospect' && !obj.nextFollowUp) {
      updateJobNextFollowUp(obj);
    }
  }
  else {obj[key] = v;}
  touch(obj);
  save();
  if (_pointerActionDown) _deferredBlurRender = true;
  else {
    // K49/v206: preserva o foco ao usar Tab/change dentro de formulários data-p (inclusive nos sheets).
    const inEntitySheet = !!(el.closest && el.closest('#entitySheet'));
    const inJobSheet = !!(el.closest && el.closest('#jobFollowUpSheet'));
    const refocusP = (document.activeElement === el && el.dataset && el.dataset.p) ? el.dataset.p : null;
    render();
    if (inEntitySheet && typeof renderEntitySheet === 'function') renderEntitySheet(true, true);
    if (refocusP) {
      const escP = refocusP.replace(/"/g, '\\"');
      const nextEl = (inEntitySheet ? document.querySelector('#entitySheet [data-p="' + escP + '"]')
        : inJobSheet ? document.querySelector('#jobFollowUpSheet [data-p="' + escP + '"]') : null)
        || document.querySelector('[data-p="' + escP + '"]');
      if (nextEl && typeof nextEl.focus === 'function') { try { nextEl.focus({preventScroll: true}); } catch (e) {} }
    }
  }
});

/* --- INPUT (busca/filtros com debounce) --- */
let searchDebounce = null;
document.addEventListener('input', ev => {
  if (ev.target.matches && ev.target.matches('[data-ptbr-date]')) {
    const masked = maskPtBrDateInput(ev.target.value);
    if (masked !== ev.target.value) { const pos = ev.target.selectionStart; ev.target.value = masked; try { ev.target.setSelectionRange(pos, pos); } catch (e) {} }
    return;
  }
  if (ev.target.matches && ev.target.matches('[data-repeat-interval]')) {
    refreshRepeatPanelPreview(ev.target.closest('.repeat-panel'), { fromCustom: true });
    return;
  }
  if (ev.target.id === 'searchInput') {
    const q = ev.target.value;
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => renderSearchResults(q), 150);
    return;
  }
  if (ev.target.id === 'filterText' || ev.target.id === 'filterTextSheet') {
    filterState.text = ev.target.value;
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      refreshTaskList();
      const fBtn = document.querySelector('.day-head-filter-btn');
      if (fBtn) {
        const cnt = (filterState.text ? 1 : 0) + (filterState.type ? 1 : 0) + (filterState.area ? 1 : 0) + (filterState.proj ? 1 : 0) + (filterState.labels || []).length;
        fBtn.classList.toggle('has-active', cnt > 0);
        let dot = fBtn.querySelector('.dh-filter-dot');
        if (cnt > 0) {
          if (!dot) { dot = document.createElement('span'); dot.className = 'dh-filter-dot'; fBtn.appendChild(dot); }
          dot.textContent = String(cnt);
        } else if (dot) { dot.remove(); }
      }
    }, 120);
  }
  if (ev.target.id === 'jobSearch') {jobFilter.text = ev.target.value; clearTimeout(searchDebounce); searchDebounce = setTimeout(() => {render(); const inp = document.getElementById('jobSearch'); if (inp) {inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);}}, 200);}
  if (ev.target.id && ev.target.id.startsWith('contactSearch_')) {const type = ev.target.id.replace('contactSearch_',''); contactFilterState[type].text = ev.target.value; clearTimeout(searchDebounce); searchDebounce = setTimeout(() => {render(); const inp = document.getElementById('contactSearch_' + type); if (inp) {inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);}}, 200);}
});

/* --- PILLS: preserva o grupo "+ Editar" aberto entre renders --- */
document.addEventListener('toggle', ev => {
  const d = ev.target;
  if (!d || !d.matches || !d.matches('details.pill-more')) return;
  const key = d.dataset.pillGroup;
  if (!key) return;
  if (d.open) openPillGroups.add(key); else openPillGroups.delete(key);
}, true);

/* R5 — setas navegam a paleta de busca; Enter abre a linha destacada. */
document.addEventListener('keydown', ev => {
  const el = ev.target;
  if (!el || el.id !== 'searchInput') return;
  if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
  const rows = [...document.querySelectorAll('#searchResults .search-result')];
  if (!rows.length) return;
  ev.preventDefault();
  const dir = ev.key === 'ArrowDown' ? 1 : -1;
  if (searchIndex < 0) searchIndex = dir > 0 ? 0 : rows.length - 1;
  else searchIndex = (searchIndex + dir + rows.length) % rows.length;
  rows.forEach((r, i) => r.classList.toggle('sel', i === searchIndex));
  if (rows[searchIndex].scrollIntoView) rows[searchIndex].scrollIntoView({block: 'nearest'});
}, true);
/* --- ENTER (adicionar rápido) --- */
document.addEventListener('keydown', ev => {
  if (ev.key !== 'Enter') return;
  if (ev.isComposing || ev.keyCode === 229) return; // composição/IME (teclado do celular)
  const el = ev.target;
  if (el.id === 'searchInput') {
    const rows = [...document.querySelectorAll('#searchResults .search-result')];
    const pick = rows[searchIndex >= 0 && searchIndex < rows.length ? searchIndex : 0];
    if (pick) pick.click();
    ev.preventDefault();
    return;
  }
  if (el.id === 'qaSheetInput') {
    const raw = el.value.trim();
    ev.preventDefault();
    if (!raw || isDuplicateSubmit('qaSheet:' + (quickAddSheetDay ?? 'q') + ':' + raw.toLowerCase(), 600)) return;
    const preSnap = JSON.stringify(S);
    const created = addQuick(quickAddSheetDay, raw);
    if (!created) return;
    const msg = finalizeQuickAddWithRepeat(created);
    undoStack.push(preSnap); if (undoStack.length > 30) undoStack.shift();
    el.value = ''; save(); render();
    toast(msg);
    const next = document.getElementById('qaSheetInput');
    if (next) next.focus();
    return;
  }
  if (el.id === 'qa' && el.value.trim() && isDuplicateSubmit('qa:' + dv(el.dataset.d) + ':' + el.value.trim().toLowerCase(), 600)) { ev.preventDefault(); return; }
  const preQaSnap = (el.id === 'qa' && el.value.trim()) ? JSON.stringify(S) : null;
  if (el.id === 'qa') {
    const t = el.value.trim() ? addQuick(dv(el.dataset.d), el.value) : null;
    ev.preventDefault();
    if (!t) return;                       // nada criado (ex.: só tokens) — mantém o texto
    if (preQaSnap) { undoStack.push(preQaSnap); if (undoStack.length > 30) undoStack.shift(); }
    el.value = ''; save(); render();
    const next = document.getElementById('qa');
    if (next) next.focus();                // continua no campo (e mantém o teclado no mobile)
  }
  else if (el.id === 'qaJob') {
    ev.preventDefault();
    if (!el.value.trim()) return;
    const res = addJobFromInput(el.value);
    if (!res.ok) {
      if (res.reason === 'dupe') toast('Essa vaga já está na lista', true);
      else if (res.reason === 'urlOnly') {el.value = ''; openJobFormWithUrl(res.url); toast('Link guardado — falta cliente e vaga');}
      return;
    }
    el.value = ''; save(); render();
    if (res.warnings.length) toast(res.warnings[0], true);
    const next = document.getElementById('qaJob');
    if (next) next.focus();
  }
  else if (el.id === 'qaJobSheet') {
    ev.preventDefault();
    document.querySelector('#entitySheet [data-a="qaJobSheet"]')?.click();
  }
  else if (el.id === 'clientN') {if (el.value.trim()) {snapshot(); S.clients.push(mkClient({n: el.value.trim()})); el.value=''; save(); render();} ev.preventDefault();}
  else if (el.dataset.a === 'sadd' && el.value.trim()) {
    const rawSub = el.value.trim();
    if (isDuplicateSubmit('sadd:' + el.dataset.id + ':' + rawSub.toLowerCase(), 600)) { ev.preventDefault(); return; }
    const t = T(el.dataset.id);
    if (t) {
      t.subs = t.subs || [];
      t.subs.push({id: uid(), t: rawSub, d:false, xpClaimed:false, est:0, order:t.subs.length, logs:[], deletedAt: null});
      // Mostra a subtarefa recém-criada mesmo quando a lista tem limite visual.
      if (typeof expandedSubs !== 'undefined') expandedSubs.add(t.id);
      if (typeof subsCollapsed !== 'undefined') subsCollapsed.delete(t.id);
      if (typeof subsShowAll !== 'undefined' && activeSubs(t).length > 5) subsShowAll.add(t.id);
      touch(t); el.value = ''; save();
      if (typeof focusTaskId !== 'undefined' && focusTaskId === t.id && document.getElementById('focusOverlay')) {
        renderFocus();
      } else if (typeof refreshTaskSubs !== 'function' || !refreshTaskSubs(t.id)) {
        render();
      }
      // O card não é mais recriado por inteiro; mesmo assim, garante o foco no
      // input após o patch do DOM (o renderFocus ainda recria o overlay).
      if (typeof focusSubAddInput === 'function') focusSubAddInput(t.id);
    }
    ev.preventDefault();
  }
  else if (el.dataset.pgadd && el.value.trim()) {const p = S.projects.find(x => x.id === el.dataset.pgadd); if (p) {snapshot(); p.goals = p.goals || []; p.goals.push({id: uid(), t: el.value.trim(), d:false, order:p.goals.length}); touch(p); el.value = ''; save(); render();} ev.preventDefault();}
  else if (el.dataset.gmadd && el.value.trim()) {const g = (S.goals || []).find(x => x.id === el.dataset.gmadd); if (g) {snapshot(); g.milestones = Array.isArray(g.milestones) ? g.milestones : []; g.milestones.push({id: uid(), t: el.value.trim(), d:false, due:'', order:g.milestones.length, doneAt:null}); if (typeof goalSyncProgressField === 'function') goalSyncProgressField(g); touch(g); if (window.__atelierDraftClear) window.__atelierDraftClear('goalcard:msAdd:' + el.dataset.gmadd); el.value = ''; save(); render();} ev.preventDefault();}
  else if (el.id && (el.id.startsWith('gcAmt_') || el.id.startsWith('gcNote_'))) { ev.preventDefault(); const gid = el.id.split('_').slice(1).join('_'); const scope = (el.closest && el.closest('#entitySheet')) || document; const b = scope.querySelector('[data-a="gcontrib"][data-id="' + gid + '"]:not([data-amt])'); if (b) b.click(); }
  else if (el.id && el.id.startsWith('gciNote_')) { ev.preventDefault(); const gid = el.id.slice('gciNote_'.length); const scope = (el.closest && el.closest('#entitySheet')) || document; const b = scope.querySelector('[data-a="gcheckin"][data-id="' + gid + '"]'); if (b) b.click(); }
  else if (el.id === 'gn' && el.value.trim()) { ev.preventDefault(); const scope = (el.closest && el.closest('#entitySheet')) || document; const b = scope.querySelector('[data-a="gadd"]'); if (b) b.click(); }
});

/* --- ATALHOS GLOBAIS DE TECLADO ---
   v102 (BUG 4): qualquer contexto de edição bloqueia TODOS os atalhos globais.
   A checagem olha o alvo do evento E o elemento com foco (teclado virtual/IME) e
   sobe até um `[contenteditable]` — campos de subtarefa/tarefa/busca/inline. */
function isEditableElement(el) {
  if (!el) return false;
  if (el.isContentEditable) return true;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return true;
  return !!(el.closest && el.closest('[contenteditable="true"]'));
}
function isEditingContext(ev) {
  if (!ev) return false;
  return !!(ev.isComposing || isEditableElement(ev.target) || isEditableElement(document.activeElement));
}
document.addEventListener('keydown', ev => {
  const tgt = ev.target;
  const ae = document.activeElement;
  // v100 (BUG 2) + v102 (BUG 4): o campo com foco manda, mesmo que o evento
  // chegue no body (teclado virtual/IME). Digitar nunca dispara atalho global.
  const isTyping = isEditingContext(ev);
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {ev.preventDefault(); openSearch(); return;}
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z' && !ev.shiftKey) {if (isTyping) return; ev.preventDefault(); undo(); return;}
  // Esc fecha a busca mesmo com o foco no input (o overlay abre com autofocus).
  if (ev.key === 'Escape' && document.getElementById('searchModal')) {ev.preventDefault(); closeSearch(); return;}
  // v160 — Esc fecha a prévia da IA mesmo com o foco no textarea.
  if (ev.key === 'Escape' && document.getElementById('aiTaskModal')) {ev.preventDefault(); closeAiTaskSheet(); return;}
  // v205/v206 — Esc fecha bottom sheets e folha de follow-up mesmo com foco em input interno (exceto quando edição inline/subtarefa já consumiu Esc).
  if (ev.key === 'Escape' && !ev.defaultPrevented) {
    if (typeof quickAddSheetOpen !== 'undefined' && quickAddSheetOpen) {ev.preventDefault(); closeQuickAddSheet(); return;}
    if (typeof weekFilterSheetOpen !== 'undefined' && weekFilterSheetOpen) {ev.preventDefault(); closeWeekFilterSheet(); return;}
    if (typeof taskSheetId !== 'undefined' && taskSheetId) {ev.preventDefault(); closeTaskSheet(); return;}
    if (typeof entitySheet !== 'undefined' && entitySheet) {ev.preventDefault(); closeEntitySheet(); return;}
    if (document.getElementById('jobFollowUpSheet')) {ev.preventDefault(); closeJobFollowUpSheet(); return;}
  }
  if (isTyping) return;
  // v191 — Ctrl+C / Ctrl+V para tarefas (fora de campos de texto, sem overlay aberto).
  // Ctrl+C copia o cartão sob o ponteiro, o último tocado ou o selecionado; Ctrl+V
  // cola no dia aberto da semana ou na Fila. Texto selecionado mantém a cópia nativa.
  if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey && (ev.key.toLowerCase() === 'c' || ev.key.toLowerCase() === 'v')) {
    if (tab !== 'week' && tab !== 'q') return;
    if (focusTaskId || document.querySelector('.search-modal, .shortcuts-modal, #aiTaskModal, #moreSheet.open')) return;
    if (ev.key.toLowerCase() === 'c') {
      let selText = '';
      try { selText = String(window.getSelection ? window.getSelection() : ''); } catch (e) {}
      if (selText) return;
      const activeCard = document.activeElement && document.activeElement.closest ? document.activeElement.closest('.card[data-card]') : null;
      const cand = selectedTaskId || hoveredTaskId || (activeCard && activeCard.dataset.card) || '';
      const task = cand && T(cand);
      if (!task) return;
      ev.preventDefault();
      copyTaskToClipboard(task);
      toast('Copiada: "' + taskClipShortTitle(task.t, 34) + '" · Ctrl+V cola no dia aberto');
      render();
      return;
    }
    const clip = (typeof getTaskClip === 'function') ? getTaskClip() : null;
    if (!clip) return;
    ev.preventDefault();
    const target = currentPasteTarget();
    snapshot();
    const copy = pasteTaskClip(target);
    if (!copy) { toast('Não foi possível colar a tarefa', true); return; }
    save(); render();
    toast('Colada em ' + pasteDateLabel(target));
    return;
  }
  // v159 — Ctrl+B expande/recolhe o menu lateral no desktop. Fica depois do
  // guard de digitação para não roubar o negrito de um campo contenteditable.
  if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey && ev.key.toLowerCase() === 'b') {
    if (!desktopNav()) return;
    ev.preventDefault();
    const next = !isSidebarCollapsed();
    setSidebarCollapsed(next);
    applySidebarLayout(sidebarSideState(), next);
    hideAreaMenu();
    renderSideNav();
    focusNavSelector('#sideNav [data-a="sideCollapse"]');
    return;
  }
  // R3 — Alt+1..6 salta para as 6 áreas (abre a última tela do grupo ou o padrão).
  if (ev.altKey && !ev.ctrlKey && !ev.metaKey) {
    const dm = /^(?:Digit|Numpad)([1-6])$/.exec(ev.code || '') || /^([1-6])$/.exec(ev.key || '');
    if (dm && NAV_GROUPS[+dm[1] - 1]) {ev.preventDefault(); goToNavGroup(NAV_GROUPS[+dm[1] - 1].id); return;}
  }
  // v157 — sidebar desktop: ↑/↓/Home/End percorrem os botões na ordem visual.
  if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(ev.key) && tgt && tgt.closest && tgt.closest('#sideNav')) {
    const sbuttons = [...document.querySelectorAll('#sideNav button:not([disabled]):not([tabindex="-1"])')];
    const sat = sbuttons.indexOf(tgt.closest('button'));
    if (sat >= 0) {
      ev.preventDefault();
      const snext = ev.key === 'Home' ? 0 : ev.key === 'End' ? sbuttons.length - 1
        : (sat + (ev.key === 'ArrowDown' ? 1 : -1) + sbuttons.length) % sbuttons.length;
      sbuttons[snext].focus();
      return;
    }
  }
  // v158 — →/← abrem/fecham os destinos do grupo focado sem trocar de tela.
  if ((ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') && tgt && tgt.closest && tgt.closest('#sideNav')) {
    const gbtn = tgt.closest('.side-group-btn');
    const sitem = tgt.closest('.side-subitem');
    if (gbtn) {
      // v159 — no rail os filhos inline estão ocultos: → abre o flyout.
      if (isSidebarCollapsed()) {
        if (ev.key === 'ArrowRight' && typeof showSideFlyout === 'function') {
          ev.preventDefault();
          showSideFlyout(gbtn.dataset.group, gbtn);
          focusNavSelector('#subnav.side-flyout .nav-subitem');
        }
        return;
      }
      const g = NAV_GROUPS.find(x => x.id === gbtn.dataset.group);
      if (ev.key === 'ArrowRight' && sideGroupIsOpen(g)) {
        const first = gbtn.parentElement && gbtn.parentElement.querySelector('.side-sub .side-subitem');
        if (first) {ev.preventDefault(); first.focus(); return;}
      }
      ev.preventDefault();
      setSideGroupOpen(gbtn.dataset.group, ev.key === 'ArrowRight');
      renderSideNav();
      focusNavSelector('#sideNav .side-group-btn[data-group="' + gbtn.dataset.group + '"]');
      return;
    }
    if (sitem && ev.key === 'ArrowLeft') {
      const grp = sitem.closest('.side-group');
      const gb = grp && grp.querySelector('.side-group-btn');
      if (gb) {ev.preventDefault(); gb.focus(); return;}
    }
  }
  // v159 — flyout do rail: ↑/↓/Home/End percorrem os destinos; ←/Esc volta à área.
  if (typeof sideFlyoutIsOpen === 'function' && sideFlyoutIsOpen() && tgt && tgt.closest && tgt.closest('#subnav')) {
    const items = [...document.querySelectorAll('#subnav.side-flyout .nav-subitem')];
    const at = items.indexOf(tgt.closest('.nav-subitem'));
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(ev.key)) {
      if (items.length) {
        ev.preventDefault();
        const ni = ev.key === 'Home' ? 0 : ev.key === 'End' ? items.length - 1
          : (at + (ev.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items[ni].focus();
      }
      return;
    }
    if (ev.key === 'ArrowLeft' || ev.key === 'Escape') {
      ev.preventDefault();
      const gid = sideFlyoutGroup;
      hideAreaMenu();
      const gb = gid ? document.querySelector('#sideNav .side-group-btn[data-group="' + gid + '"]') : null;
      if (gb) gb.focus();
      return;
    }
  }
  // Setas movem o foco dentro da fileira de áreas ou da subnav.
  if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key) && tgt && tgt.closest) {
    const row = tgt.closest('#nav, #subnav');
    const buttons = row ? [...row.querySelectorAll('button:not([disabled])')] : [];
    const at = buttons.indexOf(tgt.closest('button'));
    if (at >= 0) {
      ev.preventDefault();
      const next = ev.key === 'Home' ? 0 : ev.key === 'End' ? buttons.length - 1
        : (at + (ev.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next].focus();
      return;
    }
  }
  // v143 — dropdown de área no desktop: ↓ entra nos destinos, ↑/Esc volta.
  if (ev.key === 'ArrowDown' && tgt && tgt.closest && tgt.closest('#nav .nav-area')) {
    const sub = document.getElementById('subnav');
    if (sub && !sub.hidden) {
      const first = sub.querySelector('button');
      if (first) {ev.preventDefault(); first.focus(); return;}
    }
  }
  if ((ev.key === 'Escape' || ev.key === 'ArrowUp') && tgt && tgt.closest && tgt.closest('#subnav') && typeof areaMenuIsOpen === 'function' && areaMenuIsOpen()) {
    const sub = document.getElementById('subnav');
    const gid = sub && sub.dataset.group;
    ev.preventDefault();
    hideAreaMenu();
    const area = gid ? document.querySelector('#nav .nav-area[data-group="' + gid + '"]') : null;
    if (area) area.focus();
    return;
  }
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches?.('.section-header[data-a]')) {
    ev.preventDefault();
    ev.target.click();
    return;
  }
  // O5 — nós e anéis do Orbit são focáveis; Enter/Espaço acionam como clique.
  if ((ev.key === 'Enter' || ev.key === ' ') && tgt && tgt.closest) {
    const orbitTarget = tgt.closest('[data-a="contactOrbitClick"], [data-a="orbitRing"]');
    if (orbitTarget) {
      ev.preventDefault();
      if (orbitTarget.dispatchEvent) orbitTarget.dispatchEvent(new MouseEvent('click', {bubbles: true}));
      else if (orbitTarget.click) orbitTarget.click();
      return;
    }
  }
  if ((ev.key === 'n' || ev.key === 'N') && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {ev.preventDefault(); if (focusTaskId && document.getElementById('focusOverlay')) return; if (tab !== 'week' && tab !== 'q' && tab !== 'jobs') { goToTab('week'); showQuickAdd = true; setDayHeadMode('full'); render(); } if (tab === 'week' && !document.getElementById('qa') && showQuickAdd && getDayHeadMode() === 'full') render(); if (tab === 'week' && (!showQuickAdd || getDayHeadMode() !== 'full')) { showQuickAdd = true; setDayHeadMode('full'); render(); } focusQuickAdd(); return;}
  if (ev.key === 'f' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
    ev.preventDefault();
    // v94: não roubar o foco enquanto o usuário edita subtarefa/detalhes
    const ae = document.activeElement;
    if (ae && ae.closest && ae.closest('.sub, .subs, [data-eid], [contenteditable="true"]')) return;
    if (typeof audioCtx === 'function') audioCtx();
    if (focusTaskId && document.getElementById('focusOverlay')) return;
    if (S.timer) { openFocus(S.timer.taskId || (typeof FREE_FOCUS_ID !== 'undefined' ? FREE_FOCUS_ID : '__free__')); return; }
    openFocus(typeof FREE_FOCUS_ID !== 'undefined' ? FREE_FOCUS_ID : '__free__');
    return;
  }
  if ((ev.key === '[' || ev.key === ']') && focusTaskId && !isTyping && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
    ev.preventDefault();
    const list = (typeof getFocusCandidateTasks === 'function') ? getFocusCandidateTasks(null) : [];
    if (!list.length) return;
    const at = list.findIndex(x => x.id === focusTaskId);
    const next = at < 0 ? (ev.key === ']' ? list[0] : list[list.length - 1]) : list[(at + (ev.key === ']' ? 1 : -1) + list.length) % list.length];
    if (!next || next.id === focusTaskId) return;
    if (S.timer && S.timer.phase !== 'focus') {toast('Conclua ou pule o descanso para trocar de tarefa', true); return;}
    if (S.timer) switchTimerTask(next.id);
    if (!S.timer || S.timer.taskId === next.id) {focusTaskId = next.id; renderFocus();}
    return;
  }
  if (ev.key === 'Escape') {
    // Aviso informativo focado: Esc dispensa (mesma regra do botão ✕).
    const noticeEl = tgt && tgt.closest && tgt.closest('.notice');
    if (noticeEl) {
      const nid = noticeEl.dataset.notice;
      if (nid) dismissNoticeStore(nid, noticeScopeFor(nid));
      noticeEl.remove();
      return;
    }
    // v159 — flyout do rail aberto sem foco dentro dele (hover): Esc fecha.
    if (typeof sideFlyoutIsOpen === 'function' && sideFlyoutIsOpen()) {hideAreaMenu(); return;}
    const openActMenus = document.querySelectorAll('details.act-menu[open]');
    if (openActMenus.length) { openActMenus.forEach(m => { m.open = false; }); return; }
    if (document.getElementById('searchModal')) {closeSearch(); return;}
    if (document.getElementById('closeFocusModal')) {document.getElementById('closeFocusModal').remove(); return;}
    if (focusTaskId) {closeFocus(); return;}
    const sc = document.getElementById('shortcutsModal'); if (sc) {sc.remove(); return;}
    if (typeof quickAddSheetOpen !== 'undefined' && quickAddSheetOpen) {closeQuickAddSheet(); return;}
    if (typeof weekFilterSheetOpen !== 'undefined' && weekFilterSheetOpen) {closeWeekFilterSheet(); return;}
    if (typeof taskSheetId !== 'undefined' && taskSheetId) {closeTaskSheet(); return;}
    closeJobFollowUpSheet();
    closeGoalsReportSheet();
    closeSnoozeMenu(); closeInteractionSheet(); closeWorkLogSheet(); closeReportSheet(); hideMoreSheet();
    return;
  }
  if (ev.key === ' ' && focusTaskId) {
    // v100 (BUG 2): espaço só pausa/retoma quando o foco NÃO está num campo de
    // texto (mesmo que o keydown chegue no body em teclados virtuais). Digitar
    // subtarefa/título no modo foco nunca mexe no timer.
    const aeSpace = document.activeElement;
    if (isEditableElement(aeSpace)) return;
    ev.preventDefault();
    const task = T(focusTaskId);
    if (S.timer && S.timer.taskId === focusTaskId) {
      if (S.timer.phase === 'rest' && S.timer.paused) return; // descanso aguardando escolha/retorno
      if (S.timer.paused) resumeTimer(); else pauseTimer();
    }
    else if (task) {const firstPending = (task.subs||[]).filter(s => !s.d).sort((a,b) => (a.order||0)-(b.order||0))[0]; startTimer(task.id, firstPending ? firstPending.id : null, focusTargetMin); renderFocus();}
    return;
  }
  if (ev.key === '?' || (ev.shiftKey && ev.key === '/')) {ev.preventDefault(); showShortcutsHelp(); return;}
});

/* --- v105: SWIPE HORIZONTAL NO CABEÇALHO (troca de dia na mesma semana) --- */
let _daySwipe = null;
let _daySwipedAt = 0;
document.addEventListener('touchstart', ev => {
  if (tab !== 'week') return;
  const el = ev.target.closest && ev.target.closest('.day-head');
  if (!el) return;
  if (ev.target.closest('.day-head-arrow, .days button, .energy-toggle, .tools-toggle, input, select, textarea, a, details, summary, .week-controls-row, .energy-pills')) return;
  const t = ev.touches && ev.touches[0]; if (!t) return;
  _daySwipe = {x: t.clientX, y: t.clientY};
}, {passive: true});
document.addEventListener('touchend', ev => {
  if (!_daySwipe) return;
  const s = _daySwipe; _daySwipe = null;
  const t = ev.changedTouches && ev.changedTouches[0]; if (!t) return;
  const dx = t.clientX - s.x, dy = t.clientY - s.y;
  if (Math.abs(dx) < 48 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
  _daySwipedAt = Date.now();
  day = (day + (dx < 0 ? 1 : 6)) % 7;
  render();
}, {passive: true});

/* --- ARRASTAR E SOLTAR DE SUBTAREFAS (reordenação persistente) --- */
let draggingSub = null;
function clearSubDropMarks() {
  document.querySelectorAll('.sub.drop-target').forEach(r => r.classList.remove('drop-target'));
  document.querySelectorAll('.sub.dragging').forEach(r => r.classList.remove('dragging'));
}
document.addEventListener('dragstart', ev => {
  const h = ev.target.closest && ev.target.closest('[data-dragsub]');
  if (!h) return;
  draggingSub = h.dataset.dragsub.split(':');
  try { ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', h.dataset.dragsub); } catch (e) {}
  const row = h.closest('.sub'); if (row) row.classList.add('dragging');
});
document.addEventListener('dragover', ev => {
  const row = ev.target.closest && ev.target.closest('.sub');
  if (!row || !row.dataset.subrow || !draggingSub) return;
  ev.preventDefault();
  try { ev.dataTransfer.dropEffect = 'move'; } catch (e) {}
  if (!row.classList.contains('drop-target')) {
    document.querySelectorAll('.sub.drop-target').forEach(r => r.classList.remove('drop-target'));
    row.classList.add('drop-target');
  }
});
document.addEventListener('dragleave', ev => {
  const row = ev.target.closest && ev.target.closest('.sub');
  if (row) row.classList.remove('drop-target');
});
document.addEventListener('drop', ev => {
  const row = ev.target.closest && ev.target.closest('.sub');
  if (!row || !row.dataset.subrow || !draggingSub) return;
  ev.preventDefault();
  const [tid, sid] = draggingSub;
  const targetId = (row.dataset.subrow || '').split(':')[1];
  const t = T(tid);
  if (t && sid && targetId && sid !== targetId) { snapshot(); moveSubTo(t, sid, subIndex(t, targetId)); }
  draggingSub = null;
  clearSubDropMarks();
});
document.addEventListener('dragend', ev => {
  draggingSub = null;
  clearSubDropMarks();
});

/* --- EDIÇÃO INLINE: TÍTULO E TEMPO ESTIMADO --- */
// Substitui o texto pelo input no próprio card, sem abrir "Editar detalhes".
// Enter/blur salva (com render para atualizar os totais); Esc cancela.
function startInlineEdit(kind, taskId, target) {
  const t = T(taskId);
  if (!t || !target) return;
  const open = document.querySelector('input.inline-edit');
  if (open) {
    open.blur();
    if (open.isConnected) return;
    // O commit pode ter re-renderizado o card/sheet; reconsulta o alvo vivo.
    const liveHost = document.querySelector('#taskSheet .task-sheet-panel[data-sheet-task="' + taskId + '"]')
      || document.querySelector('[data-card="' + taskId + '"]');
    if (!liveHost) return;
    target = kind === 'est' ? liveHost.querySelector('.tm-est') : liveHost.querySelector('.tt-title-text');
    if (!target) return;
  }
  const input = document.createElement('input');
  input.className = 'inline-edit inline-edit--' + kind;
  input.dataset.inlineKind = kind;
  input.dataset.inlineId = taskId;
  input._inlineTrigger = target;
  if (kind === 'est') {
    input.type = 'number';
    input.min = '0';
    input.step = '5';
    input.inputMode = 'numeric';
    input.value = t.est ? String(t.est) : '';
    input.placeholder = '—';
    input.setAttribute('aria-label', 'Tempo estimado em minutos');
  } else {
    input.type = 'text';
    input.value = t.t;
    input.setAttribute('aria-label', 'Título da tarefa');
  }
  target.replaceWith(input);
  input.focus();
  try { input.select(); } catch (e) {}
}

function commitInlineEdit(input) {
  if (!input || input._inlineDone) return;
  input._inlineDone = true;
  const kind = input.dataset.inlineKind;
  const t = T(input.dataset.inlineId);
  const trigger = input._inlineTrigger;
  if (!t) { input.remove(); return; }
  const cancelled = !!input._inlineCancel;
  let changed = false;

  if (!cancelled) {
    if (kind === 'est') {
      const v = Math.max(0, Math.round(+input.value || 0));
      if (v !== (t.est || 0)) { snapshot(); t.est = v; touch(t); save(); changed = true; }
    } else {
      const v = input.value.trim();
      if (v && v !== t.t) { snapshot(); t.t = v; touch(t); save(); changed = true; }
    }
  }

  if (trigger) {
    if (kind === 'est') trigger.textContent = t.est ? fmtMin(t.est) : '—';
    else trigger.textContent = t.t;
    input.replaceWith(trigger);
  } else {
    input.remove();
  }

  // Estimativa e título afetam resumo, progresso, score, ordenação e o card
  // "Próxima"; um render mantém a tela coerente (o input inline já foi removido).
  if (changed && typeof render === 'function') {
    if (typeof _pendingSyncRender !== 'undefined') _pendingSyncRender = false;
    if (_pointerActionDown) _deferredBlurRender = true;
    else render();
    return;
  }

  if (!_pointerActionDown && typeof flushPendingSyncRender === 'function' && flushPendingSyncRender()) return;

  if (trigger && typeof trigger.focus === 'function') {
    try { trigger.focus({preventScroll: true}); } catch (e) {}
  }
}

/* --- CONTENTEDITABLE DE SUBTAREFAS E METAS (salvar ao perder foco) --- */
document.addEventListener('blur', ev => {
  const el = ev.target;
  if (!el.dataset) return;
  if (el.classList && el.classList.contains('inline-edit')) { commitInlineEdit(el); return; }
  if (el.dataset.pgedit) {
    const [pid, gid] = el.dataset.pgedit.split(':');
    const p = S.projects.find(x => x.id === pid); if (!p) return;
    const g = (p.goals || []).find(x => x.id === gid); if (!g) return;
    const newText = el.textContent.trim();
    if (newText && newText !== g.t) {snapshot(); g.t = newText; touch(p); save();}
    return;
  }
  if (el.dataset.gmedit) {
    const [gid, mid] = el.dataset.gmedit.split(':');
    const g = (S.goals || []).find(x => x.id === gid); if (!g) return;
    const m = (g.milestones || []).find(x => x.id === mid); if (!m) return;
    const newText = el.textContent.replace(/\s+/g, ' ').trim();
    if (!newText) { el.textContent = m.t; return; }
    if (newText !== m.t) {
      snapshot();
      m.t = newText;
      touch(g);
      save();
      if (!_pointerActionDown && typeof render === 'function') render();
      else _deferredBlurRender = true;
    }
    return;
  }
  if (!el.dataset.subedit) return;
  const [tid, sid] = el.dataset.subedit.split(':');
  const t = T(tid); if (!t) return;
  const sb = t.subs.find(x => x.id === sid); if (!sb) return;
  // Remove o prefixo visual "▶ " que aparece quando a subtarefa está rodando
  const newText = el.textContent.trim().replace(/^▶\s*/, '');
  if (newText && newText !== sb.t) {snapshot(); sb.t = newText; touch(t); save();}
}, true);

/* v179 — aplica qualquer render de sync adiado assim que o usuário sai de um
   campo de edição (microtask garante que o próximo foco já esteja resolvido). */
document.addEventListener('focusout', () => {
  if (typeof flushPendingSyncRender !== 'function') return;
  Promise.resolve().then(() => { if (!_pointerActionDown) flushPendingSyncRender(); });
}, true);

/* --- EDIÇÃO INLINE: Enter confirma, Esc cancela --- */
document.addEventListener('keydown', ev => {
  const el = ev.target;
  if (!el || !el.classList || !el.classList.contains('inline-edit')) return;
  if (ev.key === 'Enter') {ev.preventDefault(); el.blur();}
  else if (ev.key === 'Escape') {ev.preventDefault(); el._inlineCancel = true; el.blur();}
}, true);

/* --- RENOMEAR SUBTAREFA E MARCO DE META: Enter confirma, Esc cancela --- */
document.addEventListener('focusin', ev => {
  const el = ev.target;
  if (!el || !el.dataset || (!el.dataset.subedit && !el.dataset.gmedit && !el.dataset.pgedit)) return;
  el._origText = el.textContent;
  // Mantém a etapa editada visível acima do teclado virtual no foco sem mexer no timer.
  if (el.closest && el.closest('#focusOverlay') && el.scrollIntoView) {
    setTimeout(() => { try { el.scrollIntoView({block: 'nearest'}); } catch (e) {} }, 60);
  }
});
document.addEventListener('keydown', ev => {
  const el = ev.target;
  if (!el || !el.dataset || (!el.dataset.subedit && !el.dataset.gmedit && !el.dataset.pgedit)) return;
  if (ev.isComposing || ev.keyCode === 229) return;
  if (ev.key === 'Enter') {ev.preventDefault(); el.blur();}
  else if (ev.key === 'Escape') {ev.preventDefault(); if (el._origText != null) el.textContent = el._origText; el.blur();}
}, true);

/* --- MODAL DE INTERAÇÃO (precisa de listener dedicado, criado dinamicamente) --- */
document.addEventListener('click', ev => {
  const btn = ev.target.closest('[data-a="interactionSave"]');
  if (!btn) return;
  const id = btn.dataset.id;
  const c = S.contacts.find(x => x.id === id); if (!c) return;
  snapshot();
  const dir = (document.getElementById('iaDir') || {}).value || 'out';
  const type = (document.getElementById('iaType') || {}).value || 'msg';
  const note = (document.getElementById('iaNote') || {}).value || '';
  logInteraction(c, dir, type, note, true);
  closeInteractionSheet();
  save(); render();
  toast('Registrada');
}, true);

/* --- IMPORTAÇÃO DE BACKUP --- */
function doImport(text) {
  try {
    if (!text || !text.trim()) {toast('Nada', true); return;}
    const parsed = JSON.parse(text);
    if (!parsed.tasks || !parsed.projects) throw new Error('Estrutura inválida');
    const wasBlocked = recoveryBlocked;
    if (!wasBlocked) backupLocal();
    const migrated = migrate(parsed);
    if (!migrated) throw new Error('Estrutura inválida');
    /* ETAPA 1: importar SUBSTITUI tudo — confirmação explícita antes. */
    if (typeof confirm === 'function' && !confirm('Importar este backup e SUBSTITUIR os dados atuais?\n\nUm snapshot dos dados atuais fica salvo e pode ser restaurado.')) return;
    recoveryBlocked = false; recoveryNotice = null;
    S = migrated;
    // v97 (K20): importar troca S — re-baseline o sync para não gerar tombstones.
    if (window.__sync && window.__sync.resetStateBaseline) window.__sync.resetStateBaseline();
    applyTheme(); const ok = save(); autoSnapshotWrite(); render();
    if (ok) toast(wasBlocked ? 'Importado.' : 'Importado. Snapshot anterior em ' + LS_BACKUP);
  } catch(e) {toast('JSON inválido: ' + e.message, true);}
}

/* --- INICIALIZAÇÃO DO APP --- */
(function init() {
  const loaded = loadStateSafely();
  S = loaded.state;
  if (loaded.mode === 'blocked') setSaveState('blocked');
  else {
    let hasSyncOwner = false;
    try { hasSyncOwner = !!localStorage.getItem('atelier_sync_owner'); } catch (e) {}
    let horizonAdded = 0;
    if (!hasSyncOwner) {
      try { if (typeof ensureAllRecurringHorizon === 'function') horizonAdded = ensureAllRecurringHorizon(); } catch (e) {}
    }
    if (horizonAdded > 0) {
      save();
    } else if (loaded.mode === 'fresh') {
      save({ silentSync: true });
    }
    try { autoSnapshotWrite(); } catch (e) {}
  }
  applyTheme();
  lastSlot = currentEnergySlot();
  focusTargetMin = S.cfg.defaultFocus || 25;
  applyLogo();
  // R5 — retoma a tela do hash (link) ou a última usada neste aparelho.
  const bootTab = tabFromHash() || (function () { try { const v = localStorage.getItem('atelier_last_tab_v1'); return (v && typeof TAB_META !== 'undefined' && TAB_META[v]) ? v : ''; } catch (e) { return ''; } })();
  if (bootTab) tab = bootTab;
  // Ponte do agente via link: #/agente?cmd=... abre em Config e já executa (somente leitura).
  let pendingAgentCmd = '';
  try { const hm = String(location.hash || '').match(/^#\/agente\?(.*)$/); if (hm) { pendingAgentCmd = new URLSearchParams(hm[1]).get('cmd') || ''; if (pendingAgentCmd) tab = 'config'; } } catch (e) {}
  render();
  if (pendingAgentCmd) {
    // agent.js é o último script defer: no boot ele pode ainda não ter carregado.
    // Tenta de novo até ATELIER_AGENT existir (a ponte em si roda na hora em que ele aparece).
    try { const ta = document.getElementById('agentCmd'); if (ta) ta.value = pendingAgentCmd; } catch (e) {}
    let agentTries = 0;
    const agentAttempt = () => {
      try {
        if (typeof window !== 'undefined' && window.ATELIER_AGENT) { if (typeof agentBridgeRun === 'function') agentBridgeShow(JSON.stringify(agentBridgeRun(pendingAgentCmd), null, 2)); return; }
      } catch (e) {}
      if (++agentTries < 30) setTimeout(agentAttempt, 100);
    };
    agentAttempt();
  }
  // Links de auth (recuperação/Magic Link) chegam com tokens no hash. Não
  // reescrever para #/tab antes de auth.js ler e o supabase-js consumir.
  const authHash = (function () {
    try {
      const h = String(location.hash || ''), s = String(location.search || '');
      return /(access_token=|type=recovery|error_description=)/.test(h) || /type=recovery/.test(s);
    } catch (e) { return false; }
  })();
  try { if (!authHash && typeof history !== 'undefined' && history.replaceState) history.replaceState(null, '', '#/' + tab); } catch (e) {}
  // Se havia um timer em andamento antes do reload, retoma e avisa
  if (S.timer) {const elapsed = Math.round(timerElapsedSec() / 60); toast('Timer retomado: ' + elapsed + 'min'); renderTimer();}
  // Sincronização remota opcional (Claude DB) — degrada silenciosamente se indisponível
  if (loaded.mode !== 'blocked') {
    (async () => {
      try {const c = window.claude; if (!c) return; const [u, d] = await Promise.all([c.use('user'), c.use('db')]); if (!u || !d) return; const id = await u.id(); if (!id) return; dbDoc = d.collection('data/users/' + id).doc('app'); const snap = await dbDoc.get(); if (snap.exists && snap.data().json && !dirty) {const remote = migrate(JSON.parse(snap.data().json)); if (remote) {S = remote; applyTheme(); save(); render();}}} catch(e) {}
    })();
    // Evita que o fetch remoto sobrescreva dados locais nos primeiros 500ms
    setTimeout(() => {dirty = false;}, 500);
  }
  // Snapshot automático: ao abrir (acima), periodicamente e ao sair/ocultar a aba
  setInterval(autoSnapshotWrite, 30 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {if (document.visibilityState === 'hidden') autoSnapshotWrite();});
  window.addEventListener('pagehide', () => autoSnapshotWrite());
})();

/* --- API PÚBLICA (console para debug) --- */
window.__atelier = {get S(){return S}, save, render, migrate, seed, undo, contactScore, connectionDepth, xpProgression, applyTheme, THEMES, projectEarnings, clientById, timerElapsedSec, getAreas, areaColor, softDelete, restoreItem, listAllDeleted, levelInfo, taskSection, sectionProgress, taskBaseXp, isPersonalSection, saveWorkLog, workLogsForTask, buildWeeklyReport, weeklyReportMarkdown, reportWeekRange, goalsReportMarkdown, goalsReportFilename, goalsReportScopeGoals};

/* --- BOTÃO FLUTUANTE (FAB) — só aparece quando há um campo de "nova tarefa" na tela --- */
(function () {
  const f = document.createElement('button');
  f.className = 'fab'; f.id = 'fab'; f.hidden = true; f.innerHTML = ico('plus');
  f.setAttribute('aria-label', 'Nova tarefa');
  document.body.appendChild(f);
  const find = () => document.getElementById('qa') || document.getElementById('qaJob');
  // v135/v206 — FAB contextual em Hoje, Fila, Pessoas, Projetos, Vagas e Metas.
  const isPeople = () => tab === 'rede' || tab === 'friends' || tab === 'people';
  const canAdd = () => tab === 'week' || tab === 'q' || isPeople() || tab === 'proj' || tab === 'jobs' || tab === 'goal' || !!find();
  const sync = () => {
    f.hidden = !canAdd();
    f.setAttribute('aria-label', tab === 'jobs' ? 'Nova vaga' : isPeople() ? 'Novo contato' : tab === 'proj' ? (projView === 'course' ? 'Nova disciplina' : 'Novo projeto') : tab === 'goal' ? 'Nova meta' : 'Nova tarefa');
  };
  f.addEventListener('click', () => {
    if (isMobileViewport()) {
      if (isPeople()) {
        const ptype = (tab === 'friends' || (tab === 'people' && peopleMode === 'personal')) ? 'personal' : 'pro';
        openEntitySheet('newContact', null, { contactType: ptype });
        return;
      }
      if (tab === 'proj') { openEntitySheet('newProject', null, { kind: projView }); return; }
      if (tab === 'jobs') { openEntitySheet('newJob'); return; }
      if (tab === 'goal') { openEntitySheet('newGoal'); return; }
      if (tab === 'week' || tab === 'q') {
        openQuickAddSheet(tab === 'week' ? day : null);
        return;
      }
    }
    if (isPeople()) {
      const ptype = (tab === 'friends' || (tab === 'people' && peopleMode === 'personal')) ? 'personal' : 'pro';
      openEdits.add('contactForm_' + ptype);
      render();
      const inp = document.getElementById('cN_' + ptype);
      if (inp) {
        try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); }
        if (inp.scrollIntoView) inp.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      return;
    }
    if (tab === 'proj') {
      projAddOpen = true; render();
      const inp = document.getElementById(projView === 'course' ? 'cn' : 'pn');
      if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); } }
      return;
    }
    if (tab === 'goal') {
      goalAddOpen = true; render();
      const inp = document.getElementById('gn');
      if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); } }
      return;
    }
    if (tab === 'week') {
      let needRender = false;
      if (!showQuickAdd) { showQuickAdd = true; needRender = true; }
      if (getDayHeadMode() !== 'full') { setDayHeadMode('full'); needRender = true; }
      if (needRender) render();
    }
    const q = find();
    if (!q) return;
    focusQuickAdd();
  });
  // Esconde o FAB enquanto o usuário digita em qualquer input (evita cobrir o teclado)
  document.addEventListener('focusin', e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) f.style.display = 'none'; });
  document.addEventListener('focusout', () => { f.style.display = ''; });
  const app = document.getElementById('app');
  if (app) new MutationObserver(sync).observe(app, {childList: true});
  sync();
})();

/* --- PWA: SERVICE WORKER + INDICADOR DE SYNC --- */
(function initPWA() {
  const isHttp = location.protocol === 'http:' || location.protocol === 'https:';
  const SAVE_LABELS = { saving: 'Salvando…', saved: 'Salvo', error: 'Falha ao salvar', blocked: 'Bloqueado', offline: 'Offline' };
  let remoteStatus = null;
  let remoteHasUser = true;
  let remoteErrorSince = null;
  let remotePending = 0;
  let remoteTimer = null;

  function setAttrIfChanged(el, name, value) {
    if (value === null || value === undefined) {
      if (el.hasAttribute(name)) el.removeAttribute(name);
      return;
    }
    if (el.getAttribute(name) !== value) el.setAttribute(name, value);
  }

  // v91: política do marcador. Erro só depois de persistir (falha transitória de
  // pull não acende); conta pausada acende na hora; o resto (pending/sending/
  // synced/offline) nunca acende.
  function remoteMarker(status, hasUser, errorSince, pending) {
    if (window.__sync && typeof window.__sync.pillMarker === 'function') {
      return window.__sync.pillMarker(status, hasUser, errorSince, pending);
    }
    if (hasUser === false) return null;
    if (status === 'paused-account') return 'paused';
    return null;
  }

  function scheduleRemoteRecheck(marker) {
    if (remoteTimer) { clearTimeout(remoteTimer); remoteTimer = null; }
    if (marker === 'error' || remoteStatus !== 'error' || !remoteErrorSince) return;
    const delay = (window.__sync && window.__sync.ERROR_MARKER_DELAY_MS) || 30000;
    const wait = Math.max(0, delay - (Date.now() - remoteErrorSince)) + 250;
    remoteTimer = setTimeout(() => { remoteTimer = null; applySyncPillRemote(); }, wait);
  }

  function applySyncPillRemote() {
    const p = document.getElementById('syncPill');
    if (!p) return;
    const marker = remoteMarker(remoteStatus, remoteHasUser, remoteErrorSince, remotePending);
    setAttrIfChanged(p, 'data-remote', marker);
    const localLabel = SAVE_LABELS[p.dataset.state] || p.dataset.state || '';
    const warning = marker === 'error'
      ? 'Erro de sincronização, veja Config'
      : marker === 'paused'
        ? 'Sincronização pausada, veja Config'
        : '';
    const text = warning ? (localLabel ? localLabel + ' — ' + warning : warning) : null;
    setAttrIfChanged(p, 'title', text);
    setAttrIfChanged(p, 'aria-label', text);
    scheduleRemoteRecheck(marker);
  }

  function handleRemoteStatus(status, hasUser, errorSince, pending) {
    remoteStatus = status || null;
    remoteHasUser = hasUser !== false;
    remoteErrorSince = (typeof errorSince === 'number' && isFinite(errorSince)) ? errorSince : null;
    remotePending = (typeof pending === 'number' && isFinite(pending)) ? pending : 0;
    applySyncPillRemote();
  }

  function readRemoteStatus() {
    try {
      if (!window.__sync || typeof window.__sync.getState !== 'function') return;
      const s = window.__sync.getState();
      handleRemoteStatus(s.status, s.hasUser, s.errorSince, s.pending);
    } catch (e) {}
  }

  function setSyncState(state) {
    const p = document.getElementById('syncPill');
    if (!p) return;
    if (p.dataset.state !== state) p.dataset.state = state;
    const label = SAVE_LABELS[state] || state;
    const text = p.querySelector('.sp-text');
    if (text && text.textContent !== label) text.textContent = label;
    applySyncPillRemote();
  }

  // Indicador reflete o resultado real de save() (ver estado.js)
  if (typeof onSaveState === 'function') onSaveState(setSyncState);
  setSyncState(saveState);

  // O estado remoto chega por evento do sync.js; o getState() no load é reforço.
  window.addEventListener('atelier:sync-status', (event) => {
    const detail = (event && event.detail) || {};
    handleRemoteStatus(detail.status, detail.hasUser, detail.errorSince, detail.pending);
    if (typeof window.refreshSyncSurfaces === 'function') window.refreshSyncSurfaces();
  });
  readRemoteStatus();
  window.addEventListener('load', readRemoteStatus, { once: true });

  window.addEventListener('online', () => refreshSaveState());
  window.addEventListener('offline', () => {if (saveState === 'saved') setSyncState('offline');});
  setTimeout(() => {if (navigator.onLine) refreshSaveState(); else if (saveState === 'saved') setSyncState('offline');}, 400);

  if (!isHttp || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js', { updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
        setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000); // verifica updates 1x/hora

        reg.addEventListener('updatefound', () => {
          const sw = reg.installing;
          if (!sw) return;
          sw.addEventListener('statechange', () => {
            if (sw.state === 'installed' && navigator.serviceWorker.controller) {
              showUpdateBanner(reg);
            }
          });
        });
      })
      .catch((err) => console.warn('[PWA] SW register failed:', err));
  });

  function showUpdateBanner(reg) {
    if (document.getElementById('updateBanner')) return;
    const banner = document.createElement('div');
    banner.id = 'updateBanner';
    banner.className = 'update-banner';
    banner.innerHTML = `
      <span class="ub-msg">${ico('sparkle')} Nova versão disponível</span>
      <button data-pwa="update">Atualizar</button>
      <button data-pwa="dismiss" aria-label="Depois" title="Depois">${ico('x')}</button>
    `;
    const header = document.querySelector('.wrap > header');
    (header)?.insertAdjacentElement('afterend', banner);

    banner.addEventListener('click', (ev) => {
      const act = ev.target.dataset.pwa;
      if (act === 'update') {
        if (reg.waiting) {
          // Espera o SW novo assumir, depois recarrega (evita loop)
          navigator.serviceWorker.addEventListener('controllerchange', () => {
            window.location.reload();
          }, { once: true });
          reg.waiting.postMessage('SKIP_WAITING');
        } else {
          window.location.reload();
        }
      } else if (act === 'dismiss') {
        banner.remove();
      }
    });
  }
})();

/* --- TICKS DE FUNDO (atualizações periódicas) --- */
// v138 — colou só o link? Abre "+ detalhes" com o link já preenchido e o foco no Cliente.
// Sem isso o texto sumia sem feedback (o parser exige cliente).
function openJobFormWithUrl(url) {
  if (url) draftSet('job:jUrl', url);
  openEdits.add('jobAdd');
  render();
  const el = document.getElementById('jClient');
  if (!el) return;
  try {el.focus({preventScroll: true});} catch (e) {el.focus();}
  if (el.scrollIntoView) el.scrollIntoView({block: 'center', behavior: 'smooth'});
}
// v93: abre e FOCA o campo "Nova tarefa rápida" (Semana/Fila). Antes, o clique em
// "+ Adicionar Tarefa" só renderizava o campo, sem foco — digitar não ia a lugar algum.
function focusQuickAdd() {
  const qa = document.getElementById('qa') || document.getElementById('qaJob');
  if (!qa) return;
  try { qa.focus({ preventScroll: true }); } catch (e) { qa.focus(); }
  if (qa.scrollIntoView) qa.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

let _lastActiveDateIso = (typeof iso === 'function') ? iso(new Date()) : '';
let _lastTodayIdx = (typeof todayI === 'function') ? todayI() : 0;
function checkDayRollover() {
  if (typeof iso !== 'function' || typeof todayI !== 'function') return false;
  const nowIso = iso(new Date());
  if (nowIso === _lastActiveDateIso) return false;
  const prevIdx = _lastTodayIdx;
  const nextIdx = todayI();
  _lastActiveDateIso = nowIso;
  _lastTodayIdx = nextIdx;
  if (weekOffset === 0 && day === prevIdx) day = nextIdx;
  if (tab === 'week' && typeof requestSyncRender === 'function') requestSyncRender();
  return true;
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDayRollover(); });
}
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('pageshow', () => checkDayRollover());
}

setInterval(() => {if (S.timer) renderTimer();}, 500);                             // relógio do timer no topo
setInterval(() => {checkDayRollover(); const slot = currentEnergySlot(); if (slot !== lastSlot) {lastSlot = slot; if (S && S.cfg.autoPriority && tab === 'week') {if (typeof isUserEditing === 'function' && isUserEditing()) {if (typeof requestSyncRender === 'function') requestSyncRender();} else refreshTaskList();}}}, 60000); // reordena quando muda o período do dia
setInterval(() => {if (!S.timer || S.timer.paused) return; if (S.timer.phase === 'focus') {awardFocusPomodoros(); if (S.timer.targetMin && timerElapsedSec() / 60 >= S.timer.targetMin) advancePhase(true);} else if (S.timer.phase === 'rest' && S.timer.targetMin && timerElapsedSec() / 60 >= S.timer.targetMin) completeRest();}, 800); // foco conclui sozinho; descanso só sugere retorno
setInterval(() => {if (focusTaskId) updateFocusTimer();}, 500);                    // anel do modo foco

/* v179 — sincroniza estado entre abas/instâncias da mesma origem via evento storage,
   evitando que uma aba adormecida sobrescreva localStorage com estado obsoleto. */
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('storage', ev => {
    if (!ev || ev.key !== LS_KEY || !ev.newValue || recoveryBlocked) return;
    try {
      const parsed = JSON.parse(ev.newValue);
      if (!parsed || !Array.isArray(parsed.tasks)) return;
      if (S && Number(parsed.lastModified || 0) <= Number(S.lastModified || 0)) return;
      const migrated = migrate(parsed);
      if (!migrated) return;
      S = migrated;
      applyTheme();
      if (typeof requestSyncRender === 'function') requestSyncRender();
      else render();
    } catch (e) {}
  });
}
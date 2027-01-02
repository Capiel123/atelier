// =========================================================
// INTERFACE.JS — Desenho do app
// Toda a geração de HTML: views, cards, modais, overlays.
// Nada aqui guarda estado — só lê S e devolve strings/DOM.
// =========================================================

/* --- FEEDBACK E AJUDA (utilitários) --- */
function toast(m, isErr) {const t = $('#toast'); t.textContent = m; t.className = 'toast on' + (isErr ? ' err' : ''); clearTimeout(toastTmr); toastTmr = setTimeout(() => t.classList.remove('on'), 2600);}

/* --- ANIMAÇÕES COMEMORATIVAS NÃO BLOQUEANTES (v199) ---
   Estilo Duolingo, 100% em tokens do tema e pointer-events:none.
   Nunca atrasa nem impede cliques; respeita prefers-reduced-motion. */
let _fxCombo = { count: 0, lastAt: 0 };
let _xpPulseTmr = null;
function nextFxCombo() {
  const now = Date.now();
  _fxCombo.count = (now - _fxCombo.lastAt < 90000) ? (_fxCombo.count + 1) : 1;
  _fxCombo.lastAt = now;
  return _fxCombo.count;
}
function triggerBarSurge() {
  if (typeof window !== 'undefined') window.__barSurgeUntil = Date.now() + 650;
}
function fxOrigin(el) {
  const vw = (typeof window !== 'undefined' && window.innerWidth) || 390;
  const vh = (typeof window !== 'undefined' && window.innerHeight) || 700;
  try {
    if (el && typeof el.getBoundingClientRect === 'function') {
      const r = el.getBoundingClientRect();
      if (r.width || r.height) {
        return {
          x: Math.max(24, Math.min(vw - 24, r.left + r.width / 2)),
          y: Math.max(48, Math.min(vh - 48, r.top + r.height / 2))
        };
      }
    }
  } catch (e) {}
  return { x: vw / 2, y: Math.min(220, vh * 0.25) };
}
function pulseXpBar(xpDelta, isLevelUp) {
  if (typeof document === 'undefined' || !document.getElementById) return;
  try {
    const targets = [document.getElementById('lvl'), document.querySelector && document.querySelector('.day-head-lvl')].filter(Boolean);
    targets.forEach(el => {
      if (!el.classList) return;
      el.classList.remove('xp-pulse', 'xp-levelup-flash');
      void el.offsetWidth;
      el.classList.add('xp-pulse');
      if (isLevelUp) el.classList.add('xp-levelup-flash');
    });
    clearTimeout(_xpPulseTmr);
    _xpPulseTmr = setTimeout(() => {
      targets.forEach(el => { if (el.classList) el.classList.remove('xp-pulse', 'xp-levelup-flash'); });
    }, isLevelUp ? 1100 : 850);
  } catch (e) {}
}
function celebrate(type, opts) {
  opts = opts || {};
  if (typeof document === 'undefined' || !document.getElementById) return;
  const layer = document.getElementById('fxLayer');
  if (!layer) return;
  const reduced = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    if (opts.xp || type === 'levelup') pulseXpBar(opts.xp || 0, type === 'levelup');
    return;
  }
  const mount = () => {
    try {
      while (layer.children && layer.children.length >= 6) {
        if (layer.firstChild && layer.firstChild.remove) layer.firstChild.remove();
        else break;
      }
      const vw = (typeof window !== 'undefined' && window.innerWidth) || 390;
      const vh = (typeof window !== 'undefined' && window.innerHeight) || 700;
      const x = Number.isFinite(opts.x) ? opts.x : vw / 2;
      const y = Number.isFinite(opts.y) ? opts.y : Math.min(220, vh * 0.25);
      const wrap = document.createElement('div');
      wrap.className = 'fx-burst fx-burst--' + type;
      const colors = ['var(--ac)', 'var(--ok)', 'var(--bu)', 'var(--wr)'];

      let ttl = 1050;
      let html = '';

      if (type === 'task' || type === 'sub' || type === 'goalStep') {
        const isSub = type === 'sub';
        const isStep = type === 'goalStep';
        ttl = isSub ? 760 : 1050;
        const count = isSub ? 6 : 10;
        const dist = isSub ? 38 : 54;
        const sparks = Array.from({length: count}, (_, i) => {
          const ang = (Math.PI * 2 * i) / count + (i % 2 ? 0.15 : -0.15);
          const dx = Math.round(Math.cos(ang) * (dist + (i % 3) * 10));
          const dy = Math.round(Math.sin(ang) * (dist + (i % 2) * 12) - 8);
          const col = isStep ? (i % 2 === 0 ? 'var(--ac)' : 'var(--ok)') : colors[i % colors.length];
          return `<i class="fx-spark${i % 3 === 0 ? ' fx-spark--dia' : ''}" style="left:${x}px;top:${y}px;--dx:${dx}px;--dy:${dy}px;--fc:${col}"></i>`;
        }).join('');
        const text = opts.label ? esc(opts.label) : (opts.xp > 0 ? `+${Math.round(opts.xp)} XP` : '✓');
        const combo = (!isSub && !isStep && opts.combo >= 2) ? `<span class="fx-combo">✦ ${opts.combo}x</span>` : '';
        html = `<span class="fx-ring${isSub ? ' fx-ring--sm' : ''}" style="left:${x}px;top:${y}px"></span>${sparks}<div class="fx-xp-float${isStep ? ' fx-xp-float--goal' : ''}${isSub ? ' fx-xp-float--sub' : ''}" style="left:${x}px;top:${y}px"><b>${text}</b>${combo}</div>`;
      } else if (type === 'project') {
        ttl = 1950;
        const confetti = Array.from({length: 20}, (_, i) => {
          const spread = (i / 19 - 0.5) * Math.min(vw * 0.78, 360);
          const rise = -(90 + (i % 4) * 32);
          const fall = 160 + (i % 3) * 44;
          const rot = ((i % 2 ? 1 : -1) * (160 + (i % 5) * 45));
          const col = colors[i % colors.length];
          const shape = i % 3 === 0 ? 'dia' : (i % 3 === 1 ? 'rib' : 'dot');
          return `<i class="fx-confetti fx-confetti--${shape}" style="left:${vw / 2}px;top:92px;--dx:${Math.round(spread)}px;--ry:${rise}px;--fy:${fall}px;--rot:${rot}deg;--fc:${col};animation-delay:${(i % 6) * 25}ms"></i>`;
        }).join('');
        const xpBadge = opts.xp > 0 ? `<span class="fx-pill">+${Math.round(opts.xp)} XP</span>` : '';
        const rwBadge = opts.reward ? `<span class="fx-pill fx-pill--rw">✦ ${esc(opts.reward)}</span>` : '';
        html = `${confetti}<div class="fx-banner fx-banner--project">
          <span class="fx-seal">${ico('folder')}</span>
          <div class="fx-banner-body">
            <div class="fx-banner-kicker">Projeto concluído</div>
            <div class="fx-banner-title">${esc(opts.title || '')}</div>
            ${(xpBadge || rwBadge) ? `<div class="fx-banner-pills">${xpBadge}${rwBadge}</div>` : ''}
          </div>
          <span class="fx-sheen"></span>
        </div>`;
      } else if (type === 'goal') {
        ttl = 2450;
        const rays = Array.from({length: 8}, (_, i) => `<i class="fx-ray" style="--ra:${i * 45}deg"></i>`).join('');
        const confetti = Array.from({length: 28}, (_, i) => {
          const ang = (Math.PI * 2 * i) / 28;
          const rad = 110 + (i % 4) * 42;
          const dx = Math.round(Math.cos(ang) * rad * 1.15);
          const rise = Math.round(Math.sin(ang) * rad - 42);
          const fall = Math.round(rise + 210 + (i % 3) * 48);
          const rot = ((i % 2 ? 1 : -1) * (200 + (i % 5) * 55));
          const col = colors[i % colors.length];
          const shape = i % 4 === 0 ? 'star' : (i % 4 === 1 ? 'dia' : (i % 4 === 2 ? 'rib' : 'dot'));
          return `<i class="fx-confetti fx-confetti--${shape}" style="left:${vw / 2}px;top:116px;--dx:${dx}px;--ry:${rise}px;--fy:${fall}px;--rot:${rot}deg;--fc:${col};animation-delay:${(i % 7) * 28}ms"></i>`;
        }).join('');
        const xpBadge = opts.xp > 0 ? `<span class="fx-pill fx-pill--gold">+${Math.round(opts.xp)} XP</span>` : '';
        html = `<div class="fx-goal-stage">
          <div class="fx-goal-crest">
            <span class="fx-rays">${rays}</span>
            <span class="fx-ring fx-ring--lg"></span>
            <span class="fx-ring fx-ring--lg fx-ring--delay"></span>
            <span class="fx-crest-core">${ico('target')}</span>
          </div>
          ${confetti}
          <div class="fx-banner fx-banner--goal">
            <div class="fx-banner-body">
              <div class="fx-banner-kicker">Meta concluída!</div>
              <div class="fx-banner-title">${esc(opts.title || '')}</div>
              ${xpBadge ? `<div class="fx-banner-pills">${xpBadge}</div>` : ''}
            </div>
            <span class="fx-sheen"></span>
          </div>
        </div>`;
      } else if (type === 'levelup') {
        ttl = 2350;
        const dust = Array.from({length: 18}, (_, i) => {
          const left = Math.round((vw / 2) + (i / 17 - 0.5) * Math.min(vw * 0.72, 320));
          const drift = Math.round((i % 2 ? 1 : -1) * (10 + (i % 4) * 8));
          const col = i % 2 === 0 ? 'var(--ac)' : 'var(--ok)';
          return `<i class="fx-stardust" style="left:${left}px;top:128px;--dx:${drift}px;--fc:${col};animation-delay:${(i % 6) * 45}ms"></i>`;
        }).join('');
        html = `${dust}<div class="fx-banner fx-banner--levelup">
          <span class="fx-lv-badge"><span>NV</span><b>${esc(String(opts.level || ''))}</b></span>
          <div class="fx-banner-body">
            <div class="fx-banner-kicker">Novo nível alcançado!</div>
            <div class="fx-banner-title">Subiu para o Nível ${esc(String(opts.level || ''))}</div>
          </div>
          <span class="fx-lv-orbit">✦</span>
          <span class="fx-sheen"></span>
        </div>`;
      }
      wrap.innerHTML = html;
      layer.appendChild(wrap);
      setTimeout(() => { if (wrap && wrap.remove) wrap.remove(); }, ttl);
    } catch (e) {}
  };
  if (opts.delayMs > 0) setTimeout(mount, opts.delayMs);
  else mount();
}
function copyTxt(s) {const fb = () => {const a = document.createElement('textarea'); a.value = s; document.body.appendChild(a); a.select(); try {document.execCommand('copy');} catch(e) {} a.remove();}; try {if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(s).then(() => toast('Copiado')).catch(() => {fb(); toast('Copiado');}); else {fb(); toast('Copiado');}} catch {fb(); toast('Copiado');}}
function downloadText(fn, content, mime) {try {const blob = new Blob([content], {type: mime || 'text/markdown;charset=utf-8'}); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = fn; document.body.appendChild(a); a.click(); setTimeout(() => {URL.revokeObjectURL(url); a.remove();}, 200); return true;} catch(e) {return false;}}
function downloadJSON(fn, content) {try {const blob = new Blob([content], {type:'application/json'}); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = fn; document.body.appendChild(a); a.click(); setTimeout(() => {URL.revokeObjectURL(url); a.remove();}, 200); return true;} catch(e) {return false;}}

/* --- ÍCONES POR IDENTIDADE (v99) ---
   O sprite inline (index.html) tem uma família por tema: #i-<família>-<nome>.
   A família ativa vem de data-icon-set, gravada por applyTheme(). */
function ico(name, cls) {
  const el = document.documentElement;
  const set = (el && el.dataset && el.dataset.iconSet) || 'soft';
  // v100: fallback arquitetural — família sem o símbolo usa `soft`; nunca fica vazio.
  // Em ambiente sem sprite (testes), mantém a família ativa.
  let use = set;
  try {
    if (document.getElementById) {
      const hasFamily = !!document.getElementById('i-' + set + '-' + name);
      const hasSoft = !!document.getElementById('i-soft-' + name);
      if (!hasFamily && hasSoft) use = 'soft';
    }
  } catch (e) { /* mantém a família ativa */ }
  return `<svg class="ico${cls ? ' ' + cls : ''}" aria-hidden="true" focusable="false"><use href="#i-${use}-${name}"/></svg>`;
}

/* O1 — motivo do tema: marca d'água ambiente (Foco e estado vazio).
   O desenho vem do sprite `m-*`, só geometria + currentColor; `none` ou
   símbolo ausente devolve vazio (nunca inventa geometria). */
function motifName() {
  try {
    const el = document.documentElement;
    if (!el) return '';
    if (typeof el.getAttribute === 'function') return el.getAttribute('data-motif') || '';
    if (el.dataset && el.dataset.motif) return el.dataset.motif;
    return '';
  } catch (e) { return ''; }
}
function motif(name, cls) {
  const m = name || motifName();
  if (!m || m === 'none') return '';
  return `<svg class="motif${cls ? ' ' + cls : ''}" viewBox="0 0 240 240" aria-hidden="true" focusable="false"><use href="#m-${m}"/></svg>`;
}

// Seções da Semana: glifo antigo → símbolo do sprite.
const SECTION_ICON = { commitment:'flag', work:'briefcase', personal:'user' };
function sectionIcon(section) {return ico(SECTION_ICON[section] || 'briefcase');}

// v100: mapas dos glifos guardados nas constantes de domínio (estado.js).
// A geometria continua no sprite; aqui só traduzimos o dado antigo para o nome.
const TASK_TYPE_ICON = {criativa:'sparkle',profunda:'focus',admin:'briefcase',comunicacao:'mail',aprendizado:'star',manutencao:'repeat'};
function taskTypeOption(x) {
  const e = (typeof ENERGY_LEVELS !== 'undefined' ? ENERGY_LEVELS : []).find(v => v.id === x.energy);
  return x.n + (e ? ' · ' + e.n.toLowerCase() : '');
}
const ENERGY_ICON = {low:'clock',med:'timer',high:'bolt'};
const INTERACTION_ICON = {msg:'mail',call:'bell',email:'mail',meet:'calendar',other:'more'};
const TRASH_ICON = {task:'check',project:'folder',client:'building',contact:'mail',application:'briefcase',skill:'sparkle',goal:'target'};

// Header, timer e FAB não passam pelo render(); applyTheme() chama esta função.
function refreshStaticIcons() {
  const search = document.querySelector('.search-btn');
  if (search) search.innerHTML = ico('search');
  const gear = document.querySelector('.gear-btn');
  if (gear) gear.innerHTML = ico('sliders');
  const pause = document.getElementById('tpause');
  if (pause) pause.innerHTML = ico(typeof S !== 'undefined' && S.timer && S.timer.paused ? 'play' : 'pause');
  const complete = document.getElementById('tcomplete');
  if (complete) complete.innerHTML = ico('check');
  const stop = document.getElementById('tstop');
  if (stop) stop.innerHTML = ico('stop');
  const fab = document.getElementById('fab');
  if (fab) fab.innerHTML = ico('plus');
}

/* --- MODAL DE ATALHOS --- */
function showShortcutsHelp() {
  let el = document.getElementById('shortcutsModal');
  if (el) {el.remove(); return;}
  el = document.createElement('div');
  el.id = 'shortcutsModal';
  el.className = 'shortcuts-modal';
  el.innerHTML = `<div class="shortcuts-content">
    <h3 style="margin-top:0">Atalhos de teclado</h3>
    <div class="shortcut-row"><span><kbd>Ctrl</kbd> + <kbd>K</kbd></span><span>Buscar global</span></div>
    <div class="shortcut-row"><span><kbd>Ctrl</kbd> + <kbd>Z</kbd></span><span>Desfazer (30 estados)</span></div>
    <div class="shortcut-row"><span><kbd>Ctrl</kbd> + <kbd>C</kbd></span><span>Copiar tarefa (cartão sob o ponteiro ou último tocado)</span></div>
    <div class="shortcut-row"><span><kbd>Ctrl</kbd> + <kbd>V</kbd></span><span>Colar tarefa no dia aberto (ou na Fila)</span></div>
    <div class="shortcut-row"><span><kbd>Ctrl</kbd> + <kbd>B</kbd></span><span>Expandir / recolher o menu lateral</span></div>
    <div class="shortcut-row"><span><kbd>←</kbd> <kbd>→</kbd></span><span>Fechar / abrir os destinos da área no menu</span></div>
    <div class="shortcut-row"><span><kbd>N</kbd></span><span>Focar em nova tarefa</span></div>
    <div class="shortcut-row"><span><kbd>F</kbd></span><span>Modo foco</span></div>
    <div class="shortcut-row"><span><kbd>Esc</kbd></span><span>Sair do foco / fechar painel</span></div>
    <div class="shortcut-row"><span><kbd>Espaço</kbd></span><span>Iniciar / pausar / retomar (no foco)</span></div>
    <div class="shortcut-row"><span><kbd>Enter</kbd></span><span>Adicionar tarefa / subtarefa</span></div>
    <div class="shortcut-row"><span><kbd>?</kbd></span><span>Este painel</span></div>
    <button data-a="closeShortcuts" style="margin-top:14px;width:100%">Fechar</button>
  </div>`;
  document.body.appendChild(el);
}

/* --- TAREFA DA IA (v160) ---
   Cola um bloco de checklist, mostra a prévia e cria a tarefa + subtarefas.
   O texto é sempre escapado; nenhum HTML do AI vira markup. */
let aiTaskDraft = null;
let aiTaskOpener = null;
let aiTaskPreviewTimer = null;
const AI_TEMPLATE_TITLE_RE = /^t[ií]tulo (?:da|de) (?:nova )?tarefa$/i;

function aiDestLabel(d) {
  return d == null ? 'Fila' : (DAYS[d] || 'Fila');
}
function aiTaskPreviewHtml(t) {
  const warn = AI_TEMPLATE_TITLE_RE.test(String(t.t || '').trim())
    ? `<div class="msg" style="color:var(--wr);margin:0 0 4px">Parece o exemplo do prompt — troque pelo bloco que a IA devolveu.</div>`
    : '';
  return `<div class="ai-task-card">
    ${warn}
    <div><b>${esc(t.t)}</b></div>
    <div class="ai-task-meta">${esc(PR[t.pr] || PR[1])} · ${t.est ? esc(fmtMin(t.est)) : 'sem estimativa'} · ${t.subs.length} subtarefa${t.subs.length === 1 ? '' : 's'}</div>
    ${t.subs.length ? `<ul>${t.subs.map(s => `<li>${esc(s.t)}</li>`).join('')}</ul>` : ''}
  </div>`;
}
function renderAiTaskPreview() {
  const ta = document.getElementById('aiTaskInput');
  const box = document.getElementById('aiTaskPreview');
  const btn = document.getElementById('aiTaskSaveBtn');
  if (!ta || !box || !btn) return;
  const specs = (typeof parseAiTaskBlocks === 'function') ? parseAiTaskBlocks(ta.value) : [];
  const built = [];
  specs.forEach(spec => {
    const t = (typeof buildAiTask === 'function') ? buildAiTask(spec, aiTaskDraft ? aiTaskDraft.d : null) : null;
    if (t) built.push(t);
  });
  if (aiTaskDraft) aiTaskDraft.tasks = built;
  const dest = aiDestLabel(aiTaskDraft ? aiTaskDraft.d : null);
  btn.textContent = 'Adicionar à ' + dest;
  if (!built.length) {
    btn.disabled = true;
    box.innerHTML = '<div class="msg">Nenhum bloco válido. Cole o bloco <b>[ATELIER:TAREFA]</b> com o título e as subtarefas.</div>';
    return;
  }
  btn.disabled = false;
  const flatList = built.length > 1 && built.every(t => !t.subs.length);
  box.innerHTML = `<div class="msg">${built.length} tarefa${built.length === 1 ? '' : 's'} para ${esc(dest)}. Confira antes de adicionar.</div>`
    + (flatList ? `<div class="ai-task-hint">O bloco veio com ${built.length} itens no mesmo nível. Se era uma tarefa com subtarefas, o primeiro vira o título e os outros ${built.length - 1} viram subtarefas.</div><button type="button" class="ai-task-merge" data-a="aiTaskMergeFlat">Juntar em 1 tarefa + ${built.length - 1} subtarefa${built.length - 1 === 1 ? '' : 's'}</button>` : '')
    + built.map(aiTaskPreviewHtml).join('');
}
/* v164 — a IA às vezes devolve a tarefa e as subtarefas no mesmo nível.
   Este botão reorganiza a prévia em 1 tarefa + os demais itens como subs. */
function mergeAiTaskPreviewAsSubtasks() {
  const ta = document.getElementById('aiTaskInput');
  if (!ta) return;
  const specs = (typeof parseAiTaskBlocks === 'function') ? parseAiTaskBlocks(ta.value) : [];
  if (specs.length < 2) return;
  const lines = ['[ATELIER:TAREFA]', '- [ ] ' + specs[0].titleLine];
  specs.slice(1).forEach(s => lines.push('  - [ ] ' + s.titleLine));
  lines.push('[/ATELIER:TAREFA]');
  ta.value = lines.join('\n');
  renderAiTaskPreview();
}
function showAiTaskSheet(text, d) {
  let el = document.getElementById('aiTaskModal');
  if (el) el.remove();
  aiTaskOpener = document.activeElement;
  aiTaskDraft = {d: dv(d), tasks: []};
  el = document.createElement('div');
  el.id = 'aiTaskModal';
  el.className = 'shortcuts-modal';
  el.innerHTML = `<div class="shortcuts-content ai-task-sheet" role="dialog" aria-modal="true" aria-labelledby="aiTaskTitle" tabindex="-1">
    <div class="big" style="display:flex;align-items:center;justify-content:space-between;gap:8px"><b id="aiTaskTitle">Tarefa da IA</b><button type="button" data-a="closeAiTask" aria-label="Fechar" title="Fechar">${ico('x')}</button></div>
    <div class="msg">Cole o bloco proposto pela IA. O título usa <b>~minutos</b> e <b>!a/!m/!b</b>; as subtarefas precisam começar com <b>dois espaços</b> — sem indentação, cada linha vira uma tarefa separada.</div>
    <textarea id="aiTaskInput" class="ai-task-input" rows="9" aria-label="Bloco da IA" placeholder="[ATELIER:TAREFA]\n- [ ] Revisar proposta ~45 !a\n  - [ ] Ler briefing\n  - [ ] Escrever esboço\n[/ATELIER:TAREFA]">${esc(text || '')}</textarea>
    <div id="aiTaskPreview" class="ai-task-preview" aria-live="polite"></div>
    <div class="acts" style="margin-top:12px;display:flex;gap:8px"><button type="button" id="aiTaskSaveBtn" data-a="aiTaskSave" disabled style="flex:1;background:var(--ac);color:var(--on-ac,#000);border-color:var(--ac)">Adicionar</button><button type="button" data-a="closeAiTask">Cancelar</button></div>
  </div>`;
  document.body.appendChild(el);
  renderAiTaskPreview();
  const panel = el.querySelector('.shortcuts-content');
  if (panel) {
    try {panel.focus({preventScroll: true});} catch (e) {try {panel.focus();} catch (e2) {}}
  }
}
function closeAiTaskSheet() {
  clearTimeout(aiTaskPreviewTimer);
  aiTaskPreviewTimer = null;
  const el = document.getElementById('aiTaskModal');
  if (el) el.remove();
  const op = aiTaskOpener;
  aiTaskOpener = null;
  aiTaskDraft = null;
  if (op && op.focus && op.isConnected !== false) {
    try {op.focus({preventScroll: true});} catch (e) {try {op.focus();} catch (e2) {}}
  }
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('input', ev => {
    if (!ev.target || ev.target.id !== 'aiTaskInput') return;
    clearTimeout(aiTaskPreviewTimer);
    aiTaskPreviewTimer = setTimeout(renderAiTaskPreview, 120);
  }, true);
}

/* --- RECUPERAR EXCLUÍDAS DO SERVIDOR (v101) ---
   Sem SQL: lista as linhas com deleted_at recente e restaura as marcadas. */
function openRecoverSheet() {
  let old = document.getElementById('recoverModal');
  if (old) {old.remove(); return;}
  const el = document.createElement('div');
  el.id = 'recoverModal';
  el.className = 'shortcuts-modal';
  el.innerHTML = `<div class="shortcuts-content" style="max-width:560px">
    <h3 style="margin-top:0">Recuperar excluídas</h3>
    <div class="msg" id="recoverHint">Buscando itens excluídos no servidor…</div>
    <div id="recoverList" style="max-height:50vh;overflow:auto;margin-top:6px"></div>
    <div class="acts" style="margin-top:12px">
      <button data-a="recoverApply" disabled>Restaurar selecionadas</button>
      <button data-a="closeRecover">Fechar</button>
    </div>
  </div>`;
  document.body.appendChild(el);
  const done = (items) => {
    const box = document.getElementById('recoverList');
    const hint = document.getElementById('recoverHint');
    if (!box || !hint) return;
    if (!items.length) {hint.textContent = 'Nenhum item excluído nos últimos 30 dias.'; return;}
    hint.textContent = 'Marque o que deseja restaurar (últimos 30 dias). Itens excluídos de propósito também aparecem — desmarque-os.';
    box.innerHTML = items.map(it => `<label style="display:flex;gap:8px;align-items:flex-start;padding:7px 0;border-bottom:1px solid var(--bd)">
      <input type="checkbox" data-recover="${esc(it.table)}:${esc(it.id)}" checked style="margin-top:3px">
      <span style="flex:1"><b>${esc(it.title)}</b><br><span style="font-size:12px;color:var(--mu)">${esc(it.kind)} · ${new Date(it.deletedAt).toLocaleString('pt-BR')}</span></span>
    </label>`).join('');
    const b = document.querySelector('#recoverModal [data-a="recoverApply"]');
    if (b) b.disabled = false;
  };
  const fail = (e) => {
    const hint = document.getElementById('recoverHint');
    if (hint) hint.textContent = 'Não foi possível buscar: ' + (e && e.message ? e.message : 'erro de rede') + '.';
  };
  try {
    if (!window.__sync || !window.__sync.fetchDeleted) throw new Error('Sincronização indisponível');
    window.__sync.fetchDeleted(30).then(done).catch(fail);
  } catch (e) {fail(e);}
}

/* --- VERIFICAR DUPLICADAS (v103) — não apaga nada sem confirmação --- */
function openDuplicatesSheet() {
  let old = document.getElementById('dupesModal');
  if (old) {old.remove(); return;}
  const groups = (typeof findDuplicateGroups === 'function') ? findDuplicateGroups(S.tasks) : [];
  const el = document.createElement('div');
  el.id = 'dupesModal';
  el.className = 'shortcuts-modal';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Verificar duplicadas'); el.setAttribute('data-testid', 'dupes-modal');
  let body;
  if (!groups.length) {
    body = '<div class="msg">Nenhuma tarefa duplicada encontrada (mesmo título, projeto/área).</div>';
  } else {
    /* ETAPA 1.1: a "manter" é a concluída COM histórico/XP quando existe; cópia
       concluída nunca vem marcada por padrão. Só pendentes extras vêm marcadas. */
    const keeperOf = g => (typeof dupKeeperIndex === 'function') ? dupKeeperIndex(g) : 0;
    const list = groups.map(g => {
      const sorted = g.slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      const ki = keeperOf(sorted);
      const keeper = sorted[ki];
      const keeperNote = keeper && keeper.done && keeper.xpClaimed ? 'concluída com histórico/XP (manter)' : 'mais antiga (manter)';
      return `<div style="border-bottom:1px solid var(--bd);padding:8px 0" data-testid="dupes-group">
        <div style="font-weight:600;margin-bottom:4px">${esc(sorted[0].t)} <span style="color:var(--mu);font-weight:400;font-size:12px">· ${sorted.length} cópias</span></div>
        ${sorted.map((t, i) => {
          const isKeeper = i === ki;
          const precheck = !isKeeper && !t.done;
          const stateTxt = t.done ? ('concluída (Histórico' + (t.xpClaimed ? ' · XP ganho' : '') + ')') : 'pendente';
          const note = isKeeper ? ` · <b style="color:var(--ok)">${keeperNote}</b>` : (t.done ? ' · <b>não marcada por padrão</b> (tem histórico)' : '');
          return `<label style="display:flex;gap:8px;align-items:flex-start;padding:3px 0">
          <input type="checkbox" data-dupe="${esc(t.id)}" ${precheck ? 'checked' : ''} style="margin-top:2px">
          <span style="flex:1;font-size:12.5px;color:var(--mu)">${esc(taskDayLabel(t))} · ${esc(areaLabel(t.area))} · ${stateTxt}${note}</span>
        </label>`;
        }).join('')}
      </div>`;
    }).join('');
    const totalCopies = groups.reduce((a, g) => a + g.length, 0);
    body = `<div class="msg" data-testid="dupes-dryrun">Modo revisão (dry-run): nada foi excluído ainda. <b>${groups.length} grupo${groups.length===1?'':'s'} · ${totalCopies} tarefas.</b> A cópia mantida é a concluída com histórico/XP quando existe; cópias concluídas nunca vêm marcadas. Só o que estiver marcado vai para o lixo. Esc fecha.</div>${list}`;
  }
  el.innerHTML = `<div class="shortcuts-content" data-testid="dupes-modal" style="max-width:560px">
    <h3 style="margin-top:0">Verificar duplicadas</h3>
    ${body}
    <div class="acts" style="margin-top:12px">
      <button data-a="dupesApply" data-testid="dupes-apply" ${groups.length ? '' : 'disabled'}>Excluir selecionadas</button>
      <button data-a="closeDupes" data-testid="dupes-close">Fechar</button>
    </div>
  </div>`;
  document.body.appendChild(el);
  /* ETAPA 1.1: Escape fecha o modal de duplicadas (e se limpa sozinho depois). */
  const onEsc = e => {
    if (!document.contains(el)) { document.removeEventListener('keydown', onEsc, true); return; }
    if (e.key === 'Escape') { e.preventDefault(); el.remove(); document.removeEventListener('keydown', onEsc, true); }
  };
  document.addEventListener('keydown', onEsc, true);
}

/* --- BUSCA GLOBAL (overlay) --- */
function openSearch() {
  if (document.getElementById('searchModal')) { document.getElementById('searchInput')?.focus(); return; }
  const el = document.createElement('div');
  el.id = 'searchModal';
  el.className = 'search-modal';
  el.innerHTML = '<div class="search-content"><div class="search-head"><input id="searchInput" placeholder="Buscar em tudo…" value="" autofocus><button type="button" class="icon-x search-close" data-a="closeSearch" aria-label="Fechar busca" title="Fechar busca (Esc)">✕</button></div><div id="searchResults"></div><div class="msg search-hint">Esc ou ✕ fecha · Enter no primeiro resultado</div></div>';
  document.body.appendChild(el);
  setTimeout(() => document.getElementById('searchInput')?.focus(), 30);
  renderSearchResults('');
}
function closeSearch() {document.getElementById('searchModal')?.remove(); searchQuery = '';}
/* Ações da paleta (R5): só verbos que já existem no app. */
const SEARCH_ACTIONS = [
  {id: 'newTask', n: 'Nova tarefa', icon: 'plus', alias: 'criar adicionar tarefa nova'},
  {id: 'newJob', n: 'Nova vaga', icon: 'briefcase', alias: 'adicionar vaga candidatura colar'},
  {id: 'newContact', n: 'Novo contato', icon: 'user', alias: 'adicionar pessoa contato rede'},
  {id: 'openReview', n: 'Abrir revisão', icon: 'check', alias: 'revisao semanal ritual'}
];
function matchActions(q) {
  const s = String(q || '').trim().toLowerCase();
  if (s.length < 2) return [];
  return SEARCH_ACTIONS.filter(a => (a.n + ' ' + a.alias).toLowerCase().includes(s)).slice(0, 4);
}

/* Estado vazio da busca (R1): telas recentes + atalhos, em vez de só uma instrução. */
function searchEmptyHtml() {
  const chip = id => {
    const m = TAB_META[id]; if (!m) return '';
    return `<button class="search-tab-chip" data-a="searchGo" data-tab="${id}" data-target="">${ico(m.icon)} <span>${esc(m.n)}</span></button>`;
  };
  const quick = ['week', 'q', 'jobs', 'proj', 'people', 'config'];
  const rec = recentTabs.filter(id => TAB_META[id]).slice(0, 4);
  return `<div class="search-empty">
    ${rec.length ? `<div class="search-group-label">Recentes</div><div class="search-tab-chips">${rec.map(chip).join('')}</div>` : ''}
    <div class="search-group-label">Ir para</div><div class="search-tab-chips">${quick.map(chip).join('')}</div>
    <div class="search-group-label">Ações</div><div class="search-tab-chips">${['newTask', 'newJob', 'newContact'].map(id => {const a = SEARCH_ACTIONS.find(x => x.id === id); return a ? `<button class="search-tab-chip" data-a="searchAction" data-act="${a.id}">${ico(a.icon)} <span>${esc(a.n)}</span></button>` : '';}).join('')}</div>
    <div class="msg center">Digite para buscar tarefas, projetos, contatos e vagas.</div>
  </div>`;
}
function renderSearchResults(q) {
  searchQuery = q;
  const box = document.getElementById('searchResults');
  if (!box) return;
  searchIndex = -1;
  if (!String(q || '').trim()) {box.innerHTML = searchEmptyHtml(); return;}
  const r = globalSearch(q);
  if (!r) return;
  const tabHits = matchTabs(q);
  const actHits = matchActions(q);
  const total = Object.values(r).reduce((a,arr) => a + arr.length, 0) + tabHits.length + actHits.length;
  if (!total) {box.innerHTML = '<div class="msg center">Nada encontrado.</div>'; return;}
  const groups = [
    ['tasks','Tarefas','check','var(--ac)', t => ({title: t.t, sub: `${areaLabel(t.area)} · ${t.est?t.est+'min':'sem est.'}`, tab:'week', target:`[data-p="tasks:${t.id}:t"]`})],
    ['projects','Projetos','briefcase','#4fb3a2', p => {
      if (p.kind === 'course') {
        const st = p.study || {};
        const sub = [st.inst, studyTypeLabel(st.type)].filter(Boolean).join(' · ');
        return {title: p.n, sub, tab:'proj', seg:'course', target:`[data-p="projects:${p.id}:n"]`};
      }
      return {title: p.n, sub: areaLabel(p.area), tab:'proj', seg:'project', target:`[data-p="projects:${p.id}:n"]`};
    }],
    ['clients','Clientes','user','var(--ok)', c => ({title: c.n, sub: '', tab:'clients', target:`[data-p="clients:${c.id}:n"]`})],
    ['contacts','Contatos','mail','#e0626a', c => ({title: discreet ? maskContactName(c.n) : c.n, sub: discreet ? (c.type==='pro'?'Rede':'Amizade') : `${c.cat} · ${c.type==='pro'?'Rede':'Amizade'}`, tab:'people', seg: c.type, target:`[data-p="contacts:${c.id}:n"]`})],
    ['applications','Vagas','mail','#c9764a', a => ({title: `${a.client} — ${a.role||''}`, sub: jobStage(a).n, tab:'jobs', target:`[data-p="applications:${a.id}:client"]`})],
    ['skills','Habilidades','sparkle','#a374d4', s => ({title: s.n, sub: '', tab:'skills', target:`[data-p="skills:${s.id}:n"]`})],
    ['goals','Metas','target','var(--ac)', g => ({title: g.t, sub: [g.year || '', g.area ? areaLabel(g.area) : ''].filter(Boolean).join(' · '), tab:'goal', target:`[data-p="goals:${g.id}:t"]`})]
  ];
  let html = '<div class="search-counter">' + [
    tabHits.length ? tabHits.length + ' tela' + (tabHits.length > 1 ? 's' : '') : '',
    actHits.length ? actHits.length + ' ação' + (actHits.length > 1 ? 'ões' : '') : '',
    groups.filter(([k]) => r[k].length).map(([k,l]) => `${r[k].length} ${l.toLowerCase()}`).join(' · ')
  ].filter(Boolean).join(' · ') + '</div>';
  let first = true;
  if (tabHits.length) {
    html += '<div class="search-group"><div class="search-group-label">Telas</div>';
    tabHits.forEach(id => {
      const m = TAB_META[id]; const g = GROUP_BY_ID[m.group];
      html += `<div class="search-result" data-a="searchGo" data-tab="${id}" data-target="" data-first="${first?'1':'0'}"><span class="search-icon" style="color:var(--ac)" aria-hidden="true">${ico(m.icon)}</span><div class="search-body"><div class="search-title">${esc(m.n)}</div><div class="search-sub">${esc((g ? g.n : 'Utilitário') + ' › ' + m.n)}</div></div></div>`;
      first = false;
    });
    html += '</div>';
  }
  if (actHits.length) {
    html += '<div class="search-group"><div class="search-group-label">Ações</div>';
    actHits.forEach(a => {
      html += `<div class="search-result" data-a="searchAction" data-act="${a.id}" data-first="${first?'1':'0'}"><span class="search-icon" style="color:var(--bu)" aria-hidden="true">${ico(a.icon)}</span><div class="search-body"><div class="search-title">${esc(a.n)}</div><div class="search-sub">Ação</div></div></div>`;
      first = false;
    });
    html += '</div>';
  }
  groups.forEach(([k, label, icon, color, fmt]) => {
    if (!r[k].length) return;
    html += `<div class="search-group"><div class="search-group-label">${label}</div>`;
    r[k].forEach(item => {
      const info = fmt(item);
      html += `<div class="search-result" data-a="searchGo" data-tab="${info.tab}" data-seg="${esc(info.seg || '')}" data-target="${esc(info.target)}" data-first="${first?'1':'0'}">
        <span class="search-icon" style="color:${color}" aria-hidden="true">${ico(icon)}</span>
        <div class="search-body"><div class="search-title">${esc(info.title)}</div>${info.sub?`<div class="search-sub">${esc(info.sub)}</div>`:''}</div>
      </div>`;
      first = false;
    });
    html += '</div>';
  });
  box.innerHTML = html;
}
function goToSearchResult(tabName, target, seg) {
  closeSearch();
  if (seg === 'pro' || seg === 'personal') peopleMode = seg;
  if (seg === 'project' || seg === 'course') projView = seg;
  goToTab(tabName);
  render();
  if (!target) return;
  // Scroll + highlight após render (pequeno delay para o HTML existir no DOM)
  setTimeout(() => {
    const el = document.querySelector(target)?.closest('.card, .client-card, .contact-card, .job-card');
    if (el) {
      el.scrollIntoView({behavior:'smooth', block:'center'});
      el.classList.add('highlight');
      setTimeout(() => el.classList.remove('highlight'), 2100);
    }
  }, 120);
}

/* --- BANNER DE BACKUP --- */
function renderBackupBanner() {
  const el = document.getElementById('backupBanner');
  if (!el) return;
  if (recoveryNotice && recoveryNotice.type === 'blocked') {
    el.innerHTML = `<div class="backup-banner"><span>Não foi possível ler os dados salvos neste navegador. O conteúdo original foi preservado e nada foi apagado. Para continuar, importe um backup em Config → Importar.</span><button data-a="tab" data-t="config">Abrir Config</button></div>`;
    return;
  }
  if (recoveryNotice && recoveryNotice.type === 'recovered') {
    const when = new Date(recoveryNotice.ts).toLocaleString('pt-BR');
    el.innerHTML = `<div class="backup-banner"><span>Dados recuperados da cópia automática de segurança de ${when}. Se algo estiver faltando, importe seu backup mais recente.</span><button data-a="dismissRecovery" title="Ocultar">✕</button></div>`;
    return;
  }
  if (!shouldShowBackupReminder()) {el.innerHTML = ''; return;}
  const never = !S.cfg.lastBackupAt;
  const days = never ? 0 : Math.floor((Date.now() - S.cfg.lastBackupAt) / 86400000);
  const _bInfo = (typeof syncSummaryForBackup === 'function') ? syncSummaryForBackup() : {synced:false, logged:false};
  const lastBackupTxt = S.cfg.lastBackupAt ? new Date(S.cfg.lastBackupAt).toLocaleString('pt-BR') : 'nunca';
  const syncTxt = _bInfo.synced ? 'sincronização em dia' : (_bInfo.logged ? 'sincronização pendente (' + (_bInfo.pending || 0) + ')' : 'sem conta conectada');
  const text = never
    ? (_bInfo.logged ? 'Backup local nunca feito; conta conectada, ' + syncTxt + '. Baixe um JSON como cópia offline.' : 'Você ainda não fez backup. Seus dados vivem só neste navegador.')
    : `Último backup local: ${days} dia${days!==1?'s':''} atrás (${lastBackupTxt}).` + (_bInfo.logged ? ' Conta conectada, ' + syncTxt + '.' : '');
  el.innerHTML = `<div class="backup-banner" data-testid="backup-banner"><span>${text}</span><button data-a="dl" data-testid="backup-download">Baixar JSON</button><button data-a="dismissBackup" title="Ocultar por 24h" aria-label="Ocultar aviso de backup por 24 horas">✕</button></div>`;
}

/* --- AVISOS INFORMATIVOS (componente reutilizável) ---
   Markup único: .notice + .notice-text + ação opcional + ✕ de dispensar.
   Nunca use para avisos críticos (save bloqueado, dados ilegíveis, falha de
   sync): esses continuam sem ✕ e sempre visíveis. */
function notice(o) {
  const opts = o || {};
  const id = esc(opts.id || '');
  const tone = opts.tone === 'warn' ? ' notice--warn' : '';
  const label = esc(opts.dismissLabel || 'Dispensar aviso');
  const actions = opts.actions ? `<div class="notice-actions">${opts.actions}</div>` : '';
  const dismiss = opts.dismissible === false ? '' : `<button type="button" class="icon-x notice-dismiss" data-a="dismissNotice" data-notice="${id}" aria-label="${label}" title="${label}">✕</button>`;
  return `<div class="notice${tone}" data-notice="${id}"><div class="notice-text">${opts.html || ''}</div>${actions}${dismiss}</div>`;
}

// Escopo de dispensa por aviso. O de revisão vale para a semana ISO corrente
// (a mesma chave de cfg.reviewChecks); os demais são globais neste dispositivo.
function noticeScopeFor(id, now = new Date()) {
  return id === 'review-hint' ? iso(weekStart(now)) : 'global';
}

// "É dia de revisão semanal": aparece em Mon/Dom enquanto a revisão da semana
// não estiver concluída e o usuário não tiver dispensado o aviso nesta semana.
// Dispensar NÃO marca checks nem altera weekPriority.
function reviewHintHTML(now = new Date()) {
  const wIso = iso(weekStart(now));
  const checks = S.cfg.reviewChecks?.[wIso];
  const checkedCount = Object.keys(checks || {}).filter(k => checks[k]).length;
  const reviewDone = checkedCount >= 4 && S.cfg.weekPriority?.[wIso]?.text;
  if (!reviewDone && [0, 6].includes((now.getDay() + 6) % 7) && !isNoticeDismissed('review-hint', wIso)) {
    return notice({
      id: 'review-hint',
      html: '<b>É dia de revisão semanal.</b> <a href="#" data-a="tab" data-t="review">Abrir →</a>'
    });
  }
  return '';
}

/* --- NAVEGAÇÃO: fonte única (R1 — plano §4) ---
   Grupos, rótulos, ícones e aliases vivem aqui. A faixa plana do desktop ainda usa a
   ordem atual (R3 troca por 6 áreas); o sheet, a busca e a linha de contexto derivam daqui. */
const NAV_GROUPS = [
  {id: 'today',    n: 'Hoje',      icon: 'today',     def: 'week',   tabs: ['week']},
  {id: 'plan',     n: 'Planejar',  icon: 'inbox',     def: 'q',      tabs: ['q', 'cal', 'goal']},
  {id: 'work',     n: 'Trabalho',  icon: 'briefcase', def: 'proj',   tabs: ['proj', 'clients', 'jobs', 'earn', 'skills']},
  {id: 'people',   n: 'Pessoas',   icon: 'user',      def: 'people', tabs: ['people']},
  {id: 'progress', n: 'Progresso', icon: 'chart',     def: 'stats',  tabs: ['stats', 'history']},
  {id: 'review',   n: 'Revisar',   icon: 'checklist', def: 'review', tabs: ['review', 'cmds']}
];
/* v157 — descrição curta de cada área: tooltip e apoio do aria-label. */
const NAV_DESC = {
  today:    'Semana e tarefas do dia',
  plan:     'Fila, prazos e metas',
  work:     'Projetos, clientes, vagas e rendimento',
  people:   'Rede, pessoal e órbitas',
  progress: 'Estatísticas e histórico',
  review:   'Revisão semanal e comandos',
  config:   'Tema, logo, backup e preferências'
};
const TAB_META = {
  week:    {n: 'Hoje',        short: 'Hoje',      group: 'today',    icon: 'today',     desc: 'Semana e tarefas do dia',       aliases: ['hoje', 'dia', 'semana', 'tarefas', 'week']},
  q:       {n: 'Fila',        short: 'Fila',      group: 'plan',     icon: 'inbox',     desc: 'Tarefas sem data (backlog)',    aliases: ['fila', 'backlog', 'inbox', 'queue']},
  cal:     {n: 'Prazos',      short: 'Prazos',    group: 'plan',     icon: 'calendar',  desc: 'Calendário mensal de prazos',   aliases: ['prazos', 'calendario', 'datas', 'cal']},
  goal:    {n: 'Metas',       short: 'Metas',     group: 'plan',     icon: 'target',    desc: 'Metas por ano, WOOP e marcos',  aliases: ['metas', 'objetivos', 'goals', 'woop']},
  proj:    {n: 'Projetos',    short: 'Projetos',  group: 'work',     icon: 'folder',    desc: 'Projetos ativos e disciplinas', aliases: ['projetos', 'projeto', 'proj', 'disciplina', 'disciplinas']},
  clients: {n: 'Clientes',    short: 'Clientes',  group: 'work',     icon: 'building',  desc: 'Clientes e projetos ligados',   aliases: ['clientes', 'cliente', 'clients']},
  jobs:    {n: 'Vagas',       short: 'Vagas',     group: 'work',     icon: 'briefcase', desc: 'Funil de vagas e follow-ups',   aliases: ['vagas', 'vaga', 'candidaturas', 'jobs']},
  earn:    {n: 'Rendimento',  short: 'Ganhos',    group: 'work',     icon: 'wallet',    desc: 'Receita por cliente e hora',    aliases: ['rendimento', 'ganhos', 'receita', 'dinheiro', 'earn']},
  skills:  {n: 'Habilidades', short: 'Skills',    group: 'work',     icon: 'sparkle',   desc: 'XP e evolução por habilidade',  aliases: ['habilidades', 'skill', 'skills', 'xp']},
  people:  {n: 'Pessoas',     short: 'Pessoas',   group: 'people',   icon: 'user',      desc: 'Rede, pessoal e órbitas',       aliases: ['pessoas', 'rede', 'pessoal', 'amizades', 'contatos', 'people']},
  stats:   {n: 'Stats',       short: 'Stats',     group: 'progress', icon: 'chart',     desc: 'Estatísticas e mapa de calor',  aliases: ['stats', 'estatisticas', 'numeros']},
  history: {n: 'Histórico',   short: 'Histór.',   group: 'progress', icon: 'history',   desc: 'Concluídas e relatório semanal',aliases: ['historico', 'concluidas', 'logs', 'history']},
  review:  {n: 'Revisão',     short: 'Revisão',   group: 'review',   icon: 'checklist', desc: 'Ritual semanal e prioridades',  aliases: ['revisao', 'semanal', 'review']},
  cmds:    {n: 'Comandos',    short: 'Comand.',   group: 'review',   icon: 'terminal',  desc: 'Atalhos e guia rápido',         aliases: ['comandos', 'atalhos', 'referencia', 'cmds']},
  config:  {n: 'Config',      short: 'Config',    group: 'util',     icon: 'sliders',   desc: 'Tema, logo, sync e backup',     aliases: ['config', 'configuracoes', 'ajustes', 'tema', 'backup']}
};
const GROUP_BY_ID = {};
NAV_GROUPS.forEach(g => {GROUP_BY_ID[g.id] = g;});
const GROUP_OF_TAB = {};
NAV_GROUPS.forEach(g => g.tabs.forEach(t => {GROUP_OF_TAB[t] = g.id;}));
// Ordem histórica dos 15 IDs (R1). Desde o R3 a navegação não usa esta lista: a faixa
// virou 6 áreas + subnav. Mantida para testes, compatibilidade e leitura do inventário.
const TAB_ORDER = ['week', 'q', 'jobs', 'proj', 'clients', 'earn', 'cal', 'goal', 'skills', 'stats', 'review', 'people', 'history', 'cmds', 'config'];
const TABS = TAB_ORDER.map(id => [id, TAB_META[id].n]);
const BOTTOM_TABS = ['week', 'q', 'proj', 'people', 'more'];
const BOTTOM_LABELS = {week: 'Hoje', q: 'Fila', proj: 'Projetos', people: 'Pessoas', more: 'Mais'};
const BOTTOM_ICONS = {week: 'today', q: 'inbox', proj: 'folder', people: 'user', more: 'menu'};

/* D9 — clique na área abre a última tela usada do grupo; na primeira vez, o padrão. */
function lastTabForGroup(g) {
  if (typeof g === 'string') g = GROUP_BY_ID[g];
  if (!g) return '';
  const last = lastTabByGroup[g.id];
  return (last && g.tabs.includes(last)) ? last : g.def;
}

/* R5 — toda troca de tela passa por aqui: hash, recentes, último grupo e aba. */
function tabFromHash() {
  const loc = (typeof location !== 'undefined') ? location : null;
  if (!loc) return '';
  const h = String(loc.hash || '').replace(/^#\/?/, '');
  return TAB_META[h] ? h : '';
}
function goToTab(id, opts) {
  if (!TAB_META[id]) return false;
  opts = opts || {};
  tab = id;
  selectedTaskId = null;
  if (typeof hoveredTaskId !== 'undefined') hoveredTaskId = null;
  if (typeof revealedContacts !== 'undefined') revealedContacts.clear();
  pushRecentTab(id);
  rememberTabGroup(id);
  try { localStorage.setItem('atelier_last_tab_v1', id); } catch (e) {}
  if (!opts.fromHash) {
    const h = '#/' + id;
    try {
      if (typeof location !== 'undefined' && location.hash !== h) {
        if (opts.replace && history.replaceState) history.replaceState(null, '', h);
        else location.hash = h;
      }
    } catch (e) { try { location.hash = h; } catch (e2) {} }
  }
  return true;
}
/* Voltar/avançar do navegador e PWA reaberto. */
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('hashchange', () => {
    // Ponte do agente via link: #/agente?cmd=... abre Config, executa (somente leitura) e mostra o retorno no DOM.
    try {
      const hm = String(location.hash || '').match(/^#\/agente\?(.*)$/);
      if (hm) {
        const cmd = new URLSearchParams(hm[1]).get('cmd') || '';
        goToTab('config', {fromHash: true});
        render();
        if (cmd) {
          const ta = document.getElementById('agentCmd'); if (ta) ta.value = cmd;
          if (typeof agentBridgeRun === 'function') agentBridgeShow(JSON.stringify(agentBridgeRun(cmd), null, 2));
        }
        return;
      }
    } catch (e) {}
    const id = tabFromHash();
    if (!id || id === tab) return;
    goToTab(id, {fromHash: true});
    render();
  });
}

/* Um grupo tem menu quando oferece mais de um destino (ou os segmentos de
   Pessoas). Hoje e Config não abrem dropdown: são destinos únicos. */
function groupHasMenu(g) {
  return !!g && (g.id === 'people' || g.tabs.length > 1);
}

/* Primeira fileira (≥641 px): 6 áreas. Config fica na engrenagem do header. */
function navAreasHtml() {
  const active = GROUP_OF_TAB[tab] || '';
  return NAV_GROUPS.map(g => {
    const on = g.id === active;
    const menu = groupHasMenu(g);
    return `<button class="nav-area${on ? ' on' : ''}" data-a="navArea" data-group="${g.id}"${on ? ' aria-current="true"' : ''}${menu ? ' aria-haspopup="true" aria-expanded="false"' : ''}>${esc(g.n)}</button>`;
  }).join('');
}

/* Segunda fileira: destinos do grupo ativo. Hoje não tem subnav; Pessoas usa o segmento. */
function navSubHtml() {
  const m = TAB_META[tab];
  if (!m) return '';
  const g = GROUP_BY_ID[m.group];
  if (!g) return '';
  if (g.id === 'people') {
    const seg = peopleMode === 'personal' ? 'personal' : 'pro';
    return `<div class="nav-sub" role="group" aria-label="Pessoas: segmento"><button class="nav-subitem${seg === 'pro' ? ' on' : ''}" data-a="peopleSeg" data-type="pro" aria-pressed="${seg === 'pro'}">Rede</button><button class="nav-subitem${seg === 'personal' ? ' on' : ''}" data-a="peopleSeg" data-type="personal" aria-pressed="${seg === 'personal'}">Pessoal</button></div>`;
  }
  if (g.tabs.length <= 1) return '';
  return `<div class="nav-sub" role="group" aria-label="${esc(g.n)}">${g.tabs.map(id => {
    const on = id === tab;
    return `<button class="nav-subitem${on ? ' on' : ''}" data-a="tab" data-t="${id}"${on ? ' aria-current="page"' : ''}>${esc(TAB_META[id].n)}</button>`;
  }).join('')}</div>`;
}

/* Dropdown de desktop (≥1024): mesma lista da subnav, mas navega por `tab`.
   Usado no hover/foco da área; no tablet/telefone a segunda fileira continua. */
function navDropdownHtml(gid) {
  const g = GROUP_BY_ID[gid];
  if (!g) return '';
  if (g.id === 'people') {
    const seg = peopleMode === 'personal' ? 'personal' : 'pro';
    return `<div class="nav-sub" role="group" aria-label="Pessoas: ir para"><button class="nav-subitem${seg === 'pro' ? ' on' : ''}" data-a="tab" data-t="people" data-seg="pro"${tab === 'people' && seg === 'pro' ? ' aria-current="page"' : ''}>Rede</button><button class="nav-subitem${seg === 'personal' ? ' on' : ''}" data-a="tab" data-t="people" data-seg="personal"${tab === 'people' && seg === 'personal' ? ' aria-current="page"' : ''}>Pessoal</button></div>`;
  }
  if (g.tabs.length <= 1) return '';
  return `<div class="nav-sub" role="group" aria-label="${esc(g.n)}">${g.tabs.map(id => {
    const on = id === tab;
    return `<button class="nav-subitem${on ? ' on' : ''}" data-a="tab" data-t="${id}"${on ? ' aria-current="page"' : ''}>${esc(TAB_META[id].n)}</button>`;
  }).join('')}</div>`;
}

/* --- MENU LATERAL DESKTOP (v157) ---
   Acordeão guiado pela rota: só o grupo ativo mostra os filhos. A marca fica
   no topo e o Config no rodapé; lado/recolhimento vivem no <html> (pré-paint). */
function sidebarSideState() {
  try {
    const h = document.documentElement;
    if (h && typeof h.getAttribute === 'function') {
      const v = h.getAttribute('data-sb-side');
      if (v === 'right' || v === 'left') return v;
    }
    if (h && h.dataset && (h.dataset.sbSide === 'right' || h.dataset.sbSide === 'left')) return h.dataset.sbSide;
  } catch (e) {}
  return (typeof getSidebarSide === 'function') ? getSidebarSide() : 'left';
}
function isSidebarCollapsed() {
  try {
    const h = document.documentElement;
    if (h && typeof h.getAttribute === 'function') {
      const v = h.getAttribute('data-sb-collapsed');
      if (v === 'true') return true;
      if (v === 'false') return false;
    }
    if (h && h.dataset && (h.dataset.sbCollapsed === 'true' || h.dataset.sbCollapsed === 'false')) return h.dataset.sbCollapsed === 'true';
  } catch (e) {}
  return (typeof getSidebarCollapsed === 'function') ? getSidebarCollapsed() : false;
}
function sideTip(name, desc) {
  return `<span class="side-tip" aria-hidden="true">${desc ? `<b>${esc(name)}</b> ` : ''}${esc(desc || name)}</span>`;
}
function sideSubHtml(g) {
  if (g.id === 'people') {
    const seg = peopleMode === 'personal' ? 'personal' : 'pro';
    return `<button class="side-subitem${seg === 'pro' ? ' on' : ''}" data-a="peopleSeg" data-type="pro" aria-pressed="${seg === 'pro'}">${ico('briefcase', 'side-sub-ico')}<span>Rede</span></button><button class="side-subitem${seg === 'personal' ? ' on' : ''}" data-a="peopleSeg" data-type="personal" aria-pressed="${seg === 'personal'}">${ico('user', 'side-sub-ico')}<span>Pessoal</span></button>`;
  }
  return g.tabs.map(id => {
    const on = id === tab;
    const m = TAB_META[id];
    return `<button class="side-subitem${on ? ' on' : ''}" data-a="tab" data-t="${id}"${on ? ' aria-current="page"' : ''} title="${esc(m.desc || m.n)}">${ico(m.icon, 'side-sub-ico')}<span>${esc(m.n)}</span></button>`;
  }).join('');
}
/* v158 — o chevron abre/fecha os destinos de qualquer grupo sem trocar de tela.
   O mapa guarda só as exceções ao acordeão da rota; é zerado quando a aba muda. */
let sideGroupToggles = {};
let sideTogglesTab = null;
/* v159 — flyout do rail: estado compartilhado pelo markup da sidebar, pelo
   painel #subnav e pelo render. */
let sideFlyoutGroup = '';
let sideFlyoutTimer = null;
let sideFlyoutFocusLock = 0;
function lockSideFlyoutFocus(ms) { sideFlyoutFocusLock = Date.now() + (ms || 400); }
function sideGroupIsOpen(g) {
  if (!g || !groupHasMenu(g)) return false;
  if (Object.prototype.hasOwnProperty.call(sideGroupToggles, g.id)) return !!sideGroupToggles[g.id];
  return g.id === (GROUP_OF_TAB[tab] || '');
}
function setSideGroupOpen(gid, open) {
  if (!gid) return;
  sideGroupToggles[gid] = !!open;
}
function resetSideGroupToggles() { sideGroupToggles = {}; }
function toggleSideGroup(gid) {
  const g = NAV_GROUPS.find(x => x.id === gid);
  if (g) setSideGroupOpen(gid, !sideGroupIsOpen(g));
}
/* v159 — no rail o aria-expanded da área representa o flyout, não o
   acordeão inline (que fica oculto pelo CSS). */
function sideGroupAriaExpanded(g, expanded) {
  if (!g || !groupHasMenu(g)) return false;
  if (isSidebarCollapsed()) return sideFlyoutGroup === g.id;
  return !!expanded;
}
function sideNavHtml() {
  // v198 — Rail recolhida: TODAS as 14 abas em 1 clique com ícone temático,
  // micro-rótulo e separadores entre grupos (sem hover/dropdown).
  if (isSidebarCollapsed()) {
    return `<div class="side-rail">${NAV_GROUPS.map((g, gi) => {
      const sep = gi > 0 ? '<div class="side-rail-sep" aria-hidden="true"></div>' : '';
      const btns = g.tabs.map(id => {
        const m = TAB_META[id];
        if (!m) return '';
        const on = id === tab;
        const shortLbl = m.short || m.n;
        const desc = m.desc || '';
        return `<button class="side-rail-btn${on ? ' on' : ''}" data-a="tab" data-t="${id}"${on ? ' aria-current="page"' : ''} aria-label="${esc(m.n + (desc ? ': ' + desc : ''))}">${ico(m.icon, 'side-ico side-rail-ico')}<span class="side-rail-lbl">${esc(shortLbl)}</span>${sideTip(m.n, desc)}</button>`;
      }).join('');
      return sep + btns;
    }).join('')}</div>`;
  }
  const active = GROUP_OF_TAB[tab] || '';
  return NAV_GROUPS.map(g => {
    const on = g.id === active;
    const menu = groupHasMenu(g);
    const expanded = menu && sideGroupIsOpen(g);
    const rail = isSidebarCollapsed();
    const ariaExpanded = sideGroupAriaExpanded(g, expanded);
    const desc = NAV_DESC[g.id] || '';
    const chev = menu
      ? `<button class="side-chev-btn" data-a="sidePeek" data-group="${g.id}" tabindex="-1" aria-expanded="${expanded}" aria-label="${esc((expanded ? 'Fechar' : 'Abrir') + ' os destinos de ' + g.n)}">${ico('chevron-down', 'side-chev')}</button>`
      : '';
    const head = `<button class="side-group-btn${on ? ' on' : ''}${menu ? ' has-menu' : ''}" data-a="navArea" data-group="${g.id}"${on ? ' aria-current="true"' : ''}${menu ? ` aria-expanded="${ariaExpanded}"` : ''}${menu && rail ? ' aria-haspopup="true"' : ''} aria-label="${esc(g.n + (desc ? ': ' + desc : ''))}">${ico(g.icon, 'side-ico')}<span class="side-label">${esc(g.n)}</span>${sideTip(g.n, desc)}</button>`;
    const sub = expanded ? `<div class="side-sub" role="group" aria-label="${esc(g.n)}">${sideSubHtml(g)}</div>` : '';
    return `<div class="side-group">${head}${chev}${sub}</div>`;
  }).join('');
}
function sideFootHtml() {
  const collapsed = isSidebarCollapsed();
  const side = sidebarSideState();
  const cfgOn = tab === 'config';
  const collapseLabel = collapsed ? 'Expandir' : 'Recolher';
  const collapseDesc = collapsed ? 'Mostrar menu completo' : 'Mostrar todas as abas em ícones';
  const flipLabel = side === 'left' ? 'Direita' : 'Esquerda';
  const flipDesc = 'Mover o menu para a ' + (side === 'left' ? 'direita' : 'esquerda');
  if (collapsed) {
    return `<button class="side-rail-btn${cfgOn ? ' on' : ''}" data-a="tab" data-t="config"${cfgOn ? ' aria-current="page"' : ''} aria-label="Config: ${esc(NAV_DESC.config)}">${ico('sliders', 'side-ico side-rail-ico')}<span class="side-rail-lbl">Config</span>${sideTip('Config', NAV_DESC.config)}</button>
    <div class="side-toggle side-toggle--rail">
      <button class="side-tool" data-a="sideCollapse" aria-label="${esc(collapseLabel)} o menu — ${esc(collapseDesc)}">${ico('chevron-down', 'side-ico side-collapse-ico')}${sideTip(collapseLabel, collapseDesc)}</button>
      <button class="side-tool" data-a="sideFlip" aria-label="${esc(flipDesc)}">${ico('repeat', 'side-ico')}${sideTip(flipLabel, flipDesc)}</button>
    </div>`;
  }
  return `<button class="side-tool${cfgOn ? ' on' : ''}" data-a="tab" data-t="config"${cfgOn ? ' aria-current="page"' : ''} aria-label="Config: ${esc(NAV_DESC.config)}">${ico('sliders', 'side-ico')}<span class="side-label">Config</span>${sideTip('Config', NAV_DESC.config)}</button>
  <div class="side-toggle">
    <button class="side-tool" data-a="sideCollapse" aria-label="${esc(collapseLabel)} o menu — ${esc(collapseDesc)}">${ico('chevron-down', 'side-ico side-collapse-ico')}<span class="side-label">${esc(collapseLabel)}</span>${sideTip(collapseLabel, collapseDesc)}</button>
    <button class="side-tool" data-a="sideFlip" aria-label="${esc(flipDesc)}">${ico('repeat', 'side-ico')}<span class="side-label">${esc(flipLabel)}</span>${sideTip(flipLabel, flipDesc)}</button>
  </div>`;
}
/* Aplica o estado visual no <html> e, ao trocar de lado, move o <aside> no DOM
   para a ordem de tabulação acompanhar o lado escolhido. */
function applySidebarLayout(side, collapsed) {
  side = side === 'right' ? 'right' : 'left';
  const h = document.documentElement;
  try {
    if (h && typeof h.setAttribute === 'function') {
      h.setAttribute('data-sb-side', side);
      h.setAttribute('data-sb-collapsed', collapsed ? 'true' : 'false');
    } else if (h && h.dataset) {
      h.dataset.sbSide = side;
      h.dataset.sbCollapsed = collapsed ? 'true' : 'false';
    }
  } catch (e) {}
  try {
    const shell = document.getElementById('appShell');
    const aside = document.getElementById('sideNav');
    const wrap = (shell && typeof shell.querySelector === 'function') ? shell.querySelector('.wrap') : null;
    if (!shell || !aside || !wrap || typeof shell.insertBefore !== 'function') return;
    const first = shell.firstElementChild;
    if (side === 'right') {
      if (first !== wrap) shell.insertBefore(wrap, aside);
    } else if (first !== aside) {
      shell.insertBefore(aside, wrap);
    }
  } catch (e) {}
}
function renderSideNav() {
  const menu = document.getElementById('sideMenu');
  if (menu) menu.innerHTML = sideNavHtml();
  const foot = document.getElementById('sideFoot');
  if (foot) foot.innerHTML = sideFootHtml();
  applySidebarLayout(sidebarSideState(), isSidebarCollapsed());
}
/* Sem preferência salva, o rail acompanha o viewport (1024–1199). Com escolha
   do usuário, o resize não mexe — a preferência manda. */
if (typeof window !== 'undefined' && window.addEventListener) {
  let _sbResize = null;
  window.addEventListener('resize', () => {
    clearTimeout(_sbResize);
    _sbResize = setTimeout(() => {
      let saved = null;
      try { saved = localStorage.getItem(SIDEBAR_COLLAPSED_KEY); } catch (e) {}
      if (saved === '1' || saved === '0') return;
      const want = ((window.innerWidth || 0) > 0) && window.innerWidth < 1200;
      if (want === isSidebarCollapsed()) return;
      applySidebarLayout(sidebarSideState(), want);
      renderSideNav();
    }, 120);
  });
}

/* --- Dropdown de área no desktop (v143) ---
   Só ≥1024 px e só com ponteiro fino; no tablet a segunda fileira é fixa.
   A área continua abrindo a última tela do grupo (D9); o painel flutua por
   cima do conteúdo, sem empurrar a página. Teclado: foco abre, ↓ entra,
   Esc fecha e devolve o foco à área. */
let areaMenuGroup = '';
let areaMenuTimer = null;
function desktopNav() {
  try { return window.matchMedia('(min-width:1024px)').matches; } catch (e) { return false; }
}
function areaMenuIsOpen() {
  const sub = document.getElementById('subnav');
  return !!(sub && sub.classList && sub.classList.contains('nav-dropdown-open'));
}
function positionAreaMenu(anchor) {
  const sub = document.getElementById('subnav');
  if (!sub || !anchor || !anchor.getBoundingClientRect) return;
  const r = anchor.getBoundingClientRect();
  const vw = window.innerWidth || 1024;
  const w = sub.offsetWidth || 0;
  sub.style.left = Math.max(12, Math.min(Math.round(r.left), vw - w - 12)) + 'px';
  sub.style.top = Math.round(r.bottom + 6) + 'px';
}
function showAreaMenu(gid, anchor) {
  if (!desktopNav() || !anchor) return;
  if (sideFlyoutIsOpen()) hideSideFlyout();
  const sub = document.getElementById('subnav');
  if (!sub) return;
  const html = navDropdownHtml(gid);
  if (!html) { hideAreaMenu(); return; }
  clearTimeout(areaMenuTimer);
  areaMenuGroup = gid;
  if (sub.innerHTML !== html) sub.innerHTML = html;
  sub.hidden = false;
  sub.classList.add('nav-dropdown-open');
  sub.dataset.group = gid;
  document.querySelectorAll('#nav .nav-area').forEach(b => b.setAttribute('aria-expanded', b.dataset.group === gid ? 'true' : 'false'));
  positionAreaMenu(anchor);
}
function hideAreaMenu() {
  clearTimeout(areaMenuTimer);
  areaMenuTimer = null;
  areaMenuGroup = '';
  document.querySelectorAll('#nav .nav-area').forEach(b => b.setAttribute('aria-expanded', 'false'));
  hideSideFlyout();
  const sub = document.getElementById('subnav');
  if (!sub || !sub.classList || !sub.classList.contains('nav-dropdown-open')) return;
  sub.classList.remove('nav-dropdown-open');
  sub.style.left = ''; sub.style.top = '';
  delete sub.dataset.group;
  const html = navSubHtml();
  sub.innerHTML = html;
  sub.hidden = !html;
}
function scheduleHideAreaMenu(delay) {
  clearTimeout(areaMenuTimer);
  areaMenuTimer = setTimeout(() => {
    const ae = document.activeElement;
    if (ae && ae.closest && (ae.closest('#nav') || ae.closest('#subnav'))) return;
    hideAreaMenu();
  }, delay == null ? 160 : delay);
}

/* --- FLYOUT DO RAIL (v159) ---
   No desktop recolhido, hover/foco numa área mostra os destinos num painel
   flutuante. Reaproveita #subnav + navDropdownHtml (fonte única de abas) e
   abre para o lado oposto ao da sidebar. Clicar na área continua indo para a
   última tela do grupo (D9); o flyout é só o atalho para os demais destinos. */
function sideFlyoutIsOpen() {
  const sub = document.getElementById('subnav');
  return !!(sub && sub.classList && sub.classList.contains('side-flyout'));
}
function positionSideFlyout(anchor) {
  const sub = document.getElementById('subnav');
  if (!sub || !anchor || !anchor.getBoundingClientRect) return;
  const r = anchor.getBoundingClientRect();
  const nav = document.getElementById('sideNav');
  const nr = (nav && nav.getBoundingClientRect) ? nav.getBoundingClientRect() : null;
  const vw = window.innerWidth || 1024;
  const vh = window.innerHeight || 768;
  const w = sub.offsetWidth || 196;
  const h = sub.offsetHeight || 0;
  const gap = 8;
  let left = sidebarSideState() === 'right'
    ? ((nr ? nr.left : r.left) - w - gap)
    : ((nr ? nr.right : r.right) + gap);
  left = Math.max(8, Math.min(left, vw - w - 8));
  let top = r.top;
  top = Math.max(8, Math.min(top, vh - h - 8));
  sub.style.left = Math.round(left) + 'px';
  sub.style.top = Math.round(top) + 'px';
}
function showSideFlyout(gid, anchor) {
  if (!desktopNav() || !isSidebarCollapsed() || !anchor) return;
  const g = GROUP_BY_ID[gid];
  if (!g || !groupHasMenu(g)) return;
  const sub = document.getElementById('subnav');
  if (!sub) return;
  if (areaMenuIsOpen() && !sideFlyoutIsOpen()) hideAreaMenu();
  if (sideFlyoutIsOpen() && sideFlyoutGroup === gid) { positionSideFlyout(anchor); return; }
  clearTimeout(sideFlyoutTimer);
  sideFlyoutTimer = null;
  sideFlyoutGroup = gid;
  sub.innerHTML = navDropdownHtml(gid);
  sub.hidden = false;
  sub.classList.add('nav-dropdown-open');
  sub.classList.add('side-flyout');
  sub.dataset.group = gid;
  document.querySelectorAll('#sideNav .side-group-btn.has-menu').forEach(b => {
    if (b.dataset && b.dataset.group) b.setAttribute('aria-expanded', b.dataset.group === gid ? 'true' : 'false');
  });
  positionSideFlyout(anchor);
}
function hideSideFlyout() {
  clearTimeout(sideFlyoutTimer);
  sideFlyoutTimer = null;
  sideFlyoutGroup = '';
  const sub = document.getElementById('subnav');
  if (sub && sub.classList && sub.classList.contains('side-flyout')) {
    sub.classList.remove('side-flyout');
    sub.classList.remove('nav-dropdown-open');
    sub.style.left = ''; sub.style.top = '';
    delete sub.dataset.group;
    const html = navSubHtml();
    sub.innerHTML = html;
    sub.hidden = !html;
  }
  // Devolve o aria-expanded ao acordeão inline quando a sidebar está aberta.
  const rail = isSidebarCollapsed();
  document.querySelectorAll('#sideNav .side-group-btn.has-menu').forEach(b => {
    const g = GROUP_BY_ID[b.dataset.group];
    b.setAttribute('aria-expanded', rail ? 'false' : String(!!(g && sideGroupIsOpen(g))));
  });
}
function scheduleHideSideFlyout(delay) {
  clearTimeout(sideFlyoutTimer);
  sideFlyoutTimer = setTimeout(() => {
    const ae = document.activeElement;
    if (ae && ae.closest && (ae.closest('#sideNav .side-group-btn') || ae.closest('#subnav'))) return;
    hideSideFlyout();
  }, delay == null ? 160 : delay);
}

/* Hover/foco das áreas no desktop. Delegado no documento porque #nav é
   recriada a cada render(). O atraso evita piscar ao atravessar o vão. */
if (typeof document !== 'undefined' && document.addEventListener) {
  const areaOf = el => (el && el.closest) ? el.closest('#nav .nav-area') : null;
  document.addEventListener('mouseover', ev => {
    const area = areaOf(ev.target);
    if (!area || !desktopNav()) return;
    showAreaMenu(area.dataset.group, area);
  });
  document.addEventListener('mouseout', ev => {
    const area = areaOf(ev.target);
    if (!area || !desktopNav()) return;
    const to = ev.relatedTarget;
    if (to && to.closest && (to.closest('#nav .nav-area') || to.closest('#subnav'))) return;
    scheduleHideAreaMenu();
  });
  document.addEventListener('mouseover', ev => {
    if (ev.target && ev.target.closest && ev.target.closest('#subnav')) {
      clearTimeout(areaMenuTimer);
      clearTimeout(sideFlyoutTimer);
    }
  });
  document.addEventListener('mouseout', ev => {
    const sub = ev.target && ev.target.closest ? ev.target.closest('#subnav') : null;
    if (!sub) return;
    const to = ev.relatedTarget;
    if (to && to.closest && (to.closest('#subnav') || to.closest('#nav .nav-area') || to.closest('#sideNav .side-group-btn'))) return;
    scheduleHideAreaMenu();
    if (sideFlyoutIsOpen()) scheduleHideSideFlyout();
  });
  document.addEventListener('focusin', ev => {
    const area = areaOf(ev.target);
    if (!area || !desktopNav()) return;
    showAreaMenu(area.dataset.group, area);
  });
  document.addEventListener('focusout', ev => {
    if (!desktopNav()) return;
    const t = ev.target;
    if (!t || !t.closest || (!t.closest('#nav .nav-area') && !t.closest('#subnav'))) return;
    setTimeout(() => {
      const ae = document.activeElement;
      if (ae && ae.closest && (ae.closest('#nav') || ae.closest('#subnav'))) return;
      scheduleHideAreaMenu(0);
    }, 0);
  });
  document.addEventListener('pointerdown', ev => {
    if (!areaMenuIsOpen()) return;
    const t = ev.target;
    if (t && t.closest && (t.closest('#nav') || t.closest('#subnav'))) return;
    hideAreaMenu();
  }, true);
  /* v198 — na rail todas as abas estão visíveis em 1 clique; sem flyout no hover/foco. */
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('scroll', () => { if (areaMenuIsOpen()) hideAreaMenu(); }, { passive: true });
    window.addEventListener('resize', () => { if (areaMenuIsOpen()) hideAreaMenu(); });
  }
}

/* A subnav pode rolar em larguras apertadas; mantém o destino ativo visível. */
function scrollNavToActive() {
  const nav = document.getElementById('subnav');
  if (!nav || !nav.clientWidth) return;
  const on = nav.querySelector('button.on');
  if (!on) return;
  const nr = nav.getBoundingClientRect(), br = on.getBoundingClientRect();
  if (br.left < nr.left + 4 || br.right > nr.right - 4) {
    nav.scrollLeft += (br.left - nr.left) - (nav.clientWidth - on.offsetWidth) / 2;
  }
}

/* Busca de telas: rótulo, id, grupo e aliases. */
function matchTabs(q) {
  const s = String(q || '').trim().toLowerCase();
  if (s.length < 2) return [];
  const score = id => {
    const m = TAB_META[id]; if (!m) return 0;
    const n = m.n.toLowerCase();
    const al = m.aliases || [];
    if (n === s || al.includes(s)) return 4;
    if (n.startsWith(s)) return 3;
    if (al.some(a => a.startsWith(s))) return 2;
    if (n.includes(s)) return 1;
    return 0;
  };
  return Object.keys(TAB_META).map(id => ({id, s: score(id)})).filter(x => x.s > 0)
    .sort((a, b) => b.s - a.s).map(x => x.id).slice(0, 6);
}

/* --- MENU "MAIS" (mobile): grupos, busca, recentes e diálogo acessível --- */
let moreSheetOpener = null;
function moreItemHtml(id, seg) {
  const m = TAB_META[id];
  if (!m) return '';
  const label = seg ? (seg === 'personal' ? 'Pessoal' : 'Rede') : m.n;
  const icon = seg ? (seg === 'personal' ? 'user' : 'briefcase') : m.icon;
  const on = seg ? (id === tab && peopleMode === seg) : id === tab;
  return `<button class="more-item${on ? ' on' : ''}" data-a="tab" data-t="${id}"${seg ? ` data-seg="${seg}"` : ''}${on ? ' aria-current="page"' : ''}><span class="more-ico" aria-hidden="true">${ico(icon)}</span><span class="more-lbl">${esc(label)}</span></button>`;
}
function moreGroupsHtml(q) {
  const query = String(q || '').trim().toLowerCase();
  const hit = (id, extra) => {
    const m = TAB_META[id];
    if (!m) return false;
    if (!query) return true;
    const g = GROUP_BY_ID[m.group];
    return [m.n, id, g ? g.n : '', (m.aliases || []).join(' '), extra || ''].join(' ').toLowerCase().includes(query);
  };
  const sections = NAV_GROUPS.map(g => {
    if (g.id === 'today') return null;
    if (g.id === 'people') {
      if (BOTTOM_TABS.indexOf('people') >= 0) return null;
      if (!hit('people', 'rede pessoal')) return null;
      return {g, html: moreItemHtml('people', 'pro') + moreItemHtml('people', 'personal')};
    }
    const ids = g.tabs.filter(id => BOTTOM_TABS.indexOf(id) < 0 && hit(id));
    if (!ids.length) return null;
    return {g, html: ids.map(id => moreItemHtml(id)).join('')};
  }).filter(Boolean);
  if (hit('config', 'configuracoes ajustes tema backup sync')) {
    sections.push({g: {n: 'Sistema'}, html: moreItemHtml('config')});
  }
  if (!sections.length) return '<div class="more-empty">Nenhuma tela com esse nome.</div>';
  return sections.map(({g, html}) => `<div class="more-group"><div class="more-label">${esc(g.n)}</div><div class="more-grid">${html}</div></div>`).join('');
}
function showMoreSheet() {
  const el = document.getElementById('moreSheet');
  if (!el) return;
  closeAllAppSheets();
  moreSheetOpener = document.activeElement;
  const recents = recentTabs.filter(id => TAB_META[id] && BOTTOM_TABS.indexOf(id) < 0 && id !== 'config').slice(0, 3);
  el.innerHTML = `<div class="more-sheet-panel" role="dialog" aria-modal="true" aria-labelledby="moreTitle" tabindex="-1">
    <div class="more-head"><span id="moreTitle" class="more-title">Mais telas</span><button class="more-close" data-a="closeMore" aria-label="Fechar menu" title="Fechar menu">${ico('x')}</button></div>
    ${recents.length ? `<div class="more-recents"><span class="more-label">Recentes</span>${recents.map(id => `<button class="more-chip" data-a="tab" data-t="${id}">${esc(TAB_META[id].n)}</button>`).join('')}</div>` : ''}
    <div id="moreBody">${moreGroupsHtml('')}</div>
  </div>`;
  el.classList.add('open');
  document.body.classList.add('more-open');
  const panel = el.querySelector('.more-sheet-panel');
  if (panel) {
    bindSheetDragToClose(panel, '.more-head', hideMoreSheet);
    try {panel.focus({preventScroll: true});} catch (e) {try {panel.focus();} catch (e2) {}}
  }
}
function hideMoreSheet() {
  const el = document.getElementById('moreSheet');
  if (!el || !el.classList.contains('open')) return;
  el.classList.remove('open');
  el.innerHTML = '';
  document.body.classList.remove('more-open');
  const op = moreSheetOpener; moreSheetOpener = null;
  if (op && op.focus) {try {op.focus({preventScroll: true});} catch (e) {try {op.focus();} catch (e2) {}}}
}

/* --- BOTTOM SHEETS NATIVOS (v205 — Onda 1) --- */
let taskSheetId = null;
let taskSheetOpener = null;
let quickAddSheetDay = null;
let quickAddSheetOpen = false;
let quickAddSheetOpener = null;
let quickAddRepeat = null;
let quickAddRepeatOpen = false;
let weekFilterSheetOpen = false;
let weekFilterSheetOpener = null;

function bindSheetDragToClose(panel, headSelector, closeFn) {
  if (!panel || panel.dataset.dragBound === '1') return;
  panel.dataset.dragBound = '1';
  let startY = null, startX = 0;
  panel.addEventListener('pointerdown', ev => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    if (ev.target && ev.target.closest && ev.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    const onHead = headSelector && ev.target.closest && ev.target.closest(headSelector);
    const onGrab = ev.target.closest && ev.target.closest('.app-sheet-grab');
    const onHandle = (ev.target === panel || onGrab) && (ev.clientY - panel.getBoundingClientRect().top) <= 32;
    if (!onHead && !onHandle) return;
    startY = ev.clientY; startX = ev.clientX;
    panel.style.transition = 'none';
  });
  panel.addEventListener('pointermove', ev => {
    if (startY == null) return;
    const dy = ev.clientY - startY;
    if (Math.abs(ev.clientX - startX) > Math.abs(dy)) return;
    if (dy > 0) {panel.style.transform = `translateY(${Math.min(dy, 140)}px)`; ev.preventDefault();}
  });
  const finishDrag = ev => {
    if (startY == null) return;
    const dy = ev.clientY - startY;
    startY = null;
    panel.style.transition = '';
    panel.style.transform = '';
    if (dy > 60) closeFn();
  };
  panel.addEventListener('pointerup', finishDrag);
  panel.addEventListener('pointercancel', finishDrag);
}
function syncBodySheetClass() {
  if (!document.body) return;
  document.body.classList.toggle('sheet-open', !!(taskSheetId || quickAddSheetOpen || weekFilterSheetOpen || entitySheet || document.getElementById('jobFollowUpSheet')));
}
function closeAllAppSheets() {
  if (taskSheetId) closeTaskSheet(true);
  if (quickAddSheetOpen) closeQuickAddSheet(true);
  if (weekFilterSheetOpen) closeWeekFilterSheet(true);
  if (typeof entitySheet !== 'undefined' && entitySheet) closeEntitySheet(true);
  if (typeof closeJobFollowUpSheet === 'function') closeJobFollowUpSheet();
}

/* 1. Bottom Sheet de Detalhe da Tarefa (Hoje & Fila) */
function openTaskSheet(taskId) {
  const t = T(taskId);
  if (!t || t.deletedAt) return;
  hideMoreSheet();
  if (quickAddSheetOpen) closeQuickAddSheet(true);
  if (weekFilterSheetOpen) closeWeekFilterSheet(true);
  if (!taskSheetId) taskSheetOpener = document.activeElement;
  taskSheetId = taskId;
  renderTaskSheet(false);
  syncBodySheetClass();
  const panel = document.querySelector('#taskSheet .task-sheet-panel');
  if (panel) {
    try {panel.focus({preventScroll: true});} catch (e) {try {panel.focus();} catch (e2) {}}
  }
}
function renderTaskSheet(preserveScroll) {
  const el = document.getElementById('taskSheet');
  if (!el) return;
  if (!taskSheetId) { el.hidden = true; el.innerHTML = ''; return; }
  const t = T(taskSheetId);
  if (!t || t.deletedAt) { closeTaskSheet(true); return; }
  const prevPanel = el.querySelector('.task-sheet-panel');
  const prevScroll = (preserveScroll && prevPanel) ? prevPanel.scrollTop : 0;
  const skillObjs = (t.skills || []).map(id => S.skills.find(s => s.id === id)).filter(Boolean);
  const borderColor = themeColor(t.color || (skillObjs[0]?.color) || areaColor(t.area));
  const proj = S.projects.find(p => p.id === t.proj);
  const spent = liveTaskMinutes(t);
  const pctT = t.est ? Math.min(100, Math.round(spent / t.est * 100)) : 0;
  const timerOnTask = !!(S.timer && S.timer.taskId === t.id);
  const timerPaused = timerOnTask && !!S.timer.paused;
  const doneNow = isDone(t);
  const dueInfo = (typeof dueStatus === 'function') ? dueStatus(t) : null;
  const linkedGoals = (typeof taskGoals === 'function') ? taskGoals(t.id) : [];
  const stuck = isStuck(t); const urgentStuck = isUrgentStuck(t); const over = isOverEstimate(t);
  const isQueue = t.day == null;
  const whenLbl = isQueue ? 'Fila' : (typeof taskDayLabel === 'function' ? taskDayLabel(t) : DAYS[t.day]);

  const metaParts = [
    `<span class="pr-wrap">${prMark(t.pr)}${PR[t.pr]}</span>`,
    `<span class="tag tag-area" style="--c:${areaColor(t.area)}">${esc(areaLabel(t.area))}</span>`,
    `<span class="tag">${ico(isQueue ? 'inbox' : 'calendar')} ${esc(whenLbl)}</span>`,
    t.time ? `<span class="tag" style="color:var(--wr)">${ico('clock')} ${esc(t.time)}</span>` : '',
    proj ? `<span class="tag">${esc(proj.n)}</span>` : '',
    linkedGoals.length ? `<span class="tag tag-goal">${ico('target')} ${esc(linkedGoals[0].t)}${linkedGoals.length > 1 ? ' +' + (linkedGoals.length - 1) : ''}</span>` : '',
    dueInfo ? `<span class="tag due-badge due-${dueInfo.k}">${esc(dueInfo.label)}</span>` : '',
    !doneNow ? taskRecurrenceBadge(t) : '',
    stuck ? `<span class="postpone-badge ${urgentStuck?'urgent':'stuck'}">${ico('repeat')} ${t.postponedCount}x</span>` : '',
    over ? `<span class="parkinson-badge">${ico('timer')} 2×</span>` : ''
  ].filter(Boolean).join('');

  const primaryRow = doneNow ? '' : `<div class="task-sheet-primary">
    ${timerOnTask
      ? `<button type="button" class="task-sheet-cta" data-a="toggleTimerPause">${ico(timerPaused ? 'play' : 'pause')} ${timerPaused ? 'Retomar' : 'Pausar'}</button>
         <button type="button" class="task-sheet-sec" data-a="focusMode" data-id="${t.id}">${ico('focus')} Foco</button>
         <button type="button" class="task-sheet-icon" data-a="stopTimer" aria-label="Parar timer" title="Parar">${ico('stop')}</button>`
      : `<button type="button" class="task-sheet-cta" data-a="focusMode" data-id="${t.id}">${ico('focus')} Focar</button>
         <button type="button" class="task-sheet-sec" data-a="startTimer" data-id="${t.id}" ${S.timer ? 'disabled' : ''}>${ico('play')} Timer</button>
         <button type="button" class="task-sheet-icon${t.next ? ' is-on' : ''}" data-a="setnext" data-id="${t.id}" aria-label="Marcar como próxima" title="Próxima">${ico('star', t.next ? 'ico--on' : '')}</button>`}
  </div>`;

  const timeBlock = `<div class="task-sheet-time">
    <button type="button" data-a="log" data-id="${t.id}" data-m="-5">−5m</button>
    <div class="ts-time-center">
      <div class="ts-time-val"><b data-live-spent="${t.id}">${fmtMin(spent)}</b><span class="tm-sep">/</span><button type="button" class="tm-est" data-a="editInline" data-kind="est" data-id="${t.id}" title="Editar estimativa">${t.est ? fmtMin(t.est) : '—'}</button></div>
      ${t.est > 0 ? `<div class="mini"><div data-live-bar="${t.id}" style="width:${pctT}%"></div></div>` : ''}
    </div>
    <button type="button" data-a="log" data-id="${t.id}" data-m="5">+5m</button>
  </div>`;

  const schedBlock = isQueue
    ? `<div class="task-sheet-sched">
        <div class="ts-lbl">Agendar para</div>
        <div class="task-sheet-chips task-sheet-days">${DAYS.map((d, i) => `<button type="button" data-a="moveToDay" data-id="${t.id}" data-i="${i}">${d}</button>`).join('')}</div>
      </div>`
    : `<div class="task-sheet-sched">
        <div class="ts-lbl">Adiar</div>
        <div class="task-sheet-chips">
          <button type="button" data-a="sheetPostpone" data-id="${t.id}" data-offset="1">Amanhã</button>
          <button type="button" data-a="sheetPostpone" data-id="${t.id}" data-offset="7">+7 dias</button>
          <button type="button" data-a="sheetPostpone" data-id="${t.id}" data-offset="custom">Data…</button>
          <button type="button" data-a="sheetPostpone" data-id="${t.id}" data-offset="queue">Fila</button>
        </div>
      </div>`;

  const r = (t && t.recurrence && typeof normRecurrence === 'function') ? normRecurrence(t.recurrence) : null;
  const tDateStr = (typeof taskDate === 'function') ? taskDate(t) : '';
  const taskDayIdx = (tDateStr && typeof isIsoDate === 'function' && isIsoDate(tDateStr))
    ? isoWeekdayOf(parseIsoLocal(tDateStr))
    : ((t.day != null && t.day !== '') ? +t.day : null);
  const repeatSection = `<details class="task-sheet-repeat" data-eid="tsr_${t.id}" ${openEdits.has('tsr_' + t.id) ? 'open' : ''}>
    <summary>
      <span class="ts-rep-head">${ico('repeat')} <span>Repetir</span></span>
      <span class="ts-rep-val${r ? ' is-active' : ''}">${r ? esc(recurrenceShort(r)) : 'Não repete'}</span>
      <span class="chev" aria-hidden="true">${ico('chevron-down')}</span>
    </summary>
    <div class="ts-rep-body">${repeatPickerHtml(r, { mode: 'task', taskId: t.id, taskDayIdx })}</div>
  </details>`;

  el.hidden = false;
  el.innerHTML = `<div class="app-sheet-panel task-sheet-panel${doneNow ? ' is-done' : ''}" role="dialog" aria-modal="true" aria-label="Detalhes da tarefa" data-sheet-task="${t.id}" style="--c:${borderColor}" tabindex="-1">
    <div class="app-sheet-grab" aria-hidden="true"></div>
    <div class="app-sheet-head task-sheet-head">
      <button class="chk" data-a="tog" data-id="${t.id}" aria-label="${doneNow?'Reabrir tarefa':'Concluir tarefa'}" aria-pressed="${doneNow}">${doneNow?'✓':''}</button>
      <div class="ts-title-wrap">
        <div class="ts-title"><span class="tt-title-text">${esc(t.t)}</span><button type="button" class="tt-edit ts-edit-btn" data-a="editInline" data-kind="title" data-id="${t.id}" aria-label="Editar título" title="Editar título">${ico('edit')}</button></div>
      </div>
      <button type="button" class="app-sheet-close" data-a="closeTaskSheet" aria-label="Fechar">${ico('x')}</button>
    </div>
    ${t.desc ? `<div class="tdesc task-sheet-desc">${esc(t.desc)}</div>` : ''}
    <div class="task-sheet-meta">${metaParts}</div>
    ${primaryRow}
    ${timeBlock}
    ${schedBlock}
    ${repeatSection}
    ${renderSubs(t)}
    ${taskDetailsHtml(t)}
    <details class="task-sheet-more" data-eid="tsm_${t.id}" ${openEdits.has('tsm_' + t.id) ? 'open' : ''}>
      <summary>Mais opções</summary>
      <div class="ts-more-body">
        <div class="ts-more-grid">
          <button type="button" data-a="copyTask" data-id="${t.id}">${ico('copy')} Copiar</button>
          <button type="button" data-a="cp" data-id="${t.id}" data-i="q">${ico('inbox')} Duplicar na Fila</button>
          <button type="button" data-a="moveUp" data-id="${t.id}">${ico('arrow-up')} Subir</button>
          <button type="button" data-a="moveDown" data-id="${t.id}">${ico('arrow-down')} Descer</button>
          ${doneNow ? `<button type="button" data-a="openWorkLog" data-id="${t.id}">${ico('edit')} Resumo</button>` : ''}
          <button type="button" data-a="copyTaskForAI" data-id="${t.id}">${ico('sparkle')} Contexto IA</button>
        </div>
      </div>
    </details>
    <div class="task-sheet-danger">
      <button type="button" class="btn-danger-ghost" data-a="del" data-id="${t.id}">${ico('trash')} Excluir tarefa</button>
    </div>
  </div>`;
  const panel = el.querySelector('.task-sheet-panel');
  if (panel) {
    bindSheetDragToClose(panel, '.app-sheet-head', closeTaskSheet);
    if (prevScroll) panel.scrollTop = prevScroll;
  }
}
function closeTaskSheet(skipFocus) {
  const el = document.getElementById('taskSheet');
  if (el) { el.hidden = true; el.innerHTML = ''; }
  taskSheetId = null;
  syncBodySheetClass();
  const op = taskSheetOpener; taskSheetOpener = null;
  if (!skipFocus && op && op.focus && op.isConnected !== false) {
    try {op.focus({preventScroll: true});} catch (e) {try {op.focus();} catch (e2) {}}
  }
  if (typeof flushPendingSyncRender === 'function') setTimeout(flushPendingSyncRender, 0);
}

/* 2. Bottom Sheet de Nova Tarefa Rápida (FAB mobile) */
function openQuickAddSheet(targetDay) {
  hideMoreSheet();
  if (taskSheetId) closeTaskSheet(true);
  if (weekFilterSheetOpen) closeWeekFilterSheet(true);
  quickAddSheetOpener = document.activeElement;
  quickAddSheetDay = (targetDay === null || targetDay === undefined || targetDay === '') ? null : dv(targetDay);
  quickAddSheetOpen = true;
  quickAddRepeat = null;
  quickAddRepeatOpen = false;
  const el = document.getElementById('quickAddSheet');
  if (!el) return;
  const title = quickAddSheetDay == null ? 'Nova tarefa na Fila' : `Nova tarefa · ${DAYS_FULL[quickAddSheetDay]}`;
  el.hidden = false;
  el.innerHTML = `<div class="app-sheet-panel qa-sheet-panel" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1">
    <div class="app-sheet-grab" aria-hidden="true"></div>
    <div class="app-sheet-head">
      <span class="app-sheet-title">${esc(title)}</span>
      <button type="button" class="app-sheet-close" data-a="closeQuickAddSheet" aria-label="Fechar">${ico('x')}</button>
    </div>
    <div class="qa-sheet-row">
      <input id="qaSheetInput" type="text" enterkeyhint="done" autocomplete="off" placeholder="O que precisa fazer?">
      <button type="button" class="qa-sheet-submit" data-a="qaSheetSubmit" aria-label="Adicionar">${ico('plus')} Adicionar</button>
    </div>
    <div class="qa-token-chips" role="group" aria-label="Atalhos rápidos">
      <button type="button" data-a="qaToken" data-tok="!a">Alta</button>
      <button type="button" data-a="qaToken" data-tok="!m">Média</button>
      <button type="button" data-a="qaToken" data-tok="~15">15m</button>
      <button type="button" data-a="qaToken" data-tok="~30">30m</button>
      <button type="button" data-a="qaToken" data-tok="~60">60m</button>
      <button type="button" class="qa-repeat-chip" id="qaRepeatChip" data-a="qaToggleRepeat" aria-expanded="false">${ico('repeat')} <span>Repetir</span></button>
    </div>
    <div id="qaRepeatSlot"></div>
    <details class="qa-sheet-more">
      <summary>${ico('sparkle')} Várias tarefas, atalhos ou IA</summary>
      <div class="qa-hint-line"><code>~30</code> min · <code>!a/!m/!b</code> prio · <code>#proj</code> · <code>@14:30</code></div>
      <textarea id="bulkSheet" rows="3" placeholder="Uma tarefa por linha…"></textarea>
      <button type="button" class="qa-sheet-sec" data-a="bulkSheetSubmit">Criar várias</button>
      <div class="qa-sheet-ai-row">
        <button type="button" data-a="copyAiPrompt">${ico('copy')} Prompt IA</button>
        <button type="button" data-a="openAiPaste" data-d="${quickAddSheetDay ?? ''}">${ico('paste')} Colar bloco IA</button>
      </div>
    </details>
  </div>`;
  syncBodySheetClass();
  const panel = el.querySelector('.qa-sheet-panel');
  if (panel) bindSheetDragToClose(panel, '.app-sheet-head', closeQuickAddSheet);
  setTimeout(() => {
    const inp = document.getElementById('qaSheetInput');
    if (inp) { try { inp.focus({preventScroll: true}); } catch (e) { inp.focus(); } }
  }, 30);
}
function closeQuickAddSheet(skipFocus) {
  const el = document.getElementById('quickAddSheet');
  if (el) { el.hidden = true; el.innerHTML = ''; }
  quickAddSheetOpen = false;
  quickAddRepeat = null;
  quickAddRepeatOpen = false;
  syncBodySheetClass();
  const op = quickAddSheetOpener; quickAddSheetOpener = null;
  if (!skipFocus && op && op.focus && op.isConnected !== false) {
    try {op.focus({preventScroll: true});} catch (e) {try {op.focus();} catch (e2) {}}
  }
  if (typeof flushPendingSyncRender === 'function') setTimeout(flushPendingSyncRender, 0);
}

/* 3. Bottom Sheet de Semana, Energia e Filtros (Hoje mobile) */
function openWeekFilterSheet() {
  hideMoreSheet();
  if (taskSheetId) closeTaskSheet(true);
  if (quickAddSheetOpen) closeQuickAddSheet(true);
  weekFilterSheetOpener = document.activeElement;
  weekFilterSheetOpen = true;
  renderWeekFilterSheet(false);
  syncBodySheetClass();
  const panel = document.querySelector('#weekFilterSheet .wf-sheet-panel');
  if (panel) {
    try {panel.focus({preventScroll: true});} catch (e) {try {panel.focus();} catch (e2) {}}
  }
}
function renderWeekFilterSheet(preserveScroll) {
  const el = document.getElementById('weekFilterSheet');
  if (!el) return;
  if (!weekFilterSheetOpen) { el.hidden = true; el.innerHTML = ''; return; }
  const prevPanel = el.querySelector('.wf-sheet-panel');
  const prevScroll = (preserveScroll && prevPanel) ? prevPanel.scrollTop : 0;
  const slot = currentEnergySlot();
  const currentE = getTodayEnergy()[slot];
  const slotLabel = {morning:'Manhã', afternoon:'Tarde', evening:'Noite'}[slot];
  const _wStart = weekStart((typeof viewRefDate === 'function') ? viewRefDate() : new Date());
  const _wEnd = new Date(_wStart); _wEnd.setDate(_wEnd.getDate() + 6);
  const weekRangeLabel = fmtPtBrDate(iso(_wStart)).slice(0,5) + ' a ' + fmtPtBrDate(iso(_wEnd)) + (weekOffset === 0 ? ' · esta semana' : weekOffset < 0 ? ' · ' + (-weekOffset) + ' sem. ant.' : ' · +' + weekOffset + ' sem.');
  const areaOpts = getAreas().map(a => [a.id, a.n]);
  const hasFilter = !!(filterState.text || filterState.type || filterState.area || filterState.proj || (filterState.labels || []).length);

  const cap = S.cfg.cap || 360;
  const weekLoad = DAYS.map((lbl, i) => {
    const dt = dayTasks(i).filter(t => inWeekScope(t));
    const est = dt.reduce((a, t) => a + taskWeight(t), 0);
    const spent = dayTasks(i).filter(t => !isDone(t) || isDoneThisWeek(t)).reduce((a, t) => a + taskMinutesThisWeek(t), 0);
    return { i, lbl, est, spent, count: dt.length, over: est > cap };
  });
  const weekEstTotal = weekLoad.reduce((a, d) => a + d.est, 0);
  const maxDayEst = Math.max(cap, ...weekLoad.map(d => d.est));
  const curLoad = weekLoad[day] || { est: 0, spent: 0, over: false };
  const capDiff = cap - curLoad.est;
  const capRatio = Math.min(100, Math.round((cap / maxDayEst) * 100));
  const fmtLoadShort = m => {
    if (!m) return '—';
    const h = Math.floor(m / 60), r = m % 60;
    if (!h) return r + 'm';
    return r ? h + 'h' + String(r).padStart(2, '0') : h + 'h';
  };
  const dayLoadSub = curLoad.est === 0
    ? `Dia livre · meta ${fmtMin(cap)}`
    : curLoad.over
      ? `+${fmtMin(curLoad.est - cap)} acima da meta (${fmtMin(cap)})`
      : `${fmtMin(capDiff)} livre de ${fmtMin(cap)}`;
  const loadHtml = `<div class="wf-section wf-load">
      <div class="wf-load-head">
        <span class="wf-label">Carga planejada · ${esc(DAYS[day])}</span>
        <span class="wf-load-week">Semana: <b>${fmtMin(weekEstTotal)}</b></span>
      </div>
      <div class="wf-load-summary${curLoad.over ? ' is-over' : ''}">
        <b class="wf-load-main">${fmtMin(curLoad.est)}</b>
        ${curLoad.spent > 0 ? `<span class="wf-load-spent">· ${fmtMin(curLoad.spent)} focado</span>` : ''}
        <span class="wf-load-sub">${esc(dayLoadSub)}</span>
      </div>
      <div class="wf-load-bars" role="group" aria-label="Horas estimadas por dia da semana">
        ${weekLoad.map(d => {
          const hPct = d.est > 0 ? Math.max(10, Math.round((d.est / maxDayEst) * 100)) : 0;
          const isCur = d.i === day;
          const cls = 'wf-load-col' + (isCur ? ' is-on' : '') + (d.over ? ' is-over' : '') + (!d.est ? ' is-empty' : '');
          return `<button type="button" class="${cls}" data-a="day" data-i="${d.i}" aria-label="${DAYS_FULL[d.i]}: ${fmtMin(d.est)} estimados${d.over ? ' (acima da meta)' : ''}" aria-pressed="${isCur}">
            <span class="wf-load-val">${fmtLoadShort(d.est)}</span>
            <span class="wf-load-track">
              <span class="wf-load-cap" style="bottom:${capRatio}%" aria-hidden="true"></span>
              ${hPct ? `<span class="wf-load-fill" style="height:${hPct}%"></span>` : ''}
            </span>
            <span class="wf-load-day">${esc(d.lbl)}</span>
          </button>`;
        }).join('')}
      </div>
    </div>`;

  el.hidden = false;
  el.innerHTML = `<div class="app-sheet-panel wf-sheet-panel" role="dialog" aria-modal="true" aria-label="Dia, energia e filtros" tabindex="-1">
    <div class="app-sheet-grab" aria-hidden="true"></div>
    <div class="app-sheet-head">
      <span class="app-sheet-title">Dia, energia e filtros</span>
      <button type="button" class="app-sheet-close" data-a="closeWeekFilterSheet" aria-label="Fechar">${ico('x')}</button>
    </div>
    <div class="wf-section">
      <div class="wf-label">Semana · ${esc(weekRangeLabel)}</div>
      <div class="wf-week-row">
        <button type="button" data-a="weekPrev">← Anterior</button>
        <button type="button" data-a="weekToday" ${weekOffset === 0 ? 'disabled' : ''}>Hoje</button>
        <button type="button" data-a="weekNext">Próxima →</button>
      </div>
    </div>
    ${loadHtml}
    <div class="wf-section">
      <div class="wf-label">Energia · ${esc(slotLabel)}</div>
      <div class="wf-energy-grid">
        ${ENERGY_LEVELS.map(e => `<button type="button" data-a="setEnergy" data-e="${e.id}" class="${currentE === e.id ? 'active' : ''}">${ico(ENERGY_ICON[e.id] || 'bolt')} ${e.n}</button>`).join('')}
      </div>
    </div>
    <div class="wf-section">
      <label class="wf-toggle"><input type="checkbox" id="autoPriorityToggleSheet" ${S.cfg.autoPriority ? 'checked' : ''}><span>Prioridade automática (Auto)</span></label>
    </div>
    <div class="wf-section">
      <div class="wf-label">Filtros</div>
      <input id="filterTextSheet" placeholder="Buscar na lista do dia…" value="${esc(filterState.text)}">
      <div class="wf-filters-grid">
        <select id="filterTypeSheet" aria-label="Filtrar por demanda"><option value="">Demanda</option>${TASK_TYPES.map(tt => `<option value="${tt.id}" ${filterState.type===tt.id?'selected':''}>${tt.n}</option>`).join('')}</select>
        <select id="filterAreaSheet" aria-label="Filtrar por área"><option value="">Área</option>${areaOpts.map(a => `<option value="${esc(a[0])}" ${filterState.area===a[0]?'selected':''}>${esc(a[1])}</option>`).join('')}</select>
        <select id="filterProjSheet" aria-label="Filtrar por projeto"><option value="">Projeto</option>${alive(S.projects).filter(p=>!p.archived).map(p => `<option value="${p.id}" ${filterState.proj===p.id?'selected':''}>${esc(projectOptionLabel(p))}</option>`).join('')}</select>
      </div>
      ${S.labels.length ? `<div class="wf-labels">${S.labels.map(l => `<button type="button" class="label-pill ${filterState.labels.includes(l.id)?'on':''}" style="--lc:${themeColor(l.color)}" data-a="toggleLabelFilter" data-id="${l.id}">${esc(l.n)}</button>`).join('')}</div>` : ''}
      ${hasFilter ? `<button type="button" class="wf-clear-btn" data-a="clearFilters">${ico('x')} Limpar filtros</button>` : ''}
    </div>
  </div>`;
  const panel = el.querySelector('.wf-sheet-panel');
  if (panel) {
    bindSheetDragToClose(panel, '.app-sheet-head', closeWeekFilterSheet);
    if (prevScroll) panel.scrollTop = prevScroll;
  }
}
function closeWeekFilterSheet(skipFocus) {
  const el = document.getElementById('weekFilterSheet');
  if (el) { el.hidden = true; el.innerHTML = ''; }
  weekFilterSheetOpen = false;
  syncBodySheetClass();
  const op = weekFilterSheetOpener; weekFilterSheetOpener = null;
  if (!skipFocus && op && op.focus && op.isConnected !== false) {
    try {op.focus({preventScroll: true});} catch (e) {try {op.focus();} catch (e2) {}}
  }
  if (typeof flushPendingSyncRender === 'function') setTimeout(flushPendingSyncRender, 0);
}

/* 4. Bottom Sheet Universal de Entidades (v206 — Onda 2: Pessoas, Projetos, Vagas, Metas) */
let entitySheet = null; // null | { kind: 'contact'|'newContact'|'project'|'newProject'|'newJob'|'goal'|'newGoal', id: string|null, meta: object }
let entitySheetOpener = null;

function isEntitySheetCreation(kind) {
  return kind === 'newContact' || kind === 'newProject' || kind === 'newJob' || kind === 'newGoal';
}
function openEntitySheet(kind, id, meta) {
  hideMoreSheet();
  if (taskSheetId) closeTaskSheet(true);
  if (quickAddSheetOpen) closeQuickAddSheet(true);
  if (weekFilterSheetOpen) closeWeekFilterSheet(true);
  if (typeof closeJobFollowUpSheet === 'function') closeJobFollowUpSheet();
  const m = meta || {};
  if (kind === 'newProject' && typeof projAddOpen !== 'undefined') projAddOpen = false;
  if (kind === 'newGoal' && typeof goalAddOpen !== 'undefined') goalAddOpen = false;
  if (kind === 'newContact') openEdits.delete('contactForm_' + (m.contactType || 'pro'));
  if (!entitySheet) entitySheetOpener = document.activeElement;
  entitySheet = { kind, id: id || null, meta: m };
  render();
  renderEntitySheet(false, true);
  syncBodySheetClass();
  const el = document.getElementById('entitySheet');
  if (!el || el.hidden) return;
  if (isEntitySheetCreation(kind)) {
    setTimeout(() => {
      if (!entitySheet || entitySheet.kind !== kind) return;
      const focusId = kind === 'newContact' ? ('cN_' + (m.contactType || 'pro'))
        : kind === 'newProject' ? (m.kind === 'course' ? 'cn' : 'pn')
        : kind === 'newJob' ? 'qaJobSheet'
        : 'gn';
      const inp = document.getElementById(focusId);
      if (inp && typeof inp.focus === 'function') {
        try {inp.focus({preventScroll: true});} catch (e) {try {inp.focus();} catch (e2) {}}
      }
    }, 30);
  } else {
    const panel = el.querySelector('.entity-sheet-panel');
    if (panel) {
      try {panel.focus({preventScroll: true});} catch (e) {try {panel.focus();} catch (e2) {}}
    }
  }
}
function closeEntitySheet(skipFocus) {
  const hadSheet = !!entitySheet;
  entitySheet = null;
  const el = document.getElementById('entitySheet');
  if (el) { el.hidden = true; el.innerHTML = ''; }
  syncBodySheetClass();
  const op = entitySheetOpener; entitySheetOpener = null;
  if (hadSheet && typeof render === 'function') render();
  if (!skipFocus && op && op.focus && op.isConnected !== false) {
    try {op.focus({preventScroll: true});} catch (e) {try {op.focus();} catch (e2) {}}
  }
  if (typeof flushPendingSyncRender === 'function') setTimeout(flushPendingSyncRender, 0);
}
function buildEntitySheetContent(kind, id, meta) {
  if (kind === 'newContact') {
    const type = (meta && meta.contactType) || 'pro';
    const isPro = type === 'pro';
    return {
      title: isPro ? 'Novo contato' : 'Nova pessoa',
      aria: isPro ? 'Novo contato' : 'Nova pessoa',
      cls: 'es-new-contact',
      headRight: '',
      body: `${contactAddFormFieldsHtml(type, true)}<button type="button" class="es-primary-btn" data-a="cAdd" data-type="${type}">${ico('plus')} ${isPro ? 'Adicionar contato' : 'Adicionar pessoa'}</button>`
    };
  }
  if (kind === 'contact') {
    const c = (S.contacts || []).find(x => x.id === id && !x.deletedAt);
    if (!c) return null;
    const type = c.type === 'personal' ? 'personal' : 'pro';
    const isPro = type === 'pro';
    const status = contactStatus(c);
    const days = c.lastContact ? daysBetween(c.lastContact, iso(new Date())) : null;
    const fav = isOrbitFavorite(c.id);
    const inv = contactInvestMeta(c.priority, type);
    const isSnoozed = c.snoozedUntil && c.snoozedUntil > iso(new Date());
    const hidden = discreet && !revealedContacts.has(c.id);
    const vis = frag => hidden ? '' : frag;
    const linkedClient = isPro && c.clientId ? clientById(c.clientId) : null;
    const social = parseSocialLink(c.url);
    const socialChip = social
      ? `<span class="contact-social contact-url">${social.href
        ? `<a class="contact-social-link" href="${esc(social.href)}" target="_blank" rel="noopener noreferrer" title="Abrir ${esc(social.platform)}">${esc(social.label)} ↗</a>`
        : `<span class="contact-social-handle">${esc(social.label)}</span>`}<button type="button" class="contact-social-copy" data-a="contactCopySocial" data-id="${c.id}" title="Copiar rede social" aria-label="Copiar rede social">${ico('copy')}</button></span>`
      : '';
    const clientBadge = linkedClient ? `<span class="tag contact-client" style="color:var(--ok);cursor:pointer" data-a="gotoClient" data-id="${linkedClient.id}">${ico('chevron-down','ico--next')} ${esc(linkedClient.n)}</span>` : '';
    const recentInter = (c.interactions || []).slice(0, 5);
    const metaRow = `<div class="es-meta-row">
      <span class="badge" style="color:${themeColor(status.color)}"${hidden ? '' : ` title="${esc(contactScoreBreakdown(c))}"`}>${hidden ? (STATUS_SHORT[status.k] || 'Em dia') : status.label}</span>
      ${vis(`<button type="button" class="contact-invest contact-invest--${inv.level}" data-a="contactCycleInvest" data-id="${c.id}" title="${esc(inv.hint)}">${prMark(inv.level)}<span>${esc(inv.short)}</span></button>`)}
      ${hidden ? '' : `<span class="tag">${esc(c.cat)}</span>`}
      ${vis(c.where ? `<span class="tag">${esc(c.where)}</span>` : '')}
      ${isPro ? vis(c.role ? `<span class="tag">${esc(c.role)}</span>` : '') : vis(c.birthday ? `<span class="tag">${ico('calendar')} ${esc(fmtDate(c.birthday))}</span>` : '')}
      ${hidden ? '' : (days != null ? `<span class="tag">${days}d atrás</span>` : '<span class="tag">sem contato</span>')}
      ${c.waitingFor ? `<span class="waiting-pill">${ico('clock')} ${!hidden && c.waitingSince ? Math.floor((Date.now()-c.waitingSince)/86400000)+'d' : 'aguard.'}</span>` : ''}
      ${isSnoozed ? `<span class="snoozed-pill">${ico('pause')} ${hidden ? '' : fmtDate(c.snoozedUntil)}</span>` : ''}
      ${vis(clientBadge)}
      ${vis(socialChip)}
      ${vis((c.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join(''))}
    </div>`;
    const primaryActs = `<div class="es-primary-acts">
      <button type="button" class="es-cta" data-a="contactSend" data-id="${c.id}">${ico('arrow-up')} Enviei</button>
      <button type="button" class="es-sec" data-a="contactReceive" data-id="${c.id}">${ico('arrow-down')} Recebi</button>
      <button type="button" class="es-sec" data-a="contactSnooze" data-id="${c.id}">${ico('pause')} ${isPro ? 'Adiar' : 'Pausar'}</button>
    </div>
    <div class="es-util-acts">
      <button type="button" class="es-chip-btn" data-a="contactLog" data-id="${c.id}">${ico('plus')} Log</button>
      ${c.waitingFor ? `<button type="button" class="es-chip-btn" data-a="contactClearWaiting" data-id="${c.id}">Cancelar aguardando</button>` : ''}
      ${isSnoozed ? `<button type="button" class="es-chip-btn" data-a="contactUnsnooze" data-id="${c.id}">Cancelar adiamento</button>` : ''}
      ${isPro && !c.clientId ? `<button type="button" class="es-chip-btn" data-a="contactConvert" data-id="${c.id}">→ Virou cliente</button>` : ''}
    </div>`;
    const readBlocks = vis([
      c.nextAction ? `<div class="es-read-block es-read-block--ac"><span class="es-lbl">Próximo passo</span><div>${ico('flag')} ${esc(c.nextAction)}</div></div>` : '',
      c.lastConversation ? `<div class="es-read-block"><span class="es-lbl">Última conversa</span><div>“${esc(c.lastConversation)}”</div></div>` : '',
      c.context ? `<div class="es-read-block"><span class="es-lbl">Contexto</span><div>${esc(c.context)}</div></div>` : '',
      (!isPro && c.interests) ? `<div class="es-read-block"><span class="es-lbl">Interesses</span><div>${esc(c.interests)}</div></div>` : '',
      c.notes ? `<div class="es-read-block"><span class="es-lbl">Notas</span><div class="es-pre">${esc(c.notes)}</div></div>` : '',
      recentInter.length ? `<div class="es-section"><div class="es-lbl">Interações (${(c.interactions||[]).length})</div>${recentInter.map(i => {const it = INTERACTION_TYPES.find(t => t.id === i.type) || INTERACTION_TYPES[0]; return `<div class="interaction-row"><span class="dir ${i.direction}">${i.direction==='out'?ico('arrow-up'):ico('arrow-down')}</span><span style="flex:none">${ico(INTERACTION_ICON[it.id] || 'more')} ${it.n}</span><span class="note">${esc(i.note || '')}</span><span style="color:var(--mu);font-size:10.5px">${fmtDate(iso(new Date(i.at)))}</span></div>`;}).join('')}</div>` : ''
    ].filter(Boolean).join(''));
    const editSec = hidden ? '' : `<details class="es-edit-details" data-eid="ce_${c.id}" ${openEdits.has('ce_' + c.id) ? 'open' : ''}>
      <summary>${ico('edit')} Editar contato</summary>
      ${contactEditFormHtml(c, type, true)}
    </details>`;
    const footer = hidden ? '' : `<div class="es-footer-acts">
      <button type="button" class="es-sec" data-a="cArchive" data-id="${c.id}">${c.archived ? 'Restaurar' : 'Arquivar'}</button>
      <button type="button" class="btn-danger-ghost" data-a="cDel" data-id="${c.id}" aria-label="Excluir contato">${ico('trash')} Excluir</button>
    </div>`;
    return {
      title: hidden ? maskContactName(c.n) : c.n,
      aria: 'Detalhes do contato',
      cls: 'es-contact',
      borderColor: themeColor(status.color),
      headRight: `<button type="button" class="contact-fav ${fav ? 'on' : ''}" data-a="contactOrbitFav" data-id="${c.id}" aria-pressed="${fav}" aria-label="${fav ? 'Remover favorito' : 'Favoritar'}">${fav ? '★' : '☆'}</button>`,
      body: `${metaRow}${primaryActs}${readBlocks}${editSec}${footer}`
    };
  }
  if (kind === 'newProject') {
    const isCourse = (meta && meta.kind) === 'course';
    const allCourses = alive(S.projects).filter(p => p.kind === 'course');
    const insts = [...new Set(allCourses.map(p => (p.study && p.study.inst ? String(p.study.inst).trim() : '')).filter(Boolean))].sort((a,b) => a.localeCompare(b, 'pt-BR'));
    return {
      title: isCourse ? 'Nova disciplina' : 'Novo projeto',
      aria: isCourse ? 'Nova disciplina' : 'Novo projeto',
      cls: 'es-new-project',
      headRight: '',
      body: `${isCourse ? `<datalist id="courseInstList">${insts.map(v => `<option value="${esc(v)}"></option>`).join('')}</datalist>` : ''}${projectAddFormHtml(isCourse, alive(S.clients))}`
    };
  }
  if (kind === 'project') {
    const p = (S.projects || []).find(x => x.id === id && !x.deletedAt);
    if (!p) return null;
    const isCourse = p.kind === 'course';
    if (isCourse) {
      const st = studyStatus(p) || {state:'sem-avaliacoes', total:100, min:60, atual:0, pesoTotal:0, launched:0, faltamPesos:false, pesosAcima:false, evals:[], next:null};
      const study = (p.study && typeof p.study === 'object') ? p.study : mkStudy();
      const ts = S.tasks.filter(t => t.proj === p.id);
      const goals = p.goals || [];
      const stepsTotal = goals.length || ts.length;
      const stepsDone = goals.length ? goals.filter(g => g.d).length : ts.filter(t => t.done).length;
      const mins = projMinutes(p.id);
      const pct = st.evals.length && st.total > 0 ? Math.max(0, Math.min(100, Math.round(st.atual / st.total * 100))) : (stepsTotal ? Math.round(stepsDone / stepsTotal * 100) : 0);
      const stateMap = {
        'sem-avaliacoes': {label: 'Em estudo', color: 'var(--ac)'},
        'sem-peso':       {label: 'Sem pesos', color: 'var(--wr)'},
        'aprovada':       {label: 'Aprovada', color: 'var(--ok)'},
        'sem-nota':       {label: 'Sem notas', color: 'var(--bu)'},
        'sem-como-passar':{label: 'Sem como passar', color: 'var(--er)'},
        'em-risco':       {label: 'Em risco', color: 'var(--wr)'}
      };
      const sm = stateMap[st.state] || stateMap['sem-avaliacoes'];
      const insts = [...new Set(alive(S.projects).filter(x => x.kind === 'course').map(x => (x.study && x.study.inst ? String(x.study.inst).trim() : '')).filter(Boolean))].sort((a,b) => a.localeCompare(b, 'pt-BR'));
      const metaRow = `<div class="es-meta-row">
        <span class="badge" style="color:${sm.color}">${sm.label}</span>
        <span class="tag">${esc(studyTypeLabel(study.type))}</span>
        ${study.inst ? `<span class="tag">${ico('briefcase')} ${esc(study.inst)}</span>` : ''}
        ${study.term ? `<span class="tag">${ico('calendar')} ${esc(study.term)}</span>` : ''}
        ${mins > 0 ? `<span class="tag">${ico('clock')} ${fmtMin(mins)}</span>` : ''}
      </div>`;
      return {
        title: p.n,
        aria: 'Detalhes da disciplina',
        cls: 'es-project',
        borderColor: sm.color,
        headRight: '',
        body: `<datalist id="courseInstList">${insts.map(v => `<option value="${esc(v)}"></option>`).join('')}</datalist>
          ${metaRow}
          <div class="proj-pct-row${pct >= 100 ? ' is-full' : ''}" style="margin:6px 0 10px"><div class="proj-pct-bar"><i style="width:${pct}%"></i></div><span class="proj-pct">${pct}%</span></div>
          <div class="es-section">${renderCourseEvals(p, st)}</div>
          <div class="es-section">${renderProjectGoals(p, true)}</div>
          <details class="es-edit-details" data-eid="pe_${p.id}" ${openEdits.has('pe_' + p.id) ? 'open' : ''}>
            <summary>${ico('edit')} Editar detalhes</summary>
            ${courseEditFieldsHtml(p, st)}
          </details>
          <div class="es-footer-acts">
            <button type="button" class="es-sec" data-a="parch" data-id="${p.id}">${p.archived ? 'Restaurar' : 'Arquivar'}</button>
            <button type="button" class="btn-danger-ghost" data-a="pdel" data-id="${p.id}" aria-label="Excluir disciplina">${ico('trash')} Excluir</button>
          </div>`
      };
    }
    const ts = S.tasks.filter(t => t.proj === p.id);
    const done = ts.filter(t => t.done).length, total = ts.length;
    const goals = p.goals || [];
    const stepsTotal = goals.length || total;
    const stepsDone = goals.length ? goals.filter(g => g.d).length : done;
    const isComplete = !!p.completedAt;
    const pct = isComplete ? 100 : (stepsTotal ? Math.round(stepsDone / stepsTotal * 100) : 0);
    const color = areaColor(p.area);
    const status = projectStatus(p);
    const clients = alive(S.clients);
    const client = p.clientId ? clients.find(c => c.id === p.clientId) : null;
    const clientName = (client && client.n) || p.client || '';
    const earnings = projectEarnings(p);
    const cur = p.currency || 'BRL';
    const hasBilling = earnings.total > 0 || Number(p.billingValue) > 0;
    const moneyText = earnings.total > 0 ? fmtMoney(earnings.total, cur) : (Number(p.billingValue) > 0 ? `${fmtMoney(p.billingValue, cur)}${p.billingType === 'hourly' ? '/h' : p.billingType === 'minute' ? '/min' : ''}` : '');
    const metaRow = `<div class="es-meta-row">
      <span class="badge" style="color:${status.color}">${status.label}</span>
      ${clientName ? `<span class="tag">${ico('user')} ${esc(clientName)}</span>` : ''}
      ${p.due ? `<span class="tag">${ico('calendar')} ${esc(fmtDate(p.due))}</span>` : ''}
      ${hasBilling ? `<span class="tag proj-money">${ico('wallet')} ${moneyText}</span>` : ''}
      ${p.reward ? `<span class="tag proj-reward">${ico('sparkle')} ${esc(p.reward)}</span>` : ''}
    </div>`;
    const completeBtn = isComplete
      ? `<button type="button" class="es-sec" data-a="puncomplete" data-id="${p.id}">${ico('repeat')} Reabrir</button>`
      : `<button type="button" class="es-cta" data-a="pcomplete" data-id="${p.id}">${ico('check')} Concluir projeto</button>`;
    const claimBtn = p.reward && pct === 100 && !p.claimed
      ? `<button type="button" class="es-cta" data-a="claim" data-id="${p.id}">${ico('sparkle')} Resgatar recompensa</button>`
      : '';
    return {
      title: p.n,
      aria: 'Detalhes do projeto',
      cls: 'es-project',
      borderColor: color,
      headRight: '',
      body: `${metaRow}
        <div class="proj-pct-row${pct >= 100 ? ' is-full' : ''}" style="margin:6px 0 10px"><div class="proj-pct-bar"><i style="width:${pct}%"></i></div><span class="proj-pct">${pct}%</span></div>
        <div class="es-primary-acts">${completeBtn}${claimBtn}</div>
        <div class="es-section">${renderProjectGoals(p, true)}</div>
        <details class="es-edit-details" data-eid="pe_${p.id}" ${openEdits.has('pe_' + p.id) ? 'open' : ''}>
          <summary>${ico('edit')} Editar detalhes</summary>
          ${projectEditFieldsHtml(p, clients)}
        </details>
        <div class="es-footer-acts">
          <button type="button" class="es-sec" data-a="parch" data-id="${p.id}">${p.archived ? 'Restaurar' : 'Arquivar'}</button>
          <button type="button" class="btn-danger-ghost" data-a="pdel" data-id="${p.id}" aria-label="Excluir projeto">${ico('trash')} Excluir</button>
        </div>`
    };
  }
  if (kind === 'newJob') {
    const jAreas = jobAreaOptions('');
    const jSubs = jobSubareaOptions('');
    const jPlatforms = jobPlatformFilterOptions();
    return {
      title: 'Nova vaga',
      aria: 'Nova vaga',
      cls: 'es-new-job',
      headRight: '',
      body: `<datalist id="jobPlatformsSheet">${jPlatforms.map(p => `<option value="${esc(p)}">`).join('')}</datalist>
        <datalist id="jobSubareasSheet">${jSubs.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
        <div class="qa-sheet-row">
          <input id="qaJobSheet" placeholder="Cliente - Vaga | cole o link" aria-label="Nova vaga em uma linha">
          <button type="button" class="qa-sheet-submit" data-a="qaJobSheet">${ico('plus')} Adicionar</button>
        </div>
        <details class="qa-sheet-more">
          <summary>${ico('plus')} Formulário completo</summary>
          <div class="form" style="margin-top:8px">
            <label>Cliente<input id="jsClient" placeholder="Estúdio / empresa"></label>
            <label>Vaga<input id="jsRole" placeholder="Editor, designer…"></label>
            <label class="full">Link<input id="jsUrl" type="url" placeholder="https://…"></label>
            <label>Plataforma<input id="jsPlatform" list="jobPlatformsSheet"></label>
            <label>Área<select id="jsArea"><option value="">—</option>${jAreas.map(a => `<option>${esc(a)}</option>`).join('')}</select></label>
            <label>Subárea<input id="jsSubarea" list="jobSubareasSheet"></label>
            <label>Ticket<input id="jsTicket" type="number" step="0.01" placeholder="0"></label>
            <label>Prioridade<select id="jsPriority">${PR.map((x, i) => `<option value="${i}" ${i === 1 ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
            <label>Contato<input id="jsContact"></label>
            <label>Email/handle<input id="jsContactInfo"></label>
            <label class="full">Notas<textarea id="jsNotes" rows="2"></textarea></label>
          </div>
          <button type="button" class="es-primary-btn" style="margin-top:10px" data-a="jobSheetAddFull">Salvar vaga</button>
        </details>
        <details class="qa-sheet-more" style="margin-top:6px">
          <summary>${ico('sparkle')} Colar várias vagas</summary>
          <textarea id="jobBulkSheetText" rows="3" placeholder="Uma por linha: Cliente - Vaga | link +aplicada @linkedin #motion ~3500"></textarea>
          <button type="button" class="qa-sheet-sec" data-a="jobSheetBulkAdd">Adicionar em lote</button>
        </details>`
    };
  }
  if (kind === 'newGoal') {
    const allGoals = alive(S.goals).map(g => normalizeGoal(g)).filter(Boolean);
    return {
      title: 'Nova meta',
      aria: 'Nova meta',
      cls: 'es-new-goal',
      headRight: '',
      body: goalComposerHtml(allGoals, true)
    };
  }
  if (kind === 'goal') {
    const rawG = (S.goals || []).find(x => x.id === id && !x.deletedAt);
    if (!rawG) return null;
    const g = normalizeGoal(rawG);
    const ctx = buildGoalsCtx();
    const isDone = g.status === 'done';
    const isPaused = g.status === 'paused';
    const aCol = g.area ? areaColor(g.area) : 'var(--ac)';
    const km = goalKindMeta(g.kind);
    const hm = goalHorizonMeta(g.horizon);
    const cm = goalConfMeta(g.confidence);
    const yr = goalEffectiveYear(g);
    const prog = goalProgress(g);
    const dueBadge = (!isDone && g.due && isIsoDate(g.due))
      ? (() => { const d = daysBetween(iso(new Date()), g.due); return `<span class="badge ${d < 0 ? 'late' : d <= 14 ? 'soon' : ''}">${d < 0 ? 'atrasada ' + (-d) + 'd' : d === 0 ? 'vence hoje' : fmtDate(g.due) + ' (' + d + 'd)'}</span>`; })()
      : (g.due ? `<span class="badge">${fmtDate(g.due)}</span>` : '');
    const headRight = `<div class="goal-head-acts">
      ${!isDone ? `<button type="button" class="goal-icon-btn${g.pinned ? ' on' : ''}" data-a="gpin" data-id="${esc(g.id)}" aria-label="${g.pinned ? 'Tirar do foco' : 'Fixar no foco'}">${ico('star', g.pinned ? 'ico--on' : '')}</button>` : ''}
      ${isDone
        ? `<button type="button" class="goal-icon-btn on" data-a="greopen" data-id="${esc(g.id)}" aria-label="Reabrir meta">${ico('repeat')}</button>`
        : `<button type="button" class="goal-icon-btn goal-done-btn" data-a="gdone" data-id="${esc(g.id)}" aria-label="Concluir meta">${ico('check')}</button>`}
    </div>`;
    const bodyProgress = goalProgressBlockHtml(g, prog, isDone);
    const checkInOpen = goalCheckInId === g.id;
    const checkInHtml = checkInOpen ? `<div class="goal-inline-form goal-checkin-form">
      <select id="gciConf_${esc(g.id)}" aria-label="Confiança na meta">${GOAL_CONFIDENCE.map(c => `<option value="${esc(c.id)}" ${g.confidence === c.id ? 'selected' : ''}>${esc(c.n)}</option>`).join('')}</select>
      <input id="gciNote_${esc(g.id)}" data-draft="goalcard:ciNote:${esc(g.id)}" value="${esc(draftGet('goalcard:ciNote:' + g.id))}" type="text" placeholder="O que avançou ou travou?" aria-label="Nota do check-in">
      <button type="button" class="goal-btn-primary" data-a="gcheckin" data-id="${esc(g.id)}">Registrar</button>
      <button type="button" class="btn-sm" data-a="goalCloseInline">Cancelar</button>
    </div>` : '';
    const quickRow = !isDone ? `<div class="es-primary-acts">
      <button type="button" class="es-cta" data-a="gToTask" data-id="${esc(g.id)}">${ico('plus')} Tarefa hoje</button>
      <button type="button" class="es-sec" data-a="goalOpenCheckIn" data-id="${esc(g.id)}">${ico('checklist')} Check-in</button>
    </div>` : '';
    return {
      title: g.t || '(Sem título)',
      aria: 'Detalhes da meta',
      cls: 'es-goal',
      borderColor: aCol,
      headRight,
      body: `<div class="es-meta-row">
          <span class="goal-kind-badge">${ico(km.icon)} ${esc(km.short)}</span>
          <span class="tag">${esc(hm.short)}${yr ? ' · ' + yr : ''}</span>
          ${g.area ? `<span class="tag tag-area" style="--c:${aCol}">${esc(areaLabel(g.area))}</span>` : ''}
          ${!isDone ? `<span class="goal-conf-pill" style="--gc:${cm.color}"><i></i>${esc(cm.n)}</span>` : '<span class="goal-conf-pill" style="--gc:var(--ok)"><i></i>Concluída</span>'}
          ${dueBadge}
        </div>
        <div class="es-section" style="border-top:0;padding-top:4px">${bodyProgress}</div>
        ${quickRow}${checkInHtml}
        ${goalDetailsBodyHtml(g, ctx, true)}`
    };
  }
  return null;
}
function renderEntitySheet(preserveScroll, forceCreation) {
  const el = document.getElementById('entitySheet');
  if (!el) return;
  if (!entitySheet) { el.hidden = true; el.innerHTML = ''; return; }
  if (isEntitySheetCreation(entitySheet.kind) && !forceCreation && !el.hidden && el.firstElementChild) return;
  if (!isEntitySheetCreation(entitySheet.kind) && !forceCreation && preserveScroll) {
    const ae = document.activeElement;
    if (ae && el.contains(ae) && (ae.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName))) return;
  }
  const prevPanel = el.querySelector('.entity-sheet-panel');
  const prevScroll = preserveScroll && prevPanel ? prevPanel.scrollTop : 0;
  const content = buildEntitySheetContent(entitySheet.kind, entitySheet.id, entitySheet.meta);
  if (!content) { closeEntitySheet(true); return; }
  el.hidden = false;
  el.innerHTML = `<div class="app-sheet-panel entity-sheet-panel ${esc(content.cls || '')}" role="dialog" aria-modal="true" aria-label="${esc(content.aria)}"${content.borderColor ? ` style="--c:${content.borderColor}"` : ''} tabindex="-1">
    <div class="app-sheet-grab" aria-hidden="true"></div>
    <div class="app-sheet-head entity-sheet-head">
      <span class="app-sheet-title">${esc(content.title)}</span>
      <div class="es-head-right">${content.headRight || ''}<button type="button" class="app-sheet-close" data-a="closeEntitySheet" aria-label="Fechar">${ico('x')}</button></div>
    </div>
    <div class="es-body">${content.body}</div>
  </div>`;
  const panel = el.querySelector('.entity-sheet-panel');
  if (panel) {
    bindSheetDragToClose(panel, '.app-sheet-head', closeEntitySheet);
    if (prevScroll) panel.scrollTop = prevScroll;
  }
}

/* Trap de foco no sheet "Mais" enquanto aberto. */
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('keydown', ev => {
    if (ev.key !== 'Tab') return;
    const el = document.getElementById('moreSheet');
    if (!el || !el.classList.contains('open')) return;
    const panel = el.querySelector('.more-sheet-panel');
    if (!panel) return;
    const f = [...panel.querySelectorAll('button, input, [href], [tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (ev.shiftKey && document.activeElement === first) {ev.preventDefault(); last.focus();}
    else if (!ev.shiftKey && document.activeElement === last) {ev.preventDefault(); first.focus();}
  }, true);
}

function renderBottomNav() {
  const el = document.getElementById('bottomNav');
  if (!el) return;
  const primary = BOTTOM_TABS.slice(0, -1);
  el.innerHTML = BOTTOM_TABS.map(k => {
    const active = k === 'more' ? !primary.includes(tab) : tab === k;
    const more = k === 'more';
    return `<button data-a="${more ? 'moreOpen' : 'tab'}" data-t="${k}" class="${active ? 'on' : ''}"${active && !more ? ' aria-current="page"' : ''}${more ? ' aria-haspopup="dialog"' : ''}><span class="bn-icon" aria-hidden="true">${ico(BOTTOM_ICONS[k])}</span><span>${BOTTOM_LABELS[k]}</span></button>`;
  }).join('');
}

/* --- PROTEÇÃO DE EDIÇÃO ATIVA CONTRA RE-RENDERS DE SYNC (v179/v205) --- */
let _pendingSyncRender = false;
let _pendingFocusSyncRender = false;
function isUserEditing() {
  try {
    if (typeof document === 'undefined') return false;
    if (document.querySelector && document.querySelector('input.inline-edit, textarea.inline-edit')) return true;
    const ae = document.activeElement;
    if (!ae || ae === document.body || ae === document.documentElement) return false;
    const inScope = !!(ae.closest && (
      ae.closest('#app') || ae.closest('#focusOverlay') ||
      ae.closest('#taskSheet') || ae.closest('#quickAddSheet') || ae.closest('#weekFilterSheet') ||
      ae.closest('#entitySheet') || ae.closest('#jobFollowUpSheet')
    ));
    if (!inScope) return false;
    if (ae.isContentEditable || (ae.closest && ae.closest('[contenteditable="true"]'))) return true;
    const tag = (ae.tagName || '').toUpperCase();
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      const ty = String(ae.type || 'text').toLowerCase();
      return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'file', 'color'].includes(ty);
    }
    return false;
  } catch (e) { return false; }
}
function requestSyncRender() {
  if (isUserEditing()) { _pendingSyncRender = true; return false; }
  _pendingSyncRender = false;
  render();
  return true;
}
function requestFocusSyncRender() {
  if (isUserEditing()) { _pendingFocusSyncRender = true; return false; }
  _pendingFocusSyncRender = false;
  if (typeof focusTaskId !== 'undefined' && focusTaskId && document.getElementById('focusOverlay')) {
    renderFocus();
    return true;
  }
  return false;
}
function flushPendingSyncRender() {
  if (isUserEditing()) return false;
  let flushed = false;
  if (_pendingSyncRender) { _pendingSyncRender = false; render(); flushed = true; }
  if (_pendingFocusSyncRender) {
    _pendingFocusSyncRender = false;
    if (typeof focusTaskId !== 'undefined' && focusTaskId && document.getElementById('focusOverlay')) {
      renderFocus();
      flushed = true;
    }
  }
  return flushed;
}
try {
  if (typeof window !== 'undefined') {
    window.isUserEditing = isUserEditing;
    window.requestSyncRender = requestSyncRender;
    window.requestFocusSyncRender = requestFocusSyncRender;
    window.flushPendingSyncRender = flushPendingSyncRender;
  }
} catch (e) {}

/* --- RENDER MESTRE --- */
function render() {
  _pendingSyncRender = false;
  if (tab !== sideTogglesTab) { resetSideGroupToggles(); sideTogglesTab = tab; }
  sideFlyoutGroup = '';
  clearTimeout(sideFlyoutTimer);
  sideFlyoutTimer = null;
  if (document.body) document.body.dataset.tab = tab;
  const hst = document.getElementById('headerScreenTitle');
  if (hst) {
    const meta = TAB_META[tab];
    hst.textContent = (tab !== 'week' && meta)
      ? (tab === 'people' && peopleMode === 'personal' ? 'Pessoas · Pessoal' : meta.n)
      : '';
  }
  const gxp = globalXp();
  const info = levelInfo(gxp);
  $('#lvl').innerHTML = `Nível <b>${info.lv}</b> · ${Math.round(gxp)} XP<div class="lb"><div style="width:${info.progress*100}%"></div></div>`;
  $('#nav').innerHTML = navAreasHtml();
  const subnav = document.getElementById('subnav');
  if (subnav) {
    subnav.classList.remove('nav-dropdown-open');
    subnav.classList.remove('side-flyout');
    subnav.style.left = ''; subnav.style.top = '';
    delete subnav.dataset.group;
    const sub = navSubHtml();
    subnav.innerHTML = sub;
    subnav.hidden = !sub;
  }
  renderSideNav();
  applyLogo();
  renderBackupBanner();
  $('#app').innerHTML = VIEWS[tab] ? VIEWS[tab]() : '<div class="empty">Aba não encontrada</div>';
  renderBottomNav();
  renderTimer();
  scrollNavToActive();
  if (taskSheetId) {
    const tOpen = T(taskSheetId);
    if (tOpen && !tOpen.deletedAt) renderTaskSheet(true);
    else closeTaskSheet(true);
  }
  if (weekFilterSheetOpen && (!document.activeElement || document.activeElement.id !== 'filterTextSheet')) {
    renderWeekFilterSheet(true);
  }
  if (typeof entitySheet !== 'undefined' && entitySheet && typeof renderEntitySheet === 'function') {
    renderEntitySheet(true, false);
  }
}

function applyLogo() {
  const el = $('#logo');
  if (!el) return;
  const markup = (S.cfg.logo ? `<img src="${esc(S.cfg.logo)}" alt="">` : '') + '<span class="logo-text">ATELIER</span>';
  el.innerHTML = markup;
  // v157 — a marca da sidebar repete a logo; no rail vira monograma sem logo.
  const side = document.getElementById('sideLogo');
  if (side) side.innerHTML = markup;
  const brand = document.getElementById('sideBrand');
  if (brand && brand.classList) {
    if (S.cfg.logo) brand.classList.add('has-custom-logo');
    else brand.classList.remove('has-custom-logo');
  }
  if (S.cfg.logo) {
    // Favicon dinâmico: usa a logo customizada como ícone da aba
    let fav = document.querySelector('link[rel="icon"]');
    if (!fav) {fav = document.createElement('link'); fav.rel = 'icon'; document.head.appendChild(fav);}
    fav.href = S.cfg.logo;
  }
}

/* --- BARRA DE PROGRESSO (helper visual) --- */
function bar(p, label, msg) {
  const pct = Math.max(0, Math.min(100, Number(p) || 0));
  const span = pct > 0 ? (10000 / pct).toFixed(2) : '100';
  const lbl = label ? `<span>${label.includes('%') ? label : `${pct}% · ${label}`}</span>` : '';
  return `<div class="bar" data-p="${pct}"><div class="fill" style="width:${pct}%;--bar-span:${span}%"></div>${[25,50,75].map(x => `<i class="${pct>=x?'lit':''}" style="left:${x}%"></i>`).join('')}${lbl}</div>${msg ? `<div class="msg">${msg}</div>` : ''}`;
}

/* Gradiente da barra para as prévias de tema (cards de Config/onboarding). */
function themeBarGradient(t) {
  if (!t) return '';
  if (t.progressGradient) return t.progressGradient;
  if (t.progressType === 'bronze' && t.bronze)
    return `linear-gradient(180deg,color-mix(in srgb,${t.bronze} 72%,white),${t.bronze} 45%,color-mix(in srgb,${t.bronze} 93%,black))`;
  return `linear-gradient(90deg,${t.bu},${t.ac})`;
}

/* v114 — prioridade Nordic como risquinhos inline (3/2/1), sem depender de
   data-dot-shape nem de máscaras antigas. Fora do Nordic, mantém o `.dot` de cor. */
function prMark(pr) {
  let nordic = false;
  try { nordic = !!(typeof S !== 'undefined' && S.cfg && THEMES[S.cfg.theme] && THEMES[S.cfg.theme].family === 'nordic'); } catch (e) {}
  if (!nordic) return `<i class="dot" data-pr="${pr}" style="--pr-c:${PRC[pr]}"></i>`;
  const tx = 'var(--tx)', bd = 'var(--bd)';
  const cols = pr === 0 ? [tx, tx, tx] : pr === 1 ? [tx, tx, bd] : [tx, bd, bd];
  const bg = cols.map((c, i) => `linear-gradient(${c},${c}) ${i * 5}px 0/2px 100% no-repeat`).join(',');
  return `<i class="pr-bars" data-pr="${pr}" aria-hidden="true" style="background:${bg}"></i>`;
}

/* --- DATA REAL DO DIA SELECIONADO (0=Seg … 6=Dom) --- */
function weekDateForDay(dayIndex, refDate) {
  const ref = refDate instanceof Date ? refDate : (typeof viewRefDate === 'function' ? viewRefDate() : new Date());
  const monday = weekStart(ref);
  const target = new Date(monday);
  target.setDate(target.getDate() + (Number(dayIndex) || 0));
  return target;
}
/* Rótulo do dia de uma tarefa pela DATA REAL (fallback p/ o modelo antigo). */
function taskDayLabel(t) {
  if (typeof taskDate === 'function') {
    const d = taskDate(t);
    if (d) return fmtPtBrDate(d) + ' · ' + DAYS_FULL[isoWeekdayOf(parseIsoLocal(d))];
    return 'Fila';
  }
  return (t && t.day != null) ? DAYS[t.day] : 'Fila';
}
/* Texto do aviso de backup conforme o estado real (local × sincronizado). */
function backupContextText() {
  const i = (typeof syncSummaryForBackup === 'function') ? syncSummaryForBackup() : {logged:false, synced:false, pending:0, lastSyncAt:0};
  if (i.synced) return 'Conta sincronizada na nuvem' + (i.lastSyncAt ? ' (último envio ' + new Date(i.lastSyncAt).toLocaleString('pt-BR') + ')' : '') + '. O backup em JSON é uma cópia offline.';
  if (i.logged) return 'Dados em localStorage e sincronização pendente (' + i.pending + ' alteração(ões)). Faça backup.';
  return 'Dados em localStorage neste navegador (sem conta). Faça backups regulares.';
}
/* v197: atualiza os pontos de sync da Config (Agente e Backup) e o banner de
   backup sem re-renderizar a tela inteira (preserva foco/edição). Todos leem
   o mesmo snapshot de window.__sync.getState(), a mesma fonte do painel. */
function refreshSyncSurfaces() {
  try {
    const a = document.getElementById('agentSyncInfo');
    if (a) { const info = agentBridgeInfo(); a.textContent = info.sync ? ' · Sync: ' + info.sync : ''; }
  } catch (e) {}
  try {
    const b = document.getElementById('backupContext');
    if (b) b.textContent = backupContextText();
  } catch (e) {}
  try { if (typeof renderBackupBanner === 'function') renderBackupBanner(); } catch (e) {}
}
try { if (typeof window !== 'undefined') window.refreshSyncSurfaces = refreshSyncSurfaces; } catch (e) {}

/* =========================================================
   VIEWS — cada aba tem uma função que devolve HTML
   ========================================================= */

function viewWeek() {
  const ts = dayTasks(day);
  // Escopo da semana: pendentes + concluídas nesta semana, sem as "limpas".
  // Concluídas de semanas anteriores saem dos números (card segue em "Concluídas").
  const activeDayTasks = ts.filter(t => inWeekScope(t));
  const total = activeDayTasks.length;
  const done = activeDayTasks.filter(t => isDoneThisWeek(t)).length;
  const allProg = sectionProgress(activeDayTasks);
  // v165 — o Gasto é tempo real: continua contando mesmo quando a tarefa foi
  // ocultada da lista. O progresso/Est. seguem o escopo ativo.
  const spentTasks = ts.filter(t => !isDone(t) || isDoneThisWeek(t));
  const totalSpent = spentTasks.reduce((a,t) => a + taskMinutesThisWeek(t), 0);
  const dayDate = iso(weekDateForDay(day)).split('-').reverse().join('/');
  const cap = S.cfg.cap || 360;
  const full = allProg.totalWeight > cap;
  const nextTask = S.tasks.find(t => t.next && !isDone(t));
  const slot = currentEnergySlot(); const currentE = getTodayEnergy()[slot];
  const slotLabel = {morning:'Manhã', afternoon:'Tarde', evening:'Noite'}[slot];
  const nextCard = nextTask ? `<div class="next-card"><div><div class="nc-label">${ico('star', 'ico--on')} Próxima</div><div class="nc-title">${esc(nextTask.t)}</div><div class="nc-meta">${PR[nextTask.pr]} · ${esc(areaLabel(nextTask.area))}${nextTask.est?' · '+fmtMin(nextTask.est):''}</div></div><div class="nc-actions"><button class="go" data-a="focusMode" data-id="${nextTask.id}">${ico('focus')} Focar</button><button data-a="setnext" data-id="${nextTask.id}" title="Remover da próxima" aria-label="Remover da próxima">${ico('x')}</button></div></div>` : '';
  const compact = getTaskCompactMode();
  const prCounts = [0,1,2].map(pr => activeDayTasks.filter(t => !isDone(t) && t.pr === pr).length);
  const gxp = globalXp(); const lvlInfo = levelInfo(gxp);

  const activeFilterCount = (filterState.text ? 1 : 0) + (filterState.type ? 1 : 0) + (filterState.area ? 1 : 0) + (filterState.proj ? 1 : 0) + (filterState.labels || []).length;
  const quickAddHtml = showQuickAdd ? adder(day) : '';
  const filtersHtml = showFilters ? filterBar() : '';
  const controlsRow = `<div class="week-controls-row">
    <button data-a="openQuickAdd" class="week-add-btn">${ico('plus')} Adicionar Tarefa</button>
    <button data-a="toggleFilters" class="week-ctrl-btn${showFilters?' on':''}">${ico('search')} Filtros${activeFilterCount ? ` (${activeFilterCount})` : ''}</button>
    <label class="auto-prio-label week-ctrl-btn"><input type="checkbox" id="autoPriorityToggle" ${S.cfg.autoPriority?'checked':''}><span>${ico('star')} Auto</span></label>
  </div>`;

  // v104 — cabeçalho do dia: 3 modos no MESMO DOM (CSS decide o que aparece).
  const dhMode = getDayHeadMode();
  const energyCollapsed = getEnergyCollapsed();
  const toolsCollapsed = getToolsCollapsed();
  const energyName = (ENERGY_LEVELS.find(x => x.id === currentE) || {}).n || currentE;
  const prevDay = (day + 6) % 7;
  const nextDay = (day + 1) % 7;
  const _curD = weekDateForDay(day);
  const _curY = new Date().getFullYear();
  const shortDayDate = _curD.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '') + (_curD.getFullYear() !== _curY ? ' ' + _curD.getFullYear() : '');
  const metaParts = [];
  if (totalSpent > 0 && allProg.totalWeight > 0) metaParts.push(`<span><b>${fmtMin(totalSpent)}</b> / <b class="${full?'wr':''}">${fmtMin(allProg.totalWeight)}</b></span>`);
  else if (totalSpent > 0) metaParts.push(`<span><b>${fmtMin(totalSpent)}</b> focado</span>`);
  else if (allProg.totalWeight > 0) metaParts.push(`<span>Est. <b class="${full?'wr':''}">${fmtMin(allProg.totalWeight)}</b></span>`);
  const dayHeadMetaHtml = metaParts.join('');
  const _wStart = weekStart((typeof viewRefDate === 'function') ? viewRefDate() : new Date());
  const _wEnd = new Date(_wStart); _wEnd.setDate(_wEnd.getDate() + 6);
  const weekRangeLabel = fmtPtBrDate(iso(_wStart)).slice(0,5) + ' a ' + fmtPtBrDate(iso(_wEnd)) + (weekOffset === 0 ? ' · esta semana' : weekOffset < 0 ? ' · ' + (-weekOffset) + ' sem. anterior' + (-weekOffset > 1 ? 'es' : '') : ' · +' + weekOffset + ' sem.');
  const weekNav = `<nav class="week-nav" aria-label="Navegar entre semanas">
    <button data-a="weekPrev" data-testid="week-prev" aria-label="Semana anterior">← Anterior</button>
    <span data-testid="week-range" aria-live="polite">${weekRangeLabel}</span>
    <button data-a="weekToday" data-testid="week-today" aria-label="Voltar para esta semana" ${weekOffset===0?'disabled':''}>Hoje</button>
    <button data-a="weekNext" data-testid="week-next" aria-label="Próxima semana">Próxima →</button>
  </nav>`;
  const daysStrip = `<div class="days">${DAYS.map((d,i) => {
    const a = dayTasks(i).filter(t => inWeekScope(t));
    const dNum = weekDateForDay(i).getDate();
    const doneN = a.filter(t => isDoneThisWeek(t)).length;
    const pendN = a.length - doneN;
    const countHtml = a.length ? `<small class="${pendN === 0 ? 'all-done' : ''}">${pendN === 0 ? '✓' : pendN}</small>` : `<small></small>`;
    const dotCls = a.length ? (pendN === 0 ? 'd-dot done' : 'd-dot') : 'd-dot empty';
    return `<button class="${i===day?'on':''}" data-testid="day-btn" aria-label="${DAYS_FULL[i]} ${dNum}" data-a="day" data-i="${i}"><span class="d-wk"><span class="d-wk-full">${d}</span><span class="d-wk-short">${d[0]}</span></span><span class="d-num">${dNum}</span><span class="${dotCls}" aria-hidden="true"></span>${countHtml}${i===todayI() && weekOffset===0?'<i></i>':''}</button>`;
  }).join('')}</div>`;
  const weekPillHtml = weekOffset !== 0
    ? `<div class="day-head-week-pill"><span>${weekRangeLabel}</span><button type="button" data-a="weekToday">Hoje</button></div>`
    : '';
  const dayHead = `<section class="day-head" data-mode="${dhMode}" role="group" aria-label="Cabeçalho do dia">
    <div class="day-head-row">
      <button class="day-head-arrow day-head-arrow--prev" data-a="day" data-i="${prevDay}" aria-label="Dia anterior" title="Dia anterior">${ico('chevron-down','ico--prev')}</button>
      <button class="day-head-cycle" data-a="dayHeadCycle" aria-expanded="${dhMode !== 'min'}" aria-label="Resumo, semana e filtros do dia">
        <span class="th-day"><span class="th-day-full">${DAYS_FULL[day]}</span><span class="th-day-min">${DAYS[day]}</span></span>
        <span class="th-date">${shortDayDate}</span>
        <span class="day-head-chev" aria-hidden="true">${ico('chevron-down')}</span>
      </button>
      <div class="day-head-meta">${dayHeadMetaHtml}</div>
      <button type="button" class="day-head-filter-btn${activeFilterCount ? ' has-active' : ''}" data-a="openWeekFilterSheet" aria-label="Filtros, semana e energia" title="Filtros, semana e energia">${ico('sliders')}${activeFilterCount ? `<span class="dh-filter-dot">${activeFilterCount}</span>` : ''}</button>
      <button class="day-head-arrow day-head-arrow--next" data-a="day" data-i="${nextDay}" aria-label="Próximo dia" title="Próximo dia">${ico('chevron-down','ico--next')}</button>
    </div>
    ${weekPillHtml}
    ${daysStrip}
    ${total > 0 ? `<div class="day-head-bar${(typeof window !== 'undefined' && Date.now() < (window.__barSurgeUntil || 0)) ? ' is-surging' : ''}">${bar(allProg.pct, '', '')}</div>` : ''}
    <div class="day-head-extra">
      ${weekNav}
      ${quickAddHtml}
      <div class="day-head-toggles">
        <button class="energy-toggle" data-a="toggleEnergy" aria-expanded="${!energyCollapsed}" title="Mostrar/ocultar níveis de energia">
          <span>Energia · ${esc(slotLabel)}</span><span class="energy-current">${esc(energyName)}</span><span class="energy-chev" aria-hidden="true">${ico('chevron-down')}</span>
        </button>
        <button class="tools-toggle" data-a="toggleTools" aria-expanded="${!toolsCollapsed}" title="Mostrar/ocultar ferramentas">
          ${ico('menu')} Ferramentas <span class="tools-chev" aria-hidden="true">${ico('chevron-down')}</span>
        </button>
      </div>
      ${energyCollapsed ? '' : `<div class="energy-row"><div class="energy-pills">${ENERGY_LEVELS.map(e => `<button data-a="setEnergy" data-e="${e.id}" class="${currentE===e.id?'active':''}">${ico(ENERGY_ICON[e.id] || 'bolt')} ${e.n}</button>`).join('')}</div></div>`}
      ${toolsCollapsed ? '' : `<div class="tools-body">${filtersHtml}${controlsRow}</div>`}
    </div>
  </section>`;

  const _qfDurs = [...new Set([...(typeof getFocusDurations === 'function' ? getFocusDurations() : [15, 25, 45, 50]), focusTargetMin].filter(Boolean))].sort((a, b) => a - b);
  const _qfRunning = !!S.timer;
  const _qfLabel = _qfRunning ? (S.timer.taskId ? 'Voltar ao foco' : 'Voltar ao foco livre') : 'Entrar em foco';
  const quickFocusBar = `<div class="quick-focus-bar" role="group" aria-label="Modo foco rápido">
    <button type="button" class="qf-btn${_qfRunning ? ' is-live' : ''}" data-a="quickFocusStart" title="Entrar em foco (atalho F)">
      <span class="qf-ico" aria-hidden="true">${ico('focus')}</span>
      <span class="qf-label">${_qfLabel}</span>
      <span class="qf-arrow" aria-hidden="true">${ico('chevron-down', 'ico--next')}</span>
    </button>
    ${_qfRunning ? '' : `<select id="quickFocusDur" class="qf-dur" data-a="quickFocusDur" aria-label="Duração do foco" title="Duração do Pomodoro">
      ${_qfDurs.map(m => `<option value="${m}"${focusTargetMin === m ? ' selected' : ''}>${m} min</option>`).join('')}
      <option value="custom">Exato…</option>
    </select>`}
  </div>`;

  // Controles: Adicionar (primário) + Filtros + Auto (secundários), na mesma linha
  return `${dayHead}
    ${quickFocusBar}
    ${nextCard}
    ${reviewHintHTML()}
    <div class="tasks-header">
      <h3 style="margin:0">Tarefas <span class="count" id="taskCount"></span></h3>
      <div class="tasks-header-actions" data-all="${getTaskCompactMode() ? 'collapsed' : 'expanded'}" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
        <button data-a="expandAll" style="padding:4px 8px;font-size:12px;background:var(--s2);color:var(--tx);border:1px solid var(--bd);border-radius:6px;" title="Expandir todos" aria-label="Expandir todos">${ico('chevron-down')} Expandir</button>
        <button data-a="collapseAll" style="padding:4px 8px;font-size:12px;background:var(--s2);color:var(--tx);border:1px solid var(--bd);border-radius:6px;" title="Recolher todos" aria-label="Recolher todos">${ico('chevron-up')} Recolher</button>
      </div>
    </div>
    ${taskClipBarHtml(isoForWeekday(day, viewRefDate()))}
    <div id="taskList">${renderFilteredTasks()}</div>`;
}

function adder(d) {
  const dd = d ?? '';
  const showClose = d !== null && d !== undefined && d !== '';
  return `<div class="quick-add-box" style="margin-bottom:12px; background:var(--s1); padding:10px; border-radius:12px; border:1px solid var(--bd);">
    <div class="add">
      <input id="qa" data-d="${dd}" placeholder="Nova tarefa rápida… (ex: ~30 !a #proj @14:30)">
      <button data-a="qa" data-d="${dd}" aria-label="Adicionar tarefa">${ico('plus')}</button>
      ${showClose ? `<button data-a="toggleQuickAdd" title="Fechar" aria-label="Fechar" style="background:transparent; border-color:transparent; color:var(--mu); width:auto; padding:0 8px;">${ico('x')}</button>` : ''}
    </div>
    <details><summary style="font-size:11px;opacity:0.8">${ico('sparkle')} Várias tarefas, atalhos ou IA</summary>
      <div class="qa-hint-line"><code>~30</code> min · <code>!a/!m/!b</code> prio · <code>#proj</code> · <code>@14:30</code></div>
      <textarea id="bulk" rows="3" placeholder="Uma tarefa por linha:\nTarefa 1\nTarefa 2 ~45 !a"></textarea>
      <button data-a="bulk" data-d="${dd}" style="width:100%;margin-top:4px">Criar várias</button>
      <button data-a="openAiPaste" data-d="${dd}" style="width:100%;margin-top:4px">${ico('sparkle')} Colar bloco da IA</button>
    </details>
  </div>`;
}

function filterBar() {
  const hasLabels = filterState.labels.length > 0;
  const areaOpts = getAreas().map(a => [a.id, a.n]);
  return `<div class="filter-bar" style="margin-bottom:12px;">
    <input id="filterText" placeholder="Filtrar…" value="${esc(filterState.text)}">
    <select id="filterType"><option value="">Demanda</option>${TASK_TYPES.map(tt => `<option value="${tt.id}" ${filterState.type===tt.id?'selected':''}>${tt.n}</option>`).join('')}</select>
    <select id="filterArea"><option value="">Área</option>${areaOpts.map(a => `<option value="${esc(a[0])}" ${filterState.area===a[0]?'selected':''}>${esc(a[1])}</option>`).join('')}</select>
    <select id="filterProj"><option value="">Projeto</option>${alive(S.projects).filter(p=>!p.archived).map(p => `<option value="${p.id}" ${filterState.proj===p.id?'selected':''}>${esc(projectOptionLabel(p))}</option>`).join('')}</select>
    <button data-a="toggleLabelsFilter" class="${hasLabels?'on':''}">Labels${hasLabels?' · '+filterState.labels.length:''}</button>
    <button data-a="clearFilters">${ico('x')} Limpar</button>
  </div>
  ${filterState.showLabels ? `<div class="labels-filter">${S.labels.map(l => `<button class="label-pill ${filterState.labels.includes(l.id)?'on':''}" style="--lc:${themeColor(l.color)}" data-a="toggleLabelFilter" data-id="${l.id}">${esc(l.n)}</button>`).join('')}</div>` : ''}`;
}

function getTaskCompactMode() {
  if (forcedCompact !== null) return forcedCompact;
  const d = S.cfg.taskDensity || 'auto';
  if (d === 'compact') return true;
  if (d === 'full') return false;
  return window.innerWidth <= 640;
}
/* v177 — todos os cards de tarefa são colapsáveis em qualquer modo (PC, mobile,
   densidade full/auto/compact e após expandAll/collapseAll). */
function isTaskCompact(id) {
  return getTaskCompactMode() ? !expandedTasks.has(id) : collapsedTasks.has(id);
}

// v94: primeira tarefa PENDENTE da lista visível (mesma ordem e filtros do render).
// O atalho `f` usava `t.next`/`S.tasks` e abria uma tarefa "sem critério".
function firstPendingTaskInList() {
  const ctx = buildCtx();
  let list = dayTasks(day).filter(t => inWeekScope(t) && !isDone(t));
  if (filterState.text) { const q = filterState.text.toLowerCase(); list = list.filter(t => t.t.toLowerCase().includes(q) || (t.desc||'').toLowerCase().includes(q)); }
  if (filterState.type) list = list.filter(t => t.type === filterState.type);
  if (filterState.area) list = list.filter(t => t.area === filterState.area);
  if (filterState.proj) list = list.filter(t => t.proj === filterState.proj);
  if (filterState.labels.length) list = list.filter(t => filterState.labels.every(lid => (t.labels||[]).includes(lid)));
  const cmp = S.cfg.autoPriority
    ? (a, b) => computeTaskScore(b, ctx) - computeTaskScore(a, ctx) || (a.order||0) - (b.order||0)
    : (a, b) => (a.order||0) - (b.order||0);
  for (const sec of SECTION_ORDER) {
    const items = list.filter(t => taskSection(t) === sec).sort(cmp);
    if (items.length) return items[0];
  }
  return null;
}

function doneGroupKey(t) {
  if (!t || !t.doneAt) return '';
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (t.doneAt >= todayStart) return 'today';
  if (t.doneAt >= weekStart().getTime()) return 'week';
  return 'last';
}

function renderFilteredTasks() {
  const ctx = buildCtx();
  const dayList = dayTasks(day);
  let list = dayList;
  if (filterState.text) {const q = filterState.text.toLowerCase(); list = list.filter(t => t.t.toLowerCase().includes(q) || (t.desc||'').toLowerCase().includes(q));}
  if (filterState.type) list = list.filter(t => t.type === filterState.type);
  if (filterState.area) list = list.filter(t => t.area === filterState.area);
  if (filterState.proj) list = list.filter(t => t.proj === filterState.proj);
  if (filterState.labels.length) list = list.filter(t => filterState.labels.every(lid => (t.labels||[]).includes(lid)));

  // Escopo da semana: pendentes + concluídas nesta semana, sem as "limpas".
  // Concluídas de semanas anteriores não entram nos números (ficam em "Concluídas").
  const plan = list.filter(t => inWeekScope(t));
  const hasFilter = !!(filterState.text || filterState.type || filterState.area || filterState.proj || (filterState.labels || []).length);
  // v165 — limpar é reversível: mostra quantas concluídas estão ocultas neste dia.
  const hiddenDay = dayList.filter(t => isDone(t) && isClearedFromDone(t) && isRecentCompletion(t));
  const hiddenNote = hiddenDay.length ? `<div class="msg done-hidden-note">${hiddenDay.length} concluída${hiddenDay.length === 1 ? '' : 's'} oculta${hiddenDay.length === 1 ? '' : 's'} neste dia (esta semana ou a anterior). <button type="button" data-a="showClearedDone" title="As concluídas mais antigas ficam no Histórico">Mostrar</button></div>` : '';
  const olderDone = dayList.filter(t => isDone(t) && !isClearedFromDone(t) && !isRecentCompletion(t));
  const olderDoneNote = olderDone.length ? `<div class="msg done-hidden-note">${olderDone.length} concluída${olderDone.length === 1 ? '' : 's'} anterior${olderDone.length === 1 ? '' : 'es'} à semana passada ${olderDone.length === 1 ? 'está' : 'estão'} no Histórico. <button type="button" data-a="tab" data-t="history">Abrir Histórico</button></div>` : '';

  // setTimeout(0) garante que a contagem (#taskCount) atualize após o HTML entrar no DOM
  setTimeout(() => {
    const el = document.getElementById('taskCount');
    if (el) el.textContent = `(${plan.filter(t=>!isDone(t)).length} pend · ${plan.filter(t=>isDone(t)).length} feitas)`;
  }, 0);

  if (!dayList.length) return `<div class="msg empty-motif">${motif()}<span>Nada ainda.</span></div>`;
  if (!list.length) return '<div class="msg">Nada com esses filtros.</div>' + hiddenNote + olderDoneNote;

  // "Concluídas" lista o que está concluído e não foi limpo — inclusive semanas
  // anteriores (é o histórico do board). Os números usam `plan`/inWeekScope.
  const doneTasks = list.filter(t => isDone(t) && !isClearedFromDone(t) && isRecentCompletion(t));
  const sectionsCollapsed = S.cfg.sectionsCollapsed || {};

  /* ETAPA 1: atrasadas = pendentes com data real ANTES de hoje. Aparecem como
     grupo próprio no topo quando a tela mostra Hoje (semana corrente) —
     separadas das tarefas de hoje, sem sumir da vista. */
  const _todayIso = iso(new Date());
  let overdueTasks = [];
  if (typeof weekOffset === 'number' && weekOffset === 0 && day === todayI() && typeof taskDate === 'function') {
    overdueTasks = S.tasks.filter(t => !isDone(t) && !t.deletedAt && taskDate(t) && taskDate(t) < _todayIso);
    if (filterState.text) { const q = filterState.text.toLowerCase(); overdueTasks = overdueTasks.filter(t => t.t.toLowerCase().includes(q) || (t.desc||'').toLowerCase().includes(q)); }
    if (filterState.type) overdueTasks = overdueTasks.filter(t => t.type === filterState.type);
    if (filterState.area) overdueTasks = overdueTasks.filter(t => t.area === filterState.area);
    if (filterState.proj) overdueTasks = overdueTasks.filter(t => t.proj === filterState.proj);
    if (filterState.labels.length) overdueTasks = overdueTasks.filter(t => filterState.labels.every(lid => (t.labels||[]).includes(lid)));
    overdueTasks.sort((a,b) => taskDate(a).localeCompare(taskDate(b)) || (a.order||0) - (b.order||0));
  }
  const overdueHtml = overdueTasks.length ? `<div class="overdue-group" data-testid="overdue-group">
    <div class="section-header overdue-head" role="heading" aria-level="3">
      <div class="section-header-title"><b class="section-title">Atrasadas</b><span class="section-header-meta">${overdueTasks.length} pendente${overdueTasks.length===1?'':'s'} de dias anteriores</span></div>
    </div>
    ${overdueTasks.map(t => isTaskCompact(t.id) ? cardTaskCompact(t, S.cfg.autoPriority ? computeTaskScore(t, ctx) : null) : cardTask(t, S.cfg.autoPriority ? computeTaskScore(t, ctx) : null)).join('')}
  </div>` : '';

  const sectionsHtml = SECTION_ORDER.map(section => {
    const allItems = plan.filter(t => taskSection(t) === section);
    if (!allItems.length) return '';
    const pendingItems = allItems.filter(t => !isDone(t));
    const meta = sectionMeta(section);
    const collapsed = !!sectionsCollapsed[section];
    const pend = pendingItems.length;
    const prog = sectionProgress(allItems, isDone);

    let ordered;
    if (S.cfg.autoPriority) {
      ordered = pendingItems.map(t => ({t, score: computeTaskScore(t, ctx)})).sort((a,b) => b.score - a.score || (a.t.order||0) - (b.t.order||0));
    } else {
      ordered = pendingItems.map(t => ({t, score: null})).sort((a,b) => (a.t.order||0) - (b.t.order||0));
    }

    const headerHtml = `<div class="section-header" data-a="toggleSection" data-section="${section}" role="button" tabindex="0" aria-expanded="${!collapsed}">
      <div class="section-header-title">
        <span class="section-ico" style="--c:${meta.color};font-size:14px">${sectionIcon(section)}</span>
        <b class="section-title" style="--c:${meta.color}">${meta.n}</b>
        <span class="section-header-meta">${pend} pend · ${allItems.length} total</span>
      </div>
      <div class="section-header-right">
        <div class="section-progress"><div style="width:${prog.pct}%;background:${meta.color}"></div></div>
        <span class="section-pct">${prog.pct}%</span>
        <span class="chev">${ico(collapsed ? 'chevron-down' : 'chevron-up')}</span>
      </div>
    </div>`;

    if (collapsed) return headerHtml;
    if (!pendingItems.length) {
      return headerHtml + `<div class="msg" style="font-size:11.5px;color:var(--mu);margin:6px 8px 12px;opacity:0.8">✓ Todas as tarefas de ${meta.n.toLowerCase()} concluídas.</div>`;
    }
    const cardsHtml = ordered.map(({t, score}) => isTaskCompact(t.id) ? cardTaskCompact(t, score) : cardTask(t, score)).join('');
    return headerHtml + cardsHtml;
  }).join('');

  let doneSectionHtml = '';
  if (doneTasks.length) {
    const doneCollapsed = S.cfg.sectionsCollapsed?.done ?? true;
    const doneGroupCounts = {today:0, week:0, last:0};
    doneTasks.forEach(t => {const k = doneGroupKey(t); if (doneGroupCounts[k] != null) doneGroupCounts[k]++;});
    const doneSummary = [
      doneGroupCounts.today ? `Hoje ${doneGroupCounts.today}` : '',
      doneGroupCounts.week ? `Esta semana ${doneGroupCounts.week}` : '',
      doneGroupCounts.last ? `Semana passada ${doneGroupCounts.last}` : ''
    ].filter(Boolean).join(' · ');
    const doneGroups = [
      {id:'today', label:'Hoje'},
      {id:'week', label:'Esta semana'},
      {id:'last', label:'Semana passada'}
    ].map(g => ({...g, items: doneTasks.filter(t => doneGroupKey(t) === g.id).sort((a,b) => (b.doneAt||0) - (a.doneAt||0) || (a.order||0) - (b.order||0))}))
      .filter(g => g.items.length);
    const doneCardsHtml = doneCollapsed ? '' : `
      <div class="done-tasks-list">
        ${doneGroups.map(g => `<div class="done-group">
          <div class="done-group-head"><span>${g.label}</span><span class="done-group-count">${g.items.length}</span></div>
          ${g.items.map(t => isTaskCompact(t.id) ? cardTaskCompact(t, null) : cardTask(t, null)).join('')}
        </div>`).join('')}
      </div>`;
    doneSectionHtml = `
      <div class="section-header done-section-header" data-a="toggleSection" data-section="done" role="button" tabindex="0" aria-expanded="${!doneCollapsed}" style="margin-top:20px;">
        <div class="section-header-title">
          <span style="color:var(--ok);font-size:14px">✓</span>
          <b style="color:var(--tx)">Concluídas <span class="done-count">(${doneTasks.length})</span></b>
          ${doneSummary ? `<span class="done-summary">${doneSummary}</span>` : ''}
        </div>
        <div class="section-header-right">
          <button data-a="clrDone" title="Ocultar concluídas da lista" style="padding:3px 9px;font-size:11px;background:transparent;border:1px solid var(--bd);border-radius:6px;color:var(--mu);cursor:pointer">Limpar concluídas</button>
          <span class="chev">${ico(doneCollapsed ? 'chevron-down' : 'chevron-up')}</span>
        </div>
      </div>
      ${doneCardsHtml}`;
  }

  const bodyHtml = overdueHtml + sectionsHtml + doneSectionHtml;
  if (!bodyHtml) {
    return overdueHtml + (hasFilter
      ? '<div class="msg">Nada com esses filtros.</div>'
      : `<div class="msg empty-motif">${motif()}<span>Nada planejado para esta semana.</span></div>`) + hiddenNote + olderDoneNote;
  }
  return bodyHtml + hiddenNote + olderDoneNote;
}

function refreshTaskList() {const el = document.getElementById('taskList'); if (el) el.innerHTML = renderFilteredTasks();}

/* --- ATUALIZAÇÕES PARCIAIS DO CARD (foco, performance e #taskSheet) --- */
function refreshTaskSubs(taskId) {
  const t = T(taskId);
  if (!t) return false;
  let updatedSheet = false;
  if (typeof taskSheetId !== 'undefined' && taskSheetId === taskId) {
    const sheetSubs = document.querySelector('#taskSheet .subs');
    if (sheetSubs) { sheetSubs.outerHTML = renderSubs(t); updatedSheet = true; }
    else if (typeof renderTaskSheet === 'function') { renderTaskSheet(true); updatedSheet = true; }
  }
  const card = document.querySelector(`[data-card="${taskId}"]`);
  if (!card) return updatedSheet;
  const oldBadge = card.querySelector(':scope > .subs-badge');
  const subsEl = card.querySelector('.subs');
  if (subsEl) {
    subsEl.outerHTML = renderSubs(t);
  } else {
    const queueBody = card.querySelector('.queue-body');
    const toolbar = card.querySelector(':scope > .card-toolbar');
    if (queueBody) {
      const acts = queueBody.querySelector('.acts');
      if (!acts) return updatedSheet;
      acts.insertAdjacentHTML('beforebegin', renderSubs(t));
    } else if (toolbar) {
      toolbar.insertAdjacentHTML('afterend', renderSubs(t));
    } else {
      return updatedSheet;
    }
  }
  if (oldBadge && oldBadge.isConnected) oldBadge.remove();
  const actives = activeSubs(t); const done = actives.filter(s => s.d).length;
  const qCount = card.querySelector('.queue-subcount');
  if (qCount) { qCount.textContent = actives.length ? `${done}/${actives.length} sub` : ''; qCount.style.display = actives.length ? '' : 'none'; }
  return true;
}

// Re-renderiza apenas um card da view atual (Semana ou Fila) e sincroniza o #taskSheet.
function refreshTaskCard(taskId) {
  const t = T(taskId);
  if (!t) return false;
  let updatedSheet = false;
  if (typeof taskSheetId !== 'undefined' && taskSheetId === taskId && typeof renderTaskSheet === 'function') {
    renderTaskSheet(true);
    updatedSheet = true;
  }
  const el = document.querySelector(`[data-card="${taskId}"]`);
  if (!el) return updatedSheet;
  const score = isDone(t) ? null : (S.cfg.autoPriority ? computeTaskScore(t, buildCtx()) : null);
  el.outerHTML = tab === 'q'
    ? cardQueue(t)
    : (isTaskCompact(t.id) ? cardTaskCompact(t, score) : cardTask(t, score));
  return true;
}

// Devolve o foco ao input de subtarefa e coloca o cursor no fim.
// Usado depois de adicionar uma sub (o teclado do mobile não deve fechar).
function focusSubAddInput(taskId) {
  setTimeout(() => {
    const inFocus = typeof focusTaskId !== 'undefined' && focusTaskId === taskId && document.getElementById('focusOverlay');
    const inSheet = typeof taskSheetId !== 'undefined' && taskSheetId === taskId && document.getElementById('taskSheet') && !document.getElementById('taskSheet').hidden;
    let inp = document.querySelector(inFocus ? '#focusOverlay [data-a="sadd"]' : inSheet ? `#taskSheet [data-a="sadd"][data-id="${taskId}"]` : `[data-card="${taskId}"] [data-a="sadd"]`);
    if (!inp) inp = document.querySelector(`[data-a="sadd"][data-id="${taskId}"]`);
    if (!inp) return;
    try { inp.focus({preventScroll:true}); } catch (e) { inp.focus(); }
    const end = inp.value.length;
    try { inp.setSelectionRange(end, end); } catch (e) {}
  }, 0);
}

// Renderiza pills de habilidades/labels com limite visual. As selecionadas
// aparecem primeiro; o restante fica sob "+ Editar" (sem perder os checkboxes).
const PILL_VISIBLE_LIMIT = 6;
function pillPicker(items, selectedIds, kind, taskId) {
  const selected = new Set(selectedIds || []);
  const ordered = items.slice().sort((a, b) => (selected.has(b.id) ? 1 : 0) - (selected.has(a.id) ? 1 : 0));
  const visible = ordered.slice(0, PILL_VISIBLE_LIMIT);
  const rest = ordered.slice(PILL_VISIBLE_LIMIT);
  const group = `${taskId}:${kind}`;
  const open = rest.length && openPillGroups.has(group) ? ' open' : '';
  const pill = x => `<label><input type="checkbox" data-${kind}-task="${taskId}" data-${kind}-id="${x.id}" ${selected.has(x.id)?'checked':''}><span style="--pc:${x.color}">${esc(x.n)}</span></label>`;
  return `<div class="pill-stack">${visible.map(pill).join('')}</div>${rest.length ? `<details class="pill-more" data-pill-group="${group}"${open}><summary>+ Editar (${rest.length})</summary><div class="pill-stack">${rest.map(pill).join('')}</div></details>` : ''}`;
}

/* v168 — tempo vivo no card: o segmento em andamento ainda não está nos logs,
   então soma o timer atual para o número não ficar congelado em 0min. */
function liveTaskMinutes(t) {
  const base = taskMinutes(t);
  if (!S.timer || !t || S.timer.taskId !== t.id || S.timer.phase !== 'focus') return base;
  return base + timerElapsedSec() / 60;
}
function updateLiveTaskTime() {
  if (!S.timer) return;
  const t = S.tasks.find(x => x.id === S.timer.taskId);
  if (!t) return;
  const mins = liveTaskMinutes(t);
  document.querySelectorAll('[data-live-spent]').forEach(el => {
    if (el.dataset.liveSpent === t.id) el.textContent = fmtMin(mins);
  });
  const pct = t.est ? Math.min(100, Math.round(mins / t.est * 100)) : 0;
  document.querySelectorAll('[data-live-bar]').forEach(el => {
    if (el.dataset.liveBar === t.id) el.style.width = pct + '%';
  });
}

function cardTaskCompact(t, score) {
  const skillObjs = (t.skills || []).map(id => S.skills.find(s => s.id === id)).filter(Boolean);
  const borderColor = themeColor(t.color || (skillObjs[0]?.color) || areaColor(t.area));
  const spent = liveTaskMinutes(t);
  const isQuick = t.est && t.est <= 10;
  const runningThis = S.timer && S.timer.taskId === t.id;
  const _as = activeSubs(t); const subsTotal = _as.length; const subsDone = _as.filter(s => s.d).length;
  const isSelected = selectedTaskId === t.id;
  const doneNow = isDone(t);
  const linkedGoals = (typeof taskGoals === 'function') ? taskGoals(t.id) : [];
  const timeHtml = (spent > 0 || runningThis)
    ? `<span><span data-live-spent="${t.id}">${fmtMin(spent)}</span>${t.est?'/'+fmtMin(t.est):''}</span>`
    : (t.est ? `<span>${fmtMin(t.est)}</span>` : '');
  return `<div class="card compact ${doneNow?'done':''} ${t.next?'next-card-in':''} ${isSelected?'selected':''} ${runningThis?'timer-on':''}" style="--c:${borderColor}" data-card="${t.id}" data-a="expandTask" data-id="${t.id}">
    <div class="row">
      <button class="chk" data-a="tog" data-id="${t.id}" data-testid="task-toggle" aria-label="${doneNow?'Reabrir tarefa':'Concluir tarefa'}" aria-pressed="${doneNow}" title="${doneNow?'Reabrir':'Concluir'}">${doneNow?'✓':''}</button>
      <div class="ti">
        <div class="compact-tt">${t.time?`<span style="color:var(--wr)">${ico('clock')} ${esc(t.time)} </span>`:''}${esc(t.t)}</div>
        <div class="compact-meta">
          ${prMark(t.pr)}
          ${timeHtml}${(typeof dueStatus==='function' && dueStatus(t)) ? `<span class="tag due-badge due-${dueStatus(t).k}" data-testid="due-badge">${esc(dueStatus(t).label)}</span>` : ''}
          ${subsTotal?`<span>${subsDone}/${subsTotal} sub</span>`:''}
          ${linkedGoals.length ? `<span class="tag tag-goal" title="${esc(linkedGoals.map(g => g.t).join(', '))}">${ico('target')} ${esc(linkedGoals[0].t)}</span>` : ''}
          ${!doneNow ? taskRecurrenceBadge(t) : ''}
          ${isQuick?`<span style="color:var(--mu)">${ico('bolt')}</span>`:''}
          ${t.next?`<span style="color:var(--ac)">${ico('star', 'ico--on')}</span>`:''}
          ${runningThis?`<span style="color:var(--bu)">${ico('play')}</span>`:''}
        </div>
      </div>
      <span class="chev">${ico('chevron-down')}</span>
    </div>
  </div>`;
}

/* --- v191: CÓPIA/COLAGEM, BARRA DA ÁREA DE TRANSFERÊNCIA E REPETIÇÃO --- */
function taskClipShortTitle(s, n) {
  s = String(s || ''); n = n || 40;
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
}
/* Faixa fina e dispensável: lembra o que está copiado e cola no dia aberto em 1 toque. */
function taskClipBarHtml(targetIso) {
  let clip = null;
  try { clip = (typeof getTaskClip === 'function') ? getTaskClip() : null; } catch (e) { clip = null; }
  if (!clip) return '';
  const target = (targetIso == null) ? '' : String(targetIso);
  const label = (typeof pasteDateLabel === 'function') ? pasteDateLabel(target) : (target || 'Fila');
  return `<div class="clip-bar" role="region" aria-label="Tarefa copiada">
    <span class="clip-bar-ico" aria-hidden="true">${ico('copy')}</span>
    <span class="clip-bar-text" title="${esc(clip.title || '')}"><b>Copiada:</b> ${esc(taskClipShortTitle(clip.title, 38))}</span>
    <button type="button" class="clip-bar-paste" data-a="pasteTask" data-d="${esc(target)}" data-testid="clip-paste" title="Colar em ${esc(label)}">${ico('paste')} Colar em ${esc(label)}</button>
    <button type="button" class="clip-bar-x" data-a="clearClip" aria-label="Descartar tarefa copiada" title="Descartar">${ico('x')}</button>
  </div>`;
}
/* Selo discreto: só aparece em ocorrências pendentes de séries com repetição. */
function taskRecurrenceBadge(t) {
  if (!t || !t.recurrence || typeof recurrenceShort !== 'function') return '';
  const short = recurrenceShort(t.recurrence);
  if (!short) return '';
  return `<span class="tag rec-badge" data-testid="rec-badge" title="Repete: ${esc(recurrenceLabel(t.recurrence))} · configure em ⋮ › Repetir">${ico('repeat')} ${esc(short)}</span>`;
}
/* Menu do ícone de copiar: copiar/colar (independente do dia) + atalhos de duplicar para dia/Fila. */
function cardCopyMenuHtml(t, targetIso) {
  const hasClip = !!(typeof getTaskClip === 'function' && getTaskClip());
  const target = (targetIso == null) ? '' : String(targetIso);
  const label = (typeof pasteDateLabel === 'function') ? pasteDateLabel(target) : (target || 'Fila');
  return `<details class="act-menu copy-menu">
    <summary title="Copiar ou colar tarefa" aria-label="Copiar ou colar tarefa">${ico('copy')}</summary>
    <div class="act-menu-panel">
      <div class="copy-menu-row">
        <button type="button" data-a="copyTask" data-id="${t.id}" title="Copiar tarefa (Ctrl+C)">${ico('copy')} Copiar</button>
        <button type="button" data-a="pasteTask" data-d="${esc(target)}" ${hasClip ? '' : 'disabled'} title="${hasClip ? 'Colar em ' + esc(label) : 'Nada copiado ainda'}">${ico('paste')} Colar</button>
      </div>
      <div class="copy-menu-hint">${hasClip ? 'Cola em: ' + esc(label) : 'Copie uma tarefa para colar aqui'}</div>
      <div class="copy-menu-label">Duplicar para</div>
      <div class="copy-menu-days">
        ${DAYS.map((d, di) => `<button type="button" data-a="cp" data-id="${t.id}" data-i="${di}" title="Duplicar para ${DAYS_FULL[di]}">${d}</button>`).join('')}
        <button type="button" data-a="cp" data-id="${t.id}" data-i="q" title="Duplicar na Fila">Fila</button>
      </div>
    </div>
  </details>`;
}
/* v210 — seletor de repetição unificado (mobile #taskSheet, #quickAddSheet, desktop ⋮ e Fila). */
function repeatPickerHtml(rec, opts) {
  opts = opts || {};
  const mode = opts.mode === 'quickadd' ? 'quickadd' : 'task';
  const taskId = opts.taskId || '';
  const r = (rec && typeof normRecurrence === 'function') ? normRecurrence(rec) : null;
  const fallbackWd = (opts.taskDayIdx != null && opts.taskDayIdx >= 0 && opts.taskDayIdx <= 6)
    ? opts.taskDayIdx
    : (typeof todayI === 'function' ? todayI() : null);
  let activeDays = [];
  if (r && Array.isArray(r.days) && r.days.length) activeDays = r.days;
  else if (r && r.freq === 'daily' && r.interval === 1) activeDays = [0, 1, 2, 3, 4, 5, 6];
  else if (r && r.freq === 'weekly' && (!r.days || !r.days.length) && fallbackWd != null) activeDays = [fallbackWd];
  const eqDays = (typeof recurrenceDaysEqual === 'function')
    ? recurrenceDaysEqual
    : ((a, b) => JSON.stringify(a || []) === JSON.stringify(b || []));
  const isWeekdays = !!(r && r.freq === 'weekly' && r.interval === 1 && eqDays(r.days, [0, 1, 2, 3, 4]));
  const isDaily = !!(r && r.freq === 'daily' && r.interval === 1);
  const isWeekly = !!(r && r.freq === 'weekly' && r.interval === 1 && (!r.days || r.days.length === 1));
  const isBiweekly = !!(r && r.freq === 'weekly' && r.interval === 2 && (!r.days || !r.days.length));
  const isMonthly = !!(r && r.freq === 'monthly' && r.interval === 1);
  const presets = [
    { lbl: 'Dias úteis', freq: 'weekly', iv: 1, days: '0,1,2,3,4', on: isWeekdays },
    { lbl: 'Todo dia', freq: 'daily', iv: 1, days: '', on: isDaily },
    { lbl: 'Semanal', freq: 'weekly', iv: 1, days: '', on: isWeekly },
    { lbl: 'Quinzenal', freq: 'weekly', iv: 2, days: '', on: isBiweekly },
    { lbl: 'Mensal', freq: 'monthly', iv: 1, days: '', on: isMonthly }
  ];
  const wdLetters = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
  const fullNames = (typeof DAYS_FULL !== 'undefined' && Array.isArray(DAYS_FULL))
    ? DAYS_FULL
    : ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

  if (mode === 'quickadd') {
    const qaPresets = [{ lbl: 'Não', freq: 'none', iv: 1, days: '', on: !r }, ...presets];
    return `<div class="qa-repeat-box" role="group" aria-label="Repetição da nova tarefa">
      <div class="repeat-presets" role="group" aria-label="Repetição rápida">
        ${qaPresets.map(p => `<button type="button" data-a="qaSetRepeat" data-freq="${p.freq}" data-interval="${p.iv}"${p.days ? ` data-days="${p.days}"` : ''} class="${p.on ? 'on' : ''}" aria-pressed="${p.on}">${p.lbl}</button>`).join('')}
      </div>
      <div class="repeat-weekdays" role="group" aria-label="Dias da semana">
        ${wdLetters.map((ltr, wd) => {
          const on = activeDays.includes(wd);
          return `<button type="button" class="repeat-day-btn${on ? ' on' : ''}" data-a="qaToggleRepeatDay" data-wd="${wd}" aria-pressed="${on}" aria-label="${esc(fullNames[wd])}" title="${esc(fullNames[wd])}">${ltr}</button>`;
        }).join('')}
      </div>
      <div class="repeat-preview">${r ? esc('Repete: ' + recurrenceLabel(r)) : 'Sem repetição'}</div>
    </div>`;
  }

  const openAdv = !!(r && (r.until || (r.interval > 1 && !(r.freq === 'weekly' && r.interval === 2 && (!r.days || !r.days.length)))));
  return `<div class="repeat-panel" data-repeat-task="${esc(taskId)}">
    <div class="repeat-presets" role="group" aria-label="Repetição rápida">
      ${presets.map(p => `<button type="button" data-a="setRepeat" data-id="${esc(taskId)}" data-freq="${p.freq}" data-interval="${p.iv}"${p.days ? ` data-days="${p.days}"` : ''} class="${p.on ? 'on' : ''}" aria-pressed="${p.on}">${p.lbl}</button>`).join('')}
    </div>
    <div class="repeat-weekdays" role="group" aria-label="Dias da semana">
      ${wdLetters.map((ltr, wd) => {
        const on = activeDays.includes(wd);
        return `<button type="button" class="repeat-day-btn${on ? ' on' : ''}" data-a="toggleRepeatDay" data-id="${esc(taskId)}" data-wd="${wd}" data-repeat-day="${wd}" aria-pressed="${on}" aria-label="${esc(fullNames[wd])}" title="${esc(fullNames[wd])}">${ltr}</button>`;
      }).join('')}
    </div>
    <div class="repeat-preview" data-repeat-preview>${r ? esc('Repete: ' + recurrenceLabel(r)) : 'Escolha um atalho ou marque os dias da semana'}</div>
    <details class="repeat-advanced"${openAdv ? ' open' : ''}>
      <summary>Personalizar intervalo ou data fim</summary>
      <div class="repeat-custom">
        <label class="repeat-field"><span>A cada</span><span class="repeat-inline"><input type="number" min="1" max="52" inputmode="numeric" value="${r ? r.interval : 1}" data-repeat-interval aria-label="Intervalo da repetição"> <select data-repeat-freq aria-label="Frequência da repetição">${selOptions([['daily', 'dia(s)'], ['weekly', 'semana(s)'], ['monthly', 'mês(es)']], r ? r.freq : 'weekly')}</select></span></label>
        <label class="repeat-field"><span>Até (opcional)</span><input type="date" value="${esc((r && r.until) || '')}" data-repeat-until aria-label="Repetir até"></label>
      </div>
    </details>
    <div class="repeat-actions">
      <button type="button" class="repeat-apply" data-a="applyRepeat" data-id="${esc(taskId)}">Aplicar</button>
      ${r ? `<button type="button" class="repeat-stop" data-a="stopRepeat" data-id="${esc(taskId)}">${ico('x')} Parar</button>` : ''}
    </div>
    <div class="repeat-hint">Agenda as próximas ocorrências automaticamente (sem copiar histórico nem XP).</div>
  </div>`;
}
function renderQuickAddRepeatUi() {
  const chip = document.getElementById('qaRepeatChip');
  const slot = document.getElementById('qaRepeatSlot');
  if (chip) {
    const label = quickAddRepeat && typeof recurrenceShort === 'function' ? recurrenceShort(quickAddRepeat) : '';
    chip.classList.toggle('on', !!quickAddRepeat);
    chip.setAttribute('aria-expanded', String(!!quickAddRepeatOpen));
    const span = chip.querySelector('span');
    if (span) span.textContent = label || 'Repetir';
  }
  if (slot) {
    const dayIdx = quickAddSheetDay != null ? +quickAddSheetDay : (typeof todayI === 'function' ? todayI() : null);
    slot.innerHTML = quickAddRepeatOpen ? repeatPickerHtml(quickAddRepeat, { mode: 'quickadd', taskDayIdx: dayIdx }) : '';
  }
}
/* Repetição com divulgação progressiva: vive dentro de "Mais ações" (desktop) e na Fila. */
function cardRepeatMenuHtml(t) {
  const r = (t && t.recurrence && typeof normRecurrence === 'function') ? normRecurrence(t.recurrence) : null;
  const tDateStr = (typeof taskDate === 'function') ? taskDate(t) : '';
  const taskDayIdx = (tDateStr && typeof isIsoDate === 'function' && isIsoDate(tDateStr))
    ? isoWeekdayOf(parseIsoLocal(tDateStr))
    : ((t && t.day != null && t.day !== '') ? +t.day : null);
  return `<details class="more-sub repeat-menu">
    <summary title="Repetição">${ico('repeat')} <span>${r ? 'Repetir · ' + esc(recurrenceShort(r)) : 'Repetir…'}</span></summary>
    ${repeatPickerHtml(r, { mode: 'task', taskId: t.id, taskDayIdx })}
  </details>`;
}

/* v205 — formulário de detalhes compartilhado entre Hoje, Fila e #taskSheet. */
function taskDetailsHtml(t) {
  const k = f => `tasks:${t.id}:${f}`;
  const linkedGoals = (typeof taskGoals === 'function') ? taskGoals(t.id) : [];
  return `<details data-eid="${t.id}" class="task-details-panel" ${openEdits.has(t.id)?'open':''}>
      <summary>Editar detalhes${linkedGoals.length ? ` <span class="det-goal-dot" title="${esc(linkedGoals.map(g => g.t).join(', '))}">${ico('target')} ${linkedGoals.length}</span>` : ''}</summary>
      <div class="task-details-body">
        <div class="task-det-grid task-det-grid--3">
          <label>Prioridade<select data-p="${esc(k('pr'))}">${selOptions(PR.map((x,i)=>[i,x]), t.pr)}</select></label>
          <label>Data<input type="date" data-testid="task-date" data-p="${esc(k('scheduled_date'))}" value="${esc((typeof taskDate==='function' ? taskDate(t) : '') || '')}" aria-label="Data da tarefa (vazio = Fila)"><span class="form-hint">vazio = Fila</span></label>
          <label>Prazo<input data-ptbr-date data-testid="task-due" data-p="${esc(k('due_ptbr'))}" inputmode="numeric" autocomplete="off" placeholder="dd/mm/aaaa" value="${esc((typeof fmtPtBrDate==='function') ? fmtPtBrDate(t.due||'') : fmtDate(t.due||''))}" aria-label="Prazo em dd/mm/aaaa"></label>
        </div>
        <div class="task-det-grid task-det-grid--3">
          <label>Estimativa (min)<input type="number" min="0" data-p="${esc(k('est'))}" value="${t.est||0}"></label>
          <label>Hora (compromisso)<input type="time" data-p="${esc(k('time'))}" value="${esc(t.time||'')}"></label>
          <label><span class="form-lbl" title="Energia e tipo de esforço; entra no score automático">Demanda</span><select data-p="${esc(k('type'))}">${selOptions([['','—'],...TASK_TYPES.map(x=>[x.id,taskTypeOption(x)])], t.type)}</select></label>
        </div>
        <div class="task-det-grid task-det-grid--3">
          <label>Área<select data-p="${esc(k('area'))}">${selOptions(taskAreaOptions(t), t.area)}</select></label>
          <label>Projeto<select data-p="${esc(k('proj'))}">${selOptions(taskProjectOptions(t), t.proj)}</select></label>
          <label>Seção<select data-p="${esc(k('section'))}">${selOptions([['','Auto'],['work','Trabalho'],['commitment','Compromisso'],['personal','Pessoal']], t.section||'')}</select></label>
        </div>
        <div class="task-det-group">
          <div class="form-lbl-row"><span class="form-lbl">Meta vinculada</span><span class="form-hint">concluir gera check-in com as horas</span></div>
          ${taskGoalPickerHtml(t)}
        </div>
        <div class="task-det-group">
          <div class="form-lbl">Habilidades</div>
          ${pillPicker(alive(S.skills).filter(s=>!s.archived), t.skills||[], 'skill', t.id)}
        </div>
        <div class="task-det-group">
          <div class="form-lbl-row"><span class="form-lbl" title="Contexto e filtros; não define a energia da tarefa">Labels</span><span class="form-hint">Demanda = energia · Labels = contexto</span></div>
          ${pillPicker(S.labels, t.labels||[], 'label', t.id)}
        </div>
        <details class="form-sub-details" data-eid="tcv_${t.id}" ${openEdits.has('tcv_' + t.id) ? 'open' : ''}>
          <summary>Título, descrição e cor${(t.desc || t.color) ? ' · preenchido' : ''}</summary>
          <div class="task-det-grid task-det-grid--1">
            <label>Título${inp(k('t'), t.t)}</label>
            <label>Descrição<textarea data-p="${esc(k('desc'))}" rows="2">${esc(t.desc||'')}</textarea></label>
            <label>Cor<div class="color-picker-row"><div class="color-dot ${!t.color?'selected':''}" style="background:transparent;border:1px dashed var(--bd)" data-a="setTaskColor" data-id="${t.id}" data-color="">⊘</div>${COLOR_PALETTE.map(p => `<div class="color-dot ${t.color===p.c?'selected':''}" style="background:${p.c}" title="${p.n}" data-a="setTaskColor" data-id="${t.id}" data-color="${p.c}"></div>`).join('')}</div></label>
          </div>
        </details>
      </div>
    </details>`;
}

function cardTask(t, score) {
  const skillObjs = (t.skills || []).map(id => S.skills.find(s => s.id === id)).filter(Boolean);
  const borderColor = themeColor(t.color || (skillObjs[0]?.color) || areaColor(t.area));
  const type = TASK_TYPES.find(x => x.id === t.type); const proj = S.projects.find(p => p.id === t.proj);
  const spent = liveTaskMinutes(t); const pctT = t.est ? Math.min(100, Math.round(spent / t.est * 100)) : 0;
  const subsTotal = activeSubs(t).length;
  const timerOnTask = !!(S.timer && S.timer.taskId === t.id);
  const timerPaused = timerOnTask && !!S.timer.paused;
  const isQuick = t.est && t.est <= 10;
  const labels = (t.labels||[]).map(lid => S.labels.find(l => l.id === lid)).filter(Boolean);
  const stuck = isStuck(t); const urgentStuck = isUrgentStuck(t); const over = isOverEstimate(t);
  const isSelected = selectedTaskId === t.id;
  const doneNow = isDone(t);
  const dueInfo = (typeof dueStatus === 'function') ? dueStatus(t) : null;
  const linkedGoals = (typeof taskGoals === 'function') ? taskGoals(t.id) : [];
  const subsCollapsedNow = subsTotal > 0 && subsCollapsed.has(t.id);
  const scoreTip = score != null ? scoreBreakdown(t, buildCtx()) : '';
  // v205: oculta pontuação crua (10000) da face do card; explicação permanece no hover da prioridade.
  const flagsHtml = `${stuck ? `<span class="postpone-badge ${urgentStuck?'urgent':'stuck'}">${ico('repeat')} ${t.postponedCount}x</span>` : ''}${over ? `<span class="parkinson-badge">${ico('timer')} 2×</span>` : ''}`;

  return `<div class="card ${doneNow?'done':''} ${t.next?'next-card-in':''} ${isSelected?'selected':''} ${timerOnTask?'timer-on':''}" style="--c:${borderColor}" data-card="${t.id}">
    <div class="row task-header" data-a="expandTask" data-id="${t.id}">
      <button class="chk" data-a="tog" data-id="${t.id}" data-testid="task-toggle" aria-label="${doneNow?'Reabrir tarefa':'Concluir tarefa'}" aria-pressed="${doneNow}" title="${doneNow?'Reabrir':'Concluir'}">${doneNow?'✓':''}</button>
      <div class="ti" data-a="expandTask" data-id="${t.id}" style="cursor:pointer;">
        <div class="tt">${type ? `<span class="type-icon ${type.id}" title="${esc(taskTypeOption(type))}" aria-hidden="true">${ico(TASK_TYPE_ICON[type.id] || 'flag')}</span>` : ''}<span class="tt-title-text">${esc(t.t)}</span><button type="button" class="tt-edit" data-a="editInline" data-kind="title" data-id="${t.id}" title="Editar título" aria-label="Editar título">${ico('edit')}</button>${isQuick ? `<span class="quick-ind">${ico('bolt')}</span>` : ''}${t.time ? `<span class="tag" style="color:var(--wr)">${ico('clock')} ${esc(t.time)}</span>` : ''}</div>
        ${t.desc ? `<div class="tdesc">${esc(t.desc)}</div>` : ''}
        <div class="meta"><span class="pr-wrap"${scoreTip ? ` title="${esc(scoreTip)}"` : ''}>${prMark(t.pr)}${PR[t.pr]}</span><span class="tag tag-area" style="--c:${areaColor(t.area)}">${esc(areaLabel(t.area))}</span>${flagsHtml ? `<span class="task-flags task-flags--inline">${flagsHtml}</span>` : ''}${skillObjs.map(s => `<span class="tag tag-skill" style="--c:${themeColor(s.color)}">${esc(s.n)}</span>`).join('')}${proj ? `<span class="tag">${esc(proj.n)}</span>` : ''}${linkedGoals.length ? `<span class="tag tag-goal" title="Meta vinculada: ${esc(linkedGoals.map(g => g.t).join(', '))}">${ico('target')} ${esc(linkedGoals[0].t)}${linkedGoals.length > 1 ? ' +' + (linkedGoals.length - 1) : ''}</span>` : ''}${dueInfo ? `<span class="tag due-badge due-${dueInfo.k}" data-testid="due-badge">${esc(dueInfo.label)}</span>` : ''}${!doneNow ? taskRecurrenceBadge(t) : ''}${t.next ? `<span class="tag" style="color:var(--ac)">${ico('star', 'ico--on')}</span>` : ''}${labels.slice(0,4).map(l => `<span class="label-pill" style="--lc:${themeColor(l.color)}">${esc(l.n)}</span>`).join('')}${labels.length>4 ? `<span class="label-pill">+${labels.length-4}</span>` : ''}</div>
      </div>
      <div class="tm" data-a="expandTask" data-id="${t.id}" style="cursor:pointer;">
        <div class="tm-time"><b data-live-spent="${t.id}">${fmtMin(spent)}</b><span class="tm-sep">/</span><button type="button" class="tm-est" data-a="editInline" data-kind="est" data-id="${t.id}" title="Editar tempo estimado" aria-label="Editar tempo estimado">${t.est ? fmtMin(t.est) : '—'}</button><button type="button" class="tm-chev" data-a="collapseCard" data-id="${t.id}" title="Recolher tarefa" aria-label="Recolher tarefa">${ico('chevron-up')}</button></div>
        <div class="mini"><div data-live-bar="${t.id}" style="width:${pctT}%;--bar-span:${pctT>0?(10000/pctT).toFixed(2):100}%"></div></div>
      </div>
    </div>

    <div class="card-toolbar">
      ${flagsHtml ? `<div class="task-flags">${flagsHtml}</div>` : ''}
      <div class="acts">
      <div class="timer-segmented-bar">
        <div class="act-group act-play">
          ${timerOnTask
            ? `<button data-a="toggleTimerPause" class="act-main" style="background:var(--bu)" title="${timerPaused?'Retomar timer':'Pausar timer'}" aria-label="${timerPaused?'Retomar timer':'Pausar timer'}">${ico(timerPaused?'play':'pause')}</button>`
            : `<button data-a="startTimer" data-id="${t.id}" class="act-main" ${S.timer?'disabled':''} title="Iniciar timer" aria-label="Iniciar timer">${ico('play')}</button>`}
          <button data-a="focusMode" data-id="${t.id}" class="act-icon" title="Modo foco" aria-label="Modo foco">${ico('focus')}</button>
        </div>
        <div class="time-stepper" role="group" aria-label="Ajustar tempo">
          <button data-a="log" data-id="${t.id}" data-m="-5" title="Menos 5 minutos">−5m</button>
          <button data-a="log" data-id="${t.id}" data-m="5" title="Mais 5 minutos">+5m</button>
        </div>
        <select class="postpone-sel" data-a="postpone" data-id="${t.id}" data-testid="task-postpone" aria-label="Adiar tarefa"><option value="">→ adiar</option><option value="1">amanhã</option><option value="7">+7d</option><option value="custom">data específica…</option><option value="queue">fila</option></select>
      </div>
      ${cardCopyMenuHtml(t, isoForWeekday(day, viewRefDate()))}
      <button data-a="setnext" data-id="${t.id}" title="Próxima tarefa" aria-label="Próxima tarefa">${ico('star', t.next ? 'ico--on' : '')}</button>
      <button data-a="del" data-id="${t.id}" class="act-del" data-testid="task-delete" title="Excluir tarefa" aria-label="Excluir tarefa">${ico('trash')}</button>
      <details class="act-menu task-more-menu">
        <summary title="Mais ações" aria-label="Mais ações">${ico('more')}</summary>
        <div class="act-menu-panel">
          <button data-a="moveUp" data-id="${t.id}" title="Subir">${ico('arrow-up')} Subir</button>
          <button data-a="moveDown" data-id="${t.id}" title="Descer">${ico('arrow-down')} Descer</button>
          ${doneNow ? `<button data-a="openWorkLog" data-id="${t.id}" title="Registrar/editar resumo do trabalho">${ico('edit')} Resumo</button>` : ''}
          ${timerOnTask ? `<button data-a="stopTimer" data-id="${t.id}" title="Parar timer">${ico('stop')} Parar timer</button>` : ''}
          ${subsCollapsedNow ? `<button data-a="openTaskDetails" data-id="${t.id}">${ico('edit')} Editar detalhes</button>` : ''}
          ${cardRepeatMenuHtml(t)}
        </div>
      </details>
      </div>
    </div>

    ${renderSubs(t)}

    ${subsCollapsedNow ? '' : `${taskDetailsHtml(t)}${aiContextDetailsHtml(t)}`}
  </div>`;
}

function projectOptionLabel(p) {
  return p && p.kind === 'course' ? p.n + ' · disciplina' : (p ? p.n : '');
}
/* v163 — tarefa só se associa a projeto ativo. Um vínculo já existente com
   projeto concluído/arquivado continua visível para não “perder” o valor. */
function taskProjectOptions(t) {
  const active = alive(S.projects).filter(p => !p.archived && !p.completedAt);
  const opts = [['', '—'], ...active.map(p => [p.id, projectOptionLabel(p)])];
  const cur = t && t.proj ? (S.projects || []).find(p => p.id === t.proj) : null;
  if (cur && !active.some(p => p.id === cur.id)) {
    const why = cur.deletedAt ? 'removido' : cur.completedAt ? 'concluído' : 'arquivado';
    opts.push([cur.id, projectOptionLabel(cur) + ' (' + why + ')']);
  }
  return opts;
}

function taskAreaOptions(t) {
  const active = getAreas();
  const activeIds = active.map(a => a.id);
  const opts = active.map(a => [a.id, a.n]);
  if (t.area && !activeIds.includes(t.area)) {
    const all = (S.areas||[]).find(a => a.id === t.area);
    opts.push([t.area, (all?.n || t.area) + ' (arquivada)']);
  }
  return opts;
}

function taskGoalPickerHtml(t) {
  const linked = (typeof taskGoals === 'function') ? taskGoals(t.id) : [];
  const linkedIds = new Set(linked.map(g => g.id));
  const avail = alive(S.goals || []).filter(g => g && g.status !== 'archived' && !linkedIds.has(g.id));
  const chips = linked.map(g => `<span class="tag tag-goal">${ico('target')} ${esc(g.t || '(Sem título)')}<button type="button" class="goal-chip-x" data-a="taskUnlinkGoal" data-id="${esc(t.id)}" data-gid="${esc(g.id)}" aria-label="Desvincular meta">×</button></span>`).join('');
  const sel = avail.length
    ? `<select data-task-goal-add="${esc(t.id)}" data-testid="task-goal-select" aria-label="Vincular tarefa a uma meta"><option value="">+ Associar a uma meta…</option>${avail.map(g => `<option value="${esc(g.id)}">${esc(g.t || '(Sem título)')}${g.status === 'done' ? ' (concluída)' : g.status === 'paused' ? ' (pausada)' : ''}</option>`).join('')}</select>`
    : (linked.length ? '' : '<span class="form-hint">Nenhuma meta ativa cadastrada.</span>');
  return `<div class="task-goal-picker">${chips ? `<div class="task-goal-chips">${chips}</div>` : ''}${sel}</div>`;
}

function renderSubs(t) {
  const SUBS_VISIBLE_LIMIT = 5;
  const runningSub = S.timer && S.timer.taskId === t.id ? S.timer.subId : null;
  const actives = activeSubs(t);
  const subsDone = actives.filter(s => s.d).length;
  const subsTotal = actives.length;
  const subPct = subsTotal ? Math.round(subsDone / subsTotal * 100) : 0;
  const collapsed = subsTotal > 0 && subsCollapsed.has(t.id);
  const showAll = subsShowAll.has(t.id) || subsTotal <= SUBS_VISIBLE_LIMIT;
  const visibleSubs = collapsed ? [] : (showAll ? actives : actives.slice(0, SUBS_VISIBLE_LIMIT));
  const hiddenCount = subsTotal - visibleSubs.length;
  const canHide = !collapsed && subsTotal > SUBS_VISIBLE_LIMIT && showAll;
  const rowsHtml = visibleSubs.map((s) => {
    const mins = subMinutes(t, s.id); const isRunning = runningSub === s.id;
    return `<div class="sub ${isRunning?'run':''}" data-subrow="${t.id}:${s.id}"><span class="sub-drag" draggable="true" data-dragsub="${t.id}:${s.id}" title="Arrastar para reordenar" aria-hidden="true">${ico('more','ico--drag')}</span><button class="chk s" data-a="stog" data-id="${t.id}" data-sub="${s.id}">${s.d?'✓':''}</button><span class="sub-txt ${s.d?'x':''}" contenteditable="true" data-subedit="${t.id}:${s.id}">${isRunning?`<span contenteditable="false" class="sub-run-ico">${ico('play')}</span> `:''}${esc(s.t)}</span><span class="sub-time">${mins?fmtMin(mins):''}</span>${isRunning ? `<button class="btn-sm run" data-a="toggleTimerPause" title="${S.timer && S.timer.paused ? 'Retomar subtarefa' : 'Pausar subtarefa'}" aria-label="${S.timer && S.timer.paused ? 'Retomar subtarefa' : 'Pausar subtarefa'}">${ico(S.timer && S.timer.paused ? 'play' : 'pause')}</button>` : `<button class="btn-sm" data-a="startSubTimer" data-id="${t.id}" data-sub="${s.id}" title="Iniciar subtarefa" aria-label="Iniciar subtarefa" ${S.timer?'disabled':''}>${ico('play')}</button>`}<button class="btn-sm" data-a="subUp" data-id="${t.id}" data-sub="${s.id}" title="Subir" aria-label="Subir">${ico('arrow-up')}</button><button class="btn-sm" data-a="subDown" data-id="${t.id}" data-sub="${s.id}" title="Descer" aria-label="Descer">${ico('arrow-down')}</button><button class="btn-sm sub-del" data-a="sdel" data-id="${t.id}" data-sub="${s.id}" title="Excluir subtarefa" aria-label="Excluir subtarefa">${ico('trash')}</button></div>`;
  }).join('');
  const addHtml = collapsed ? '' : `<div class="sub-add">
      <input data-a="sadd" data-id="${t.id}" placeholder="+ Adicionar subtarefa" aria-label="Adicionar subtarefa">
    </div>`;
  return `<div class="subs${collapsed ? ' subs--collapsed' : ''}">
    ${subsTotal ? `<div class="subs-head">
      <button type="button" class="subs-count subs-toggle" data-a="toggleSubs" data-id="${t.id}" aria-expanded="${!collapsed}" title="${collapsed ? 'Mostrar subtarefas' : 'Recolher subtarefas'}">
        <span>Fases (${subsDone}/${subsTotal} · ${subPct}%)</span>
        <span class="chev subs-chev" aria-hidden="true">${ico(collapsed ? 'chevron-down' : 'chevron-up')}</span>
      </button>
    </div>` : ''}
    ${rowsHtml}
    ${!collapsed && hiddenCount > 0 ? `<button class="subs-showall" data-a="showAllSubs" data-id="${t.id}">Ver todas as ${subsTotal} subtarefas</button>` : ''}
    ${canHide ? `<button class="subs-showall" data-a="hideAllSubs" data-id="${t.id}" title="Voltar a mostrar só as ${SUBS_VISIBLE_LIMIT} primeiras">Mostrar menos</button>` : ''}
    ${addHtml}
  </div>`;
}

/* v160 — ponte de contexto para uma IA externa. Fica recolhida no card
   completo; copia texto puro, sem enviar nada e sem API. */
function aiContextDetailsHtml(t) {
  return `<details class="ai-ctx">
    <summary>${ico('sparkle')} Conversar com IA</summary>
    <div class="ai-ctx-body">
      <div class="msg">Copie o contexto, peça uma nova tarefa na sua IA e cole o bloco de volta na barra de adicionar (Hoje ou Fila).</div>
      <button type="button" data-a="copyTaskForAI" data-id="${t.id}" style="width:100%">${ico('copy')} Copiar contexto + formato</button>
    </div>
  </details>`;
}

function viewQueue() {
  const queueAll = dayTasks(null);
  const queueTasks = queueAll.filter(t => !isDone(t));
  const queueDone = queueAll.filter(t => isDone(t));
  return `<div class="queue-inline-adder">${adder(null)}</div>
  <div class="queue-ai-bar">
    <button type="button" class="queue-ai-btn" data-a="copyAiPrompt" title="Copia um prompt pronto; troque o Tema: no seu AI">${ico('sparkle')} Prompt IA</button>
    <button type="button" class="queue-ai-btn" data-a="openAiPaste" data-d="" title="Colar bloco gerado por IA">${ico('paste')} Colar da IA</button>
  </div>
  ${taskClipBarHtml('')}
  <div id="queueList">
    ${queueTasks.length ? queueTasks.map(t => cardQueue(t)).join('') : '<div class="msg">Fila vazia.</div>'}
  </div>
  ${queueDone.length ? `<details class="queue-done"><summary>Concluídas na Fila (${queueDone.length})</summary>${queueDone.map(t => cardQueue(t)).join('')}</details>` : ''}`;
}

function cardQueue(t) {
  const isExpanded = expandedTasks.has(t.id);
  const isSelected = selectedTaskId === t.id;
  const k = f => `tasks:${t.id}:${f}`;
  const skillObjs = (t.skills || []).map(id => S.skills.find(s => s.id === id) || S.skills.find(s => s.n === id)).filter(Boolean);
  const labelObjs = (t.labels || []).map(id => S.labels.find(l => l.id === id) || S.labels.find(l => l.n === id)).filter(Boolean);
  const borderColor = themeColor(t.color || (skillObjs[0]?.color) || areaColor(t.area));
  const _as = activeSubs(t); const subsTotal = _as.length; const subsDone = _as.filter(s => s.d).length;

  let html = `<div class="card ${isExpanded?'':'compact'} queue-card ${isSelected?'selected':''}" style="--c:${borderColor}" data-card="${t.id}" data-a="toggleQueueCard" data-id="${t.id}">
    <div class="row" style="cursor:pointer;flex:1;min-width:0">
      <button class="chk" data-a="tog" data-id="${t.id}" aria-label="${isDone(t)?'Reabrir tarefa':'Concluir tarefa'}">${isDone(t)?'✓':''}</button>
      <div class="ti" style="min-width:0">
        <div class="tt">${esc(t.t)}</div>
        <div class="meta">
          ${prMark(t.pr)}
          ${t.time ? `<span class="tag" style="color:var(--wr)">${ico('clock')} ${esc(t.time)}</span>` : ''}
          ${t.est ? `<span class="tag">${ico('timer')} ${fmtMin(t.est)}</span>` : ''}
          ${!isDone(t) ? taskRecurrenceBadge(t) : ''}
          ${subsTotal ? `<span class="tag queue-subcount">${subsDone}/${subsTotal} sub</span>` : ''}
          ${skillObjs.map(s => `<span class="tag tag-skill" style="--c:${themeColor(s.color)}">${esc(s.n)}</span>`).join('')}
          ${labelObjs.slice(0,4).map(l => `<span class="label-pill" style="--lc:${themeColor(l.color)}">${esc(l.n)}</span>`).join('')}${labelObjs.length>4 ? `<span class="label-pill">+${labelObjs.length-4}</span>` : ''}
        </div>
      </div>
      <span class="chev" style="flex:none;margin-left:auto">${ico(isExpanded ? 'chevron-up' : 'chevron-down')}</span>
    </div>`;

  if (isExpanded) {
    html += `<div class="queue-body" style="margin-top:12px;border-top:1px solid var(--bd);padding-top:12px">
      <div class="queue-schedule">
        <span class="queue-schedule-label">Agendar para:</span>
        <div class="queue-days">
          ${DAYS.map((d,i) => `<button data-a="moveToDay" data-id="${t.id}" data-i="${i}" title="Agendar para ${DAYS_FULL[i]}">${d}</button>`).join('')}
          <button data-a="cp" data-id="${t.id}" data-i="q" class="queue-dup" title="Duplicar na Fila">${ico('copy')} Duplicar</button>
        </div>
        <div class="queue-copy">
          <button type="button" data-a="copyTask" data-id="${t.id}" title="Copiar tarefa (Ctrl+C)">${ico('copy')} Copiar tarefa</button>
          <button type="button" data-a="pasteTask" data-d="" ${(typeof getTaskClip === 'function' && getTaskClip()) ? '' : 'disabled'} title="Colar tarefa copiada na Fila">${ico('paste')} Colar na Fila</button>
        </div>
        ${cardRepeatMenuHtml(t)}
      </div>

      <textarea data-p="${esc(k('desc'))}" placeholder="Descrição e notas da tarefa..." rows="2" style="margin-bottom:8px">${esc(t.desc||'')}</textarea>
      ${renderSubs(t)}

      <div class="acts" style="margin-top:14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <div class="queue-order" aria-label="Reordenar na Fila">
          <button data-a="moveUp" data-id="${t.id}" title="Subir na Fila" aria-label="Subir na Fila">${ico('arrow-up')}</button>
          <button data-a="moveDown" data-id="${t.id}" title="Descer na Fila" aria-label="Descer na Fila">${ico('arrow-down')}</button>
        </div>
        <button data-a="del" data-id="${t.id}" style="margin-left:auto;background:transparent;border:1px solid var(--bd)">${ico('trash')} Excluir</button>
      </div>

      ${taskDetailsHtml(t)}
      ${aiContextDetailsHtml(t)}
    </div>`;
  }
  html += `</div>`;
  return html;
}

/* v121 — rascunhos de formulários de criação (Vagas/Rede/Metas) sobrevivem a re-render.
   v199 — rascunhos `goal:*` também são espelhados em localStorage para não perder nada ao recarregar. */
const FORM_DRAFT_KEY = 'atelier_form_drafts_v1';
const GOAL_DRAFT_LS = 'atelier_goal_draft';
let _formDrafts = null;
function _syncGoalDraftLS(d) {
  try {
    if (typeof localStorage === 'undefined') return;
    const out = {}; let any = false;
    Object.keys(d).forEach(k => { if (k.indexOf('goal:') === 0 && d[k] !== '') { out[k] = d[k]; any = true; } });
    // Preserva escolha explícita de string vazia (ex.: Ano alvo = "Sem ano").
    if (Object.prototype.hasOwnProperty.call(d, 'goal:year') && d['goal:year'] === '') { out['goal:year'] = ''; any = true; }
    if (any) localStorage.setItem(GOAL_DRAFT_LS, JSON.stringify(out));
    else localStorage.removeItem(GOAL_DRAFT_LS);
  } catch (e) {}
}
function formDrafts() {
  if (_formDrafts) return _formDrafts;
  let base = {};
  try { base = JSON.parse(sessionStorage.getItem(FORM_DRAFT_KEY) || '{}') || {}; }
  catch (e) { base = {}; }
  try {
    if (typeof localStorage !== 'undefined') {
      const g = JSON.parse(localStorage.getItem(GOAL_DRAFT_LS) || '{}') || {};
      Object.keys(g).forEach(k => {
        if (!Object.prototype.hasOwnProperty.call(base, k)) base[k] = g[k];
      });
    }
  } catch (e) {}
  _formDrafts = base;
  return _formDrafts;
}
function draftHas(key) { return Object.prototype.hasOwnProperty.call(formDrafts(), key); }
function draftGet(key) { const v = formDrafts()[key]; return v == null ? '' : String(v); }
function draftSet(key, value) {
  const d = formDrafts(); d[key] = String(value == null ? '' : value);
  try { sessionStorage.setItem(FORM_DRAFT_KEY, JSON.stringify(d)); } catch (e) {}
  if (String(key).indexOf('goal:') === 0) _syncGoalDraftLS(d);
}
function draftClear(prefix) {
  const d = formDrafts(); Object.keys(d).forEach(k => { if (k.indexOf(prefix) === 0) delete d[k]; });
  try { sessionStorage.setItem(FORM_DRAFT_KEY, JSON.stringify(d)); } catch (e) {}
  if (prefix === 'goal' || String(prefix).indexOf('goal:') === 0) _syncGoalDraftLS(d);
}
if (typeof document !== 'undefined' && document.addEventListener) {
  const absorb = ev => {
    const el = ev.target;
    const key = el && el.dataset && el.dataset.draft;
    if (key) draftSet(key, el.value);
  };
  document.addEventListener('input', absorb, true);
  document.addEventListener('change', absorb, true);
}
try { window.__atelierDraftSet = draftSet; window.__atelierDraftClear = draftClear; } catch (e) {}

function viewJobs() {
  const all = alive(S.applications);
  const today = iso(new Date());
  if (!jobFilter.view) jobFilter.view = (jobFilter.stage === 'ghosted') ? 'ghosted' : (jobFilter.stage === 'all' ? 'all' : 'active');
  if (!jobFilter.ghostSub) jobFilter.ghostSub = 'all';
  let filtered = all;
  if (jobFilter.view === 'due') filtered = filtered.filter(a => isJobFollowUpDue(a, false, today));
  else if (jobFilter.view === 'active') filtered = filtered.filter(a => !isJobTerminal(a));
  else if (jobFilter.view === 'fu0') filtered = filtered.filter(a => !isJobTerminal(a) && a.stage !== 'prospect' && jobCycleFollowUps(a) === 0);
  else if (jobFilter.view === 'fu1') filtered = filtered.filter(a => !isJobTerminal(a) && a.stage !== 'prospect' && jobCycleFollowUps(a) === 1);
  else if (jobFilter.view === 'ghosted') {
    filtered = filtered.filter(a => a.stage === 'ghosted');
    if (jobFilter.ghostSub === 'cold') filtered = filtered.filter(a => !hasJobResponded(a));
    else if (jobFilter.ghostSub === 'after_reply') filtered = filtered.filter(a => hasJobResponded(a));
  }
  if (jobFilter.stage && jobFilter.stage !== 'active' && jobFilter.stage !== 'all' && !(jobFilter.view === 'ghosted' && jobFilter.stage === 'ghosted')) {
    filtered = filtered.filter(a => a.stage === jobFilter.stage);
  }
  if (jobFilter.area) filtered = filtered.filter(a => a.area === jobFilter.area);
  if (jobFilter.priority === 'high') filtered = filtered.filter(a => +a.priority === 0);
  if (jobFilter.platform) filtered = filtered.filter(a => a.platform === jobFilter.platform);
  if (jobFilter.text) {
    const q = jobFilter.text.toLowerCase();
    filtered = filtered.filter(a => (a.client||'').toLowerCase().includes(q) || (a.role||'').toLowerCase().includes(q) || (a.contactName||'').toLowerCase().includes(q) || (a.contactInfo||'').toLowerCase().includes(q));
  }
  const items = filtered.map(a => ({a, score: jobScore(a)})).sort((x, y) => {
    if (jobFilter.view === 'due') {
      const da = x.a.nextFollowUp || '9999', db = y.a.nextFollowUp || '9999';
      if (da !== db) return da.localeCompare(db);
      return y.score - x.score;
    }
    if (jobFilter.view === 'ghosted') {
      const ta = +(x.a.lastInteractionAt || x.a.updatedAt || 0);
      const tb = +(y.a.lastInteractionAt || y.a.updatedAt || 0);
      if (ta !== tb) return tb - ta;
      return y.score - x.score;
    }
    const xa = isJobTerminal(x.a), ya = isJobTerminal(y.a);
    if (xa !== ya) return xa ? 1 : -1;
    return y.score - x.score;
  });
  const stats = jobStats();
  const dueCount = stats.followUpDue;
  const overdue = stats.followUpOverdue;
  const jobDraft = k => draftGet('job:' + k);
  const jobDraftEsc = k => esc(jobDraft(k));
  const jAreas = jobAreaOptions(jobDraft('jArea'));
  const jSubs = jobSubareaOptions(jobDraft('jSubarea'));
  const jPlatforms = jobPlatformFilterOptions();
  // v135 — filtros retráteis no mobile; no desktop a barra fica sempre visível.
  const hasSecondaryFilter = (jobFilter.stage !== 'active' && !(jobFilter.view === 'ghosted' && jobFilter.stage === 'ghosted') && !(jobFilter.view === 'all' && jobFilter.stage === 'all')) || jobFilter.priority !== 'all' || !!jobFilter.platform || !!jobFilter.area || !!jobFilter.text;
  const jobFilterCount = ((jobFilter.stage !== 'active' && !(jobFilter.view === 'ghosted' && jobFilter.stage === 'ghosted') && !(jobFilter.view === 'all' && jobFilter.stage === 'all')) ? 1 : 0) + (jobFilter.priority !== 'all' ? 1 : 0) + (jobFilter.platform ? 1 : 0) + (jobFilter.area ? 1 : 0) + (jobFilter.text ? 1 : 0);
  const jobFiltersToggle = `<button class="filter-toggle${showJobFilters ? ' on' : ''}" data-a="toggleJobFilters" aria-expanded="${showJobFilters}" aria-controls="jobFilters">${ico('search')} Filtros${jobFilterCount ? ` <span class="filter-count">${jobFilterCount}</span>` : ''}</button>`;
  // v202 — barra de recortes rápidos de follow-up com contadores ao vivo.
  const viewTabs = [
    ['due', 'Follow-up agora', dueCount, dueCount > 0 ? ' is-alert' : ''],
    ['active', 'Ativas', stats.active.length, ''],
    ['fu0', '0 follow-ups', stats.followUp0, ''],
    ['fu1', '1 follow-up', stats.followUp1, ''],
    ['ghosted', '2 FU · Sem resposta', stats.ghostedAll, ''],
    ['all', 'Todas', all.length, '']
  ];
  const viewBarHtml = `<div class="job-view-bar" role="tablist" aria-label="Recorte de follow-up">${viewTabs.map(([v, label, cnt, cls]) => `<button type="button" role="tab" aria-selected="${jobFilter.view === v}" class="job-vchip${jobFilter.view === v ? ' on' : ''}${cls}" data-a="jobView" data-v="${v}">${label} <span class="count">${cnt}</span></button>`).join('')}</div>`;
  const ghostSubHtml = (jobFilter.view === 'ghosted' || jobFilter.stage === 'ghosted')
    ? `<div class="job-ghost-sub" role="group" aria-label="Origem em Sem resposta">${[['all','Todas',stats.ghostedAll],['cold','Nunca respondeu',stats.ghostedCold],['after_reply','Pós-conversa',stats.ghostedAfterReply]].map(([v, l, cnt]) => `<button type="button" class="job-gchip${jobFilter.ghostSub === v ? ' on' : ''}" data-a="jobGhostSub" data-v="${v}" aria-pressed="${jobFilter.ghostSub === v}">${l} <span class="count">${cnt}</span></button>`).join('')}</div>`
    : '';
  const dueBannerHtml = (dueCount > 0 && jobFilter.view !== 'due')
    ? `<div class="job-due-banner" role="status"><span><b>${dueCount}</b> follow-up${dueCount > 1 ? 's' : ''} pendente${dueCount > 1 ? 's' : ''}${overdue ? ` (${overdue} vencido${overdue > 1 ? 's' : ''})` : ''}</span><button type="button" data-a="jobView" data-v="due">Abrir fila →</button></div>`
    : '';
  const rrSub = stats.applied.length
    ? `${stats.responded.length}/${stats.applied.length}${stats.ghostedAfterReply ? ` · ${stats.ghostedAfterReply} pós-conv.` : ''}`
    : 'sem envios';
  const rrTitle = 'Clientes que responderam e sumiram depois continuam contados como respondidos. Rejeições também contam como resposta.';
  // v136 — prévia do lote (some ao adicionar). Só exibe; quem adiciona re-analisa.
  const bulkRows = jobBulkPreview || [];
  const bulkAddable = bulkRows.filter(r => r.job && !r.dupe && !r.error).length;
  const bulkPreviewHtml = jobBulkPreview ? `<div class="job-bulk-preview">${bulkRows.map(r => `<div class="jb-row${r.error ? ' err' : r.dupe ? ' dupe' : ''}"><span class="jb-ico" aria-hidden="true">${r.error ? '✕' : r.dupe ? '=' : '✓'}</span><span class="jb-txt"><b>${esc(r.job ? r.job.client : '—')}</b>${r.job && r.job.role ? ' · ' + esc(r.job.role) : ''}</span><span class="jb-meta">${[r.job && r.job.platform ? esc(r.job.platform) : '', r.job && r.job.url ? 'link' : '', r.job && r.job.ticket ? fmtBRL(r.job.ticket) : '', r.error ? esc(r.error) : (r.dupe ? 'já existe' : '')].filter(Boolean).join(' · ')}</span></div>`).join('')}</div>` : '';
  const listHeading = ({due:'Fila de follow-up', active:'Vagas ativas', fu0:'Aguardando 1º follow-up', fu1:'Aguardando 2º follow-up', ghosted:'Sem resposta', all:'Todas as vagas'})[jobFilter.view] || 'Vagas';
  const emptyMsg = jobFilter.view === 'due'
    ? 'Nenhum follow-up pendente agora.'
    : (jobFilter.view === 'fu1' ? 'Nenhuma vaga com 1 follow-up feito.' : (jobFilter.view === 'ghosted' ? 'Nenhuma vaga em Sem resposta neste recorte.' : 'Nenhuma vaga.'));
  return `<datalist id="jobPlatforms">${jPlatforms.map(p => `<option value="${esc(p)}">`).join('')}</datalist><datalist id="jobSubareas">${jSubs.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
    <div class="job-kpis"><div class="kpi"><div class="kpi-label">Ativas</div><div class="kpi-value">${stats.active.length}</div><div class="kpi-sub">${dueCount?`<span class="late">${dueCount} follow-up${dueCount>1?'s':''} agora</span>`:'em dia'}</div></div><div class="kpi" title="${rrTitle}"><div class="kpi-label">Taxa resp.</div><div class="kpi-value">${stats.applied.length?Math.round(stats.responseRate*100)+'%':'—'}</div><div class="kpi-sub">${rrSub}</div></div><div class="kpi"><div class="kpi-label">Pipeline</div><div class="kpi-value" style="font-size:16px">${fmtBRL(stats.pipelineValue)}</div><div class="kpi-sub">ponderado</div></div><div class="kpi"><div class="kpi-label">1ª resp.</div><div class="kpi-value">${stats.medianTime?stats.medianTime.toFixed(0)+'d':'—'}</div><div class="kpi-sub">mediana</div></div></div>
    <div class="job-kpis-mobile"><div class="kpi job-kpi-mobile job-stats"><div class="js"><span class="js-k">Ativas</span><b>${stats.active.length}</b>${overdue?`<i class="late">${overdue} venc.</i>`:(dueCount?`<i class="soon">${dueCount} hoje</i>`:'<i>em dia</i>')}</div><div class="js" title="${rrTitle}"><span class="js-k">Resposta</span><b>${stats.applied.length?Math.round(stats.responseRate*100)+'%':'—'}</b><i>${stats.responded.length}/${stats.applied.length}</i></div><div class="js"><span class="js-k">Pipeline</span><b>${fmtBRL(stats.pipelineValue)}</b></div><div class="js"><span class="js-k">1ª resp.</span><b>${stats.medianTime?stats.medianTime.toFixed(0)+'d':'—'}</b></div></div></div>
    <div class="add job-add"><input id="qaJob" placeholder="Cliente - Vaga | cole o link" aria-label="Nova vaga em uma linha"><button data-a="qaJob" aria-label="Adicionar vaga" title="Adicionar vaga">${ico('plus')}</button></div>
    ${viewBarHtml}
    ${ghostSubHtml}
    <div class="job-controls">
      ${jobFiltersToggle}
      <details class="job-tools-menu" data-eid="jobTools" ${openEdits.has('jobTools') ? 'open' : ''}>
        <summary>${ico('sliders')} Mais</summary>
        <div class="job-tools-panel">
          <details class="job-bulk" data-eid="jobBulk" ${openEdits.has('jobBulk') ? 'open' : ''}><summary>${ico('plus')} Colar várias</summary>
            <div class="job-bulk-body">
              <div class="msg" style="margin:0 0 6px">Uma vaga por linha — <code>Cliente - Vaga | link +estágio @plataforma #área ~ticket</code></div>
              <textarea id="jobBulkText" rows="3" data-draft="job:bulk" placeholder="Estúdio Aurora - Editor de vídeo | https://vaga.com/123 +aplicada @linkedin #motion ~3500">${esc(draftGet('job:bulk'))}</textarea>
              <div class="acts" style="margin-top:6px"><button data-a="jobBulkAnalyze">Analisar</button><button data-a="jobBulkAdd" ${bulkAddable ? '' : 'disabled'} data-n="${bulkAddable}">Adicionar${bulkAddable ? ' ' + bulkAddable : ''}</button></div>
              ${bulkPreviewHtml}
            </div>
          </details>
          <details class="job-more" data-eid="jobAdd" ${openEdits.has('jobAdd')?'open':''}><summary>+ detalhes</summary><div class="form"><label>Cliente<input id="jClient" data-draft="job:jClient" value="${jobDraftEsc('jClient')}"></label><label>Vaga<input id="jRole" data-draft="job:jRole" value="${jobDraftEsc('jRole')}"></label><label class="full">Link<input id="jUrl" data-draft="job:jUrl" value="${jobDraftEsc('jUrl')}"></label><label>Plataforma<input id="jPlatform" list="jobPlatforms" data-draft="job:jPlatform" value="${jobDraftEsc('jPlatform')}"></label><label>Área<select id="jArea" data-draft="job:jArea"><option value="">—</option>${jAreas.map(a=>`<option ${jobDraft('jArea')===a?'selected':''}>${esc(a)}</option>`).join('')}</select></label><label>Subárea<input id="jSubarea" list="jobSubareas" data-draft="job:jSubarea" value="${jobDraftEsc('jSubarea')}"></label><label>Ticket<input id="jTicket" type="number" data-draft="job:jTicket" value="${jobDraftEsc('jTicket')}"></label><label>Prioridade<select id="jPriority" data-draft="job:jPriority">${PR.map((x,i)=>`<option value="${i}" ${String(i)===(jobDraft('jPriority')||'1')?'selected':''}>${x}</option>`).join('')}</select></label><label>Contato<input id="jContact" data-draft="job:jContact" value="${jobDraftEsc('jContact')}"></label><label>Email/handle<input id="jContactInfo" data-draft="job:jContactInfo" value="${jobDraftEsc('jContactInfo')}"></label><label class="full">Notas<textarea id="jNotes" rows="2" data-draft="job:jNotes">${jobDraftEsc('jNotes')}</textarea></label></div><button data-a="jobAddFull" style="margin-top:8px">Adicionar</button></details>
          <details class="job-taxonomy job-more" data-eid="jobTaxonomy" ${openEdits.has('jobTaxonomy')?'open':''}><summary>Áreas e subáreas</summary>
            <div class="job-tax"><div class="job-tax-head"><b>Áreas</b><span>${jobAreas().length} opç${jobAreas().length===1?'ão':'ões'}</span></div>
              <div class="job-tax-pills">${jobAreas().map(a => `<span class="tag">${esc(a)}<button data-a="jobAreaDel" data-v="${esc(a)}" title="Remover área" aria-label="Remover área ${esc(a)}">${ico('x')}</button></span>`).join('') || '<span class="job-tax-empty">Nenhuma área.</span>'}</div>
              <div class="add"><input id="jobAreaNew" placeholder="Nova área"><button data-a="jobAreaAdd" aria-label="Adicionar área" title="Adicionar área">${ico('plus')}</button></div>
            </div>
            <div class="job-tax"><div class="job-tax-head"><b>Subáreas</b><span>${jobSubareas().length} opç${jobSubareas().length===1?'ão':'ões'}</span></div>
              <div class="job-tax-pills">${jobSubareas().map(a => `<span class="tag">${esc(a)}<button data-a="jobSubareaDel" data-v="${esc(a)}" title="Remover subárea" aria-label="Remover subárea ${esc(a)}">${ico('x')}</button></span>`).join('') || '<span class="job-tax-empty">Nenhuma subárea.</span>'}</div>
              <div class="add"><input id="jobSubareaNew" placeholder="Nova subárea"><button data-a="jobSubareaAdd" aria-label="Adicionar subárea" title="Adicionar subárea">${ico('plus')}</button></div>
            </div>
            <div class="job-tax"><div class="job-tax-head"><b>Plataformas</b><span>${jobPlatforms().length} opç${jobPlatforms().length===1?'ão':'ões'}</span></div>
              <div class="job-tax-pills">${jobPlatforms().map(a => `<span class="tag">${esc(a)}<button data-a="jobPlatformDel" data-v="${esc(a)}" title="Remover plataforma" aria-label="Remover plataforma ${esc(a)}">${ico('x')}</button></span>`).join('') || '<span class="job-tax-empty">Nenhuma plataforma.</span>'}</div>
              <div class="add"><input id="jobPlatformNew" placeholder="Nova plataforma"><button data-a="jobPlatformAdd" aria-label="Adicionar plataforma" title="Adicionar plataforma">${ico('plus')}</button></div>
            </div>
          </details>
          <div class="job-tools-io">
            <button type="button" data-a="jobImportJson" title="Importar vagas de um arquivo JSON">Importar JSON</button>
            <button type="button" data-a="jobExportJson" title="Exportar vagas em JSON">Exportar JSON</button>
          </div>
          <input type="file" id="jobImportFile" accept=".json,application/json" hidden>
        </div>
      </details>
    </div>
    <div class="job-filters${showJobFilters ? ' open' : ''}" id="jobFilters">
    <div class="filter-bar job-filter-bar"><span class="filter-ico" aria-hidden="true">${ico('search')}</span><input id="jobSearch" placeholder="Buscar cliente, vaga ou contato…" value="${esc(jobFilter.text)}"><select id="jobFilterStage"><option value="active" ${jobFilter.stage==='active'?'selected':''}>Ativas</option><option value="all" ${jobFilter.stage==='all'?'selected':''}>Todas</option>${JOB_STAGES.map(s => `<option value="${s.id}" ${jobFilter.stage===s.id?'selected':''}>${s.n}</option>`).join('')}</select><select id="jobFilterPriority"><option value="all" ${jobFilter.priority!=='high'?'selected':''}>Prioridade</option><option value="high" ${jobFilter.priority==='high'?'selected':''}>Alta</option></select><select id="jobFilterPlatform"><option value="">Plataforma</option>${jobPlatformFilterOptions().map(p => `<option value="${esc(p)}" ${jobFilter.platform===p?'selected':''}>${esc(p)}</option>`).join('')}</select><select id="jobFilterArea"><option value="">Área</option>${jobAreaFilterOptions().map(a => `<option value="${esc(a)}" ${jobFilter.area===a?'selected':''}>${esc(a)}</option>`).join('')}</select>${hasSecondaryFilter ? `<button type="button" class="btn-sm job-clear-filters" data-a="jobClearFilters">Limpar</button>` : ''}</div>
    </div>
    <div id="jobList">${items.length ? items.map(({a}) => cardJob(a)).join('') : `<div class="msg">${emptyMsg}</div>`}</div>`;
}
function jobEditFormHtml(app) {
  const k = f => `applications:${app.id}:${f}`;
  return `<div class="form"><label>Cliente<input data-p="${esc(k('client'))}" value="${esc(app.client)}"></label><label>Vaga<input data-p="${esc(k('role'))}" value="${esc(app.role)}"></label><label class="full">Link<input data-p="${esc(k('url'))}" value="${esc(app.url||'')}"></label><label>Contato<input data-p="${esc(k('contactName'))}" value="${esc(app.contactName||'')}"></label><label>Email/handle<input data-p="${esc(k('contactInfo'))}" value="${esc(app.contactInfo||'')}"></label><label>Plataforma<input data-p="${esc(k('platform'))}" list="jobPlatforms" value="${esc(app.platform||'')}"></label><label>Área<select data-p="${esc(k('area'))}"><option value="">—</option>${jobAreaOptions(app.area).map(a => `<option value="${esc(a)}" ${app.area===a?'selected':''}>${esc(a)}</option>`).join('')}</select></label><label>Subárea<input data-p="${esc(k('subarea'))}" list="jobSubareas" value="${esc(app.subarea||'')}"></label><label>Ticket<input type="number" data-p="${esc(k('ticket'))}" value="${app.ticket||0}"></label><label>Prioridade<select data-p="${esc(k('priority'))}">${selOptions(PR.map((x,i)=>[i,x]), app.priority)}</select></label><label>Follow-up<input type="date" data-p="${esc(k('nextFollowUp'))}" value="${esc(app.nextFollowUp||'')}"></label><label>Último contato<input type="date" data-p="${esc(k('lastContact'))}" value="${esc(app.lastContact||'')}"></label><label>Follow-ups feitos<input type="number" min="0" step="1" data-p="${esc(k('followUpsDone'))}" value="${esc(app.followUpsDone ?? '')}" placeholder="auto"></label><label class="full">Notas<textarea data-p="${esc(k('notes'))}" rows="2">${esc(app.notes||'')}</textarea></label></div>`;
}
function cardJob(app) {
  const stage = jobStage(app); const terminal = isJobTerminal(app); const days = daysInJobStage(app); const score = jobScore(app);
  const linkedTask = app.linkedTaskId ? T(app.linkedTaskId) : null; const timeInvested = linkedTask ? taskMinutes(linkedTask) : 0;
  const proj = app.projectId ? S.projects.find(p => p.id === app.projectId) : null;
  const today = iso(new Date());
  const cycleDone = jobCycleFollowUps(app);
  const fuState = jobFollowUpState(app, today);
  const silentDays = jobDaysSinceLastTouch(app);
  const respondedBefore = isJobGhostedAfterReply(app);
  const lastResp = respondedBefore ? jobLastResponseStage(app) : null;
  const dotsHtml = [0, 1].map(i => `<span class="job-dot${i < cycleDone ? ' filled' : ''}${cycleDone >= JOB_FOLLOWUP_MAX ? ' max' : ''}" aria-hidden="true"></span>`).join('');
  const cadenceBadge = (app.stage !== 'prospect' && (cycleDone > 0 || !terminal))
    ? `<span class="job-cadence${cycleDone >= JOB_FOLLOWUP_MAX ? ' is-max' : ''}" title="${cycleDone} de ${JOB_FOLLOWUP_MAX} follow-ups neste ciclo">${dotsHtml}<span>${cycleDone}/${JOB_FOLLOWUP_MAX} FU</span></span>`
    : '';
  let fuBadge = '';
  if (!terminal && app.stage !== 'prospect' && app.nextFollowUp && cycleDone < JOB_FOLLOWUP_MAX) {
    if (app.nextFollowUp < today) fuBadge = `<span class="badge late">Venceu há ${daysBetween(app.nextFollowUp, today)}d</span>`;
    else if (app.nextFollowUp === today) fuBadge = '<span class="badge soon">Follow-up hoje</span>';
    else fuBadge = `<span class="badge">Em ${daysBetween(today, app.nextFollowUp)}d</span>`;
  }
  const provenanceBadge = app.stage === 'ghosted'
    ? (respondedBefore
      ? `<span class="job-provenance job-provenance--replied" title="Esta vaga continua contada como respondida na Taxa de resposta">Respondeu antes${lastResp ? ' · ' + esc(lastResp.n) : ''}</span>`
      : `<span class="job-provenance job-provenance--cold">Nunca respondeu</span>`)
    : '';
  const silentBadge = (app.lastContact && silentDays > 0 && !terminal)
    ? `<span class="job-silent">silêncio há ${silentDays}d</span>`
    : (app.lastContact === today && !terminal ? '<span class="job-silent is-today">contato hoje</span>' : '');
  const prospectCta = (app.stage === 'prospect') ? `<div class="prospect-cta"><span style="font-size:12px;color:var(--mu)">Ainda não apliquei.</span><button data-a="jobApply" data-id="${app.id}" title="Marcar como aplicada sem abrir o link">${ico('check')} Apliquei</button></div>` : '';
  const projectBadge = proj ? `<span class="tag" style="color:var(--ok);cursor:pointer" data-a="gotoProject" data-id="${proj.id}">${ico('chevron-down','ico--next')} ${esc(proj.n)}</span>` : '';
  const canConvert = !terminal && (app.stage === 'offer' || app.stage === 'accepted') && !app.projectId;
  const canDoFu = !terminal && app.stage !== 'prospect' && cycleDone < JOB_FOLLOWUP_MAX;
  const nextFuLabel = cycleDone === 0 ? '1º follow-up' : '2º follow-up';
  const mobilePrimary = app.stage === 'prospect'
    ? (app.url
      ? `<button type="button" class="primary" data-a="jobOpenApply" data-id="${app.id}">Abrir e aplicar ↗</button>`
      : `<button type="button" class="primary" data-a="jobApply" data-id="${app.id}">${ico('check')} Apliquei</button>`)
    : (app.stage === 'ghosted'
      ? `<button type="button" class="primary" data-a="jobOpenFu" data-id="${app.id}" data-mode="responded">Respondeu / Reabrir</button>`
      : (terminal
        ? `<button type="button" data-a="jobOpenFu" data-id="${app.id}">Reabrir / Ações</button>`
        : (canDoFu
          ? `<button type="button" class="primary" data-a="jobOpenFu" data-id="${app.id}">${cycleDone === 0 ? 'Fazer 1º FU' : 'Fazer 2º FU → Sem resp.'}</button>`
          : `<button type="button" data-a="jobOpenFu" data-id="${app.id}">Ações / Estágio</button>`)));
  const recentInts = Array.isArray(app.interactions) ? app.interactions.slice(0, 5) : [];
  const historyHtml = recentInts.length
    ? `<div class="jfu-card-hist"><div class="jfu-hist-title">Histórico recente</div>${recentInts.map(h => {
      const kindLbl = h && h.kind === 'reply' ? 'Resposta' : (h && h.step ? `${h.step}º FU` : 'Follow-up');
      const dStr = h && h.at ? fmtDate(iso(new Date(+h.at))) : '—';
      return `<div class="jfu-hist-row"><b>${esc(dStr)}</b><span class="jfu-hist-kind${h && h.kind === 'reply' ? ' is-reply' : ''}">${esc(kindLbl)}</span><span>${esc((h && h.note) || 'Interação')}</span></div>`;
    }).join('')}</div>`
    : '';
  const contactRow = (app.contactName || app.contactInfo)
    ? `<div class="meta job-contact-row">${app.contactName?`<span class="tag">${ico('user')} ${esc(app.contactName)}</span>`:''}${app.contactInfo?`<button type="button" class="job-contact-copy" data-a="jobCopyContact" data-id="${app.id}" title="Copiar contato">${ico('copy')} ${esc(app.contactInfo)}</button>`:''}</div>`
    : '';
  return `<div class="job-card ${terminal?'terminal':''}${fuState==='overdue'?' is-overdue':''}${fuState==='today'?' is-today':''}" style="--c:${themeColor(stage.color)}"><div class="big" style="margin:0 0 2px"><div class="job-title"><span class="job-client">${esc(app.client)}</span>${app.role && app.role!==app.client ? ' — ' + esc(app.role) : ''}</div><span class="stage-badge" style="--c:${themeColor(stage.color)}"${!terminal ? ` title="Score: ${score}"` : ''}>${stage.n}</span></div>${(cadenceBadge || fuBadge || provenanceBadge || silentBadge) ? `<div class="job-followup-row">${cadenceBadge}${fuBadge}${provenanceBadge}${silentBadge}</div>` : ''}<div class="meta">${prMark(app.priority)}<span class="pr-lbl">${PR[app.priority]}</span>${app.platform?`<span class="tag">${esc(app.platform)}</span>`:''}${app.area?`<span class="tag tag-skill" style="--c:${alive(S.skills).find(s=>s.n===app.area)?.color||'var(--mu)'}">${esc(app.area)}</span>`:''}${app.subarea?`<span class="tag tag-sub">${esc(app.subarea)}</span>`:''}${app.ticket?`<span class="tag">${fmtBRL(app.ticket)}</span>`:''}${!terminal && days>0?`<span class="tag">${days}d na fase</span>`:''}${timeInvested?`<span class="tag tag-time">${ico('timer')} ${fmtMin(timeInvested)}</span>`:''}${app.url?`<a class="tag" href="${esc(app.url)}" target="_blank" rel="noopener noreferrer">vaga ↗</a>`:''}${projectBadge}</div>${contactRow}${app.notes ? `<div class="tdesc">${esc(app.notes)}</div>` : ''}${prospectCta}<div class="acts job-acts-desktop">${!app.url?`<button data-a="jobAddLink" data-id="${app.id}" title="Colar o link desta vaga" aria-label="Adicionar link">+ link</button>`:''}${app.stage==='prospect' && app.url?`<button class="primary" data-a="jobOpenApply" data-id="${app.id}">Abrir e aplicar ↗</button>`:''}${canDoFu?`<button class="primary" data-a="jobOpenFu" data-id="${app.id}">${nextFuLabel}</button>`:''}${!terminal && app.stage==='applied'?`<button data-a="jobQuickResponded" data-id="${app.id}">Respondeu</button>`:''}${canDoFu?`<button data-a="jobSnoozeQuick" data-id="${app.id}" data-days="3" title="Adiar follow-up em 3 dias">Adiar +3d</button>`:''}${app.stage==='ghosted'?`<button class="primary" data-a="jobOpenFu" data-id="${app.id}" data-mode="responded">Respondeu / Reabrir</button>`:''}<select class="postpone-sel" data-a="jobStage" data-id="${app.id}"><option value="">${terminal?'Reabrir em…':'→ estágio'}</option>${JOB_STAGES.filter(s => s.id !== app.stage).map(s => `<option value="${s.id}">${s.n}</option>`).join('')}</select>${canDoFu && !app.linkedTaskId?`<button data-a="jobCreateTask" data-id="${app.id}">+ Tarefa</button>`:''}${canConvert?`<button data-a="jobConvert" data-id="${app.id}" style="background:var(--ok);color:var(--on-ac,var(--bg))">→ Virou projeto</button>`:''}<button data-a="jobDel" data-id="${app.id}" aria-label="Excluir vaga" title="Excluir vaga">${ico('x')}</button></div><div class="job-acts-mobile">${mobilePrimary}<button type="button" class="job-more-btn" data-a="jobOpenFu" data-id="${app.id}" aria-label="Mais ações para ${esc(app.client)}">Ações</button></div><details data-eid="${app.id}" ${openEdits.has(app.id)?'open':''}><summary>Editar</summary>${jobEditFormHtml(app)}${historyHtml}</details></div>`;
}

let projAddOpen = false;
let projView = 'project'; // 'project' | 'course' (transitório, não persiste)
const STUDY_TYPES = [['grad', 'Graduação'], ['free', 'Curso livre'], ['self', 'Autodidata']];
function studyTypeLabel(t) {return (STUDY_TYPES.find(x => x[0] === t) || STUDY_TYPES[0])[1];}
function fmtStudyNum(n) {
  const r = Math.round(num(n) * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1).replace('.', ',');
}
function projectAddFormHtml(isCourse, clients) {
  if (isCourse) {
    return `<div class="form">
      <label class="full">Nome<input id="cn" placeholder="Ex.: Cálculo II"></label>
      <label>Instituição<input id="cinst" list="courseInstList" placeholder="Ex.: UFMG"></label>
      <label>Tipo<select id="ctype">${STUDY_TYPES.map(x => `<option value="${x[0]}">${x[1]}</option>`).join('')}</select></label>
      <label>Período<input id="cterm" placeholder="Ex.: 2026/2"></label>
      <label>Professor (opcional)<input id="cteacher"></label>
    </div>
    <button class="es-primary-btn" data-a="paddCourse" style="margin-top:8px">${ico('plus')} Criar disciplina</button>`;
  }
  return `<div class="form"><label>Nome<input id="pn"></label><label>Área<select id="pa">${getAreas().map(a=>`<option value="${esc(a.id)}">${esc(a.n)}</option>`).join('')}</select></label><label>Cliente<select id="pclient"><option value="">—</option>${clients.map(c => `<option value="${c.id}">${esc(c.n)}</option>`).join('')}</select></label><label>Prazo<input id="pdu" type="date"></label><label>Recompensa<input id="prw"></label></div>
    <button class="es-primary-btn" data-a="padd" style="margin-top:8px">${ico('plus')} Criar projeto</button>`;
}
function courseEditFieldsHtml(p, st) {
  const study = (p.study && typeof p.study === 'object') ? p.study : mkStudy();
  const k = f => `projects:${p.id}:${f}`;
  return `<div class="form">
    <label class="full">Nome<input data-p="${esc(k('n'))}" value="${esc(p.n)}"></label>
    <label>Instituição<input data-p="${esc(k('study.inst'))}" list="courseInstList" value="${esc(study.inst||'')}"></label>
    <label>Tipo<select data-p="${esc(k('study.type'))}">${selOptions(STUDY_TYPES, study.type)}</select></label>
    <label>Período<input data-p="${esc(k('study.term'))}" value="${esc(study.term||'')}" placeholder="Ex.: 2026/2"></label>
    <label>Professor<input data-p="${esc(k('study.teacher'))}" value="${esc(study.teacher||'')}"></label>
    <label>Nota total<input type="number" step="0.5" min="1" data-p="${esc(k('study.total'))}" value="${st.total}"></label>
    <label>Nota mínima<input type="number" step="0.5" min="0" data-p="${esc(k('study.min'))}" value="${st.min}"></label>
  </div>`;
}
function projectEditFieldsHtml(p, clients) {
  const k = f => `projects:${p.id}:${f}`;
  const cur = p.currency || 'BRL';
  const valUnit = p.billingType === 'hourly' ? `${CURRENCIES[cur].sym}/h` : p.billingType === 'minute' ? `${CURRENCIES[cur].sym}/min` : CURRENCIES[cur].sym;
  return `<div class="form">
      <label class="full">Nome<input data-p="${esc(k('n'))}" value="${esc(p.n)}"></label>
      <label>Área<select data-p="${esc(k('area'))}">${selOptions(getAreas().map(a=>[a.id,a.n]), p.area)}</select></label>
      <label>Cliente<select data-p="${esc(k('clientId'))}"><option value="">—</option>${clients.map(c => `<option value="${c.id}" ${p.clientId===c.id?'selected':''}>${esc(c.n)}</option>`).join('')}</select></label>
      <label>Prazo<input type="date" data-p="${esc(k('due'))}" value="${esc(p.due||'')}"></label>
    </div>
    <details class="form-sub-details" style="margin-top:8px">
      <summary>Financeiro e horas</summary>
      <div class="form" style="margin-top:8px">
        <label>Cobrança<select data-p="${esc(k('billingType'))}">${selOptions(BILLING_TYPES, p.billingType)}</select></label>
        <label>Moeda<select data-p="${esc(k('currency'))}">${selOptions(Object.keys(CURRENCIES).map(c=>[c,CURRENCIES[c].sym+' '+c]), cur)}</select></label>
        <label>Valor (${valUnit})<input type="number" step="0.01" data-p="${esc(k('billingValue'))}" value="${p.billingValue||0}"></label>
        <label>Valor real (override)<input type="number" step="0.01" data-p="${esc(k('actualValue'))}" value="${p.actualValue ?? ''}"></label>
        <label>Horas manuais (override)<input type="number" step="0.1" data-p="${esc(k('manualHours'))}" value="${p.manualHours ?? ''}"></label>
        <label>Recompensa<input data-p="${esc(k('reward'))}" value="${esc(p.reward||'')}"></label>
      </div>
    </details>`;
}
function viewProjects() {
  const allAlive = alive(S.projects);
  const allProjects = allAlive.filter(p => p.kind !== 'course');
  const allCourses = allAlive.filter(p => p.kind === 'course');
  const isCourse = projView === 'course';
  const activeProjCount = allProjects.filter(p => !p.archived).length;
  const activeCourseCount = allCourses.filter(p => !p.archived).length;
  const newProjInSheet = !!(entitySheet && entitySheet.kind === 'newProject');
  const seg = `<div class="view-toggle proj-seg" role="tablist" aria-label="Projetos ou disciplinas"><button type="button" role="tab" aria-selected="${!isCourse}" class="${!isCourse ? 'on' : ''}" data-a="projView" data-kind="project">${ico('briefcase')} Projetos <span class="count">${activeProjCount}</span></button><button type="button" role="tab" aria-selected="${isCourse}" class="${isCourse ? 'on' : ''}" data-a="projView" data-kind="course">${ico('flag')} Disciplinas <span class="count">${activeCourseCount}</span></button></div>`;
  if (isCourse) {
    const active = allCourses.filter(p => !p.archived);
    const archived = allCourses.filter(p => p.archived);
    const insts = [...new Set(allCourses.map(p => (p.study && p.study.inst ? String(p.study.inst).trim() : '')).filter(Boolean))].sort((a,b) => a.localeCompare(b, 'pt-BR'));
    const sorted = active.slice().sort((a,b) => {
      const sa = studyStatus(a), sb = studyStatus(b);
      const da = (sa && sa.next && sa.next.date) || '9999';
      const db = (sb && sb.next && sb.next.date) || '9999';
      return da.localeCompare(db) || (a.n || '').localeCompare(b.n || '', 'pt-BR');
    });
    return `${seg}
      <datalist id="courseInstList">${insts.map(v => `<option value="${esc(v)}"></option>`).join('')}</datalist>
      <div class="card proj-add${projAddOpen ? ' open' : ''}">
        <button type="button" class="proj-add-toggle" data-a="toggleProjAdd" aria-expanded="${projAddOpen}" aria-controls="projAddBody">${ico(projAddOpen ? 'x' : 'plus')} ${projAddOpen ? 'Fechar' : 'Adicionar disciplina'}</button>
        <div class="proj-add-body" id="projAddBody">${(projAddOpen && !newProjInSheet) ? projectAddFormHtml(true, []) : ''}</div>
      </div>
      <div class="proj-list">${sorted.length ? sorted.map(projectCard).join('') : '<div class="msg">Nenhuma disciplina ativa.</div>'}</div>
      ${archived.length ? `<details class="proj-archived" data-eid="projArchived" ${openEdits.has('projArchived') ? 'open' : ''}><summary>Arquivados (${archived.length})</summary>${archived.map(projectCard).join('')}</details>` : ''}`;
  }
  const active = allProjects.filter(p => !p.archived);
  const archived = allProjects.filter(p => p.archived);
  const clients = alive(S.clients);
  const statusById = new Map(active.map(p => [p.id, projectStatus(p)]));
  const nActive = active.filter(p => statusById.get(p.id).id === 'active').length;
  const nFuture = active.filter(p => statusById.get(p.id).id === 'future').length;
  const nSoon = active.filter(p => ['soon','late'].includes(statusById.get(p.id).id)).length;
  const nLate = active.filter(p => statusById.get(p.id).id === 'late').length;
  const statusRank = {late:0, soon:1, active:2, future:3};
  const sorted = active.slice().sort((a,b) => {
    const sa = statusById.get(a.id), sb = statusById.get(b.id);
    return (statusRank[sa.id] ?? 9) - (statusRank[sb.id] ?? 9) || String(a.due || '9999').localeCompare(String(b.due || '9999')) || (a.n || '').localeCompare(b.n || '', 'pt-BR');
  });
  const summaryChips = [
    nActive > 0 ? `<span class="proj-chip proj-chip--active"><i></i>Em andamento <b>${nActive}</b></span>` : '',
    nFuture > 0 ? `<span class="proj-chip proj-chip--future"><i></i>Futuros <b>${nFuture}</b></span>` : '',
    nSoon > 0 ? `<span class="proj-chip proj-chip--soon" title="${nLate ? nLate + ' atrasado(s)' : 'Prazo de até 7 dias'}"><i></i>Prazo próximo <b>${nSoon}</b>${nLate ? `<em>${nLate} atrasado${nLate === 1 ? '' : 's'}</em>` : ''}</span>` : ''
  ].filter(Boolean);
  const summary = (summaryChips.length >= 2 || nSoon > 0) ? `<div class="proj-summary" role="status" aria-label="Resumo dos projetos">${summaryChips.join('')}</div>` : '';
  return `${seg}<div class="card proj-add${projAddOpen ? ' open' : ''}">
    <button type="button" class="proj-add-toggle" data-a="toggleProjAdd" aria-expanded="${projAddOpen}" aria-controls="projAddBody">${ico(projAddOpen ? 'x' : 'plus')} ${projAddOpen ? 'Fechar' : 'Adicionar projeto'}</button>
    <div class="proj-add-body" id="projAddBody">${(projAddOpen && !newProjInSheet) ? projectAddFormHtml(false, clients) : ''}</div>
  </div>
    ${summary}
    <div class="proj-list">${sorted.length ? sorted.map(projectCard).join('') : '<div class="msg">Nenhum projeto ativo.</div>'}</div>
    ${archived.length ? `<details class="proj-archived" data-eid="projArchived" ${openEdits.has('projArchived') ? 'open' : ''}><summary>Arquivados (${archived.length})</summary>${archived.map(projectCard).join('')}</details>` : ''}`;
}
function renderProjectGoals(p, flat) {
  const goals = (p.goals || []).slice().sort((a,b) => (a.order||0) - (b.order||0));
  const done = goals.filter(g => g.d).length;
  const total = goals.length;
  const rows = goals.map((g, i) => `<div class="sub">
      <button class="chk s" data-a="pgtog" data-id="${p.id}" data-g="${g.id}" title="${g.d ? 'Marcar como pendente' : 'Marcar como concluída'}">${g.d ? '✓' : ''}</button>
      <span class="sub-txt ${g.d ? 'x' : ''}" contenteditable="true" data-pgedit="${p.id}:${g.id}">${esc(g.t)}</span>
      <button class="btn-sm" data-a="pgup" data-id="${p.id}" data-g="${g.id}" data-i="${i}" title="Subir" aria-label="Subir etapa">${ico('arrow-up')}</button>
      <button class="btn-sm" data-a="pgdown" data-id="${p.id}" data-g="${g.id}" data-i="${i}" title="Descer" aria-label="Descer etapa">${ico('arrow-down')}</button>
      <button class="btn-sm sub-del" data-a="pgdel" data-id="${p.id}" data-g="${g.id}" title="Excluir" aria-label="Excluir etapa">${ico('x')}</button>
    </div>`).join('');
  const body = `${total ? `<div class="subs">${rows}</div>` : '<div class="msg" style="margin:6px 0">Nenhuma etapa ainda.</div>'}
    <div class="add" style="margin-top:8px">
      <input data-pgadd="${p.id}" placeholder="Nova etapa (Enter)">
      <button data-a="pgadd" data-id="${p.id}" title="Adicionar etapa" aria-label="Adicionar etapa">${ico('plus')}</button>
    </div>`;
  if (flat) return `<div class="proj-goals-body"><div class="proj-edit-subhead">${ico('flag')} Etapas <span class="badge">${done}/${total}</span></div>${body}</div>`;
  return `<details class="proj-goals" data-eid="pg_${p.id}" ${openEdits.has('pg_' + p.id) ? 'open' : ''}>
    <summary>${ico('flag')} Etapas <span class="badge">${done}/${total}</span></summary>
    ${body}
  </details>`;
}
function renderCourseEvals(p, st) {
  const study = (p.study && typeof p.study === 'object') ? p.study : mkStudy();
  const evals = Array.isArray(study.evals) ? study.evals : [];
  const weightWarn = (st.faltamPesos || st.pesosAcima) && st.pesoTotal > 0;
  const rows = evals.map(ev => {
    if (!ev || typeof ev !== 'object') return '';
    const key = f => `${p.id}:${ev.id}:${f}`;
    const gotVal = (ev.got == null || ev.got === '') ? '' : ev.got;
    return `<div class="course-eval-row">
      <input class="course-eval-name" type="text" data-eval="${esc(key('t'))}" value="${esc(ev.t||'')}" placeholder="Ex.: P1" aria-label="Nome da avaliação">
      <input class="course-eval-date" type="date" data-eval="${esc(key('date'))}" value="${esc(ev.date||'')}" aria-label="Data da avaliação">
      <label class="course-eval-num"><span>Peso</span><input type="number" step="0.5" min="0" data-eval="${esc(key('w'))}" value="${ev.w ?? 0}" aria-label="Peso da avaliação"></label>
      <label class="course-eval-num"><span>Máx</span><input type="number" step="0.5" min="0" data-eval="${esc(key('max'))}" value="${ev.max ?? 100}" aria-label="Nota máxima"></label>
      <label class="course-eval-num"><span>Nota</span><input type="number" step="0.1" min="0" data-eval="${esc(key('got'))}" value="${esc(String(gotVal))}" placeholder="—" aria-label="Nota obtida"></label>
      <button type="button" class="btn-sm course-eval-del" data-a="evalDel" data-id="${esc(p.id)}" data-ev="${esc(ev.id)}" title="Excluir avaliação" aria-label="Excluir avaliação">${ico('x')}</button>
    </div>`;
  }).join('');
  return `<div class="course-evals">
    <div class="proj-edit-subhead">${ico('calendar')} Avaliações <span class="badge">${st.launched || 0}/${evals.length}</span>${evals.length ? `<span class="course-eval-weight${weightWarn ? ' is-warn' : ''}">Pesos: ${fmtStudyNum(st.pesoTotal)}/${fmtStudyNum(st.total)}</span>` : ''}</div>
    ${evals.length ? `<div class="course-eval-list">${rows}</div>` : '<div class="msg" style="margin:6px 0">Nenhuma avaliação ainda.</div>'}
    <button type="button" class="course-eval-add" data-a="evalAdd" data-id="${esc(p.id)}">${ico('plus')} Adicionar avaliação</button>
  </div>`;
}
function courseCard(p, today) {
  const st = studyStatus(p, typeof today === 'string' ? today : undefined) || {state:'sem-avaliacoes', total:100, min:60, atual:0, pesoTotal:0, launched:0, faltamPesos:false, pesosAcima:false, evals:[], next:null};
  const study = (p.study && typeof p.study === 'object') ? p.study : mkStudy();
  const ts = S.tasks.filter(t => t.proj === p.id);
  const done = ts.filter(t => t.done).length, total = ts.length;
  const goals = p.goals || [];
  const goalsDone = goals.filter(g => g.d).length;
  const stepsTotal = goals.length || total;
  const stepsDone = goals.length ? goalsDone : done;
  const stepsLabel = goals.length ? 'Etapas' : 'Tarefas';
  const mins = projMinutes(p.id);
  const pct = st.evals.length && st.total > 0
    ? Math.max(0, Math.min(100, Math.round(st.atual / st.total * 100)))
    : (stepsTotal ? Math.round(stepsDone / stepsTotal * 100) : 0);
  const stateMap = {
    'sem-avaliacoes': {label: 'Em estudo', icon: 'flag', color: 'var(--ac)'},
    'sem-peso':       {label: 'Sem pesos', icon: 'alert', color: 'var(--wr)'},
    'aprovada':       {label: 'Aprovada', icon: 'check', color: 'var(--ok)'},
    'sem-nota':       {label: 'Sem notas', icon: 'calendar', color: 'var(--bu)'},
    'sem-como-passar':{label: 'Sem como passar', icon: 'x', color: 'var(--er)'},
    'em-risco':       {label: 'Em risco', icon: 'alert', color: 'var(--wr)'}
  };
  const sm = stateMap[st.state] || stateMap['sem-avaliacoes'];
  const fmtNextDate = nx => `${fmtDate(nx.date)}${nx.overdue ? ' · <span class="course-overdue">atrasada</span>' : ''}`;
  const weightNote = ((st.faltamPesos || st.pesosAcima) && st.pesoTotal > 0)
    ? ` · <span class="course-warn">pesos somam ${fmtStudyNum(st.pesoTotal)}/${fmtStudyNum(st.total)}</span>`
    : '';
  let summaryText = '';
  if (st.state === 'sem-avaliacoes') {
    summaryText = stepsTotal ? `${stepsLabel} ${stepsDone}/${stepsTotal} (${pct}%)` : 'Nenhuma avaliação cadastrada';
  } else if (st.state === 'sem-peso') {
    summaryText = `${ico('alert')} Defina o peso das avaliações.`;
  } else if (st.state === 'aprovada') {
    summaryText = `${ico('check')} Aprovada com ${fmtStudyNum(st.atual)}/${fmtStudyNum(st.total)}${weightNote}`;
  } else if (st.state === 'sem-nota') {
    summaryText = st.next
      ? `${ico('calendar')} Sem notas ainda · Próxima: ${esc(st.next.t || 'Avaliação')} (${fmtNextDate(st.next)})${weightNote}`
      : `${ico('calendar')} Sem notas ainda${weightNote}`;
  } else if (st.state === 'sem-como-passar') {
    summaryText = `${ico('x')} ${fmtStudyNum(st.atual)}/${fmtStudyNum(st.total)} · Sem como passar${weightNote}`;
  } else {
    let nextPart = '';
    if (st.next) {
      if (st.next.w <= 0) {
        nextPart = ` · Próxima: ${esc(st.next.t || 'Avaliação')} (${fmtNextDate(st.next)}) — peso zero`;
      } else {
        const needLabel = st.next.max > 0
          ? `${fmtStudyNum(st.next.nota)}/${fmtStudyNum(st.next.max)} (${fmtStudyNum(st.next.needed)}/${fmtStudyNum(st.next.w)} pts)`
          : `${fmtStudyNum(st.next.needed)}/${fmtStudyNum(st.next.w)} pts`;
        nextPart = ` · Precisa de <b>${needLabel}</b> na ${esc(st.next.t || 'próxima')} (${fmtNextDate(st.next)})`;
      }
    }
    summaryText = `${ico('alert')} ${fmtStudyNum(st.atual)}/${fmtStudyNum(st.total)}${nextPart}${weightNote}`;
  }
  const instTerm = [study.inst ? `<span>${ico('briefcase')} ${esc(study.inst)}</span>` : '', study.term ? `<span>${ico('calendar')} ${esc(study.term)}</span>` : ''].filter(Boolean).join('');
  const inSheet = !!(entitySheet && entitySheet.kind === 'project' && entitySheet.id === p.id);
  const editHtml = inSheet ? '' : `<details class="proj-edit" data-eid="pe_${p.id}" ${openEdits.has('pe_' + p.id) ? 'open' : ''}>
      <summary>${ico('chevron-down','proj-edit-chev')} Editar disciplina</summary>
      ${courseEditFieldsHtml(p, st)}
      ${renderCourseEvals(p, st)}
      ${renderProjectGoals(p, true)}
      <div class="acts proj-edit-actions">
        <button data-a="parch" data-id="${p.id}">${p.archived?'Restaurar':'Arquivar'}</button>
        <button data-a="pdel" data-id="${p.id}" class="proj-del" aria-label="Excluir disciplina" title="Excluir disciplina">${ico('x')} Excluir</button>
      </div>
    </details>`;
  return `<div class="card proj-card proj-card--course proj-card--${st.state}" data-proj-card="${p.id}" style="--c:${sm.color};--pc:${sm.color}">
    <div class="proj-card-head">
      <div class="proj-heading">
        <div class="proj-title-row">
          <h3 class="proj-name">${esc(p.n)}</h3>
          <span class="proj-status">${ico(sm.icon)} ${sm.label}</span>
          <span class="proj-status-note">${esc(studyTypeLabel(study.type))}</span>
        </div>
        <div class="proj-meta">
          ${instTerm}
          ${mins > 0 ? `<span class="course-hours">${ico('clock')} ${fmtMin(mins)}</span>` : ''}
          ${stepsTotal ? `<span>${ico('flag')} ${stepsLabel} ${stepsDone}/${stepsTotal}</span>` : ''}
        </div>
        <div class="course-summary">${summaryText}</div>
      </div>
    </div>
    <div class="proj-pct-row${pct >= 100 ? ' is-full' : ''}" aria-label="Progresso ${pct}%">
      <div class="proj-pct-bar"><i style="width:${pct}%"></i></div>
      <span class="proj-pct">${pct}%</span>
    </div>
    ${editHtml}
  </div>`;
}
function projectCard(p) {
  if (p && p.kind === 'course') return courseCard(p);
  const ts = S.tasks.filter(t => t.proj === p.id);
  const done = ts.filter(t => t.done).length, total = ts.length;
  const goals = p.goals || [];
  const goalsDone = goals.filter(g => g.d).length;
  const stepsTotal = goals.length || total;
  const stepsDone = goals.length ? goalsDone : done;
  const stepsLabel = goals.length ? 'Etapas' : 'Tarefas';
  const isComplete = !!p.completedAt;
  const pct = isComplete ? 100 : (stepsTotal ? Math.round(stepsDone / stepsTotal * 100) : 0);
  const color = areaColor(p.area);
  const status = projectStatus(p);
  const earnings = projectEarnings(p);
  const clients = alive(S.clients);
  const client = p.clientId ? clients.find(c => c.id === p.clientId) : null;
  const clientName = (client && client.n) || p.client || '';
  const cur = p.currency || 'BRL';
  const hasBilling = earnings.total > 0 || Number(p.billingValue) > 0;
  const moneyText = earnings.total > 0
    ? fmtMoney(earnings.total, cur)
    : (Number(p.billingValue) > 0 ? `${fmtMoney(p.billingValue, cur)}${p.billingType === 'hourly' ? '/h' : p.billingType === 'minute' ? '/min' : ''}` : '');
  const moneyHtml = hasBilling
    ? `<span class="proj-money">${ico('wallet')} ${moneyText}</span>${p.reward ? `<span class="proj-reward">${ico('sparkle')} ${esc(p.reward)}</span>` : ''}`
    : (p.reward ? `<span class="proj-money proj-reward">${ico('sparkle')} ${esc(p.reward)}</span>` : '');
  const metaItems = [
    clientName ? `<span class="proj-client">${ico('user')} ${esc(clientName)}</span>` : '',
    p.due ? `<span class="proj-due">${ico('calendar')} ${esc(fmtDate(p.due))}</span>` : '',
    stepsTotal > 0 ? `<span>${ico('flag')} ${stepsLabel} ${stepsDone}/${stepsTotal}</span>` : '',
    moneyHtml
  ].filter(Boolean).join('');
  const completeBtn = isComplete
    ? `<button type="button" class="proj-done-btn is-done" data-a="puncomplete" data-id="${p.id}" title="Reabrir projeto">${ico('repeat')} Reabrir</button>`
    : `<button type="button" class="proj-done-btn" data-a="pcomplete" data-id="${p.id}" title="Marcar projeto como concluído">${ico('check')} Concluir</button>`;
  const inSheet = !!(entitySheet && entitySheet.kind === 'project' && entitySheet.id === p.id);
  const editHtml = inSheet ? '' : `<details class="proj-edit" data-eid="pe_${p.id}" ${openEdits.has('pe_' + p.id) ? 'open' : ''}>
      <summary>${ico('chevron-down','proj-edit-chev')} Editar projeto</summary>
      ${projectEditFieldsHtml(p, clients)}
      ${renderProjectGoals(p, true)}
      <div class="acts proj-edit-actions">
        ${p.reward && pct===100 ? (p.claimed ? `<span class="badge">${ico('check')} ${esc(p.reward)}</span>` : `<button data-a="claim" data-id="${p.id}" style="background:var(--ac);color:var(--on-ac,#000)">Resgatar</button>`) : (p.reward ? `<span class="badge">${ico('flag')} ${esc(p.reward)}</span>` : '')}
        <button data-a="parch" data-id="${p.id}">${p.archived?'Restaurar':'Arquivar'}</button>
        <button data-a="pdel" data-id="${p.id}" class="proj-del" aria-label="Excluir projeto" title="Excluir projeto">${ico('x')} Excluir</button>
      </div>
    </details>`;
  return `<div class="card proj-card proj-card--${status.id}" data-proj-card="${p.id}" style="--c:${color};--pc:${status.color}">
    <div class="proj-card-head">
      <div class="proj-heading">
        <div class="proj-title-row">
          <h3 class="proj-name">${esc(p.n)}</h3>
          <span class="proj-status"><i></i>${status.label}</span>
          ${isComplete ? `<span class="proj-status-note">${fmtDate(iso(new Date(p.completedAt)))}</span>` : ''}
        </div>
        ${metaItems ? `<div class="proj-meta">${metaItems}</div>` : ''}
      </div>
      ${completeBtn}
    </div>
    <div class="proj-pct-row${pct >= 100 ? ' is-full' : ''}" aria-label="Progresso ${pct}%">
      <div class="proj-pct-bar"><i style="width:${pct}%"></i></div>
      <span class="proj-pct">${pct}%</span>
    </div>
    ${editHtml}
  </div>`;
}

function viewClients() {
  const clients = alive(S.clients);
  return `<div class="add" style="gap:6px"><input id="clientN" placeholder="Nome do cliente"><button data-a="clientAdd" aria-label="Adicionar cliente" title="Adicionar cliente">${ico('plus')}</button></div>
    ${clients.length ? clients.map(c => {
      const projs = projectsByClient(c.id);
      const completed = projs.filter(p => p.completedAt);
      const totalByCur = {};
      completed.forEach(p => {const e = projectEarnings(p); totalByCur[e.currency] = (totalByCur[e.currency]||0) + e.total;});
      const totalHours = completed.reduce((s,p) => s + projectEarnings(p).hours, 0);
      const brlTotal = Object.entries(totalByCur).reduce((s,[cur,val]) => s + convertTo(val, cur, 'BRL'), 0);
      const avgRate = totalHours > 0 ? brlTotal / totalHours : 0;
      const contactLinks = alive(S.contacts).filter(ct => ct.clientId === c.id);
      const badgeTxt = projs.length ? `${projs.length} proj${completed.length ? ' · ' + completed.length + ' ok' : ''}` : '';
      return `<div class="client-card card">
        <div class="big"><span class="client-name">${esc(c.n)}</span>${badgeTxt ? `<span class="badge">${badgeTxt}</span>` : ''}</div>
        <div class="meta">${brlTotal>0?`<span class="tag" style="color:var(--ok)">${fmtBRL(brlTotal)} total</span>`:''}${avgRate>0?`<span class="rate-badge">${fmtBRL(avgRate)}/h</span>`:''}${totalHours>0?`<span class="tag">${totalHours.toFixed(1)}h</span>`:''}${contactLinks.length?`<span class="tag">${contactLinks.length} contato${contactLinks.length>1?'s':''}</span>`:''}</div>
        ${projs.length ? `<details class="client-projs"><summary>Projetos (${projs.length})</summary>${projs.map(p => {const e = projectEarnings(p); return `<div class="proj-row-line"><span>${p.completedAt?ico('check')+' ':(p.archived?'arquivado ':'em andamento ')}${esc(p.n)}</span><span style="color:var(--mu);font-variant-numeric:tabular-nums">${e.total>0?fmtMoney(e.total, e.currency):''}</span></div>`;}).join('')}</details>` : ''}
        <details class="client-edit" data-eid="client_${c.id}" ${openEdits.has('client_'+c.id)?'open':''}><summary>Editar</summary><div class="form" style="margin-top:6px"><label class="full">Nome<input data-p="clients:${c.id}:n" value="${esc(c.n)}"></label><label class="full">Notas<textarea data-p="clients:${c.id}:notes" rows="2">${esc(c.notes||'')}</textarea></label></div><div class="acts" style="margin-top:6px"><button data-a="clientDel" data-id="${c.id}" aria-label="Excluir cliente" title="Excluir cliente">${ico('x')} Excluir</button></div></details>
      </div>`;
    }).join('') : '<div class="msg empty-motif">' + motif() + '<span>Nenhum cliente registrado ainda.</span></div>'}`;
}

function viewEarnings() {
  const completed = alive(S.projects).filter(p => p.kind !== 'course' && p.completedAt);
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const prevMonthStart = new Date(now.getFullYear(), now.getMonth()-1, 1).getTime();
  const inPeriod = p => earningsFilter === 'all' ? true : (p.completedAt >= monthStart);
  const filtered = completed.filter(inPeriod);
  const primary = S.cfg.primaryCurrency || 'BRL';
  const totalPrimary = filtered.reduce((s,p) => {const e = projectEarnings(p); return s + convertTo(e.total, e.currency, primary);}, 0);
  const totalBRL = convertTo(totalPrimary, primary, 'BRL');
  const totalUSD = convertTo(totalPrimary, primary, 'USD');
  const totalEUR = convertTo(totalPrimary, primary, 'EUR');
  const prevTotal = completed.filter(p => p.completedAt >= prevMonthStart && p.completedAt < monthStart).reduce((s,p) => {const e = projectEarnings(p); return s + convertTo(e.total, e.currency, primary);}, 0);
  const totalHours = filtered.reduce((s,p) => s + projectEarnings(p).hours, 0);
  const avgRate = totalHours > 0 ? totalPrimary / totalHours : 0;

  const byClient = {};
  filtered.forEach(p => {
    const key = p.clientId || p.client || '_none';
    if (!byClient[key]) byClient[key] = {name: p.clientId ? (clientById(p.clientId)?.n || 'Cliente') : (p.client || '(sem cliente)'), projects: [], totalPrimary: 0, hours: 0};
    const e = projectEarnings(p);
    byClient[key].projects.push({p, e});
    byClient[key].totalPrimary += convertTo(e.total, e.currency, primary);
    byClient[key].hours += e.hours;
  });
  const topClients = Object.values(byClient).sort((a,b) => b.totalPrimary - a.totalPrimary);

  return `<div class="filter-bar" style="flex-wrap:wrap"><button data-a="earnFilter" data-v="month" class="${earningsFilter==='month'?'on':''}">Mês atual</button><button data-a="earnFilter" data-v="all" class="${earningsFilter==='all'?'on':''}">Tudo</button></div>
    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-label">Total (${primary})</div><div class="kpi-value" style="font-size:18px">${fmtMoney(totalPrimary, primary)}</div>${totalPrimary>0?`<div class="kpi-sub">R$ ${Math.round(totalBRL).toLocaleString('pt-BR')} · $ ${totalUSD.toFixed(0)} · € ${totalEUR.toFixed(0)}</div>`:''}</div>
      <div class="kpi"><div class="kpi-label">Projetos</div><div class="kpi-value">${filtered.length}</div><div class="kpi-sub">concluídos</div></div>
      <div class="kpi"><div class="kpi-label">Horas</div><div class="kpi-value">${totalHours.toFixed(1)}h</div><div class="kpi-sub">${avgRate>0?fmtMoney(avgRate, primary)+'/h':'—'}</div></div>
      <div class="kpi"><div class="kpi-label">Mês anterior</div><div class="kpi-value" style="font-size:16px">${fmtMoney(prevTotal, primary)}</div>${prevTotal>0?`<div class="kpi-sub">${totalPrimary>=prevTotal?'↑':'↓'} ${Math.round(Math.abs(totalPrimary-prevTotal)/prevTotal*100)}%</div>`:''}</div>
    </div>
    ${topClients.length ? `<h3>Por cliente (${earningsFilter==='month'?'este mês':'total'})</h3>${topClients.map((c,i) => {
      const avg = c.hours > 0 ? c.totalPrimary / c.hours : 0;
      const rank = i < 3 ? `<span class="rank-badge">${i+1}º</span> ` : '';
      return `<div class="card"><div class="big"><span style="font-weight:600">${rank}${esc(c.name)}</span><span class="badge" style="color:var(--ok)">${fmtMoney(c.totalPrimary, primary)}</span></div><div class="meta"><span class="tag">${c.projects.length} projeto${c.projects.length!==1?'s':''}</span><span class="tag">${c.hours.toFixed(1)}h</span>${avg>0?`<span class="rate-badge">${fmtMoney(avg, primary)}/h</span>`:''}</div>${c.projects.map(({p, e}) => `<div class="proj-row-line"><div style="flex:1;min-width:0"><div style="font-size:12.5px">${esc(p.n)}</div><div style="font-size:10.5px;color:var(--mu)">${e.hours.toFixed(2)}h${e.ratePerHour>0?' · '+fmtMoney(e.ratePerHour, e.currency)+'/h':''}</div></div><span style="color:var(--tx);font-weight:600;font-variant-numeric:tabular-nums">${e.total>0?fmtMoney(e.total, e.currency):'—'}</span></div>`).join('')}</div>`;
    }).join('')}` : `<div class="msg empty-motif">${motif()}<span>Sem projetos concluídos no período.</span></div>`}`;
}

function viewHistory() {
  const done = S.tasks.filter(t => t.done).sort((a,b) => (b.doneAt || 0) - (a.doneAt || 0));
  const now = Date.now();
  const cutoff = historyFilter === '7d' ? now - 7*86400000 : historyFilter === '30d' ? now - 30*86400000 : 0;
  const filtered = done.filter(t => !t.doneAt || t.doneAt >= cutoff);
  const unknown = filtered.filter(t => !t.doneAt);
  const logsByTask = {};
  (S.workLogs || []).forEach(l => { if (l.taskId) (logsByTask[l.taskId] = logsByTask[l.taskId] || []).push(l); });
  const byDay = {};
  filtered.filter(t => t.doneAt).forEach(t => {const d = iso(new Date(t.doneAt)); if (!byDay[d]) byDay[d] = []; byDay[d].push({type:'task', t});});
  // Registros preservados de tarefas removidas (snapshots)
  const taskIds = new Set(S.tasks.map(t => t.id));
  const orphanLogs = (S.workLogs || []).filter(l => l.taskId && !taskIds.has(l.taskId) && (l.ts || 0) >= cutoff).sort((a,b) => (b.ts || 0) - (a.ts || 0));
  orphanLogs.forEach(l => {const d = l.date || iso(new Date(l.ts)); if (!byDay[d]) byDay[d] = []; byDay[d].push({type:'log', l});});
  const days = Object.keys(byDay).sort((a,b) => b.localeCompare(a));
  const totalMin = filtered.reduce((a,t) => a + taskMinutes(t), 0);
  const totalXp = filtered.filter(t => t.xpClaimed && !isPersonalSection(t)).reduce((a,t) => a + taskBaseXp(t), 0);
  const range = reportWeekRange();
  // ETAPA 2: resumo único (mesma função do modo agente) — por dia/projeto/área.
  const histSum = (typeof window !== 'undefined' && window.ATELIER_AGENT && window.ATELIER_AGENT.summarizeHistory) ? window.ATELIER_AGENT.summarizeHistory(filtered) : null;
  const sumByDay = {};
  if (histSum) histSum.byDay.forEach(x => { sumByDay[x.date] = x; });
  const histSummaryHtml = histSum && filtered.length ? `<details class="history-disclosure" data-testid="history-summary"><summary>Resumo do período · ${filtered.length} tarefa${filtered.length!==1?'s':''} · ${fmtMin(totalMin)}${totalXp?' · +'+totalXp+' XP':''}</summary><div class="history-summary">${histSum.byProject.length ? `<div class="history-summary-group"><span class="history-summary-label">Por projeto</span>${histSum.byProject.map(p => `<span class="tag">${esc(p.name)} · ${p.tasks} ${p.tasks===1?'tarefa':'tarefas'}${p.minutes?' · '+fmtMin(p.minutes):''}${p.xp?' · +'+p.xp+' XP':''}</span>`).join('')}</div>` : ''}${histSum.byArea.length ? `<div class="history-summary-group"><span class="history-summary-label">Avulsas por área</span>${histSum.byArea.map(a => `<span class="tag">${esc(a.label)} · ${a.tasks} ${a.tasks===1?'tarefa':'tarefas'}${a.minutes?' · '+fmtMin(a.minutes):''}${a.xp?' · +'+a.xp+' XP':''}</span>`).join('')}</div>` : ''}</div></details>` : '';
  // Semana dividida por dia da semana (seg–dom) — MESMA função do agente (weekByWeekday).
  // Segue a navegação de semanas da barra acima (reportWeekOffset; padrão = semana atual)
  // e é independente do filtro 7/30d/Tudo da lista abaixo.
  const histWeek = (typeof window !== 'undefined' && window.ATELIER_AGENT && window.ATELIER_AGENT.weekByWeekday) ? window.ATELIER_AGENT.weekByWeekday(S.tasks, range.start) : null;
  const hwMaxMin = histWeek ? Math.max(1, ...histWeek.days.map(x => x.minutes)) : 1;
  const hwMin = m => m ? fmtMin(m) : '0min';
  const hwAvg = histWeek && histWeek.averages && histWeek.averages.perDay7 ? histWeek.averages.perDay7 : {tasks: 0, minutes: 0, xp: 0};
  const weekHtml = histWeek ? `<details class="history-disclosure" data-testid="history-week"><summary>Semana por dia · ${histWeek.totals.tasks} tarefa${histWeek.totals.tasks === 1 ? '' : 's'} · ${hwMin(histWeek.totals.minutes)}</summary><div class="history-week">${histWeek.days.map(d => { const isToday = d.date === iso(new Date()); const pct = Math.round((d.minutes / hwMaxMin) * 100); return `<div class="history-week-row${isToday ? ' today' : ''}"><span class="hw-day">${d.weekdayName} ${d.date.split('-')[2]}</span><span class="hw-bar" aria-hidden="true"><i style="width:${pct}%"></i></span><span class="hw-nums">${d.tasks} · ${hwMin(d.minutes)}${d.xp?' · +'+d.xp+' XP':''}</span></div>`; }).join('')}<div class="history-week-avg">Total: ${histWeek.totals.tasks} tarefa${histWeek.totals.tasks === 1 ? '' : 's'} · ${hwMin(histWeek.totals.minutes)} · +${histWeek.totals.xp} XP · Média/dia: ${hwAvg.tasks} · ${hwMin(Math.round(hwAvg.minutes))}${histWeek.activeDays ? ' (' + histWeek.activeDays + 'd ativo' + (histWeek.activeDays === 1 ? '' : 's') + ')' : ''}</div></div></details>` : '';
  const knownHtml = days.length ? days.map(d => { const ds = sumByDay[d]; const dsTxt = ds ? ` · ${fmtMin(ds.minutes)}${ds.xp?' · +'+ds.xp+' XP':''}` : ''; return `<div class="history-day"><div class="history-day-header"><b>${d.split('-').reverse().join('/')}</b><span class="msg" style="margin:0">${byDay[d].length} registro${byDay[d].length!==1?'s':''}${dsTxt}</span></div>${byDay[d].map(entry => historyEntryHTML(entry, d, logsByTask)).join('')}</div>`; }).join('') : '';
  const unknownHtml = unknown.length ? `<div class="history-day history-day--unknown"><div class="history-day-header"><b>Data desconhecida</b><span class="msg" style="margin:0">${unknown.length} registro${unknown.length!==1?'s':''}</span></div>${unknown.map(t => historyEntryHTML({type:'task', t}, 'unknown', logsByTask)).join('')}</div>` : '';
  const daysHtml = knownHtml || unknownHtml ? `<div class="history-days">${knownHtml}${unknownHtml}</div>` : '';
  return `<div class="history-report-bar">
      <button data-a="reportWeekPrev" title="Semana anterior" aria-label="Semana anterior">${ico('chevron-down','ico--prev')}</button>
      <button data-a="reportWeekToday">Esta semana</button>
      <button data-a="reportWeekNext" title="Próxima semana" aria-label="Próxima semana">${ico('chevron-down','ico--next')}</button>
      <span class="hr-range">${range.start.split('-').reverse().join('/')} – ${range.end.split('-').reverse().join('/')}</span>
      <button data-a="reportOpen" class="hr-generate">Relatório semanal</button>
    </div>
    <div class="filter-bar" style="flex-wrap:wrap"><button data-a="histFilter" data-v="7d" class="${historyFilter==='7d'?'on':''}">7 dias</button><button data-a="histFilter" data-v="30d" class="${historyFilter==='30d'?'on':''}">30 dias</button><button data-a="histFilter" data-v="all" class="${historyFilter==='all'?'on':''}">Tudo</button></div>
    <div class="stats"><span>${filtered.length} tarefa${filtered.length!==1?'s':''}</span><span>Tempo: <b>${fmtMin(totalMin)}</b></span><span>XP: <b>${totalXp}</b></span></div>
    ${histSummaryHtml}
    ${weekHtml}
    ${daysHtml}
    ${!days.length && !unknown.length ? `<div class="msg empty-motif">${motif()}<span>Nenhuma tarefa concluída no período.</span></div>` : ''}`;
}

function historyEntryHTML(entry, dayStr, logsByTask) {
  if (entry.type === 'log') {
    const l = entry.l;
    return `<div class="history-row history-row--log"><div class="history-content"><div class="history-title">${esc(l.taskTitle || '(tarefa removida)')}</div><div class="history-meta">${l.area ? `<span class="tag">${esc(areaLabel(l.area))}</span>` : ''}${l.projName ? `<span class="tag">${esc(l.projName)}</span>` : ''}<span class="tag" style="opacity:.7">${ico('edit')} registro preservado</span></div><div class="history-log">${esc(l.text)}</div></div></div>`;
  }
  const t = entry.t;
  const subs = t.subs || [];
  const subBreakdown = subs.length ? `<details style="margin-top:4px"><summary style="font-size:11px">Fases (${subs.length})</summary>${subs.map(s => {const m = subMinutes(t, s.id); return `<div style="display:flex;justify-content:space-between;padding:2px 0;font-size:11.5px;color:var(--mu)"><span>${s.d?'✓':'·'} ${esc(s.t)}</span><span style="color:var(--tx);font-variant-numeric:tabular-nums">${m?fmtMin(m):'—'}</span></div>`;}).join('')}</details>` : '';
  const xpAwarded = t.xpClaimed && !isPersonalSection(t) ? taskBaseXp(t) : 0;
  const logs = (logsByTask[t.id] || []).sort((a,b) => (b.ts || 0) - (a.ts || 0));
  const logsHtml = logs.map(l => `<div class="history-log">${ico('edit')} ${esc(l.text)}${l.date && l.date !== dayStr ? ` <span class="history-log-date">· ${fmtDate(l.date)}</span>` : ''}</div>`).join('');
  const projNm = t.proj ? projectNameById(t.proj) : '';
  const doneSubs = subs.filter(s => s.d && !s.deletedAt).length;
  const conclAt = t.doneAt ? String(new Date(t.doneAt).toTimeString().slice(0,5)) : '';
  return `<div class="history-row"><div class="history-content"><div class="history-title">${esc(t.t)}</div><div class="history-meta"><span class="tag">${esc(areaLabel(t.area))}</span>${projNm?`<span class="tag">${esc(projNm)}</span>`:''}${conclAt?`<span class="tag">concluída às ${conclAt}</span>`:''}${subs.length?`<span class="tag">${doneSubs}/${subs.length} fases</span>`:''}${taskMinutes(t)>0?`<span class="tag">${ico('timer')} ${fmtMin(taskMinutes(t))}</span>`:''}${xpAwarded?`<span class="tag" style="color:var(--ac)">+${xpAwarded} XP</span>`:''}${isPersonalSection(t)?`<span class="tag" style="opacity:.6">sem XP</span>`:''}</div>${logsHtml}${subBreakdown}</div><div class="history-actions"><button data-a="openWorkLog" data-id="${t.id}" title="Registrar/editar resumo" aria-label="Registrar/editar resumo">${ico('edit')}</button><button data-a="histReopen" data-id="${t.id}" data-testid="history-reopen" title="Reabrir" aria-label="Reabrir">${ico('repeat')}</button><button data-a="histCopy" data-id="${t.id}" data-testid="history-copy" title="Copiar para hoje" aria-label="Copiar para hoje">${ico('copy')}</button><button data-a="histDel" data-id="${t.id}" data-testid="history-delete" title="Excluir" aria-label="Excluir">${ico('x')}</button></div></div>`;
}

function events() {
  return calendarEvents(S);
}
function viewCalendar() {
  const y = cal.getFullYear(), m = cal.getMonth(); const first = (new Date(y, m, 1).getDay() + 6) % 7; const nDays = new Date(y, m+1, 0).getDate();
  const ev = events(), td = iso(new Date()); let cells = '';
  for (let i=0; i<first; i++) cells += '<div></div>';
  for (let d=1; d<=nDays; d++) {const key = y + '-' + String(m+1).padStart(2,'0') + '-' + String(d).padStart(2,'0'); const evs = ev.filter(e => e.d === key); cells += `<div class="cd ${key===td?'tdy':''}">${d}${evs.length?`<i title="${esc(evs.map(e=>e.t).join(' | '))}">${evs.length}</i>`:''}</div>`;}
  const upcoming = ev.filter(e => e.d >= td).slice(0, 30);
  return `<div class="big"><button data-a="cm" data-i="-1" aria-label="Mês anterior" title="Mês anterior">${ico('chevron-down','ico--prev')}</button><b style="text-transform:capitalize">${cal.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</b><button data-a="cm" data-i="1" aria-label="Próximo mês" title="Próximo mês">${ico('chevron-down','ico--next')}</button></div><div class="grid-cal">${DAYS.map(d => `<div class="h">${d}</div>`).join('')}${cells}</div><h3>Próximos</h3>${upcoming.length ? upcoming.map(e => {const n = daysBetween(td, e.d); return `<div class="card"><div class="big" style="margin:0"><span>${esc(e.t)}</span><span class="badge ${n<0?'late':n<=3?'soon':''}">${n<0?'atrasado '+(-n)+'d':n===0?'hoje':'em '+n+'d'} · ${fmtDate(e.d)}</span></div></div>`;}).join('') : '<div class="msg">Sem prazos.</div>'}`;
}

/* =========================================================
   METAS CIENTÍFICAS (v198)
   Locke & Latham (meta específica + prazo) · WOOP (resultado,
   obstáculo, plano Se–Então) · Indicador semanal · Marcos ·
   Compras com aportes e ritmo mensal · Anos 2026 / 2027+.
   ========================================================= */
function goalKindMeta(id) {
  return (typeof GOAL_KINDS !== 'undefined' ? GOAL_KINDS : []).find(x => x.id === id) || {id:'milestone', n:'Marco / Projeto', short:'Marco', icon:'flag', desc:''};
}
function goalHorizonMeta(id) {
  return (typeof GOAL_HORIZONS !== 'undefined' ? GOAL_HORIZONS : []).find(x => x.id === id) || {id:'year', n:'Anual', short:'Anual', order:2};
}
function goalConfMeta(id) {
  return (typeof GOAL_CONFIDENCE !== 'undefined' ? GOAL_CONFIDENCE : []).find(x => x.id === id) || {id:'on_track', n:'No trilho', color:'var(--ok)'};
}
function safeGoalUrl(url) {
  const s = String(url || '').trim();
  return /^https?:\/\//i.test(s) ? s : '';
}
function goalYearsList(goals) {
  const curY = new Date().getFullYear();
  const base = new Set([curY, curY + 1, curY + 2]);
  (goals || []).forEach(g => {
    const y = goalEffectiveYear(g);
    if (y && y >= 2020 && y <= 2100) base.add(y);
  });
  return [...base].sort((a, b) => a - b);
}
function goalMatchesFilter(g) {
  if (!g) return false;
  const f = goalFilter || {year:'all', horizon:'all', kind:'all', area:'', status:'active', text:''};
  const st = g.status || 'active';
  if (f.status === 'active') {
    if (st !== 'active' && st !== 'paused') return false;
  } else if (f.status !== 'all' && st !== f.status) {
    return false;
  }
  if (f.year !== 'all') {
    const y = goalEffectiveYear(g);
    if (f.year === 'none') { if (y) return false; }
    else if (String(y || '') !== String(f.year)) return false;
  }
  if (f.horizon !== 'all' && g.horizon !== f.horizon) return false;
  if (f.kind !== 'all' && g.kind !== f.kind) return false;
  if (f.area && g.area !== f.area) return false;
  if (f.text && String(f.text).trim()) {
    const nq = normalize(f.text);
    const hay = normalize([g.t, g.outcome, g.obstacle, g.ifThen, g.area ? areaLabel(g.area) : '', g.unit, g.leadAction, String(goalEffectiveYear(g) || '')].join(' '));
    if (!hay.includes(nq)) return false;
  }
  return true;
}
function goalComposerHtml(allGoals, inSheet) {
  const curY = new Date().getFullYear();
  const gdv = (k, def) => draftHas('goal:' + k) ? draftGet('goal:' + k) : (def == null ? '' : String(def));
  const dk = gdv('kind', goalDraftKind || 'milestone') || 'milestone';
  goalDraftKind = dk;
  const areas = getAreas();
  const skills = alive(S.skills).filter(s => !s.archived);
  const parents = allGoals.filter(g => g.status !== 'archived' && !g.parentId);
  const kindBtns = GOAL_KINDS.map(k => `<button type="button" class="goal-kind-pill${dk === k.id ? ' on' : ''}" data-a="goalDraftKind" data-kind="${esc(k.id)}" aria-pressed="${dk === k.id}">${ico(k.icon)}<span>${esc(k.short)}</span></button>`).join('');

  const targetVal = gdv('targetVal');
  const currentVal = gdv('currentVal');
  const currency = gdv('currency', 'BRL') || 'BRL';
  const urlVal = gdv('url');
  const unitVal = gdv('unit');
  const leadAction = gdv('leadAction');
  const leadPerWeek = gdv('leadPerWeek', dk === 'habit' ? '3' : '0');
  const skillVal = gdv('skillId');
  const msVal = gdv('milestones');
  const yearVal = draftHas('goal:year') ? draftGet('goal:year') : String(curY);
  const horizonVal = gdv('horizon', 'quarter') || 'quarter';
  const areaVal = gdv('area');
  const dueVal = gdv('due');
  const titleVal = gdv('t');
  const outcomeVal = gdv('outcome');
  const obstacleVal = gdv('obstacle');
  const ifThenVal = gdv('ifThen');
  const parentVal = gdv('parentId');
  const hasDraft = !!(titleVal || outcomeVal || obstacleVal || ifThenVal || msVal || targetVal || leadAction || urlVal || unitVal);

  let typeFields = '';
  if (dk === 'purchase') {
    typeFields = `<label>Valor alvo<input id="gTargetVal" data-draft="goal:targetVal" type="number" step="0.01" min="0" value="${esc(targetVal)}" placeholder="Ex.: 4500"></label>
      <label>Já guardado<input id="gCurrentVal" data-draft="goal:currentVal" type="number" step="0.01" min="0" value="${esc(currentVal)}" placeholder="0"></label>
      <label>Moeda<select id="gCurrency" data-draft="goal:currency">${selOptions(Object.keys(CURRENCIES).map(c => [c, CURRENCIES[c].sym + ' ' + c]), currency)}</select></label>
      <label>Link (opcional)<input id="gUrl" data-draft="goal:url" type="url" value="${esc(urlVal)}" placeholder="https://..."></label>`;
  } else if (dk === 'numeric') {
    typeFields = `<label>Valor alvo<input id="gTargetVal" data-draft="goal:targetVal" type="number" step="0.01" min="0" value="${esc(targetVal)}" placeholder="Ex.: 12"></label>
      <label>Valor atual<input id="gCurrentVal" data-draft="goal:currentVal" type="number" step="0.01" min="0" value="${esc(currentVal)}" placeholder="0"></label>
      <label>Unidade<input id="gUnit" data-draft="goal:unit" value="${esc(unitVal)}" placeholder="Ex.: clientes, livros, vídeos"></label>`;
  } else if (dk === 'habit') {
    typeFields = `<label class="full">Ação semanal (o que você controla)<input id="gLeadAction" data-draft="goal:leadAction" value="${esc(leadAction)}" placeholder="Ex.: Estudar 45min de animação"></label>
      <label>Vezes por semana<input id="gLeadPerWeek" data-draft="goal:leadPerWeek" type="number" min="1" max="14" value="${esc(leadPerWeek || '3')}"></label>`;
  } else if (dk === 'learning') {
    typeFields = `<label>Habilidade ligada<select id="gSkillId" data-draft="goal:skillId"><option value="">—</option>${skills.map(s => `<option value="${esc(s.id)}"${skillVal === s.id ? ' selected' : ''}>${esc(s.n)}</option>`).join('')}</select></label>
      <label class="full">Primeiros marcos (1 por linha)<textarea id="gInitMilestones" data-draft="goal:milestones" rows="2" placeholder="Concluir módulo 1&#10;Fazer projeto prático">${esc(msVal)}</textarea></label>`;
  } else {
    typeFields = `<label class="full">Primeiros marcos (1 por linha)<textarea id="gInitMilestones" data-draft="goal:milestones" rows="2" placeholder="Definir escopo&#10;Entregar versão inicial">${esc(msVal)}</textarea></label>`;
  }

  const head = inSheet ? '' : `<div class="goal-composer-head">
      <div><b>Nova meta</b></div>
      <button type="button" class="btn-sm" data-a="goalToggleAdd" aria-label="Recolher criação de meta" title="Recolher (rascunho fica salvo)">${ico('x')}</button>
    </div>`;
  const inner = `${head}
    <div class="goal-kind-picker" role="group" aria-label="Tipo de meta">${kindBtns}</div>
    <div class="form">
      <label class="full">Título claro e específico<input id="gn" data-draft="goal:t" value="${esc(titleVal)}" placeholder="${dk === 'purchase' ? 'Ex.: Comprar monitor 4K para edição' : dk === 'habit' ? 'Ex.: Praticar portfólio toda semana' : dk === 'numeric' ? 'Ex.: Fechar 5 clientes recorrentes' : 'Ex.: Lançar portfólio 2026 atualizado'}"></label>
      <label>Horizonte<select id="gHorizon" data-draft="goal:horizon">${selOptions(GOAL_HORIZONS.map(h => [h.id, h.n]), horizonVal)}</select></label>
      <label>Ano alvo<select id="gYear" data-draft="goal:year"><option value=""${yearVal === '' ? ' selected' : ''}>Sem ano</option>${[curY, curY + 1, curY + 2, curY + 3].map(y => `<option value="${y}"${yearVal === String(y) ? ' selected' : ''}>${y}</option>`).join('')}</select></label>
      <label>Área<select id="gArea" data-draft="goal:area"><option value="">—</option>${areas.map(a => `<option value="${esc(a.id)}"${areaVal === a.id ? ' selected' : ''}>${esc(a.n)}</option>`).join('')}</select></label>
      <label>Prazo exato<input id="gd" data-draft="goal:due" type="date" value="${esc(dueVal)}"></label>
      ${typeFields}
    </div>
    <details class="goal-woop-details" data-eid="goalWoopComposer"${openEdits.has('goalWoopComposer') ? ' open' : ''}>
      <summary>${ico('sparkle')} WOOP e ritmo semanal</summary>
      <div class="form" style="margin-top:8px">
        <label class="full">Resultado desejado (por que importa?)<input id="gOutcome" data-draft="goal:outcome" value="${esc(outcomeVal)}" placeholder="O que melhora de verdade quando você conseguir?"></label>
        <label class="full">Principal obstáculo interno/externo<input id="gObstacle" data-draft="goal:obstacle" value="${esc(obstacleVal)}" placeholder="Ex.: Cansaço no fim do dia, falta de foco..."></label>
        <label class="full">Plano Se–Então (WOOP)<input id="gIfThen" data-draft="goal:ifThen" value="${esc(ifThenVal)}" placeholder="Ex.: Se eu sentir cansaço às 18h, então faço só 15min antes de parar."></label>
        ${dk !== 'habit' ? `<label>Ação semanal<input id="gLeadAction" data-draft="goal:leadAction" value="${esc(leadAction)}" placeholder="Ex.: Guardar R$ 150 ou prospectar 3 estúdios"></label>
        <label>Vezes/semana<input id="gLeadPerWeek" data-draft="goal:leadPerWeek" type="number" min="0" max="14" value="${esc(leadPerWeek || '0')}"></label>` : ''}
        ${parents.length ? `<label class="full">Meta maior (pai, opcional)<select id="gParentId" data-draft="goal:parentId"><option value="">— Independente —</option>${parents.map(p => `<option value="${esc(p.id)}"${parentVal === p.id ? ' selected' : ''}>${esc(p.t)}</option>`).join('')}</select></label>` : ''}
      </div>
    </details>
    <div class="acts" style="margin-top:10px">
      <button type="button" class="goal-btn-primary${inSheet ? ' es-primary-btn' : ''}" data-a="gadd">${ico('plus')} Criar meta</button>
      ${inSheet ? '' : `<button type="button" data-a="goalToggleAdd">Recolher</button>`}
      ${hasDraft ? `<button type="button" class="goal-clear-link" data-a="goalDiscardDraft">Limpar rascunho</button>` : ''}
    </div>`;
  return inSheet ? inner : `<div class="card goal-composer">${inner}</div>`;
}
function buildGoalsCtx() {
  const allGoals = alive(S.goals).map(g => normalizeGoal(g)).filter(Boolean);
  const byId = {}, childrenOf = {}, projById = {}, skillById = {}, taskById = {};
  allGoals.forEach(g => { byId[g.id] = g; });
  allGoals.forEach(g => { if (g.parentId && byId[g.parentId]) (childrenOf[g.parentId] = childrenOf[g.parentId] || []).push(g); });
  const allProjs = alive(S.projects).filter(p => !p.archived && p.kind !== 'course');
  allProjs.forEach(p => { projById[p.id] = p; });
  const allSkills = alive(S.skills).filter(s => !s.archived);
  allSkills.forEach(s => { skillById[s.id] = s; });
  alive(S.tasks).forEach(t => { taskById[t.id] = t; });
  return {byId, childrenOf, allGoals, allProjs, allSkills, projById, skillById, taskById};
}
function goalProgressBlockHtml(g, prog, isDone) {
  const safeUrl = safeGoalUrl(g.url);
  const leadDone = g.leadAction ? goalWeekLeadCount(g) : 0;
  if (g.kind === 'habit') {
    const cons = goalWeeklyConsistency(g, 6);
    const target = Math.max(1, cons.target);
    const dots = Array.from({length: Math.min(target, 10)}, (_, i) => `<i class="goal-week-dot${i < leadDone ? ' hit' : ''}"></i>`).join('');
    const hist = cons.series.map(s => `<span class="goal-cons-bar${s.hit ? ' hit' : ''}${s.isCurrent ? ' cur' : ''}" title="${esc(fmtDate(s.week))}: ${s.count}/${s.target}"><i style="height:${Math.min(100, Math.round((s.count / s.target) * 100))}%"></i></span>`).join('');
    return `<div class="goal-habit-row">
      <div class="goal-habit-main">
        <div class="goal-week-dots" aria-label="${leadDone} de ${target} esta semana">${dots}<span class="goal-prog-label">${esc(prog.label)}</span></div>
        <div class="goal-prog-sub">${esc(prog.sublabel)}</div>
      </div>
      <div class="goal-cons-chart" aria-label="Consistência das últimas 6 semanas">${hist}</div>
      ${!isDone ? `<button type="button" class="goal-quick-plus" data-a="glead" data-id="${esc(g.id)}" title="Registrar +1 execução esta semana">${ico('plus')} 1</button>` : ''}
    </div>`;
  }
  const subWithPct = prog.sublabel ? `${prog.sublabel} · ${prog.pct}%` : `${prog.pct}%`;
  let out = `<div class="goal-prog-head"><span class="goal-prog-label">${esc(prog.label)}</span><span class="goal-prog-sub">${esc(subWithPct)}</span></div>
    ${bar(prog.pct, '', '')}`;
  if (!isDone && g.kind === 'purchase') {
    const openContrib = goalContribId === g.id;
    out += `<div class="goal-inline-ctrl">
      <button type="button" class="btn-sm" data-a="gcontrib" data-id="${esc(g.id)}" data-amt="100">+100</button>
      <button type="button" class="btn-sm" data-a="gcontrib" data-id="${esc(g.id)}" data-amt="500">+500</button>
      <button type="button" class="btn-sm" data-a="goalOpenContrib" data-id="${esc(g.id)}">${openContrib ? 'Fechar aporte' : '+ Aporte'}</button>
      ${safeUrl ? `<a class="btn-sm goal-ext-link" href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">Ver produto ↗</a>` : ''}
    </div>
    ${openContrib ? `<div class="goal-inline-form">
      <input id="gcAmt_${esc(g.id)}" data-draft="goalcard:cAmt:${esc(g.id)}" value="${esc(draftGet('goalcard:cAmt:' + g.id))}" type="number" step="0.01" placeholder="Valor (${esc(g.currency)})" aria-label="Valor do aporte">
      <input id="gcNote_${esc(g.id)}" data-draft="goalcard:cNote:${esc(g.id)}" value="${esc(draftGet('goalcard:cNote:' + g.id))}" type="text" placeholder="Nota (opcional)" aria-label="Nota do aporte">
      <button type="button" class="goal-btn-primary" data-a="gcontrib" data-id="${esc(g.id)}">Salvar</button>
    </div>` : ''}`;
  } else if (!isDone && g.kind === 'numeric') {
    out += `<div class="goal-inline-ctrl">
      <button type="button" class="btn-sm" data-a="gstep" data-id="${esc(g.id)}" data-delta="-1" aria-label="Diminuir 1">−1</button>
      <button type="button" class="btn-sm" data-a="gstep" data-id="${esc(g.id)}" data-delta="1" aria-label="Aumentar 1">+1</button>
      <button type="button" class="btn-sm" data-a="gstep" data-id="${esc(g.id)}" data-delta="5" aria-label="Aumentar 5">+5</button>
    </div>`;
  } else if (!isDone && prog.mode === 'manual') {
    out += `<input type="range" min="0" max="100" step="5" value="${g.p}" data-p="goals:${esc(g.id)}:p" aria-label="Progresso de ${esc(g.t)}">`;
  }
  return out;
}
function goalWoopSummaryHtml(g) {
  const obsTrim = (g.obstacle || '').trim();
  const ifTrim = (g.ifThen || '').trim();
  if (obsTrim && ifTrim) {
    if (/^se\b/i.test(ifTrim)) {
      return `<div class="goal-woop-strip"><b>Obstáculo:</b> ${esc(obsTrim)} · <b>Plano:</b> ${esc(ifTrim)}</div>`;
    }
    const obsClean = obsTrim.replace(/^se\s+/i, '');
    const ifClean = ifTrim.replace(/^ent[aã]o\s+/i, '');
    return `<div class="goal-woop-strip"><b>Se</b> ${esc(obsClean)} <b>→ então</b> ${esc(ifClean)}</div>`;
  }
  if (obsTrim) return `<div class="goal-woop-strip"><b>Obstáculo:</b> ${esc(obsTrim)}</div>`;
  if (ifTrim) return `<div class="goal-woop-strip"><b>Plano:</b> ${esc(ifTrim)}</div>`;
  return '';
}
function goalDetailsBodyHtml(g, ctx, inSheet) {
  const prog = goalProgress(g);
  const clarity = goalClarity(g);
  const yr = goalEffectiveYear(g);
  const isDone = g.status === 'done';
  const isPaused = g.status === 'paused';
  const ms = (g.milestones || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  const parent = g.parentId ? ctx.byId[g.parentId] : null;
  const children = ctx.childrenOf[g.id] || [];
  const linkedProjs = (g.projectIds || []).map(id => ctx.projById[id]).filter(Boolean);
  const linkedSkills = (g.skillIds || []).map(id => ctx.skillById[id]).filter(Boolean);
  const linkedTasks = (g.taskIds || []).map(id => ctx.taskById[id]).filter(Boolean);
  const doneTasks = linkedTasks.filter(t => t.done).length;
  const leadDone = g.leadAction ? goalWeekLeadCount(g) : 0;
  const leadTarget = Math.max(0, Math.round(num(g.leadPerWeek)));
  const woopHtml = goalWoopSummaryHtml(g);
  const linksSummary = [
    parent ? `<span class="tag">${ico('target')} ${esc(parent.t)}</span>` : '',
    children.length ? `<span class="tag">${children.length} submeta${children.length === 1 ? '' : 's'}</span>` : '',
    linkedProjs.length ? `<span class="tag">${ico('folder')} ${linkedProjs.length} projeto${linkedProjs.length === 1 ? '' : 's'}</span>` : '',
    linkedSkills.length ? `<span class="tag">${ico('sparkle')} ${esc(linkedSkills[0].n)}${linkedSkills.length > 1 ? ' +' + (linkedSkills.length - 1) : ''}</span>` : '',
    linkedTasks.length ? `<span class="tag">${ico('check')} ${doneTasks}/${linkedTasks.length} tarefas</span>` : '',
    (g.checkIns || []).length ? `<span class="tag">${ico('checklist')} ${(g.checkIns || []).length} check-in${(g.checkIns || []).length === 1 ? '' : 's'}</span>` : ''
  ].filter(Boolean).join('');
  const msRows = ms.map((m, mi) => `<div class="sub">
    <button type="button" class="chk s" data-a="gmtog" data-id="${esc(g.id)}" data-m="${esc(m.id)}" title="${m.d ? 'Reabrir marco' : 'Concluir marco'}">${m.d ? '✓' : ''}</button>
    <span class="sub-txt${m.d ? ' x' : ''}" contenteditable="true" data-gmedit="${esc(g.id)}:${esc(m.id)}">${esc(m.t)}</span>
    ${!m.d ? `<button type="button" class="btn-sm" data-a="gmToTask" data-id="${esc(g.id)}" data-m="${esc(m.id)}" title="Criar tarefa hoje">→ Hoje</button>` : ''}
    <button type="button" class="btn-sm" data-a="gmup" data-id="${esc(g.id)}" data-m="${esc(m.id)}" data-i="${mi}" aria-label="Subir marco">${ico('arrow-up')}</button>
    <button type="button" class="btn-sm" data-a="gmdown" data-id="${esc(g.id)}" data-m="${esc(m.id)}" data-i="${mi}" aria-label="Descer marco">${ico('arrow-down')}</button>
    <button type="button" class="btn-sm sub-del" data-a="gmdel" data-id="${esc(g.id)}" data-m="${esc(m.id)}" aria-label="Excluir marco">${ico('x')}</button>
  </div>`).join('');
  const availableProjs = ctx.allProjs.filter(p => !(g.projectIds || []).includes(p.id));
  const availableSkills = ctx.allSkills.filter(s => !(g.skillIds || []).includes(s.id));
  const curY = new Date().getFullYear();
  const yrOptions = [...new Set([curY, curY + 1, curY + 2].concat(yr ? [yr] : []))].sort((a, b) => a - b);
  const editFieldsHtml = `<div class="form" style="margin-top:8px">
    <label class="full">Título<input data-p="goals:${esc(g.id)}:t" value="${esc(g.t)}"></label>
    <label>Tipo<select data-p="goals:${esc(g.id)}:kind">${selOptions(GOAL_KINDS.map(k => [k.id, k.n]), g.kind)}</select></label>
    <label>Horizonte<select data-p="goals:${esc(g.id)}:horizon">${selOptions(GOAL_HORIZONS.map(h => [h.id, h.n]), g.horizon)}</select></label>
    <label>Ano alvo<select data-p="goals:${esc(g.id)}:year"><option value="">Sem ano</option>${yrOptions.map(y => `<option value="${y}" ${yr === y ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
    <label>Área<select data-p="goals:${esc(g.id)}:area"><option value="">—</option>${selOptions(getAreas().map(a => [a.id, a.n]), g.area)}</select></label>
    <label>Prazo<input type="date" data-p="goals:${esc(g.id)}:due" value="${esc(g.due || '')}"></label>
    <label>Confiança<select data-p="goals:${esc(g.id)}:confidence">${selOptions(GOAL_CONFIDENCE.map(c => [c.id, c.n]), g.confidence)}</select></label>
    ${g.kind === 'purchase' || g.kind === 'numeric' ? `<label>Alvo<input type="number" step="0.01" min="0" data-p="goals:${esc(g.id)}:targetVal" value="${g.targetVal || 0}"></label>
    <label>Atual<input type="number" step="0.01" min="0" data-p="goals:${esc(g.id)}:currentVal" value="${g.currentVal || 0}"></label>` : ''}
    ${g.kind === 'purchase' ? `<label>Moeda<select data-p="goals:${esc(g.id)}:currency">${selOptions(Object.keys(CURRENCIES).map(c => [c, CURRENCIES[c].sym + ' ' + c]), g.currency)}</select></label>
    <label>Link<input type="url" data-p="goals:${esc(g.id)}:url" value="${esc(g.url || '')}" placeholder="https://..."></label>` : ''}
    ${g.kind === 'numeric' ? `<label>Unidade<input data-p="goals:${esc(g.id)}:unit" value="${esc(g.unit || '')}" placeholder="clientes, livros..."></label>` : ''}
    <label class="full">Resultado desejado (WOOP)<input data-p="goals:${esc(g.id)}:outcome" value="${esc(g.outcome || '')}" placeholder="Por que essa meta importa?"></label>
    <label class="full">Obstáculo principal (WOOP)<input data-p="goals:${esc(g.id)}:obstacle" value="${esc(g.obstacle || '')}" placeholder="O que costuma te travar?"></label>
    <label class="full">Plano Se–Então (WOOP)<input data-p="goals:${esc(g.id)}:ifThen" value="${esc(g.ifThen || '')}" placeholder="Se acontecer X, então farei Y."></label>
    <label>Ação semanal (Lead)<input data-p="goals:${esc(g.id)}:leadAction" value="${esc(g.leadAction || '')}" placeholder="O que você faz toda semana"></label>
    <label>Vezes/semana<input type="number" min="0" max="14" data-p="goals:${esc(g.id)}:leadPerWeek" value="${g.leadPerWeek || 0}"></label>
    <label class="full">Meta maior (pai)<select data-p="goals:${esc(g.id)}:parentId"><option value="">— Independente —</option>${ctx.allGoals.filter(x => x.id !== g.id && !x.parentId).map(x => `<option value="${esc(x.id)}" ${g.parentId === x.id ? 'selected' : ''}>${esc(x.t)}</option>`).join('')}</select></label>
  </div>`;
  const leadExtra = (g.kind !== 'habit' && g.leadAction)
    ? `<div class="goal-lead-strip"><span class="goal-lead-txt">${ico('repeat')} <b>${esc(g.leadAction)}</b> · ${leadDone}${leadTarget ? '/' + leadTarget : ''} esta semana</span>${!isDone ? `<button type="button" class="btn-sm" data-a="glead" data-id="${esc(g.id)}">+1</button>` : ''}</div>`
    : '';
  const summaryTop = [
    g.outcome ? `<div class="goal-outcome" style="margin-top:0">${esc(g.outcome)}</div>` : '',
    woopHtml,
    leadExtra,
    linksSummary ? `<div class="goal-links-row">${linksSummary}</div>` : ''
  ].filter(Boolean).join('');
  const milestonesSec = `<div class="goal-det-sec">
    <div class="goal-subhead">${ico('flag')} Marcos (${prog.milestonesDone}/${ms.length})</div>
    ${ms.length ? `<div class="subs">${msRows}</div>` : '<div class="msg">Quebre em passos pequenos e verificáveis.</div>'}
    <div class="add" style="margin-top:6px">
      <input data-gmadd="${esc(g.id)}" data-draft="goalcard:msAdd:${esc(g.id)}" value="${esc(draftGet('goalcard:msAdd:' + g.id))}" placeholder="Novo marco (Enter)">
      <button type="button" data-a="gmadd" data-id="${esc(g.id)}" aria-label="Adicionar marco">${ico('plus')}</button>
    </div>
  </div>`;
  const linksSec = `<div class="goal-det-sec">
    <div class="goal-subhead">${ico('folder')} Vínculos</div>
    <div class="goal-link-chips">
      ${linkedProjs.map(p => `<span class="tag">${ico('folder')} ${esc(p.n)} <button type="button" class="goal-chip-x" data-a="gUnlinkProj" data-id="${esc(g.id)}" data-ref="${esc(p.id)}" aria-label="Remover projeto">×</button></span>`).join('')}
      ${linkedSkills.map(s => `<span class="tag">${ico('sparkle')} ${esc(s.n)} <button type="button" class="goal-chip-x" data-a="gUnlinkSkill" data-id="${esc(g.id)}" data-ref="${esc(s.id)}" aria-label="Remover habilidade">×</button></span>`).join('')}
    </div>
    <div class="goal-link-pickers">
      ${availableProjs.length ? `<select id="gAddProj_${esc(g.id)}" aria-label="Vincular projeto"><option value="">+ Projeto…</option>${availableProjs.map(p => `<option value="${esc(p.id)}">${esc(p.n)}</option>`).join('')}</select><button type="button" class="btn-sm" data-a="gLinkProj" data-id="${esc(g.id)}">Ligar</button>` : ''}
      ${availableSkills.length ? `<select id="gAddSkill_${esc(g.id)}" aria-label="Vincular habilidade"><option value="">+ Habilidade…</option>${availableSkills.map(s => `<option value="${esc(s.id)}">${esc(s.n)}</option>`).join('')}</select><button type="button" class="btn-sm" data-a="gLinkSkill" data-id="${esc(g.id)}">Ligar</button>` : ''}
    </div>
  </div>`;
  const contribsSec = (g.contributions || []).length ? `<div class="goal-det-sec">
    <div class="goal-subhead">${ico('wallet')} Aportes (${g.contributions.length})</div>
    <div class="goal-mini-list">${g.contributions.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 6).map(c => `<div class="goal-mini-row"><span>${esc(fmtDate(c.date))} ${c.note ? '· ' + esc(c.note) : ''}</span><b>${esc(fmtMoney(c.amount, g.currency))}</b></div>`).join('')}</div>
  </div>` : '';
  const checkInsSec = (g.checkIns || []).length ? `<div class="goal-det-sec">
    <div class="goal-subhead">${ico('history')} Check-ins (${g.checkIns.length})</div>
    <div class="goal-mini-list">${g.checkIns.slice().sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 6).map(c => {
      const liveMins = (c && c.taskId && ctx.taskById[c.taskId] && typeof taskMinutesForGoal === 'function')
        ? taskMinutesForGoal(ctx.taskById[c.taskId])
        : Math.max(0, Math.round(num(c && c.minutes) || 0));
      const durTxt = (liveMins > 0 && typeof fmtHoursMin === 'function') ? ' · ' + fmtHoursMin(liveMins) : '';
      return `<div class="goal-mini-row"><span>${new Date(c.at).toLocaleDateString('pt-BR')} · ${esc(goalConfMeta(c.confidence).n)}${durTxt}${c.note ? ' — ' + esc(c.note) : ''}</span><b>${c.p}%</b></div>`;
    }).join('')}</div>
  </div>` : '';
  const claritySec = `<div class="goal-clarity-box">
    <div class="goal-subhead">${ico('sparkle')} Checklist científico (${clarity.score}/5)</div>
    <div class="goal-clarity-grid">${clarity.items.map(it => `<div class="goal-cl-item${it.ok ? ' ok' : ''}" title="${esc(it.tip)}">${ico(it.ok ? 'check' : 'alert')}<span>${esc(it.label)}</span></div>`).join('')}</div>
  </div>`;
  if (inSheet) {
    return `${summaryTop ? `<div class="es-section">${summaryTop}</div>` : ''}
      <div class="es-section">${milestonesSec}</div>
      <div class="es-section">${linksSec}</div>
      ${contribsSec ? `<div class="es-section">${contribsSec}</div>` : ''}
      ${checkInsSec ? `<div class="es-section">${checkInsSec}</div>` : ''}
      <div class="es-section">${claritySec}</div>
      <details class="es-edit-details" data-eid="ge_${esc(g.id)}" ${openEdits.has('ge_' + g.id) ? 'open' : ''}>
        <summary>${ico('edit')} Editar campos da meta</summary>
        ${editFieldsHtml}
      </details>
      <div class="es-footer-acts">
        ${!isDone ? `<button type="button" class="es-sec" data-a="gpause" data-id="${esc(g.id)}">${isPaused ? 'Retomar' : 'Pausar'}</button>` : ''}
        <button type="button" class="es-sec" data-a="garch" data-id="${esc(g.id)}">${g.status === 'archived' ? 'Restaurar' : 'Arquivar'}</button>
        <button type="button" class="btn-danger-ghost" data-a="gdel" data-id="${esc(g.id)}" aria-label="Excluir meta">${ico('trash')} Excluir</button>
      </div>`;
  }
  return `<div class="goal-det-body">
    ${summaryTop}
    ${claritySec}
    ${editFieldsHtml}
    ${milestonesSec}
    ${linksSec}
    ${contribsSec}
    ${checkInsSec}
    <div class="acts goal-det-acts">
      ${!isDone ? `<button type="button" data-a="gpause" data-id="${esc(g.id)}">${isPaused ? 'Retomar' : 'Pausar'}</button>` : ''}
      <button type="button" data-a="garch" data-id="${esc(g.id)}">${g.status === 'archived' ? 'Restaurar' : 'Arquivar'}</button>
      <button type="button" class="proj-del" data-a="gdel" data-id="${esc(g.id)}" aria-label="Excluir meta">${ico('trash')} Excluir</button>
    </div>
  </div>`;
}
function goalCardHtml(g, ctx) {
  const km = goalKindMeta(g.kind);
  const hm = goalHorizonMeta(g.horizon);
  const cm = goalConfMeta(g.confidence);
  const prog = goalProgress(g);
  const clarity = goalClarity(g);
  const yr = goalEffectiveYear(g);
  const stale = goalStaleDays(g);
  const isDone = g.status === 'done';
  const isPaused = g.status === 'paused';
  const aCol = g.area ? areaColor(g.area) : 'var(--ac)';
  const ms = (g.milestones || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  const nextMs = ms.find(m => !m.d) || null;
  const leadDone = g.leadAction ? goalWeekLeadCount(g) : 0;
  const leadTarget = Math.max(0, Math.round(num(g.leadPerWeek)));
  const dueBadge = (!isDone && g.due && isIsoDate(g.due))
    ? (() => {
        const d = daysBetween(iso(new Date()), g.due);
        return `<span class="badge ${d < 0 ? 'late' : d <= 14 ? 'soon' : ''}">${d < 0 ? 'atrasada ' + (-d) + 'd' : d === 0 ? 'vence hoje' : fmtDate(g.due) + ' (' + d + 'd)'}</span>`;
      })()
    : (g.due ? `<span class="badge">${fmtDate(g.due)}</span>` : '');
  const bodyProgress = goalProgressBlockHtml(g, prog, isDone);
  const nextMsHtml = (!isDone && nextMs)
    ? `<div class="goal-next-ms">
        <button type="button" class="chk s" data-a="gmtog" data-id="${esc(g.id)}" data-m="${esc(nextMs.id)}" aria-label="Concluir próximo marco"></button>
        <span class="goal-next-ms-txt"><b>Próximo marco:</b> ${esc(nextMs.t)}${nextMs.due ? ` · ${fmtDate(nextMs.due)}` : ''}</span>
        <button type="button" class="btn-sm" data-a="gmToTask" data-id="${esc(g.id)}" data-m="${esc(nextMs.id)}" title="Mandar marco para Hoje">→ Hoje</button>
      </div>`
    : '';
  const leadStrip = (g.kind !== 'habit' && g.leadAction)
    ? `<div class="goal-lead-strip">
        <span class="goal-lead-txt">${ico('repeat')} <b>${esc(g.leadAction)}</b> · ${leadDone}${leadTarget ? '/' + leadTarget : ''} esta semana</span>
        ${!isDone ? `<button type="button" class="btn-sm" data-a="glead" data-id="${esc(g.id)}">+1</button>` : ''}
      </div>`
    : '';
  const oneStrip = nextMsHtml || leadStrip;
  const checkInOpen = goalCheckInId === g.id;
  const checkInHtml = checkInOpen ? `<div class="goal-inline-form goal-checkin-form">
    <select id="gciConf_${esc(g.id)}" aria-label="Confiança na meta">${GOAL_CONFIDENCE.map(c => `<option value="${esc(c.id)}" ${g.confidence === c.id ? 'selected' : ''}>${esc(c.n)}</option>`).join('')}</select>
    <input id="gciNote_${esc(g.id)}" data-draft="goalcard:ciNote:${esc(g.id)}" value="${esc(draftGet('goalcard:ciNote:' + g.id))}" type="text" placeholder="O que avançou ou travou?" aria-label="Nota do check-in">
    <button type="button" class="goal-btn-primary" data-a="gcheckin" data-id="${esc(g.id)}">Registrar</button>
    <button type="button" class="btn-sm" data-a="goalCloseInline">Cancelar</button>
  </div>` : '';
  const inSheet = !!(entitySheet && entitySheet.kind === 'goal' && entitySheet.id === g.id);
  const detailsHtml = inSheet ? '' : `<details class="goal-details" data-eid="ge_${esc(g.id)}" ${openEdits.has('ge_' + g.id) ? 'open' : ''}>
      <summary>${ico('chevron-down', 'goal-det-chev')} Detalhes, marcos e ciência (${clarity.score}/5)</summary>
      ${goalDetailsBodyHtml(g, ctx, false)}
    </details>`;
  return `<article class="card goal-card${isDone ? ' is-done' : ''}${isPaused ? ' is-paused' : ''}${g.pinned && !isDone ? ' is-pinned' : ''}" data-goal-card="${esc(g.id)}" style="--c:${aCol}">
    <div class="goal-card-head">
      <div class="goal-card-title-wrap">
        <h3 class="goal-title">${esc(g.t || '(Sem título)')}</h3>
        <div class="goal-meta-line">
          <span class="goal-kind-badge">${ico(km.icon)} ${esc(km.short)}</span>
          <span class="tag">${esc(hm.short)}${yr ? ' · ' + yr : ''}</span>
          ${g.area ? `<span class="tag tag-area" style="--c:${aCol}">${esc(areaLabel(g.area))}</span>` : ''}
          ${!isDone ? `<span class="goal-conf-pill" style="--gc:${cm.color}"><i></i>${esc(cm.n)}</span>` : '<span class="goal-conf-pill" style="--gc:var(--ok)"><i></i>Concluída</span>'}
          ${dueBadge}
          ${stale >= 14 && !isDone ? `<span class="badge soon">${stale}d sem check-in</span>` : ''}
        </div>
      </div>
      <div class="goal-head-acts">
        ${!isDone ? `<button type="button" class="goal-icon-btn${g.pinned ? ' on' : ''}" data-a="gpin" data-id="${esc(g.id)}" title="${g.pinned ? 'Tirar do foco' : 'Fixar no foco (até 3)'}" aria-label="${g.pinned ? 'Tirar do foco' : 'Fixar no foco'}">${ico('star', g.pinned ? 'ico--on' : '')}</button>` : ''}
        ${isDone
          ? `<button type="button" class="goal-icon-btn on" data-a="greopen" data-id="${esc(g.id)}" title="Reabrir meta" aria-label="Reabrir meta">${ico('repeat')}</button>`
          : `<button type="button" class="goal-icon-btn goal-done-btn" data-a="gdone" data-id="${esc(g.id)}" title="Concluir meta" aria-label="Concluir meta">${ico('check')}</button>`}
      </div>
    </div>
    <div class="goal-body">
      ${bodyProgress}
      ${oneStrip}
    </div>
    <div class="goal-card-foot">
      ${!isDone ? `<button type="button" class="btn-sm" data-a="gToTask" data-id="${esc(g.id)}">${ico('plus')} Tarefa hoje</button>` : ''}
      ${!isDone ? `<button type="button" class="btn-sm" data-a="goalOpenCheckIn" data-id="${esc(g.id)}">${ico('checklist')} Check-in</button>` : ''}
      <span class="goal-foot-spacer"></span>
      <button type="button" class="btn-sm goal-mobile-det-btn" data-a="openGoalSheet" data-id="${esc(g.id)}">Detalhes</button>
    </div>
    ${checkInHtml}
    ${detailsHtml}
  </article>`;
}
function viewGoals() {
  const ctx = buildGoalsCtx();
  const allGoals = ctx.allGoals;
  const f = goalFilter || {year:'all', horizon:'all', kind:'all', area:'', status:'active', text:''};
  const years = goalYearsList(allGoals);
  const activeAll = allGoals.filter(g => g.status !== 'done' && g.status !== 'archived');
  const pinnedAll = activeAll.filter(g => g.pinned);
  const onTrackCount = activeAll.filter(g => g.confidence === 'on_track').length;
  const attentionCount = activeAll.filter(g => g.confidence !== 'on_track').length;
  const doneCount = allGoals.filter(g => g.status === 'done').length;
  const weekLeadTotal = activeAll.reduce((sum, g) => sum + goalWeekLeadCount(g), 0);

  const filtered = allGoals.filter(goalMatchesFilter);
  const filteredPinned = f.status === 'active' ? filtered.filter(g => g.pinned && g.status !== 'done' && g.status !== 'archived') : [];
  const filteredRest = filtered.filter(g => !filteredPinned.includes(g));

  const hasNoYear = allGoals.some(g => !goalEffectiveYear(g));
  const activeSecLabels = [];
  if (f.status !== 'active') activeSecLabels.push(({done:'Concluídas',paused:'Pausadas',archived:'Arquivadas',all:'Todas'})[f.status] || f.status);
  if (f.horizon !== 'all') activeSecLabels.push(goalHorizonMeta(f.horizon).short);
  if (f.kind !== 'all') activeSecLabels.push(goalKindMeta(f.kind).short);
  if (f.area) activeSecLabels.push(areaLabel(f.area));
  const activeSecFilters = activeSecLabels.length;

  const yearBar = `<div class="goal-year-bar" role="group" aria-label="Filtrar por ano">
    <button type="button" class="goal-chip${f.year === 'all' ? ' on' : ''}" data-a="goalFilterYear" data-v="all">Todos</button>
    ${years.map(y => `<button type="button" class="goal-chip${String(f.year) === String(y) ? ' on' : ''}" data-a="goalFilterYear" data-v="${y}">${y}</button>`).join('')}
    ${(hasNoYear || f.year === 'none') ? `<button type="button" class="goal-chip${f.year === 'none' ? ' on' : ''}" data-a="goalFilterYear" data-v="none">Sem ano</button>` : ''}
  </div>`;

  const controlsBar = `<div class="goal-controls-bar">
    ${yearBar}
    <button type="button" class="goal-filter-toggle${goalFiltersOpen || activeSecFilters ? ' on' : ''}" data-a="goalToggleFilters" aria-expanded="${goalFiltersOpen}" aria-controls="goalFilterDrawer">${ico('sliders')}<span>Filtros</span>${activeSecFilters ? `<span class="goal-filter-badge">${activeSecFilters}</span>` : ''}</button>
  </div>`;

  const activeFiltersStrip = (!goalFiltersOpen && activeSecFilters > 0)
    ? `<div class="goal-active-filters" role="status"><span>${activeSecLabels.map(x => `<b>${esc(x)}</b>`).join(' · ')}</span><button type="button" class="goal-clear-link" data-a="goalClearFilters">Limpar</button></div>`
    : '';

  const filtersDrawer = goalFiltersOpen ? `<div class="goal-filter-drawer" id="goalFilterDrawer">
    <div class="goal-filter-row"><span class="goal-filter-lbl">Status</span><div class="goal-pill-scroll" role="group" aria-label="Status">
      ${[['active','Ativas'],['done','Concluídas'],['paused','Pausadas'],['archived','Arquivadas'],['all','Todas']].map(([v, l]) => `<button type="button" class="goal-chip${f.status === v ? ' on' : ''}" data-a="goalFilterStatus" data-v="${v}">${l}</button>`).join('')}
    </div></div>
    <div class="goal-filter-row"><span class="goal-filter-lbl">Horizonte</span><div class="goal-pill-scroll" role="group" aria-label="Horizonte">
      <button type="button" class="goal-chip${f.horizon === 'all' ? ' on' : ''}" data-a="goalFilterHorizon" data-v="all">Todos</button>
      ${GOAL_HORIZONS.map(h => `<button type="button" class="goal-chip${f.horizon === h.id ? ' on' : ''}" data-a="goalFilterHorizon" data-v="${h.id}">${esc(h.short)}</button>`).join('')}
    </div></div>
    <div class="goal-filter-row"><span class="goal-filter-lbl">Tipo</span><div class="goal-pill-scroll" role="group" aria-label="Tipo">
      <button type="button" class="goal-chip${f.kind === 'all' ? ' on' : ''}" data-a="goalFilterKind" data-v="all">Todos</button>
      ${GOAL_KINDS.map(k => `<button type="button" class="goal-chip${f.kind === k.id ? ' on' : ''}" data-a="goalFilterKind" data-v="${k.id}">${ico(k.icon)} ${esc(k.short)}</button>`).join('')}
    </div></div>
    <div class="goal-filter-row goal-filter-row--area">
      <select id="goalFilterArea" aria-label="Filtrar por área"><option value="">Todas áreas</option>${getAreas().map(a => `<option value="${esc(a.id)}" ${f.area === a.id ? 'selected' : ''}>${esc(a.n)}</option>`).join('')}</select>
      ${(activeSecFilters || f.year !== 'all') ? `<button type="button" class="btn-sm goal-clear-btn" data-a="goalClearFilters">${ico('x')} Limpar filtros</button>` : ''}
    </div>
  </div>` : '';

  const kpis = `<div class="goal-kpis">
    <div class="kpi"><div class="kpi-label">Foco</div><div class="kpi-value">${pinnedAll.length}/3</div></div>
    <div class="kpi"><div class="kpi-label">No trilho</div><div class="kpi-value" style="color:var(--ok)">${onTrackCount}</div></div>
    <div class="kpi"><div class="kpi-label">Atenção</div><div class="kpi-value" style="color:${attentionCount ? 'var(--wr)' : 'var(--mu)'}">${attentionCount}</div></div>
    <div class="kpi"><div class="kpi-label">Sem./Feitas</div><div class="kpi-value">${weekLeadTotal}/${doneCount}</div></div>
  </div>`;

  let listHtml = '';
  if (!filtered.length) {
    const emptyTemplates = !allGoals.length
      ? `<div class="goal-templates">
          <button type="button" class="goal-tpl" data-a="gTemplate" data-tpl="purchase">${ico('wallet')}<b>Compra planejada 2026</b><span>Valor alvo, aportes e ritmo mensal</span></button>
          <button type="button" class="goal-tpl" data-a="gTemplate" data-tpl="quarter">${ico('target')}<b>Meta de 90 dias</b><span>Marcos claros + plano Se–Então</span></button>
          <button type="button" class="goal-tpl" data-a="gTemplate" data-tpl="habit">${ico('repeat')}<b>Hábito semanal</b><span>Consistência visual de 6 semanas</span></button>
          <button type="button" class="goal-tpl" data-a="gTemplate" data-tpl="career">${ico('sparkle')}<b>Visão 2026–2027</b><span>Meta maior com habilidade ligada</span></button>
        </div>`
      : '';
    listHtml = `<div class="goal-empty">${motif() ? `<div class="empty-motif" aria-hidden="true">${motif()}</div>` : ''}
      <p>${allGoals.length ? 'Nenhuma meta combina com estes filtros.' : 'Comece com metas específicas, prazo real e um plano Se–Então.'}</p>
      ${emptyTemplates}
    </div>`;
  } else {
    if (filteredPinned.length) {
      listHtml += `<section class="goal-group"><h2 class="goal-group-title">${ico('star', 'ico--on')} Foco do ciclo <span class="count">${filteredPinned.length}/3</span></h2>${filteredPinned.map(g => goalCardHtml(g, ctx)).join('')}</section>`;
    }
    const order = GOAL_HORIZONS.map(h => h.id);
    order.forEach(hid => {
      const grp = filteredRest.filter(g => g.horizon === hid);
      if (!grp.length) return;
      const hm = goalHorizonMeta(hid);
      listHtml += `<section class="goal-group"><h2 class="goal-group-title">${esc(hm.n)} <span class="count">${grp.length}</span></h2>${grp.map(g => goalCardHtml(g, ctx)).join('')}</section>`;
    });
  }

  const hasSavedGoalDraft = !goalAddOpen && !!draftGet('goal:t').trim();
  return `<div class="goals-view">
    <div class="goal-topbar">
      <div class="goal-topbar-left"><h1 class="goal-page-title">Metas</h1><span class="goal-top-count">${activeAll.length} ativa${activeAll.length === 1 ? '' : 's'} · ${pinnedAll.length}/3 foco</span></div>
      <div class="goal-topbar-acts">
        <button type="button" class="goal-export-btn" data-a="goalsReportOpen" data-testid="goals-export-btn" title="Exportar relatório em Markdown (.md)" aria-label="Exportar relatório em Markdown">${ico('copy')}<span class="goal-export-lbl">Exportar .md</span></button>
        <button type="button" class="goal-btn-primary" data-a="goalToggleAdd">${ico(goalAddOpen ? 'x' : 'plus')} ${goalAddOpen ? 'Fechar' : (hasSavedGoalDraft ? 'Continuar meta' : 'Nova meta')}</button>
      </div>
    </div>
    ${kpis}
    ${controlsBar}
    ${activeFiltersStrip}
    ${filtersDrawer}
    ${goalAddOpen ? goalComposerHtml(allGoals) : ''}
    ${listHtml}
  </div>`;
}

function viewSkills() {
  const periods = [['all','Tudo'],['30','30d'],['7','7d']]; const days = skillsFilter === 'all' ? null : +skillsFilter;
  const active = alive(S.skills).filter(s => !s.archived).sort((a,b) => (a.order||0)-(b.order||0));
  const periodPills = `<div class="skill-periods">${periods.map(([v,l]) => `<button class="skill-period-btn${skillsFilter===v?' on':''}" data-a="skillPeriod" data-v="${v}">${l}</button>`).join('')}</div>`;
  return `${periodPills}${active.length ? active.map(s => {const xp = Math.round(num(s.xp)); const info = levelInfo(xp); const mins = skillMinutes(s.id, days); const tasks = skillTaskCount(s.id); const streak = skillStreak(s.id); return `<div class="skill-card" style="--sc:${themeColor(s.color)}"><div class="skill-card-head"><div><div class="skill-card-name">${esc(s.n)}</div><div class="skill-card-sub">Nível ${info.lv}${tasks ? ` · ${tasks} tarefa${tasks!==1?'s':''}` : ''}${streak>=2?` <span class="streak-badge">${ico('bolt')} ${streak}d</span>`:''}</div></div><div class="skill-card-xp"><b>${xp}</b> XP<div class="skill-card-next">faltam ${info.toNext}</div></div></div><div class="skill-bar"><div style="width:${info.progress*100}%"></div></div>${mins > 0 ? `<div class="skill-card-time">Tempo: <b>${fmtMin(mins)}</b></div>` : ''}<details data-eid="${s.id}" ${openEdits.has(s.id)?'open':''}><summary>Configurar</summary><div class="form"><label>Nome<input data-p="skills:${s.id}:n" value="${esc(s.n)}"></label><label>Cor<input type="color" data-p="skills:${s.id}:color" value="${esc(s.color)}" style="height:36px;padding:2px"></label></div><div class="acts" style="margin-top:6px"><button data-a="skillArch" data-id="${s.id}">Arquivar</button></div></details></div>`;}).join('') : `<div class="msg empty-motif">${motif()}<span>Nenhuma habilidade cadastrada.</span></div>`}<details class="skill-add-details"><summary>${ico('plus')} Nova habilidade</summary><div class="add" style="margin-top:8px"><input id="skillN" placeholder="Nome da habilidade"><input type="color" id="skillC" value="#6f8de0" style="max-width:60px;padding:2px;height:36px"><button data-a="skillAdd" aria-label="Adicionar habilidade" title="Adicionar habilidade">${ico('plus')}</button></div></details>`;
}

function renderHeatmap() {const days = heatmapData(); const activeDays = days.filter(d => d.mins > 0).length; return `<div class="heatmap-wrap"><div class="heatmap">${days.map(d => {let lvl = 0; if (d.mins > 0) lvl = 1; if (d.mins >= 30) lvl = 2; if (d.mins >= 90) lvl = 3; if (d.mins >= 180) lvl = 4; return `<div class="hm-cell lvl-${lvl} ${d.isFuture?'future':''} ${d.isToday?'today':''}" title="${esc(d.isFuture?'':`${d.dStr} · ${d.mins}min · ${d.tasksDone} tarefas`)}"></div>`;}).join('')}</div><div class="hm-legend"><span>${activeDays} ${activeDays===1?'dia ativo':'dias ativos'} nos últimos 90</span><span class="hm-legend-scale">menos<span class="hm-cell lvl-0"></span><span class="hm-cell lvl-1"></span><span class="hm-cell lvl-2"></span><span class="hm-cell lvl-3"></span><span class="hm-cell lvl-4"></span>mais</span></div></div>`;}

function viewStats() {
  const now = new Date(); const td = iso(now);
  const weekAgoStr = iso(new Date(now.getTime() - 6*86400000));
  const xp = xpProgression();
  const allLogs = S.tasks.flatMap(t => (t.logs || []).map(l => ({...l, taskId: t.id})));
  const weekLogs = allLogs.filter(l => l.end && iso(new Date(l.end)) >= weekAgoStr);
  const pomodorosToday = pomodorosTodayCount(td);
  const weekMin = weekLogs.reduce((a,l) => a + (+l.minutes||0), 0);
  const manualWeekMin = weekLogs.filter(l => l.note === 'manual').reduce((a,l) => a + (+l.minutes||0), 0);
  const todayLogs = allLogs.filter(l => l.end && iso(new Date(l.end)) === td);
  const todayMin = todayLogs.reduce((a,l) => a + (+l.minutes||0), 0);
  const manualTodayMin = todayLogs.filter(l => l.note === 'manual').reduce((a,l) => a + (+l.minutes||0), 0);
  const weekTasksDone = S.tasks.filter(t => t.done && t.doneAt && iso(new Date(t.doneAt)) >= weekAgoStr).length;
  const totalTasks = S.tasks.length; const doneTasks = S.tasks.filter(t => t.done).length;
  const completionRate = totalTasks ? Math.round(doneTasks/totalTasks*100) : 0;
  const avgTaskMin = doneTasks ? Math.round(allLogs.reduce((a,l) => a + (+l.minutes||0), 0) / doneTasks) : 0;
  let streak = 0;
  for (let i=0; i<60; i++) {const d = new Date(); d.setDate(d.getDate()-i); if (S.tasks.some(t => t.done && t.doneAt && iso(new Date(t.doneAt)) === iso(d))) streak++; else if (i === 0) continue; else break;}
  const dayLabels = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
  const weekDays = [];
  for (let i=6; i>=0; i--) {const d = new Date(); d.setDate(now.getDate()-i); const dStr = iso(d); const mins = allLogs.filter(l => l.end && iso(new Date(l.end)) === dStr).reduce((a,l) => a + (+l.minutes||0), 0); weekDays.push({mins, label: dayLabels[(d.getDay()+6)%7], isToday: dStr===td});}
  const maxWeekMin = Math.max(60, ...weekDays.map(x => x.mins));
  const typeMin = {};
  S.tasks.forEach(t => {const total = taskMinutes(t); if (!total) return; const tp = TASK_TYPES.find(x => x.id === t.type); const key = tp ? tp.id : 'sem-tipo'; typeMin[key] = (typeMin[key]||0) + total;});
  const typeMax = Math.max(1, ...Object.values(typeMin));
  const areaMin = {};
  S.tasks.forEach(t => {const total = taskMinutes(t); if (!total) return; areaMin[t.area] = (areaMin[t.area]||0) + total;});
  const areaMax = Math.max(1, ...Object.values(areaMin));
  const sectionMin = {commitment:0, work:0, personal:0};
  S.tasks.forEach(t => {const total = taskMinutes(t); if (!total) return; sectionMin[taskSection(t)] += total;});
  const sectionMax = Math.max(1, ...Object.values(sectionMin));
  const energyDone = {high:0, med:0, low:0};
  S.tasks.forEach(t => {if (!t.done || !t.doneAt) return; const h = new Date(t.doneAt).getHours(); if (h >= 6 && h < 12) energyDone.high++; else if (h >= 12 && h < 18) energyDone.med++; else energyDone.low++;});
  const energyTotal = energyDone.high + energyDone.med + energyDone.low;
  const projList = alive(S.projects).filter(p => p.kind !== 'course' && !p.archived).map(p => {const ts = S.tasks.filter(t => t.proj === p.id); const done = ts.filter(t => t.done).length; const total = ts.length; const pctTasks = total ? Math.round(done/total*100) : 0; const estTotal = projEstTotal(p.id), estDone = projEstDone(p.id); const pctTime = estTotal > 0 ? Math.round(estDone/estTotal*100) : null; return {p, pctTasks, pctTime, done, total, mins: projMinutes(p.id), color: areaColor(p.area)};}).filter(x => x.total > 0).sort((a,b) => b.mins - a.mins);
  const calib = calibrationStats();
  const proNet = networkStats('pro');
  const personalNet = networkStats('personal');
  const birthdays = upcomingBirthdays(14);
  const jStats = jobStats();
  const primary = S.cfg.primaryCurrency || 'BRL';
  const earnedPrimary = alive(S.projects).filter(p => p.kind !== 'course' && p.completedAt).reduce((s,p) => {const e = projectEarnings(p); return s + convertTo(e.total, e.currency, primary);}, 0);

  const xpBlock = `<h3 style="margin-top:0">Progressão</h3><div class="xp-hero"><div><div class="xp-level-label">Nível</div><div class="xp-level">${xp.lv}</div></div><div class="xp-bar-wrap"><div style="font-size:12px;color:var(--mu);display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><span><b style="color:var(--tx)">${Math.round(xp.inLevel)}</b> / ${xp.forLevel} XP neste nível</span><span>faltam <b style="color:var(--ac)">${xp.toNext}</b></span></div><div class="xp-bar"><div style="width:${(xp.progress*100)}%"></div></div><div class="xp-meta">Total: <b>${Math.round(xp.gxp)}</b> XP · Semana: <b>+${xp.weekXp}</b> · Mês: <b>+${xp.monthXp}</b></div></div></div>${xp.topSkills.length ? `<h4>Top habilidades por XP</h4>${xp.topSkills.map(s => {const skXp = Math.round(num(s.xp)); const info = levelInfo(skXp); return `<div class="skill-xp-row"><div class="sxr-label" style="color:${themeColor(s.color)}">${esc(s.n)}</div><div class="sxr-bar"><div style="width:${(skXp/xp.maxSkillXp*100)}%;background:${themeColor(s.color)}"></div></div><div class="sxr-val"><b>N${info.lv}</b> · ${skXp} XP</div></div>`;}).join('')}` : ''}`;

  const overviewBlock = `<h3>Visão geral</h3><div class="kpi-grid"><div class="kpi"><div class="kpi-label">Foco (7d)</div><div class="kpi-value">${fmtMin(weekMin)}</div><div class="kpi-sub">${weekLogs.length} sessões · ${fmtMin(manualWeekMin)} manual</div></div><div class="kpi"><div class="kpi-label">Manual (7d)</div><div class="kpi-value">${fmtMin(manualWeekMin)}</div><div class="kpi-sub">sem timer</div></div><div class="kpi"><div class="kpi-label">Tarefas (7d)</div><div class="kpi-value">${weekTasksDone}</div><div class="kpi-sub">concluídas</div></div><div class="kpi"><div class="kpi-label">Pomodoros hoje</div><div class="kpi-value">${pomodorosToday}</div><div class="kpi-sub">25 min cada</div></div><div class="kpi"><div class="kpi-label">Dias seguidos</div><div class="kpi-value">${streak}</div><div class="kpi-sub">com atividade</div></div><div class="kpi"><div class="kpi-label">Conclusão</div><div class="kpi-value">${completionRate}%</div><div class="kpi-sub">${doneTasks}/${totalTasks}</div></div><div class="kpi"><div class="kpi-label">Tempo médio</div><div class="kpi-value">${avgTaskMin?fmtMin(avgTaskMin):'—'}</div><div class="kpi-sub">por tarefa</div></div><div class="kpi"><div class="kpi-label">Rendimento total</div><div class="kpi-value" style="font-size:16px">${fmtMoney(earnedPrimary, primary)}</div><div class="kpi-sub">concluídos</div></div></div><h3>Consistência</h3>${renderHeatmap()}<h3>Últimos 7 dias</h3><div class="bar-chart">${weekDays.map(x => `<div class="bar-col ${x.isToday?'today':''}"><div class="bar-val">${x.mins?fmtMin(x.mins):''}</div><div class="bar-fill" style="height:${(x.mins/maxWeekMin*100)}%"></div><div class="bar-label">${x.label}</div></div>`).join('')}</div>`;

  const todayList = dayTasks(todayI()).filter(t => inWeekScope(t));
  const energyToday = getTodayEnergy();
  const eLabel = {high:'alta', med:'média', low:'baixa'};
  const secToday = SECTION_ORDER.map(s => {
    const arr = todayList.filter(t => taskSection(t) === s);
    const p = sectionProgress(arr);
    return `<span>${sectionIcon(s)} ${SECTION_META[s].n}: <b>${p.pct}%</b> <span class="wss-sub">(${arr.filter(t => isDoneThisWeek(t)).length}/${arr.length})</span></span>`;
  }).join(' · ');
  const todayBlock = `<h3>Hoje</h3><div class="card"><div class="big" style="margin-bottom:6px">${fmtDate(td)}</div><div class="msg" style="display:flex;gap:10px;flex-wrap:wrap">${secToday}</div><div class="msg" style="margin-top:6px">Foco hoje: <b>${fmtMin(todayMin)}</b> · manual <b>${fmtMin(manualTodayMin)}</b> · pomodoros <b>${pomodorosToday}</b></div><div class="msg" style="margin-top:6px">Energia: Manhã <b>${esc(eLabel[energyToday.morning] || energyToday.morning)}</b> · Tarde <b>${esc(eLabel[energyToday.afternoon] || energyToday.afternoon)}</b> · Noite <b>${esc(eLabel[energyToday.evening] || energyToday.evening)}</b></div></div>`;

  const calibBlock = calib.insufficient ? `<div class="card"><div class="calib-headline">Calibração de estimativas</div><div class="msg">Conclua mais ${calib.need - calib.count} tarefa${calib.need-calib.count>1?'s':''} com estimativa para calibrar.</div></div>` : `<div class="card calib-block"><div class="calib-headline">Nas últimas ${calib.count} tarefas com estimativa, você gasta <b style="color:${Math.abs(calib.pct)>30?'var(--wr)':'var(--ok)'}">${Math.abs(calib.pct)}% ${calib.pct>=0?'acima':'abaixo'}</b> do previsto.</div><div class="msg">${calib.pct > 30 ? 'Multiplique suas estimativas por ~' + ((100+calib.pct)/100).toFixed(1) + 'x.' : calib.pct < -20 ? 'Você tende a superestimar. Pode ser mais ousado.' : 'Boa calibração.'}</div></div>`;

  const hasTimeInvest = (sectionMin.work + sectionMin.personal + sectionMin.commitment) > 0 || Object.keys(typeMin).length > 0 || Object.keys(areaMin).length > 0 || energyTotal > 0;
  const timeInvestBlock = hasTimeInvest ? `<details class="stats-section"><summary>Onde você investe o tempo</summary><div class="stats-section-body">${(sectionMin.work + sectionMin.personal + sectionMin.commitment) > 0 ? `<h4>Por seção</h4><div class="chart">${SECTION_ORDER.filter(s => sectionMin[s] > 0).map(s => {const m = SECTION_META[s]; return `<div class="chart-row"><div class="ch-label" style="color:${m.color}">${sectionIcon(s)} ${m.n}</div><div class="ch-bar"><div style="width:${(sectionMin[s]/sectionMax*100)}%;background:${m.color}"></div></div><div class="ch-val">${fmtMin(sectionMin[s])}</div></div>`;}).join('')}</div>` : ''}${Object.keys(typeMin).length ? `<h4>Por tipo de tarefa</h4><div class="chart">${Object.entries(typeMin).sort((a,b) => b[1]-a[1]).map(([id, m]) => {const tp = TASK_TYPES.find(x => x.id === id); return `<div class="chart-row"><div class="ch-label">${tp ? ico(TASK_TYPE_ICON[tp.id] || 'flag') + ' ' + esc(tp.n) : '—'}</div><div class="ch-bar"><div style="width:${(m/typeMax*100)}%;background:var(--ac)"></div></div><div class="ch-val">${fmtMin(m)}</div></div>`;}).join('')}</div>` : ''}${Object.keys(areaMin).length ? `<h4>Por área</h4><div class="chart">${Object.entries(areaMin).sort((a,b) => b[1]-a[1]).map(([a, m]) => `<div class="chart-row"><div class="ch-label" style="color:${areaColor(a)}">${esc(areaLabel(a))}</div><div class="ch-bar"><div style="width:${(m/areaMax*100)}%;background:${areaColor(a)}"></div></div><div class="ch-val">${fmtMin(m)}</div></div>`).join('')}</div>` : ''}${energyTotal > 0 ? `<h4>Por horário do dia</h4><div class="chart"><div class="chart-row"><div class="ch-label">${ico('bolt')} Manhã (6-12)</div><div class="ch-bar"><div style="width:${(energyDone.high/energyTotal*100)}%;background:var(--ac)"></div></div><div class="ch-val">${energyDone.high}</div></div><div class="chart-row"><div class="ch-label">${ico('timer')} Tarde (12-18)</div><div class="ch-bar"><div style="width:${(energyDone.med/energyTotal*100)}%;background:var(--wr)"></div></div><div class="ch-val">${energyDone.med}</div></div><div class="chart-row"><div class="ch-label">${ico('clock')} Noite (18-24)</div><div class="ch-bar"><div style="width:${(energyDone.low/energyTotal*100)}%;background:var(--ok)"></div></div><div class="ch-val">${energyDone.low}</div></div></div>` : ''}</div></details>` : '';

  const projBlock = projList.length ? `<details class="stats-section"><summary>Projetos (${projList.length})</summary><div class="stats-section-body">${projList.map(({p, pctTasks, pctTime, done, total, mins, color}) => `<div class="card" style="--c:${color}"><div class="big" style="margin-bottom:6px"><span style="font-weight:600">${esc(p.n)}</span><span class="badge">${done}/${total} · ${fmtMin(mins)}</span></div><div class="proj-progress"><div class="pp-row"><span class="pp-label">Tarefas</span><div class="pp-bar"><div style="width:${pctTasks}%;background:${color}"></div></div><span class="pp-val">${pctTasks}%</span></div>${pctTime != null ? `<div class="pp-row"><span class="pp-label">Tempo est.</span><div class="pp-bar"><div style="width:${pctTime}%;background:color-mix(in srgb,${color} 55%,transparent)"></div></div><span class="pp-val">${pctTime}%</span></div>` : ''}</div></div>`).join('')}</div></details>` : '';

  const netBlock = (label, ns, isPro) => ns.total ? `<details class="stats-section"><summary>${label} (${ns.total})</summary><div class="stats-section-body"><div class="network-card"><div class="network-kpis"><div class="network-kpi"><div class="nk-label">Contatos</div><div class="nk-value">${ns.total}</div><div class="nk-sub">${ns.active30} ativos (30d)</div></div><div class="network-kpi"><div class="nk-label">Atrasados</div><div class="nk-value ${ns.overdue?'late':''}">${ns.overdue}</div><div class="nk-sub">follow-up</div></div><div class="network-kpi"><div class="nk-label">Aguardando</div><div class="nk-value">${ns.waiting}</div><div class="nk-sub">resposta deles</div></div><div class="network-kpi"><div class="nk-label">${isPro ? 'Taxa resp.' : 'Adiados'}</div><div class="nk-value">${isPro ? (ns.avgRate > 0 ? Math.round(ns.avgRate*100)+'%' : '—') : ns.snoozed}</div><div class="nk-sub">${isPro ? 'média' : 'adiados'}</div></div></div><h4>Profundidade</h4>${[1,2,3].map(d => {const n = ns.depths[d]; const tot = Math.max(1, ns.total); const lbl = ['', 'Interno', 'Regular', 'Distante'][d]; const clr = ['', 'var(--ac)', 'var(--bu)', 'var(--mu)'][d]; return `<div class="depth-row"><span class="depth-label">${lbl}</span><div class="depth-bar"><div style="width:${(n/tot*100)}%;background:${clr}"></div></div><span class="depth-val">${n}</span></div>`;}).join('')}<h4>Interações por semana (8 semanas)</h4><div class="week-inter">${ns.weeks.map(w => `<div class="wi-col"><div style="font-size:9px;color:var(--mu)">${w.count||''}</div><div class="wi-bar" style="height:${(w.count/ns.maxWeek*100)}%;min-height:${w.count?3:1}px"></div><div class="wi-label">${w.label}</div></div>`).join('')}</div>${ns.closest.length ? `<h4>Mais próximos</h4>${ns.closest.map(c => {const sc = contactScore(c); return `<div class="contact-mini"><div class="cm-avatar" style="background:color-mix(in srgb,var(--ac) 15%,var(--s2));color:var(--ac)">${initials(c.n)}</div><div class="cm-info"><div class="cm-name">${esc(c.n)}</div><div class="cm-meta">${esc(c.cat)} · ${(c.interactions||[]).length} interações</div></div><span class="cm-score ${scoreClass(sc)}">${sc}</span></div>`;}).join('')}` : ''}${ns.cooling.length ? `<h4 style="color:var(--wr)">Esfriando</h4>${ns.cooling.map(c => {const days = c.lastContact ? daysBetween(c.lastContact, td) : null; return `<div class="contact-mini"><div class="cm-avatar" style="background:color-mix(in srgb,var(--mu) 18%,var(--s2));color:var(--mu)">${initials(c.n)}</div><div class="cm-info"><div class="cm-name">${esc(c.n)}</div><div class="cm-meta">${days != null ? days + 'd desde o último contato' : 'nunca contatado'}</div></div></div>`;}).join('')}` : ''}${Object.keys(ns.byPlatform).length ? `<h4>Plataformas</h4><div class="chart">${Object.entries(ns.byPlatform).sort((a,b) => b[1]-a[1]).slice(0,5).map(([p, n]) => `<div class="chart-row"><div class="ch-label">${esc(p)}</div><div class="ch-bar"><div style="width:${(n/Math.max(1,...Object.values(ns.byPlatform))*100)}%;background:var(--ac)"></div></div><div class="ch-val">${n}</div></div>`).join('')}</div>` : ''}${!isPro && birthdays.length ? `<h4>Aniversários próximos (14d)</h4>${birthdays.map(b => `<div class="birthday-row"><span class="bd-icon">${ico('star')}</span><span class="bd-name">${esc(b.contact.n)}</span><span class="bd-days">${b.days===0?'hoje':'em '+b.days+'d'} · ${fmtDate(b.date)}</span></div>`).join('')}` : ''}</div></div></details>` : '';

  const ghostNote = jStats.ghostedAll ? ` · ${jStats.ghostedAll} sem resposta (${jStats.ghostedCold} frio · ${jStats.ghostedAfterReply} pós-conv.)` : '';
  const jobsCount = alive(S.applications).length;
  const jobsBlock = jobsCount ? `<details class="stats-section"><summary>Vagas (${jobsCount})</summary><div class="stats-section-body"><div class="chart">${JOB_STAGES.filter(s => jStats.byStage[s.id] > 0).map(s => `<div class="chart-row"><div class="ch-label" style="color:${themeColor(s.color)}">${s.n}</div><div class="ch-bar"><div style="width:${(jStats.byStage[s.id]/Math.max(1,...Object.values(jStats.byStage))*100)}%;background:${themeColor(s.color)}"></div></div><div class="ch-val">${jStats.byStage[s.id]}</div></div>`).join('')}</div><div class="msg">Pipeline esperado: <b>${fmtBRL(jStats.pipelineValue)}</b> · ${jStats.applied.length} aplicadas · ${jStats.responded.length} responderam${jStats.applied.length ? ' (' + Math.round(jStats.responseRate * 100) + '%)' : ''}${jStats.medianTime ? ' · mediana '+jStats.medianTime.toFixed(0)+'d' : ''}${ghostNote}</div></div></details>` : '';

  return xpBlock + overviewBlock + todayBlock + calibBlock + timeInvestBlock + projBlock + netBlock('Rede profissional', proNet, true) + netBlock('Amizades e vínculos', personalNet, false) + jobsBlock + (!totalTasks ? '<div class="msg center">Sem dados ainda.</div>' : '');
}

function viewReview() {
  const wIso = iso(weekStart());
  S.cfg.reviewChecks = S.cfg.reviewChecks || {};
  const checks = S.cfg.reviewChecks[wIso] || {};
  const today = iso(new Date());
  const oldTasks = S.tasks.filter(t => !t.done && (t.postponedCount >= 2 || (t.createdAt && (Date.now() - t.createdAt) > 7 * 86400000)));
  const overdueContacts = alive(S.contacts).filter(c => !c.archived && !c.snoozedUntil && contactStatus(c).k === 'atrasado');
  const overdueJobs = alive(S.applications).filter(a => isJobFollowUpDue(a, true, today));
  const birthdays = upcomingBirthdays(7);
  const priority = S.cfg.weekPriority?.[wIso]?.text || '';
  const totalSteps = 5;
  const doneSteps = Object.keys(checks).filter(k => checks[k]).length;
  const pct = Math.round(doneSteps/totalSteps*100);
  return `<div class="review-prog-head"><span><b>${doneSteps}/${totalSteps}</b> etapas</span><span class="review-prog-pct">${pct}%</span></div><div class="review-bar-wrap">${bar(pct, '', '')}</div>
    <div class="review-section ${checks.oldTasks?'done':''}" style="margin-top:12px"><div class="review-head"><div><div class="review-title">1. Tarefas antigas</div><div class="review-sub">${oldTasks.length} pendente${oldTasks.length!==1?'s':''}</div></div><button data-a="reviewToggle" data-check="oldTasks" class="${checks.oldTasks?'on':''}">${checks.oldTasks?'✓':'Marcar'}</button></div>${oldTasks.length ? `<div class="review-body">${oldTasks.slice(0, 8).map(t => `<div class="review-item"><div><div>${esc(t.t)}</div><div class="review-item-meta">${t.day !== null ? DAYS[t.day] : 'Fila'}${t.postponedCount?' · '+t.postponedCount+'x':''}</div></div><div class="review-actions"><button data-a="reviewComplete" data-id="${t.id}" aria-label="Concluir">✓</button><button data-a="reviewArchive" data-id="${t.id}" aria-label="Arquivar">✕</button></div></div>`).join('')}</div>` : '<div class="review-body"><div class="msg">Nada aqui.</div></div>'}</div>
    <div class="review-section ${checks.overdueContacts?'done':''}"><div class="review-head"><div><div class="review-title">2. Contatos atrasados</div><div class="review-sub">${overdueContacts.length} contato${overdueContacts.length!==1?'s':''}</div></div><button data-a="reviewToggle" data-check="overdueContacts" class="${checks.overdueContacts?'on':''}">${checks.overdueContacts?'✓':'Marcar'}</button></div>${overdueContacts.length ? `<div class="review-body">${overdueContacts.slice(0, 8).map(c => `<div class="review-item"><div><div>${esc(c.n)}</div><div class="review-item-meta">${esc(c.cat)} · últ: ${c.lastContact?fmtDate(c.lastContact):'nunca'}</div></div><div class="review-actions"><button data-a="contactSend" data-id="${c.id}">Enviei</button><button data-a="contactSnooze" data-id="${c.id}" aria-label="Adiar contato" title="Adiar contato">${ico('pause')}</button></div></div>`).join('')}</div>` : '<div class="review-body"><div class="msg">Nada aqui.</div></div>'}</div>
    <div class="review-section ${checks.overdueJobs?'done':''}"><div class="review-head"><div><div class="review-title">3. Vagas com follow-up atrasado</div><div class="review-sub">${overdueJobs.length} vaga${overdueJobs.length!==1?'s':''}</div></div><button data-a="reviewToggle" data-check="overdueJobs" class="${checks.overdueJobs?'on':''}">${checks.overdueJobs?'✓':'Marcar'}</button></div>${overdueJobs.length ? `<div class="review-body">${overdueJobs.slice(0, 8).map(a => `<div class="review-item"><div><div>${esc(a.role||a.client)}</div><div class="review-item-meta">${jobStage(a).n}</div></div><div class="review-actions"><button data-a="reviewJobFollowUp" data-id="${a.id}" aria-label="Follow-up feito">✓</button><button data-a="reviewJobSnooze" data-id="${a.id}">+7d</button></div></div>`).join('')}</div>` : '<div class="review-body"><div class="msg">Nada aqui.</div></div>'}</div>
    <div class="review-section ${checks.birthdays?'done':''}"><div class="review-head"><div><div class="review-title">4. Aniversários</div><div class="review-sub">${birthdays.length} nos próximos 7 dias</div></div><button data-a="reviewToggle" data-check="birthdays" class="${checks.birthdays?'on':''}">${checks.birthdays?'✓':'Marcar'}</button></div>${birthdays.length ? `<div class="review-body">${birthdays.map(b => `<div class="review-item"><div><div>${ico('star')} ${esc(b.contact.n)}</div><div class="review-item-meta">${b.days===0?'hoje':'em '+b.days+'d'}</div></div></div>`).join('')}</div>` : '<div class="review-body"><div class="msg">Nenhum aniversário.</div></div>'}</div>
    <div class="review-section ${priority?'done':''}"><div class="review-head"><div><div class="review-title">5. Prioridade da semana</div></div></div><textarea id="reviewPriority" rows="3" placeholder="Se só uma coisa acontecer…" style="margin-top:8px">${esc(priority)}</textarea><button data-a="reviewSavePriority" style="margin-top:6px">Salvar</button></div>`;
}

function viewContacts(type, segHtml) {
  const isPro = type === 'pro'; const filt = contactFilterState[type]; const view = contactView[type];
  let all = alive(S.contacts).filter(c => c.type === type); let filtered = all;
  if (filt.status === 'archived') filtered = filtered.filter(c => c.archived);
  else {
    // v135: "Todos" passou a excluir arquivados — o KPI "Contatos" conta exatamente o mesmo.
    filtered = filtered.filter(c => !c.archived);
    if (filt.status === 'active') filtered = filtered.filter(c => !(c.snoozedUntil && c.snoozedUntil > iso(new Date())));
    else if (filt.status === 'snoozed') filtered = filtered.filter(c => c.snoozedUntil && c.snoozedUntil > iso(new Date()));
    else if (filt.status === 'waiting') filtered = filtered.filter(c => c.waitingFor);
    else if (filt.status === 'overdue') filtered = filtered.filter(c => contactStatus(c).k === 'atrasado');
  }
  if (filt.cat) filtered = filtered.filter(c => c.cat === filt.cat);
  if (filt.priority !== 'all' && filt.priority != null) filtered = filtered.filter(c => String(c.priority) === String(filt.priority));
  if (filt.fav) filtered = filtered.filter(c => isOrbitFavorite(c.id));
  if (filt.text) {const q = filt.text.toLowerCase(); filtered = filtered.filter(c => (c.n||'').toLowerCase().includes(q) || (c.notes||'').toLowerCase().includes(q) || (c.context||'').toLowerCase().includes(q) || (c.lastConversation||'').toLowerCase().includes(q) || tagList(c.tags).some(t => t.includes(q)));}
  const beforeTags = filtered;
  if (filt.tags.length) filtered = filtered.filter(c => filt.tags.every(t => tagList(c.tags).includes(t)));
  const filtCount = (filt.cat ? 1 : 0) + (filt.status !== 'all' ? 1 : 0) + (filt.priority !== 'all' ? 1 : 0) + (filt.fav ? 1 : 0) + filt.tags.length + (filt.text ? 1 : 0);
  const scored = filtered.map(c => ({c, score: contactScore(c)}));
  if (filt.sort === 'score') scored.sort((a,b) => {if (a.c.archived !== b.c.archived) return a.c.archived ? 1 : -1; return b.score - a.score;});
  else if (filt.sort === 'name') scored.sort((a,b) => (a.c.n||'').localeCompare(b.c.n||''));
  else if (filt.sort === 'last') scored.sort((a,b) => (a.c.lastContact||'0000') > (b.c.lastContact||'0000') ? 1 : -1);
  else if (filt.sort === 'next') scored.sort((a,b) => (a.c.nextContact||'9999') > (b.c.nextContact||'9999') ? 1 : -1);
  const overdue = all.filter(c => !c.archived && contactStatus(c).k === 'atrasado').length;
  const todayCount = all.filter(c => !c.archived && contactStatus(c).k === 'hoje').length;
  const waiting = all.filter(c => !c.archived && c.waitingFor).length;
  const snoozed = all.filter(c => c.snoozedUntil && c.snoozedUntil > iso(new Date())).length;
  const active30 = all.filter(c => !c.archived && c.lastContact && daysBetween(c.lastContact, iso(new Date())) <= 30).length;
  const categories = isPro ? CAT_PRO : CAT_PERSONAL;
  const invOpts = [0, 1, 2].map(lvl => contactInvestMeta(lvl, type));
  const priorityOptions = [['all','Investimento'], ...invOpts.map(m => [String(m.level), m.label])]
    .map(([v,n]) => `<option value="${v}" ${String(filt.priority)===v?'selected':''}>${esc(n)}</option>`).join('');
  const activePool = all.filter(c => !c.archived);
  const invCounts = [0, 1, 2].map(lvl => activePool.filter(c => (c.priority ?? 1) === lvl).length);
  const investBar = `<div class="contact-invest-bar" role="group" aria-label="Filtrar por investimento relacional">
    <button type="button" class="invest-chip${filt.priority === 'all' ? ' on' : ''}" data-a="contactInvestFilter" data-type="${type}" data-v="all" aria-pressed="${filt.priority === 'all'}">Todos <span class="count">${activePool.length}</span></button>
    ${invOpts.map((m, idx) => `<button type="button" class="invest-chip invest-chip--${m.level}${String(filt.priority) === String(m.level) ? ' on' : ''}" data-a="contactInvestFilter" data-type="${type}" data-v="${m.level}" aria-pressed="${String(filt.priority) === String(m.level)}" title="${esc(m.hint)}">${prMark(m.level)}${esc(m.short)} <span class="count">${invCounts[idx]}</span></button>`).join('')}
  </div>`;
  const filterPills = `<div class="filter-bar contact-filter-bar">
    <span class="filter-ico" aria-hidden="true">${ico('search')}</span>
    <input id="contactSearch_${type}" placeholder="Buscar…" value="${esc(filt.text)}">
    <select id="contactCatFilter_${type}"><option value="">Categoria</option>${categories.map(c => `<option value="${esc(c)}" ${filt.cat===c?'selected':''}>${esc(c)}</option>`).join('')}</select>
    <select id="contactStatusFilter_${type}"><option value="active" ${filt.status==='active'?'selected':''}>Ativos</option><option value="all" ${filt.status==='all'?'selected':''}>Todos</option><option value="overdue" ${filt.status==='overdue'?'selected':''}>${isPro ? 'Atrasados' : 'Retomar'}</option><option value="waiting" ${filt.status==='waiting'?'selected':''}>Aguardando</option><option value="snoozed" ${filt.status==='snoozed'?'selected':''}>${isPro ? 'Adiados' : 'Pausados'}</option><option value="archived" ${filt.status==='archived'?'selected':''}>Arquivados</option></select>
    <select id="contactPriorityFilter_${type}" title="Filtrar por investimento">${priorityOptions}</select>
    <select id="contactSortFilter_${type}"><option value="score" ${filt.sort==='score'?'selected':''}>Score</option><option value="name" ${filt.sort==='name'?'selected':''}>Nome</option><option value="last" ${filt.sort==='last'?'selected':''}>Último</option><option value="next" ${filt.sort==='next'?'selected':''}>Próximo</option></select>
    <button type="button" class="filter-fav ${filt.fav?'on':''}" data-a="contactFavFilter" data-type="${type}" aria-pressed="${filt.fav}" title="Mostrar só favoritos">${filt.fav?'★':'☆'} Favoritos</button>
    ${filtCount ? `<button type="button" class="filter-clear" data-a="clearContactFilters" data-type="${type}" title="Limpar todos os filtros">Limpar</button>` : ''}
  </div>`;
  const allTags = contactAllTags().filter(t => all.some(c => tagList(c.tags).includes(t)));
  const tagCounts = new Map();
  beforeTags.forEach(c => tagList(c.tags).forEach(t => tagCounts.set(t, (tagCounts.get(t) || 0) + 1)));
  const tagOrder = Array.from(tagCounts.keys())
    .filter(t => (tagCounts.get(t) || 0) > 0 || filt.tags.includes(t))
    .sort((a,b) => (tagCounts.get(b) - tagCounts.get(a)) || a.localeCompare(b, 'pt-BR'));
  const tagOptions = contactAllTags();
  const tagDatalist = `<datalist id="contactTags">${tagOptions.map(t => `<option value="${esc(t)}">`).join('')}</datalist>`;
  const tagFilter = tagOrder.length ? `<div class="tag-filter"><span class="tag-filter-label">Tags</span>${tagOrder.map(t => `<button class="tag-pill ${filt.tags.includes(t)?'on':''}" data-a="toggleTagFilter" data-type="${type}" data-tag="${esc(t)}" title="${tagCounts.get(t) || 0} contato${(tagCounts.get(t)||0)===1?'':'s'} com esta tag nos filtros atuais" aria-pressed="${filt.tags.includes(t)}">${esc(t)}<span class="tag-n">${tagCounts.get(t) || 0}</span></button>`).join('')}${filt.tags.length ? `<button class="tag-pill" data-a="clearTagFilter" data-type="${type}" style="color:var(--mu)" aria-label="Limpar filtro de tags" title="Limpar filtro de tags">${ico('x')}</button>` : ''}</div>` : '';
  const viewToggle = `<div class="view-toggle"><button class="${view==='list'?'on':''}" data-a="contactView" data-type="${type}" data-mode="list">${ico('menu')} Lista</button><button class="${view==='orbit'?'on':''}" data-a="contactView" data-type="${type}" data-mode="orbit">${ico('focus')} Órbita</button></div>`;
  const kpiBtn = (label, value, sub, st, extra) => `<button class="kpi${filt.status === st ? ' on' : ''}" data-a="contactKpi" data-type="${type}" data-status="${st}" aria-pressed="${filt.status === st}"><div class="kpi-label">${label}</div><div class="kpi-value ${extra || ''}">${value}</div><div class="kpi-sub">${sub}</div></button>`;
  const kpis = isPro
    ? `<div class="contact-kpis">${kpiBtn('Contatos', activePool.length, `${active30} ativos (30d)`, 'all')}${kpiBtn('Atrasados', overdue, `${todayCount} hoje`, 'overdue', overdue ? 'late' : '')}${kpiBtn('Aguardando', waiting, 'resposta deles', 'waiting')}${kpiBtn('Adiados', snoozed, 'com motivo', 'snoozed')}</div>`
    : `<div class="contact-kpis">${kpiBtn('Vínculos', activePool.length, `${active30} recentes (30d)`, 'all')}${kpiBtn('Retomar', overdue, `${todayCount} hoje`, 'overdue', overdue ? 'late' : '')}${kpiBtn('Aguardando', waiting, 'sem resposta', 'waiting')}${kpiBtn('Pausados', snoozed, 'sem pressa', 'snoozed')}</div>`;
  // v135 — filtros retráteis no mobile (padrão da Semana); no desktop a barra fica sempre visível.
  const filtersToggle = `<button class="filter-toggle${showContactFilters ? ' on' : ''}" data-a="toggleContactFilters" data-type="${type}" aria-expanded="${showContactFilters}" aria-controls="contactFilters_${type}">${ico('search')} Filtros${filtCount ? ` <span class="filter-count">${filtCount}</span>` : ''}</button>`;
  // v139 — modo discreto: esconde nomes, notas e números (tela compartilhada).
  const controls = `<div class="contact-controls">${viewToggle}${filtersToggle}</div>`;
  const filtersWrap = `<div class="contact-filters${showContactFilters ? ' open' : ''}" id="contactFilters_${type}">${filterPills}${discreet ? '' : tagFilter}</div>`;
  const scopeTotal = all.filter(c => filt.status === 'archived' ? c.archived : !c.archived).length;
  const resultSummary = filtCount ? `<div class="contact-filter-summary" role="status" aria-live="polite">${filtered.length} de ${scopeTotal} contato${scopeTotal === 1 ? '' : 's'} passam nos filtros atuais</div>` : '';
  const formOpen = openEdits.has('contactForm_' + type);
  const newContactInSheet = !!(entitySheet && entitySheet.kind === 'newContact');
  const form = `<details class="contact-add" data-eid="contactForm_${type}" ${formOpen ? 'open' : ''}>
    <summary>${ico('plus')} ${isPro ? 'Novo contato' : 'Nova pessoa'}</summary>
    ${newContactInSheet ? '' : `<div class="card" style="margin-top:8px">${contactAddFormFieldsHtml(type, false)}<button data-a="cAdd" data-type="${type}" style="margin-top:8px">Adicionar</button></div>`}
  </details>`;
  // O5 — no Orbit, a tag ativa não remove os nós: acende os que batem e apaga
  // os demais por opacidade. Na lista, o filtro continua removendo.
  const orbitContacts = (view === 'orbit' && filt.tags.length) ? beforeTags : filtered;
  const orbitKeep = (view === 'orbit' && filt.tags.length) ? new Set(filtered.map(c => c.id)) : null;
  const cardsHtml = view === 'orbit' ? renderOrbit(type, orbitContacts, orbitKeep) : scored.map(({c, score}) => contactCard(c, score, type)).join('');
  const head = segHtml || `<h3 style="margin-top:0">${isPro ? 'Rede profissional' : 'Amizades e vínculos'}</h3>`;
  return `${discreet ? '' : tagDatalist}${head}${kpis}${investBar}${controls}${filtersWrap}${resultSummary}${form}<div class="contact-list">${cardsHtml || '<div class="msg">Nenhum contato ainda.</div>'}</div>`;
}
function contactAddFormFieldsHtml(type, compact) {
  const isPro = type === 'pro';
  const categories = isPro ? CAT_PRO : CAT_PERSONAL;
  const invOpts = [0, 1, 2].map(lvl => contactInvestMeta(lvl, type));
  const dcKey = k => draftGet('contact:' + type + ':' + k);
  const dc = k => esc(dcKey(k));
  const socialPh = isPro ? '@usuario ou URL (LinkedIn, Behance, IG…)' : '@usuario ou URL (Instagram, X, WhatsApp…)';
  const contextPh = isPro ? 'Como conheceu / relação profissional' : 'De onde conhece / fase da vida';
  const notesPh = isPro ? 'Briefing, referências, projetos ou detalhes livres' : 'Assuntos, gostos e detalhes para lembrar';
  const coreFields = `<div class="form">
    <label class="${compact ? 'full' : ''}">Nome<input id="cN_${type}" data-draft="contact:${type}:cN" value="${dc('cN')}"></label>
    <label>Categoria<select id="cCat_${type}" data-draft="contact:${type}:cCat">${categories.map(c=>`<option ${dcKey('cCat')===c?'selected':''}>${c}</option>`).join('')}</select></label>
    <label>Investimento<select id="cPriority_${type}" data-draft="contact:${type}:cPriority">${invOpts.map(m => `<option value="${m.level}" ${(dcKey('cPriority') || '1') === String(m.level) ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}</select></label>
    <label class="${compact ? 'full' : ''}">${isPro ? 'Onde / Canal' : 'Onde se falam'}<input id="cWhere_${type}" data-draft="contact:${type}:cWhere" value="${dc('cWhere')}" placeholder="${isPro ? 'LinkedIn, evento, indicação…' : 'WhatsApp, faculdade, grupo…'}"></label>
    <label class="full">Próximo passo<input id="cNextAction_${type}" data-draft="contact:${type}:cNextAction" value="${dc('cNextAction')}" placeholder="${isPro ? 'Enviar portfólio / propor call na terça' : 'Chamar para um café no fim de semana'}"></label>
  </div>`;
  const extraFields = `<div class="form">
    <label class="full">Rede social<input id="cUrl_${type}" data-draft="contact:${type}:cUrl" value="${dc('cUrl')}" placeholder="${socialPh}"></label>
    ${isPro
      ? `<label>Cargo<input id="cRole_${type}" data-draft="contact:${type}:cRole" value="${dc('cRole')}"></label>`
      : `<label>Aniversário<input id="cBirthday_${type}" type="date" data-draft="contact:${type}:cBirthday" value="${dc('cBirthday')}"></label>`}
    <label>Cadência (dias)<input id="cCadence_${type}" type="number" data-draft="contact:${type}:cCadence" value="${dc('cCadence') || (isPro?30:21)}"></label>
    <label class="full">Contexto<input id="cContext_${type}" data-draft="contact:${type}:cContext" value="${dc('cContext')}" placeholder="${contextPh}"></label>
    ${isPro ? '' : `<label class="full">Interesses / Assuntos<input id="cInterests_${type}" data-draft="contact:${type}:cInterests" value="${dc('cInterests')}" placeholder="Cinema, música, jogos, viagens…"></label>`}
    <label class="full">Última conversa<input id="cLastConv_${type}" data-draft="contact:${type}:cLastConv" value="${dc('cLastConv')}" placeholder="Falou que estava mudando pra Berlim"></label>
    <label class="full">Tags (vírgula, minúsculas)<input id="cTags_${type}" data-draft="contact:${type}:cTags" list="contactTags" placeholder="${isPro ? 'motion, direção, estúdio' : 'bh, faculdade, música'}" value="${dc('cTags')}"></label>
    <label class="full">Notas<textarea id="cNotes_${type}" rows="2" data-draft="contact:${type}:cNotes" placeholder="${notesPh}">${dc('cNotes')}</textarea></label>
  </div>`;
  if (compact) {
    return `${coreFields}<details class="form-sub-details"><summary>Mais campos</summary>${extraFields}</details>`;
  }
  return `${coreFields}<details class="form-sub-details" style="margin-top:8px"><summary>Mais campos (contexto, tags, notas)</summary>${extraFields}</details>`;
}
function contactEditFormHtml(c, type, inSheet) {
  const isPro = type !== 'personal';
  const k = f => `contacts:${c.id}:${f}`;
  const invOpts = [0, 1, 2].map(lvl => [lvl, contactInvestMeta(lvl, type).label]);
  const isSnoozed = c.snoozedUntil && c.snoozedUntil > iso(new Date());
  const socialPh = isPro ? '@usuario ou URL (LinkedIn, Behance, IG…)' : '@usuario ou URL (Instagram, X, WhatsApp…)';
  const recentInter = (c.interactions || []).slice(0, 3);
  const inlineBlocks = inSheet ? '' : [
    c.context ? `<div class="contact-context"><span class="contact-field-lbl">Contexto</span><span>${esc(c.context)}</span></div>` : '',
    (!isPro && c.interests) ? `<div class="contact-interests"><span class="contact-field-lbl">Interesses</span><span>${esc(c.interests)}</span></div>` : '',
    c.notes ? `<div class="contact-notes"><span class="contact-field-lbl">Notas</span><span>${esc(c.notes)}</span></div>` : '',
    recentInter.length ? `<div class="contact-inter-inline"><div class="contact-field-lbl" style="margin-bottom:4px">Interações (${(c.interactions||[]).length})</div>${recentInter.map(i => {const it = INTERACTION_TYPES.find(t => t.id === i.type) || INTERACTION_TYPES[0]; return `<div class="interaction-row"><span class="dir ${i.direction}">${i.direction==='out'?ico('arrow-up'):ico('arrow-down')}</span><span style="flex:none">${ico(INTERACTION_ICON[it.id] || 'more')} ${it.n}</span><span class="note">${esc(i.note || '')}</span><span style="color:var(--mu);font-size:10px">${fmtDate(iso(new Date(i.at)))}</span></div>`;}).join('')}</div>` : ''
  ].filter(Boolean).join('');
  const acts = inSheet ? '' : `<div class="acts" style="margin-top:8px"><button data-a="contactLog" data-id="${c.id}">${ico('plus')} Log</button>${c.waitingFor?`<button data-a="contactClearWaiting" data-id="${c.id}">Cancelar aguardando</button>`:''}${isSnoozed?`<button data-a="contactUnsnooze" data-id="${c.id}">Cancelar adiamento</button>`:''}<button data-a="cArchive" data-id="${c.id}">${c.archived?'Restaurar':'Arquivar'}</button><button data-a="cDel" data-id="${c.id}" aria-label="Excluir contato" title="Excluir contato">${ico('x')} Excluir</button></div>`;
  return `${inlineBlocks}<div class="form"><label class="full">Nome<input data-p="${esc(k('n'))}" value="${esc(c.n)}"></label><label>Categoria<select data-p="${esc(k('cat'))}">${selOptions((isPro?CAT_PRO:CAT_PERSONAL).map(x=>[x,x]), c.cat)}</select></label><label>Investimento<select data-p="${esc(k('priority'))}">${selOptions(invOpts, c.priority)}</select></label><label>Cadência (dias)<input type="number" data-p="${esc(k('cadence'))}" value="${c.cadence||30}"></label><label>Último<input type="date" data-p="${esc(k('lastContact'))}" value="${esc(c.lastContact||'')}"></label><label>Próximo<input type="date" data-p="${esc(k('nextContact'))}" value="${esc(c.nextContact||'')}"></label><label class="full">Próximo passo<input data-p="${esc(k('nextAction'))}" value="${esc(c.nextAction||'')}" placeholder="${isPro ? 'Enviar portfólio / propor call na terça' : 'Chamar para um café no fim de semana'}"></label><label>${isPro ? 'Onde / Canal' : 'Onde se falam'}<input data-p="${esc(k('where'))}" value="${esc(c.where||'')}"></label><label class="full">Rede social<input data-p="${esc(k('url'))}" value="${esc(c.url||'')}" placeholder="${socialPh}"></label>${isPro ? `<label>Cargo<input data-p="${esc(k('role'))}" value="${esc(c.role||'')}"></label>` : `<label>Aniversário<input type="date" data-p="${esc(k('birthday'))}" value="${esc(c.birthday||'')}"></label>`}${isPro ? `<label>Aniversário<input type="date" data-p="${esc(k('birthday'))}" value="${esc(c.birthday||'')}"></label>` : ''}<label class="full">Contexto<input data-p="${esc(k('context'))}" value="${esc(c.context||'')}" placeholder="${isPro ? 'Como conheceu / relação profissional' : 'De onde conhece / fase da vida'}"></label>${isPro ? '' : `<label class="full">Interesses / Assuntos<input data-p="${esc(k('interests'))}" value="${esc(c.interests||'')}" placeholder="Cinema, música, jogos, viagens…"></label>`}<label class="full">Última conversa<input data-p="${esc(k('lastConversation'))}" value="${esc(c.lastConversation||'')}"></label><label class="full">Tags<input data-p="${esc(k('tagsStr'))}" list="contactTags" value="${esc(tagList(c.tags).join(', '))}"></label><label class="full">Notas<textarea data-p="${esc(k('notes'))}" rows="3" placeholder="${isPro ? 'Briefing, referências, projetos ou detalhes livres' : 'Assuntos, gostos e detalhes para lembrar'}">${esc(c.notes||'')}</textarea></label></div>${acts}`;
}
/* v137 — aba Pessoas: um ponto de entrada, listas separadas por tipo (score e categorias continuam próprios). */
function viewPeople() {
  const all = alive(S.contacts);
  const nPro = all.filter(c => c.type === 'pro' && !c.archived).length;
  const nPer = all.filter(c => c.type === 'personal' && !c.archived).length;
  const seg = `<div class="view-toggle people-seg" role="tablist" aria-label="Rede profissional ou pessoal e amizades"><button role="tab" aria-selected="${peopleMode === 'pro'}" class="${peopleMode === 'pro' ? 'on' : ''}" data-a="peopleSeg" data-type="pro">${ico('briefcase')} Rede profissional <span class="count">${nPro}</span></button><button role="tab" aria-selected="${peopleMode === 'personal'}" class="${peopleMode === 'personal' ? 'on' : ''}" data-a="peopleSeg" data-type="personal">${ico('user')} Pessoal · Amizades <span class="count">${nPer}</span></button></div>`;
  // No desktop/tablet o segmento vive na subnav; o título mantém o nome da lista.
  const head = seg + `<h3 class="people-desktop-heading">${peopleMode === 'personal' ? 'Amizades e vínculos' : 'Rede profissional'}</h3>`;
  return viewContacts(peopleMode, head);
}
/* v140 — nome plausível no modo discreto: primeiro nome + inicial do sobrenome.
   Tarja (••/···) anuncia que algo está escondido; um nome curto não. */
function maskContactName(n) {
  const parts = String(n == null ? '' : n).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '—';
  if (parts.length === 1) return parts[0];
  return parts[0] + ' ' + parts[parts.length - 1].charAt(0).toUpperCase() + '.';
}
function contactCard(c, score, type) {
  const isPro = type !== 'personal';
  const status = contactStatus(c);
  const days = c.lastContact ? daysBetween(c.lastContact, iso(new Date())) : null;
  const rate = contactResponseRate(c); const rateCls = rate == null ? '' : rate >= 0.6 ? 'good' : rate < 0.2 ? 'bad' : '';
  const depth = connectionDepth(c); const fav = isOrbitFavorite(c.id);
  const inv = contactInvestMeta(c.priority, type);
  const isSnoozed = c.snoozedUntil && c.snoozedUntil > iso(new Date());
  const cls = (isSnoozed ? 'snoozed' : status.k === 'atrasado' ? 'overdue' : status.k === 'hoje' ? 'due' : c.waitingFor ? 'waiting' : '') + (inv.level === 2 ? ' low-invest' : '');
  const depthLabel = ['', '· interno', '· regular', '· distante'][depth];
  const linkedClient = isPro && c.clientId ? clientById(c.clientId) : null;
  const hidden = discreet && !revealedContacts.has(c.id);
  // v139 — no modo discreto o conteúdo sensível não é renderizado (não é só CSS).
  const vis = frag => hidden ? '' : frag;
  const clientBadge = linkedClient ? `<span class="tag contact-client" style="color:var(--ok);cursor:pointer" data-a="gotoClient" data-id="${linkedClient.id}">${ico('chevron-down','ico--next')} ${esc(linkedClient.n)}</span>` : '';
  const social = parseSocialLink(c.url);
  const socialChip = social
    ? `<span class="contact-social contact-url">${social.href
      ? `<a class="contact-social-link" href="${esc(social.href)}" target="_blank" rel="noopener noreferrer" title="Abrir ${esc(social.platform)}">${esc(social.label)} ↗</a>`
      : `<span class="contact-social-handle">${esc(social.label)}</span>`}<button type="button" class="contact-social-copy" data-a="contactCopySocial" data-id="${c.id}" title="Copiar rede social" aria-label="Copiar rede social">${ico('copy')}</button></span>`
    : '';
  const investBtn = vis(`<button type="button" class="contact-invest contact-invest--${inv.level}" data-a="contactCycleInvest" data-id="${c.id}" title="${esc(inv.hint)} (clique para alternar)">${prMark(inv.level)}<span>${esc(inv.short)}</span></button>`);
  const bdayTag = !isPro && c.birthday ? vis(`<span class="tag tag-extra">${ico('calendar')} ${esc(fmtDate(c.birthday))}</span>`) : '';
  const oneHighlight = vis(c.nextAction
    ? `<div class="contact-next">${ico('flag')} ${esc(c.nextAction)}</div>`
    : (c.lastConversation ? `<div class="contact-last-conv">"${esc(c.lastConversation)}"</div>` : ''));
  const inSheet = !!(entitySheet && entitySheet.kind === 'contact' && entitySheet.id === c.id);
  const detailsHtml = (hidden || inSheet) ? '' : `<details data-eid="${c.id}" ${openEdits.has(c.id)?'open':''}><summary>Detalhes e edição</summary>${contactEditFormHtml(c, type, false)}</details>`;
  return `<div class="contact-card ${cls}${hidden ? ' discreet' : ''}" data-cid="${c.id}" data-contact-card="${c.id}" style="--c:${themeColor(status.color)}"><div class="big" style="margin-bottom:2px"><span class="contact-name">${esc(hidden ? maskContactName(c.n) : c.n)}</span>${investBtn}<span class="badge" style="color:${themeColor(status.color)}"${hidden ? '' : ` title="${esc(contactScoreBreakdown(c))}"`}>${hidden ? (STATUS_SHORT[status.k] || 'Em dia') : status.label}</span><button type="button" class="contact-fav ${fav ? 'on' : ''}" data-a="contactOrbitFav" data-id="${c.id}" aria-pressed="${fav}" title="${fav ? 'Remover favorito' : 'Favoritar'}" aria-label="${fav ? 'Remover favorito' : 'Favoritar'}">${fav ? '★' : '☆'}</button>${discreet ? `<button class="contact-reveal" data-a="contactReveal" data-id="${c.id}" title="${hidden ? 'Ver detalhes' : 'Ocultar'}" aria-label="${hidden ? 'Ver detalhes do contato' : 'Ocultar contato'}">${ico(hidden ? 'more' : 'x')}</button>` : ''}</div><div class="meta">${hidden ? '' : `<span class="tag">${esc(c.cat)}</span>`}${vis(c.where?`<span class="tag tag-extra">${esc(c.where)}</span>`:'')}${isPro ? vis(c.role?`<span class="tag tag-extra">${esc(c.role)}</span>`:'') : bdayTag}${hidden ? '' : (days != null?`<span class="tag">${days}d atrás</span>`:'<span class="tag">sem contato</span>')}${c.waitingFor?`<span class="waiting-pill">${ico('clock')} ${!hidden && c.waitingSince ? Math.floor((Date.now()-c.waitingSince)/86400000)+'d' : ''}</span>`:''}${isSnoozed?`<span class="snoozed-pill">${ico('pause')} ${hidden ? '' : fmtDate(c.snoozedUntil)}</span>`:''}${isPro ? vis(rate != null?`<span class="response-rate ${rateCls} tag-extra" title="Taxa de resposta">${ico('repeat')} ${Math.round(rate*100)}%</span>`:'') : ''}${vis(depthLabel?`<span class="tag tag-extra" style="opacity:.7">${depthLabel}</span>`:'')}${vis(clientBadge)}${vis(socialChip)}</div>${vis((c.tags||[]).length?`<div class="meta contact-tags" style="margin-top:2px">${(c.tags||[]).map(t => `<span class="tag" style="background:color-mix(in srgb,var(--ac) 10%,var(--s2))">${esc(t)}</span>`).join('')}</div>`:'')}${oneHighlight}<div class="quick-actions"><button class="primary" data-a="contactSend" data-id="${c.id}">${ico('arrow-up')} Enviei</button><button class="secondary" data-a="contactReceive" data-id="${c.id}">${ico('arrow-down')} Recebi</button><button class="secondary" data-a="contactSnooze" data-id="${c.id}">${ico('pause')} ${isPro ? 'Adiar' : 'Pausar'}</button>${isPro && !c.clientId?`<button class="secondary" data-a="contactConvert" data-id="${c.id}">→ Virou cliente</button>`:''}</div>${detailsHtml}</div>`;
}
/* v139 — teto por anel. Nó-aresta perde legibilidade com muita gente (Dunbar: camadas
   de ~5/15/50/150); o excedente vira um "+N" que abre a lista. */
const ORBIT_CAP = {1: 10, 2: 18, 3: 26};
/* O4 — inicial do dono no centro da órbita. Sem nome salvo no estado: usa o
   e-mail/usuário autenticado e cai em "V" (você) quando não há sessão. */
function orbitInitial() {
  let who = '';
  try {
    const a = window.__auth && window.__auth.getState ? window.__auth.getState() : null;
    const u = a && a.user;
    if (u) who = (u.user_metadata && (u.user_metadata.name || u.user_metadata.full_name)) || u.email || '';
  } catch (e) {}
  const ini = initials(who);
  return ini && ini !== '?' ? ini.slice(0, 1) : 'V';
}
const STATUS_SHORT = {atrasado: 'Atrasado', hoje: 'Hoje', aguardando: 'Aguardando', snoozed: 'Adiado', agendado: 'Em dia', interagido: 'Sem próximo', novo: 'Novo', arquivado: 'Arquivado'};
/* O5 — mini-card do primeiro toque. No modo discreto não há nome completo,
   categoria, conversa, tags nem score; só o nome plausível e o status neutro. */
function orbitMiniCard(c) {
  const status = contactStatus(c);
  const hidden = discreet;
  const fav = isOrbitFavorite(c.id);
  const name = hidden ? maskContactName(c.n) : c.n;
  const statusLabel = hidden ? (STATUS_SHORT[status.k] || 'Em dia') : status.label;
  const last = (!hidden && c.lastConversation) ? c.lastConversation : '';
  return `<div class="orbit-mini" role="group" aria-label="Contato selecionado">
    <div class="orbit-mini-top"><b>${esc(name)}</b><button type="button" data-a="contactOrbitClose" aria-label="Fechar contato" title="Fechar">${ico('x')}</button></div>
    <div class="orbit-mini-meta">${hidden || !c.cat ? '' : `<span class="tag">${esc(c.cat)}</span>`}<span class="orbit-mini-status">${esc(statusLabel)}</span></div>
    ${last ? `<div class="orbit-mini-last">${esc(last)}</div>` : ''}
    <div class="orbit-mini-actions"><button type="button" data-a="contactOrbitOpen" data-id="${c.id}">Abrir na lista</button><button type="button" data-a="contactOrbitFav" data-id="${c.id}" aria-pressed="${fav}">${fav ? '★' : '☆'} ${fav ? 'Favorito' : 'Favoritar'}</button></div>
  </div>`;
}
function openOrbitContact(c) {
  if (!c) return;
  orbitSelectedId = null;
  contactView[c.type] = 'list';
  saveContactView();
  render();
  setTimeout(() => {
    const card = document.querySelector('[data-cid="' + c.id + '"]');
    if (!card) return;
    card.scrollIntoView({behavior: 'smooth', block: 'center'});
    card.classList.add('highlight');
    setTimeout(() => card.classList.remove('highlight'), 2100);
  }, 80);
}
function renderOrbit(type, contacts, keepIds) {
  if (!contacts.length) return '<div class="orbit-wrap"><div class="msg">Nenhum contato.</div></div>';
  const W = 360, H = 360, CX = W/2, CY = H/2;
  const rings = {1: 55, 2: 110, 3: 160};
  const isPro = type === 'pro';
  const cats = (isPro ? CAT_PRO : CAT_PERSONAL).slice();
  // Contatos antigos podem ter categoria fora da lista atual; ganham setor próprio.
  contacts.forEach(c => { if (c.cat && cats.indexOf(c.cat) < 0) cats.push(c.cat); });
  const nCats = Math.max(1, cats.length);
  const sectorSize = (2 * Math.PI) / nCats;
  const depthFilter = orbitDepthFilter[type] || 0;
  const fav = id => isOrbitFavorite(id);

  // O5 — favoritos são puxados para o anel íntimo; o resto segue connectionDepth.
  const byDepth = {1: [], 2: [], 3: []};
  contacts.forEach(c => {
    const d = fav(c.id) ? 1 : connectionDepth(c);
    (byDepth[d] || byDepth[3]).push(c);
  });
  let hidden = 0;
  const total = {}, kept = {};
  [1, 2, 3].forEach(d => {
    const all = byDepth[d].slice().sort((a, b) => {
      const fa = fav(a.id) ? 1 : 0, fb = fav(b.id) ? 1 : 0;
      if (fa !== fb) return fb - fa;
      return contactScore(b) - contactScore(a);
    });
    total[d] = all.length;
    hidden += Math.max(0, all.length - ORBIT_CAP[d]);
    kept[d] = all.slice(0, ORBIT_CAP[d]);
  });

  // Divisórias de categoria: o ângulo é o setor, o raio continua sendo a profundidade.
  let sectorSvg = '';
  for (let i = 0; i < nCats; i++) {
    const a = -Math.PI / 2 + i * sectorSize;
    const x1 = Math.round(CX + 20 * Math.cos(a)), y1 = Math.round(CY + 20 * Math.sin(a));
    const x2 = Math.round(CX + rings[3] * Math.cos(a)), y2 = Math.round(CY + rings[3] * Math.sin(a));
    sectorSvg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="orbit-sector" data-cat="${esc(cats[i] || '')}"/>`;
  }

  const theme = (typeof THEMES !== 'undefined' && S && S.cfg && THEMES[S.cfg.theme]) || null;
  const nodeShape = (theme && theme.orbitNode) || 'circle';
  const openStatus = {atrasado: 1, aguardando: 1, snoozed: 1};
  let nodesSvg = '';
  [1, 2, 3].forEach(depth => {
    const arr = kept[depth];
    const r = rings[depth];
    const byCat = {};
    arr.forEach(c => {
      const ci = Math.max(0, cats.indexOf(c.cat));
      (byCat[ci] = byCat[ci] || []).push(c);
    });
    Object.keys(byCat).forEach(k => {
      const ci = +k, list = byCat[k];
      const start = -Math.PI / 2 + ci * sectorSize + sectorSize * 0.14;
      const span = sectorSize * 0.72;
      list.forEach((c, i) => {
        const t = list.length === 1 ? 0.5 : i / (list.length - 1);
        const angle = start + span * t;
        const x = Math.round(CX + r * Math.cos(angle));
        const y = Math.round(CY + r * Math.sin(angle));
        const status = contactStatus(c);
        const size = c.priority === 0 ? 12 : c.priority === 1 ? 9 : 7;
        const sc = contactScore(c);
        const isFav = fav(c.id);
        const dim = depthFilter && depthFilter !== depth ? ' orbit-node--dim' : '';
        const tagDim = keepIds && !keepIds.has(c.id) ? ' orbit-node--dim' : '';
        const sel = orbitSelectedId === c.id ? ' orbit-node--sel' : '';
        const nodeCls = 'orbit-node' + (openStatus[status.k] ? ' orbit-node--open' : '') +
          (status.k === 'atrasado' ? ' orbit-node--late' : '') +
          (isFav ? ' orbit-node--fav' : '') + sel + dim + tagDim;
        const aria = discreet ? `Contato · ${STATUS_SHORT[status.k] || '···'}` : `${c.n} · ${status.label}`;
        const title = discreet ? `Contato · ${STATUS_SHORT[status.k] || '···'}` : `${c.n} · score ${sc} · ${status.label}`;
        const lbl = discreet ? '' : initials(c.n);
        const hit = Math.max(12, Math.round(size * 1.7));
        // O5 — "aguardando"/"adiado" têm cor dessaturada; mistura com tx para
        // o nó não sumir nos temas escuros (o segundo sinal continua no formato).
        const rawColor = themeColor(status.color);
        const nodeColor = (status.k === 'aguardando' || status.k === 'snoozed')
          ? `color-mix(in srgb, ${rawColor} 55%, var(--tx))` : rawColor;
        nodesSvg += `<g data-a="contactOrbitClick" data-id="${c.id}" data-depth="${depth}" role="button" tabindex="0" aria-label="${esc(aria)}"><title>${esc(title)}</title><circle cx="${x}" cy="${y}" r="${hit}" class="orbit-hit"/><use href="#o-${nodeShape}" x="-1" y="-1" width="2" height="2" transform="translate(${x} ${y}) scale(${size})" class="${nodeCls}" style="color:${nodeColor}"/>${isFav ? `<circle cx="${x}" cy="${y - size * 1.6}" r="2.1" class="orbit-fav-dot"/>` : ''}${depth <= 2 && lbl ? `<text x="${x}" y="${y + size + 10}" class="node-label${dim}${tagDim}">${esc(lbl)}</text>` : ''}</g>`;
      });
    });
  });

  const capLabel = `íntimo ${Math.min(total[1], ORBIT_CAP[1])} · regular ${Math.min(total[2], ORBIT_CAP[2])} · distante ${Math.min(total[3], ORBIT_CAP[3])}${hidden ? ` <span class="orbit-over">(+${hidden})</span>` : ''}`;
  const moreBtn = hidden ? `<button class="orbit-more" data-a="contactOrbitMore" data-type="${type}">+${hidden} outro${hidden > 1 ? 's' : ''} · ver em lista</button>` : '';
  const ringLabel = (d, txt) => `<text x="${CX}" y="${CY - rings[d] - 6}" class="orbit-labels${depthFilter && depthFilter !== d ? ' orbit-labels--dim' : ''}" data-depth="${d}">${txt}</text>`;
  const ringHit = [1, 2, 3].map(d => `<circle cx="${CX}" cy="${CY}" r="${rings[d]}" class="orbit-ring-hit" data-a="orbitRing" data-type="${type}" data-depth="${d}" role="button" tabindex="0" aria-label="Filtrar anel ${d === 1 ? 'íntimo' : d === 2 ? 'regular' : 'distante'}"/>`).join('');
  const ringsSvg = `<circle cx="${CX}" cy="${CY}" r="${rings[1]}" class="ring ring-1${depthFilter === 1 ? ' ring--on' : ''}"/><circle cx="${CX}" cy="${CY}" r="${rings[2]}" class="ring ring-2${depthFilter === 2 ? ' ring--on' : ''}"/><circle cx="${CX}" cy="${CY}" r="${rings[3]}" class="ring ring-3${depthFilter === 3 ? ' ring--on' : ''}"/>${ringHit}`;
  const centerMotif = motifName();
  const centerArt = centerMotif && centerMotif !== 'none' ? `<use href="#m-${centerMotif}" x="${CX - 52}" y="${CY - 52}" width="104" height="104" class="orbit-center-motif"/>` : '';
  const selected = orbitSelectedId && contacts.find(c => c.id === orbitSelectedId);
  const mini = selected ? orbitMiniCard(selected) : '';
  const legend = [['atrasado', '#e0626a'], ['hoje', '#e0a33b'], ['aguardando', '#6b3a5e', 1], ['em dia', '#4fb3a2'], ['novo', '#9a94a3']]
    .map(([label, color, mix]) => {
      const raw = themeColor(color);
      const bg = mix ? `color-mix(in srgb, ${raw} 55%, var(--tx))` : raw;
      return `<span><i style="background:${bg}"></i>${label}</span>`;
    }).join('') + '<span class="orbit-legend-fav"><i></i>favorito</span>';
  return `<div class="orbit-wrap">${mini}<svg class="orbit-svg" viewBox="0 0 ${W} ${H}">${sectorSvg}${ringsSvg}${centerArt}<circle cx="${CX}" cy="${CY}" r="13" class="center"/><text x="${CX}" y="${CY + 4}" class="orbit-center-initial">${esc(orbitInitial())}</text>${ringLabel(1, 'íntimo')}${ringLabel(2, 'regular')}${ringLabel(3, 'distante')}${nodesSvg}</svg><div class="orbit-legend">${legend}</div><div class="orbit-count">${capLabel}</div>${moreBtn}</div>`;
}

function viewCommands() {
  const cmds = [...S.commands].sort((a,b) => (a.order||0)-(b.order||0));
  return `<div class="msg cmd-hint">Pressione <kbd>?</kbd> para atalhos. <a href="#" data-a="showShortcuts" style="color:var(--ac);font-weight:700">Ver painel →</a></div>
    <div class="add"><input id="cmdN" placeholder="Nome"><input id="cmdCat" placeholder="Categoria" style="max-width:130px"><button data-a="cmdAdd" aria-label="Adicionar comando" title="Adicionar comando">${ico('plus')}</button></div>
    <details class="cmd-add-details"><summary>+ Comando completo</summary><div class="form" style="margin-top:6px"><label>Nome<input id="cmdN2"></label><label>Categoria<input id="cmdCat2"></label><label class="full">Comando<textarea id="cmdCmd" rows="3"></textarea></label><label class="full">Exemplo<input id="cmdEx"></label></div><button data-a="cmdAddFull" style="margin-top:6px">Adicionar</button></details>
    ${cmds.map(c => `<div class="cmd-card"><div class="big"><div><div class="cmd-name">${esc(c.n)}</div>${c.cat?`<div class="cmd-cat">${esc(c.cat)}</div>`:''}</div><div class="cmd-acts"><button data-a="cmdUp" data-id="${c.id}" aria-label="Subir comando" title="Subir">${ico('arrow-up')}</button><button data-a="cmdDown" data-id="${c.id}" aria-label="Descer comando" title="Descer">${ico('arrow-down')}</button><button data-a="cmdDel" data-id="${c.id}" aria-label="Excluir comando" title="Excluir">${ico('x')}</button></div></div><div class="cmd-body">${esc(c.cmd)}</div>${c.example?`<div class="cmd-ex"><code>${esc(c.example)}</code></div>`:''}</div>`).join('')}`;
}

function renderThemePreview() {
  return `<div class="theme-preview"><div class="theme-preview-title">Prévia ao vivo</div><div class="theme-preview-row"><span style="color:var(--ac);font-weight:700;font-size:14px">ATELIER</span><span style="color:var(--mu);font-size:12px">·</span><span style="color:var(--mu);font-size:12px">Nível 4 · 380 XP</span></div><div class="theme-preview-row"><span class="type-icon criativa">${ico('sparkle')}</span><span style="font-size:13px;font-weight:500">Editar teaser</span><span class="score-badge hot">78</span><span class="tag" style="color:var(--ac)">Carreira</span></div><div class="theme-preview-bar"><div></div></div></div>`;
}
function renderAreasSection() {
  const areas = getAllAreas();
  return `<div class="section-group"><h3 style="margin-top:0">Áreas</h3>
    <div class="msg">Áreas profissionais ou pessoais para classificar tarefas e projetos.</div>
    ${areas.map((a,i) => `<div class="area-row ${a.archived?'archived':''}">
      <input type="color" data-area-color="${a.id}" value="${esc(a.color)}">
      <input type="text" data-area-name="${a.id}" value="${esc(a.n)}">
      <button data-a="areaArch" data-id="${a.id}" title="${a.archived?'Restaurar':'Arquivar'}" aria-label="${a.archived?'Restaurar área':'Arquivar área'}">${a.archived?ico('repeat'):ico('arrow-down')}</button>
    </div>`).join('')}
    <div class="add" style="margin-top:8px">
      <input id="newAreaName" placeholder="Nova área">
      <input type="color" id="newAreaColor" value="#d4a84b" style="max-width:60px;padding:2px;height:36px">
      <button data-a="areaAdd" aria-label="Adicionar área" title="Adicionar área">${ico('plus')}</button>
    </div>
  </div>`;
}
function renderTrashSection() {
  const items = listAllDeleted();
  return `<div class="section-group"><h3 style="margin-top:0">Lixo (${items.length})</h3>
    <div class="msg">Itens deletados ficam aqui. Recupere ou exclua permanentemente. Mantém até 200 itens. <b>Tarefas no lixo são deste dispositivo</b> (não sincronizam).</div>
    ${items.length ? items.map(it => `<div class="trash-row">
      <span class="trash-info"><div class="trash-title">${esc(it.title)}</div><div class="trash-meta">${ico(TRASH_ICON[it.type] || 'trash')} ${it.label} · ${new Date(it.at).toLocaleDateString('pt-BR')}</div></span>
      <button data-a="trashRestore" data-type="${it.type}" data-id="${it.obj.id}">${ico('repeat')} Restaurar</button>
      <button data-a="trashDelete" data-type="${it.type}" data-id="${it.obj.id}" aria-label="Excluir permanentemente" title="Excluir permanentemente">${ico('x')}</button>
    </div>`).join('') : '<div class="msg">Lixo vazio.</div>'}
    ${items.length ? `<div class="acts" style="margin-top:8px"><button data-a="trashEmpty" style="background:var(--er);color:var(--on-ac,var(--bg));border-color:var(--er)">Esvaziar lixo</button></div>` : ''}
  </div>`;
}
/* --- PONTE DO AGENTE NA TELA (somente leitura) ---
   Campo de comando + Executar → ATELIER_AGENT.execute; saída JSON em <pre>
   real no DOM (texto, não canvas) + Copiar retorno. Escrita pela ponte é
   bloqueada aqui (read_only_bridge); pelo console/MCP logado, segue auditada. */
function agentBridgeInfo() {
  let email = '';
  try { const st = (typeof window !== 'undefined' && window.__auth && window.__auth.getState) ? window.__auth.getState() : null; if (st && st.user) email = st.user.email || st.user.id || ''; } catch (e) {}
  let sync = '';
  try { const ss = (typeof window !== 'undefined' && window.__sync && window.__sync.getState) ? window.__sync.getState() : null; if (ss) sync = (ss.stateLabel || ss.status || '') + (ss.pending != null ? ' · ' + ss.pending + ' pendente(s)' : '') + (ss.lastSyncAt ? ' · última sync ' + new Date(ss.lastSyncAt).toLocaleString('pt-BR') : ''); } catch (e) {}
  return { email, sync };
}
function agentBridgeSection() {
  const info = agentBridgeInfo();
  const out = (typeof window !== 'undefined' && window.__agentBridgeOut) || '';
  return `<div class="section-group" data-testid="agent-bridge"><h3 style="margin-top:0">Agente (IA)</h3><div class="msg" data-testid="agent-account">Conta: <b>${esc(info.email || 'sem login')}</b><span id="agentSyncInfo" data-testid="agent-sync">${info.sync ? ' · Sync: ' + esc(info.sync) : ''}</span></div><div class="msg" style="font-size:11.5px">Somente leitura. Ex.: <code>[ATELIER:HOJE]</code> · <code>[ATELIER:VAGAS followup=vencido]</code> · <code>[ATELIER:HISTORICO dias=7]</code> · JSON <code>{"op":"hoje","args":{}}</code></div><label class="full">Comando do agente<textarea id="agentCmd" rows="2" data-testid="agent-cmd" placeholder="[ATELIER:HOJE]"></textarea></label><div class="acts" style="margin-top:8px"><button data-a="agentExec" data-testid="agent-exec">Executar</button><button data-a="agentCopy" id="agentCopyBtn" data-testid="agent-copy" ${out ? '' : 'disabled'}>Copiar retorno</button></div><pre id="agentOut" class="agent-out" data-testid="agent-out" role="status" aria-live="polite">${esc(out)}</pre></div>`;
}
function agentBridgeRun(raw) {
  raw = String(raw || '').trim();
  const fail = (code, message) => ({ ok: false, error: { code, message } });
  if (!raw) return fail('invalid_args', 'Cole um comando do agente, por exemplo [ATELIER:HOJE].');
  const AG = (typeof window !== 'undefined') ? window.ATELIER_AGENT : null;
  if (!AG || typeof AG.execute !== 'function') return fail('agent_unavailable', 'Modo agente indisponível nesta tela.');
  let op = '', cmd = raw;
  try {
    if (raw.startsWith('{')) { cmd = JSON.parse(raw); op = cmd.op || cmd.command || ''; }
    else { const p = (typeof AG.parseText === 'function') ? AG.parseText(raw) : null; op = p ? p.op : ''; }
  } catch (e) { return fail('invalid_args', 'Comando inválido: ' + e.message); }
  const WRITE = ['criar','criartarefa','tarefa','create','editar','editartarefa','editarvaga','mover','moverdata','movertarefa','adiar','adiartarefa','postpone','concluir','concluirtarefa','complete','duplicar','duplicartarefa','copiar','copiartarefa','repetir','repetirtarefa','recorrencia','recorrenciatarefa','definirrecorrencia','pararrecorrencia','pararrecorrencias','pararrepeticao','pararrepetir','removerrecorrencia','removerrepeticao','registrarvaga','criarvaga','vaga','registrarfollowup','followup','faleihoje','proporexclusao','confirmarexclusao','apagar','apagartarefa','excluir','excluirtarefa','deletar','deletartarefa','limpar','delete','desfazer','undo'];
  const n = String(op || '').toLowerCase().replace(/[^a-z]/g, '');
  const blocked = (typeof AG.isWriteOp === 'function') ? AG.isWriteOp(op) : (WRITE.indexOf(n) >= 0);
  if (blocked) return fail('read_only_bridge', 'A ponte da UI é somente leitura. Para escrever, use o console/MCP com o app logado (operação auditada).');
  return AG.execute(cmd);
}
function agentBridgeShow(text) {
  try { window.__agentBridgeOut = text || ''; } catch (e) {}
  const el = document.getElementById('agentOut'); if (el) el.textContent = text || '';
  const b = document.getElementById('agentCopyBtn'); if (b) b.disabled = !text;
}
function externalApiSection() {
  return `<div class="section-group" data-testid="external-api-doc"><h3 style="margin-top:0">API externa e MCP</h3><div class="msg"><b>Esta tela é só a ponte de leitura (UI).</b> O campo “Executar” acima roda <code>ATELIER_AGENT.execute</code> na sua sessão logada e bloqueia qualquer escrita. Se você não subiu os arquivos em <code>tools/</code>, o Ateliê web não expõe API nem MCP; só esta UI.</div><div class="msg" style="font-size:11.5px;line-height:1.6">API HTTP e MCP externos: <code>tools/atelier-agent-server.js</code> e <code>tools/atelier-agent-mcp.js</code>, rodando em Node. Exigem <code>ATELIER_AGENT_TOKEN</code> no ambiente/cofre (e <code>ATELIER_SUPABASE_REFRESH_TOKEN</code> para sincronizar com o Supabase, sempre sob RLS, nunca <code>service_role</code>). Endpoints: <code>/health</code>, <code>/capabilities</code>, <code>/execute</code>, <code>/sync/status</code>, <code>/sync/run</code>, <code>/backup</code>. Ferramentas MCP: <code>atelier_capabilities</code>, <code>atelier_hoje</code>, <code>atelier_vagas</code>, <code>atelier_metas</code>, <code>atelier_metas_relatorio</code>, <code>atelier_meta_criar</code>, <code>atelier_meta_editar</code>, <code>atelier_meta_status</code>, <code>atelier_meta_marco</code>, <code>atelier_meta_aporte</code>, <code>atelier_meta_habito</code>, <code>atelier_meta_checkin</code>, <code>atelier_meta_vinculo</code>, <code>atelier_meta_tarefa</code>, <code>atelier_auditoria</code>, <code>atelier_execute</code>, <code>atelier_sync_status</code>, <code>atelier_sync_run</code>. Escritas externas exigem dry-run + confirmação (e o MCP já cuida do fluxo) e ficam auditadas; desfazer restaura metas também. Nunca cole tokens no chat.</div></div>`;
}
function viewConfig() {
  const jsonStr = JSON.stringify(S, null, 1);
  const currentTheme = S.cfg.theme || 'obsidian';
  const customAccent = S.cfg.accentColor;
  const themeCards = Object.entries(THEMES).map(([id, t]) => {
    const axis = `${t.mode === 'light' ? 'CLARO' : 'ESCURO'}${t.look ? ' · ' + t.look.toUpperCase() : ''}`;
    const art = themeArtVars({...t, ac: customAccent && id === currentTheme ? customAccent : t.ac});
    return `<button class="theme-card ${id === currentTheme ? 'on' : ''}" data-a="setTheme" data-id="${id}" data-testid="theme-option" aria-label="Tema ${esc(t.n)}" style="${art}"><div class="theme-swatch" style="background:${t.bg};border-bottom:1px solid ${t.bd}"><span class="ts-aa" aria-hidden="true">Aa</span><span class="ts-dot" style="background:${customAccent && id === currentTheme ? customAccent : t.ac};color:${customAccent && id === currentTheme ? customAccent : t.ac}"></span><span class="ts-bar" style="background:${themeBarGradient(t)}"></span><span class="ts-dot" style="background:${t.bu};color:${t.bu}"></span></div><div class="theme-info"><div class="theme-name">${esc(t.n)}</div><div class="theme-desc">${esc(t.desc)}</div><div class="theme-axis" style="font-size:8.5px;line-height:1.2;color:var(--mu);margin-top:2px;letter-spacing:.03em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(axis)}</div></div></button>`;
  }).join('');
  const customRow = `<div class="custom-accent-row"><span style="font-size:12px;color:var(--mu)">Accent customizado:</span><input type="color" value="${esc(customAccent || THEMES[currentTheme].ac)}" data-a="setCustomAccent"><button data-a="clearCustomAccent" ${customAccent ? '' : 'disabled'}>${customAccent ? 'Remover custom' : 'Usar padrão do tema'}</button>${customAccent ? `<span style="font-size:11px;color:var(--mu)">Ativo: ${esc(customAccent)}</span>` : ''}</div>`;
  const palette = THEMES[currentTheme].palette || [];
  const paletteSwatches = palette.length ? `<div style="display:flex;gap:4px;margin:8px 0;flex-wrap:wrap">${palette.map((c, i) => `<span title="${PALETTE_ROLES[i]}" style="width:26px;height:26px;border-radius:6px;border:1px solid var(--bd);background:${c};display:inline-block"></span>`).join('')}</div>` : '';
  const paletteRow = `<label class="full" style="flex-direction:row;align-items:center;gap:8px;margin-top:8px"><input type="checkbox" data-c="themePalette" ${S.cfg.themePalette !== false ? 'checked' : ''} style="width:auto">Usar a paleta do tema em labels, áreas, habilidades e cores de tarefa</label>${paletteSwatches}<div class="msg" style="font-size:11.5px">Desligado = as cores que você escolheu. O toggle é local deste dispositivo.</div>`;
  const cur = S.cfg.primaryCurrency || 'BRL';
  const snapCopy = readRestorableCopy('snapshot');
  const prevCopy = readRestorableCopy('prev');
  const corruptRaw = readCorruptContent();
  const fmtCopyDate = ts => (typeof ts === 'number' && isFinite(ts)) ? new Date(ts).toLocaleString('pt-BR') : 'data desconhecida';
  const contactsJson = JSON.stringify(S.contacts || []).length;
  const nInter = (S.contacts || []).reduce((n, c) => n + (c.interactions || []).length, 0);
  const trashCount = listAllDeleted().length;
  const lastBackupTxt = S.cfg.lastBackupAt ? new Date(S.cfg.lastBackupAt).toLocaleString('pt-BR') : 'nunca';

  const rel = (typeof APP_RELEASE !== 'undefined' && APP_RELEASE) ? APP_RELEASE : { version: 'v197', build: '2026-12-23.197', date: '', changelog: [] };
  const releaseSection = `<div class="section-group" data-testid="app-version"><h3 style="margin-top:0">Versão</h3><div class="msg" data-testid="app-version-current"><b data-testid="app-version">${esc(rel.version)}</b>${rel.build ? ' · <span data-testid="app-build">build ' + esc(rel.build) + '</span>' : ''}${rel.date ? ' · ' + esc(rel.date) : ''}</div>${(rel.changelog || []).length ? `<details data-testid="app-changelog"><summary>Novidades desta versão</summary><ul style="margin:6px 0 0 18px;padding:0;font-size:12px;color:var(--mu);line-height:1.5">${rel.changelog.map(line => `<li>${esc(line)}</li>`).join('')}</ul></details>` : ''}</div>`;
  return `
    ${typeof authSection === 'function' ? authSection() : ''}

    ${typeof syncSection === 'function' ? syncSection() : ''}

    <div class="section-group"><h3 style="margin-top:0">Aparência</h3>${renderThemePreview()}<div class="theme-grid">${themeCards}</div>${customRow}${paletteRow}</div>

    <div class="section-group"><h3 style="margin-top:0">Preferências</h3><div class="form"><label>Alerta de foco (min)<input type="number" data-c="focus" value="${S.cfg.focus||50}"></label><label>Capacidade diária<input type="number" data-c="cap" value="${S.cfg.cap||360}"></label><label>Moeda principal<select data-c="primaryCurrency">${selOptions(Object.keys(CURRENCIES).map(c=>[c,CURRENCIES[c].sym+' '+c]), cur)}</select></label><label>Câmbio USD→BRL<input type="number" step="0.01" data-c="usdRate" value="${S.cfg.usdRate||5.2}"></label><label>Câmbio EUR→BRL<input type="number" step="0.01" data-c="eurRate" value="${S.cfg.eurRate||5.6}"></label><label>Densidade tarefas<select data-c="taskDensity">${selOptions([['auto','Auto (mobile: compacto)'],['compact','Sempre compacto'],['full','Sempre completo']], S.cfg.taskDensity||'auto')}</select></label><label class="full" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" data-c="autoPriority" ${S.cfg.autoPriority?'checked':''} style="width:auto">Prioridade automática</label></div><div class="acts" style="margin-top:10px"><button data-a="toggleDiscreet">${discreet ? 'Modo discreto: ligado' : 'Modo discreto: desligado'}</button><button data-a="onboardingOpen">Rever apresentação</button></div></div>

    <details class="cfg-disclosure"><summary>Timer de foco · padrão ${S.cfg.defaultFocus||25}min</summary><div class="cfg-disclosure-body"><div class="msg">Durações rápidas:</div><div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">${(S.cfg.focusDurations||[]).map(m => `<span class="tag" style="display:inline-flex;align-items:center;gap:4px;padding:4px 8px">${m}min<button data-a="focusDurRem" data-m="${m}" style="padding:0 4px;background:none;border:none;color:var(--mu);cursor:pointer;font-size:11px" aria-label="Remover ${m}min">${ico('x')}</button></span>`).join('')}</div><div class="add" style="margin-top:6px"><input type="number" id="focusDurAdd" placeholder="Nova duração (min)" style="max-width:180px"><button data-a="focusDurAdd">${ico('plus')}</button></div><div class="form" style="margin-top:8px"><label>Duração padrão (foco)<select data-c="defaultFocus">${selOptions((S.cfg.focusDurations||[]).map(m => [m, m+'min']), S.cfg.defaultFocus||25)}</select></label><label>Descanso curto (min)<input type="number" data-c="brk" value="${S.cfg.brk||5}"></label><label>Descanso longo (min)<input type="number" data-c="longBrk" value="${S.cfg.longBrk||15}"></label><label class="full" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" data-c="focusNoStop" ${S.cfg.focusNoStop?'checked':''} style="width:auto">Sempre sair do foco sem parar timer</label></div></div></details>

    <details class="cfg-disclosure"><summary>Personalização · Áreas e Logo</summary><div class="cfg-disclosure-body">
      ${renderAreasSection()}
      <div class="section-group"><h3 style="margin-top:0">Logo</h3><div class="msg">Opcional. PNG, SVG ou WEBP (máx 500KB).</div>${S.cfg.logo ? `<div style="margin:8px 0;display:flex;align-items:center;gap:8px"><img src="${esc(S.cfg.logo)}" alt="Logo" style="max-height:44px;max-width:160px;background:var(--s2);padding:6px;border-radius:8px"><span style="font-family:var(--font-display);font-size:24px;color:var(--ac);font-weight:700">ATELIER</span></div>` : ''}<div class="form"><label class="full">Enviar logo<input type="file" id="logoInput" accept="image/png,image/svg+xml,image/webp"></label></div>${S.cfg.logo ? `<div class="acts" style="margin-top:6px"><button data-a="logoRemove">Remover logo</button></div>` : ''}</div>
    </div></details>

    <details class="cfg-disclosure"><summary>Backup e dados · último: ${esc(lastBackupTxt)}${trashCount ? ` · ${trashCount} no lixo` : ''}</summary><div class="cfg-disclosure-body">
      <div class="section-group"><h3 style="margin-top:0">Backup</h3><div class="msg">Último backup: ${esc(lastBackupTxt)}</div><div class="warn" id="backupContext" data-testid="backup-context" style="background:color-mix(in srgb,var(--wr) 15%,var(--s1));border:1px solid var(--wr);border-radius:8px;padding:8px 10px;font-size:12px;margin:8px 0">${esc(backupContextText())}</div><textarea id="exp" rows="5" readonly>${esc(jsonStr)}</textarea><div class="acts"><button data-a="dl">Baixar JSON</button><button data-a="cpj">Copiar JSON</button></div></div>

      <div class="section-group"><h3 style="margin-top:0">Importar</h3><div class="form"><label class="full">Selecionar arquivo JSON<input type="file" id="importFileInput" accept=".json,application/json"></label></div><textarea id="imp" rows="4" placeholder="Ou cole o JSON do backup aqui" style="margin-top:8px"></textarea><div class="acts"><button data-a="imp">Importar texto colado</button></div><div class="msg">Snapshot do estado atual é salvo antes de substituir.</div></div>

      <div class="section-group"><h3 style="margin-top:0">Restaurar cópias</h3>
        ${snapCopy && !snapCopy.error ? `<div class="msg">Cópia automática de ${fmtCopyDate(snapCopy.ts)}.</div><div class="acts"><button data-a="restoreSnapshot">Restaurar cópia automática</button></div>` : (snapCopy && snapCopy.error ? '<div class="msg">A cópia automática existe, mas está inválida.</div>' : '<div class="msg">Nenhuma cópia automática disponível.</div>')}
        ${prevCopy && !prevCopy.error ? `<div class="msg">Cópia anterior à importação de ${fmtCopyDate(prevCopy.ts)}.</div><div class="acts"><button data-a="restorePrev">Restaurar cópia anterior</button></div>` : (prevCopy && prevCopy.error ? '<div class="msg">A cópia anterior existe, mas está inválida.</div>' : '')}
        ${corruptRaw ? `<div class="warn" style="background:color-mix(in srgb,var(--wr) 15%,var(--s1));border:1px solid var(--wr);border-radius:8px;padding:8px 10px;font-size:12px;margin:8px 0">Conteúdo preservado de uma leitura com problema. <b>Não é um backup válido</b> — use apenas para inspeção.</div><div class="acts"><button data-a="dlCorrupt">Baixar conteúdo preservado</button></div>` : ''}
        <div class="msg">Restaurar substitui os dados atuais; uma cópia do estado atual é guardada antes.</div>
      </div>

      ${renderTrashSection()}

      <div class="section-group"><h3 style="margin-top:0">Histórico de contatos</h3>
        <div class="msg">${(S.contacts || []).length} contatos · <b>${nInter}</b> interações · ~${Math.round(contactsJson / 1024)} KB.</div>
        <div class="acts" style="margin-top:8px"><button data-a="contactsCompact" ${nInter ? '' : 'disabled'}>Compactar histórico</button></div>
        <div class="msg" style="font-size:11.5px">Mantém as <b>${MAX_INTERACTIONS}</b> mais recentes (e todas dos últimos ${INTERACTION_KEEP_DAYS} dias). <b>Baixe um backup antes.</b></div>
      </div>

      <div class="section-group"><h3 style="margin-top:0">XP</h3><div class="form"><label>XP total<input type="text" readonly value="${Math.round(globalXp())}"></label><label>Nível<input type="text" readonly value="${levelInfo(globalXp()).lv}"></label></div><div class="acts" style="margin-top:8px"><button data-a="resetXp" style="background:var(--er);color:var(--on-ac,var(--bg));border-color:var(--er)">${ico('alert')} Resetar XP</button></div></div>

      <div class="section-group"><h3 style="margin-top:0">Resumo do estado</h3><div class="stats"><span>Tarefas: <b>${S.tasks.length}</b></span><span>Projetos: <b>${alive(S.projects).length}</b></span><span>Clientes: <b>${alive(S.clients).length}</b></span><span>Vagas: <b>${alive(S.applications).length}</b></span><span>Contatos: <b>${alive(S.contacts).length}</b></span><span>Áreas: <b>${getAreas().length}</b></span><span>XP: <b>${Math.round(globalXp())}</b></span></div></div>
    </div></details>

    <details class="cfg-disclosure"><summary>Avançado · Agente (IA), API externa e MCP</summary><div class="cfg-disclosure-body">
      ${agentBridgeSection()}
      ${externalApiSection()}
    </div></details>

    ${releaseSection}`;
}

/* --- REGISTRO DE VIEWS (chave = id da aba) --- */
const VIEWS = {
  week: viewWeek, q: viewQueue, jobs: viewJobs, proj: viewProjects,
  clients: viewClients, earn: viewEarnings,
  cal: viewCalendar, goal: viewGoals, skills: viewSkills, stats: viewStats, review: viewReview,
  rede: () => {peopleMode = 'pro'; return viewPeople();},
  friends: () => {peopleMode = 'personal'; return viewPeople();},
  people: viewPeople,
  history: viewHistory, cmds: viewCommands, config: viewConfig
};

/* --- MODAIS DE CONTATO --- */
function showSnoozeMenu(contactId) {
  const c = S.contacts.find(x => x.id === contactId); if (!c) return;
  closeSnoozeMenu();
  const el = document.createElement('div');
  el.id = 'snoozeMenu'; el.className = 'shortcuts-modal';
  el.innerHTML = `<div class="shortcuts-content" style="max-width:340px"><h3 style="margin-top:0;color:var(--ac)">Adiar contato</h3><div style="font-size:12px;color:var(--mu);margin-bottom:12px">${esc(c.n)}</div><div style="display:flex;flex-direction:column;gap:6px">${SNOOZE_REASONS.map(r => `<button data-a="snoozeApply" data-id="${c.id}" data-reason="${r.id}" data-days="${r.days}" style="text-align:left;padding:10px 12px">${esc(r.n)} <span style="color:var(--mu);font-size:11px">· +${r.days}d</span></button>`).join('')}</div><button data-a="closeSnooze" style="margin-top:12px;width:100%">Cancelar</button></div>`;
  document.body.appendChild(el);
}
function closeSnoozeMenu() {document.getElementById('snoozeMenu')?.remove();}
function openInteractionSheet(contactId) {
  const c = S.contacts.find(x => x.id === contactId); if (!c) return;
  closeInteractionSheet();
  const el = document.createElement('div');
  el.id = 'interactionSheet'; el.className = 'shortcuts-modal';
  el.innerHTML = `<div class="shortcuts-content" style="max-width:400px"><h3 style="margin-top:0;color:var(--ac)">Registrar interação</h3><div style="font-size:12px;color:var(--mu);margin-bottom:12px">${esc(c.n)}</div><div class="form"><label>Direção<select id="iaDir"><option value="out">Enviei</option><option value="in">Recebi</option></select></label><label>Tipo<select id="iaType">${INTERACTION_TYPES.map(t => `<option value="${t.id}">${t.n}</option>`).join('')}</select></label><label class="full">Nota<textarea id="iaNote" rows="2"></textarea></label></div><div class="acts" style="margin-top:12px"><button data-a="interactionSave" data-id="${c.id}" style="background:var(--ac);color:var(--on-ac,#000);border-color:var(--ac);flex:1">Registrar</button><button data-a="closeInteraction">Cancelar</button></div></div>`;
  document.body.appendChild(el);
}
function closeInteractionSheet() {document.getElementById('interactionSheet')?.remove();}

/* --- FOLHA DE REGISTRO DE TRABALHO (resumo por tarefa) --- */
function openWorkLogSheet(taskId) {
  const t = S.tasks.find(x => x.id === taskId); if (!t) return;
  closeWorkLogSheet();
  const today = iso(new Date());
  const existing = (S.workLogs || []).find(l => l.taskId === taskId && l.date === today);
  const el = document.createElement('div');
  el.id = 'workLogSheet'; el.className = 'shortcuts-modal';
  el.innerHTML = `<div class="shortcuts-content" style="max-width:440px"><h3 style="margin-top:0;color:var(--ac)">Registro de trabalho</h3><div style="font-size:12px;color:var(--mu);margin-bottom:12px">${esc(t.t)} · ${fmtDate(today)}</div><div class="form"><label class="full">O que você fez?<textarea id="wlText" rows="4" placeholder="Resumo opcional do trabalho realizado…">${esc(existing ? existing.text : '')}</textarea></label></div><div class="acts" style="margin-top:12px"><button data-a="workLogSave" data-id="${t.id}" style="background:var(--ac);color:var(--on-ac,#000);border-color:var(--ac);flex:1">Salvar</button><button data-a="closeWorkLog">Cancelar</button></div></div>`;
  document.body.appendChild(el);
  setTimeout(() => document.getElementById('wlText')?.focus(), 30);
}
function closeWorkLogSheet() {document.getElementById('workLogSheet')?.remove();}

/* --- RELATÓRIO SEMANAL (folha) --- */
function renderWeeklyReportHTML(r) {
  const line = it => {
    const time = it.timeMinutes != null ? ` · <b>${fmtMin(it.timeMinutes)}</b>` : '';
    const summary = it.summary ? `<div class="report-item-summary">${esc(it.summary)}</div>` : '<div class="report-item-summary report-item-summary--empty">Sem resumo registrado.</div>';
    return `<div class="report-item"><div class="report-item-title">${esc(it.title)}${time}${it.kind === 'log' ? ' <span class="tag" style="opacity:.7">tarefa removida</span>' : ''}</div>${summary}</div>`;
  };
  let html = '';
  if (r.projects.length) {
    html += '<h4>Resumo por projeto</h4>';
    r.projects.forEach(g => html += `<div class="report-group"><div class="report-group-name">${ico('briefcase')} ${esc(g.name)}</div>${g.items.map(line).join('')}</div>`);
  }
  if (r.areas.length) {
    html += '<h4>Atividades avulsas por área</h4>';
    r.areas.forEach(g => html += `<div class="report-group"><div class="report-group-name">${esc(g.label)}</div>${g.items.map(line).join('')}</div>`);
  }
  const m = r.metrics;
  html += `<h4>Métricas do período</h4><div class="report-metrics"><span>${m.done} tarefa${m.done !== 1 ? 's' : ''} concluída${m.done !== 1 ? 's' : ''}</span><span>Tempo: <b>${fmtMin(m.timeMinutes)}</b></span>${m.withoutTime ? `<span>${m.withoutTime} sem tempo registrado</span>` : ''}${m.orphanCount ? `<span>${m.orphanCount} registro(s) de tarefas removidas</span>` : ''}</div>`;
  if (!r.projects.length && !r.areas.length && !m.done && !m.orphanCount) html = '<div class="msg">Nada registrado nesta semana.</div>';
  return html;
}
function openReportSheet() {
  const range = reportWeekRange();
  const r = buildWeeklyReport(range.start, range.end);
  closeReportSheet();
  const el = document.createElement('div');
  el.id = 'reportSheet'; el.className = 'shortcuts-modal';
  el.innerHTML = `<div class="shortcuts-content report-content"><div class="big" style="margin:0 0 4px"><b>Relatório semanal</b><button data-a="closeReport" aria-label="Fechar relatório" title="Fechar relatório">${ico('x')}</button></div><div class="msg" style="margin-bottom:10px">${r.startDate.split('-').reverse().join('/')} a ${r.endDate.split('-').reverse().join('/')} · segunda a domingo</div><div id="reportBody">${renderWeeklyReportHTML(r)}</div><div class="acts"><button data-a="reportCopy" style="background:var(--ac);color:var(--on-ac,#000);border-color:var(--ac);flex:1">Copiar Markdown</button><button data-a="closeReport">Fechar</button></div></div>`;
  document.body.appendChild(el);
}
function closeReportSheet() {document.getElementById('reportSheet')?.remove();}

/* --- RELATÓRIO DE METAS EM MARKDOWN (v200) --- */
function openGoalsReportSheet(scope) {
  goalsReportScope = (scope === 'done' || scope === 'all') ? scope : 'active';
  closeGoalsReportSheet();
  const md = goalsReportMarkdown(goalsReportScope);
  const count = goalsReportScopeGoals(goalsReportScope).length;
  const scopes = [['active','Ativas'],['done','Concluídas'],['all','Todas']];
  const el = document.createElement('div');
  el.id = 'goalsReportSheet'; el.className = 'shortcuts-modal';
  el.innerHTML = `<div class="shortcuts-content report-content goals-report-content" role="dialog" aria-modal="true" aria-label="Relatório de metas em Markdown">
    <div class="big" style="margin:0 0 4px"><b>Relatório de metas</b><button data-a="closeGoalsReport" aria-label="Fechar relatório de metas" title="Fechar relatório de metas">${ico('x')}</button></div>
    <div class="msg" style="margin-bottom:10px">Markdown pronto para acompanhar suas metas com uma IA · ${count} meta${count === 1 ? '' : 's'} no recorte</div>
    <div class="goals-report-scope" role="group" aria-label="Quais metas exportar">
      ${scopes.map(([v, l]) => `<button type="button" class="goal-chip${goalsReportScope === v ? ' on' : ''}" data-a="goalsReportScope" data-v="${v}" aria-pressed="${goalsReportScope === v}">${l}</button>`).join('')}
    </div>
    <pre class="goals-report-preview" data-testid="goals-report-preview" tabindex="0" aria-label="Pré-visualização do relatório em Markdown">${esc(md)}</pre>
    <div class="acts goals-report-acts">
      <button type="button" class="goal-btn-primary" data-a="goalsReportDownload" data-testid="goals-report-download">${ico('copy')} Baixar .md</button>
      <button type="button" data-a="goalsReportCopy" data-testid="goals-report-copy">Copiar Markdown</button>
      <button type="button" data-a="closeGoalsReport">Fechar</button>
    </div>
  </div>`;
  document.body.appendChild(el);
}
function closeGoalsReportSheet() {document.getElementById('goalsReportSheet')?.remove();}

/* --- FOLHA / BOTTOM SHEET DE FOLLOW-UP DE VAGAS (v202) --- */
function openJobFollowUpSheet(jobId, initialMode) {
  const app = (S.applications || []).find(x => x.id === jobId && !x.deletedAt);
  if (!app) return;
  closeJobFollowUpSheet();
  const stage = jobStage(app);
  const terminal = isJobTerminal(app);
  const cycleDone = jobCycleFollowUps(app);
  const canDoFu = !terminal && app.stage !== 'prospect' && cycleDone < JOB_FOLLOWUP_MAX;
  const respondedBefore = hasJobResponded(app);
  const lastResp = respondedBefore ? jobLastResponseStage(app) : null;
  const contactRaw = String(app.contactInfo || '').trim();
  const emailOk = isValidEmail(contactRaw);
  const defaultTpl = jobDefaultTemplateId(app);
  const defaultMsg = jobFollowUpTemplateText(app, defaultTpl);
  const mailSubject = encodeURIComponent('Follow-up: ' + (app.role || app.client || 'Oportunidade'));
  const defaultCadence = stage.cadence || 3;
  const dotsHtml = [0, 1].map(i => `<span class="job-dot${i < cycleDone ? ' filled' : ''}${cycleDone >= JOB_FOLLOWUP_MAX ? ' max' : ''}" aria-hidden="true"></span>`).join('');
  const contactBar = (contactRaw || app.url)
    ? `<div class="jfu-contact-bar">
        ${contactRaw ? `<button type="button" data-a="jobCopyContact" data-id="${app.id}">${ico('copy')} ${emailOk ? 'Copiar e-mail' : 'Copiar contato'}</button>` : ''}
        ${emailOk ? `<a class="jfu-link-btn" href="mailto:${encodeURIComponent(contactRaw)}?subject=${mailSubject}">${ico('mail')} Abrir e-mail ↗</a>` : ''}
        ${app.url ? `<a class="jfu-link-btn" href="${esc(app.url)}" target="_blank" rel="noopener noreferrer">Abrir vaga ↗</a>` : ''}
      </div>`
    : `<div class="jfu-contact-bar"><button type="button" data-a="jobAddContactFocus" data-id="${app.id}">${ico('user')} + Adicionar contato</button></div>`;
  const tplList = (typeof JOB_FOLLOWUP_TEMPLATES !== 'undefined' && Array.isArray(JOB_FOLLOWUP_TEMPLATES)) ? JOB_FOLLOWUP_TEMPLATES : [];
  const tplSection = (canDoFu || app.stage === 'ghosted')
    ? `<div class="jfu-section">
        <div class="jfu-label">Modelos prontos</div>
        <div class="jfu-tpl-tabs" role="tablist" aria-label="Modelos de mensagem">
          ${tplList.map(t => `<button type="button" role="tab" aria-selected="${t.id === defaultTpl}" class="jfu-chip${t.id === defaultTpl ? ' on' : ''}" data-a="jobFuTpl" data-id="${app.id}" data-tpl="${t.id}">${esc(t.label)}</button>`).join('')}
        </div>
        <textarea id="jfuMsg" class="jfu-msg" rows="3" aria-label="Texto da mensagem de follow-up">${esc(defaultMsg)}</textarea>
        <div class="jfu-msg-acts"><button type="button" data-a="jobFuCopyMsg" data-id="${app.id}">${ico('copy')} Copiar mensagem</button></div>
      </div>`
    : '';
  const primaryFuSection = canDoFu
    ? `<div class="jfu-section jfu-primary-box">
        <div class="jfu-label">${cycleDone === 0 ? 'Registrar 1º follow-up (1/2)' : 'Registrar 2º follow-up (2/2)'}</div>
        <input id="jfuNote" class="jfu-note" placeholder="Nota curta (opcional, ex.: mandei por e-mail)" aria-label="Nota do follow-up">
        ${cycleDone === 0
          ? `<div class="jfu-next-row"><span class="jfu-mini-lbl">Próximo:</span><input type="hidden" id="jfuNextDays" value="0">${[[0, `Padrão (+${defaultCadence}d)`],[3,'+3d'],[5,'+5d'],[7,'+7d']].map(([d, l]) => `<button type="button" class="jfu-chip${d === 0 ? ' on' : ''}" data-a="jobFuNextDays" data-days="${d}">${l}</button>`).join('')}</div>`
          : `<div class="jfu-warn" role="note">${ico('alert')} <span>Ao registrar o 2º follow-up, esta vaga vai para <b>Sem resposta</b>${respondedBefore ? ' <b>sem alterar sua taxa de resposta</b>.' : '.'}</span></div>`}
        <button type="button" class="jfu-cta" data-a="jobFollowUpSubmit" data-id="${app.id}">${cycleDone === 0 ? 'Registrar 1º follow-up (1/2)' : 'Registrar 2º follow-up → Sem resposta'}</button>
      </div>`
    : '';
  const respDefaultStage = (app.stage === 'applied' || app.stage === 'prospect' || terminal) ? 'screening' : (app.stage === 'screening' ? 'interview' : app.stage);
  const showRespondBlock = app.stage === 'applied' || app.stage === 'prospect' || app.stage === 'ghosted' || initialMode === 'responded';
  const respondSection = showRespondBlock
    ? `<div class="jfu-section jfu-respond-box${initialMode === 'responded' ? ' is-focus' : ''}">
        <div class="jfu-label">${ico('check')} Cliente respondeu!</div>
        <input type="hidden" id="jfuRespStage" value="${esc(respDefaultStage)}">
        <div class="jfu-respond-chips" role="group" aria-label="Estágio da resposta">
          ${[['screening','Triagem'],['interview','Entrevista'],['challenge','Teste'],['offer','Oferta'],['negotiation','Negociação']].map(([stId, stLbl]) => `<button type="button" class="jfu-chip${stId === respDefaultStage ? ' on' : ''}" data-a="jobRespStage" data-stage="${stId}">${stLbl}</button>`).join('')}
        </div>
        ${!canDoFu ? `<input id="jfuNote" class="jfu-note" placeholder="Nota opcional sobre a resposta" aria-label="Nota sobre a resposta">` : ''}
        <button type="button" class="jfu-resp-cta" data-a="jobResponded" data-id="${app.id}">Confirmar resposta (reinicia 0/2)</button>
      </div>`
    : '';
  const snoozeSection = canDoFu
    ? `<div class="jfu-section">
        <div class="jfu-label">Adiar follow-up</div>
        <div class="jfu-snooze-row">
          ${[2, 4, 7].map(d => `<button type="button" class="jfu-chip" data-a="jobSnooze" data-id="${app.id}" data-days="${d}">+${d}d</button>`).join('')}
          <input type="date" id="jfuSnoozeDate" value="${esc(app.nextFollowUp || '')}" aria-label="Escolher data de follow-up">
          <button type="button" data-a="jobSnooze" data-id="${app.id}">Definir</button>
        </div>
      </div>`
    : '';
  const recentInts = Array.isArray(app.interactions) ? app.interactions.slice(0, 5) : [];
  const histSection = recentInts.length
    ? `<div class="jfu-section jfu-history">
        <div class="jfu-label">Histórico recente</div>
        ${recentInts.map(h => {
          const kindLbl = h && h.kind === 'reply' ? 'Resposta' : (h && h.step ? `${h.step}º FU` : 'Follow-up');
          const dStr = h && h.at ? fmtDate(iso(new Date(+h.at))) : '—';
          return `<div class="jfu-hist-row"><b>${esc(dStr)}</b><span class="jfu-hist-kind${h && h.kind === 'reply' ? ' is-reply' : ''}">${esc(kindLbl)}</span><span>${esc((h && h.note) || 'Interação')}</span></div>`;
        }).join('')}
      </div>`
    : '';
  const el = document.createElement('div');
  el.id = 'jobFollowUpSheet';
  el.className = 'shortcuts-modal job-fu-modal';
  el.innerHTML = `<div class="shortcuts-content job-fu-sheet" role="dialog" aria-modal="true" aria-label="Follow-up da vaga ${esc(app.client)}">
    <div class="jfu-grab" aria-hidden="true"></div>
    <div class="jfu-head">
      <div class="jfu-head-info">
        <div class="jfu-title">${esc(app.client)}${app.role && app.role !== app.client ? ' — ' + esc(app.role) : ''}</div>
        <div class="jfu-meta">
          <span class="stage-badge" style="--c:${themeColor(stage.color)}">${stage.n}</span>
          ${app.stage !== 'prospect' ? `<span class="job-cadence${cycleDone >= JOB_FOLLOWUP_MAX ? ' is-max' : ''}">${dotsHtml}<span>${cycleDone}/${JOB_FOLLOWUP_MAX} FU</span></span>` : ''}
          ${isJobGhostedAfterReply(app) ? `<span class="job-provenance job-provenance--replied">Respondeu antes${lastResp ? ' · ' + esc(lastResp.n) : ''}</span>` : ''}
        </div>
      </div>
      <button type="button" class="jfu-close" data-a="closeJobFu" aria-label="Fechar" title="Fechar">${ico('x')}</button>
    </div>
    ${contactBar}
    ${initialMode === 'responded' ? respondSection + primaryFuSection + tplSection : primaryFuSection + tplSection + respondSection}
    ${snoozeSection}
    <div class="jfu-section jfu-quick-foot">
      ${app.stage === 'prospect' ? `<button type="button" class="jfu-cta" data-a="jobApply" data-id="${app.id}" title="Marcar como aplicada sem abrir o link">${ico('check')} Marcar como aplicada (sem abrir link)</button>` : ''}
      <select id="jfuStage" aria-label="Mudar estágio da vaga">
        <option value="">${terminal ? 'Reabrir em…' : 'Mudar estágio…'}</option>
        ${JOB_STAGES.filter(s => s.id !== app.stage).map(s => `<option value="${s.id}">${s.n}</option>`).join('')}
      </select>
      <div class="jfu-foot-btns">
        <button type="button" data-a="jobSheetStage" data-id="${app.id}">Aplicar estágio</button>
        ${canDoFu && !app.linkedTaskId ? `<button type="button" data-a="jobCreateTask" data-id="${app.id}">+ Tarefa</button>` : ''}
        <button type="button" data-a="jobFuEditDetails" data-id="${app.id}">${ico('edit')} Editar</button>
        <button type="button" class="jfu-del-btn" data-a="jobDel" data-id="${app.id}" aria-label="Excluir vaga" title="Excluir vaga">${ico('trash')}</button>
      </div>
    </div>
    <details class="jfu-edit-details" id="jfuEditDetails" data-eid="jfue_${app.id}" ${openEdits.has('jfue_' + app.id) ? 'open' : ''}>
      <summary>${ico('edit')} Editar dados da vaga</summary>
      ${jobEditFormHtml(app)}
    </details>
    ${histSection}
  </div>`;
  document.body.appendChild(el);
  const panel = el.querySelector('.job-fu-sheet');
  if (panel && typeof bindSheetDragToClose === 'function') bindSheetDragToClose(panel, '.jfu-head', closeJobFollowUpSheet);
  if (typeof syncBodySheetClass === 'function') syncBodySheetClass();
  if (initialMode === 'responded') {
    setTimeout(() => { el.querySelector('.jfu-resp-cta')?.focus(); }, 20);
  }
}
function closeJobFollowUpSheet() {
  document.getElementById('jobFollowUpSheet')?.remove();
  if (typeof syncBodySheetClass === 'function') syncBodySheetClass();
}

/* --- TIMER (widget do topo + barra flutuante mobile) --- */
function renderMobileTimerBar(label) {
  const bar = document.getElementById('mobileTimerBar');
  if (!bar) return;
  if (!S.timer) {
    bar.hidden = true;
    bar.dataset.sig = '';
    bar.innerHTML = '';
    return;
  }
  bar.hidden = false;
  const clock = fmtClock(timerElapsedSec());
  const paused = !!S.timer.paused;
  const phase = S.timer.phase || 'focus';
  const sig = `${S.timer.taskId || ''}|${S.timer.subId || ''}|${phase}|${paused ? 1 : 0}|${label}`;
  if (bar.dataset.sig !== sig) {
    bar.dataset.sig = sig;
    const dotCls = paused ? 'paused' : (phase === 'rest' ? 'rest' : 'live');
    bar.innerHTML = `<button type="button" class="mtb-main" data-a="openActiveTimerFocus" aria-label="Abrir Modo Foco">
        <span class="mtb-dot ${dotCls}" aria-hidden="true"></span>
        <span class="mtb-title">${esc(label)}</span>
        <b id="mttime" class="mtb-clock">${clock}</b>
      </button>
      <div class="mtb-acts">
        <button type="button" data-a="toggleTimerPause" aria-label="${paused ? 'Retomar timer' : 'Pausar timer'}" title="${paused ? 'Retomar' : 'Pausar'}">${ico(paused ? 'play' : 'pause')}</button>
        <button type="button" class="mtb-ok" data-a="completeActiveTask" aria-label="Concluir tarefa" title="Concluir">${ico('check')}</button>
        <button type="button" data-a="stopTimer" aria-label="Parar timer" title="Parar">${ico('stop')}</button>
      </div>`;
  } else {
    const mt = document.getElementById('mttime');
    if (mt) mt.textContent = clock;
  }
}
function renderTimer() {
  const el = $('#timerWidget'), lbl = $('#tlabel'), time = $('#ttime'), stopBtn = $('#tstop'), bankEl = $('#tbank');
  const pauseBtn = $('#tpause'), completeBtn = $('#tcomplete');
  if (document.body) document.body.classList.toggle('timer-active', !!S.timer);
  if (!el) return;
  if (!S.timer) {
    el.classList.remove('run'); lbl.textContent = 'Pronto'; time.textContent = '00:00';
    [pauseBtn, completeBtn, stopBtn].forEach(b => {if (b) b.style.display = 'none';});
    if (bankEl) {const b = ensureFocusBank(); const bc = Math.max(b.count || 0, pomodorosTodayCount()); const inBlock = Math.floor((b.sec || 0) % (25 * 60) / 60); bankEl.innerHTML = ico('tomato') + ' ' + bc + ' hoje' + ((b.sec || 0) > 0 ? ' · ' + inBlock + '/25' : '');}
    renderMobileTimerBar('');
    return;
  }
  const t = S.timer.taskId ? S.tasks.find(x => x.id === S.timer.taskId) : null;
  el.classList.add('run');
  time.textContent = fmtClock(timerElapsedSec());
  let label = t ? t.t : 'Foco livre';
  let prefix = '';
  if (S.timer.phase === 'rest') prefix = ico('tomato');
  else if (S.timer.paused) prefix = ico('pause');
  if (S.timer.subId && t) {const sb = t.subs.find(x => x.id === S.timer.subId); if (sb) {label = sb.t; prefix = '';}}
  lbl.innerHTML = (prefix ? prefix + ' ' : '') + esc(label.slice(0, 40));
  if (bankEl) {
    const bank = ensureFocusBank();
    const bc = Math.max(bank.count || 0, pomodorosTodayCount());
    const inBlock = Math.floor((focusBankSec() % (25 * 60)) / 60);
    bankEl.innerHTML = (S.timer.phase === 'rest' ? ico('tomato') + ' ' + bc + ' hoje' : ico('tomato') + ' ' + bc + ' · ' + inBlock + '/25');
  }
  if (pauseBtn) {
    pauseBtn.style.display = '';
    pauseBtn.innerHTML = ico(S.timer.paused ? 'play' : 'pause');
    pauseBtn.title = S.timer.paused ? 'Retomar timer' : 'Pausar timer';
    pauseBtn.setAttribute('aria-label', pauseBtn.title);
  }
  if (completeBtn) {
    completeBtn.style.display = t ? '' : 'none';
    completeBtn.innerHTML = ico('check');
    completeBtn.title = 'Concluir tarefa';
    completeBtn.setAttribute('aria-label', completeBtn.title);
  }
  if (stopBtn) {
    stopBtn.style.display = '';
    stopBtn.innerHTML = ico('stop');
    stopBtn.title = 'Parar timer';
    stopBtn.setAttribute('aria-label', stopBtn.title);
  }
  renderMobileTimerBar(label);
  updateLiveTaskTime();
  syncFocusPiP();
}

/* --- MODO FOCO (overlay fullscreen + foco livre + janela fixada PiP) --- */
const _FREE_ID = () => (typeof FREE_FOCUS_ID !== 'undefined' ? FREE_FOCUS_ID : '__free__');
let _focusPiPWin = null;

function isFocusOnActiveTimer() {
  if (!focusTaskId || !S.timer) return false;
  const fid = focusTaskId === _FREE_ID() ? null : focusTaskId;
  return (S.timer.taskId || null) === fid;
}
function getFocusCandidateTasks(excludeId) {
  const ref = (typeof viewRefDate === 'function' && tab === 'week') ? viewRefDate() : new Date();
  const curTask = (focusTaskId && focusTaskId !== _FREE_ID())
    ? S.tasks.find(x => x.id === focusTaskId)
    : (S.timer && S.timer.taskId ? S.tasks.find(x => x.id === S.timer.taskId) : null);
  const curDate = (curTask && typeof taskDate === 'function') ? taskDate(curTask, ref) : '';
  let list;
  if (curDate) {
    list = S.tasks.filter(x => !x.deletedAt && !isDone(x) && taskDate(x, ref) === curDate);
  } else {
    const activeDay = tab === 'week' ? day : todayI();
    list = dayTasks(activeDay, ref).filter(x => !x.deletedAt && !isDone(x));
  }
  return list
    .filter(x => x.id !== excludeId)
    .sort((a, b) => (a.order || 0) - (b.order || 0));
}
function closeFocusPiP() {
  try { if (_focusPiPWin && !_focusPiPWin.closed) _focusPiPWin.close(); } catch (e) {}
  _focusPiPWin = null;
}
function buildFocusPiPStyles(tokens) {
  const { bg, s1, s2, bd, tx, mu, ac, ok, wr, onAc } = tokens;
  return `
    *{box-sizing:border-box;margin:0;padding:0;font-family:system-ui,-apple-system,sans-serif}
    html,body{height:100%;overflow:hidden;background:${bg};color:${tx}}
    body{padding:12px 14px;display:flex;flex-direction:column;align-items:center;gap:8px;justify-content:center}
    .pip-shell{width:100%;max-width:420px;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;position:relative;min-height:0}
    .pip-head{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;flex:none}
    #pipPhase{font-size:10px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:${ac};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #pipPhase[data-phase="rest"]{color:${ok}}
    #pipPhase[data-paused="1"]{color:${wr}}
    #pipTitle{width:100%;font-size:15px;font-weight:650;text-align:center;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:none}
    #pipSwitch{width:100%;max-width:290px;background:${s1};color:${tx};border:1px solid ${bd};border-radius:8px;font-size:12px;font-weight:500;padding:6px 8px;min-height:32px;cursor:pointer;flex:none}
    #pipSwitch:focus{outline:none;border-color:${ac}}
    .pip-ring-wrap{position:relative;width:clamp(112px,min(46vw,38vh),176px);height:clamp(112px,min(46vw,38vh),176px);display:flex;align-items:center;justify-content:center;flex:none;margin:2px 0}
    .pip-ring{width:100%;height:100%;display:block}
    .pip-track{fill:none;stroke:${bd};stroke-width:12}
    .pip-prog{fill:none;stroke:${ac};stroke-width:12;stroke-linecap:round;transition:stroke-dashoffset .3s,stroke .3s}
    .pip-time{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:clamp(22px,min(10vw,9vh),38px);font-weight:750;font-variant-numeric:tabular-nums;color:${tx};letter-spacing:-.02em}
    .pip-bar-track{display:none;width:100%;height:6px;background:${s2};border:1px solid ${bd};border-radius:999px;overflow:hidden;flex:none}
    #pipBar{height:100%;width:0;background:${ac};border-radius:999px;transition:width .3s,background .3s}
    #pipBar[data-phase="rest"]{background:${ok}}
    #pipSub{font-size:11px;color:${mu};text-align:center;text-transform:uppercase;letter-spacing:.06em;font-weight:600;flex:none}
    .pip-acts{width:100%;display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;flex:none}
    button{background:${s1};color:${tx};border:1px solid ${bd};border-radius:8px;font-size:12px;font-weight:600;padding:7px 12px;cursor:pointer;min-height:32px;display:inline-flex;align-items:center;justify-content:center;gap:4px}
    button:hover{border-color:${ac}}
    #pipClose{width:28px;height:28px;min-height:28px;padding:0;border-radius:50%;color:${mu};flex:none}
    #pipPlayPause,#pipRestStart{background:${ac};color:${onAc};border-color:${ac}}
    #pipDone{color:${ok};border-color:${ok};padding:7px 10px}
    #pipSkipRest{color:${mu};background:transparent}
    #pipSubs{width:100%;flex:1 1 auto;min-height:0;overflow-y:auto;background:${s1};border:1px solid ${bd};border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:4px}
    #pipSubs[hidden]{display:none !important}
    .pip-subs-hd{font-size:10px;font-weight:700;color:${mu};letter-spacing:.08em;text-transform:uppercase;margin-bottom:2px}
    .pip-sub{display:flex;align-items:center;gap:6px;padding:4px 4px;border-radius:6px;border-left:2px solid transparent;font-size:12px}
    .pip-sub.run{border-left-color:${ac};background:${s2}}
    .pip-sub input[type="checkbox"]{accent-color:${ac};width:14px;height:14px;flex:none;cursor:pointer}
    .pip-sub span{flex:1;min-width:0;word-break:break-word;line-height:1.25}
    .pip-sub span.done{text-decoration:line-through;opacity:.55}
    .pip-sub .pip-sub-play{min-height:24px;width:24px;padding:0;font-size:10px;border-radius:6px;color:${mu};background:transparent}
    .pip-sub.run .pip-sub-play{color:${ac};border-color:${ac}}
    .pip-sub .pip-sub-play:disabled{opacity:.3;cursor:default}

    /* Compact / Circle-only */
    @media (max-height: 479px), (max-width: 299px) {
      body{padding:10px 12px}
      .pip-shell{gap:6px}
      #pipSubs,#pipSub{display:none !important}
      #pipTitle{font-size:13.5px}
      #pipSwitch{font-size:11.5px;min-height:30px;padding:4px 8px}
      .pip-ring-wrap{width:clamp(112px,min(42vw,38vh),164px);height:clamp(112px,min(42vw,38vh),164px)}
      .pip-time{font-size:clamp(22px,min(9vw,9vh),34px)}
      button{padding:6px 10px;min-height:30px;font-size:11.5px}
    }

    /* Mini / Linear bar */
    @media (max-height: 270px), (max-width: 245px) {
      body{padding:6px 10px}
      .pip-shell{gap:4px;align-items:stretch;justify-content:center}
      .pip-ring-wrap,.pip-circle,#pipSubs,#pipSub,#pipStop{display:none !important}
      #pipClose{width:24px;height:24px;min-height:24px;font-size:11px}
      #pipTitle{text-align:left;font-size:12px;line-height:1.15}
      .pip-time-inline{display:block !important;font-size:26px;font-weight:750;font-variant-numeric:tabular-nums;line-height:1;text-align:left}
      .pip-bar-track{display:block}
      .pip-acts{justify-content:flex-start;flex-wrap:nowrap;gap:5px}
      #pipPlayPause{flex:none;padding:4px 9px;min-height:26px;font-size:11px}
      #pipSwitch{flex:none;min-width:0;max-width:none;min-height:26px;padding:3px 6px;font-size:11px}
      #pipDone,#pipSkipRest{flex:none;padding:4px 7px;min-height:26px;font-size:11px}
    }
    .pip-time-inline{display:none}
  `;
}
function syncFocusPiP() {
  if (!_focusPiPWin || _focusPiPWin.closed) { _focusPiPWin = null; return; }
  const doc = _focusPiPWin.document;
  if (!doc || !doc.body) return;
  const t = S.timer && S.timer.taskId ? S.tasks.find(x => x.id === S.timer.taskId) : null;
  const isFree = !S.timer || !S.timer.taskId;
  const phase = (S.timer && S.timer.phase) || 'focus';
  const paused = !S.timer || !!S.timer.paused;
  const restPending = !!(S.timer && phase === 'rest' && paused && (S.timer.accumulated || 0) === 0);
  const restDone = !!(S.timer && phase === 'rest' && paused && (S.timer.accumulated || 0) > 0);
  const restRunning = !!(S.timer && phase === 'rest' && !paused);
  const reviewPending = !!(S.timer && phase === 'review' && paused);
  const targetMin = (S.timer && S.timer.targetMin) ? S.timer.targetMin : focusTargetMin;
  const elapsedSec = S.timer ? timerElapsedSec() : 0;
  const hasTarget = !!(S.timer && S.timer.targetMin && !reviewPending);
  const remSec = hasTarget ? Math.max(0, targetMin * 60 - elapsedSec) : (S.timer ? elapsedSec : targetMin * 60);
  const progress = (hasTarget && !restPending && !restDone && targetMin > 0) ? Math.min(1, elapsedSec / (targetMin * 60)) : 0;
  const pct = Math.round(progress * 100);
  const circ = 2 * Math.PI * 100;
  const clockStr = reviewPending ? fmtMin(S.timer.reviewMin || 0) : ((restPending || restDone) ? '✓' : fmtClock(remSec));
  const titleStr = t ? t.t : 'Foco livre';
  const runningSub = (t && S.timer && S.timer.subId) ? (t.subs || []).find(s => s.id === S.timer.subId) : null;
  const phaseLbl = !S.timer ? (isFree ? 'FOCO LIVRE' : 'PRONTO') : (reviewPending ? 'BLOCO CONCLUÍDO' : (restDone ? 'DESCANSO CONCLUÍDO' : (restPending ? 'FOCO CONCLUÍDO' : (restRunning ? 'DESCANSO' : (paused ? 'PAUSADO' : (runningSub ? runningSub.t.slice(0, 26) : (isFree ? 'FOCO LIVRE' : 'FOCO')))))));
  const cs = getComputedStyle(document.documentElement);
  const tok = k => cs.getPropertyValue(k).trim();
  const ringColor = !S.timer ? (tok('--bu') || '#666') : (phase === 'rest' ? (tok('--ok') || '#5a9') : (paused ? (tok('--wr') || '#ca5') : (tok('--ac') || '#d4a84b')));
  const bankSec = focusBankSec();
  const bankInBlock = Math.floor((bankSec % (25 * 60)) / 60);
  const subText = restPending
    ? `Pausa sugerida: ${S.timer.restMin || S.cfg.brk || 5}min`
    : (reviewPending ? `${S.timer.reviewMin || 0}min · ${bankInBlock}/25 no bloco` : (S.timer && S.timer.targetMin ? `${S.timer.targetMin}min · ${bankInBlock}/25 no bloco` : `Bloco de ${targetMin}min`));

  const tEl = doc.getElementById('pipTime'); if (tEl) tEl.textContent = clockStr;
  const tiEl = doc.getElementById('pipTimeInline'); if (tiEl) tiEl.textContent = clockStr;
  const rp = doc.getElementById('pipRingProg');
  if (rp) {
    rp.setAttribute('stroke-dasharray', String(circ));
    rp.style.strokeDashoffset = String(circ * (1 - progress));
    rp.style.stroke = ringColor;
  }
  const nEl = doc.getElementById('pipTitle'); if (nEl) { nEl.textContent = titleStr; nEl.title = titleStr; }
  const pEl = doc.getElementById('pipPhase'); if (pEl) { pEl.textContent = phaseLbl; pEl.dataset.phase = phase; pEl.dataset.paused = paused && S.timer ? '1' : '0'; }
  const sEl = doc.getElementById('pipSub'); if (sEl) sEl.textContent = subText;
  const bEl = doc.getElementById('pipBar'); if (bEl) { bEl.style.width = pct + '%'; bEl.dataset.phase = phase; bEl.style.background = ringColor; }

  const pb = doc.getElementById('pipPlayPause');
  if (pb) {
    pb.hidden = restPending || restDone || reviewPending;
    pb.textContent = !S.timer ? '▶ Iniciar' : (paused ? '▶ Retomar' : '⏸ Pausar');
  }
  const doneBtn = doc.getElementById('pipDone');
  if (doneBtn) doneBtn.hidden = !(S.timer && t && phase === 'focus');
  const restStartBtn = doc.getElementById('pipRestStart');
  if (restStartBtn) {
    restStartBtn.hidden = !restPending;
    if (restPending) restStartBtn.textContent = `☕ Pausa ${S.timer.restMin || S.cfg.brk || 5}m`;
  }
  const skipRestBtn = doc.getElementById('pipSkipRest');
  if (skipRestBtn) skipRestBtn.hidden = !(restPending || restRunning);
  const stopBtn = doc.getElementById('pipStop');
  if (stopBtn) stopBtn.hidden = !(restPending || restDone || reviewPending);

  const sel = doc.getElementById('pipSwitch');
  if (sel && doc.activeElement !== sel) {
    const curVal = isFree ? _FREE_ID() : (t ? t.id : _FREE_ID());
    const cands = getFocusCandidateTasks(null);
    const emptyOpt = !cands.length ? `<option value="" disabled>Sem tarefas ativas hoje</option>` : '';
    const opts = [`<option value="${_FREE_ID()}"${curVal === _FREE_ID() ? ' selected' : ''}>Foco livre</option>`]
      .concat(cands.map(x => `<option value="${esc(x.id)}"${curVal === x.id ? ' selected' : ''}>${esc(x.t.slice(0, 42))}</option>`))
      .concat(emptyOpt ? [emptyOpt] : [])
      .join('');
    if (sel.dataset.sig !== opts) { sel.innerHTML = opts; sel.dataset.sig = opts; }
    sel.value = curVal;
    sel.hidden = phase !== 'focus';
  }

  const subsBox = doc.getElementById('pipSubs');
  if (subsBox) {
    const subs = t ? activeSubs(t) : [];
    if (!t || !subs.length) {
      subsBox.hidden = true;
      if (subsBox.dataset.sig !== '') { subsBox.innerHTML = ''; subsBox.dataset.sig = ''; }
    } else {
      subsBox.hidden = false;
      const runSubId = S.timer && S.timer.taskId === t.id ? S.timer.subId : null;
      const doneCnt = subs.filter(s => s.d).length;
      const html = `<div class="pip-subs-hd">Subtarefas (${doneCnt}/${subs.length})</div>` + subs.map(s => {
        const isRun = runSubId === s.id;
        return `<div class="pip-sub${isRun ? ' run' : ''}">
          <input type="checkbox" data-pip-sub-tog="${esc(s.id)}" ${s.d ? 'checked' : ''} aria-label="Concluir subtarefa">
          <span class="${s.d ? 'done' : ''}">${esc(s.t)}</span>
          <button type="button" class="pip-sub-play" data-pip-sub-play="${esc(s.id)}" title="Focar nesta subtarefa" ${(isRun || s.d) ? 'disabled' : ''}>▶</button>
        </div>`;
      }).join('');
      if (subsBox.dataset.sig !== html) { subsBox.innerHTML = html; subsBox.dataset.sig = html; }
    }
  }
}
async function toggleFocusPiP() {
  if (_focusPiPWin && !_focusPiPWin.closed) {
    closeFocusPiP();
    if (focusTaskId) renderFocus();
    return;
  }
  if (!window.documentPictureInPicture || typeof window.documentPictureInPicture.requestWindow !== 'function') {
    toast('Seu navegador não suporta janela fixa — redimensione a aba no modo foco para o formato mini.', true);
    return;
  }
  try {
    const pip = await window.documentPictureInPicture.requestWindow({ width: 340, height: 420 });
    _focusPiPWin = pip;
    const cs = getComputedStyle(document.documentElement);
    const tok = k => cs.getPropertyValue(k).trim();
    const bg = tok('--bg') || '#111';
    const tokens = {
      bg,
      s1: tok('--s1') || '#1a1a1f',
      s2: tok('--s2') || '#24222b',
      bd: tok('--bd') || '#333',
      tx: tok('--tx') || '#eee',
      mu: tok('--mu') || '#999',
      ac: tok('--ac') || '#d4a84b',
      ok: tok('--ok') || '#5a9',
      wr: tok('--wr') || '#ca5',
      onAc: tok('--on-ac') || bg
    };
    const style = pip.document.createElement('style');
    style.textContent = buildFocusPiPStyles(tokens);
    pip.document.head.appendChild(style);
    const circ = (2 * Math.PI * 100).toFixed(2);
    pip.document.body.innerHTML = `
      <div class="pip-shell">
        <div class="pip-head">
          <span id="pipPhase">FOCO</span>
          <button id="pipClose" type="button" title="Fechar mini timer" aria-label="Fechar mini timer">✕</button>
        </div>
        <div id="pipTitle">Foco livre</div>
        <select id="pipSwitch" aria-label="Trocar tarefa do dia"></select>
        <div class="pip-ring-wrap">
          <svg class="pip-ring" viewBox="0 0 240 240" aria-hidden="true">
            <circle class="pip-track" cx="120" cy="120" r="100"></circle>
            <circle id="pipRingProg" class="pip-prog" cx="120" cy="120" r="100" stroke-dasharray="${circ}" stroke-dashoffset="${circ}" transform="rotate(-90 120 120)"></circle>
          </svg>
          <div class="pip-time" id="pipTime">00:00</div>
        </div>
        <div class="pip-time-inline" id="pipTimeInline">00:00</div>
        <div class="pip-bar-track" aria-hidden="true"><div id="pipBar"></div></div>
        <div id="pipSub"></div>
        <div class="pip-acts">
          <button id="pipPlayPause" type="button">⏸ Pausar</button>
          <button id="pipRestStart" type="button" hidden>☕ Pausa</button>
          <button id="pipDone" type="button" title="Concluir tarefa" hidden>✓</button>
          <button id="pipSkipRest" type="button" hidden>Pular descanso</button>
          <button id="pipStop" type="button" hidden>Encerrar</button>
        </div>
        <div id="pipSubs" hidden></div>
      </div>`;
    pip.document.body.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('button, input[data-pip-sub-tog]') : null;
      if (!btn) return;
      if (btn.id === 'pipClose') { closeFocusPiP(); return; }
      if (typeof audioCtx === 'function') audioCtx();
      if (btn.id === 'pipPlayPause') {
        if (!S.timer) startTimer(focusTaskId === _FREE_ID() ? null : focusTaskId, null, focusTargetMin);
        else if (S.timer.paused) resumeTimer();
        else pauseTimer();
        syncFocusPiP();
        return;
      }
      if (btn.id === 'pipDone') {
        const curT = S.timer && S.timer.taskId ? S.tasks.find(x => x.id === S.timer.taskId) : null;
        if (curT) completeTaskInFocus(curT);
        syncFocusPiP();
        return;
      }
      if (btn.id === 'pipRestStart') {
        startRest(false, (S.timer && S.timer.restMin) || S.cfg.brk || 5);
        syncFocusPiP();
        return;
      }
      if (btn.id === 'pipSkipRest') {
        advancePhase(false);
        syncFocusPiP();
        return;
      }
      if (btn.id === 'pipStop') {
        stopTimer();
        if (focusTaskId) renderFocus();
        syncFocusPiP();
        return;
      }
      if (btn.dataset && btn.dataset.pipSubPlay) {
        if (S.timer && S.timer.taskId) {
          switchTimerSub(btn.dataset.pipSubPlay);
          if (focusTaskId) renderFocus();
          syncFocusPiP();
        }
        return;
      }
    });
    pip.document.body.addEventListener('change', (ev) => {
      const el = ev.target;
      if (!el) return;
      if (el.id === 'pipSwitch') {
        const v = el.value;
        if (!v) return;
        if (S.timer) switchTimerTask(v);
        else { focusTaskId = v; if (document.getElementById('focusOverlay')) renderFocus(); }
        syncFocusPiP();
        return;
      }
      if (el.dataset && el.dataset.pipSubTog) {
        const curT = S.timer && S.timer.taskId ? S.tasks.find(x => x.id === S.timer.taskId) : null;
        const sb = curT ? (curT.subs || []).find(s => s.id === el.dataset.pipSubTog) : null;
        if (curT && sb) {
          if (typeof snapshot === 'function') snapshot();
          sb.d = !!el.checked;
          touch(curT);
          if (sb.d && typeof reconcileTimerSub === 'function') reconcileTimerSub(curT, sb.id);
          save(); render();
          if (focusTaskId) renderFocus();
          syncFocusPiP();
        }
      }
    });
    pip.addEventListener('pagehide', () => { _focusPiPWin = null; if (focusTaskId) renderFocus(); });
    syncFocusPiP();
    if (focusTaskId) renderFocus();
  } catch (e) {
    toast('Não foi possível fixar a janela agora', true);
  }
}

/* v145 — abrir o foco em OUTRA tarefa com o timer rodando precisa mover o timer junto.
   v208 — aceita foco livre (sem tarefa) via !taskId ou FREE_FOCUS_ID. */
function openFocus(taskId) {
  const toFree = !taskId || taskId === _FREE_ID();
  const t = toFree ? null : S.tasks.find(x => x.id === taskId);
  if (!toFree && (!t || isDone(t))) return toast('Escolha uma tarefa pendente', true);
  const nextFocusId = toFree ? _FREE_ID() : t.id;
  if (S.timer && (S.timer.taskId || null) !== (toFree ? null : t.id)) {
    if (S.timer.phase === 'focus') {
      switchTimerTask(nextFocusId);
    } else {
      const sub = t ? activeSubs(t).filter(s => !s.d)[0] : null;
      S.timer.taskId = t ? t.id : null;
      S.timer.subId = sub ? sub.id : null;
      S.timer.subAccumulated = 0;
      S.timer.subStartedAt = S.timer.paused ? null : Date.now();
      S.timer.updatedAt = Date.now();
      save(); renderTimer();
    }
  }
  if (typeof closeAllAppSheets === 'function') closeAllAppSheets();
  focusTaskId = nextFocusId;
  renderFocus();
}
function closeFocus() {
  if (isFocusOnActiveTimer()) {
    if (S.cfg.focusNoStop) {
      const t = S.timer.taskId ? S.tasks.find(x => x.id === S.timer.taskId) : null;
      const subId = S.timer.subId;
      const sub = subId && t?.subs.find(s => s.id === subId);
      const lbl = sub ? sub.t : (t ? t.t : 'foco livre');
      focusTaskId = null;
      document.getElementById('focusOverlay')?.remove();
      toast('Timer continua em ' + lbl.slice(0,30) + ' · controle pela barra');
      return;
    }
    showCloseFocusModal();
    return;
  }
  focusTaskId = null;
  document.getElementById('focusOverlay')?.remove();
}
function showCloseFocusModal() {
  document.getElementById('closeFocusModal')?.remove();
  const t = S.timer?.taskId ? S.tasks.find(x => x.id === S.timer.taskId) : null;
  const sub = S.timer?.subId && t?.subs.find(s => s.id === S.timer.subId);
  const lbl = sub ? sub.t : (t ? t.t : 'foco livre');
  const modal = document.createElement('div');
  modal.id = 'closeFocusModal';
  modal.className = 'shortcuts-modal';
  modal.innerHTML = `<div class="shortcuts-content">
    <h3 style="margin-top:0">Sair do foco?</h3>
    <div style="font-size:13px;color:var(--mu);margin:8px 0 14px">Timer continua rodando em "${esc(lbl)}"</div>
    <div style="display:flex;flex-direction:column;gap:6px">
      <button data-a="closeFocusConfirm" style="background:var(--ac);color:var(--on-ac,#000);border-color:var(--ac);padding:10px">Sim, continuar timer</button>
      <button data-a="closeFocusStop" style="padding:10px">Parar timer e sair</button>
      <button data-a="closeFocusCancel" style="padding:10px;background:transparent">Cancelar</button>
    </div>
  </div>`;
  document.body.appendChild(modal);
}
function showFocusCompleteModal(t) {
  document.getElementById('focusCompleteModal')?.remove();
  // v116: congela o timer enquanto o modal está aberto. Sem isso, o tempo
  // gasto decidindo "Concluir" era contado na tarefa (mais perceptível no mobile).
  try {
    if (S.timer && !S.timer.paused && S.timer.taskId === t.id) {
      pauseTimer();
      window.__focusCompletePausedTimer = true;
    }
  } catch (e) {}
  const modal = document.createElement('div');
  modal.id = 'focusCompleteModal';
  modal.className = 'shortcuts-modal';
  modal.innerHTML = `<div class="shortcuts-content">
    <h3 style="margin-top:0">Concluir tarefa?</h3>
    <div style="font-size:13px;color:var(--mu);margin:8px 0 14px">Todas as subtarefas de "${esc(t.t)}" foram concluídas.</div>
    <div style="display:flex;flex-direction:column;gap:6px">
      <button type="button" data-a="focusCompleteYes" data-id="${t.id}" style="background:var(--ac);color:var(--on-ac,#000);border-color:var(--ac);padding:10px">Concluir tarefa</button>
      <button type="button" data-a="focusCompleteNo" style="padding:10px">Continuar sem concluir</button>
    </div>
  </div>`;
  document.body.appendChild(modal);
}
function updateFocusTimer() {
  syncFocusPiP();
  if (!isFocusOnActiveTimer()) return;
  if (S.timer.paused) return;
  const elapsedSec = timerElapsedSec();
  const targetMin = S.timer.targetMin || focusTargetMin;
  const remainingSec = Math.max(0, targetMin * 60 - elapsedSec);
  const str = S.timer.targetMin ? fmtClock(remainingSec) : fmtClock(elapsedSec);
  const te = document.getElementById('focusTime'); if (te) te.textContent = str;
  const prog = targetMin > 0 ? Math.min(1, (elapsedSec/60) / targetMin) : 0;
  const circ = 2 * Math.PI * 100;
  const c = document.querySelector('.focus-progress'); if (c) c.style.strokeDashoffset = circ * (1 - prog);
  const mb = document.getElementById('focusMiniBarFill'); if (mb) mb.style.width = Math.round(prog * 100) + '%';
  const sp = document.getElementById('focusSpent');
  if (sp) {const m = Math.floor(subElapsedSec() / 60); if (sp.dataset.m !== String(m)) {sp.dataset.m = String(m); sp.textContent = 'Sessão: ' + fmtMin(m);}}
}

/* O2 — anel do foco com o visual da barra do tema, sem animação nova.
   Vitral vira panes duros; iris/neon usam o gradiente do tema; bronze e
   metal repetem o brilho da barra; glow usa bu→ac. Sólido/liquid ficam de
   fora (o anel segue na cor semântica) — exceto os brutais: a barra escura é
   metal (`--bar-metal`) e a clara é o gradiente base bu→ac, mesmo com
   `progressType:'solid'`. */
function focusRingDefs(t) {
  if (!t) return '';
  const type = t.progressType || 'solid';
  const brutalMetal = t.look === 'brutal' && t.mode === 'dark';
  const brutalLight = t.look === 'brutal' && t.mode === 'light';
  if ((type === 'solid' || type === 'liquid') && !brutalMetal && !brutalLight) return '';
  const hexes = (t.progressGradient || '').match(/#[0-9a-f]{3,8}/gi) || [];
  let stops = '';
  if (brutalMetal) {
    // v169 — mais bandas de luz/sombra que o --bar-metal original para o metal
    // aparecer também em arcos curtos (um bloco de 25min começa com ~7%).
    stops = '<stop offset="0%" style="stop-color:color-mix(in srgb, var(--ac) 95%, white)"/><stop offset="16%" style="stop-color:color-mix(in srgb, var(--ac) 55%, var(--bu))"/><stop offset="34%" style="stop-color:color-mix(in srgb, var(--bu) 82%, black)"/><stop offset="52%" style="stop-color:color-mix(in srgb, var(--ac) 78%, var(--bu))"/><stop offset="70%" style="stop-color:color-mix(in srgb, var(--bu) 68%, black)"/><stop offset="86%" style="stop-color:color-mix(in srgb, var(--ac) 48%, var(--bu))"/><stop offset="100%" style="stop-color:color-mix(in srgb, var(--ac) 92%, white)"/>';
  } else if (brutalLight) {
    // Brutal claro não tem metal: a barra é o gradiente base bu→ac.
    stops = '<stop offset="0%" style="stop-color:var(--bu)"/><stop offset="100%" style="stop-color:var(--ac)"/>';
  } else if (type === 'vitral' && hexes.length > 2) {
    hexes.forEach((c, i) => {
      const a = (i * 100 / hexes.length).toFixed(1);
      const b = ((i + 1) * 100 / hexes.length - .4).toFixed(1);
      stops += `<stop offset="${a}%" style="stop-color:${c}"/><stop offset="${b}%" style="stop-color:${c}"/>`;
    });
  } else if (hexes.length > 1) {
    hexes.forEach((c, i) => { stops += `<stop offset="${(i * 100 / (hexes.length - 1)).toFixed(1)}%" style="stop-color:${c}"/>`; });
  } else if (type === 'bronze') {
    stops = '<stop offset="0%" style="stop-color:color-mix(in srgb, var(--bronze) 72%, white)"/><stop offset="45%" style="stop-color:var(--bronze)"/><stop offset="100%" style="stop-color:color-mix(in srgb, var(--bronze) 93%, black)"/>';
  } else if (type === 'metal') {
    stops = '<stop offset="0%" style="stop-color:color-mix(in srgb, var(--ac) 90%, white)"/><stop offset="45%" style="stop-color:color-mix(in srgb, var(--ac) 50%, var(--bu))"/><stop offset="100%" style="stop-color:color-mix(in srgb, var(--bu) 80%, black)"/>';
  } else {
    stops = '<stop offset="0%" style="stop-color:var(--bu)"/><stop offset="100%" style="stop-color:var(--ac)"/>';
  }
  // v169 — no anel, um gradiente vertical deixava o arco do topo todo claro
  // (sem bandas visíveis). Metal/bronze usam diagonal para a luz percorrer o arco.
  const diagonal = brutalMetal || type === 'metal' || type === 'bronze';
  const dir = diagonal ? 'x1="0" y1="0" x2="1" y2="1"'
    : (brutalLight ? 'x1="0" y1="0" x2="1" y2="0"' : 'x1="0" y1="0" x2="1" y2="1"');
  return `<defs><linearGradient id="focusRingGrad" ${dir}>${stops}</linearGradient></defs>`;
}

function renderFocus() {
  if (!focusTaskId) return;
  const isFree = focusTaskId === _FREE_ID();
  const t = isFree ? null : S.tasks.find(x => x.id === focusTaskId);
  if (!isFree && (!t || isDone(t))) return closeFocus();
  let el = document.getElementById('focusOverlay');
  if (!el) {el = document.createElement('div'); el.id = 'focusOverlay'; el.className = 'focus-overlay'; document.body.appendChild(el);}

  const timerOnThisTask = isFocusOnActiveTimer();
  const isPomodoro = !!(S.timer && S.timer.phase === 'focus' && S.timer.targetMin);
  const bankNow = ensureFocusBank();
  const bankCount = Math.max(bankNow.count || 0, pomodorosTodayCount());
  const phase = (timerOnThisTask && S.timer.phase) ? S.timer.phase : 'focus';
  const isPaused = timerOnThisTask && S.timer.paused;
  const restPending = timerOnThisTask && phase === 'rest' && isPaused && (S.timer.accumulated || 0) === 0;
  const restDone = timerOnThisTask && phase === 'rest' && isPaused && (S.timer.accumulated || 0) > 0;
  const restRunning = timerOnThisTask && phase === 'rest' && !isPaused;
  const reviewPending = timerOnThisTask && phase === 'review' && isPaused;
  const hasTarget = timerOnThisTask && S.timer.targetMin && !reviewPending;
  const elapsedSec = timerOnThisTask ? timerElapsedSec() : 0;
  const targetMin = hasTarget ? S.timer.targetMin : focusTargetMin;
  const remainingSec = hasTarget ? Math.max(0, targetMin * 60 - elapsedSec) : targetMin * 60;
  const progress = (hasTarget && !restPending && !restDone) ? Math.min(1, (elapsedSec/60) / targetMin) : 0;
  const circ = 2 * Math.PI * 100;
  const offset = circ * (1 - progress);
  const timeStr = reviewPending ? fmtMin(S.timer.reviewMin || 0) : ((restPending || restDone) ? '✓' : (!timerOnThisTask ? fmtClock(targetMin * 60) : (!hasTarget ? fmtClock(elapsedSec) : fmtClock(remainingSec))));
  const spentMin = timerOnThisTask ? Math.floor(subElapsedSec() / 60) : 0;
  const durations = getFocusDurations();
  const runningSubId = (timerOnThisTask && t) ? S.timer.subId : null;
  const runningSub = runningSubId ? t.subs.find(s => s.id === runningSubId) : null;
  const firstPending = t ? (t.subs||[]).filter(s => !s.d && !s.deletedAt).sort((a,b) => (a.order||0)-(b.order||0))[0] : null;
  const switchTasks = getFocusCandidateTasks(t ? t.id : null);
  const switchHidden = !isFree && !!S.cfg.focusSwitchHidden;
  const canSwitch = (!S.timer || timerOnThisTask) && phase === 'focus';
  const freeOpt = !isFree ? `<option value="${_FREE_ID()}">○ Foco livre (sem tarefa)</option>` : '';
  const emptyOpt = (isFree && !switchTasks.length) ? `<option value="" disabled>Sem tarefas ativas hoje</option>` : '';
  const switchLabel = isFree ? '⇄ Escolher tarefa do dia…' : '⇄ Trocar tarefa do dia';
  const switchHtml = (canSwitch && !switchHidden)
    ? `<div class="focus-switch-row"><select class="focus-switch" data-a="focusSwitch" aria-label="Trocar tarefa ativa do dia" title="Trocar tarefa do dia (atalhos [ e ])"><option value="">${switchLabel}</option>${freeOpt}${switchTasks.map(x => `<option value="${esc(x.id)}">${esc(x.t.slice(0, 48))}</option>`).join('')}${emptyOpt}</select>${!isFree ? `<button type="button" class="focus-switch-hide" data-a="focusSwitchToggle" aria-label="Ocultar troca de tarefa" title="Ocultar troca de tarefa">×</button>` : ''}</div>`
    : '';
  const switchReveal = (canSwitch && switchHidden)
    ? `<button type="button" data-a="focusSwitchToggle" class="focus-btn ghost" title="Mostrar troca de tarefa">⇄ Trocar</button>`
    : '';

  const ringColor = !timerOnThisTask ? 'var(--bu)' : (phase === 'rest' ? 'var(--ok)' : (isPaused ? 'var(--wr)' : 'var(--ac)'));
  const ringTheme = (typeof THEMES !== 'undefined' && S.cfg) ? THEMES[S.cfg.theme] : null;
  const ringDefs = (timerOnThisTask && !isPaused && phase === 'focus') ? focusRingDefs(ringTheme) : '';
  const ringStroke = ringDefs ? 'url(#focusRingGrad)' : ringColor;
  let eyebrow;
  if (!timerOnThisTask) eyebrow = isFree ? 'Foco livre' : 'Pronto para focar';
  else if (reviewPending) eyebrow = 'Bloco concluído';
  else if (restDone) eyebrow = 'Descanso concluído';
  else if (restPending) eyebrow = 'Foco concluído';
  else if (runningSub) eyebrow = runningSub.t.slice(0, 32);
  else if (isPaused) eyebrow = 'Pausado';
  else if (phase === 'rest') eyebrow = 'Descanso';
  else eyebrow = isFree ? 'Foco livre' : 'Foco';

  let primaryBtn;
  if (!timerOnThisTask) {
    primaryBtn = `<button data-a="focusStart" class="focus-btn start">${ico('play')} Iniciar ${targetMin}min</button>`;
  }
  else if (isPaused) primaryBtn = `<button data-a="focusResume" class="focus-btn start">${ico('play')} Retomar</button>`;
  else primaryBtn = `<button data-a="focusPause" class="focus-btn pause">${ico('pause')} Pausar</button>`;

  const skipBtn = (timerOnThisTask && isPomodoro) ? `<button data-a="focusSkip" class="focus-btn ghost">${ico('chevron-down','ico--next')} Pular</button>` : '';
  const skipRestRunningBtn = restRunning ? `<button data-a="focusSkipRest" class="focus-btn ghost">${ico('chevron-down','ico--next')} Pular descanso</button>` : '';
  const durationsHtml = !timerOnThisTask ? `<div class="focus-durations-wrap">
    <div class="focus-durations">${durations.map(m => `<button data-a="focusSetTarget" data-m="${m}" class="${focusTargetMin===m?'on':''}">${m}min</button>`).join('')}</div>
    <div class="focus-custom-dur">
      <input type="number" id="focusCustomMin" min="1" max="240" inputmode="numeric" placeholder="Min exatos" value="${durations.includes(focusTargetMin) ? '' : focusTargetMin}" aria-label="Duração exata em minutos">
      <button type="button" data-a="focusSetCustomTarget" class="focus-btn ghost">Definir</button>
    </div>
  </div>` : '';
  const cycleDots = bankCount > 0 ? `<div class="focus-cycles" title="${bankCount} pomodoro${bankCount === 1 ? '' : 's'} hoje">${ico('tomato').repeat(Math.min(bankCount, 8))}</div>` : '';

  let phaseSubtitle;
  const bankSec = focusBankSec();
  const bankInBlock = Math.floor((bankSec % (25 * 60)) / 60);
  const bankRemain = Math.max(0, Math.ceil((25 * 60 - (bankSec % (25 * 60))) / 60));
  if (reviewPending) phaseSubtitle = `${S.timer.reviewMin || 0}min · faltam ${bankRemain}min para 1 pomodoro`;
  else if (restPending) {
    const poms = (S.timer.reviewPoms != null) ? S.timer.reviewPoms : 1;
    phaseSubtitle = poms > 0 ? `${poms} pomodoro${poms > 1 ? 's' : ''} · pausa sugerida ${S.timer.restMin || S.cfg.brk || 5}min` : `Pausa opcional · ${S.timer.restMin || S.cfg.brk || 5}min`;
  }
  else if (restDone) phaseSubtitle = 'Escolha o próximo bloco';
  else if (!timerOnThisTask) phaseSubtitle = `Bloco de ${targetMin}min`;
  else if (S.timer.targetMin) phaseSubtitle = `${S.timer.targetMin}min · ${bankInBlock}/25 no bloco`;
  else phaseSubtitle = `Livre · ${bankInBlock}/25 no bloco`;

  const hint = (!timerOnThisTask && isFree) ? 'Comece agora e escolha a tarefa quando quiser' : (firstPending && !timerOnThisTask ? 'Inicia na primeira subtarefa pendente' : '');

  const subs = t ? activeSubs(t) : [];
  const subsHtml = t ? `
    <div class="focus-subs">
      <div class="focus-subs-title">Subtarefas (${subs.filter(s=>s.d).length}/${subs.length})</div>
      ${subs.map((s) => {
        const isRun = timerOnThisTask && runningSubId === s.id;
        const origIdx = (t.subs||[]).findIndex(x => x.id === s.id);
        return `<div class="focus-sub${isRun ? ' run' : ''}">
          <input type="checkbox" data-a="focusSub" data-sub="${s.id}" data-i="${origIdx}" ${s.d ? 'checked' : ''} title="${s.d ? 'Marcar como pendente' : 'Concluir subtarefa'}">
          <span class="${s.d ? 'x' : ''}" style="flex:1" contenteditable="true" data-subedit="${t.id}:${s.id}" role="textbox" aria-label="Renomear subtarefa" title="Clique para renomear">${esc(s.t)}</span>
          <button class="focus-del" data-a="sdel" data-id="${t.id}" data-sub="${s.id}" title="Excluir subtarefa" aria-label="Excluir subtarefa">${ico('x')}</button><button class="focus-play" data-a="focusSelectSub" data-sub="${s.id}" title="${isRun ? 'Etapa atual em andamento' : 'Focar nesta subtarefa'}" aria-label="Focar nesta subtarefa" ${(isRun || s.d) ? 'disabled' : ''}>${ico('play')}</button>
        </div>`;
      }).join('')}
      <input data-a="sadd" data-id="${t.id}" placeholder="+ Adicionar subtarefa" style="margin-top:8px;width:100%">
    </div>` : '';

  const spentHtml = timerOnThisTask
    ? `<div class="focus-spent" id="focusSpent" data-m="${spentMin}">${t ? 'Sessão: ' + fmtMin(spentMin) : 'Bloco livre: ' + fmtMin(Math.floor(elapsedSec / 60))}</div>`
    : (S.timer ? '<div class="focus-spent">Timer ativo em outra tarefa</div>' : '');

  let elsewhereHtml = '';
  if (S.timer && !timerOnThisTask) {
    const tt = S.timer.taskId ? S.tasks.find(x => x.id === S.timer.taskId) : null;
    const sub = S.timer.subId && tt ? (tt.subs || []).find(s => s.id === S.timer.subId) : null;
    const lbl = (tt && tt.t) || 'foco livre';
    const here = t ? String(t.t || '') : 'foco livre';
    const cut = (v, n) => v.length > n ? v.slice(0, n - 1) + '…' : v;
    const secs = S.timer.targetMin ? Math.max(0, S.timer.targetMin * 60 - timerElapsedSec()) : timerElapsedSec();
    const what = (S.timer.paused ? 'Timer pausado em: ' : 'Timer ativo em: ') + lbl + (sub ? ' · ' + sub.t : '') + ' · ' + fmtClock(secs);
    elsewhereHtml = `<div class="focus-elsewhere" style="margin:2px 0 10px;padding:8px 10px;border:1px solid var(--bd);border-radius:8px;background:var(--s1);font-size:12px;color:var(--tx);text-align:left">
      <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(what)}">${esc(what)}</div>
      <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
        <button data-a="focusGoToActiveTimer" class="focus-btn ghost">Voltar para ${esc(cut(lbl, 18))}</button>
        <button data-a="focusStopAndStartHere" class="focus-btn ghost">Parar ${esc(cut(lbl, 18))} e iniciar ${esc(cut(here, 18))}</button>
      </div>
    </div>`;
  }

  let restChoiceHtml = '';
  if (reviewPending) {
    const short = S.cfg.brk || 5;
    restChoiceHtml = `<div class="focus-rest-choice">
      <div class="focus-rest-choice-title">Bloco concluído · ${S.timer.reviewMin || 0} min</div>
      <div class="msg" style="font-size:12px;margin:0 0 6px">Foco ${bankInBlock}/25 · faltam ${bankRemain}min para 1 pomodoro. Pausa ainda não é recomendada.</div>
      <button data-a="focusContinue" class="focus-btn start">${ico('play')} Continuar foco</button>
      <button data-a="focusRest" data-min="${short}" class="focus-btn ghost" title="Disponível, mas não recomendada agora">${ico('timer')} Pausa de ${short}min (não recomendada)</button>
      <button data-a="focusStop" class="focus-btn ghost">${ico('stop')} Encerrar</button>
    </div>`;
  } else if (restPending) {
    const poms = (S.timer.reviewPoms != null) ? S.timer.reviewPoms : 1;
    const recommended = S.timer.restMin || S.cfg.brk || 5;
    restChoiceHtml = `<div class="focus-rest-choice">
      <div class="focus-rest-choice-title">${poms > 0 ? poms + ' pomodoro' + (poms > 1 ? 's' : '') + ' batido' + (poms > 1 ? 's' : '') : 'Pausa escolhida'}</div>
      <button data-a="focusRest" data-min="${recommended}" class="focus-btn ${poms > 0 ? 'start' : 'ghost'}">${ico('timer')} ${poms > 0 ? 'Pausa recomendada' : 'Pausa (não recomendada)'} (${recommended}min)</button>
      <button data-a="focusSkipRest" class="focus-btn ghost focus-skip-rest">${ico('chevron-down','ico--next')} Pular descanso</button>
      <button data-a="focusStop" class="focus-btn ghost">${ico('stop')} Encerrar</button>
    </div>`;
  } else if (restDone) {
    const choices = getFocusDurations();
    const last = choices.includes(focusTargetMin) ? focusTargetMin : choices[0];
    restChoiceHtml = `<div class="focus-rest-choice">
      <div class="focus-rest-choice-title">Descanso concluído</div>
      <div class="msg" style="font-size:12px;margin:0 0 6px">Escolha o próximo bloco — o banco de foco continua em ${bankInBlock}/25.</div>
      <div class="focus-durations">${choices.map(m => `<button data-a="focusStartFromRest" data-m="${m}" class="${m === last ? 'on' : ''}">${m}min</button>`).join('')}</div>
      <button data-a="focusStartFromRest" data-m="${last}" class="focus-btn start">${ico('play')} Iniciar ${last}min</button>
      <button data-a="focusStop" class="focus-btn ghost">${ico('stop')} Encerrar</button>
    </div>`;
  }

  const canFinishNow = !!timerOnThisTask && !!t;
  const finishNowBtn = canFinishNow
    ? `<button data-a="focusDone" data-id="${t.id}" class="focus-btn ghost focus-done-btn" title="Concluir a tarefa e voltar para Hoje">${ico('check')} Concluir</button>`
    : '';
  const actionsHtml = (restPending || restDone || reviewPending)
    ? restChoiceHtml
    : `<div class="focus-actions">
        <div class="focus-actions-primary">
          ${primaryBtn}
          ${finishNowBtn}
        </div>
        <div class="focus-actions-utils">
          ${skipBtn}
          ${skipRestRunningBtn}
          ${switchReveal}
          ${t ? `<button data-a="log" data-id="${t.id}" data-m="-5" class="focus-btn ghost">−5m</button><button data-a="log" data-id="${t.id}" data-m="5" class="focus-btn ghost">+5m</button>` : ''}
        </div>
      </div>`;

  const pipActive = !!(_focusPiPWin && !_focusPiPWin.closed);
  const titleText = t ? t.t : 'Foco livre';

  el.innerHTML = `
    <div class="focus-content${isFree ? ' is-free' : ''}" data-phase="${phase}">
      <div class="focus-topbar-acts">
        <button type="button" class="focus-pin${pipActive ? ' on' : ''}" data-a="focusPinPiP" aria-label="${pipActive ? 'Desafixar mini timer' : 'Fixar mini timer sempre no topo'}" title="${pipActive ? 'Desafixar mini timer' : 'Fixar timer sempre no topo'}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="14" rx="2"/><rect x="11" y="10" width="8" height="6" rx="1" fill="currentColor" fill-opacity="0.25"/></svg></button>
        <button class="focus-close" data-a="closeFocus" aria-label="Fechar modo foco" title="Fechar modo foco">${ico('x')}</button>
      </div>
      <div class="focus-eyebrow" data-phase="${phase}">${esc(eyebrow)}</div>
      ${elsewhereHtml}
      <h1 class="focus-title">${esc(titleText)}</h1>
      ${switchHtml}
      <div class="focus-timer-wrap">
        <div class="focus-motif" aria-hidden="true">${motif()}</div>
        <svg class="focus-circle" viewBox="0 0 240 240">
          ${ringDefs}
          <circle cx="120" cy="120" r="100" fill="none" stroke="var(--bd)" stroke-width="6" class="focus-track"/>
          <circle cx="120" cy="120" r="100" fill="none" stroke="${ringStroke}" stroke-width="6" stroke-dasharray="${circ}" stroke-dashoffset="${offset}" transform="rotate(-90 120 120)" class="focus-progress" style="transition:stroke-dashoffset .3s, stroke .3s"/>
        </svg>
        <div class="focus-time" id="focusTime">${timeStr}</div>
      </div>
      <div class="focus-mini-bar" aria-hidden="true"><div id="focusMiniBarFill" data-phase="${phase}" style="width:${Math.round(progress * 100)}%"></div></div>
      <div class="focus-phase-label" data-phase="${phase}">${esc(phaseSubtitle)}</div>
      ${spentHtml}
      ${hint ? `<div class="focus-hint" style="margin-top:6px;opacity:1;color:var(--ac);font-size:11px">${esc(hint)}</div>` : ''}
      ${cycleDots}
      ${durationsHtml}
      ${actionsHtml}
      ${subsHtml}
    </div>`;
  syncFocusPiP();
}
// =========================================================
// ONBOARDING.JS — primeira utilização (Fase 2.5)
// Login opcional (Magic Link) → apresentação → escolha de tema.
// Local-first: nunca bloqueia o app; pode ser pulado a qualquer momento.
// =========================================================
(function () {
  'use strict';

  var KEY = 'atelier_onboarding_v1';
  var STEPS = ['login', 'intro', 'theme'];
  var state = { step: 0, overlay: null, force: false, loginStatus: '', loginMode: 'login', selectedTheme: null, busy: false, showAllThemes: false };
  // Oito famílias editoriais (THEME_FAMILIES, estado.js). A ordem das chaves é
  // a ordem dos cards e o primeiro tema de cada família é a entrada; o restante
  // fica em "Ver mais".
  var FAMILIES = (typeof THEME_FAMILIES !== 'undefined') ? THEME_FAMILIES : {};
  var PRIMARY_THEMES = Object.keys(FAMILIES).map(function (family) {
    return { id: FAMILIES[family][0], family: family };
  });

  function readStore() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function writeStore(v) {
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {}
  }
  function authState() {
    try { return (window.__auth && window.__auth.getState) ? window.__auth.getState() : null; } catch (e) { return null; }
  }
  function accountId() {
    var a = authState();
    return (a && a.user && a.user.id) ? a.user.id : 'local';
  }
  function isDone() { return !!readStore().done; }
  function markDone(extra) {
    writeStore(Object.assign({ done: true, at: Date.now(), account: accountId() }, extra || {}));
  }
  function reset() { try { localStorage.removeItem(KEY); } catch (e) {} }
  function shouldShow() { return !isDone(); }

  function startStep() {
    var a = authState();
    if (a && a.status === 'signed_in') return 1; // já logado: pula login
    if (!a || !a.configured) return 1;           // sem auth configurada: pula login
    return 0;                                    // deslogado e configurado: mostra login
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function themeGrid(selected, all) {
    var themes = (typeof THEMES !== 'undefined') ? THEMES : {};
    var picks = PRIMARY_THEMES.filter(function (p) { return !!themes[p.id]; });
    var ids = all ? Object.keys(themes) : picks.map(function (p) { return p.id; });
    // Cache parcial (onboarding novo + estado antigo): sem famílias, mostra todos
    // em vez de uma grade vazia; o usuário ainda consegue escolher um tema.
    if (!ids.length) ids = Object.keys(themes);
    var familyById = {};
    Object.keys(FAMILIES).forEach(function (family) {
      (FAMILIES[family] || []).forEach(function (id) { familyById[id] = family; });
    });
    return ids.map(function (id) {
      var t = themes[id];
      var modeLabel = t.mode === 'light' ? 'CLARO' : 'ESCURO';
      var lookLabel = t.look ? t.look.toUpperCase() : '';
      var art = (typeof themeArtVars === 'function') ? themeArtVars(t) : '';
      var family = familyById[id] || '';
      var showFamily = !all && !!family;
      // Sem repetir "Brutal · ESCURO · BRUTAL" quando a família já é o look.
      var meta = all
        ? (family ? family + ' · ' : '') + modeLabel +
          (lookLabel && lookLabel !== family.toUpperCase() ? ' · ' + lookLabel : '')
        : '';
      return '<button type="button" class="theme-card ' + (id === selected ? 'on' : '') + '" data-ob-theme="' + esc(id) + '" style="' + art + '">' +
        '<div class="theme-swatch" style="background:' + esc(t.bg) + ';border-bottom:1px solid ' + esc(t.bd) + '">' +
        '<span class="ts-aa" aria-hidden="true">Aa</span>' +
        '<span class="ts-dot" style="background:' + esc(t.ac) + ';color:' + esc(t.ac) + '"></span>' +
        '<span class="ts-bar" style="background:' + (typeof themeBarGradient === 'function' ? themeBarGradient(t) : 'linear-gradient(90deg,' + esc(t.bu) + ',' + esc(t.ac) + ')') + '"></span>' +
        '<span class="ts-dot" style="background:' + esc(t.bu) + ';color:' + esc(t.bu) + '"></span></div>' +
        '<div class="theme-info">' + (showFamily ? '<div class="ob-family">' + esc(family) + '</div>' : '') +
        '<div class="theme-name">' + esc(t.n) + '</div><div class="theme-desc">' + esc(t.desc) + '</div>' +
        (showFamily || !meta ? '' : '<div class="theme-axis" style="font-size:8.5px;line-height:1.2;color:var(--mu);margin-top:2px;letter-spacing:.03em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(meta) + '</div>') +
        '</div>' +
        '</button>';
    }).join('');
  }

  function stepHTML(step, ctx) {
    ctx = ctx || {};
    if (step === 'login') {
      var mode = ctx.loginMode || 'login';
      var isReset = mode === 'reset';
      var isSignup = mode === 'signup';
      var fields = '<div class="form" style="margin-top:10px"><label class="full">E-mail<input id="obEmail" data-testid="auth-email" aria-label="E-mail" type="email" autocomplete="email" inputmode="email" placeholder="seu@email.com"></label>' +
        (isReset ? '' :
          '<label class="full">Senha<input id="obPassword" data-testid="auth-password" aria-label="Senha" type="password" autocomplete="' + (isSignup ? 'new-password' : 'current-password') + '" placeholder="mínimo 6 caracteres"></label>' +
          (isSignup ? '<label class="full">Confirmar senha<input id="obPassword2" data-testid="auth-password-confirm" aria-label="Confirmar senha" type="password" autocomplete="new-password" placeholder="repita a senha"></label>' : '')) +
        '</div>';
      var actions;
      if (isReset) {
        actions = '<div class="acts"><button type="button" data-ob="reset" data-testid="auth-reset-send">Enviar link de recuperação</button>' +
          '<button type="button" data-ob="back-login" data-testid="auth-back-login">Voltar</button></div>';
      } else if (isSignup) {
        actions = '<div class="acts"><button type="button" data-ob="signup" data-testid="auth-signup">Criar conta</button>' +
          '<button type="button" data-ob="back-login" data-testid="auth-back-login">Voltar</button>' +
          '<button type="button" data-ob="skip-login" data-testid="auth-skip">Continuar sem conta</button></div>';
      } else {
        actions = '<div class="acts"><button type="button" data-ob="login" data-testid="auth-login">Entrar</button>' +
          '<button type="button" data-ob="signup-mode" data-testid="auth-signup-mode">Criar conta</button>' +
          '<button type="button" data-ob="reset-mode" data-testid="auth-reset-mode">Esqueci a senha</button>' +
          '<button type="button" data-ob="skip-login" data-testid="auth-skip">Continuar sem conta</button></div>' +
          '<details style="margin-top:10px"><summary>Entrar com link por e-mail</summary>' +
          '<div class="acts"><button type="button" data-ob="send" data-testid="auth-magic-link">Enviar link de acesso</button></div></details>';
      }
      return '<div class="ob-step"><h2>' + (isReset ? 'Recuperar senha' : isSignup ? 'Criar conta' : 'Entrar no Ateliê') + '</h2>' +
        '<p class="msg">' + (isReset
          ? 'Informe o e-mail da conta para receber um link de recuperação.'
          : isSignup
            ? 'Crie sua conta com e-mail e senha. Você também pode continuar sem conta.'
            : 'Entre com e-mail e senha. Você também pode continuar sem conta e usar o app localmente.') + '</p>' +
        fields +
        (ctx.loginStatus ? '<div class="msg">' + esc(ctx.loginStatus) + '</div>' : '') +
        actions + '</div>';
    }
    if (step === 'intro') {
      return '<div class="ob-step ob-intro"><img src="./icon-192.png" alt="Ateliê" class="ob-logo">' +
        '<h2>Bem-vindo ao Ateliê</h2>' +
        '<p class="msg">Um espaço para organizar sua vida criativa:</p>' +
        '<ul class="ob-list"><li>Tarefas e projetos</li><li>Planejamento diário</li><li>Foco com Pomodoro</li></ul>' +
        '<div class="acts"><button type="button" data-ob="next">Vamos começar</button>' +
        '<button type="button" data-ob="skip-intro">Pular</button></div></div>';
    }
    return '<div class="ob-step"><h2>Escolha seu estilo</h2>' +
      '<p class="msg">Selecione o tipo de espaço que combina com você. Dá para trocar depois em Configurações.</p>' +
      '<div class="theme-grid">' + themeGrid(ctx.selectedTheme, !!state.showAllThemes) + '</div>' +
      '<div class="acts"><button type="button" data-ob="finish">Concluir</button>' +
      '<button type="button" data-ob="skip-theme">Pular</button>' +
      '<button type="button" data-ob="toggle-themes">' + (state.showAllThemes ? 'Ver menos' : 'Ver mais temas (' + Object.keys((typeof THEMES !== 'undefined') ? THEMES : {}).length + ')') + '</button></div></div>';
  }

  function render() {
    if (!state.overlay) return;
    var wide = STEPS[state.step] === 'theme' ? ' ob-wide' : '';
    state.overlay.innerHTML = '<div class="ob-card' + wide + '" role="dialog" aria-modal="true" aria-label="Apresentação do Ateliê">' +
      '<button type="button" class="ob-close" data-ob="skip-all" aria-label="Fechar">✕</button>' +
      stepHTML(STEPS[state.step], state) + '</div>';
  }

  function open(opts) {
    if (state.overlay) return;
    state.force = !!(opts && opts.force);
    state.step = state.force ? startStep() : startStep();
    state.loginStatus = '';
    state.selectedTheme = (typeof S !== 'undefined' && S.cfg) ? (S.cfg.theme || 'obsidian') : 'obsidian';
    state.showAllThemes = false;
    var el = document.createElement('div');
    el.className = 'ob-overlay';
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', onKeydown);
    document.body.appendChild(el);
    state.overlay = el;
    render();
  }

  function close() {
    if (!state.overlay) return;
    try { state.overlay.remove(); } catch (e) {}
    state.overlay = null;
  }

  function finish(extra) {
    markDone(extra);
    close();
    try {
      if (typeof tab === 'string' && tab === 'config' && typeof render === 'function') render();
    } catch (e) {}
  }

  function applyThemeChoice(id) {
    if (typeof S !== 'undefined' && S.cfg && S.cfg.theme !== id) {
      S.cfg.theme = id;
      if (typeof save === 'function') save();
      if (typeof applyTheme === 'function') applyTheme();
    }
    state.selectedTheme = id;
    render();
  }

  function field(id) {
    var el = state.overlay ? state.overlay.querySelector('#' + id) : null;
    return el ? String(el.value || '') : '';
  }

  function runAuth(fn, busyLabel) {
    if (state.busy) return;
    state.busy = true;
    state.loginStatus = busyLabel || 'Aguarde…';
    render();
    Promise.resolve(fn()).then(function (res) {
      state.busy = false;
      var a = authState();
      if (res && res.ok && a && a.status === 'signed_in') {
        state.loginStatus = '';
        state.step = 1;
        render();
        return;
      }
      state.loginStatus = (res && res.message) || (a && a.message) || (res && res.ok ? 'Pronto.' : 'Não foi possível agora. Tente novamente.');
      render();
    }).catch(function () {
      state.busy = false;
      state.loginStatus = 'Não foi possível agora. Tente novamente.';
      render();
    });
  }

  function sendLink() {
    var email = field('obEmail').trim();
    if (!email) { state.loginStatus = 'Informe seu e-mail.'; render(); return; }
    if (typeof authSendMagicLink !== 'function') { state.loginStatus = 'Autenticação indisponível.'; render(); return; }
    runAuth(function () { return authSendMagicLink(email); }, 'Enviando link…');
  }

  function loginWithPassword() {
    var email = field('obEmail').trim();
    var pass = field('obPassword');
    if (typeof authPasswordLogin !== 'function') { state.loginStatus = 'Autenticação indisponível.'; render(); return; }
    runAuth(function () { return authPasswordLogin(email, pass); }, 'Entrando…');
  }

  function createAccount() {
    var email = field('obEmail').trim();
    var pass = field('obPassword');
    var pass2 = field('obPassword2');
    if (typeof authSignup !== 'function') { state.loginStatus = 'Autenticação indisponível.'; render(); return; }
    runAuth(function () { return authSignup(email, pass, pass2); }, 'Criando conta…');
  }

  function requestReset() {
    var email = field('obEmail').trim();
    if (typeof authResetPassword !== 'function') { state.loginStatus = 'Autenticação indisponível.'; render(); return; }
    runAuth(function () { return authResetPassword(email); }, 'Enviando…');
  }

  function setLoginMode(mode) {
    state.loginMode = mode || 'login';
    state.loginStatus = '';
    render();
  }

  function onKeydown(ev) {
    if (!ev || ev.key !== 'Enter') return;
    var id = ev.target && ev.target.id;
    if (id !== 'obEmail' && id !== 'obPassword' && id !== 'obPassword2') return;
    ev.preventDefault();
    if (state.loginMode === 'signup') createAccount();
    else if (state.loginMode === 'reset') requestReset();
    else loginWithPassword();
  }

  function onClick(ev) {    var themeBtn = ev.target.closest ? ev.target.closest('[data-ob-theme]') : null;
    if (themeBtn) { applyThemeChoice(themeBtn.dataset.obTheme); return; }
    var btn = ev.target.closest ? ev.target.closest('[data-ob]') : null;
    if (!btn) return;
    var act = btn.dataset.ob;
    if (act === 'skip-all') { finish({ skipped: true }); return; }
    if (act === 'send') { sendLink(); return; }
    if (act === 'login') { loginWithPassword(); return; }
    if (act === 'signup') { createAccount(); return; }
    if (act === 'reset') { requestReset(); return; }
    if (act === 'signup-mode') { setLoginMode('signup'); return; }
    if (act === 'reset-mode') { setLoginMode('reset'); return; }
    if (act === 'back-login') { setLoginMode('login'); return; }
    if (act === 'check') {
      var a = authState();
      if (a && a.status === 'signed_in') { state.step = 1; render(); }
      else { state.loginStatus = 'Ainda não identifiquei o login. Abra o link do e-mail e tente novamente.'; render(); }
      return;
    }
    if (act === 'skip-login') { state.step = 1; render(); return; }
    if (act === 'next' || act === 'skip-intro') { state.step = 2; render(); return; }
    if (act === 'toggle-themes') { state.showAllThemes = !state.showAllThemes; render(); return; }
    if (act === 'finish') { finish({ theme: state.selectedTheme }); return; }
    if (act === 'skip-theme') { finish({ skippedTheme: true }); return; }
  }

  function whenAuthReady(cb) {
    var tries = 0;
    (function tick() {
      var a = authState();
      if (!a || (a.status !== 'loading' && a.status !== 'idle') || tries++ > 20) return cb();
      setTimeout(tick, 200);
    })();
  }

  window.__onboarding = {
    shouldShow: shouldShow,
    open: open,
    reset: reset,
    markDone: markDone,
    _html: stepHTML,
    _grid: themeGrid,
    getState: function () { return { step: state.step, selectedTheme: state.selectedTheme, loginStatus: state.loginStatus }; }
  };
  window.openOnboarding = function (opts) { open(opts || { force: true }); };
  window.resetOnboarding = reset;

  if (typeof document !== 'undefined') {
    var start = function () {
      if (!shouldShow()) return;
      // Link de recuperação na URL: não abrir a apresentação por cima do
      // formulário de nova senha (a aba Config é quem mostra o formulário).
      try {
        var loc = String(location.hash || '') + String(location.search || '');
        if (/(^|[#&?])type=recovery(&|$)/.test(loc)) return;
      } catch (e) {}
      whenAuthReady(function () {
        if (shouldShow()) setTimeout(function () { open(); }, 300);
      });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  }
})();

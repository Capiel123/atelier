// =========================================================
// AUTH.JS — autenticação por e-mail e senha (Supabase) — Fase 2
// Magic Link permanece como opção secundária.
// Independente da sincronização: NÃO envia/recebe dados do app.
// =========================================================
(function () {
  'use strict';

  var CFG = (typeof window !== 'undefined' && window.ATELIER_SUPABASE) ? window.ATELIER_SUPABASE : null;
  var MIN_PASSWORD = 6;
  var state = {
    configured: !!(CFG && CFG.url && CFG.anonKey),
    client: null,
    user: null,
    status: 'idle', // idle | disabled | loading | signed_out | signed_in | sending | sent | offline | error | recovery
    mode: 'login', // login | signup | reset | recovery | setpassword
    message: '',
    subscribed: false
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function currentTab() {
    try { return (typeof tab === 'string') ? tab : null; } catch (e) { return null; }
  }

  function setState(patch) {
    Object.assign(state, patch);
    if (currentTab() === 'config' && typeof render === 'function') render();
  }

  function isOnline() {
    return typeof navigator === 'undefined' || navigator.onLine !== false;
  }

  function redirectUrl() {
    if (CFG && CFG.redirectTo) return CFG.redirectTo;
    try { return location.origin + location.pathname; } catch (e) { return undefined; }
  }

  function isRecoveryLink() {
    try {
      var h = String(location.hash || '');
      var s = String(location.search || '');
      return /(^|[#&?])type=recovery(&|$)/.test(h) || /(^|[?&])type=recovery(&|$)/.test(s);
    } catch (e) { return false; }
  }

  async function ensureClient() {
    if (state.client) return state.client;
    if (!state.configured) { setState({ status: 'disabled' }); return null; }
    if (!isOnline()) {
      setState({ status: 'offline', message: 'Sem conexão. O app continua funcionando offline.' });
      return null;
    }
    try {
      // Cliente oficial supabase-js v2 via ESM (sem build/bundler).
      var mod = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
      var createClient = mod.createClient || (mod.default && mod.default.createClient);
      if (typeof createClient !== 'function') throw new Error('createClient indisponível');
      state.client = createClient(CFG.url, CFG.anonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      return state.client;
    } catch (e) {
      setState({ status: 'error', message: 'Não foi possível carregar o serviço de login. O app continua funcionando.' });
      return null;
    }
  }

  function applySession(session) {
    var user = session && session.user ? session.user : null;
    if (user) {
      setState({ user: user, status: 'signed_in', mode: 'login', message: '' });
      // Remove tokens da URL/histórico após o link (higiene de segurança).
      try {
        if (location.hash && (location.hash.indexOf('access_token=') >= 0 || location.hash.indexOf('type=recovery') >= 0) && typeof history !== 'undefined' && history.replaceState) {
          history.replaceState(null, '', location.pathname + location.search);
        }
      } catch (e) {}
    } else {
      setState({ user: null, status: 'signed_out', message: '' });
    }
    if (typeof window !== 'undefined' && window.__sync && window.__sync.onAuth) window.__sync.onAuth();
  }

  async function init() {
    if (!state.configured) { setState({ status: 'disabled' }); return; }
    // Captura antes de o cliente limpar o hash da URL.
    var recovery = isRecoveryLink();
    var client = await ensureClient();
    if (!client) return;
    try {
      var res = await client.auth.getSession();
      applySession(res && res.data ? res.data.session : null);
      if (recovery && state.user) {
        // O link de recuperação chega na raiz do app; leva direto ao Config,
        // onde fica o formulário de nova senha, em vez de deixar a pessoa na semana.
        try { if (typeof tab === 'string') tab = 'config'; } catch (e) {}
        setState({ status: 'recovery', mode: 'recovery', message: 'Crie uma nova senha para concluir a recuperação.' });
        if (typeof render === 'function') render();
      } else if (recovery) {
        // Sem sessão o link venceu (1h) ou já foi usado: mostra o aviso na
        // aba Config, senão a pessoa cai na Semana e nunca vê o motivo.
        try { if (typeof tab === 'string') tab = 'config'; } catch (e) {}
        setState({ status: 'error', message: 'Este link de recuperação expirou ou já foi usado. Peça um novo link em Esqueci a senha.' });
        if (typeof render === 'function') render();
      }
      if (!state.subscribed) {
        state.subscribed = true;
        client.auth.onAuthStateChange(function (event, session) {
          if (event === 'PASSWORD_RECOVERY') {
            var u = session && session.user ? session.user : state.user;
            setState({ user: u || null, status: 'recovery', mode: 'recovery', message: 'Crie uma nova senha para concluir a recuperação.' });
          } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') applySession(session);
          else if (event === 'SIGNED_OUT') applySession(null);
        });
      }
    } catch (e) {
      setState({ status: 'error', message: 'Não foi possível verificar a sessão. O app continua funcionando.' });
    }
  }

  function friendlyError(err) {
    var m = String((err && err.message) || err || '').toLowerCase();
    if (m.indexOf('invalid login credentials') >= 0) return 'E-mail ou senha incorretos.';
    if (m.indexOf('email not confirmed') >= 0) return 'Confirme seu e-mail antes de entrar.';
    if (m.indexOf('user already registered') >= 0) return 'Esta conta já existe. Use Entrar ou recupere a senha.';
    if (m.indexOf('password should be at least') >= 0 || m.indexOf('weak password') >= 0) return 'A senha é curta demais. Use pelo menos ' + MIN_PASSWORD + ' caracteres.';
    if (m.indexOf('signups not allowed') >= 0 || m.indexOf('user not found') >= 0) {
      return 'Esta conta não está autorizada. Use o e-mail da conta principal.';
    }
    if (m.indexOf('rate limit') >= 0 || m.indexOf('too many') >= 0 || m.indexOf('email rate') >= 0) {
      return 'Muitas tentativas. Aguarde alguns minutos.';
    }
    if (m.indexOf('unable to validate email') >= 0 || m.indexOf('invalid email') >= 0) return 'E-mail inválido.';
    if (m.indexOf('error sending') >= 0 || m.indexOf('unable to send') >= 0 || m.indexOf('gomail') >= 0 || m.indexOf('could not send email') >= 0) {
      return 'O e-mail de envio falhou agora. Aguarde alguns minutos e tente novamente.';
    }
    if (m.indexOf('network') >= 0 || m.indexOf('fetch') >= 0) return 'Falha de rede. Tente novamente.';
    return 'Não foi possível concluir agora. Tente novamente.';
  }

  function checkPassword(password, confirm) {
    password = String(password == null ? '' : password);
    if (!password) return 'Informe sua senha.';
    if (password.length < MIN_PASSWORD) return 'A senha precisa de pelo menos ' + MIN_PASSWORD + ' caracteres.';
    if (confirm != null && password !== String(confirm)) return 'As senhas não conferem.';
    return '';
  }

  function setMode(mode) {
    state.mode = mode || 'login';
    state.message = '';
    if (currentTab() === 'config' && typeof render === 'function') render();
    return { ok: true };
  }

  async function signInPassword(email, password) {
    email = String(email == null ? '' : email).trim();
    if (!email) { setState({ status: 'error', message: 'Informe seu e-mail.' }); return { ok: false }; }
    var bad = checkPassword(password, null);
    if (bad) { setState({ status: 'error', message: bad }); return { ok: false }; }
    if (!isOnline()) { setState({ status: 'offline', message: 'Sem conexão. Tente novamente quando estiver online.' }); return { ok: false }; }
    setState({ status: 'loading', message: 'Entrando…' });
    var client = await ensureClient();
    if (!client) return { ok: false };
    try {
      var res = await client.auth.signInWithPassword({ email: email, password: String(password) });
      if (res && res.error) {
        var msg = friendlyError(res.error);
        setState({ status: 'error', message: msg });
        return { ok: false, message: msg };
      }
      // onAuthStateChange também atualiza; garantimos aqui para resposta imediata.
      if (res && res.data && res.data.session) applySession(res.data.session);
      return { ok: true, message: '' };
    } catch (e) {
      var m = friendlyError(e);
      setState({ status: 'error', message: m });
      return { ok: false, message: m };
    }
  }

  async function signUp(email, password, confirm) {
    email = String(email == null ? '' : email).trim();
    if (!email) { setState({ status: 'error', message: 'Informe seu e-mail.' }); return { ok: false }; }
    var bad = checkPassword(password, confirm);
    if (bad) { setState({ status: 'error', message: bad }); return { ok: false }; }
    if (!isOnline()) { setState({ status: 'offline', message: 'Sem conexão. Tente novamente quando estiver online.' }); return { ok: false }; }
    setState({ status: 'loading', message: 'Criando conta…' });
    var client = await ensureClient();
    if (!client) return { ok: false };
    try {
      var res = await client.auth.signUp({
        email: email,
        password: String(password),
        options: { emailRedirectTo: redirectUrl() }
      });
      if (res && res.error) {
        var msg = friendlyError(res.error);
        setState({ status: 'error', message: msg });
        return { ok: false, message: msg };
      }
      // Supabase não revela e-mails já cadastrados no signUp: devolve um usuário
      // "fantasma" com identities vazio. Sem tratar isso, a pessoa acha que criou
      // a conta, tenta entrar com a senha nova e recebe "e-mail ou senha incorretos".
      var created = res && res.data ? res.data.user : null;
      if (created && Array.isArray(created.identities) && created.identities.length === 0) {
        var existsMsg = 'Este e-mail já tem conta. Use Entrar ou Esqueci a senha para recuperar o acesso.';
        setState({ status: 'error', mode: 'login', message: existsMsg });
        return { ok: false, message: existsMsg };
      }
      if (res && res.data && res.data.session) {
        applySession(res.data.session);
        return { ok: true, message: 'Conta criada. Você já está conectado.' };
      }
      setState({ status: 'sent', mode: 'login', message: 'Conta criada. Confirme o e-mail para entrar.' });
      return { ok: true, message: 'Conta criada. Confirme o e-mail para entrar.' };
    } catch (e) {
      var m = friendlyError(e);
      setState({ status: 'error', message: m });
      return { ok: false, message: m };
    }
  }

  async function resetPassword(email) {
    email = String(email == null ? '' : email).trim();
    if (!email) { setState({ status: 'error', message: 'Informe seu e-mail.' }); return { ok: false }; }
    if (!isOnline()) { setState({ status: 'offline', message: 'Sem conexão. Tente novamente quando estiver online.' }); return { ok: false }; }
    setState({ status: 'loading', message: 'Enviando…' });
    var client = await ensureClient();
    if (!client) return { ok: false };
    try {
      var res = await client.auth.resetPasswordForEmail(email, { redirectTo: redirectUrl() });
      if (res && res.error) {
        var msg = friendlyError(res.error);
        setState({ status: 'error', message: msg });
        return { ok: false, message: msg };
      }
      var okMsg = 'Se este e-mail tiver conta, o link para criar uma nova senha chegará em instantes.';
      setState({ status: 'sent', message: okMsg });
      return { ok: true, message: okMsg };
    } catch (e) {
      var m = friendlyError(e);
      setState({ status: 'error', message: m });
      return { ok: false, message: m };
    }
  }

  async function updatePassword(password, confirm) {
    var bad = checkPassword(password, confirm);
    if (bad) { setState({ status: 'error', message: bad }); return { ok: false }; }
    if (!isOnline()) { setState({ status: 'offline', message: 'Sem conexão. Tente novamente quando estiver online.' }); return { ok: false }; }
    var client = await ensureClient();
    if (!client) return { ok: false };
    setState({ status: 'loading', message: 'Salvando senha…' });
    try {
      var res = await client.auth.updateUser({ password: String(password) });
      if (res && res.error) {
        var msg = friendlyError(res.error);
        setState({ status: 'error', message: msg });
        return { ok: false, message: msg };
      }
      var okMsg = 'Senha definida. Use e-mail e senha para entrar daqui em diante.';
      setState({ status: 'signed_in', mode: 'login', message: okMsg });
      try {
        if (location.hash && (location.hash.indexOf('access_token=') >= 0 || location.hash.indexOf('type=recovery') >= 0) && typeof history !== 'undefined' && history.replaceState) {
          history.replaceState(null, '', location.pathname + location.search);
        }
      } catch (e) {}
      return { ok: true, message: okMsg };
    } catch (e) {
      var m = friendlyError(e);
      setState({ status: 'error', message: m });
      return { ok: false, message: m };
    }
  }

  async function sendMagicLink(email) {
    email = String(email == null ? '' : email).trim();
    if (!email) { setState({ status: 'error', message: 'Informe seu e-mail.' }); return { ok: false }; }
    if (!isOnline()) { setState({ status: 'offline', message: 'Sem conexão. Tente novamente quando estiver online.' }); return { ok: false }; }
    setState({ status: 'sending', message: 'Enviando link…' });
    var client = await ensureClient();
    if (!client) return { ok: false };
    try {
      var res = await client.auth.signInWithOtp({
        email: email,
        options: { shouldCreateUser: false, emailRedirectTo: redirectUrl() }
      });
      if (res && res.error) {
        var msg = friendlyError(res.error);
        setState({ status: 'error', message: msg });
        return { ok: false, message: msg };
      }
      var okMsg = 'Link enviado. Abra seu e-mail e clique no link para entrar.';
      setState({ status: 'sent', message: okMsg });
      return { ok: true, message: okMsg };
    } catch (e) {
      setState({ status: 'error', message: 'Falha de rede ao enviar o link. Tente novamente.' });
      return { ok: false, message: 'Falha de rede ao enviar o link. Tente novamente.' };
    }
  }

  async function logout() {
    var client = state.client || await ensureClient();
    if (client) { try { await client.auth.signOut(); } catch (e) {} }
    setState({ user: null, status: 'signed_out', mode: 'login', message: 'Sessão encerrada. Seus dados locais foram mantidos.' });
    return { ok: true };
  }

  function section(inner) {
    return '<div class="section-group"><h3 style="margin-top:0">Conta</h3>' + inner + '</div>';
  }

  function messageHTML(s) {
    if (!s.message) return '';
    var errorish = s.status === 'error';
    return '<div class="msg"' + (errorish ? ' style="color:var(--er)"' : '') + ' role="' + (errorish ? 'alert' : 'status') + '">' + esc(s.message) + '</div>';
  }

  function emailField(value) {
    return '<label class="full">E-mail<input id="authEmail" data-testid="auth-email" aria-label="E-mail" type="email" autocomplete="email" inputmode="email" placeholder="seu@email.com" value="' + esc(value || '') + '"></label>';
  }

  function passwordField(id, label, autocomplete) {
    var testId = (id === 'authPassword2') ? 'auth-password-confirm' : 'auth-password';
    return '<label class="full">' + esc(label) + '<input id="' + id + '" data-testid="' + testId + '" aria-label="' + esc(label) + '" type="password" autocomplete="' + autocomplete + '" placeholder="mínimo ' + MIN_PASSWORD + ' caracteres"></label>';
  }

  function modeTabs(s) {
    var tab = function (mode, label) {
      var on = s.mode === mode;
      return '<button type="button" class="' + (on ? 'primary' : 'secondary') + '" data-a="authMode" data-mode="' + mode + '" data-testid="auth-tab-' + mode + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(label) + '</button>';
    };
    return '<div class="acts" style="margin-top:8px">' + tab('login', 'Entrar') + tab('signup', 'Criar conta') + '</div>';
  }

  function loginHTML(s) {
    return emailField('') +
      passwordField('authPassword', 'Senha', 'current-password') +
      '<div class="acts" style="margin-top:6px"><button type="button" data-a="authLogin" data-testid="auth-login">Entrar</button></div>' +
      '<div class="acts" style="margin-top:2px"><button type="button" class="secondary" data-a="authMode" data-mode="reset" data-testid="auth-reset-mode">Esqueci a senha</button></div>';
  }

  function signupHTML(s) {
    return emailField('') +
      passwordField('authPassword', 'Senha', 'new-password') +
      passwordField('authPassword2', 'Confirmar senha', 'new-password') +
      '<div class="acts" style="margin-top:6px"><button type="button" data-a="authSignup" data-testid="auth-signup">Criar conta</button></div>';
  }

  function resetHTML(s) {
    return '<div class="msg">Informe o e-mail da conta. Enviaremos um link para você criar uma nova senha.</div>' +
      emailField('') +
      '<div class="acts" style="margin-top:6px"><button type="button" data-a="authReset" data-testid="auth-reset-send">Enviar link de recuperação</button>' +
      '<button type="button" class="secondary" data-a="authMode" data-mode="login" data-testid="auth-back-login">Voltar</button></div>';
  }

  function newPasswordHTML(s) {
    var recovery = s.status === 'recovery' || s.mode === 'recovery';
    return '<div class="msg">' + (recovery
      ? 'Você abriu um link de recuperação. Crie uma nova senha para entrar.'
      : 'Defina uma senha para esta conta. Depois você poderá entrar sem depender do link por e-mail.') + '</div>' +
      passwordField('authPassword', 'Nova senha', 'new-password') +
      passwordField('authPassword2', 'Confirmar nova senha', 'new-password') +
      '<div class="acts" style="margin-top:6px"><button type="button" data-a="authUpdatePassword" data-testid="auth-update-password">Salvar senha</button>' +
      (recovery ? '' : '<button type="button" class="secondary" data-a="authMode" data-mode="login">Cancelar</button>') + '</div>';
  }

  function authSectionHTML(s) {
    s = Object.assign({ mode: 'login' }, state, s || {});
    if (!s.configured) {
      return section('<div class="msg">Autenticação ainda não configurada neste dispositivo. Preencha <b>supabase-config.js</b> com a URL e a chave publishable do projeto.</div>');
    }
    if (s.status === 'signed_in' && s.user && s.mode !== 'setpassword') {
      var email = esc(s.user.email || '');
      return section(
        '<div class="msg">Conectado como <b>' + email + '</b>.</div>' +
        messageHTML(s) +
        '<div class="acts" style="margin-top:6px"><button type="button" data-a="authMode" data-mode="setpassword" data-testid="auth-set-password">Definir senha</button>' +
        '<button type="button" data-a="authLogout" data-testid="auth-logout">Sair</button></div>' +
        '<div class="msg">Sair encerra apenas a sessão. Suas tarefas, projetos e configurações locais permanecem.</div>'
      );
    }
    if (s.mode === 'setpassword') {
      return section(newPasswordHTML(s));
    }
    if (s.status === 'recovery' || s.mode === 'recovery') {
      return section(newPasswordHTML(s));
    }
    var inner;
    if (s.mode === 'signup') inner = signupHTML(s);
    else if (s.mode === 'reset') inner = resetHTML(s);
    else inner = loginHTML(s);
    var sending = s.status === 'sending' || s.status === 'loading';
    return section(
      '<div class="msg">Entre com e-mail e senha. O acesso é restrito à sua conta.</div>' +
      messageHTML(s) +
      modeTabs(s) +
      '<div class="form" style="margin-top:8px">' + inner + '</div>' +
      '<details style="margin-top:10px"><summary>Entrar com link por e-mail</summary>' +
      '<div class="msg">Alternativa sem senha: enviamos um link de acesso para o e-mail informado acima.</div>' +
      '<div class="acts"><button type="button" data-a="authSendLink" data-testid="auth-magic-link"' + (sending ? ' disabled' : '') + '>Enviar link de acesso</button></div></details>' +
      '<div class="msg">Você pode continuar usando o Ateliê offline e sem login; a conta é usada na sincronização.</div>'
    );
  }

  function authSection() { return authSectionHTML(state); }

  window.authSection = authSection;
  window.authSendMagicLink = sendMagicLink;
  window.authPasswordLogin = signInPassword;
  window.authSignup = signUp;
  window.authResetPassword = resetPassword;
  window.authUpdatePassword = updatePassword;
  window.authLogout = logout;
  window.__auth = {
    getState: function () { return Object.assign({}, state, { client: undefined }); },
    getClient: function () { return ensureClient(); },
    sendMagicLink: sendMagicLink,
    signInPassword: signInPassword,
    signUp: signUp,
    resetPassword: resetPassword,
    updatePassword: updatePassword,
    setMode: setMode,
    logout: logout,
    init: init,
    _html: authSectionHTML
  };

  function onAuthKeydown(ev) {
    if (!ev || ev.key !== 'Enter') return;
    var id = ev.target && ev.target.id;
    if (id !== 'authEmail' && id !== 'authPassword' && id !== 'authPassword2') return;
    ev.preventDefault();
    if (typeof document.querySelector !== 'function') return;
    var sel;
    if (state.status === 'recovery' || state.mode === 'recovery' || state.mode === 'setpassword') sel = '[data-a="authUpdatePassword"]';
    else if (state.mode === 'signup') sel = '[data-a="authSignup"]';
    else if (state.mode === 'reset') sel = '[data-a="authReset"]';
    else sel = '[data-a="authLogin"]';
    var btn = document.querySelector(sel);
    if (btn && typeof btn.click === 'function') btn.click();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
    if (typeof document.addEventListener === 'function') document.addEventListener('keydown', onAuthKeydown);
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('online', function () { if (state.configured) init(); });
    window.addEventListener('offline', function () { if (!state.user) setState({ status: 'offline', message: 'Sem conexão. O app continua funcionando offline.' }); });
  }
})();

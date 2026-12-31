// =========================================================
// ESTADO.JS — Memória do app
// Constantes, variáveis de estado, modelos de dados,
// persistência (salvar/carregar/backup) e lixeira.
// =========================================================

/* --- VERSÃO E CHAVES DE ARMAZENAMENTO --- */
const VERSION = 15.11;
/* Versão de entrega exibida em Config (independente do schema VERSION). */
const APP_RELEASE = {
  version: 'v209',
  build: '2026-12-31.209',
  date: '2026-12-31',
  changelog: [
    'v209: corrige bugs do Modo Foco — janela fixada (PiP) agora tem círculo SVG real, subtarefas, controles de descanso e 3 layouts responsivos ao redimensionar (completo → círculo compacto → mini linear); seletor de tarefas do foco e atalhos [ / ] restritos apenas às tarefas ativas do dia; cabeçalho do dia e tira da semana redesenhados mais leves e separados no mobile e desktop (sem 0/0, sem caixas duplicadas e sem bolinhas de prioridade redundantes).',
    'v208: Modo Foco v2 — botão direto "Entrar em foco" na aba Hoje (com seletor de duração e atalho F sem precisar de tarefa), foco livre com troca rápida de tarefa mantendo o Pomodoro e gravando minutos em cada tarefa automaticamente, campo de tempo exato (min), sino de Pomodoro mais forte e claro, botão discreto "Pular descanso", janela sempre no topo via Document Picture-in-Picture ("Fixar") e layout responsivo ao redimensionar (completo → compacto → mini).',
    'v207: Onda 3 de UX/UI — abas secundárias (Clientes, Rendimento, Histórico, Prazos, Habilidades, Estatísticas, Revisão, Comandos) e Configurações mais limpas com progressive disclosure, remoção de duplicações/textos tutoriais, barras de progresso lineares, cores 100% por tokens do tema e alvos ≥44px no mobile.',
    'v206: Onda 2 de UX/UI — Pessoas, Projetos/Disciplinas, Vagas e Metas mais limpas no desktop e nativas no mobile com bottom sheet universal (#entitySheet), FAB contextual em todas as abas de gestão, remoção de textos/scores/placeholders redundantes, edição da vaga dentro da folha de follow-up e progressive disclosure nos cards e formulários.',
    'v205: Onda 1 de UX/UI — mobile nativo com bottom sheets para tarefa (#taskSheet), captura rápida (#quickAddSheet) e filtros/energia/semana (#weekFilterSheet), barra flutuante do timer ativo acima da navegação inferior, header mobile com título da tela e Config no menu Mais, Fila limpa com agendamento real (moveToDay), Modo Foco com hierarquia calma e contraste corrigido nos temas claros, e desktop mais calmo (sem badge 10000, sem tempo duplicado e hover disclosure nas subtarefas).',
    'v204: corrige check-in automático ao concluir tarefas em todos os caminhos (Hoje, Modo Foco, timer ativo e Revisão) com badge de check-ins visível no card da meta; corrige edição de marcos (Enter/Esc e re-render imediato) e merge LWW de marcos/check-ins/aportes/logs em merge.js (antes o sync revertia texto editado para o original).',
    'v203: cards de tarefa mais limpos com progressive disclosure organizado (grupos Planejamento, Tempo e esforço, Organização, Meta, Classificação e sub-seção Título/descrição/cor, sem remover opções e sem chevron duplicado em Fases), associação tarefa ↔ meta com check-in automático puxando o tempo gasto real no card e no relatório Markdown, refinamento mobile (inputs 16px, alvos ≥44px, grade 2 colunas), fix K49 (foco ao usar Tab nos detalhes) e fix K18 (dados locais pré-login não se perdem no primeiro sync) + desvinculação LWW em metas.',
    'v202: CRM de follow-ups na aba Vagas — filtros rápidos com contadores (Follow-up agora, Ativas, 0 FU, 1 FU, 2 FU · Sem resposta com sub-recorte Nunca respondeu vs Pós-conversa), 2º follow-up move direto para Sem resposta sem alterar a taxa de resposta, ciclo renovável após resposta do cliente, folha desktop/bottom sheet mobile com modelos prontos e contato 1-toque, adiar rápido e sync monotônico de datas de resposta.',
    'v201: Metas completas no modo agente/API/MCP — leitura e filtros, lacunas para preencher, modelos, criação, edição de todos os campos, status/foco, marcos, aportes, hábito, check-in, vínculos, tarefa de hoje, relatório Markdown/JSON, dry-run + confirmação, auditoria e desfazer, com 11 novas ferramentas MCP.',
    'v200: exportação de relatório das metas em Markdown (.md) na aba Metas — ativas, concluídas ou todas, com submetas aninhadas, marcos, WOOP, indicador semanal, aportes, check-ins, vínculos e resumo para acompanhamento por IA.',
    'v199: Projetos refinado (título primeiro com status inline), alternador visível em Pessoas (Rede profissional / Pessoal · Amizades), Metas mobile-first com filtros recolhíveis e chevron de selects corrigido, 4 animações comemorativas não bloqueantes estilo Duolingo (tarefa, projeto, meta e level-up) com XP para projetos/metas/marcos e micro-animações temáticas nas barras de progresso de Hoje.',
    'v198: rail lateral 1-clique mais ampla e amigável (84 px, todas as 14 abas + Config visíveis, sem hover/dropdown), 9 novos ícones SVG temáticos nas 12 famílias (504 símbolos no sprite) e nova aba Metas orientada pela ciência (WOOP, marcos, indicador semanal, compras com ritmo mensal, anos 2026/2027+, clareza 0–5 e vínculos com tarefas/projetos/habilidades).',
    'v197: contador único da outbox em todos os painéis (Sincronização, Agente e Backup): pendente > 0 nunca aparece sincronizado, os três atualizam juntos ao drenar/reenviar e mostram o mesmo erro quando a confirmação falha.',
    'v196: sync único e honesto (fila sempre drenada antes de dizer sincronizado, erro visível no painel, último erro no status), versão e build na Config com changelog, VAGAS com contato sempre presente (vazio explícito), e-mail só válido com email_valid/canal e handle no contato_info/canal, documentação da API externa/MCP na Config.',
    'v195: sync com estado único e honesto e confirmação no Supabase, outbox com cópia de segurança, modo agente externo (API HTTP + MCP) com dry-run/confirm, validação de e-mail e versão na Config.',
    'v194: teto de 2 follow-ups por vaga, Sem resposta automático e export/import de follow-ups.'
  ]
};
function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
}
function isDiscordHandle(value) {
  const s = String(value || '').trim();
  if (!s) return false;
  if (/^discord:/i.test(s)) return true;
  if (/^@[A-Za-z0-9_.-]{2,32}$/.test(s)) return true;
  return /^[A-Za-z0-9_.-]{2,32}#\d{4}$/.test(s);
}
const LS_KEY = 'atelier';
const LS_BACKUP = 'atelier_backup_prev';
const SNAP_KEY = 'atelier_auto_snapshot';
const CORRUPT_KEY = 'atelier_corrupt';
const RESTORE_GUARD_KEY = 'atelier_before_restore';
const LEVEL_XP = 150;

/* --- CONSTANTES DE DOMÍNIO (dados fixos do app) --- */
const AREAS_DEFAULT = [
  {id:'Carreira', n:'Carreira', color:'#d4a84b'},
  {id:'Autoral', n:'Autoral', color:'#c2456e'},
  {id:'Negócio', n:'Negócio', color:'#4fb3a2'},
  {id:'Ponte', n:'Ponte', color:'#6f8de0'},
  {id:'Trabalho', n:'Trabalho', color:'#e08a4f'},
  {id:'Pessoal', n:'Pessoal', color:'#a08fc0'}
];
const CURRENCIES = {BRL:{sym:'R$',n:'Real'}, USD:{sym:'$',n:'Dólar'}, EUR:{sym:'€',n:'Euro'}};
const THEMES = {
  obsidian:  {n:'Obsidiana',  desc:'Dourado frio · clássico', mode:'dark', ac:'#d4a84b', bu:'#9c3355', bg:'#0e0d11', s1:'#17151c', s2:'#1f1c26', s3:'#26222f', bd:'#2c2835', chkBg:'#17151c', chkBd:'#2c2835', chkDone:'#d4a84b', chkMark:'#000'},
  vampire:   {n:'Vampiro',    desc:'Sangue',                 mode:'dark', ac:'#b8324a', bu:'#5c1228', bg:'#100609', s1:'#1a0d11', s2:'#221216', s3:'#2a181c', bd:'#33191f', chkBg:'#1a0d11', chkBd:'#33191f', chkDone:'#b8324a', chkMark:'#fff'},
  occult:    {n:'Oculto',     desc:'Violeta profundo',       mode:'dark', ac:'#a374d4', bu:'#5a2a8a', bg:'#0c0912', s1:'#15111e', s2:'#1d1828', s3:'#252032', bd:'#2e283d', chkBg:'#15111e', chkBd:'#2e283d', chkDone:'#a374d4', chkMark:'#000'},
  noir:      {n:'Noir',       desc:'Prata fria',             mode:'dark', ac:'#c5c5c9', bu:'#7a7580', bg:'#0c0c0e', s1:'#151517', s2:'#1d1d20', s3:'#26262a', bd:'#303035', chkBg:'#151517', chkBd:'#303035', chkDone:'#c5c5c9', chkMark:'#000'},
  cyanotic:  {n:'Cianótico',  desc:'Ciano gelado',           mode:'dark', ac:'#4fb3d4', bu:'#2a5a7a', bg:'#080d12', s1:'#101820', s2:'#182530', s3:'#1f303d', bd:'#263a4a', chkBg:'#101820', chkBd:'#263a4a', chkDone:'#4fb3d4', chkMark:'#000'},
  toxic:     {n:'Tóxico',     desc:'Verde ácido',            mode:'dark', ac:'#7ab876', bu:'#3a6b3a', bg:'#080f0a', s1:'#101a12', s2:'#17261a', s3:'#1e3023', bd:'#253a2b', chkBg:'#101a12', chkBd:'#253a2b', chkDone:'#7ab876', chkMark:'#000'},
  ember:     {n:'Brasa',      desc:'Laranja queimado',       mode:'dark', ac:'#e08a4f', bu:'#8b2942', bg:'#110c09', s1:'#1a1410', s2:'#231c16', s3:'#2b241d', bd:'#362d24', chkBg:'#1a1410', chkBd:'#362d24', chkDone:'#e08a4f', chkMark:'#000'},
  moonlight: {n:'Luar',       desc:'Azul pálido',            mode:'dark', ac:'#a8bedb', bu:'#5a6b8a', bg:'#0a0d12', s1:'#121820', s2:'#1a222c', s3:'#222c38', bd:'#2c3642', chkBg:'#121820', chkBd:'#2c3642', chkDone:'#a8bedb', chkMark:'#000'},
  rose:      {n:'Rosa Morta', desc:'Rosa pálido',            mode:'dark', ac:'#d4a0b8', bu:'#7a4a5e', bg:'#100c0e', s1:'#191317', s2:'#221a1e', s3:'#2a2226', bd:'#342b30', chkBg:'#191317', chkBd:'#342b30', chkDone:'#d4a0b8', chkMark:'#000'},
  abyss:     {n:'Abismo',     desc:'Azul-marinho',           mode:'dark', ac:'#7a9fd4', bu:'#4a5e8a', bg:'#080a12', s1:'#10141e', s2:'#181e2c', s3:'#1f2638', bd:'#272e42', chkBg:'#10141e', chkBd:'#272e42', chkDone:'#7a9fd4', chkMark:'#000'},
  bone:      {n:'Osso',       desc:'Bege frio',              mode:'dark', ac:'#c9b394', bu:'#7a6a55', bg:'#0e0d0b', s1:'#171613', s2:'#1f1e1a', s3:'#27261f', bd:'#31302a', chkBg:'#171613', chkBd:'#31302a', chkDone:'#c9b394', chkMark:'#000'},
  deepbone:  {n:'Osso Profundo', desc:'Bege mineral · brutal', mode:'dark', look:'brutal', ac:'#D2CCC0', bu:'#55524B', bg:'#0A0A09', s1:'#121211', s2:'#1A1A18', s3:'#242421', bd:'#34332F', chkBg:'#121211', chkBd:'#34332F', chkDone:'#D2CCC0', chkMark:'#0A0A09', tx:'#E4DED4', mu:'#9A958B', ok:'#A9B3A0', wr:'#C2AE86', er:'#C98077', onAc:'#0A0A09', radius:'2px', bevel:'6px', noise:'0.045', prHigh:'#E4DED4', prMed:'#A39E94', prLow:'#7C776F', surfaceCard:'#242421', surfacePanel:'#0E0E0D'},
  chrome:    {n:'Cromo',       desc:'Metal frio · brutal',   mode:'dark', look:'brutal', ac:'#E6E6EC', bu:'#3A3A42', bg:'#050506', s1:'#0D0D0F', s2:'#151518', s3:'#1F1F23', bd:'#35353B', chkBg:'#0D0D0F', chkBd:'#35353B', chkDone:'#E6E6EC', chkMark:'#050506', tx:'#F0F0F2', mu:'#9C9CA6', ok:'#B6C2C4', wr:'#C9BC94', er:'#C77C78', onAc:'#050506', radius:'1px', bevel:'4px', noise:'0.035', prHigh:'#F4F4F8', prMed:'#A7A7B2', prLow:'#74747E', surfaceCard:'#1F1F23', surfacePanel:'#0A0A0B'},
  'deepbone-light': {n:'Osso Profundo Claro', desc:'Bege claro · brutal', mode:'light', look:'brutal', ac:'#1B1A17', bu:'#8D887B', bg:'#DEDAD0', s1:'#D3CEC3', s2:'#E9E6DF', s3:'#F4F2EC', bd:'#A9A496', chkBg:'#D3CEC3', chkBd:'#A9A496', chkDone:'#1B1A17', chkMark:'#F2F0EA', tx:'#12110E', mu:'#4F4C44', ok:'#44503F', wr:'#5F4F26', er:'#842F27', onAc:'#F2F0EA', radius:'2px', bevel:'6px', noise:'0.05', prHigh:'#12110E', prMed:'#4A473F', prLow:'#6C675B', surfaceCard:'#F4F2EC', surfacePanel:'#D3CEC3'},
  'nordic-light': {n:'Nordic Claro', desc:'Linho, pedra e névoa', mode:'light', ac:'#4F5D64', bu:'#7C7870', bg:'#F2F0EA', s1:'#EAE6DD', s2:'#FAF9F5', s3:'#DFDAD0', bd:'#D3CDC2', chkBg:'#FAF9F5', chkBd:'#7B766C', chkDone:'#4F5D64', chkMark:'#F7F5EF', tx:'#1E1D19', mu:'#605C54', ok:'#486B58', wr:'#7A5B2E', er:'#8D4A44', onAc:'#F7F5EF', radius:'6px', radiusSm:'4px', radiusPill:'4px', surfaceCard:'#FAF9F5', surfacePanel:'#EAE6DD', fontBody:"'Atelier Nordic', system-ui, sans-serif", fontWordmark:"'Atelier Nordic', system-ui, sans-serif"},
  'nordic-dark':  {n:'Nordic Escuro', desc:'Pedra, carvão e névoa', mode:'dark', ac:'#B4C0C3', bu:'#8A857B', bg:'#181714', s1:'#201F1B', s2:'#282722', s3:'#312F2A', bd:'#3B3832', chkBg:'#201F1B', chkBd:'#6B675E', chkDone:'#B4C0C3', chkMark:'#181714', tx:'#ECE9E1', mu:'#AAA59B', ok:'#8FB8A4', wr:'#D8B47E', er:'#E59B93', onAc:'#181714', radius:'6px', radiusSm:'4px', radiusPill:'4px', surfaceCard:'#201F1B', surfacePanel:'#282722', fontBody:"'Atelier Nordic', system-ui, sans-serif", fontWordmark:"'Atelier Nordic', system-ui, sans-serif"},
  'herbario-light': {n:'Herbário Claro', desc:'Jardim encantado · verde e orquídea', mode:'light', ac:'#246A42', bu:'#7049A9', bg:'#F1EAE3', s1:'#E8DCD5', s2:'#E3D9D1', s3:'#CDDDCA', bd:'#BDCFB9', chkBg:'#FAF6F0', chkBd:'#6B7D6E', chkDone:'#2F7F57', chkMark:'#FAF6F0', tx:'#26332A', mu:'#546056', ok:'#296A3B', wr:'#7F5505', er:'#9A413D', onAc:'#FAF6F0', radius:'14px', radiusSm:'10px', surfaceCard:'#DFEFDC', surfacePanel:'#E8DCD5', fontBody:"'Atelier Herbario', system-ui, sans-serif", fontWordmark:"'Atelier Herbario Display', Georgia, serif"},
  'herbario-dark':  {n:'Herbário Escuro', desc:'Musgo, sálvia e bronze', mode:'dark', ac:'#8BBEAA', bu:'#B499E4', bg:'#231F13', s1:'#2B281A', s2:'#343021', s3:'#3E3B2A', bd:'#4D4937', chkBg:'#231F13', chkBd:'#8D8972', chkDone:'#8BBEAA', chkMark:'#231F13', tx:'#EFE6D3', mu:'#ABA693', ok:'#88CA95', wr:'#E0B771', er:'#F4928A', onAc:'#231F13', radius:'14px', radiusSm:'10px', surfaceCard:'#2B281A', surfacePanel:'#343021', fontBody:"'Atelier Herbario', system-ui, sans-serif", fontWordmark:"'Atelier Herbario Display', Georgia, serif"},
  'neon-rain': {n:'Neon Rain', desc:'Chuva neon · cyberpunk', mode:'dark', ac:'#FF5DBF', bu:'#36D9E8', bg:'#16101F', s1:'#1B1B2B', s2:'#29243C', s3:'#342E4B', bd:'#3D3B5C', chkBg:'#1B1B2B', chkBd:'#66718F', chkDone:'#36D9E8', chkMark:'#101019', tx:'#E8E7F2', mu:'#B6B5D0', ok:'#56D1A3', wr:'#E4AC59', er:'#FD717C', onAc:'#101019', controlBd:'#66718F', fabBg:'#F02FAD', fontBody:"'Atelier Neon', system-ui, sans-serif", fontWordmark:"'Atelier Neon', system-ui, sans-serif"},
  'gothic-classic': {n:'Gótico Clássico', desc:'Catedral · pedra e vitral', mode:'dark', ac:'#C69E61', bu:'#93A9C6', bg:'#111316', s1:'#1C2024', s2:'#292D31', s3:'#373A3D', bd:'#55504A', chkBg:'#1C2024', chkBd:'#75716A', chkDone:'#7F263B', chkMark:'#F3EBDA', tx:'#EDE6D6', mu:'#A8A49C', ok:'#68B88F', wr:'#DCAF61', er:'#FA807F', onAc:'#111316', controlBd:'#75716A', fabBg:'#7F263B', radius:'10px', radiusSm:'6px', fontWordmark:"'Grenze Gotisch Wordmark','Grenze Gotisch',serif", prHigh:'#C69E61', prMed:'#C69E61', prLow:'#C69E61', progressGradient:'linear-gradient(90deg,#DF5763 0%,#86AFF6 10%,#E1C56E 20%,#82BC72 30%,#F4A0C9 40%,#79D4CB 50%,#E3814A 60%,#CB9CEB 70%,#DAAC53 80%,#DF5763 90%,#DF5763 100%)'}
};

/* --- FAMÍLIAS DE ESTILO (onboarding e documentação) ---
   Agrupamento editorial dos 20 temas em 8 famílias. A ordem das chaves é a
   ordem dos cards do onboarding e o primeiro id de cada família é a entrada.
   Não confundir com a chave `family` (data-family), que liga o CSS de direção
   de arte de Nordic, Herbário, Neon e Gótico. Ver docs/_refs/design/TEMAS.md §4. */
const THEME_FAMILIES = {
  'Minimalista': ['nordic-light', 'nordic-dark'],
  'Clássico': ['obsidian', 'bone'],
  'Gótico': ['gothic-classic', 'vampire', 'occult'],
  'Fantasia': ['herbario-light', 'herbario-dark', 'moonlight', 'ember'],
  'Romântico': ['rose'],
  'Noturno': ['noir', 'abyss'],
  'Cyberpunk': ['neon-rain', 'cyanotic', 'toxic'],
  'Brutal': ['deepbone', 'chrome', 'deepbone-light']
};

/* --- MOTIVOS (O1) ---
   Marca d'água ambiente do tema: um símbolo `m-*` do sprite, só geometria e
   `currentColor`. Base por família editorial e exceções onde a identidade
   pede desenho próprio; Brutal não tem motivo (a identidade é o anel grosso).
   O motivo é ambiente, não informação: não repete dado da tela. */
const MOTIF_BY_FAMILY = {
  'Minimalista': 'dial',
  'Clássico': 'compass',
  'Gótico': 'rosace',
  'Fantasia': 'wreath',
  'Romântico': 'petals',
  'Noturno': 'rule',
  'Cyberpunk': 'hud',
  'Brutal': 'grid'
};
const MOTIF_BY_THEME = {
  vampire: 'lattice', occult: 'sigil', moonlight: 'phases', ember: 'embers',
  abyss: 'constellation', cyanotic: 'radar', toxic: 'reticle'
};
/* O4/O5 — forma do nó do Orbit. Base = `dotShape` do tema; seis temas trocam
   por um desenho próprio (hexágono, estrela 4/5 pontas, crescente, chanfrado
   e planeta). Brasa usa estrela de 5 pontas para não repetir o Abismo. */
const ORBIT_NODE_BY_THEME = {
  'gothic-classic': 'hex', abyss: 'star4', ember: 'star5', moonlight: 'crescent',
  'neon-rain': 'chamfer', occult: 'planet'
};
/* Ticks da régua do Foco (r=100 → C≈628,32 → 60 marcas por período 10,47).
   Só onde a régua combina; nos demais o trilho continua sólido. */
const FOCUS_TICKS = {
  'nordic-light': '1 9.47', 'nordic-dark': '1 9.47',
  'neon-rain': '14 6.94', occult: '2 8.47', cyanotic: '6 14.94'
};
/* Declarados em O1, usados em O3 (Histórico) e O4 (Orbit). */
const ORBIT_DASH = { vampire: '8 4', occult: '4 4', moonlight: '1 5' };
const HIST_RAIL = {
  'Clássico': 'color-mix(in srgb, var(--ac) 30%, var(--bd))',
  'Gótico': 'color-mix(in srgb, var(--ac) 40%, var(--bd))',
  'Fantasia': 'color-mix(in srgb, var(--ac) 26%, var(--bd))',
  'Romântico': 'color-mix(in srgb, var(--ac) 26%, var(--bd))',
  'Cyberpunk': 'color-mix(in srgb, var(--ac) 40%, transparent)',
  'Brutal': 'var(--tx)'
};

/* --- IDENTIDADE VISUAL (Fase Identidade v2) ---
   Tokens de arte e padrão visual por tema.
   bgPattern / bgPatternSize / bgPatternOpacity: padrão de fundo via CSS.
   dotShape: 'circle' | 'square' | 'diamond' | 'ring' | 'ticks' | 'pips'
   chkShape: 'square' | 'circle' | 'hex' | 'chamfer'
   progressType: 'solid' | 'metal' | 'liquid' | 'glow'
   logoEffect: 'none' | 'metal' | 'glow' | 'serif'
   topOrnament: caractere decorativo (string) ou vazio
   isGlass: boolean — glassmorphism nos menus/popovers */
const THEME_IDENTITY = {
  obsidian:  { dotShape:'circle',  chkShape:'square',  progressType:'solid',  logoEffect:'none',   topOrnament:'',   isGlass:false, iconSet:'soft',    icoStroke:'1.5',  icoCap:'round',  icoJoin:'round' },
  vampire:   { bgPattern:"radial-gradient(ellipse at 20% 30%, rgba(184,50,74,0.08) 0%, transparent 60%), radial-gradient(ellipse at 80% 70%, rgba(92,18,40,0.06) 0%, transparent 50%)", bgPatternSize:'100% 100%', bgPatternOpacity:1, dotShape:'diamond', chkShape:'square',  progressType:'solid',  logoEffect:'serif',  topOrnament:'✦',  isGlass:false, iconSet:'gothic',  icoStroke:'1.25', icoCap:'butt',   icoJoin:'miter' },
  occult:    { bgPattern:"repeating-linear-gradient(45deg, rgba(163,116,212,0.04) 0px, rgba(163,116,212,0.04) 1px, transparent 1px, transparent 12px), repeating-linear-gradient(-45deg, rgba(163,116,212,0.03) 0px, rgba(163,116,212,0.03) 1px, transparent 1px, transparent 12px)", bgPatternSize:'24px 24px', bgPatternOpacity:1, dotShape:'diamond', chkShape:'hex',     progressType:'glow',   logoEffect:'glow',   topOrnament:'◆',  isGlass:false, iconSet:'occult',  icoStroke:'1.25', icoCap:'round',  icoJoin:'miter', icoGlow:'drop-shadow(0 0 3px color-mix(in srgb, currentColor 55%, transparent))' },
  noir:      { bgPattern:"repeating-linear-gradient(0deg, rgba(197,197,201,0.03) 0px, rgba(197,197,201,0.03) 1px, transparent 1px, transparent 4px)", bgPatternSize:'100% 4px', bgPatternOpacity:1, dotShape:'square',  chkShape:'square',  progressType:'solid',  logoEffect:'none',   topOrnament:'',   isGlass:false, iconSet:'ink',     icoStroke:'1.5',  icoCap:'square', icoJoin:'miter' },
  cyanotic:  { bgPattern:"linear-gradient(rgba(79,179,212,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(79,179,212,0.05) 1px, transparent 1px)", bgPatternSize:'30px 30px', bgPatternOpacity:1, dotShape:'ring',    chkShape:'square',  progressType:'glow',   logoEffect:'glow',   topOrnament:'',   isGlass:true, iconSet:'tech',    icoStroke:'1.5',  icoCap:'round',  icoJoin:'miter', icoGlow:'drop-shadow(0 0 3px color-mix(in srgb, var(--ac) 60%, transparent))' },
  toxic:     { bgPattern:"repeating-linear-gradient(-45deg, rgba(122,184,118,0.05) 0px, rgba(122,184,118,0.05) 1px, transparent 1px, transparent 8px)", bgPatternSize:'12px 12px', bgPatternOpacity:1, dotShape:'square',  chkShape:'square',  progressType:'liquid', logoEffect:'none',   topOrnament:'',   isGlass:false, iconSet:'block',   icoStroke:'2',    icoCap:'square', icoJoin:'miter' },
  ember:     { bgPattern:"radial-gradient(ellipse at 50% 80%, rgba(224,138,79,0.07) 0%, transparent 60%)", bgPatternSize:'100% 100%', bgPatternOpacity:1, dotShape:'circle',  chkShape:'circle',  progressType:'metal',  logoEffect:'metal',  topOrnament:'',   isGlass:false, iconSet:'forge',   icoStroke:'1.75', icoCap:'round',  icoJoin:'round', icoGlow:'drop-shadow(0 0 3px color-mix(in srgb, var(--ac) 60%, transparent))' },
  moonlight: { bgPattern:"radial-gradient(ellipse at 30% 20%, rgba(168,190,219,0.05) 0%, transparent 55%), radial-gradient(ellipse at 70% 80%, rgba(90,107,138,0.04) 0%, transparent 45%)", bgPatternSize:'100% 100%', bgPatternOpacity:1, dotShape:'circle',  chkShape:'circle',  progressType:'solid',  logoEffect:'none',   topOrnament:'',   isGlass:true, iconSet:'lunar',   icoStroke:'1.25', icoCap:'round',  icoJoin:'round' },
  rose:      { dotShape:'circle',  chkShape:'circle',  progressType:'solid',  logoEffect:'serif',  topOrnament:'❦',  isGlass:false, iconSet:'petal',   icoStroke:'1.25', icoCap:'round',  icoJoin:'round' },
  abyss:     { bgPattern:"radial-gradient(1px 1px at 20% 30%, rgba(122,159,212,0.6) 0%, transparent 100%), radial-gradient(1px 1px at 60% 70%, rgba(122,159,212,0.5) 0%, transparent 100%), radial-gradient(1px 1px at 80% 15%, rgba(255,255,255,0.4) 0%, transparent 100%), radial-gradient(1px 1px at 10% 80%, rgba(122,159,212,0.45) 0%, transparent 100%), radial-gradient(1px 1px at 45% 55%, rgba(255,255,255,0.35) 0%, transparent 100%), radial-gradient(1px 1px at 90% 40%, rgba(122,159,212,0.5) 0%, transparent 100%)", bgPatternSize:'200px 200px', bgPatternOpacity:1, dotShape:'circle', chkShape:'circle', progressType:'glow', logoEffect:'none', topOrnament:'•', isGlass:false, iconSet:'abyss',   icoStroke:'1.5',  icoCap:'round',  icoJoin:'round' },
  bone:      { bgPattern:"repeating-linear-gradient(0deg, rgba(201,179,148,0.03) 0px, rgba(201,179,148,0.03) 1px, transparent 1px, transparent 18px)", bgPatternSize:'100% 18px', bgPatternOpacity:1, dotShape:'circle',  chkShape:'square',  progressType:'solid',  logoEffect:'serif',  topOrnament:'',   isGlass:false, iconSet:'ink',     icoStroke:'1.5',  icoCap:'butt',   icoJoin:'round' },
  deepbone:  { dotShape:'square',  chkShape:'square',  progressType:'solid',  logoEffect:'none',   topOrnament:'',   isGlass:false, iconSet:'block',   icoStroke:'2',    icoCap:'square', icoJoin:'miter' },
  chrome:    { dotShape:'square',  chkShape:'square',  progressType:'metal',  logoEffect:'metal',  topOrnament:'',   isGlass:true, iconSet:'block',   icoStroke:'2',    icoCap:'square', icoJoin:'miter' },
  'deepbone-light': { dotShape:'square', chkShape:'square', progressType:'solid', logoEffect:'none', topOrnament:'', isGlass:false, iconSet:'block',   icoStroke:'2',    icoCap:'square', icoJoin:'miter' },
  'nordic-light': { dotShape:'ticks', chkShape:'square', progressType:'solid', logoEffect:'none', topOrnament:'', isGlass:false, iconSet:'soft', icoStroke:'1.5', icoCap:'round', icoJoin:'round', family:'nordic', paletteUse:'marker' },
  'nordic-dark':  { dotShape:'ticks', chkShape:'square', progressType:'solid', logoEffect:'none', topOrnament:'', isGlass:false, iconSet:'soft', icoStroke:'1.5', icoCap:'round', icoJoin:'round', family:'nordic', paletteUse:'marker' },
  'herbario-light': { dotShape:'circle', chkShape:'circle', progressType:'iris', logoEffect:'none', topOrnament:'', isGlass:false, iconSet:'herbal', icoStroke:'1.5', icoCap:'round', icoJoin:'round', family:'herbario', paletteUse:'marker' },
  'herbario-dark':  { dotShape:'circle', chkShape:'circle', progressType:'bronze', logoEffect:'none', topOrnament:'', isGlass:false, iconSet:'herbal', icoStroke:'1.5', icoCap:'round', icoJoin:'round', family:'herbario', paletteUse:'text' },
  'neon-rain':      { dotShape:'pips', chkShape:'chamfer', progressType:'neon',  logoEffect:'none', topOrnament:'', isGlass:false, family:'neon', paletteUse:'text', iconSet:'tech', icoStroke:'1.5', icoCap:'round', icoJoin:'miter' },
  'gothic-classic': { dotShape:'diamond', chkShape:'hex', progressType:'vitral', logoEffect:'serif', topOrnament:'', isGlass:false, family:'cathedral', paletteUse:'text', iconSet:'cathedral', icoStroke:'1.5', icoCap:'round', icoJoin:'miter' }
};

/* --- DIREÇÃO DE ARTE POR TEMA ---
   Tokens opcionais que dão personalidade sem tocar nas cores base.
   Mantidos num mapa separado para não poluir as 14 linhas de paleta;
   o merge abaixo garante que as chaves existam em THEMES. */
const THEME_ART = {
  obsidian: {cardShadow: 'inset 0 1px 0 rgba(255,255,255,0.03)'},
  vampire: {titleTransform: 'uppercase', titleSpacing: '1.5px', cardShadow: '0 4px 12px rgba(0,0,0,0.6)', borderStyle: 'double'},
  occult: {titleTransform: 'uppercase', titleSpacing: '2px', borderStyle: 'dashed'},
  noir: {titleTransform: 'uppercase', titleSpacing: '2px', cardShadow: '0 2px 0 rgba(255,255,255,0.1)'},
  cyanotic: {titleTransform: 'uppercase', titleSpacing: '1.5px', accentGlow: '0 0 8px color-mix(in srgb, var(--ac) 50%, transparent)'},
  toxic: {titleTransform: 'uppercase', fontDisplay: 'var(--font-mono)'},
  ember: {accentGlow: '0 0 10px color-mix(in srgb, var(--ac) 40%, transparent)', cardShadow: 'inset 0 -2px 5px rgba(0,0,0,0.5)'},
  moonlight: {cardShadow: '0 4px 20px rgba(0,0,0,0.15)', fontStyle: 'italic'},
  rose: {fontStyle: 'italic'},
  abyss: {cardShadow: 'inset 0 0 20px rgba(0,0,0,0.4)'},
  bone: {titleSpacing: '1px', cardShadow: 'inset 0 0 0 1px rgba(255,255,255,0.05)'},
  deepbone: {},
  chrome: {},
  'deepbone-light': {},
  'herbario-light': {
    surfaceSummary: '#FAF6F0',
    controlBd: '#6B7D6E',
    detail: '#AA4298',
    bronze: '#98713D',
    progressGradient: 'linear-gradient(90deg,#654DB6 0%,#8E3EAE 33%,#C546A2 66%,#C84983 100%)'
  },
  'herbario-dark': {
    controlBd: '#8D8972',
    detail: '#D98DC9',
    bronze: '#B9874F'
  },
  'neon-rain': {
    prHigh: '#F02FAD',
    prMed: '#AF84FF',
    prLow: '#36D9E8',
    progressGradient: 'linear-gradient(90deg,#36D9E8,#9A7DE3,#F02FAD)',
    bgPattern: "radial-gradient(ellipse at 18% 88%, rgba(255,93,191,0.10) 0%, transparent 55%), radial-gradient(ellipse at 82% 12%, rgba(54,217,232,0.08) 0%, transparent 50%), repeating-linear-gradient(115deg, rgba(232,231,242,0.045) 0px, rgba(232,231,242,0.045) 1px, transparent 1px, transparent 17px), radial-gradient(circle at 12% 36%, rgba(255,93,191,0.08) 0 2px, transparent 2.5px), radial-gradient(circle at 76% 64%, rgba(54,217,232,0.07) 0 2px, transparent 2.5px)",
    bgPatternSize: '100% 100%, 100% 100%, 18px 18px, 100% 100%, 100% 100%',
    bgPatternOpacity: 1,
    noise: 0.04
  }
};
// v102 (Etapa 2): paleta de 9 papéis por tema (ordem fixa: vermelho, laranja,
// amarelo, verde, ciano, azul, violeta, rosa, neutro). Verificada >=4.5:1 contra
// bg/s1/s2/s3. Fonte: theme-palettes.js (fora do app) + DESIGN-SYSTEM §3.
const PALETTE_ROLES = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'violet', 'pink', 'neutral'];
const THEME_PALETTES = {
  obsidian: ['#f0815f','#f5ac5e','#e2cf6f','#83c171','#7adbd2','#55a6e2','#cb99ed','#fea4d0','#9c9a96'],
  vampire: ['#e37770','#f09e69','#dec26b','#7db76c','#74ceda','#6d95da','#c091df','#f19dc6','#969191'],
  occult: ['#ed7f81','#faa772','#e8cc74','#66c58f','#7ed8e3','#769ee4','#c09ef0','#eea9e6','#979599'],
  noir: ['#c98988','#e4b497','#d6d9a8','#79ab8c','#aedfe2','#7e9dc2','#a99bca','#e9bfe0','#989b9e'],
  cyanotic: ['#fe7d81','#feb34d','#dbdd4e','#2cd486','#4ce6f0','#32adfe','#baa8ff','#fea8f4','#9da2a4'],
  toxic: ['#fb784f','#f9ab3e','#d3d660','#65c774','#65ded4','#40a7ee','#b5a0fe','#fea3d0','#9ea19e'],
  ember: ['#f47855','#fca353','#eac85a','#7ac066','#69dad1','#6b9aed','#cb92f0','#ff9dce','#9e9a97'],
  moonlight: ['#d58989','#f5bb97','#d7d99e','#7ab692','#a6e0e8','#7ba2cd','#afa4dd','#f3c2ec','#9c9fa3'],
  rose: ['#d38383','#f4b791','#e7d397','#87b17c','#a3e1e9','#7d9acc','#bc9bd3','#fbc0e3','#9d989a'],
  abyss: ['#ed7f81','#faa772','#d2d47c','#66c58f','#7ed8e3','#6ca2e3','#b4a2f6','#eea9e6','#999b9f'],
  bone: ['#d18972','#edbb8c','#e4d499','#89b07e','#a6e2dc','#6fa0c7','#bb9bd2','#fdc0dc','#9d9a97'],
  deepbone: ['#bf8978','#dcb895','#ded5a9','#8aa781','#b3dfda','#769ab7','#b199c2','#ecbfd4','#979692'],
  chrome: ['#b48584','#e2bea8','#d6d8b4','#8aad97','#b9dcdf','#7c93ad','#aea4c6','#e9c9e1','#8f9195'],
  'deepbone-light': ['#78321b','#693e03','#473d03','#29511c','#004d49','#104b72','#5c3b70','#662f4c','#4a4945'],
  'nordic-light': ['#A66A57','#9A7548','#857848','#647D68','#4F777A','#5A7182','#756C85','#8A6872','#7A766D'],
  'nordic-dark':  ['#CFA08E','#D8BB91','#C9C098','#94B29C','#93C0C0','#9DB4C4','#B7AAC5','#D4AEB8','#B2ADA3'],
  'herbario-light': ['#B55F44','#9B6923','#707124','#448551','#2F7E78','#3E7DAC','#844AC7','#AC3A8E','#757975'],
  'herbario-dark':  ['#FA9B7D','#EAB26D','#D1D485','#7EC289','#89D8D1','#76B9EC','#B8A9F5','#F6A9CE','#B0B4B1'],
  'neon-rain':      ['#FF7E82','#FEAA74','#F4CD4F','#7AC863','#5DE0EF','#75A7FF','#D396FF','#FEA5E7','#A9A6A9'],
  'gothic-classic': ['#FC8D80','#F3A16B','#E1C56E','#82BC72','#79D4CB','#86AFF6','#CB9CEB','#F4A0C9','#B3AEAD']
};
Object.keys(THEME_ART).forEach(id => { if (THEMES[id]) Object.assign(THEMES[id], THEME_ART[id]); });
Object.keys(THEME_IDENTITY).forEach(id => { if (THEMES[id]) Object.assign(THEMES[id], THEME_IDENTITY[id]); });
Object.keys(THEME_PALETTES).forEach(id => { if (THEMES[id]) THEMES[id].palette = THEME_PALETTES[id]; });
// O1 — motivo e tokens de forma: a família dá a base, o tema sobrescreve.
Object.keys(THEME_FAMILIES).forEach(family => {
  THEME_FAMILIES[family].forEach(id => {
    if (!THEMES[id]) return;
    THEMES[id].motif = MOTIF_BY_THEME[id] || MOTIF_BY_FAMILY[family];
    THEMES[id].focusCap = THEMES[id].icoCap || 'round';
    THEMES[id].orbitNode = ORBIT_NODE_BY_THEME[id] || THEMES[id].dotShape || 'circle';
    if (FOCUS_TICKS[id]) THEMES[id].focusTicks = FOCUS_TICKS[id];
    if (ORBIT_DASH[id]) THEMES[id].orbitDash = ORBIT_DASH[id];
    if (HIST_RAIL[family]) THEMES[id].histRail = HIST_RAIL[family];
  });
});
const PR = ['Alta','Média','Baixa'];
const PRC = ['var(--pr-high, #e0626a)','var(--pr-med, #e0a33b)','var(--pr-low, #6f8de0)'];
const DAYS = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
const DAYS_FULL = ['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'];
const DEF_SKILLS = [
  {n:'Edição de vídeo',color:'#6f8de0'},{n:'Ilustração',color:'#c2456e'},
  {n:'Animação 2D',color:'#e08a4f'},{n:'Animação 3D',color:'#a08fc0'},
  {n:'Motion design',color:'#4fb3a2'},{n:'Storytelling',color:'#d4a84b'},
  {n:'Prospecção',color:'#9c3355'},{n:'Networking',color:'#e0626a'},
  {n:'Portfólio',color:'#4fb3a2'},{n:'Gestão profissional',color:'#9a94a3'}
];
const COLOR_PALETTE = [
  {n:'Sangue',c:'#8b2942'},{n:'Ouro',c:'#d4a84b'},{n:'Brasa',c:'#c9764a'},
  {n:'Ameixa',c:'#6b3a5e'},{n:'Névoa',c:'#b8a9c4'},{n:'Bruma',c:'#8fa5b8'},
  {n:'Musgo',c:'#6a8560'},{n:'Areia',c:'#c9b394'},{n:'Fumaça',c:'#7a7580'},
  {n:'Vinho',c:'#5c1e2a'},{n:'Abismo',c:'#3d2f4d'},{n:'Cinza',c:'#4a4652'}
];
const TASK_TYPES = [
  {id:'criativa',n:'Criativa',icon:'✧',energy:'high'},
  {id:'profunda',n:'Foco profundo',icon:'◈',energy:'high'},
  {id:'admin',n:'Administrativa',icon:'▦',energy:'low'},
  {id:'comunicacao',n:'Comunicação',icon:'✉',energy:'med'},
  {id:'aprendizado',n:'Aprendizado',icon:'✦',energy:'med'},
  {id:'manutencao',n:'Manutenção',icon:'↻',energy:'low'}
];
const ENERGY_LEVELS = [{id:'low',n:'Baixa',icon:'☾'},{id:'med',n:'Média',icon:'◐'},{id:'high',n:'Alta',icon:'☀'}];
const CAT_PRO = ['Prospect','Cliente','Mentor','Colega','Parceiro','Indicação','Estúdio','Empresa'];
const CAT_PERSONAL = ['Amigo próximo','Date','Amigo casual','Conhecido'];
const CADENCE_DEFAULT = {'pro':30,'Amigo próximo':7,'Date':5,'Amigo casual':21,'Conhecido':45};
const POMODORO_OPTIONS = [5,15,25,45,50,60];
const BILLING_TYPES = [['none','—'],['fixed','Fixo (projeto)'],['hourly','Por hora'],['minute','Por minuto']];
const JOB_STAGES = [
  {id:'prospect',n:'Prospecto',color:'#9a94a3',cadence:2},
  {id:'applied',n:'Aplicado',color:'#8fa5b8',cadence:7},
  {id:'screening',n:'Triagem',color:'#d4a84b',cadence:3},
  {id:'interview',n:'Entrevista',color:'#c9764a',cadence:2},
  {id:'challenge',n:'Teste',color:'#9d6bb5',cadence:5},
  {id:'offer',n:'Oferta',color:'#4fb3a2',cadence:2},
  {id:'negotiation',n:'Negociação',color:'#4fb3a2',cadence:1},
  {id:'accepted',n:'Aceito',color:'#6a8560',cadence:0,terminal:true},
  {id:'rejected',n:'Rejeitado',color:'#7a7580',cadence:0,terminal:true},
  {id:'ghosted',n:'Sem resposta',color:'#7a7580',cadence:0,terminal:true},
  {id:'withdrawn',n:'Desisti',color:'#7a7580',cadence:0,terminal:true}
];
const JOB_STAGE_PROB = {prospect:0.05,applied:0.10,screening:0.20,interview:0.35,challenge:0.50,offer:0.75,negotiation:0.90,accepted:1.00};
const JOB_SUBAREAS = ['long form','shorts','documentary','motion','commercial','music video','series','feature','outro'];
const JOB_PLATFORMS = ['LinkedIn','Gupy','Indeed','Catho','Trabalha Brasil','Discord','Twitter/X','Instagram','Website','E-mail','Indicação','Outro'];
const JOB_TERMINAL = ['accepted','rejected','ghosted','withdrawn'];
const JOB_FOLLOWUP_MAX = 2; // v194 — teto de follow-ups por vaga (igual à regra do funil: 2 e para)
const JOB_RESPONSE_STAGES = ['screening','interview','challenge','offer','negotiation','accepted','rejected'];
const JOB_CONVERSATION_STAGES = ['screening','interview','challenge','offer','negotiation','accepted'];
const JOB_FOLLOWUP_TEMPLATES = [
  {id:'fu1', label:'1º toque', body:'Oi, {{nome}}! Passando rapidinho para saber se você chegou a ver minha mensagem sobre a vaga de {{vaga}} na {{cliente}}. Continuo bem interessado e à disposição se precisar de mais alguma referência.'},
  {id:'fu2', label:'2º toque', body:'Oi, {{nome}}! Como não tive retorno, imagino que a vaga de {{vaga}} na {{cliente}} possa estar em pausa ou já preenchida, tudo bem por aqui. Caso reabram mais pra frente, fico à disposição. Abraço!'},
  {id:'nego', label:'Pós-conversa', body:'Oi, {{nome}}! Retomando nossa conversa sobre {{vaga}} na {{cliente}}. Ficou alguma dúvida ou ponto em aberto da minha parte para avançarmos?'}
];
const INTERACTION_TYPES = [{id:'msg',n:'Mensagem',icon:'💬'},{id:'call',n:'Ligação',icon:'☎'},{id:'email',n:'E-mail',icon:'✉'},{id:'meet',n:'Encontro',icon:'☕'},{id:'other',n:'Outro',icon:'·'}];
const SNOOZE_REASONS = [{id:'not-a-good-moment',n:'Não é um bom momento',days:7},{id:'waiting-on-them',n:'Aguardando eles',days:10},{id:'personal',n:'Questão pessoal',days:14},{id:'other',n:'Outro',days:30}];
const SECTION_META = {
  commitment: {n:'Compromissos', icon:'📍', color:'#e0a33b'},
  work:       {n:'Trabalho',     icon:'▦',  color:'#d4a84b'},
  personal:   {n:'Pessoal',      icon:'☾',  color:'#a08fc0'}
};
const SECTION_ORDER = ['commitment','work','personal'];
/* --- METAS CIENTÍFICAS (v198) --- */
const GOAL_KINDS = [
  {id:'milestone', n:'Marco / Projeto', short:'Marco',    icon:'flag',    desc:'Etapas claras até concluir a entrega'},
  {id:'purchase',  n:'Compra',          short:'Compra',   icon:'wallet',  desc:'Valor alvo, aportes e ritmo mensal'},
  {id:'numeric',   n:'Numérica',        short:'Número',   icon:'chart',   desc:'Meta mensurável com unidade própria'},
  {id:'habit',     n:'Hábito semanal',  short:'Hábito',   icon:'repeat',  desc:'Frequência semanal com consistência'},
  {id:'learning',  n:'Estudo / Skill',  short:'Estudo',   icon:'sparkle', desc:'Marcos de domínio ligados a habilidade'}
];
const GOAL_HORIZONS = [
  {id:'sprint',  n:'Curto prazo (≤30d)', short:'≤30d',     order:0},
  {id:'quarter', n:'Ciclo (90 dias)',    short:'90 dias',  order:1},
  {id:'year',    n:'Anual',              short:'Anual',    order:2},
  {id:'multi',   n:'Longo prazo',        short:'2+ anos',  order:3}
];
const GOAL_CONFIDENCE = [
  {id:'on_track', n:'No trilho', color:'var(--ok)'},
  {id:'risk',     n:'Atenção',   color:'var(--wr)'},
  {id:'off',      n:'Travada',   color:'var(--er)'}
];

/* --- UTILITÁRIOS GERAIS (atalhos muito usados) --- */
const $ = s => document.querySelector(s);
const uid = () => {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    }
  } catch (e) {}
  return Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 10);
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
function isIsoDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const y = +s.slice(0,4), m = +s.slice(5,7), d = +s.slice(8,10);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}
const todayI = () => (new Date().getDay()+6)%7;
const dv = v => (v === '' || v == null) ? null : +v;
const num = v => {const n = Number(v); return isFinite(n) ? n : 0;};
const fmtMin = m => {m = Math.round(m || 0); if (m < 60) return m + 'min'; const h = Math.floor(m/60), mm = m%60; return h + 'h' + (mm ? String(mm).padStart(2,'0') : '');};
const fmtClock = sec => {sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec/3600), m = Math.floor((sec%3600)/60), s = sec%60; return (h ? h+':' : '') + String(m).padStart(2,'0') + ':' + String(s).padStart(2,'0');};
const fmtDate = d => d ? d.slice(5).split('-').reverse().join('/') : '';
const fmtBRL = n => 'R$ ' + Math.round(n || 0).toLocaleString('pt-BR');
const fmtUSD = n => '$ ' + (n || 0).toFixed(2).replace('.', ',');
const daysBetween = (a,b) => Math.round((new Date(b)-new Date(a))/86400000);
const initials = n => {if (!n) return '?'; const parts = n.trim().split(/\s+/); if (parts.length === 1) return parts[0].slice(0,2).toUpperCase(); return (parts[0][0] + parts[parts.length-1][0]).toUpperCase();};
function weekStart(d = new Date()) {const wd = (d.getDay() + 6) % 7; const monday = new Date(d); monday.setDate(monday.getDate() - wd); monday.setHours(0,0,0,0); return monday;}

/* --- ETAPA 1: DATA REAL (scheduled_date) + PRAZO pt-BR ---
   `scheduled_date` (YYYY-MM-DD) é a fonte nova; `day` (0=Seg..6=Dom) segue
   espelhado por retrocompatibilidade (clientes antigos, ordenação, sync).
   Migração é aditiva e idempotente: nunca apaga `day` nem IDs. */
function parseIsoLocal(s) {
  if (!isIsoDate(s)) return null;
  return new Date(+s.slice(0,4), +s.slice(5,7) - 1, +s.slice(8,10));
}
function isoWeekdayOf(d) {return (d.getDay() + 6) % 7;}
function addDaysIso(isoStr, n) {
  const d = parseIsoLocal(isoStr); if (!d) return '';
  d.setDate(d.getDate() + (+n || 0)); return iso(d);
}
function isoForWeekday(dayIdx, refDate) {
  const ref = refDate instanceof Date ? refDate : new Date();
  const monday = weekStart(ref);
  monday.setDate(monday.getDate() + ((+dayIdx || 0) % 7));
  return iso(monday);
}
function fmtPtBrDate(isoStr) {
  if (!isIsoDate(isoStr)) return '';
  return isoStr.slice(8,10) + '/' + isoStr.slice(5,7) + '/' + isoStr.slice(0,4);
}
function parsePtBrDate(str) {
  if (str == null) return '';
  const s = String(str).trim();
  if (!s) return '';
  if (isIsoDate(s)) return s;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return '';
  const cand = m[3] + '-' + String(m[2]).padStart(2,'0') + '-' + String(m[1]).padStart(2,'0');
  return isIsoDate(cand) ? cand : '';
}
function maskPtBrDateInput(value) {
  const digits = String(value == null ? '' : value).replace(/\D/g, '').slice(0, 8);
  let out = digits.slice(0, 2);
  if (digits.length > 2) out += '/' + digits.slice(2, 4);
  if (digits.length > 4) out += '/' + digits.slice(4, 8);
  return out;
}
function taskDate(t, refDate) {
  if (!t) return '';
  /* Data real manda QUANDO está consistente com `day` (todos os caminhos
     novos mantêm os dois em sincronia). Divergência só nasce de atribuição
     crua antiga a `day` (ex.: código legado/testes) — aí `day` é a intenção
     mais recente e a data é rederivada dele abaixo. */
  if (isIsoDate(t.scheduled_date) && (t.day == null || t.day === '' || +t.day === isoWeekdayOf(parseIsoLocal(t.scheduled_date)))) return t.scheduled_date;
  if (t.day == null || t.day === '') return '';
  if (t.done && t.doneAt) { const d = new Date(t.doneAt); if (!isNaN(d.getTime())) return iso(d); }
  return isoForWeekday(+t.day, refDate instanceof Date ? refDate : undefined);
}
function setTaskDate(t, isoStr) {
  if (!t) return t;
  if (isoStr && isIsoDate(isoStr)) { t.scheduled_date = isoStr; t.day = isoWeekdayOf(parseIsoLocal(isoStr)); }
  else { t.scheduled_date = ''; t.day = null; }
  return t;
}
function viewRefDate() {
  const d = new Date();
  const off = (typeof weekOffset === 'number' && isFinite(weekOffset)) ? weekOffset : 0;
  if (off) d.setDate(d.getDate() + off * 7);
  return d;
}

/* --- HELPERS DE "VIVO" / ÁREAS / MOEDA --- */
function alive(arr) {return (arr || []).filter(x => !x.deletedAt);}
function touch(obj) {if (obj) obj.updatedAt = Date.now();}
function getAreas() {return (S.areas || []).filter(a => !a.archived).sort((a,b) => (a.order||0)-(b.order||0));}
function getAllAreas() {return (S.areas || []).slice().sort((a,b) => (a.order||0)-(b.order||0));}
function areaColor(name) {const a = (S.areas || []).find(x => x.id === name || x.n === name); return a ? themeColor(a.color) : '#888';}
// v102: cor de exibição pela paleta do tema. Toggle desligado (ou cor não-hex,
// ex. var(--pr-*)) → devolve a cor original. Cache por tema+hex para o render.
const _tcCache = {};
function _hexRgb(h) {if (typeof h !== 'string' || h[0] !== '#') return null; let s = h.slice(1); if (s.length === 3) s = s.split('').map(c => c + c).join(''); if (!/^[0-9a-f]{6}$/i.test(s)) return null; return [parseInt(s.slice(0,2),16), parseInt(s.slice(2,4),16), parseInt(s.slice(4,6),16)];}
function themeColor(hex) {
  if (!S || !S.cfg || S.cfg.themePalette === false) return hex;
  const rgb = _hexRgb(hex); if (!rgb) return hex;
  const themeId = S.cfg.theme || 'obsidian';
  const key = themeId + '|' + hex.toLowerCase();
  if (_tcCache[key]) return _tcCache[key];
  const pal = (THEMES[themeId] || THEMES.obsidian).palette || THEME_PALETTES.obsidian;
  let best = pal[0], bd = Infinity;
  pal.forEach(function (p) {
    const q = _hexRgb(p); if (!q) return;
    const d = (rgb[0]-q[0])*(rgb[0]-q[0]) + (rgb[1]-q[1])*(rgb[1]-q[1]) + (rgb[2]-q[2])*(rgb[2]-q[2]);
    if (d < bd) {bd = d; best = p;}
  });
  _tcCache[key] = best;
  return best;
}
function areaLabel(id) {const a = (S.areas || []).find(x => x.id === id); return a ? a.n : (id || '—');}
function convertTo(amount, from, to) {
  if (!from || !to || from === to) return amount;
  const usd = S.cfg.usdRate || 5.2, eur = S.cfg.eurRate || 5.6;
  let brl = amount;
  if (from === 'USD') brl = amount * usd;
  else if (from === 'EUR') brl = amount * eur;
  if (to === 'BRL') return brl;
  if (to === 'USD') return brl / usd;
  if (to === 'EUR') return brl / eur;
  return brl;
}
function fmtMoney(amount, cur) {const s = CURRENCIES[cur]?.sym || (cur || 'R$'); return s + ' ' + Math.round(amount || 0).toLocaleString('pt-BR');}

/* --- VARIÁVEIS DE ESTADO GLOBAL --- */
let S = null;
let tab = 'week';
/* R1 — preferências de navegação: locais do aparelho, fora de `S`/sync/backup. */
let recentTabs = (function () {
  try {
    const v = JSON.parse(localStorage.getItem('atelier_recent_tabs_v1') || '[]');
    return Array.isArray(v) ? v.filter(x => typeof x === 'string').slice(0, 5) : [];
  } catch (e) { return []; }
})();
let lastTabByGroup = (function () {
  try {
    const v = JSON.parse(localStorage.getItem('atelier_last_tab_group_v1') || '{}');
    return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  } catch (e) { return {}; }
})();
function pushRecentTab(id) {
  if (!id || id === 'config') return;
  recentTabs = [id].concat(recentTabs.filter(x => x !== id)).slice(0, 5);
  try { localStorage.setItem('atelier_recent_tabs_v1', JSON.stringify(recentTabs)); } catch (e) {}
}
function rememberTabGroup(id) {
  const g = (typeof GROUP_OF_TAB !== 'undefined' && GROUP_OF_TAB[id]) || '';
  if (!g) return;
  lastTabByGroup[g] = id;
  try { localStorage.setItem('atelier_last_tab_group_v1', JSON.stringify(lastTabByGroup)); } catch (e) {}
}
let day = todayI();
/* ETAPA 1 — navegação entre semanas (estado local da tela Semana; não entra em S/sync). */
let weekOffset = 0;
let cal = new Date();
let dbDoc = null;
let dirty = false;
let saveTmr = null;
let recoveryNotice = null;
let recoveryBlocked = false;
let saveState = 'saved';
const saveStateListeners = [];
let skillsFilter = 'all';
let earningsFilter = 'month';
let historyFilter = '30d';
let reportWeekOffset = 0;
let toastTmr = null;
/* v198 — filtros e estado efêmero da aba Metas (fora de S/sync) */
let goalFilter = {year:'all', horizon:'all', kind:'all', area:'', status:'active', text:''};
let goalFiltersOpen = false;
let goalAddOpen = false;
let goalDraftKind = 'milestone';
let goalCheckInId = null;
let goalContribId = null;
let goalsReportScope = 'active';
let filterState = {text:'', type:'', area:'', proj:'', labels:[], showLabels:false};
let jobFilter = {view:'active', stage:'active', ghostSub:'all', area:'', priority:'all', platform:'', text:''};
let contactFilterState = {
  pro: {text:'', cat:'', status:'all', tags:[], sort:'score', priority:'all', fav:false},
  personal: {text:'', cat:'', status:'all', tags:[], sort:'score', priority:'all', fav:false}
};
let contactView = loadContactView();
// O5 — estado local da órbita (não entra em S, exceto os favoritos).
let orbitSelectedId = null;
let orbitDepthFilter = {pro: 0, personal: 0};
function orbitFavMeta() {
  if (!S || !S.cfg) return {};
  if (!S.cfg.orbitFavMeta || typeof S.cfg.orbitFavMeta !== 'object' || Array.isArray(S.cfg.orbitFavMeta)) {
    S.cfg.orbitFavMeta = {};
  }
  return S.cfg.orbitFavMeta;
}
function orbitFavorites() {
  if (!S || !S.cfg) return [];
  if (!Array.isArray(S.cfg.orbitFavorites)) S.cfg.orbitFavorites = [];
  return S.cfg.orbitFavorites;
}
function isOrbitFavorite(id) {
  if (!id || !S || !S.cfg) return false;
  const meta = S.cfg.orbitFavMeta;
  if (meta && typeof meta === 'object' && Object.prototype.hasOwnProperty.call(meta, id)) {
    return !!(meta[id] && meta[id].on);
  }
  return orbitFavorites().indexOf(id) >= 0;
}
function toggleOrbitFavorite(id) {
  if (!id) return false;
  const list = orbitFavorites();
  const meta = orbitFavMeta();
  const next = !isOrbitFavorite(id);
  const now = Date.now();
  const prevAt = (meta[id] && Number(meta[id].at)) || 0;
  meta[id] = {on: next, at: Math.max(now, prevAt + 1)};
  const i = list.indexOf(id);
  if (next) { if (i < 0) list.push(id); }
  else if (i >= 0) { list.splice(i, 1); }
  return next;
}
// v137 — aba única "Pessoas": o segmento decide qual tipo é exibido (não persiste).
let peopleMode = 'pro';
let lastSlot = null;
let undoStack = [];
let focusTaskId = null;
let focusTargetMin = 25;
let searchQuery = '';
let searchIndex = -1; // R5 — linha destacada na paleta de busca
let expandedTasks = new Set();
let collapsedTasks = new Set();
let expandedSubs = new Set();
let subsCollapsed = new Set();
// Mostra todas as subtarefas de um card quando ele tem mais que o limite visual.
let subsShowAll = new Set();
// Mantém aberto o grupo "+ Editar" de pills durante o re-render do formulário.
const openPillGroups = new Set();
let forcedCompact = null;
/* v191: cartão sob o ponteiro / último clicado — base do Ctrl+C hierárquico. */
let hoveredTaskId = null;
let selectedTaskId = null;
let mobileFiltersOpen = false;
let showQuickAdd = false;
let showFilters = false;
// v135 — filtros retráteis no mobile (Rede/Amizades e Vagas). Não persistem, como contactView.
// v138 — o painel é único (não por tipo): abrir em Rede e trocar para Pessoal mantém aberto.
let showContactFilters = false;
// v139 — modo discreto (tela compartilhada) e cards revelados até o próximo render.
let discreet = (function () { try { return localStorage.getItem('atelier_discreet_v1') === '1'; } catch (e) { return false; } })();
let revealedContacts = new Set();
function setDiscreet(v) {discreet = !!v; try {localStorage.setItem('atelier_discreet_v1', v ? '1' : '0');} catch (e) {} }
function loadContactView() {
  try {
    const raw = JSON.parse(localStorage.getItem('atelier_contact_view_v1') || 'null');
    if (raw && typeof raw === 'object') return {pro: raw.pro === 'orbit' ? 'orbit' : 'list', personal: raw.personal === 'orbit' ? 'orbit' : 'list'};
  } catch (e) {}
  return {pro: 'list', personal: 'list'};
}
function saveContactView() {try {localStorage.setItem('atelier_contact_view_v1', JSON.stringify(contactView));} catch (e) {}}
let showJobFilters = false;
// v136 — prévia do lote de vagas (efêmera: some ao adicionar ou recarregar).
let jobBulkPreview = null;
// v104: o recolhimento antigo foi absorvido pelos 3 modos do cabeçalho do dia.
const openEdits = new Set();

/* --- APLICAR TEMA (usa THEMES) --- */
function applyTheme() {
  if (!S) return;
  const themeId = S.cfg.theme || 'obsidian';
  const t = THEMES[themeId] || THEMES.obsidian;
  const custom = S.cfg.accentColor;
  const rootEl = document.documentElement;
  const root = rootEl.style;
  root.setProperty('--ac', custom || t.ac);
  root.setProperty('--bu', t.bu);
  root.setProperty('--bg', t.bg);
  root.setProperty('--s1', t.s1);
  root.setProperty('--s2', t.s2);
  root.setProperty('--s3', t.s3);
  root.setProperty('--bd', t.bd);
  root.setProperty('--chk-bg', t.chkBg || t.s1);
  root.setProperty('--chk-bd', t.chkBd || t.bd);
  root.setProperty('--chk-done', t.chkDone || t.ac);
  root.setProperty('--chk-mark', t.chkMark || '#000');

  // Chaves opcionais (Decisão 21). Ausentes => remove o inline e deixa o fallback do CSS.
  const optionalVars = {
    tx: '--tx', mu: '--mu', ok: '--ok', wr: '--wr', er: '--er', onAc: '--on-ac',
    radius: '--radius', radiusSm: '--radius-sm', radiusPill: '--radius-pill',
    bevel: '--bevel', noise: '--noise-opacity',
    prHigh: '--pr-high', prMed: '--pr-med', prLow: '--pr-low',
    surfaceCard: '--surface-card', surfacePanel: '--surface-panel',
    surfaceSummary: '--surface-summary',
    controlBd: '--control-bd', detail: '--detail', bronze: '--bronze',
    fabBg: '--fab-bg', progressGradient: '--progress-gradient',
    fontDisplay: '--font-display', fontMono: '--font-mono', titleTrack: '--title-track',
    fontBody: '--font-body', fontWordmark: '--font-wordmark',
    titleTransform: '--title-transform', titleSpacing: '--title-spacing',
    fontStyle: '--font-display-style', cardShadow: '--card-shadow',
    accentGlow: '--ac-glow', borderStyle: '--panel-border-style',
    // Identidade Visual Avançada (Fase Identidade v2)
    bgPattern: '--bg-pattern', bgPatternSize: '--bg-pattern-size',
    dotShape: '--dot-shape', chkShape: '--chk-shape',
    progressType: '--progress-type', logoEffect: '--logo-effect',
    topOrnament: '--top-ornament',
    // Ícones por identidade (v99)
    icoStroke: '--ico-stroke', icoCap: '--ico-cap',
    icoJoin: '--ico-join', icoGlow: '--ico-glow',
    // O1 — forma do Foco/Orbit/Histórico (docs/_refs/design/TEMAS.md §5)
    focusCap: '--focus-ring-cap', focusTicks: '--focus-ticks',
    orbitDash: '--orbit-ring-dash', histRail: '--hist-rail'
  };
  // bgPatternOpacity: número (pode ser 0, não é falsy safe); tratamento explícito
  if (t.bgPatternOpacity !== undefined && t.bgPatternOpacity !== null)
    root.setProperty('--bg-pattern-opacity', String(t.bgPatternOpacity));
  else root.removeProperty('--bg-pattern-opacity');
  // isGlass: ativa glassmorphism nos menus/popovers
  if (t.isGlass) root.setProperty('--panel-glass', '1');
  else root.removeProperty('--panel-glass');
  Object.keys(optionalVars).forEach(key => {
    const value = t[key];
    if (value !== undefined && value !== null && value !== '') root.setProperty(optionalVars[key], value);
    else root.removeProperty(optionalVars[key]);
  });

  // Eixos estruturais. Sem a chave, o atributo sai do DOM.
  if (t.look) rootEl.setAttribute('data-look', t.look);
  else rootEl.removeAttribute('data-look');
  if (t.mode) rootEl.setAttribute('data-mode', t.mode);
  else rootEl.removeAttribute('data-mode');
  if (t.mode) root.setProperty('color-scheme', t.mode);
  else root.removeProperty('color-scheme');

  // Identidade Visual Avançada — atributos data-* para seletores CSS
  if (t.dotShape) rootEl.setAttribute('data-dot-shape', t.dotShape);
  else rootEl.removeAttribute('data-dot-shape');
  if (t.chkShape) rootEl.setAttribute('data-chk-shape', t.chkShape);
  else rootEl.removeAttribute('data-chk-shape');
  if (t.progressType && t.progressType !== 'solid') rootEl.setAttribute('data-progress-type', t.progressType);
  else rootEl.removeAttribute('data-progress-type');
  if (t.logoEffect && t.logoEffect !== 'none') rootEl.setAttribute('data-logo-effect', t.logoEffect);
  else rootEl.removeAttribute('data-logo-effect');
  // O1 — motivo do tema: `none`/ausente remove o atributo (nenhuma marca d'água).
  if (t.motif && t.motif !== 'none') rootEl.setAttribute('data-motif', t.motif);
  else rootEl.removeAttribute('data-motif');

  // Ícones por identidade (v99): a família vive no <html>; o CSS lê --ico-*.
  if (t.iconSet) rootEl.setAttribute('data-icon-set', t.iconSet);
  else rootEl.removeAttribute('data-icon-set');
  // v108 (Nordic): família e uso de paleta (marcador × texto).
  if (t.family) rootEl.setAttribute('data-family', t.family);
  else rootEl.removeAttribute('data-family');
  if (t.paletteUse) rootEl.setAttribute('data-palette-use', t.paletteUse);
  else rootEl.removeAttribute('data-palette-use');

  // Header/FAB/timer ficam fora do render(); precisam acompanhar a troca de tema.
  // (interface.js define a função; em testes que carregam só estado.js ela não existe.)
  if (typeof refreshStaticIcons === 'function') refreshStaticIcons();

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t.bg);
  // v111 — libera o app depois do pré-paint (index.html). Sem isso, o <body>
  // fica oculto por até 2s em quem já tem tema salvo.
  try { if (typeof window !== 'undefined' && typeof window.__atelierBootDone === 'function') window.__atelierBootDone(); } catch (e) {}
}

/* Variáveis de direção de arte para o preview local de um card de tema. */
function themeArtVars(t) {
  if (!t) return '';
  const vals = {
    '--bg': t.bg,
    '--ac': t.ac,
    '--font-display': t.fontDisplay || 'inherit',
    '--title-transform': t.titleTransform || 'none',
    '--title-spacing': t.titleSpacing || 'normal',
    '--font-display-style': t.fontStyle || 'normal',
    '--card-shadow': t.cardShadow || 'none',
    '--ac-glow': t.accentGlow || 'none',
    '--panel-border-style': t.borderStyle || 'solid'
  };
  return Object.keys(vals).map(k => k + ':' + vals[k]).join(';');
}

/* --- MODELOS (fábricas de objetos) --- */
function mkTask(t, o={}) {
  const task = {id: uid(), t, desc:'', pr:1, est:0, spent:0, day:null, scheduled_date:'', order:0, next:false, done:false, doneAt:null, area:'Carreira', skills:[], proj:'', due:'', time:'', section:'', subs:[], logs:[], xpClaimed:false, type:'', color:'', labels:[], createdAt: Date.now(), updatedAt: Date.now(), postponedCount: 0, lastPostponedAt: null, recurrence: null, ...o};
  // ETAPA 1: scheduled_date manda; sem ela, deriva do `day` (semana corrente).
  // `day` é sempre re-espelhado a partir da data real quando ela existe.
  if (isIsoDate(task.scheduled_date)) task.day = isoWeekdayOf(parseIsoLocal(task.scheduled_date));
  else if (task.day != null && task.day !== '') task.scheduled_date = isoForWeekday(+task.day);
  else { task.scheduled_date = ''; task.day = null; }
  return task;
}
function mkPomodoro(o={}) {return {id: o.id || uid(), sessionId: o.sessionId || null, date: o.date || iso(new Date()), ts: o.ts || Date.now(), targetMin: o.targetMin ?? null, taskId: o.taskId || null, subId: o.subId || null};}
function mkSkill(n, color) {return {id: uid(), n, color: color || '#9a94a3', archived:false, xp:0, order:0, deletedAt: null, createdAt: Date.now(), updatedAt: Date.now()};}
function mkContact(o={}) {return {id: uid(), n:'', type:'pro', cat:'Prospect', where:'', url:'', role:'', context:'', interests:'', notes:'', priority:1, lastContact:'', nextContact:'', nextAction:'', cadence:30, archived:false, lastConversation:'', waitingFor:false, waitingSince:null, tags:[], birthday:'', importantDates:[], snoozedUntil:'', snoozeReason:'', interactions:[], sentCount:0, receivedCount:0, clientId:null, deletedAt:null, createdAt:Date.now(), updatedAt:Date.now(), ...o};}
function mkCommand(n, cat, cmd, example='') {return {id: uid(), n, cat, cmd, example, order:0, updatedAt: Date.now()};}
function mkJob(o={}) {return {id: uid(), client:'', role:'', url:'', contactName:'', contactInfo:'', platform:'', area:'', subarea:'', ticket:0, priority:1, notes:'', stage:'prospect', stageHistory:[{stage:'prospect', at: Date.now()}], foundAt: Date.now(), appliedAt: null, firstResponseAt: null, nextFollowUp:'', lastContact:'', followUpsDone:0, lastInteractionAt: null, linkedTaskId: null, projectId: null, interactions: [], deletedAt: null, createdAt: Date.now(), updatedAt: Date.now(), ...o};}
function mkClient(o={}) {return {id: uid(), n:'', notes:'', createdAt: Date.now(), updatedAt: Date.now(), deletedAt: null, ...o};}
function mkStudy(o={}) {return {inst:'', type:'grad', term:'', teacher:'', total:100, min:60, evals:[], ...o};}
function normalizeStudyEvals(v) {
  if (!Array.isArray(v)) return [];
  return v.filter(e => e && typeof e === 'object' && !Array.isArray(e)).map(e => {
    const max = num(e.max);
    const w = Math.max(0, num(e.w));
    const gotNum = Number(e.got);
    const got = (e.got == null || e.got === '' || !isFinite(gotNum)) ? null : gotNum;
    const date = isIsoDate(e.date) ? e.date : '';
    return {id: e.id ? String(e.id) : uid(), t: String(e.t == null ? '' : e.t), date, w, max, got};
  });
}
function normalizeStudy(st) {
  if (!st || typeof st !== 'object' || Array.isArray(st)) return null;
  const totalNum = Number(st.total);
  const total = (st.total != null && st.total !== '' && isFinite(totalNum) && totalNum > 0) ? totalNum : 100;
  const minNum = Number(st.min);
  const minRaw = (st.min != null && st.min !== '' && isFinite(minNum)) ? minNum : 60;
  const min = Math.max(0, Math.min(minRaw, total));
  const type = ['grad','free','self'].includes(st.type) ? st.type : 'grad';
  return {
    inst: String(st.inst == null ? '' : st.inst),
    type,
    term: String(st.term == null ? '' : st.term),
    teacher: String(st.teacher == null ? '' : st.teacher),
    total,
    min,
    evals: normalizeStudyEvals(st.evals)
  };
}
function mkProject(o={}) {return {id: uid(), n:'', area:'Carreira', due:'', reward:'', claimed:false, xpClaimed:false, archived:false, clientId:'', client:'', billingType:'none', billingValue:0, actualValue:null, completedAt:null, manualHours:null, currency:'BRL', goals:[], kind:'project', study:null, deletedAt:null, createdAt:Date.now(), updatedAt:Date.now(), ...o};}
function mkGoal(o={}) {
  const now = Date.now();
  const base = {
    id: uid(), t: '', p: 0, due: '',
    kind: 'milestone', horizon: 'year', year: null, area: '', status: 'active', pinned: false,
    outcome: '', obstacle: '', ifThen: '',
    targetVal: 0, currentVal: 0, unit: '', currency: 'BRL', url: '', contributions: [],
    leadAction: '', leadPerWeek: 0, leadLogs: [],
    milestones: [], projectIds: [], skillIds: [], taskIds: [], parentId: '',
    confidence: 'on_track', checkIns: [], completedAt: null, xpClaimed: false, order: 0,
    deletedAt: null, createdAt: now, updatedAt: now,
    ...o
  };
  return normalizeGoal(base);
}
function normalizeGoal(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const g = raw;
  const validKinds = GOAL_KINDS.map(x => x.id);
  const validHorizons = GOAL_HORIZONS.map(x => x.id);
  const validStatus = ['active','paused','done','archived'];
  const validConf = GOAL_CONFIDENCE.map(x => x.id);
  g.id = g.id || uid();
  g.t = String(g.t || '');
  g.p = Math.max(0, Math.min(100, Math.round(num(g.p))));
  g.due = (typeof g.due === 'string' && isIsoDate(g.due)) ? g.due : '';
  g.kind = validKinds.includes(g.kind) ? g.kind : 'milestone';
  g.horizon = validHorizons.includes(g.horizon) ? g.horizon : 'year';
  const yRaw = g.year === '' || g.year == null ? null : Math.round(Number(g.year));
  g.year = (yRaw && isFinite(yRaw) && yRaw >= 2020 && yRaw <= 2100) ? yRaw : null;
  g.area = String(g.area || '');
  if (!validStatus.includes(g.status)) g.status = g.p >= 100 ? 'done' : 'active';
  g.pinned = !!g.pinned;
  g.outcome = String(g.outcome || '');
  g.obstacle = String(g.obstacle || '');
  g.ifThen = String(g.ifThen || '');
  g.targetVal = Math.max(0, num(g.targetVal));
  g.currentVal = Math.max(0, num(g.currentVal));
  g.unit = String(g.unit || '');
  g.currency = (g.currency && typeof CURRENCIES !== 'undefined' && CURRENCIES[g.currency]) ? g.currency : 'BRL';
  g.url = String(g.url || '');
  g.contributions = Array.isArray(g.contributions) ? g.contributions.filter(x => x && typeof x === 'object').map(x => ({
    id: x.id || uid(),
    date: (typeof x.date === 'string' && isIsoDate(x.date)) ? x.date : iso(new Date()),
    amount: num(x.amount),
    note: String(x.note || '')
  })) : [];
  g.leadAction = String(g.leadAction || '');
  g.leadPerWeek = Math.max(0, Math.round(num(g.leadPerWeek)));
  g.leadLogs = Array.isArray(g.leadLogs) ? g.leadLogs.filter(x => x && typeof x === 'object').map(x => ({
    id: x.id || uid(),
    date: (typeof x.date === 'string' && isIsoDate(x.date)) ? x.date : iso(new Date()),
    week: String(x.week || ''),
    count: Math.max(1, Math.round(num(x.count) || 1)),
    note: String(x.note || '')
  })) : [];
  g.milestones = Array.isArray(g.milestones) ? g.milestones.filter(x => x && typeof x === 'object').map((m, mi) => ({
    id: m.id || uid(),
    t: String(m.t || ''),
    d: !!m.d,
    due: (typeof m.due === 'string' && isIsoDate(m.due)) ? m.due : '',
    order: m.order != null && isFinite(Number(m.order)) ? Number(m.order) : mi,
    doneAt: m.doneAt ? Number(m.doneAt) || null : null,
    xpClaimed: !!m.xpClaimed
  })) : [];
  const uniqStr = a => Array.isArray(a) ? [...new Set(a.map(x => String(x || '')).filter(Boolean))] : [];
  g.projectIds = uniqStr(g.projectIds);
  g.skillIds = uniqStr(g.skillIds);
  g.taskIds = uniqStr(g.taskIds);
  g.parentId = (g.parentId && g.parentId !== g.id) ? String(g.parentId) : '';
  g.confidence = validConf.includes(g.confidence) ? g.confidence : 'on_track';
  g.checkIns = Array.isArray(g.checkIns) ? g.checkIns.filter(x => x && typeof x === 'object').map(x => ({
    id: x.id || uid(),
    at: Number(x.at) || Date.now(),
    confidence: validConf.includes(x.confidence) ? x.confidence : 'on_track',
    note: String(x.note || ''),
    p: Math.max(0, Math.min(100, Math.round(num(x.p))))
  })) : [];
  g.completedAt = g.completedAt ? Number(g.completedAt) || null : null;
  g.xpClaimed = !!g.xpClaimed;
  g.order = num(g.order);
  if (g.deletedAt === undefined) g.deletedAt = null;
  if (g.createdAt === undefined) g.createdAt = Date.now();
  if (g.updatedAt === undefined) g.updatedAt = g.createdAt;
  return g;
}
function mkWorkLog(o={}) {return {id: uid(), date:'', ts: Date.now(), taskId:'', taskTitle:'', projId:'', projName:'', area:'', text:'', ...o};}
function defaultLabels() {return [
  {id:'l_easy',n:'fácil',color:'#6a8560',order:0},
  {id:'l_quick',n:'rápida',color:'#8fa5b8',order:1},
  {id:'l_recurring',n:'recorrente',color:'#7a9e8a',order:2},
  {id:'l_blocked',n:'bloqueada',color:'#b46b62',order:3},
  {id:'l_delegate',n:'delegar',color:'#8fa5b8',order:4},
  {id:'l_review',n:'revisão',color:'#9d6bb5',order:5},
  {id:'l_client',n:'cliente',color:'#d4a84b',order:6},
  {id:'l_personal',n:'pessoal',color:'#b8a9c4',order:7}
];}
function defaultCommands() {
  return [
    mkCommand('Atalhos de teclado','Ritual','Ctrl+Z desfaz · Ctrl+K busca · Ctrl+B menu lateral · ←/→ abrem os destinos da área · N nova tarefa · F modo foco · Esc sair · Espaço inicia/pausa · ? este painel',''),
    mkCommand('Criar tarefa','Tarefas','Digite no campo. Tokens: ~30 (min), !a (alta), #projeto','Editar teaser ~45 !a'),
    mkCommand('Play / Foco','Tarefas','Clique no ▶ do card para iniciar o timer normal. No card expandido, o ⛶ ao lado entra no modo foco. O mesmo botão vira ⏸ quando a tarefa está rodando.',''),
    mkCommand('Editar rápido','Tarefas','No card expandido, clique no tempo estimado (ex.: 30min) para editá-lo inline. O ✎ ao lado do título edita o título. Enter salva; Esc cancela.',''),
    mkCommand('Buscar global','Sistema','Ctrl+K abre busca em tudo (tarefas, projetos, contatos, vagas…)',''),
    mkCommand('Adicionar contato','Rede/Amizades','Aba Rede ou Amizades. Campos: nome, categoria, última conversa, tags',''),
    mkCommand('Log de interação','Rede/Amizades','Botões "Enviei" (saída) e "Recebi" (resposta). Atualizam score',''),
    mkCommand('Contato virou cliente','Rede','Botão "→ Virou cliente" no card cria/vincula cliente e agrupa histórico',''),
    mkCommand('Snooze com motivo','Rede/Amizades','"⏸ Adiar": não é bom momento, aguardando, pessoal, outro',''),
    mkCommand('Registrar vaga','Vagas','Cliente - Vaga ~ticket !prioridade @plataforma #área','Estúdio Noir - Ilustrador ~3500 !a @discord #ilustracao'),
    mkCommand('Avançar estágio','Vagas','Dropdown "→ estágio". Atualiza follow-up automaticamente',''),
    mkCommand('Vaga virou projeto','Vagas','Botão "→ Virou projeto" disponível a partir de oferta',''),
    mkCommand('Cliente','Clientes','Cadastro de clientes. Vincule em Projetos para agrupar rendimento',''),
    mkCommand('Cobrança em projeto','Projetos','Tipo: fixo, por hora ou por minuto. Suporta BRL, USD, EUR',''),
    mkCommand('Rendimento','Rendimento','Total em moeda principal, por cliente, rate/hora por projeto',''),
    mkCommand('Áreas customizáveis','Config','Config → Áreas: crie, renomeie, mude cor, arquive',''),
    mkCommand('Histórico','Histórico','Tarefas concluídas por dia. Reabrir, copiar, excluir',''),
    mkCommand('Lixo','Config','Config → Lixo: recuperar itens deletados de qualquer entidade',''),
    mkCommand('Backup','Config','Baixar/copiar/importar JSON',''),
    mkCommand('Seções','Semana','Tarefas se dividem em Compromissos (hora), Trabalho e Pessoal. Clique no header para colapsar.','')
  ].map((c,i) => ({...c, order:i}));
}

/* --- SEED E MIGRATE --- */
function defaultThemeId() {
  try {
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'nordic-dark';
  } catch (e) {}
  return 'nordic-light';
}

function seed() {
  const skills = DEF_SKILLS.map((d,i) => {const s = mkSkill(d.n, d.color); s.order = i; return s;});
  const sid = n => skills.find(s => s.n === n)?.id || '';
  const p1 = mkProject({id:'p1', n:'Prospecção internacional', area:'Carreira', reward:'Jantar fora'});
  return {
    v: VERSION,
    cfg: {focus:50, brk:5, longBrk:15, cap:360, logo:null, notif:false, autoPriority:true, themePalette:true, reviewChecks:{}, weekPriority:{}, theme:defaultThemeId(), accentColor:null, focusDurations:[5,15,25,45,50,60], defaultFocus:25, usdRate:5.2, eurRate:5.6, currency:'BRL', primaryCurrency:'BRL', lastBackupAt:null, backupReminderDismissedAt:0, focusNoStop:false, focusSwitchHidden:false, taskDensity:'auto', sectionsCollapsed:{commitment:false, work:false, personal:false, done:true}},
    areas: AREAS_DEFAULT.map((a,i) => ({id:a.id, n:a.n, color:a.color, archived:false, order:i, updatedAt:Date.now()})),
    projects: [p1], skills, labels: defaultLabels(),
    tasks: [mkTask('Bloco A: prospecção ativa', {id:'seed_task_1', pr:0, est:45, proj:'p1', skills:[sid('Prospecção')], order:0, type:'comunicacao', labels:['l_client'], section:'work'})],
    goals: [mkGoal({id:'g1', t:'2-3 clientes recorrentes'})],
    contacts: [], commands: defaultCommands(), applications: [], clients: [], trash: [], energy: {}, xpPool: 0, timer: null, timerStoppedAt: 0, clearedDone: {}, workLogs: [], pomodoros: [], focusBank: {date: iso(new Date()), sec: 0, count: 0, updatedAt: Date.now()},
    _seedId: uid(),
    lastModified: Date.now()
  };
}

function migrate(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const s = JSON.parse(JSON.stringify(raw));
  s.tasks = s.tasks || []; s.projects = s.projects || []; s.goals = s.goals || [];
  s.skills = s.skills || []; s.contacts = s.contacts || [];
  s.applications = Array.isArray(s.applications) ? s.applications : [];
  s.clients = Array.isArray(s.clients) ? s.clients : [];
  // v179: deduplica entidades por id (mantém a cópia com updatedAt mais recente).
  /* ETAPA 1.1: duplicata de MESMO id nunca descarta histórico em silêncio.
     Tarefas: a cópia concluída+XP não pode sumir quando uma pendente mais nova
     vence (era assim que XP/histórico se perdiam); logs/subs unidos por id.
     Skills: xp é monotônico (max) — nunca regride numa deduplicação. */
  const mergeDupTask = (kept, other) => {
    const doneClaimed = other.done && other.xpClaimed;
    if (doneClaimed && !kept.xpClaimed) { kept.done = true; kept.doneAt = other.doneAt || kept.doneAt; kept.xpClaimed = true; }
    const byId = (a, b) => { const m = new Map(); (a || []).forEach(x => { if (x && x.id) m.set(x.id, x); }); (b || []).forEach(x => { if (x && x.id && !m.has(x.id)) m.set(x.id, x); }); return [...m.values()]; };
    kept.logs = byId(kept.logs, other.logs);
    const subMap = new Map();
    (kept.subs || []).forEach(x => { if (x && x.id) subMap.set(x.id, x); });
    (other.subs || []).forEach(x => { if (!x || !x.id) return; const cur = subMap.get(x.id); if (!cur || (x.d && !cur.d)) subMap.set(x.id, x); });
    kept.subs = [...subMap.values()];
    kept.updatedAt = Math.max(Number(kept.updatedAt) || 0, Number(other.updatedAt) || 0);
    return kept;
  };
  const dedupeById = (arr, mergeDup) => {
    const map = new Map();
    const out = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      if (!item.id) { out.push(item); continue; }
      const prev = map.get(item.id);
      if (!prev) { map.set(item.id, item); out.push(item); }
      else if ((Number(item.updatedAt) || 0) > (Number(prev.updatedAt) || 0)) {
        const idx = out.indexOf(prev);
        const kept = mergeDup ? mergeDup(item, prev) : item;
        if (idx >= 0) out[idx] = kept;
        map.set(item.id, kept);
      } else if (mergeDup) {
        const kept = mergeDup(prev, item);
        map.set(item.id, kept);
      }
    }
    return out;
  };
  s.tasks = dedupeById(s.tasks, mergeDupTask);
  s.skills = dedupeById(s.skills, (kept, other) => { kept.xp = Math.max(num(kept.xp), num(other.xp)); return kept; });
  ['projects','clients','contacts','applications','goals'].forEach(k => { s[k] = dedupeById(s[k]); });
  // v198 — normalização aditiva e idempotente de metas (não toca updatedAt).
  // v199 — preserva guarda de XP em metas já concluídas antes da v199.
  s.goals = s.goals.map(g => {
    if (g && typeof g === 'object' && g.xpClaimed === undefined && (g.status === 'done' || g.completedAt)) g.xpClaimed = true;
    return normalizeGoal(g);
  }).filter(Boolean);
  s.commands = s.commands || defaultCommands();
  s.labels = Array.isArray(s.labels) && s.labels.length ? s.labels : defaultLabels();
  // v173 — acrescenta os labels contextuais novos sem remover os antigos
  // (quem já usava “profunda/criativa” etc. não perde o histórico de filtros).
  defaultLabels().forEach(d => {if (!s.labels.some(l => l && l.id === d.id)) s.labels.push({...d});});
  s.energy = s.energy && typeof s.energy === 'object' ? s.energy : {};
  s.xpPool = num(s.xpPool);
  s.cfg = s.cfg || {};
  s.cfg.focus = s.cfg.focus ?? 50; s.cfg.brk = s.cfg.brk ?? 5; s.cfg.longBrk = s.cfg.longBrk ?? 15; s.cfg.cap = s.cfg.cap ?? 360;
  s.cfg.logo = s.cfg.logo ?? null; s.cfg.notif = s.cfg.notif ?? false;
  s.cfg.autoPriority = s.cfg.autoPriority ?? true;
  if (s.cfg.themePalette === undefined) s.cfg.themePalette = true; // v102
  s.cfg.reviewChecks = s.cfg.reviewChecks || {}; s.cfg.weekPriority = s.cfg.weekPriority || {};
  s.cfg.theme = s.cfg.theme || 'obsidian';
  s.cfg.accentColor = s.cfg.accentColor ?? null;
  s.cfg.focusDurations = Array.isArray(s.cfg.focusDurations) && s.cfg.focusDurations.length ? s.cfg.focusDurations : [5,15,25,45,50,60];
  s.cfg.defaultFocus = s.cfg.defaultFocus || 25;
  s.cfg.usdRate = s.cfg.usdRate || 5.2;
  s.cfg.currency = s.cfg.currency || 'BRL';
  s.cfg.sectionsCollapsed = s.cfg.sectionsCollapsed || {commitment:false, work:false, personal:false, done:true};
  if (s.cfg.sectionsCollapsed.done === undefined) s.cfg.sectionsCollapsed.done = true;
  s.timer = s.timer || null;
  // Fase 4: S.pomodoros é a fonte de verdade do KPI. NÃO reconstruir de t.logs
  // (histórico antigo contaminado); se já existe, preservar como está.
  if (!Array.isArray(s.pomodoros)) s.pomodoros = [];
  // v126: banco de foco do Pomodoro (local; não entra no sync).
  if (!s.focusBank || typeof s.focusBank !== 'object' || Array.isArray(s.focusBank)) {
    s.focusBank = {date: iso(new Date()), sec: 0, count: 0, updatedAt: Date.now()};
  } else {
    if (!s.focusBank.date) s.focusBank.date = iso(new Date());
    if (!(+s.focusBank.sec >= 0)) s.focusBank.sec = 0;
    if (!(+s.focusBank.count >= 0)) s.focusBank.count = 0;
    if (!s.focusBank.updatedAt) s.focusBank.updatedAt = Date.now();
  }

  const isV1 = !s.v || s.v < 2, isV2 = !s.v || s.v < 3, isV3 = !s.v || s.v < 4;
  const isV4 = !s.v || s.v < 5, isV5 = !s.v || s.v < 6;

  if (isV1) {
    DEF_SKILLS.forEach(d => {if (!s.skills.find(x => x.n === d.n)) s.skills.push(mkSkill(d.n, d.color));});
    s.skills.forEach((sk, i) => {if (sk.order == null) sk.order = i; if (sk.xp == null) sk.xp = 0; if (sk.archived == null) sk.archived = false;});
    s.tasks.forEach((t, idx) => {
      t.desc = t.desc ?? ''; t.order = t.order ?? idx; t.next = t.next ?? false;
      t.skills = Array.isArray(t.skills) ? t.skills : []; t.logs = Array.isArray(t.logs) ? t.logs : []; t.subs = Array.isArray(t.subs) ? t.subs : [];
      if (t.sub && t.skills.length === 0) {let sk = s.skills.find(x => x.n.toLowerCase() === String(t.sub).toLowerCase()); if (!sk) {sk = mkSkill(t.sub, '#9a94a3'); s.skills.push(sk);} t.skills = [sk.id];}
      delete t.sub;
      if (typeof t.spent === 'number' && t.spent > 0 && t.logs.length === 0) t.logs.push({id: uid(), minutes: t.spent, start: null, end: null, subId: null, note: 'v1', migrated: true});
      t.subs = t.subs.map((sb, si) => {if (typeof sb === 'string') sb = {t: sb, d: false}; return {id: sb.id || uid(), t: sb.t || '', d: !!sb.d, xpClaimed: !!sb.d, est: +sb.est || 0, order: sb.order ?? si, deletedAt: sb.deletedAt || null, logs: Array.isArray(sb.logs) ? sb.logs : []};});
      t.xpClaimed = !!t.done; delete t.spent;
    });
    if (Array.isArray(s.people)) {
      s.people.forEach(p => {
        const personal = ['Amigo','Amiga','Date','Amigo casual','Conhecido'].includes(p.rel);
        const cat = personal ? (CAT_PERSONAL.includes(p.rel) ? p.rel : 'Conhecido') : (CAT_PRO.includes(p.rel) ? p.rel : 'Prospect');
        s.contacts.push(mkContact({id: p.id || uid(), n: p.n || '', type: personal ? 'personal' : 'pro', cat, where: p.where || '', notes: p.note || '', lastContact: p.last || '', nextContact: p.next || '', cadence: CADENCE_DEFAULT[cat] ?? (personal ? 21 : 30)}));
      });
      delete s.people;
    }
    s.v = 2;
  }
  if (isV2) {
    s.tasks.forEach(t => {t.labels = Array.isArray(t.labels) ? t.labels : []; t.type = typeof t.type === 'string' ? t.type : ''; t.color = typeof t.color === 'string' ? t.color : ''; t.doneAt = t.doneAt ?? (t.done ? (t.logs?.slice(-1)[0]?.end || null) : null);});
    s.labels = s.labels.length ? s.labels : defaultLabels(); s.v = 3;
  }
  if (isV3) {
    s.tasks.forEach(t => {if (t.createdAt == null) t.createdAt = Date.now(); if (t.postponedCount == null) t.postponedCount = 0; if (t.lastPostponedAt == null) t.lastPostponedAt = null;});
    s.cfg.reviewChecks = s.cfg.reviewChecks || {}; s.cfg.weekPriority = s.cfg.weekPriority || {}; s.v = 4;
  }
  if (isV4) {
    s.applications = s.applications.map(a => ({id: a.id || uid(), client: a.client || '', role: a.role || '', url: a.url || '', contactName: a.contactName || '', contactInfo: a.contactInfo || '', platform: a.platform || '', area: a.area || '', subarea: a.subarea || '', ticket: +a.ticket || 0, priority: a.priority ?? 1, notes: a.notes || '', stage: JOB_STAGES.find(st => st.id === a.stage)?.id || 'prospect', stageHistory: Array.isArray(a.stageHistory) ? a.stageHistory : [{stage: a.stage || 'prospect', at: Date.now()}], foundAt: a.foundAt || Date.now(), appliedAt: a.appliedAt || null, firstResponseAt: a.firstResponseAt || null, nextFollowUp: a.nextFollowUp || '', lastContact: a.lastContact || (a.lastInteractionAt ? iso(new Date(a.lastInteractionAt)) : ''), followUpsDone: (typeof a.followUpsDone === 'number' && isFinite(a.followUpsDone)) ? a.followUpsDone : (Array.isArray(a.interactions) ? a.interactions.length : 0), lastInteractionAt: a.lastInteractionAt || null, linkedTaskId: a.linkedTaskId || null, interactions: Array.isArray(a.interactions) ? a.interactions : []}));
    s.v = 5;
  }
  if (isV5) {
    s.contacts = s.contacts.map(c => {
      const nc = {...mkContact(), ...c, interactions: Array.isArray(c.interactions) ? c.interactions : [], tags: Array.isArray(c.tags) ? c.tags : [], importantDates: Array.isArray(c.importantDates) ? c.importantDates : []};
      if (Array.isArray(c.history) && c.history.length) {
        c.history.forEach(h => nc.interactions.push({at: h.date ? new Date(h.date).getTime() : Date.now(), type: 'msg', direction: 'out', outcome: 'unknown', note: h.note || ''}));
        delete nc.history;
      }
      nc.sentCount = nc.interactions.filter(i => i.direction === 'out').length;
      nc.receivedCount = nc.interactions.filter(i => i.direction === 'in').length;
      return nc;
    });
    s.v = 6;
  }

  const latestCmds = defaultCommands();
  const existingNames = new Set(s.commands.map(c => c.n));
  latestCmds.forEach(c => {if (!existingNames.has(c.n)) s.commands.push({...c, id: uid(), order: s.commands.length, updatedAt: Date.now()});});

  s.projects = s.projects.map(p => {
    const hasStudy = !!(p.study && typeof p.study === 'object' && !Array.isArray(p.study));
    const kind = (p.kind === 'course' || hasStudy) ? 'course' : 'project';
    return {
      ...p,
      kind,
      study: kind === 'course' ? normalizeStudy(p.study) : null,
      clientId: p.clientId ?? '',
      client: p.client ?? '',
      billingType: p.billingType ?? 'none',
      billingValue: +p.billingValue || 0,
      actualValue: (p.actualValue != null && p.actualValue !== '') ? +p.actualValue : null,
      completedAt: p.completedAt ?? null,
      manualHours: (p.manualHours != null && p.manualHours !== '') ? +p.manualHours : null,
      goals: Array.isArray(p.goals) ? p.goals.map((g, gi) => ({id: g.id || uid(), t: String(g.t || ''), d: !!g.d, order: g.order ?? gi})) : []
    };
  });
  /* v161 — projetos só são concluídos por ação explícita (`pcomplete`). Antes,
     `migrate()` marcava `completedAt` sozinho quando todas as tarefas estavam
     prontas, finalizando projetos sem o usuário pedir. */

  if (s.timer) {
    s.timer = {
      taskId: s.timer.taskId,
      subId: s.timer.subId || null,
      startedAt: s.timer.startedAt || null,
      accumulated: s.timer.accumulated || 0,
      paused: s.timer.paused || false,
      targetMin: s.timer.targetMin || null,
      phase: s.timer.phase || 'focus',
      focusMin: s.timer.focusMin || s.timer.targetMin || null,
      restMin: s.timer.restMin || s.cfg.brk || 5,
      cycleCount: s.timer.cycleCount || 0,
      bankBaseSec: s.timer.bankBaseSec != null ? s.timer.bankBaseSec : 0,
      blockPoms: s.timer.blockPoms || 0,
      reviewPoms: s.timer.reviewPoms || 0,
      reviewMin: s.timer.reviewMin || 0,
      restFromReview: !!s.timer.restFromReview,
      subStartedAt: s.timer.subStartedAt ?? s.timer.startedAt ?? null,
      subAccumulated: s.timer.subAccumulated ?? (s.timer.accumulated || 0),
      updatedAt: s.timer.updatedAt || s.timer.startedAt || Date.now()
    };
  }
  s.timerStoppedAt = s.timerStoppedAt || 0;
  // IDs de tarefas ocultas da seção "Concluídas" (a tarefa continua em S.tasks e no Histórico)
  s.clearedDone = (s.clearedDone && typeof s.clearedDone === 'object' && !Array.isArray(s.clearedDone)) ? s.clearedDone : {};

  if (!Array.isArray(s.areas) || !s.areas.length) {
    s.areas = AREAS_DEFAULT.map((a,i) => ({id:a.id, n:a.n, color:a.color, archived:false, order:i, updatedAt:Date.now()}));
  }
  s.cfg.primaryCurrency = s.cfg.primaryCurrency || 'BRL';
  s.cfg.eurRate = s.cfg.eurRate || 5.6;
  s.cfg.lastBackupAt = s.cfg.lastBackupAt ?? null;
  s.cfg.xpResetAt = num(s.cfg.xpResetAt); // ETAPA 1.1: carimbo do reset explícito de XP
  s.cfg.backupReminderDismissedAt = s.cfg.backupReminderDismissedAt ?? 0;
  s.cfg.focusNoStop = s.cfg.focusNoStop ?? false;
  s.cfg.focusSwitchHidden = s.cfg.focusSwitchHidden ?? false;
  s.cfg.taskDensity = s.cfg.taskDensity ?? 'auto';
  // v180: normaliza orbitFavorites + orbitFavMeta (LWW por contato; remoção nunca revive).
  if (!Array.isArray(s.cfg.orbitFavorites)) s.cfg.orbitFavorites = [];
  s.cfg.orbitFavorites = [...new Set(s.cfg.orbitFavorites.filter(x => typeof x === 'string' && x))];
  if (!s.cfg.orbitFavMeta || typeof s.cfg.orbitFavMeta !== 'object' || Array.isArray(s.cfg.orbitFavMeta)) {
    s.cfg.orbitFavMeta = {};
  }
  Object.keys(s.cfg.orbitFavMeta).forEach(cid => {
    const entry = s.cfg.orbitFavMeta[cid];
    if (!entry || typeof entry !== 'object') { delete s.cfg.orbitFavMeta[cid]; return; }
    const on = !!entry.on;
    const at = Number(entry.at) || 0;
    s.cfg.orbitFavMeta[cid] = {on, at};
    const idx = s.cfg.orbitFavorites.indexOf(cid);
    if (on && idx < 0) s.cfg.orbitFavorites.push(cid);
    else if (!on && idx >= 0) s.cfg.orbitFavorites.splice(idx, 1);
  });
  ['projects','clients','contacts','applications','skills','goals'].forEach(k => {
    (s[k]||[]).forEach(o => {if (o.deletedAt === undefined) o.deletedAt = null;});
  });
  ['tasks','projects','clients','contacts','applications','skills','goals','labels','commands'].forEach(k => {
    (s[k]||[]).forEach(o => {if (o.updatedAt === undefined) o.updatedAt = o.createdAt || Date.now();});
  });
  s.projects.forEach(p => {
    if (!p.currency) p.currency = 'BRL';
    if (p.xpClaimed === undefined) p.xpClaimed = !!p.completedAt;
  });
  s.contacts.forEach(c => {if (c.clientId === undefined) c.clientId = null;});
  // v134 — tags canônicas (minúsculas, sem duplicata). Não mexe em updatedAt:
  // a convergência entre aparelhos vem do merge, que normaliza dos dois lados.
  s.contacts.forEach(c => {c.tags = (typeof tagList === 'function') ? tagList(c.tags) : (Array.isArray(c.tags) ? c.tags : []);});
  s.applications.forEach(a => {if (a.projectId === undefined) a.projectId = null;});

  s.cfg.sectionsCollapsed = s.cfg.sectionsCollapsed || {commitment:false, work:false, personal:false, done:true};
  if (s.cfg.sectionsCollapsed.done === undefined) s.cfg.sectionsCollapsed.done = true;
  s.tasks.forEach(t => {
    if (t.id != null && typeof t.id !== 'string') t.id = String(t.id);
    if (t.day === undefined) t.day = null;
    else if (typeof t.day === 'string' && t.day !== '' && !isNaN(+t.day)) t.day = +t.day;
    // ETAPA 1: scheduled_date aditiva e idempotente. Data válida manda e
    // re-espelha `day`; sem ela, deriva de `day` (concluídas: dia do doneAt)
    // sem mexer em updatedAt — a migração não inventa edição do usuário.
    if (isIsoDate(t.scheduled_date)) t.day = isoWeekdayOf(parseIsoLocal(t.scheduled_date));
    else { t.scheduled_date = taskDate(t); if (isIsoDate(t.scheduled_date)) t.day = isoWeekdayOf(parseIsoLocal(t.scheduled_date)); }
    // ETAPA 1.1 (reparo): "+7d" da versão antiga só trocava o dia da semana, então
    // a tarefa adiavaada caía nesta semana (passado) em vez da seguinte. Se está
    // pendente, já passou, e a data não é posterior ao último adiamento, anda-se
    // de 7 em 7 dias até passar do adiamento (07/12 +1x -> 14/12). Idempotente:
    // depois do reparo a data é posterior ao lastPostponedAt e nada mais muda.
    if (!t.done && (t.postponedCount || 0) > 0 && t.lastPostponedAt && isIsoDate(t.scheduled_date)) {
      const lpDate = iso(new Date(t.lastPostponedAt));
      const todayIso = iso(new Date());
      if (t.scheduled_date <= lpDate && t.scheduled_date < todayIso) {
        let nd = t.scheduled_date; let guard = 0;
        while (nd <= lpDate && guard++ < 80) nd = addDaysIso(nd, 7);
        if (nd !== t.scheduled_date) { t.scheduled_date = nd; t.day = isoWeekdayOf(parseIsoLocal(nd)); }
      }
    }
    if (t.time === undefined) t.time = '';
    if (t.section === undefined) t.section = '';
    // v191: recorrência aditiva e idempotente — normaliza regra vinda do sync
    // ou de backup antigo; tarefas sem regra ficam com null (nunca undefined).
    if (t.recurrence !== null && t.recurrence !== undefined) {
      var _recNorm = (typeof normRecurrence === 'function') ? normRecurrence(t.recurrence) : (typeof t.recurrence === 'object' ? t.recurrence : null);
      t.recurrence = _recNorm || null;
    } else t.recurrence = null;
  });
  s.xpPool = num(s.xpPool);
  (s.skills || []).forEach(sk => {sk.xp = num(sk.xp);});
  s.tasks.forEach(t => {
    if (!Array.isArray(t.logs)) t.logs = [];
    if (!Array.isArray(t.labels)) t.labels = [];
    t.spent = t.logs.reduce((a,l) => a + (+l.minutes || 0), 0);
    t.subs.forEach(sb => {if (!Array.isArray(sb.logs)) sb.logs = []; if (sb.xpClaimed == null) sb.xpClaimed = !!sb.d;});
  });

  // --- REGISTROS DE TRABALHO (workLogs) ---
  s.workLogs = Array.isArray(s.workLogs) ? s.workLogs : [];
  s.workLogs = s.workLogs.map(l => {
    const log = mkWorkLog(l);
    log.date = log.date || '';
    log.ts = log.ts || Date.now();
    log.taskId = log.taskId || '';
    log.taskTitle = log.taskTitle || '';
    log.projId = log.projId || '';
    log.projName = log.projName || '';
    log.area = log.area || '';
    log.text = String(log.text || '');
    return log;
  });
  // Remove registros vazios acidentais (sem resumo textual ou sem tarefa de origem)
  s.workLogs = s.workLogs.filter(l => l.taskId && l.text.trim() !== '');
  // Garante no máximo um registro por tarefa+data (chave lógica taskId|date), mantendo o último
  const workLogMap = new Map();
  s.workLogs.forEach(l => workLogMap.set(l.taskId + '|' + l.date, l));
  s.workLogs = [...workLogMap.values()];

  // v194 — teto de 2 follow-ups: para de agendar cobranças infinitas. Em vaga
  // que ainda não teve resposta (prospect/applied), 2/2 vira "Sem resposta".
  // Em etapas com resposta (triagem, entrevista, negociação etc.) mantém a
  // etapa, mas não agenda novo follow-up automático.
  s.applications.forEach(a => {
    if (!a || a.deletedAt) return;
    const done = (typeof a.followUpsDone === 'number' && isFinite(a.followUpsDone)) ? a.followUpsDone : (Array.isArray(a.interactions) ? a.interactions.length : 0);
    if (done >= JOB_FOLLOWUP_MAX) {
      let changed = false;
      if (a.nextFollowUp) { a.nextFollowUp = ''; changed = true; }
      if ((a.stage === 'prospect' || a.stage === 'applied') && !JOB_TERMINAL.includes(a.stage)) {
        a.stageHistory = Array.isArray(a.stageHistory) ? a.stageHistory : [];
        a.stageHistory.push({stage: 'ghosted', at: Date.now()});
        a.stage = 'ghosted';
        changed = true;
      }
      if (changed) a.updatedAt = Date.now();
    }
  });
  // v202 — backfill aditivo e conservador de appliedAt/firstResponseAt a partir
  // do histórico real. NÃO move negociações ativas legadas com 2/2 para ghosted.
  s.applications.forEach(a => {
    if (!a || a.deletedAt) return;
    a.stageHistory = Array.isArray(a.stageHistory) ? a.stageHistory : [{stage: a.stage || 'prospect', at: a.foundAt || a.createdAt || Date.now()}];
    const hist = a.stageHistory.slice().sort((x, y) => (+x.at || 0) - (+y.at || 0));
    const hasReplyInt = Array.isArray(a.interactions) && a.interactions.some(i => i && i.kind === 'reply');
    const respEntries = hist.filter(h => h && JOB_RESPONSE_STAGES.includes(h.stage));
    if (!a.firstResponseAt && (JOB_RESPONSE_STAGES.includes(a.stage) || respEntries.length || hasReplyInt)) {
      const replyTs = hasReplyInt ? Math.min(...a.interactions.filter(i => i && i.kind === 'reply' && +i.at > 0).map(i => +i.at)) : 0;
      const firstRespEntry = respEntries[0];
      a.firstResponseAt = (firstRespEntry && +firstRespEntry.at > 0) ? +firstRespEntry.at : (replyTs > 0 && isFinite(replyTs) ? replyTs : (a.lastInteractionAt || a.updatedAt || Date.now()));
    }
    const postProspectEntries = hist.filter(h => h && h.stage && h.stage !== 'prospect' && h.stage !== 'withdrawn');
    if (!a.appliedAt && (a.firstResponseAt || (a.stage !== 'prospect' && a.stage !== 'withdrawn') || postProspectEntries.length)) {
      const firstPost = postProspectEntries[0];
      a.appliedAt = (firstPost && +firstPost.at > 0) ? +firstPost.at : (a.firstResponseAt || a.foundAt || a.createdAt || Date.now());
    }
  });
  s.v = VERSION;
  s.lastModified = s.lastModified || Date.now();
  return s;
}

/* --- PERSISTÊNCIA --- */
function setSaveState(state) {
  if (saveState === state) return;
  saveState = state;
  saveStateListeners.forEach(fn => {try {fn(state);} catch(e) {}});
}
function onSaveState(fn) {saveStateListeners.push(fn);}
function refreshSaveState() {
  if (recoveryBlocked) {setSaveState('blocked'); return 'blocked';}
  try {
    const mainRaw = localStorage.getItem(LS_KEY);
    if (mainRaw && S && JSON.stringify(S) === mainRaw) {setSaveState('saved'); return 'saved';}
  } catch(e) {}
  setSaveState('error'); return 'error';
}
function save(opts) {
  if (recoveryBlocked) {setSaveState('blocked'); return false;}
  const silentSync = !!(opts && opts.silentSync);
  dirty = true;
  setSaveState('saving');
  const prevModified = S.lastModified;
  if (!silentSync) S.lastModified = Date.now();
  try {localStorage.setItem(LS_KEY, JSON.stringify(S));}
  catch(e) {
    S.lastModified = prevModified;
    setSaveState('error');
    toast('Erro ao salvar', true);
    return false;
  }
  setSaveState('saved');
  if (!silentSync && typeof window !== 'undefined' && window.__sync && window.__sync.onSave) window.__sync.onSave();
  clearTimeout(saveTmr);
  saveTmr = setTimeout(() => {if (!dbDoc) return; dbDoc.set({json: JSON.stringify(S)}).catch(err => console.warn('Sync offline:', err));}, 1500);
  return true;
}
function backupLocal() {try {localStorage.setItem(LS_BACKUP, JSON.stringify(S));} catch(e) {}}

/* --- SNAPSHOT AUTOMÁTICO E RECUPERAÇÃO SEGURA --- */
function preserveCorrupt(raw) {try {localStorage.setItem(CORRUPT_KEY, raw); return true;} catch(e) {return false;}}
function autoSnapshotRead() {
  try {
    const raw = localStorage.getItem(SNAP_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || !p.state || !Array.isArray(p.state.tasks) || typeof p.ts !== 'number') return null;
    return p;
  } catch(e) {return null;}
}
function autoSnapshotWrite() {
  // Só grava se o estado atual é idêntico ao que já está gravado no principal
  if (!S || recoveryBlocked) return false;
  try {
    const mainRaw = localStorage.getItem(LS_KEY);
    if (!mainRaw) return false;
    const current = JSON.stringify(S);
    if (current !== mainRaw) return false;
    localStorage.setItem(SNAP_KEY, JSON.stringify({ts: Date.now(), state: S}));
    return true;
  } catch(e) {return false;}
}
function loadStateSafely() {
  let raw = null; try {raw = localStorage.getItem(LS_KEY);} catch(e) {}
  if (!raw) {return {state: seed(), mode: 'fresh'};}
  let parsed = null; try {parsed = JSON.parse(raw);} catch(e) {}
  if (parsed && Array.isArray(parsed.tasks)) {
    try {const migrated = migrate(parsed); if (migrated) return {state: migrated, mode: 'normal'};} catch(e) {}
  }
  // Conteúdo ilegível ou em formato inválido: preservar o original antes de tudo
  if (!preserveCorrupt(raw)) {
    recoveryBlocked = true; recoveryNotice = {type: 'blocked'}; setSaveState('blocked');
    return {state: seed(), mode: 'blocked'};
  }
  const snap = autoSnapshotRead();
  if (snap) {
    try {
      const migrated = migrate(snap.state);
      if (migrated) {
        recoveryNotice = {type: 'recovered', ts: snap.ts};
        return {state: migrated, mode: 'recovered'};
      }
    } catch(e) {}
  }
  recoveryBlocked = true; recoveryNotice = {type: 'blocked'}; setSaveState('blocked');
  return {state: seed(), mode: 'blocked'};
}
function readCorruptContent() {try {return localStorage.getItem(CORRUPT_KEY);} catch(e) {return null;}}
function readRestorableCopy(kind) {
  let raw = null, ts = null;
  if (kind === 'snapshot') {
    let rawSnap = null; try {rawSnap = localStorage.getItem(SNAP_KEY);} catch(e) {}
    if (!rawSnap) return null;
    const s = autoSnapshotRead();
    if (!s) return {error: 'invalid'};
    raw = JSON.stringify(s.state); ts = s.ts;
  } else {
    try {raw = localStorage.getItem(LS_BACKUP);} catch(e) {return null;}
    if (!raw) return null;
  }
  let parsed = null; try {parsed = JSON.parse(raw);} catch(e) {return {error: 'invalid'};}
  if (!parsed || !Array.isArray(parsed.tasks)) return {error: 'invalid'};
  let state = null; try {state = migrate(parsed);} catch(e) {return {error: 'invalid'};}
  if (!state || !Array.isArray(state.tasks)) return {error: 'invalid'};
  if (ts == null && typeof parsed.lastModified === 'number') ts = parsed.lastModified;
  return {state, ts};
}
function restoreCopy(kind, confirmed) {
  if (!confirmed) return {ok: false, cancelled: true};
  const copy = readRestorableCopy(kind);
  if (!copy) return {ok: false, error: 'missing'};
  if (copy.error) return {ok: false, error: 'invalid'};
  // Preserva o estado atual (se válido) antes de substituir
  try {
    const cur = localStorage.getItem(LS_KEY);
    if (cur) {JSON.parse(cur); localStorage.setItem(RESTORE_GUARD_KEY, JSON.stringify({ts: Date.now(), raw: cur}));}
  } catch(e) {}
  copy.state.lastModified = Date.now();
  try {localStorage.setItem(LS_KEY, JSON.stringify(copy.state));}
  catch(e) {refreshSaveState(); return {ok: false, error: 'storage'};}
  S = copy.state;
  recoveryBlocked = false;
  recoveryNotice = null;
  undoStack = [];
  dirty = true;
  try {autoSnapshotWrite();} catch(e) {}
  // v97 (K20): estado trocado por restauração → re-baseline do sync (sem tombstones).
  try {if (window.__sync && window.__sync.resetStateBaseline) window.__sync.resetStateBaseline();} catch(e) {}
  refreshSaveState();
  return {ok: true, restoredAt: copy.ts};
}
function snapshot() {undoStack.push(JSON.stringify(S)); if (undoStack.length > 30) undoStack.shift();}
function undo() {
  if (!undoStack.length) return toast('Nada para desfazer');
  try {
    const before = new Set((S.tasks||[]).map(t => t.id));
    const beforeDone = new Map((S.tasks||[]).map(t => [t.id, !!t.done]));
    S = JSON.parse(undoStack.pop());
    const after = new Set((S.tasks||[]).map(t => t.id));
    /* v119: entidades removidas pelo undo (ex.: cópia) precisam de tombstone;
       senão o próximo pull ressuscita. */
    before.forEach(id => {
      if (!after.has(id) && window.__sync && window.__sync.markDeleted) window.__sync.markDeleted('tasks', id);
    });
    /* v193: tarefas ressuscitadas pelo undo (ex.: após excluir ou parar repetição)
       recebem touch() para vencer o tombstone no LWW do sync. */
    const undoAt = Date.now();
    (S.tasks || []).forEach(t => {
      if (!before.has(t.id)) touch(t);
      /* v161: desfazer uma conclusão é uma reabertura explícita. Marca doneAt para
         o merge não tratar a tarefa como uma cópia pendente antiga. */
      if (beforeDone.get(t.id) && !t.done) { t.doneAt = undoAt; touch(t); }
    });
    applyTheme(); save(); render(); toast('Desfeito');
  } catch (e) { toast('Erro', true); }
}

/* --- AVISOS INFORMATIVOS DISPENSÁVEIS (por dispositivo) ---
   Preferência de UI local: NÃO vive em S — não sincroniza, não entra em
   backup/snapshot/undo e não exige migrate(). Cada aviso guarda o "escopo"
   em que foi dispensado; para o aviso de revisão o escopo é a semana ISO
   (mesma chave de cfg.reviewChecks), então ele reaparece na semana seguinte. */
const NOTICES_KEY = 'atelier_notices_v1';
let noticesStore = null;
function readNotices() {
  if (noticesStore) return noticesStore;
  try {noticesStore = JSON.parse(localStorage.getItem(NOTICES_KEY) || '{}') || {};} catch(e) {noticesStore = {};}
  if (typeof noticesStore !== 'object' || Array.isArray(noticesStore)) noticesStore = {};
  return noticesStore;
}
function isNoticeDismissed(id, scope) {
  if (!id) return false;
  const entry = readNotices()[id];
  return !!entry && entry.scope === String(scope ?? '');
}
function dismissNoticeStore(id, scope) {
  if (!id) return false;
  const store = readNotices();
  store[id] = {scope: String(scope ?? ''), at: Date.now()};
  try {localStorage.setItem(NOTICES_KEY, JSON.stringify(store)); return true;} catch(e) {return false;}
}

/* --- CABEÇALHO DO DIA (v104) — preferência LOCAL por dispositivo.
   Valores: 'min' | 'compact' | 'full'. Fora de S: sem sync/backup/migrate/undo. */
const DAY_HEAD_KEY = 'atelier_dayhead_v1';
const DAY_HEAD_MODES = ['min', 'compact', 'full'];
let _dayHeadModeMem = null;
function getDayHeadMode() {
  try {
    const v = localStorage.getItem(DAY_HEAD_KEY);
    if (DAY_HEAD_MODES.includes(v)) { _dayHeadModeMem = v; return v; }
    if (v != null) return 'compact';
  } catch (e) {}
  return DAY_HEAD_MODES.includes(_dayHeadModeMem) ? _dayHeadModeMem : 'compact';
}
function setDayHeadMode(mode) {
  if (!DAY_HEAD_MODES.includes(mode)) return false;
  _dayHeadModeMem = mode;
  try {localStorage.setItem(DAY_HEAD_KEY, mode); return true;} catch (e) {return true;}
}
/* v105 — preferências locais do cabeçalho: energia recolhida e ferramentas. */
const ENERGY_COLLAPSED_KEY = 'atelier_energy_collapsed_v1';
function getEnergyCollapsed() {
  try { return localStorage.getItem(ENERGY_COLLAPSED_KEY) === '1'; } catch (e) { return false; }
}
function setEnergyCollapsed(v) {
  try { localStorage.setItem(ENERGY_COLLAPSED_KEY, v ? '1' : '0'); return true; } catch (e) { return false; }
}
/* v157 — menu lateral desktop: lado e recolhimento são preferências do aparelho,
   fora de S (como energia), então não viajam no sync. Sem valor salvo, o
   recolhimento segue o viewport: 1024–1199 em rail, ≥1200 expandido. */
const SIDEBAR_SIDE_KEY = 'atelier_sidebar_side_v1';
const SIDEBAR_COLLAPSED_KEY = 'atelier_sidebar_collapsed_v1';
function getSidebarSide() {
  try { return localStorage.getItem(SIDEBAR_SIDE_KEY) === 'right' ? 'right' : 'left'; } catch (e) { return 'left'; }
}
function setSidebarSide(side) {
  const v = side === 'right' ? 'right' : 'left';
  try { localStorage.setItem(SIDEBAR_SIDE_KEY, v); return true; } catch (e) { return false; }
}
function getSidebarCollapsed() {
  try {
    const v = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
    if (v === '1') return true;
    if (v === '0') return false;
  } catch (e) {}
  const w = (typeof window !== 'undefined' && window.innerWidth) || 0;
  return w > 0 && w < 1200;
}
function setSidebarCollapsed(v) {
  try { localStorage.setItem(SIDEBAR_COLLAPSED_KEY, v ? '1' : '0'); return true; } catch (e) { return false; }
}
// v107: ferramentas começam SEMPRE fechadas (mobile e desktop) e não persistem;
// abrem só por clique e voltam a fechar ao recarregar.
let _toolsCollapsed = true;
function getToolsCollapsed() { return _toolsCollapsed; }
function setToolsCollapsed(v) { _toolsCollapsed = !!v; return true; }

/* --- LIXEIRA --- */
function softDelete(collection, id) {
  const arr = S[collection]; if (!Array.isArray(arr)) return false;
  const obj = arr.find(x => x.id === id); if (!obj) return false;
  obj.deletedAt = Date.now(); obj.updatedAt = Date.now();
  return true;
}
function hardDelete(collection, id) {
  const arr = S[collection]; if (!Array.isArray(arr)) return false;
  S[collection] = arr.filter(x => x.id !== id);
  return true;
}
function restoreItem(collection, id) {
  const arr = S[collection]; if (!Array.isArray(arr)) return false;
  const obj = arr.find(x => x.id === id); if (!obj) return false;
  obj.deletedAt = null; obj.updatedAt = Date.now();
  return true;
}
function listAllDeleted() {
  const out = [];
  const types = [
    {key:'projects', label:'Projeto', icon:'▦'},
    {key:'clients', label:'Cliente', icon:'◈'},
    {key:'contacts', label:'Contato', icon:'☰'},
    {key:'applications', label:'Vaga', icon:'✉'},
    {key:'skills', label:'Habilidade', icon:'✧'},
    {key:'goals', label:'Meta', icon:'◇'}
  ];
  types.forEach(t => {
    (S[t.key]||[]).forEach(o => {
      if (o.deletedAt) out.push({type:t.key, label:t.label, icon:t.icon, obj:o, at:o.deletedAt, title:o.n || o.t || o.client || '(sem nome)'});
    });
  });
  (S.trash||[]).forEach(tr => {
    if (tr.task) out.push({type:'trash', label:'Tarefa', icon:'●', obj:tr.task, at:tr.deletedAt, title:tr.task.t || '(sem nome)', trashId:tr.id});
  });
  return out.sort((a,b) => (b.at||0) - (a.at||0)).slice(0, 200);
}
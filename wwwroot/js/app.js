const state = {
  token: localStorage.getItem('sq_token') || '',
  user: null,
  problems: [],
  classes: [],
  currentTier: '',
  currentProblem: null,
  selectedFile: null,
  studioSteps: [],
  lastBatchCreated: [],
  teacherStudentsCache: [],
  questViewMode: 'map',
  mapNodes: [],
  mapSelectedIndex: -1,
  mapWalkTimer: null,
  mapOverviewZoom: false,
  mapCurrentZone: 0,
  acStreak: 0,
  stageAssist: {
    hintBoxOpened: false,
    tacticAsked: false,
    samplesAsked: false,
    summonTier: 0
  },
  needsSetup: false,
  localSetup: false,
  settings: {
    siteName: '大橋國中Scratch英雄傳',
    port: 8080,
    activePort: 8080,
    lanUrls: []
  }
};

const DIFF_MAP = {
  Beginner: { label: '🌱 入門', css: 'diff-Beginner' },
  Basic: { label: '⚔️ 基礎', css: 'diff-Basic' },
  Intermediate: { label: '🔥 進階', css: 'diff-Intermediate' },
  Advanced: { label: '👑 高階', css: 'diff-Advanced' },
  Citadel: { label: '🏰 傳令密室', css: 'diff-Citadel' }
};

function isCitadelProblem(problem) {
  return problem?.difficulty === 'Citadel';
}

function mainProblemList(problems = state.problems) {
  return (problems || []).filter(problem => !isCitadelProblem(problem));
}

function citadelProblemList(problems = state.problems) {
  return (problems || []).filter(isCitadelProblem).sort((a, b) => (a.orderIndex || 0) - (b.orderIndex || 0));
}

const ROLE_LABELS = {
  Admin: '系統管理員',
  Teacher: '教師',
  Student: '學生'
};

function getLevelInfo(xp) {
  if (xp >= 1200) return { lv: 4, title: 'Lv.4 傳奇程式魔導師' };
  if (xp >= 600) return { lv: 3, title: 'Lv.3 演算法騎士' };
  if (xp >= 200) return { lv: 2, title: 'Lv.2 邏輯冒險家' };
  return { lv: 1, title: 'Lv.1 積木見習生' };
}

function getMasteryHonorInfo(problems = state.problems) {
  const ac = (problems || []).filter(p => p.userBestVerdict === 'AC');
  const pureSPlus = ac.filter(p => (p.userBestScore ?? 0) >= 100).length;
  const selfReliant = ac.filter(p => (p.userBestScore ?? 0) >= 70).length;
  const ultOnly = ac.filter(p => (p.userBestScore ?? 0) < 70).length;

  let honor = '🌱 啟程冒險者';
  if (pureSPlus >= 10) honor = '🐉 無雙真功夫宗師';
  else if (selfReliant >= 5 || pureSPlus >= 3) honor = '⚔️ 獨當一面真勇者';
  else if (pureSPlus >= 1) honor = '👑 真功夫破關新星';
  else if (ultOnly > 0) honor = '☄️ 奧義觀摩修行者';

  return { honor, totalAc: ac.length, pureSPlus, selfReliant, ultOnly };
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function showToast(msg, duration = 3000) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.add('hidden'), duration);
}

async function apiFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (state.token) {
    headers['Authorization'] = `Bearer ${state.token}`;
  }
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const resp = await fetch(url, { ...options, headers });
  if (resp.status === 401) {
    return { ok: false, status: 401, data: { error: '請先登入系統' } };
  }
  const text = await resp.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { ok: resp.ok, status: resp.status, data };
}

// ==================== INIT & AUTH ====================
async function initApp() {
  await checkFirstAdminSetup();
  if (state.token) {
    const res = await apiFetch('/api/auth/me');
    if (res.ok) {
      state.user = res.data;
    } else {
      state.token = '';
      localStorage.removeItem('sq_token');
    }
  }
  renderUserBar();
  syncViewportMapLayout(true);
  await Promise.all([loadSystemSettings(), loadOverview(), loadProblems(), loadClasses()]);
  setupDropzone();
  setupWorldMapInteractions();
  centerMapOnHero(true);
  if (!state.user) {
    // Allow browsing Quest Map immediately, and gently highlight login
    renderProblemGrid();
  }
}

function renderUserBar() {
  const area = document.getElementById('user-area');
  const navTeacher = document.getElementById('nav-teacher');
  const navAdmin = document.getElementById('nav-admin');

  const miniSummaryEl = document.getElementById('top-hero-mini-summary');
  const honorEl = document.getElementById('hero-mastery-honor');
  const mainProblems = mainProblemList();
  const totalProbs = mainProblems.length || 80;
  const mainAc = mainProblems.filter(problem => problem.userBestVerdict === 'AC').length;
  const honorInfo = getMasteryHonorInfo(state.problems);

  if (!state.user) {
    navTeacher.classList.add('hidden');
    navAdmin.classList.add('hidden');
    area.innerHTML = `<button class="btn btn-orange btn-sm" onclick="openLoginModal()">🔑 登入系統</button>`;
    document.getElementById('hero-greeting').textContent = '勇者，準備好挑戰 Scratch 關卡了嗎？';
    document.getElementById('stat-my-solved').textContent = `${mainAc} / ${totalProbs}`;
    document.getElementById('stat-my-xp').textContent = '0 XP';
    document.getElementById('stat-my-rank').textContent = '訪客模式（登入可保存紀錄）';
    if (miniSummaryEl) miniSummaryEl.textContent = `${mainAc}/${totalProbs} AC · 0 XP`;
    if (honorEl) honorEl.innerHTML = `<span class="honor-title-pill">🥋 試煉流派：登入後紀錄真功夫稱號</span>`;
    renderAchievements();
    return;
  }

  const u = state.user;
  const isTeacherOrAdmin = u.role === 'Teacher' || u.role === 'Admin';
  navTeacher.classList.toggle('hidden', !isTeacherOrAdmin);
  navAdmin.classList.toggle('hidden', u.role !== 'Admin');

  const lv = getLevelInfo(u.xp || 0);
  const classTag = u.className ? ` · ${escapeHtml(u.className)}` : '';
  area.innerHTML = `
    <div class="user-pill">
      <span class="role-chip ${escapeHtml(u.role)}">${ROLE_LABELS[u.role] || u.role}</span>
      <strong>${escapeHtml(u.displayName)}</strong>
      <span style="opacity:0.85;">${escapeHtml(u.username)}${classTag}</span>
      ${u.role === 'Student' ? `<span style="color:#fde68a;font-weight:800;">${u.xp} XP</span>` : ''}
    </div>
    <button class="btn btn-ghost btn-sm" style="background:rgba(255,255,255,0.2);color:#fff;border-color:rgba(255,255,255,0.35);" onclick="openPasswordModal()">變更密碼</button>
    <button class="btn btn-ghost btn-sm" style="background:rgba(255,255,255,0.2);color:#fff;border-color:rgba(255,255,255,0.35);" onclick="logout()">登出</button>
  `;

  document.getElementById('hero-greeting').textContent = `嗨，${u.displayName}！繼續突破下一道 Scratch 關卡吧！`;
  document.getElementById('stat-my-solved').textContent = `${mainAc} / ${totalProbs}`;
  document.getElementById('stat-my-xp').textContent = `${u.xp || 0} XP`;
  document.getElementById('stat-my-rank').textContent = u.role === 'Student' ? `${lv.title} · ${honorInfo.honor}` : `${ROLE_LABELS[u.role]}權限`;
  if (miniSummaryEl) miniSummaryEl.textContent = `${mainAc}/${totalProbs} AC · ${u.xp || 0} XP`;
  if (honorEl) {
    honorEl.innerHTML = `
      <span class="honor-title-pill">${escapeHtml(honorInfo.honor)}</span>
      <span class="honor-counts-mini">👑 S+ 真功夫 ${honorInfo.pureSPlus} 關 ｜ ⚔️ 自力 ${honorInfo.selfReliant} 關 ｜ ☄️ 觀摩 ${honorInfo.ultOnly} 關</span>
    `;
  }
  renderAchievements();
}

function renderAchievements() {
  if (window.ScratchAchievements) {
    window.ScratchAchievements.renderHeroStrip();
    const pageEl = document.getElementById('view-achievements');
    if (pageEl && !pageEl.classList.contains('hidden')) {
      window.ScratchAchievements.renderPage();
    }
    return;
  }
  const el = document.getElementById('hero-achievements');
  if (!el) return;
  el.innerHTML = '';
}

async function checkFirstAdminSetup() {
  const res = await apiFetch('/api/setup/status');
  state.needsSetup = !!(res.ok && res.data?.needsSetup);
  state.localSetup = !!(res.ok && res.data?.localSetup);
  const banner = document.getElementById('setup-remote-banner');
  if (state.needsSetup && !state.localSetup) {
    banner.textContent = res.data?.message || '系統還沒有管理員。請到伺服器這台電腦建立帳號。';
    banner.classList.remove('hidden');
    return;
  }
  banner.classList.add('hidden');
  if (state.needsSetup && state.localSetup) openSetupModal();
}

function openSetupModal() {
  document.getElementById('setup-error').textContent = '';
  document.getElementById('setup-modal').classList.remove('hidden');
  setTimeout(() => document.getElementById('setup-username').focus(), 50);
}

async function submitSetup() {
  const username = document.getElementById('setup-username').value.trim();
  const displayName = document.getElementById('setup-displayname').value.trim();
  const password = document.getElementById('setup-password').value;
  const password2 = document.getElementById('setup-password2').value;
  const errEl = document.getElementById('setup-error');
  errEl.textContent = '';
  if (password !== password2) {
    errEl.textContent = '兩次輸入的密碼不相同。';
    return;
  }

  const res = await apiFetch('/api/setup/admin', {
    method: 'POST',
    body: JSON.stringify({ username, displayName, password })
  });
  if (!res.ok) {
    errEl.textContent = res.data?.error || '無法建立管理員';
    return;
  }

  state.token = res.data.token;
  state.user = res.data.user;
  state.needsSetup = false;
  state.localSetup = false;
  localStorage.setItem('sq_token', state.token);
  document.getElementById('setup-modal').classList.add('hidden');
  showToast(`管理員 ${state.user.displayName} 已建立`);
  renderUserBar();
  await Promise.all([loadProblems(), loadOverview(), loadClasses()]);
  navigateTo('admin');
}

function openLoginModal() {
  if (state.needsSetup && state.localSetup) {
    openSetupModal();
    return;
  }
  document.getElementById('login-error').textContent = '';
  document.getElementById('login-modal').classList.remove('hidden');
  setTimeout(() => document.getElementById('login-username').focus(), 50);
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

async function submitLogin() {
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl = document.getElementById('login-error');
  errEl.textContent = '';

  const res = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password })
  });

  if (!res.ok) {
    errEl.textContent = res.data?.error || '登入失敗';
    return;
  }

  state.token = res.data.token;
  state.user = res.data.user;
  state.mapSelectedIndex = -1;
  window.ScratchAchievements?.resetSessionCache();
  localStorage.setItem('sq_token', state.token);
  closeModal('login-modal');
  showToast(`歡迎回來，${state.user.displayName}！`);
  renderUserBar();
  await Promise.all([loadProblems(), loadOverview(), loadClasses()]);
  navigateTo('quests');
  centerMapOnHero(false);
}

async function logout() {
  await apiFetch('/api/auth/logout', { method: 'POST' });
  state.token = '';
  state.user = null;
  state.mapSelectedIndex = -1;
  window.ScratchAchievements?.resetSessionCache();
  localStorage.removeItem('sq_token');
  renderUserBar();
  await loadProblems();
  navigateTo('quests');
  centerMapOnHero(false);
  showToast('已登出系統');
}

function openPasswordModal() {
  document.getElementById('pw-current').value = '';
  document.getElementById('pw-new').value = '';
  document.getElementById('pw-new2').value = '';
  document.getElementById('pw-error').textContent = '';
  document.getElementById('password-modal').classList.remove('hidden');
  setTimeout(() => document.getElementById('pw-current').focus(), 50);
}

async function submitChangePassword() {
  const currentPassword = document.getElementById('pw-current').value;
  const newPassword = document.getElementById('pw-new').value;
  const confirmPassword = document.getElementById('pw-new2').value;
  const errEl = document.getElementById('pw-error');
  errEl.textContent = '';
  if (newPassword !== confirmPassword) {
    errEl.textContent = '兩次輸入的新密碼不相同。';
    return;
  }
  const res = await apiFetch('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword })
  });
  if (!res.ok) {
    errEl.textContent = res.data?.error || '無法變更密碼';
    return;
  }
  closeModal('password-modal');
  showToast('密碼已更新');
}

// ==================== NAVIGATION ====================
function navigateTo(view, options) {
  const views = ['quests', 'arena', 'achievements', 'status', 'leaderboard', 'teacher', 'admin'];
  views.forEach(v => document.getElementById(`view-${v}`).classList.toggle('hidden', v !== view));
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === view || (view === 'arena' && btn.dataset.view === 'quests'));
  });

  toggleHeroCardPopup(false);
  syncViewportMapLayout(view === 'quests');

  if (view === 'quests') {
    if (!options?.keepCitadel) leaveCitadelDungeon();
    else renderCitadelDungeon();
    loadProblems();
    window.ScratchAudio?.setZoneBgm(state.mapCurrentZone || 0);
    setTimeout(() => window.ScratchWorld3D?.resize(), 60);
  }
  if (view === 'achievements') window.ScratchAchievements?.renderPage();
  if (view === 'status') loadSubmissionsView();
  if (view === 'leaderboard') loadLeaderboardView();
  if (view === 'teacher') initTeacherConsole();
  if (view === 'admin') initAdminConsole();
}

async function loadSystemSettings() {
  const res = await apiFetch('/api/settings');
  if (res.ok && res.data) {
    state.settings = res.data;
    applySiteBranding();
  }
}

function applySiteBranding() {
  const siteName = state.settings?.siteName || '大橋國中Scratch英雄傳';
  const navTitle = document.getElementById('nav-brand-title');
  if (navTitle) navTitle.textContent = siteName;
  const loginTitle = document.getElementById('login-modal-title');
  if (loginTitle) loginTitle.textContent = `🔑 登入 ${siteName}`;
  document.title = `${siteName} — 國中 Scratch 自動評測平台`;
}

async function loadOverview() {
  const res = await apiFetch('/api/stats/overview');
  if (res.ok && res.data) {
    document.getElementById('stat-total-subs').textContent = res.data.totalSubmissions;
    document.getElementById('stat-ac-rate').textContent = `${res.data.acRate}%`;
  }
}

async function loadClasses() {
  const res = await apiFetch('/api/classes');
  if (!res.ok) return;
  state.classes = res.data || [];
  const selectIds = ['status-class-filter', 'lb-class-filter', 'tm-class-filter', 'matrix-class-filter', 'progress-class-filter'];
  selectIds.forEach(sid => {
    const sel = document.getElementById(sid);
    if (!sel) return;
    const prev = sel.value;
    const defaultOpt = sid === 'lb-class-filter' ? '全校排名' : '全部班級';
    sel.innerHTML = `<option value="">${defaultOpt}</option>` +
      state.classes.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (state.classes.includes(prev)) sel.value = prev;
  });
  ['batch-class', 'csv-class', 'um-class-select'].forEach(id => fillClassPicker(id));
}

function fillClassPicker(id) {
  const sel = document.getElementById(id);
  if (!sel) return;
  const prev = sel.value;
  const blank = id === 'um-class-select' ? '請選擇班級' : '請選擇班級';
  sel.innerHTML = `<option value="">${blank}</option>` +
    state.classes.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  if (state.classes.includes(prev)) sel.value = prev;
}

// ==================== QUEST MAP & FANTASY CONTINENT OVERWORLD ====================
const MAP_WIDTH = 3800;
const MAP_HEIGHT = 620;
const REGION_WIDTH = 950;

const WORLD_ZONES = [
  { idx: 0, tier: 'Beginner', name: '🌿 晨曦精靈森域', diffLabel: '🌱 入門', diffCss: 'diff-Beginner' },
  { idx: 1, tier: 'Basic', name: '💎 琉璃星砂群島', diffLabel: '⚔️ 基礎', diffCss: 'diff-Basic' },
  { idx: 2, tier: 'Intermediate', name: '⚙️ 赤焰機巧城塞', diffLabel: '🔥 進階', diffCss: 'diff-Intermediate' },
  { idx: 3, tier: 'Advanced', name: '🌌 蒼穹星界聖域', diffLabel: '👑 高階', diffCss: 'diff-Advanced' }
];

// Organic winding adventure trails per region (20 stages each, dx in 0..950, y in 135..500)
const REGION_WAYPOINTS = [
  // Region 0: 晨曦精靈森域 (Winds through glades, river & World Tree)
  [
    [72, 465], [130, 375], [105, 270], [175, 185], [270, 155],
    [355, 225], [305, 330], [255, 435], [365, 490], [470, 425],
    [455, 320], [495, 210], [600, 160], [685, 240], [630, 345],
    [665, 455], [765, 485], [840, 390], [805, 285], [888, 360]
  ],
  // Region 1: 琉璃星砂群島 (Island-hopping across turquoise lagoon)
  [
    [62, 360], [135, 455], [240, 480], [315, 390], [245, 285],
    [195, 185], [300, 140], [410, 195], [460, 295], [430, 405],
    [525, 485], [635, 445], [610, 335], [565, 230], [650, 145],
    [760, 165], [820, 260], [765, 365], [830, 460], [892, 375]
  ],
  // Region 2: 赤焰機巧城塞 (Magma canyons & rotating clockwork terraces)
  [
    [62, 375], [130, 275], [100, 175], [205, 140], [300, 205],
    [255, 310], [225, 420], [325, 485], [435, 440], [445, 325],
    [415, 215], [515, 150], [620, 205], [580, 315], [635, 425],
    [745, 475], [825, 385], [760, 280], [825, 185], [892, 255]
  ],
  // Region 3: 蒼穹星界聖域 (Floating astral islands ascending to A20 Throne)
  [
    [62, 255], [135, 360], [110, 465], [220, 490], [315, 405],
    [260, 295], [235, 190], [340, 145], [440, 210], [415, 325],
    [485, 430], [600, 475], [680, 385], [610, 275], [565, 175],
    [670, 135], [775, 195], [755, 315], [835, 245], [888, 150]
  ]
];

async function loadProblems() {
  const res = await apiFetch('/api/problems');
  if (res.ok) {
    state.problems = res.data || [];
    renderWorldMap();
    renderProblemGrid();
    renderUserBar();
    if (document.getElementById('citadel-dungeon') && !document.getElementById('citadel-dungeon').classList.contains('hidden')) {
      renderCitadelDungeon();
    }
    const sel = document.getElementById('arena-problem-select');
    if (sel) {
      sel.innerHTML = state.problems.map(p =>
        `<option value="${p.id}">${escapeHtml(p.code)} - ${escapeHtml(p.title)}</option>`
      ).join('');
    }
  }
}

function syncViewportMapLayout(isQuestsView = true) {
  const isMapMode = Boolean(isQuestsView && state.questViewMode === 'map');
  document.body.classList.toggle('map-mode-active', isMapMode);
  const qSection = document.getElementById('view-quests');
  if (qSection) qSection.classList.toggle('is-map-mode', isMapMode);
  if (isMapMode) {
    requestAnimationFrame(() => window.ScratchWorld3D?.resize());
  }
}

function toggleHeroCardPopup(forceOrEvent) {
  if (forceOrEvent && typeof forceOrEvent === 'object' && typeof forceOrEvent.stopPropagation === 'function') {
    forceOrEvent.stopPropagation();
  }
  const card = document.getElementById('hero-banner-card');
  const caret = document.getElementById('hero-card-caret');
  if (!card) return;
  const shouldOpen = typeof forceOrEvent === 'boolean'
    ? forceOrEvent
    : card.classList.contains('hidden');
  card.classList.toggle('hidden', !shouldOpen);
  if (caret) caret.textContent = shouldOpen ? '▴' : '▾';
}

function toggleStageHudMinimize(forceState) {
  const hud = document.getElementById('map-stage-hud');
  const btn = document.getElementById('btn-toggle-stage-hud');
  if (!hud) return;
  const shouldMin = typeof forceState === 'boolean'
    ? forceState
    : !hud.classList.contains('minimized');
  hud.classList.toggle('minimized', shouldMin);
  if (btn) btn.textContent = shouldMin ? '🔼 展開卡片' : '🗕 縮小';
}

function toggleMinimapDock(forceState) {
  const dock = document.getElementById('minimap-floating-dock');
  const btn = document.getElementById('btn-toggle-minimap');
  if (!dock) return;
  const shouldCollapse = typeof forceState === 'boolean'
    ? forceState
    : !dock.classList.contains('collapsed');
  dock.classList.toggle('collapsed', shouldCollapse);
  if (btn) btn.textContent = shouldCollapse ? '🧭 雷達 ▲' : '🧭 大陸雷達 ▾';
}

function toggleCamHintPill() {
  const hint = document.getElementById('cam-hint-pill');
  if (!hint) return;
  hint.classList.toggle('collapsed');
}

function toggleCamControls() {
  const ctrls = document.getElementById('cam-3d-controls');
  const btn = document.getElementById('btn-toggle-cam-ctrls');
  if (!ctrls) return;
  const isCollapsed = ctrls.classList.toggle('collapsed');
  if (btn) btn.textContent = isCollapsed ? '🎥 視角 ▴' : '🎥 視角 ▾';
}

function setQuestViewMode(mode) {
  state.questViewMode = mode;
  const isMap = mode === 'map';
  document.getElementById('world-map-wrapper').classList.toggle('hidden', !isMap);
  document.getElementById('world-zone-bar').classList.toggle('hidden', !isMap);
  document.getElementById('quest-list-wrapper').classList.toggle('hidden', isMap);
  document.getElementById('btn-mode-worldmap').className = isMap ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm';
  document.getElementById('btn-mode-cardgrid').className = !isMap ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm';
  syncViewportMapLayout(true);
  if (isMap) {
    renderWorldMap();
    setTimeout(() => window.ScratchWorld3D?.resize(), 60);
  } else {
    renderProblemGrid();
  }
}

function computeWorldMapNodes(allProblems) {
  const problems = mainProblemList(allProblems);
  const tierGroups = [
    problems.filter(p => p.difficulty === 'Beginner'),
    problems.filter(p => p.difficulty === 'Basic'),
    problems.filter(p => p.difficulty === 'Intermediate'),
    problems.filter(p => p.difficulty === 'Advanced')
  ];

  const nodes = [];
  tierGroups.forEach((group, z) => {
    const pts = REGION_WAYPOINTS[z] || REGION_WAYPOINTS[0];
    group.forEach((p, i) => {
      const pt = pts[i % pts.length];
      const x = Math.round(z * REGION_WIDTH + pt[0]);
      const y = Math.round(pt[1]);
      nodes.push({
        problem: p,
        idx: nodes.length,
        zone: z,
        stageInZone: i + 1,
        x,
        y,
        isBoss: i === 9 || i === 19 || i === group.length - 1
      });
    });
  });

  // Fallback for any teacher-added custom problems beyond the 20 per tier
  const mappedIds = new Set(nodes.map(n => n.problem.id));
  const extras = problems.filter(p => !mappedIds.has(p.id));
  extras.forEach((p, k) => {
    nodes.push({
      problem: p,
      idx: nodes.length,
      zone: 3,
      stageInZone: 21 + k,
      x: 3738,
      y: 230 + ((k + 1) * 75) % 260,
      isBoss: false
    });
  });

  return nodes;
}

function renderWorldMap() {
  const nodes = computeWorldMapNodes(state.problems);
  state.mapNodes = nodes;

  if (nodes.length === 0) return;

  // Initialize hero position to first unsolved stage (or 0 if all solved)
  if (state.mapSelectedIndex < 0 || state.mapSelectedIndex >= nodes.length) {
    const nextIdx = nodes.findIndex(n => n.problem.userBestVerdict !== 'AC');
    state.mapSelectedIndex = nextIdx >= 0 ? nextIdx : 0;
  }

  // Update Zone progress counters (0/20 .. 20/20)
  for (let z = 0; z < 4; z++) {
    const zNodes = nodes.filter(n => n.zone === z);
    const acCount = zNodes.filter(n => n.problem.userBestVerdict === 'AC').length;
    const el = document.getElementById(`zone-prog-${z}`);
    if (el) el.textContent = `${acCount}/${zNodes.length}`;
  }

  const vp = document.getElementById('world-map-viewport');
  const overlay = document.getElementById('world-map-nodes');
  if (window.ScratchWorld3D && vp && overlay) {
    window.ScratchWorld3D.init(vp, overlay);
    window.ScratchWorld3D.updateWorld(nodes, state.mapSelectedIndex);
  }

  positionHeroAt(state.mapSelectedIndex, false);
  updateStageHud();
  renderMiniMap();
  updateMinimapViewport();
  renderAchievements();
}

function renderMiniMap() {
  const dotsEl = document.getElementById('minimap-dots');
  if (!dotsEl || !state.mapNodes.length) return;
  dotsEl.innerHTML = state.mapNodes.map(n => {
    const isAc = n.problem.userBestVerdict === 'AC';
    const isCur = n.idx === state.mapSelectedIndex;
    const leftPct = (n.x / MAP_WIDTH) * 100;
    const topPct = (n.y / MAP_HEIGHT) * 100;
    const cls = ['minimap-dot', isAc ? 'ac' : '', isCur ? 'cur' : ''].filter(Boolean).join(' ');
    return `<span class="${cls}" style="left:${leftPct.toFixed(2)}%;top:${topPct.toFixed(2)}%;"></span>`;
  }).join('');
}

function updateMinimapViewport() {
  const box = document.getElementById('minimap-viewport-box');
  if (!box) return;
  if (state.mapOverviewZoom) {
    box.style.left = '0%';
    box.style.width = '100%';
    return;
  }
  if (window.ScratchWorld3D) {
    const win = window.ScratchWorld3D.getNormalizedCameraWindow();
    const wPct = Math.max(10, Math.min(100, win.widthRatio * 100));
    const leftPct = Math.max(0, Math.min(100 - wPct, win.centerRatio * 100 - wPct / 2));
    box.style.left = `${leftPct.toFixed(2)}%`;
    box.style.width = `${wPct.toFixed(2)}%`;

    if (win.zone !== state.mapCurrentZone) {
      state.mapCurrentZone = win.zone;
      window.ScratchAudio?.setZoneBgm(win.zone);
      document.querySelectorAll('.zone-pill-btn').forEach(b => {
        b.classList.toggle('active', Number(b.dataset.zone) === win.zone);
      });
    }
  }
}

window.syncMinimapFrom3D = updateMinimapViewport;

function positionHeroAt(idx, walking = false) {
  const n = state.mapNodes[idx];
  if (!n) return;
  if (walking) {
    window.ScratchAudio?.playStep(idx);
  }
  if (window.ScratchWorld3D) {
    window.ScratchWorld3D.moveHeroTo(idx, walking);
  }
  document.querySelectorAll('.zone-pill-btn').forEach(b => {
    b.classList.toggle('active', Number(b.dataset.zone) === n.zone);
  });
  renderMiniMap();
  updateMinimapViewport();
}

function updateStageHud() {
  const n = state.mapNodes[state.mapSelectedIndex];
  if (!n) return;
  const p = n.problem;
  const zoneInfo = WORLD_ZONES[n.zone] || WORLD_ZONES[0];

  document.getElementById('hud-code').textContent = p.code;
  const zb = document.getElementById('hud-zone-badge');
  zb.textContent = zoneInfo.name;
  zb.className = `diff-badge ${zoneInfo.diffCss}`;
  document.getElementById('hud-xp').textContent = `+${p.xpReward} XP`;
  document.getElementById('hud-title').textContent = p.title;
  document.getElementById('hud-desc').textContent = p.description;

  const st = document.getElementById('hud-status');
  if (p.userBestVerdict === 'AC') {
    st.className = 'status-tag status-ac';
    st.textContent = '🚩 已升旗通關 (AC)';
  } else if (p.userBestVerdict === 'ATTEMPTED') {
    st.className = 'status-tag status-try';
    st.textContent = `⚔️ 最高 ${p.userBestScore} 分`;
  } else {
    st.className = 'status-tag status-none';
    st.textContent = '未挑戰';
  }
}

function onMapNodeClick(idx) {
  if (state.mapSelectedIndex === idx) {
    enterSelectedMapStage();
    return;
  }
  moveHeroToIndex(idx);
}

function moveHeroByDelta(delta) {
  if (!state.mapNodes.length) return;
  const next = Math.max(0, Math.min(state.mapNodes.length - 1, state.mapSelectedIndex + delta));
  if (next !== state.mapSelectedIndex) {
    moveHeroToIndex(next);
  }
}

function moveHeroToIndex(targetIdx) {
  if (targetIdx < 0 || targetIdx >= state.mapNodes.length) return;
  clearInterval(state.mapWalkTimer);

  const startIdx = state.mapSelectedIndex >= 0 ? state.mapSelectedIndex : 0;
  const dist = Math.abs(targetIdx - startIdx);

  if (dist <= 6 && dist > 1) {
    const stepDir = targetIdx > startIdx ? 1 : -1;
    let cur = startIdx;
    state.mapWalkTimer = setInterval(() => {
      cur += stepDir;
      state.mapSelectedIndex = cur;
      const done = cur === targetIdx;
      positionHeroAt(cur, true);
      updateStageHud();
      if (done) {
        clearInterval(state.mapWalkTimer);
        state.mapWalkTimer = null;
      }
    }, 180);
  } else {
    state.mapSelectedIndex = targetIdx;
    positionHeroAt(targetIdx, true);
    updateStageHud();
  }
}

function enterSelectedMapStage() {
  const n = state.mapNodes[state.mapSelectedIndex];
  if (n && n.problem) {
    openProblemById(n.problem.id);
  }
}

function panToWorldZone(zoneIdx) {
  state.mapOverviewZoom = false;
  const btn = document.getElementById('btn-map-zoom');
  if (btn) btn.textContent = '🔭 3D 大陸全覽';

  state.mapCurrentZone = zoneIdx;
  window.ScratchAudio?.setZoneBgm(zoneIdx);
  window.ScratchAudio?.playZoneSwitch(zoneIdx);
  document.querySelectorAll('.zone-pill-btn').forEach(b => {
    b.classList.toggle('active', Number(b.dataset.zone) === zoneIdx);
  });

  if (window.ScratchWorld3D) {
    window.ScratchWorld3D.panToZone(zoneIdx);
  }

  // Also walk hero to the first un-AC (or first) node of this zone if hero is outside this zone
  const curNode = state.mapNodes[state.mapSelectedIndex];
  if (!curNode || curNode.zone !== zoneIdx) {
    const zoneFirst = state.mapNodes.find(n => n.zone === zoneIdx && n.problem.userBestVerdict !== 'AC')
      || state.mapNodes.find(n => n.zone === zoneIdx);
    if (zoneFirst) {
      state.mapSelectedIndex = zoneFirst.idx;
      positionHeroAt(zoneFirst.idx, false);
      updateStageHud();
    }
  }
  updateMinimapViewport();
}

function centerMapOnHero() {
  state.mapOverviewZoom = false;
  const btn = document.getElementById('btn-map-zoom');
  if (btn) btn.textContent = '🔭 3D 大陸全覽';
  if (window.ScratchWorld3D) {
    window.ScratchWorld3D.focusHero();
  }
  updateMinimapViewport();
}

function toggleMapOverviewZoom() {
  const btn = document.getElementById('btn-map-zoom');
  if (window.ScratchWorld3D) {
    state.mapOverviewZoom = window.ScratchWorld3D.toggleOverview();
  } else {
    state.mapOverviewZoom = !state.mapOverviewZoom;
  }
  if (btn) btn.textContent = state.mapOverviewZoom ? '🔍 還原標準視角' : '🔭 3D 大陸全覽';
  updateMinimapViewport();
}

function setupWorldMapInteractions() {
  const mm = document.getElementById('world-minimap');
  if (mm && !mm._bound) {
    mm._bound = true;
    mm.addEventListener('click', e => {
      const rect = mm.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const worldX = -90 + ratio * 180;
      state.mapOverviewZoom = false;
      const btn = document.getElementById('btn-map-zoom');
      if (btn) btn.textContent = '🔭 3D 大陸全覽';
      if (window.ScratchWorld3D) {
        window.ScratchWorld3D.panToWorldX(worldX);
      }
      updateMinimapViewport();
    });
  }

  const vp = document.getElementById('world-map-viewport');
  if (vp && typeof ResizeObserver !== 'undefined' && !vp._roBound) {
    vp._roBound = true;
    const ro = new ResizeObserver(() => window.ScratchWorld3D?.resize());
    ro.observe(vp);
  }

  if (document._mapKeysBound) return;
  document._mapKeysBound = true;

  // Click outside Hero popup card closes it cleanly without shifting map
  document.addEventListener('click', e => {
    const card = document.getElementById('hero-banner-card');
    const trigger = document.getElementById('btn-toggle-hero-card');
    if (!card || card.classList.contains('hidden')) return;
    if (card.contains(e.target) || (trigger && trigger.contains(e.target))) return;
    toggleHeroCardPopup(false);
  });

  // Arrow keys, Escape & Enter navigation on Quest Map
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      toggleHeroCardPopup(false);
    }
    if (state.questViewMode !== 'map') return;
    if (document.getElementById('view-quests').classList.contains('hidden')) return;
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    const anyModalOpen = Array.from(document.querySelectorAll('.modal-backdrop')).some(m => !m.classList.contains('hidden'));
    if (anyModalOpen) return;

    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      moveHeroByDelta(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      moveHeroByDelta(-1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      enterSelectedMapStage();
    }
  });
}

function setTierFilter(tier) {
  state.currentTier = tier;
  document.querySelectorAll('.tier-tab').forEach(b => b.classList.toggle('active', b.dataset.tier === tier));
  renderProblemGrid();
}

function renderProblemGrid() {
  const grid = document.getElementById('problem-grid');
  const q = (document.getElementById('quest-search')?.value || '').trim().toLowerCase();
  const statusFilter = document.getElementById('quest-status-filter')?.value || '';

  const filtered = mainProblemList().filter(p => {
    if (state.currentTier && p.difficulty !== state.currentTier) return false;
    if (statusFilter === 'AC' && p.userBestVerdict !== 'AC') return false;
    if (statusFilter === 'TODO' && p.userBestVerdict === 'AC') return false;
    if (q) {
      const hay = `${p.code} ${p.title} ${p.category} ${p.description}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;color:var(--text-muted);">找不到符合條件的關卡，換個條件試試看！</div>`;
    return;
  }

  grid.innerHTML = filtered.map(p => {
    const diff = DIFF_MAP[p.difficulty] || { label: p.difficulty, css: 'diff-Beginner' };
    const isAc = p.userBestVerdict === 'AC';
    const statusHtml = isAc
      ? `<span class="status-tag status-ac">✅ 已破關 AC</span>`
      : p.userBestVerdict === 'ATTEMPTED'
        ? `<span class="status-tag status-try">⚔️ 最高 ${p.userBestScore} 分</span>`
        : `<span class="status-tag status-none">未挑戰</span>`;
    const passRate = p.totalSubmissions > 0 ? Math.round(p.acSubmissions * 100 / p.totalSubmissions) : 0;

    return `
      <div class="problem-card ${isAc ? 'solved' : ''}" onclick="openProblemById(${p.id})">
        <div class="prob-top">
          <div>
            <span class="prob-code">${escapeHtml(p.code)}</span>
            <span class="diff-badge ${diff.css}">${diff.label}</span>
          </div>
          ${statusHtml}
        </div>
        <h3 class="prob-title">${escapeHtml(p.title)}</h3>
        <p class="prob-desc">${escapeHtml(p.description)}</p>
        <div class="prob-meta">
          <span style="color:var(--text-muted);font-weight:700;">🏷️ ${escapeHtml(p.category)}</span>
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="color:var(--text-muted);font-size:0.78rem;">通過率 ${passRate}%</span>
            <span class="xp-pill">+${p.xpReward} XP</span>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function quickStartNextProblem() {
  const problems = mainProblemList();
  if (problems.length === 0) return;
  const next = problems.find(p => p.userBestVerdict !== 'AC') || problems[0];
  openProblemById(next.id);
}

const CITADEL_LABELS = {
  C01: '城門開了',
  C02: '早晨晚上',
  C03: '帶名字',
  C04: '一人傳令',
  C05: '連敲三聲',
  C06: '看分數'
};

function citadelNodeState(problem) {
  if (problem.userBestVerdict === 'AC') return 'ac';
  if (problem.userBestVerdict === 'ATTEMPTED') return 'try';
  return 'none';
}

function enterCitadelDungeon() {
  window.ScratchAudio?.playMonsterPoke('clockwork');
  navigateTo('quests', { keepCitadel: true });
}

function leaveCitadelDungeon() {
  document.getElementById('citadel-dungeon')?.classList.add('hidden');
}

function renderCitadelDungeon() {
  const root = document.getElementById('citadel-dungeon');
  const path = document.getElementById('citadel-path');
  const summary = document.getElementById('citadel-progress');
  if (!root || !path) return;
  root.classList.remove('hidden');
  const stages = citadelProblemList();
  const passed = stages.filter(problem => problem.userBestVerdict === 'AC').length;
  if (summary) summary.textContent = stages.length ? `已通過 ${passed} / ${stages.length}` : '密室關卡載入中';
  path.innerHTML = stages.map((problem, index) => {
    const stateName = citadelNodeState(problem);
    const line = index < stages.length - 1 ? '<span class="citadel-line"></span>' : '';
    const label = CITADEL_LABELS[problem.code] || problem.title;
    return `
      <button type="button" class="citadel-gate" onclick="openProblemById(${problem.id})">
        <span class="prog-dot ${stateName} citadel-dot"></span>
        <span class="citadel-code">${escapeHtml(problem.code)}</span>
        <span class="citadel-label">${escapeHtml(label)}</span>
      </button>
      ${line}
    `;
  }).join('');
}

// ==================== PROBLEM JUDGE ARENA ====================
function openProblemById(id) {
  const p = state.problems.find(x => x.id === id);
  if (!p) return;
  const nodeIdx = state.mapNodes.findIndex(n => n.problem.id === id);
  if (nodeIdx >= 0) state.mapSelectedIndex = nodeIdx;
  state.currentProblem = p;
  state.selectedFile = null;
  document.getElementById('selected-file-label').textContent = '尚未選擇檔案';
  document.getElementById('sb3-file-input').value = '';
  document.getElementById('arena-verdict-container').classList.add('hidden');
  document.getElementById('arena-verdict-container').innerHTML = '';

  const backBtn = document.getElementById('arena-back-btn');
  if (backBtn) {
    const inCitadel = isCitadelProblem(p);
    backBtn.textContent = inCitadel ? '← 返回傳令密室' : '← 返回闖關地圖';
    backBtn.onclick = () => navigateTo('quests', inCitadel ? { keepCitadel: true } : undefined);
  }

  const diff = DIFF_MAP[p.difficulty] || { label: p.difficulty, css: 'diff-Beginner' };
  document.getElementById('arena-code').textContent = p.code;
  const diffEl = document.getElementById('arena-diff');
  diffEl.textContent = diff.label;
  diffEl.className = `diff-badge ${diff.css}`;
  document.getElementById('arena-xp').textContent = `+${p.xpReward} XP`;
  document.getElementById('arena-title').textContent = p.title;
  document.getElementById('arena-story').textContent = p.story;
  document.getElementById('arena-desc').textContent = p.description;
  document.getElementById('arena-input').textContent = p.inputSpec;
  document.getElementById('arena-output').textContent = p.outputSpec;
  document.getElementById('arena-download-starter').href = `/api/problems/${p.id}/starter.sb3`;
  document.getElementById('arena-problem-select').value = String(p.id);

  const stEl = document.getElementById('arena-user-status');
  if (p.userBestVerdict === 'AC') {
    stEl.className = 'status-tag status-ac';
    stEl.textContent = '✅ 已破關 AC';
  } else if (p.userBestVerdict === 'ATTEMPTED') {
    stEl.className = 'status-tag status-try';
    stEl.textContent = `最高 ${p.userBestScore} 分`;
  } else {
    stEl.className = 'status-tag status-none';
    stEl.textContent = '尚未通關';
  }

  // Seal hints by default so True Kung Fu runs keep 100 pts (125% XP)
  let hints = [];
  try { hints = JSON.parse(p.hintBlocksJson || '[]'); } catch { hints = []; }
  resetStageAssistState();
  renderArenaHintsSection(p, hints);

  // Trigger interactive SLG character dialogue theater
  window.ScratchSlgTheater?.openStage(p, hints);

  // Reset studio steps
  state.studioSteps = [];
  renderStudioWorkspace();

  window.ScratchAudio?.playEnterStage();
  window.ScratchAudio?.setZoneBgm('arena');
  navigateTo('arena');
}

function resetStageAssistState() {
  state.stageAssist = {
    hintBoxOpened: false,
    tacticAsked: false,
    samplesAsked: false,
    summonTier: 0
  };
  renderMasteryBar();
}

function computeEffectiveAssistProfile() {
  const a = state.stageAssist || {};
  const hintCount = (a.hintBoxOpened ? 1 : 0) + (a.tacticAsked ? 1 : 0) + (a.samplesAsked ? 1 : 0);
  const hintCap = Math.max(85, 100 - hintCount * 5);
  const summonCaps = [100, 85, 70, 50];
  const summonCap = summonCaps[a.summonTier || 0] ?? 100;
  const scoreCap = Math.min(hintCap, summonCap);

  let rank = 'S+';
  let rankCss = 'rank-Splus';
  let title = '👑 S+ 真功夫無雙';
  let xpPct = 125;
  let assistTag = '👑 真功夫零提示';

  if (a.summonTier === 3 || scoreCap < 70) {
    rank = 'C';
    rankCss = 'rank-C';
    title = '☄️ C 導師助攻・大絕招';
    xpPct = 40;
    assistTag = '🤝 導師助攻：大絕招（上限 50 分）';
  } else if (a.summonTier === 2 || scoreCap < 80) {
    rank = 'B';
    rankCss = 'rank-B';
    title = '⚔️ B 導師助攻・普通攻擊';
    xpPct = 70;
    assistTag = hintCount > 0 ? `🤝 導師助攻：普通攻擊 + ${hintCount} 項提示` : '🤝 導師助攻：普通攻擊（上限 70 分）';
  } else if (a.summonTier === 1 || scoreCap < 90) {
    rank = 'A';
    rankCss = 'rank-A';
    title = a.summonTier === 1 ? '🗡️ A 導師助攻・小打一下' : '💡 A 借用多項錦囊';
    xpPct = 85;
    assistTag = a.summonTier === 1
      ? (hintCount > 0 ? `🤝 導師助攻：小打一下 + ${hintCount} 項提示` : '🤝 導師助攻：小打一下（上限 85 分）')
      : `💡 借用 ${hintCount} 項錦囊提示`;
  } else if (hintCount > 0) {
    rank = 'S';
    rankCss = 'rank-S';
    title = '🌟 S 智略自力突破';
    xpPct = 100;
    assistTag = `🔍 借用 ${hintCount} 項策略提示`;
  }

  return { scoreCap, hintCount, summonTier: a.summonTier || 0, rank, rankCss, title, xpPct, assistTag };
}

function renderMasteryBar() {
  const bar = document.getElementById('arena-mastery-bar');
  if (!bar) return;
  const prof = computeEffectiveAssistProfile();
  bar.className = `arena-mastery-bar ${prof.rankCss}`;
  const isPure = prof.rank === 'S+';
  bar.innerHTML = `
    <div>
      <div class="mastery-rank-pill">${escapeHtml(prof.title)} · 得分上限 <strong>${prof.scoreCap} 分</strong> · XP 倍率 <strong>${prof.xpPct}%</strong></div>
      <div class="mastery-meta-text">${
        isPure
          ? '目前維持零提示真功夫！完全靠自己破關可賺取 125% 額外經驗值加成！'
          : `目前判定：${escapeHtml(prof.assistTag)}。可隨時點擊右側按鈕清空支援、重新挑戰真功夫！`
      }</div>
    </div>
    ${isPure ? `<span class="rank-grade-badge">MAX 100 分</span>` : `<button type="button" class="btn btn-ghost btn-sm" onclick="resetStageToTrueKungFu()">🥋 重置為真功夫 (100分)</button>`}
  `;
}

function renderArenaHintsSection(p, hints) {
  const el = document.getElementById('arena-hints');
  if (!el || !p) return;
  if (state.stageAssist?.hintBoxOpened) {
    el.innerHTML = buildQuestHintGuide(p, hints);
    return;
  }
  el.innerHTML = `
    <div class="quest-hint-sealed">
      <div>
        <strong style="color:#312e81;">🔒 魔導師闖關錦囊已封印（真功夫保護中）</strong>
        <div style="font-size:0.8rem;color:#475569;margin-top:2px;">不拆閱可直接維持 100 分與 125% XP 加成；若需要查看核心積木與策略提示可點擊右側拆閱。</div>
      </div>
      <button type="button" class="btn btn-primary btn-sm" id="btn-reveal-hints" onclick="unlockQuestHintBox()">🔓 拆閱闖關提示 (-5分)</button>
    </div>
  `;
}

function unlockQuestHintBox() {
  if (!state.currentProblem) return;
  state.stageAssist.hintBoxOpened = true;
  let hints = [];
  try { hints = JSON.parse(state.currentProblem.hintBlocksJson || '[]'); } catch { hints = []; }
  window.ScratchAudio?.playMonsterPoke('chest');
  renderArenaHintsSection(state.currentProblem, hints);
  renderMasteryBar();
  showToast('已拆閱魔導師闖關提示（本關得分上限調整）');
}

function recordStageHintUsage(kind) {
  if (!state.stageAssist) resetStageAssistState();
  if (kind === 'tactic' && !state.stageAssist.tacticAsked) {
    state.stageAssist.tacticAsked = true;
    renderMasteryBar();
  } else if (kind === 'samples' && !state.stageAssist.samplesAsked) {
    state.stageAssist.samplesAsked = true;
    renderMasteryBar();
  }
}

function resetStageToTrueKungFu() {
  resetStageAssistState();
  state.studioSteps = [];
  renderStudioWorkspace();
  if (state.currentProblem) {
    let hints = [];
    try { hints = JSON.parse(state.currentProblem.hintBlocksJson || '[]'); } catch { hints = []; }
    renderArenaHintsSection(state.currentProblem, hints);
    window.ScratchSlgTheater?.openStage(state.currentProblem, hints);
  }
  showToast('🥋 已重置為真功夫零提示挑戰狀態（滿分 100 分 · 125% XP）！');
}

function buildQuestHintGuide(p, hints) {
  let rules = {};
  try { rules = JSON.parse(p.judgeRulesJson || '{}'); } catch { rules = {}; }

  const opcodes = rules.RequiredOpcodes || rules.requiredOpcodes || [];
  const nesting = rules.RequiredNesting || rules.requiredNesting || [];
  const testCases = rules.TestCases || rules.testCases || [];
  const minBlocks = rules.MinBlocks || rules.minBlocks || 0;

  let actionTip = '接上「當 ⚑ 被點擊」作為起手式，並搭配下方關鍵積木完成邏輯組裝。';
  if (nesting.length > 0) {
    actionTip = nesting[0].Description || nesting[0].description || actionTip;
  } else if (testCases.some(tc => (tc.CheckType || tc.checkType) === 'ExecutionPosition')) {
    actionTip = '移動完成後請維持角色停留在目標座標；建議起始點可搭配「定位到 x:(0) y:(0)」。';
  } else if (opcodes.includes('sensing_askandwait')) {
    actionTip = '先用「詢問並等待」接收輸入，再以「(詢問的答案)」搭配運算或判斷積木「說出」結果！';
  } else if (testCases.some(tc => (tc.CheckType || tc.checkType) === 'ExecutionSayExact')) {
    actionTip = '最後「說出」的文字或計算數值必須完全符合預期，注意不要多出額外字元。';
  }

  const minNote = minBlocks > 1 ? ` · 最少積木數：${minBlocks}` : '';
  const blocksHtml = hints.length > 0
    ? hints.map(h => {
        const cat = h.category || h.Category || 'motion';
        const lbl = h.label || h.Label || '';
        const op = h.opcode || h.Opcode || '';
        return `<span class="scratch-block-pill blk-${escapeHtml(cat)}" title="${escapeHtml(op)}">${escapeHtml(lbl)}</span>`;
      }).join('')
    : `<span style="font-size:0.82rem;color:var(--text-muted);">此關卡不限定特定積木，可自由發揮解題！</span>`;

  return `
    <div class="quest-hint-tip">
      <strong>🧙‍♂️ 魔導師闖關錦囊（${escapeHtml(p.category || '核心邏輯')}${escapeHtml(minNote)}）：</strong><br />
      <span>${escapeHtml(actionTip)}</span>
    </div>
    <div class="quest-hint-blocks">${blocksHtml}</div>
  `;
}

function switchSubmitMode(mode) {
  document.getElementById('tab-mode-upload').classList.toggle('active', mode === 'upload');
  document.getElementById('tab-mode-studio').classList.toggle('active', mode === 'studio');
  document.getElementById('panel-upload').classList.toggle('hidden', mode !== 'upload');
  document.getElementById('panel-studio').classList.toggle('hidden', mode !== 'studio');
}

function setupDropzone() {
  const dz = document.getElementById('sb3-dropzone');
  if (!dz) return;
  dz.addEventListener('dragover', e => {
    e.preventDefault();
    dz.classList.add('dragover');
  });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', e => {
    e.preventDefault();
    dz.classList.remove('dragover');
    if (e.dataTransfer.files?.length > 0) {
      onFileSelected(e.dataTransfer.files[0]);
    }
  });
}

function onFileSelected(file) {
  if (!file) return;
  state.selectedFile = file;
  const kb = (file.size / 1024).toFixed(1);
  document.getElementById('selected-file-label').innerHTML =
    `<strong style="color:#1d4ed8;">已選擇：${escapeHtml(file.name)}</strong> (${kb} KB)`;
}

async function submitUploadedFile() {
  if (!state.user) {
    openLoginModal();
    showToast('請先登入後再送出評測！');
    return;
  }
  if (!state.currentProblem) return;
  if (!state.selectedFile) {
    showToast('請先選擇要上傳的 .sb3 或 project.json 檔案！');
    return;
  }

  const btn = document.getElementById('btn-submit-file');
  btn.disabled = true;
  btn.textContent = '⏳ 自動評測中...';

  try {
    const fd = new FormData();
    fd.append('problemId', String(state.currentProblem.id));
    fd.append('file', state.selectedFile);
    const prof = computeEffectiveAssistProfile();
    fd.append('scoreCap', String(prof.scoreCap));
    fd.append('assistTag', prof.assistTag);

    const res = await apiFetch('/api/submissions/upload', { method: 'POST', body: fd });
    if (!res.ok) {
      showToast(res.data?.error || '評測發生錯誤');
      return;
    }
    handleJudgeSuccess(res.data);
  } finally {
    btn.disabled = false;
    btn.textContent = '⚡ 送出自動評測';
  }
}

// ==================== INTERACTIVE SCRATCH BLOCK STUDIO ====================
const BLOCK_META = {
  say: { label: '說出', color: 'var(--scratch-purple)', params: ['內容文字'] },
  say_var: { label: '說出變數', color: 'var(--scratch-purple)', params: ['變數名稱'] },
  say_expr: { label: '說出運算式', color: 'var(--scratch-purple)', params: ['運算式'] },
  say_answer: { label: '說出 (詢問的答案)', color: 'var(--scratch-purple)', params: [] },
  ask: { label: '詢問並等待', color: 'var(--scratch-sensing)', params: ['問題文字'] },
  goto: { label: '定位到', color: 'var(--scratch-blue)', params: ['X', 'Y'] },
  move: { label: '移動步數', color: 'var(--scratch-blue)', params: ['步數'] },
  turn_right: { label: '右轉角度', color: 'var(--scratch-blue)', params: ['角度'] },
  turn_left: { label: '左轉角度', color: 'var(--scratch-blue)', params: ['角度'] },
  change_x: { label: 'x 改變', color: 'var(--scratch-blue)', params: ['dx'] },
  change_y: { label: 'y 改變', color: 'var(--scratch-blue)', params: ['dy'] },
  set_x: { label: 'x 設為', color: 'var(--scratch-blue)', params: ['X'] },
  set_y: { label: 'y 設為', color: 'var(--scratch-blue)', params: ['Y'] },
  set_var: { label: '變數設為', color: 'var(--scratch-var)', params: ['變數', '數值或算式'] },
  change_var: { label: '變數改變', color: 'var(--scratch-var)', params: ['變數', '增量'] },
  delete_all_list: { label: '刪除清單所有項目', color: 'var(--scratch-list)', params: ['清單名'] },
  add_list: { label: '新增到清單', color: 'var(--scratch-list)', params: ['清單名', '項目'] },
  repeat_start: { label: '重複次數 {', color: 'var(--scratch-control)', params: ['次數'] },
  repeat_until_start: { label: '重複直到 {', color: 'var(--scratch-control)', params: ['停止條件'] },
  if_start: { label: '如果條件成立 {', color: 'var(--scratch-control)', params: ['條件式'] },
  if_else_start: { label: '如果條件成立 (雙向) {', color: 'var(--scratch-control)', params: ['條件式'] },
  else: { label: '} 否則 {', color: 'var(--scratch-control)', params: [] },
  end_block: { label: '} 結束區塊', color: '#d97706', params: [] }
};

function addStudioStep(type, p1 = '', p2 = '', p3 = '') {
  state.studioSteps.push({ type, param1: p1, param2: p2, param3: p3 });
  window.ScratchAudio?.playBlockSnap();
  renderStudioWorkspace();
}

function toggleStudioAssistMenu(event) {
  if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
  const menu = document.getElementById('studio-assist-menu');
  const other = document.getElementById('slg-assist-menu');
  if (other) other.classList.add('hidden');
  if (menu) menu.classList.toggle('hidden');
}

function selectStudioAssistTier(tier) {
  const menu = document.getElementById('studio-assist-menu');
  if (menu) menu.classList.add('hidden');
  summonStarterByTier(tier);
}

function closeAllAssistMenus() {
  document.getElementById('slg-assist-menu')?.classList.add('hidden');
  document.getElementById('studio-assist-menu')?.classList.add('hidden');
}

document.addEventListener('click', e => {
  if (!e.target.closest?.('.mentor-assist-dropdown')) {
    closeAllAssistMenus();
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeAllAssistMenus();
    closeModal('judge-guide-modal');
  }
});

function summonStarterByTier(tier = 2) {
  if (!state.currentProblem) return;
  try {
    const cfg = JSON.parse(state.currentProblem.starterConfigJson || '{}');
    const rawSteps = (cfg.recommendedSteps || []).map(s => ({
      type: s.Type || s.type,
      param1: s.Param1 ?? s.param1 ?? '',
      param2: s.Param2 ?? s.param2 ?? '',
      param3: s.Param3 ?? s.param3 ?? ''
    }));
    if (!rawSteps.length) {
      showToast('此題無預設引導積木');
      return;
    }

    const maskStep = (step, maskAllVars = false) => {
      const clone = { ...step };
      if (['say', 'say_expr', 'say_var'].includes(clone.type)) clone.param1 = '?';
      else if (['if_start', 'if_else_start', 'repeat_until_start'].includes(clone.type)) clone.param1 = '?';
      else if (clone.type === 'change_var') clone.param2 = '?';
      else if (clone.type === 'set_var' && maskAllVars) clone.param2 = '?';
      else if (['goto', 'move', 'turn_right', 'turn_left', 'change_x', 'change_y', 'set_x', 'set_y'].includes(clone.type)) {
        if (clone.param1 !== undefined && clone.param1 !== '') clone.param1 = '?';
        if (clone.param2 !== undefined && clone.param2 !== '') clone.param2 = '?';
      }
      return clone;
    };

    if (tier === 1) {
      // 小打一下：僅給出開頭幾塊積木，並隱藏關鍵數值
      const takeCount = rawSteps.length <= 2 ? 1 : Math.max(1, Math.min(rawSteps.length - 1, Math.ceil(rawSteps.length * 0.35)));
      state.studioSteps = rawSteps.slice(0, takeCount).map((st, idx) =>
        (idx === takeCount - 1 || takeCount === 1) ? maskStep(st, true) : st
      );
      showToast('🗡️ 小打一下：已提示開頭起手積木（上限 85 分 · 85% XP）');
    } else if (tier === 2) {
      // 普通攻擊：給出完整程式骨架，關鍵算式與條件改為「?」讓學生思考填入
      state.studioSteps = rawSteps.map((st, idx) => maskStep(st, idx > 1 || String(st.param2).includes('{')));
      showToast('⚔️ 普通攻擊：已展開積木骨架，請補完「?」處邏輯（上限 70 分 · 70% XP）');
    } else {
      // 大絕招：完整標準答案供觀摩學習
      state.studioSteps = rawSteps;
      showToast('☄️ 大絕招：已召喚完整標準答案供觀摩（上限 50 分 · 40% XP）');
    }

    state.stageAssist.summonTier = Math.max(state.stageAssist.summonTier || 0, tier);
    switchSubmitMode('studio');
    window.ScratchAudio?.playSummonSkill?.(tier);
    renderStudioWorkspace();
    renderMasteryBar();
  } catch {
    showToast('此題無預設引導積木');
  }
}

function loadStarterSteps() {
  summonStarterByTier(3);
}

function moveStudioStep(idx, dir) {
  const next = idx + dir;
  if (next < 0 || next >= state.studioSteps.length) return;
  const tmp = state.studioSteps[idx];
  state.studioSteps[idx] = state.studioSteps[next];
  state.studioSteps[next] = tmp;
  window.ScratchAudio?.playBlockSnap();
  renderStudioWorkspace();
}

function removeStudioStep(idx) {
  state.studioSteps.splice(idx, 1);
  window.ScratchAudio?.playBlockSnap();
  renderStudioWorkspace();
}

function updateStudioParam(idx, key, val) {
  state.studioSteps[idx][key] = val;
}

function renderStudioWorkspace() {
  const ws = document.getElementById('studio-workspace');
  let html = `
    <div class="studio-block-row blk-events" style="margin-bottom:8px;">
      <span>⚑ 當綠旗被點擊</span>
    </div>
  `;

  if (state.studioSteps.length === 0) {
    html += `<div style="text-align:center;padding:24px;color:var(--text-muted);font-size:0.86rem;">🥋 零提示直接拼積木可拿 100 分＋125% XP 加成！卡關時也可依需求選擇「🗡️ 小打一下 / ⚔️ 普通攻擊 / ☄️ 大絕招」。</div>`;
    ws.innerHTML = html;
    return;
  }

  let indent = 0;
  state.studioSteps.forEach((step, idx) => {
    const meta = BLOCK_META[step.type] || { label: step.type, color: '#64748b', params: ['參數1'] };
    if (step.type === 'else' || step.type === 'end_block') {
      indent = Math.max(0, indent - 1);
    }

    const inputsHtml = meta.params.map((pLabel, pIdx) => {
      const key = pIdx === 0 ? 'param1' : 'param2';
      const val = step[key] || '';
      return `<input title="${escapeHtml(pLabel)}" placeholder="${escapeHtml(pLabel)}" value="${escapeHtml(val)}" oninput="updateStudioParam(${idx}, '${key}', this.value)" />`;
    }).join(' ');

    html += `
      <div class="studio-block-row" style="background:${meta.color};margin-left:${indent * 22}px;">
        <span>${escapeHtml(meta.label)}</span>
        ${inputsHtml}
        <div class="studio-row-actions">
          <button onclick="moveStudioStep(${idx}, -1)" title="上移">↑</button>
          <button onclick="moveStudioStep(${idx}, 1)" title="下移">↓</button>
          <button onclick="removeStudioStep(${idx})" title="刪除">✕</button>
        </div>
      </div>
    `;

    if (step.type === 'repeat_start' || step.type === 'repeat_until_start' || step.type === 'if_start' || step.type === 'if_else_start' || step.type === 'else') {
      indent++;
    }
  });

  ws.innerHTML = html;
}

async function submitStudioBlocks() {
  if (!state.user) {
    openLoginModal();
    showToast('請先登入後再送出評測！');
    return;
  }
  if (!state.currentProblem) return;

  const btn = document.getElementById('btn-submit-studio');
  btn.disabled = true;
  btn.textContent = '⏳ 評測中...';

  try {
    const prof = computeEffectiveAssistProfile();
    const res = await apiFetch('/api/submissions/studio', {
      method: 'POST',
      body: JSON.stringify({
        problemId: state.currentProblem.id,
        mode: 'custom_steps',
        fileName: `${state.currentProblem.code}_Studio.sb3`,
        steps: state.studioSteps,
        scoreCap: prof.scoreCap,
        assistTag: prof.assistTag
      })
    });
    if (!res.ok) {
      showToast(res.data?.error || '評測失敗');
      return;
    }
    handleJudgeSuccess(res.data);
  } finally {
    btn.disabled = false;
    btn.textContent = '🚀 執行並自動評測';
  }
}

async function runQuickDemoVerdict(mode) {
  if (!state.user) {
    openLoginModal();
    showToast('請先登入後測試！');
    return;
  }
  if (!state.currentProblem) return;
  const res = await apiFetch('/api/submissions/studio', {
    method: 'POST',
    body: JSON.stringify({
      problemId: state.currentProblem.id,
      mode,
      fileName: `${state.currentProblem.code}_${mode}.sb3`
    })
  });
  if (res.ok) handleJudgeSuccess(res.data);
}

async function downloadStudioSb3() {
  if (!state.currentProblem) return;
  const resp = await fetch('/api/studio/download-sb3', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      problemId: state.currentProblem.id,
      mode: 'custom_steps',
      fileName: `${state.currentProblem.code}_Studio.sb3`,
      steps: state.studioSteps
    })
  });
  if (!resp.ok) {
    showToast('匯出 .sb3 失敗');
    return;
  }
  const blob = await resp.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${state.currentProblem.code}_Studio.sb3`;
  a.click();
  URL.revokeObjectURL(a.href);
}

async function handleJudgeSuccess(data) {
  const { report, updatedUser } = data;
  if (updatedUser) {
    state.user = updatedUser;
    renderUserBar();
  }
  await loadProblems();
  loadOverview();

  const container = document.getElementById('arena-verdict-container');
  container.classList.remove('hidden');
  container.innerHTML = renderJudgeReportHtml(report);
  container.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

  if (report.verdict === 'AC') {
    state.acStreak = (state.acStreak || 0) + 1;
    window.ScratchAudio?.playAcFanfare(report.masteryRank || 'S+');
    window.launchVictoryConfetti?.();
    renderAchievements();
    window.ScratchAchievements?.onJudgeCompleted(true);
    const rankTag = report.masteryRank || 'S+';
    showToast(`🎉 恭喜過關 (AC)！獲得 ${report.score} 分（${rankTag} 級 · 🔥 ${state.acStreak} 連勝！）`);
  } else {
    state.acStreak = 0;
    window.ScratchAudio?.playFailBuzzer(report.verdict);
    renderAchievements();
    window.ScratchAchievements?.onJudgeCompleted(false);
    showToast(`評測完成：${report.verdict} (${report.score} 分)`);
  }

  window.ScratchSlgTheater?.onJudgeVerdict(state.currentProblem, report);
}

function openNextProblemFromArena() {
  if (!state.problems.length || !state.currentProblem) return;
  const idx = state.problems.findIndex(x => x.id === state.currentProblem.id);
  const next = state.problems[idx + 1] || state.problems.find(x => x.userBestVerdict !== 'AC') || state.problems[0];
  if (next) openProblemById(next.id);
}

function renderJudgeReportHtml(report) {
  if (!report) return '<p>無詳細評測報告</p>';
  const v = report.verdict || 'WA';
  const rows = (report.testCaseResults || []).map(tc => `
    <tr>
      <td><strong>${escapeHtml(tc.name)}</strong><div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(tc.inputSummary)}</div></td>
      <td>${tc.passed ? '<span class="status-tag status-ac">✔ 通過</span>' : '<span class="status-tag" style="background:#fee2e2;color:#b91c1c;">✘ 未通過</span>'}</td>
      <td><code>${escapeHtml(tc.actualOutput)}</code></td>
      <td><code>${escapeHtml(tc.expectedOutputSummary)}</code></td>
      <td style="font-size:0.82rem;">${escapeHtml(tc.message)}</td>
      <td style="font-weight:800;">${tc.scoreEarned} / ${tc.maxScore}</td>
    </tr>
  `).join('');

  const rankChip = report.masteryRank
    ? `<span class="rank-grade-badge" title="試煉評級">${escapeHtml(report.masteryRank)} 級</span>`
    : '';
  const assistLine = report.assistTag
    ? `<div style="font-size:0.78rem;color:#475569;margin-top:2px;">支援模式：${escapeHtml(report.assistTag)}（原始邏輯 ${report.rawScore ?? report.score} 分 × 上限 ${report.scoreCap ?? 100}%）</div>`
    : '';

  return `
    <div class="verdict-panel">
      <div class="verdict-header verdict-${escapeHtml(v)}">
        <div style="display:flex;align-items:center;gap:12px;">
          <span class="verdict-badge vb-${escapeHtml(v)}">${escapeHtml(v)}</span>
          ${rankChip}
          <div>
            <div style="font-weight:900;font-size:1.1rem;">總分：${report.score} / 100</div>
            <div style="font-size:0.84rem;color:#334155;">${escapeHtml(report.summary)}</div>
            ${assistLine}
          </div>
        </div>
        <div style="font-size:0.82rem;color:#475569;font-weight:700;">
          ⏱️ ${report.executionTimeMs} ms ｜ 🧱 有效積木 ${report.activeBlocks}/${report.totalBlocks} ｜ 🐱 角色 ${report.spriteCount}
        </div>
      </div>
      <div class="table-wrap" style="border:none;border-radius:0;">
        <table>
          <thead>
            <tr><th>檢核項目 / 測資</th><th>結果</th><th>實際輸出</th><th>預期結果</th><th>診斷說明</th><th>得分</th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;
}

// ==================== LIVE STATUS & LEADERBOARD ====================
async function loadSubmissionsView() {
  const cls = document.getElementById('status-class-filter')?.value || '';
  const url = cls ? `/api/submissions?className=${encodeURIComponent(cls)}` : '/api/submissions';
  const res = await apiFetch(url);
  const tbody = document.getElementById('status-table-body');
  if (!tbody) return;
  if (!res.ok) {
    const msg = res.status === 401
      ? '請先登入後再查看即時評測紀錄。'
      : '無法載入評測紀錄。';
    tbody.innerHTML = `<tr><td colspan="10" style="text-align:center;color:var(--text-muted);">${msg}</td></tr>`;
    return;
  }

  const list = res.data || [];
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" style="text-align:center;color:var(--text-muted);">目前尚無評測紀錄</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(s => `
    <tr>
      <td>#${s.id}</td>
      <td><strong>${escapeHtml(s.userDisplayName)}</strong> <small style="color:var(--text-muted);">(${escapeHtml(s.username)})</small></td>
      <td>${escapeHtml(s.className)}</td>
      <td><a href="#" onclick="event.preventDefault();openProblemById(${s.problemId})"><strong>${escapeHtml(s.problemCode)}</strong> ${escapeHtml(s.problemTitle)}</a></td>
      <td><span class="verdict-badge vb-${escapeHtml(s.verdict)}" style="font-size:0.78rem;padding:2px 9px;">${escapeHtml(s.verdict)}</span></td>
      <td style="font-weight:800;">${s.score}</td>
      <td>${s.totalBlocks}</td>
      <td>${s.executionTimeMs} ms</td>
      <td style="font-size:0.8rem;color:var(--text-muted);">${escapeHtml(s.submittedAt)}</td>
      <td><button class="btn btn-ghost btn-sm" onclick="inspectSubmission(${s.id})">報告</button></td>
    </tr>
  `).join('');
}

async function inspectSubmission(id) {
  const res = await apiFetch(`/api/submissions/${id}`);
  if (res.status === 401) {
    showToast('請先登入後再查看評測報告。');
    return;
  }
  if (!res.ok || !res.data) return;
  const { submission, report } = res.data;
  document.getElementById('rm-title').textContent = `評測報告 #${submission.id} — ${submission.problemCode} (${submission.userDisplayName})`;
  document.getElementById('rm-body').innerHTML = renderJudgeReportHtml(report);
  document.getElementById('report-modal').classList.remove('hidden');
}

async function loadLeaderboardView() {
  const cls = document.getElementById('lb-class-filter')?.value || '';
  const url = cls ? `/api/leaderboard?className=${encodeURIComponent(cls)}` : '/api/leaderboard';
  const res = await apiFetch(url);
  const tbody = document.getElementById('lb-table-body');
  if (!res.ok) return;

  const list = res.data || [];
  const myUsername = state.user?.username;
  const myHonor = getMasteryHonorInfo(state.problems).honor;
  tbody.innerHTML = list.map((u, idx) => {
    const medal = idx === 0 ? '🥇 1' : idx === 1 ? '🥈 2' : idx === 2 ? '🥉 3' : String(idx + 1);
    const lv = getLevelInfo(u.xp || 0);
    const honorBadge = (u.username === myUsername)
      ? `<span class="xp-pill" style="background:#eef2ff;color:#4338ca;margin-left:4px;">${escapeHtml(myHonor)}</span>`
      : '';
    return `
      <tr>
        <td style="font-weight:900;font-size:1rem;">${medal}</td>
        <td><strong>${escapeHtml(u.displayName)}</strong> <small style="color:var(--text-muted);">(${escapeHtml(u.username)})</small></td>
        <td>${escapeHtml(u.className)} ${u.seatNumber ? `${u.seatNumber}號` : ''}</td>
        <td><span class="xp-pill">${lv.title}</span>${honorBadge}</td>
        <td style="font-weight:800;color:var(--ac);">${u.solvedCount} 題</td>
        <td style="font-weight:900;color:#d97706;">${u.xp} XP</td>
      </tr>
    `;
  }).join('');
}

// ==================== TEACHER CONSOLE ====================
function initTeacherConsole() {
  const problemsTab = document.getElementById('tab-problems');
  const isAdmin = state.user?.role === 'Admin';
  problemsTab?.classList.toggle('hidden', !isAdmin);
  loadClasses();
  switchTeacherTab('batch');
}

function switchTeacherTab(tab) {
  if (tab === 'problems' && state.user?.role !== 'Admin') tab = 'batch';
  document.querySelectorAll('.subtab').forEach(b => b.classList.toggle('active', b.dataset.ttab === tab));
  ['batch', 'students', 'matrix', 'progress', 'problems'].forEach(t => {
    document.getElementById(`ttab-${t}`).classList.toggle('hidden', t !== tab);
  });
  if (tab === 'students') loadTeacherStudents();
  if (tab === 'matrix') loadClassMatrix();
  if (tab === 'progress') loadClassProgress(false);
  if (tab === 'problems') loadTeacherProblems();
}

async function submitBatchRange() {
  const payload = {
    className: document.getElementById('batch-class').value.trim(),
    usernamePrefix: document.getElementById('batch-prefix').value.trim(),
    startSeat: Number(document.getElementById('batch-start').value),
    endSeat: Number(document.getElementById('batch-end').value),
    passwordRule: 'custom',
    customPassword: document.getElementById('batch-initial-password').value
  };

  const res = await apiFetch('/api/users/batch-range', {
    method: 'POST',
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    showToast(res.data?.error || '批次建帳失敗');
    return;
  }
  renderBatchResult(res.data);
  await loadClasses();
}

async function submitBatchCsv() {
  const className = document.getElementById('csv-class').value.trim();
  const usernamePrefix = document.getElementById('csv-prefix').value.trim();
  const lines = document.getElementById('csv-lines').value
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  const students = lines.map(line => {
    const parts = line.split(/[,\t]+/).map(x => x.trim());
    const seatNum = parseInt(parts[0], 10);
    if (!isNaN(seatNum)) {
      return {
        seatNumber: seatNum,
        displayName: parts[1] || '',
        username: parts[2] || null,
        password: parts[3] || null
      };
    }
    return {
      seatNumber: null,
      displayName: parts[0] || '',
      username: parts[1] || null,
      password: parts[2] || null
    };
  });

  const res = await apiFetch('/api/users/batch-csv', {
    method: 'POST',
    body: JSON.stringify({
      className,
      usernamePrefix,
      passwordRule: 'custom',
      customPassword: document.getElementById('csv-initial-password').value,
      students
    })
  });

  if (!res.ok) {
    showToast(res.data?.error || '匯入名單失敗');
    return;
  }
  renderBatchResult(res.data);
  await loadClasses();
}

function renderBatchResult(data) {
  state.lastBatchCreated = data.created || [];
  const area = document.getElementById('batch-result-area');
  area.classList.remove('hidden');
  document.getElementById('batch-result-title').textContent =
    `建帳完成：成功建立 ${data.createdCount} 位學生${data.skippedCount > 0 ? `，略過 ${data.skippedCount} 筆重複帳號` : ''}`;

  document.getElementById('batch-result-body').innerHTML = state.lastBatchCreated.map(s => `
    <tr>
      <td>${s.seatNumber ?? '-'}</td>
      <td>${escapeHtml(s.className)}</td>
      <td>${escapeHtml(s.displayName)}</td>
      <td><strong>${escapeHtml(s.username)}</strong></td>
      <td><code>${escapeHtml(s.password)}</code></td>
    </tr>
  `).join('');
  showToast(`成功建立 ${data.createdCount} 筆學生帳號！`);
}

function downloadCreatedCsv() {
  if (!state.lastBatchCreated.length) return;
  const header = '座號,班級,姓名,帳號,初始密碼\n';
  const rows = state.lastBatchCreated.map(s =>
    `${s.seatNumber ?? ''},${s.className},${s.displayName},${s.username},${s.password}`
  ).join('\n');
  const bom = '\uFEFF';
  const blob = new Blob([bom + header + rows], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `班級學生帳號表.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

async function loadTeacherStudents() {
  const cls = document.getElementById('tm-class-filter').value;
  const search = document.getElementById('tm-search').value.trim();
  const params = new URLSearchParams({ role: 'Student' });
  if (cls) params.set('className', cls);
  if (search) params.set('search', search);

  const res = await apiFetch(`/api/users?${params.toString()}`);
  if (!res.ok) return;
  const list = res.data || [];
  state.teacherStudentsCache = list;

  document.getElementById('tm-student-body').innerHTML = list.map(u => `
    <tr>
      <td><input type="checkbox" class="tm-stu-chk" value="${u.id}" /></td>
      <td><strong>${escapeHtml(u.username)}</strong></td>
      <td>${escapeHtml(u.displayName)}</td>
      <td>${escapeHtml(u.className)}</td>
      <td>${u.seatNumber ?? '-'}</td>
      <td>${u.solvedCount} 題 / ${u.xp} XP</td>
      <td>${u.isActive ? '<span class="status-tag status-ac">啟用</span>' : '<span class="status-tag status-none">停用</span>'}</td>
      <td>
        <button class="btn btn-ghost btn-sm" onclick='openEditUserModal(${JSON.stringify(u).replace(/'/g, "&#39;")})'>編輯</button>
        <button class="btn btn-danger btn-sm" onclick="deleteUser(${u.id}, '${escapeHtml(u.username)}', 'teacher')">刪除</button>
      </td>
    </tr>
  `).join('');
}

function toggleSelectAllStudents(checked) {
  document.querySelectorAll('.tm-stu-chk').forEach(c => { c.checked = checked; });
}

async function batchDeleteSelectedStudents() {
  const ids = Array.from(document.querySelectorAll('.tm-stu-chk:checked')).map(c => Number(c.value));
  if (ids.length === 0) {
    showToast('請先勾選要刪除的學生帳號');
    return;
  }
  if (!confirm(`確定要刪除選取的 ${ids.length} 位學生嗎？這些學生的評測紀錄也會一併刪除。`)) return;

  const res = await apiFetch('/api/users/batch-delete', {
    method: 'POST',
    body: JSON.stringify({ userIds: ids })
  });
  if (res.ok) {
    showToast(`已刪除 ${res.data.deleted} 位學生帳號`);
    loadTeacherStudents();
    loadClasses();
  }
}

async function loadClassMatrix() {
  const cls = document.getElementById('matrix-class-filter').value;
  const url = cls ? `/api/teacher/matrix?className=${encodeURIComponent(cls)}` : '/api/teacher/matrix';
  const res = await apiFetch(url);
  const insight = document.getElementById('matrix-insight');
  const wrap = document.getElementById('matrix-table-wrap');
  if (!res.ok) {
    if (insight) insight.innerHTML = '<p class="stuck-note">無法載入卡關看板，請先以教師或管理員登入。</p>';
    return;
  }
  const { problems, students, summary } = res.data;
  if (insight) insight.innerHTML = renderMatrixInsight(summary);

  const headCols = problems.map(p => `<th title="${escapeHtml(p.title)}">${escapeHtml(p.code)}</th>`).join('');
  const bodyRows = students.map(s => {
    const cells = problems.map(p => {
      const c = s.cells[p.code] || { bestScore: 0, isAc: false, attempts: 0 };
      if (c.isAc) return `<td><div class="matrix-cell mc-ac" title="通過，交了 ${c.attempts} 次">AC</div></td>`;
      if (c.attempts > 0) return `<td><div class="matrix-cell mc-try" title="最高 ${c.bestScore} 分，交了 ${c.attempts} 次">${c.bestScore}</div></td>`;
      return `<td><div class="matrix-cell mc-none">-</div></td>`;
    }).join('');
    return `
      <tr>
        <td><strong>${escapeHtml(s.displayName)}</strong><br><small style="color:var(--text-muted);">${escapeHtml(s.className)} ${s.seatNumber ?? ''}號</small></td>
        <td><strong>${s.solvedCount}</strong> / ${problems.length}</td>
        ${cells}
      </tr>
    `;
  }).join('');

  wrap.innerHTML = students.length === 0
    ? '<p class="stuck-note">這個範圍還沒有學生。</p>'
    : `
    <table>
      <thead><tr><th>學生</th><th>總進度</th>${headCols}</tr></thead>
      <tbody>${bodyRows}</tbody>
    </table>
  `;
}

const PROGRESS_DOT = 16;
const PROGRESS_LINE = 8;
const PROGRESS_PAGE_SIZES = [10, 20, 30, 50, 100];
const PROGRESS_ZONE_NAMES = {
  Beginner: '森域',
  Basic: '群島',
  Intermediate: '城塞',
  Advanced: '聖域'
};
const progressView = {
  page: 1,
  pageSize: 20,
  problems: [],
  students: [],
  loaded: false
};

function readProgressPageSize() {
  const n = Number(localStorage.getItem('sq_progress_page_size'));
  return PROGRESS_PAGE_SIZES.includes(n) ? n : 20;
}

function syncProgressPageSizeControl() {
  const sel = document.getElementById('progress-page-size');
  progressView.pageSize = readProgressPageSize();
  if (sel) sel.value = String(progressView.pageSize);
}

function setProgressPageSize(value) {
  const n = Number(value);
  progressView.pageSize = PROGRESS_PAGE_SIZES.includes(n) ? n : 20;
  localStorage.setItem('sq_progress_page_size', String(progressView.pageSize));
  progressView.page = 1;
  renderClassProgress();
}

function progressCellState(cell) {
  if (!cell || cell.attempts <= 0) return 'none';
  return cell.isAc ? 'ac' : 'try';
}

function progressCellTitle(problem, cell) {
  const state = progressCellState(cell);
  let status = '尚未挑戰';
  if (state === 'ac') status = `通過，交了 ${cell.attempts} 次`;
  else if (state === 'try') status = `最高 ${cell.bestScore} 分，交了 ${cell.attempts} 次，尚未通過`;
  return `${problem.code} ${problem.title}・${status}`;
}

function groupProgressRuns(problems) {
  const runs = [];
  problems.forEach(problem => {
    const last = runs[runs.length - 1];
    if (!last || last.difficulty !== problem.difficulty) {
      runs.push({ difficulty: problem.difficulty, problems: [problem] });
    } else {
      last.problems.push(problem);
    }
  });
  return runs;
}

function progressRunWidth(count) {
  return count * PROGRESS_DOT + Math.max(0, count - 1) * PROGRESS_LINE;
}

async function loadClassProgress(resetPage) {
  syncProgressPageSizeControl();
  if (resetPage) progressView.page = 1;
  const cls = document.getElementById('progress-class-filter')?.value || '';
  const url = cls ? `/api/teacher/matrix?className=${encodeURIComponent(cls)}` : '/api/teacher/matrix';
  const res = await apiFetch(url);
  const board = document.getElementById('progress-board');
  const summary = document.getElementById('progress-summary');
  if (!res.ok) {
    progressView.loaded = false;
    progressView.problems = [];
    progressView.students = [];
    if (summary) summary.textContent = '無法載入全班進度，請先以教師或管理員登入。';
    if (board) board.innerHTML = '';
    const pager = document.getElementById('progress-pager');
    if (pager) pager.innerHTML = '';
    return;
  }
  progressView.problems = res.data.problems || [];
  progressView.students = res.data.students || [];
  progressView.loaded = true;
  renderClassProgress();
}

function renderClassProgress() {
  const board = document.getElementById('progress-board');
  const summary = document.getElementById('progress-summary');
  const pager = document.getElementById('progress-pager');
  if (!board || !progressView.loaded) return;

  const problems = progressView.problems;
  const students = progressView.students;
  const pageSize = progressView.pageSize;
  const pageCount = Math.max(1, Math.ceil(students.length / pageSize));
  if (progressView.page > pageCount) progressView.page = pageCount;
  if (progressView.page < 1) progressView.page = 1;
  const start = (progressView.page - 1) * pageSize;
  const pageStudents = students.slice(start, start + pageSize);
  const showClass = !document.getElementById('progress-class-filter')?.value;

  if (students.length === 0) {
    if (summary) summary.textContent = '這個範圍還沒有學生。';
    board.innerHTML = '';
    if (pager) pager.innerHTML = '';
    return;
  }

  const passedLessons = students.reduce((sum, student) => {
    return sum + problems.filter(problem => progressCellState(student.cells?.[problem.code]) === 'ac').length;
  }, 0);
  const end = start + pageStudents.length;
  if (summary) {
    summary.textContent = `共 ${students.length} 人，顯示第 ${start + 1}–${end} 人。全班目前通過 ${passedLessons} 關次。`;
  }

  const runs = groupProgressRuns(problems);
  const zoneHtml = runs.map((run, index) => {
    const name = PROGRESS_ZONE_NAMES[run.difficulty] || run.difficulty || '其他';
    const width = progressRunWidth(run.problems.length);
    const gap = index < runs.length - 1
      ? `<span class="prog-zone-gap" style="width:${PROGRESS_LINE}px;flex-basis:${PROGRESS_LINE}px"></span>`
      : '';
    return `<span class="prog-zone zone-${escapeHtml(run.difficulty)}" style="width:${width}px;flex-basis:${width}px" title="${escapeHtml(name)} ${run.problems.length} 關">${escapeHtml(name)} ${run.problems.length}</span>${gap}`;
  }).join('');

  const codeHtml = problems.map((problem, index) => {
    const gap = index < problems.length - 1
      ? `<span class="prog-code-gap" style="width:${PROGRESS_LINE}px;flex-basis:${PROGRESS_LINE}px"></span>`
      : '';
    return `<span class="prog-code" style="width:${PROGRESS_DOT}px;flex-basis:${PROGRESS_DOT}px" title="${escapeHtml(problem.code + ' ' + problem.title)}">${escapeHtml(problem.code)}</span>${gap}`;
  }).join('');

  const rows = pageStudents.map(student => {
    const cells = student.cells || {};
    const acCount = problems.filter(problem => progressCellState(cells[problem.code]) === 'ac').length;
    const track = problems.map((problem, index) => {
      const cell = cells[problem.code];
      const state = progressCellState(cell);
      const next = index < problems.length - 1 ? progressCellState(cells[problems[index + 1].code]) : null;
      const line = next == null
        ? ''
        : `<span class="prog-line${state === 'ac' && next === 'ac' ? ' ac' : ''}" style="width:${PROGRESS_LINE}px;flex-basis:${PROGRESS_LINE}px"></span>`;
      return `<span class="prog-dot ${state}" style="width:${PROGRESS_DOT}px;height:${PROGRESS_DOT}px;flex-basis:${PROGRESS_DOT}px" title="${escapeHtml(progressCellTitle(problem, cell))}"></span>${line}`;
    }).join('');
    const seat = student.seatNumber == null ? '' : `${student.seatNumber}號`;
    const place = showClass
      ? escapeHtml([student.className, seat].filter(Boolean).join(' '))
      : (seat || '—');
    return `
      <div class="progress-row">
        <div class="progress-who">
          <strong>${escapeHtml(student.displayName)}</strong>
          <small>${place}・${acCount}/${problems.length}</small>
        </div>
        <div class="progress-track">${track}</div>
      </div>
    `;
  }).join('');

  board.innerHTML = `
    <div class="progress-linehead">
      <div class="progress-who"><small>關卡順序</small></div>
      <div class="progress-track progress-zones">${zoneHtml}</div>
    </div>
    <div class="progress-linehead progress-codes">
      <div class="progress-who"><small>代號</small></div>
      <div class="progress-track">${codeHtml}</div>
    </div>
    ${rows}
  `;

  if (!pager) return;
  pager.innerHTML = `
    <span>第 ${progressView.page} / ${pageCount} 頁</span>
    <button class="btn btn-ghost btn-sm" type="button" onclick="changeProgressPage(-1)" ${progressView.page <= 1 ? 'disabled' : ''}>上一頁</button>
    <button class="btn btn-ghost btn-sm" type="button" onclick="changeProgressPage(1)" ${progressView.page >= pageCount ? 'disabled' : ''}>下一頁</button>
  `;
}

function changeProgressPage(delta) {
  progressView.page += delta;
  renderClassProgress();
}

function verdictLabel(verdict) {
  const map = {
    AC: 'AC 通過',
    WA: 'WA 答案不對',
    PE: 'PE 積木結構',
    RE: 'RE 無法執行',
    TLE: 'TLE 跑太久'
  };
  return map[verdict] || verdict || '—';
}

function renderStuckStage(stage) {
  if (!stage) return '<div class="value">還沒有人交過</div><div class="meta">學生開始闖關後會出現在這裡。</div>';
  const fail = stage.topFailureVerdict
    ? `最常見失敗：${verdictLabel(stage.topFailureVerdict)}`
    : '這關目前沒有失敗提交';
  return `
    <div class="value">${escapeHtml(stage.code)} ${escapeHtml(stage.title)}</div>
    <div class="meta">AC 率 ${stage.acRate}%（${stage.acCount}/${stage.attemptedCount} 人通過）・平均交 ${stage.avgAttempts} 次<br>${fail}</div>
  `;
}

function renderMatrixInsight(summary) {
  if (!summary || summary.studentCount === 0) {
    return '<p class="stuck-note">這個範圍還沒有學生。</p>';
  }
  if (!summary.stages || summary.stages.length === 0) {
    return `<p class="stuck-note">${summary.studentCount} 位學生還沒有交過作品。有人開始闖關後，這裡會列出 AC 率最低的關卡、平均交最多次的關卡，以及最常見的失敗判決。</p>`;
  }

  const allPassed = summary.lowestAc && summary.lowestAc.acRate === 100;
  const failure = summary.failureVerdict
    ? `${verdictLabel(summary.failureVerdict.verdict)}，${summary.failureVerdict.count} 次（佔失敗提交 ${summary.failureVerdict.share}%）`
    : '目前沒有失敗提交，交過的作品都是 AC。';

  const rows = summary.stages.map(stage => `
    <tr>
      <td><strong>${escapeHtml(stage.code)}</strong> ${escapeHtml(stage.title)}</td>
      <td>${stage.attemptedCount}</td>
      <td>${stage.acCount}</td>
      <td><strong>${stage.acRate}%</strong></td>
      <td>${stage.avgAttempts}</td>
      <td>${stage.topFailureVerdict ? `<span class="verdict-badge vb-${escapeHtml(stage.topFailureVerdict)}">${escapeHtml(verdictLabel(stage.topFailureVerdict))}</span>` : '—'}</td>
    </tr>
  `).join('');

  return `
    <div class="stuck-board">
      <div class="stuck-card">
        <div class="kicker">${allPassed ? '已挑戰的關都通過了' : 'AC 率最低'}</div>
        ${allPassed
          ? '<div class="value">沒有人卡在沒通過的關卡</div><div class="meta">請看平均交最多次，以及失敗判決。還沒有人挑戰的關卡不計入。</div>'
          : renderStuckStage(summary.lowestAc)}
      </div>
      <div class="stuck-card">
        <div class="kicker">平均交最多次</div>
        ${renderStuckStage(summary.mostAttempts)}
      </div>
      <div class="stuck-card">
        <div class="kicker">失敗裡最常見</div>
        <div class="value">${failure}</div>
        <div class="meta">共 ${summary.submissionCount} 次提交、${summary.studentCount} 位學生。AC 率只計算有交過該關的學生。</div>
      </div>
    </div>
    <p class="stuck-note">下面列出最多 8 關，依 AC 率由低到高。還沒有人挑戰的關卡不計入卡關。</p>
    <div class="table-wrap" style="margin-bottom:16px;">
      <table>
        <thead><tr><th>關卡</th><th>挑戰人數</th><th>通過人數</th><th>AC 率</th><th>平均次數</th><th>最常見失敗</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

async function loadTeacherProblems() {
  const res = await apiFetch('/api/problems?all=true');
  if (!res.ok) return;
  const list = res.data || [];
  document.getElementById('tm-problem-body').innerHTML = list.map(p => `
    <tr>
      <td><strong>${escapeHtml(p.code)}</strong></td>
      <td>${escapeHtml(p.title)}</td>
      <td>${DIFF_MAP[p.difficulty]?.label || p.difficulty}</td>
      <td>${escapeHtml(p.category)}</td>
      <td>${p.xpReward}</td>
      <td>${p.acSubmissions} / ${p.totalSubmissions}</td>
      <td>
        <button class="btn btn-ghost btn-sm" onclick='openProblemModal(${JSON.stringify(p).replace(/'/g, "&#39;")})'>編輯</button>
        <button class="btn btn-danger btn-sm" onclick="deleteProblem(${p.id}, '${escapeHtml(p.code)}')">刪除</button>
      </td>
    </tr>
  `).join('');
}

// ==================== ADMIN CONSOLE ====================
function renderAdminSettingsCard() {
  const s = state.settings || {};
  const nameInput = document.getElementById('admin-site-name');
  const portInput = document.getElementById('admin-server-port');
  const statusEl = document.getElementById('admin-port-status');
  const urlsEl = document.getElementById('admin-lan-urls');

  if (nameInput) nameInput.value = s.siteName || '大橋國中Scratch英雄傳';
  if (portInput) portInput.value = s.port || 8080;

  const activePort = s.activePort || s.port || 8080;
  const savedPort = s.port || activePort;
  if (statusEl) {
    if (savedPort !== activePort) {
      statusEl.className = 'status-tag status-try';
      statusEl.textContent = `執行中 Port：${activePort}（已設定 ${savedPort}，重啟後生效）`;
    } else {
      statusEl.className = 'status-tag status-ac';
      statusEl.textContent = `目前監聽 Port：${activePort}`;
    }
  }
  if (urlsEl) {
    const urls = Array.isArray(s.lanUrls) ? s.lanUrls : [];
    urlsEl.textContent = urls.length > 0
      ? `學生連線網址：${urls.join(' ｜ ')}`
      : `目前本機連線：http://localhost:${activePort}/`;
  }
}

function setQuickPort(p) {
  const portInput = document.getElementById('admin-server-port');
  if (portInput) portInput.value = p;
}

async function saveSystemSettings() {
  const nameInput = document.getElementById('admin-site-name');
  const portInput = document.getElementById('admin-server-port');
  const siteName = (nameInput?.value || '').trim();
  const port = Number(portInput?.value);

  if (!siteName) {
    showToast('請輸入網站名稱');
    return;
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    showToast('Port 必須為 1 到 65535 的整數');
    return;
  }

  const res = await apiFetch('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify({ siteName, port })
  });

  if (!res.ok) {
    showToast(res.data?.error || '儲存系統設定失敗');
    return;
  }

  state.settings = res.data;
  applySiteBranding();
  renderAdminSettingsCard();

  const restartedHint = state.settings.port !== state.settings.activePort
    ? `網站名稱已更新！Port 已改為 ${state.settings.port}（重新啟動伺服器後套用新 Port）`
    : '網站名稱與連線 Port 設定已儲存！';
  showToast(restartedHint, 4200);
}

async function initAdminConsole() {
  await loadSystemSettings();
  renderAdminSettingsCard();
  await loadClasses();

  const [tRes, sRes, cRes] = await Promise.all([
    apiFetch('/api/users?role=Teacher'),
    apiFetch('/api/users?role=Student'),
    apiFetch('/api/classes/details')
  ]);

  if (cRes.ok) {
    const classes = cRes.data || [];
    document.getElementById('admin-class-body').innerHTML = classes.length === 0
      ? '<tr><td colspan="4">還沒有班級。</td></tr>'
      : classes.map(c => `
        <tr>
          <td><strong>${escapeHtml(c.name)}</strong></td>
          <td>${c.studentCount}</td>
          <td>${(c.teacherNames || []).map(escapeHtml).join('、') || '尚未指派'}</td>
          <td>
            <button class="btn btn-ghost btn-sm" onclick="openRenameClassModal('${escapeHtml(c.name)}')">改名</button>
            <button class="btn btn-danger btn-sm" onclick="deleteClass('${escapeHtml(c.name)}')">刪除</button>
          </td>
        </tr>
      `).join('');
  }

  if (tRes.ok) {
    const teachers = tRes.data || [];
    document.getElementById('admin-teacher-body').innerHTML = teachers.map(u => {
      const quota = u.studentQuota == null ? '不限制' : `上限 ${u.studentQuota}`;
      const classes = (u.managedClasses || []).join('、') || '尚未指派';
      return `
      <tr>
        <td><strong>${escapeHtml(u.username)}</strong></td>
        <td>${escapeHtml(u.displayName)}<br><small style="color:var(--text-muted);">${escapeHtml(u.className || '')}</small></td>
        <td>${escapeHtml(classes)}</td>
        <td>${u.managedStudentCount || 0} 人<br><small style="color:var(--text-muted);">${quota}</small></td>
        <td>${u.isActive ? '<span class="status-tag status-ac">啟用</span>' : '<span class="status-tag status-none">停用</span>'}</td>
        <td>
          <button class="btn btn-ghost btn-sm" onclick='openEditUserModal(${JSON.stringify(u).replace(/'/g, "&#39;")})'>編輯</button>
          <button class="btn btn-danger btn-sm" onclick="deleteUser(${u.id}, '${escapeHtml(u.username)}', 'admin')">刪除</button>
        </td>
      </tr>
    `;
    }).join('');
  }

  if (sRes.ok) {
    const students = sRes.data || [];
    document.getElementById('admin-student-body').innerHTML = students.map(u => `
      <tr>
        <td><strong>${escapeHtml(u.username)}</strong></td>
        <td>${escapeHtml(u.displayName)}</td>
        <td>${escapeHtml(u.className)}</td>
        <td>${u.seatNumber ?? '-'}</td>
        <td>${u.xp} XP / ${u.solvedCount} AC</td>
        <td>${u.isActive ? '<span class="status-tag status-ac">啟用</span>' : '<span class="status-tag status-none">停用</span>'}</td>
        <td>
          <button class="btn btn-ghost btn-sm" onclick='openEditUserModal(${JSON.stringify(u).replace(/'/g, "&#39;")})'>編輯</button>
          <button class="btn btn-danger btn-sm" onclick="deleteUser(${u.id}, '${escapeHtml(u.username)}', 'admin')">刪除</button>
        </td>
      </tr>
    `).join('');
  }
}

// ==================== USER CRUD MODAL ====================
function syncUserModalFields() {
  const role = document.getElementById('um-role').value;
  const isStudent = role === 'Student';
  const showTeacherTools = role === 'Teacher' && state.user?.role === 'Admin';
  document.getElementById('um-class-text-wrap').classList.toggle('hidden', isStudent);
  document.getElementById('um-class-select-wrap').classList.toggle('hidden', !isStudent);
  document.getElementById('um-seat').closest('.form-group').classList.toggle('hidden', !isStudent);
  document.getElementById('um-teacher-extra').classList.toggle('hidden', !showTeacherTools);
}

function renderTeacherClassChecks(selected) {
  const box = document.getElementById('um-class-checks');
  const chosen = new Set(selected || []);
  if (!state.classes.length) {
    box.innerHTML = '<span style="color:var(--text-muted);">還沒有班級。請先建立班級。</span>';
    return;
  }
  box.innerHTML = state.classes.map(name => `
    <label><input type="checkbox" class="um-class-chk" value="${escapeHtml(name)}" ${chosen.has(name) ? 'checked' : ''}/>${escapeHtml(name)}</label>
  `).join('');
}

function openUserModal(defaultRole) {
  document.getElementById('um-id').value = '';
  document.getElementById('user-modal-title').textContent = defaultRole === 'Teacher' ? '新增教師帳號' : '新增學生帳號';
  document.getElementById('um-username').value = '';
  document.getElementById('um-username').disabled = false;
  document.getElementById('um-password').value = '';
  document.getElementById('um-displayname').value = '';
  document.getElementById('um-role').value = defaultRole;
  document.getElementById('um-role').disabled = state.user?.role !== 'Admin';
  document.getElementById('um-class').value = defaultRole === 'Teacher' ? '資訊科' : '';
  fillClassPicker('um-class-select');
  document.getElementById('um-seat').value = '';
  document.getElementById('um-active').value = 'true';
  document.getElementById('um-quota').value = '';
  renderTeacherClassChecks([]);
  document.getElementById('um-error').textContent = '';
  syncUserModalFields();
  document.getElementById('user-modal').classList.remove('hidden');
}

function openEditUserModal(u) {
  document.getElementById('um-id').value = u.id;
  document.getElementById('user-modal-title').textContent = `編輯帳號：${u.username}`;
  document.getElementById('um-username').value = u.username;
  document.getElementById('um-username').disabled = true;
  document.getElementById('um-password').value = '';
  document.getElementById('um-displayname').value = u.displayName;
  document.getElementById('um-role').value = u.role;
  document.getElementById('um-role').disabled = state.user?.role !== 'Admin';
  document.getElementById('um-class').value = u.className || '';
  fillClassPicker('um-class-select');
  if (u.className && [...document.getElementById('um-class-select').options].some(o => o.value === u.className)) {
    document.getElementById('um-class-select').value = u.className;
  }
  document.getElementById('um-seat').value = u.seatNumber ?? '';
  document.getElementById('um-active').value = u.isActive ? 'true' : 'false';
  document.getElementById('um-quota').value = u.studentQuota ?? '';
  renderTeacherClassChecks(u.managedClasses || []);
  document.getElementById('um-error').textContent = '';
  syncUserModalFields();
  document.getElementById('user-modal').classList.remove('hidden');
}

function openClassModal() {
  document.getElementById('class-old-name').value = '';
  document.getElementById('class-modal-title').textContent = '建立班級';
  document.getElementById('class-modal-note').textContent = state.user?.role === 'Admin'
    ? '建立後，再到教師帳號勾選負責的班級。'
    : '新班級會立刻由你管理。已經存在的班級要由管理員指派。';
  document.getElementById('class-name').value = '';
  document.getElementById('class-error').textContent = '';
  document.getElementById('class-modal').classList.remove('hidden');
  setTimeout(() => document.getElementById('class-name').focus(), 50);
}

function openRenameClassModal(name) {
  document.getElementById('class-old-name').value = name;
  document.getElementById('class-modal-title').textContent = '重新命名班級';
  document.getElementById('class-modal-note').textContent = '學生和負責這個班的教師會一起改到新名稱。';
  document.getElementById('class-name').value = name;
  document.getElementById('class-error').textContent = '';
  document.getElementById('class-modal').classList.remove('hidden');
}

async function saveClassModal() {
  const oldName = document.getElementById('class-old-name').value.trim();
  const name = document.getElementById('class-name').value.trim();
  const errEl = document.getElementById('class-error');
  errEl.textContent = '';
  const res = oldName
    ? await apiFetch('/api/classes', { method: 'PUT', body: JSON.stringify({ oldName, newName: name }) })
    : await apiFetch('/api/classes', { method: 'POST', body: JSON.stringify({ name }) });
  if (!res.ok) {
    errEl.textContent = res.data?.error || '無法儲存班級';
    return;
  }
  closeModal('class-modal');
  showToast(oldName ? '班級名稱已更新' : `已建立班級 ${name}`);
  await loadClasses();
  if (!document.getElementById('view-admin').classList.contains('hidden')) initAdminConsole();
}

async function deleteClass(name) {
  if (!confirm(`確定要刪除班級「${name}」嗎？班上還有學生時不能刪除。`)) return;
  const res = await apiFetch(`/api/classes?name=${encodeURIComponent(name)}`, { method: 'DELETE' });
  if (!res.ok) {
    showToast(res.data?.error || '無法刪除班級');
    return;
  }
  showToast(`已刪除班級 ${name}`);
  await loadClasses();
  initAdminConsole();
}

async function saveUserModal() {
  const id = document.getElementById('um-id').value;
  const errEl = document.getElementById('um-error');
  errEl.textContent = '';

  const role = document.getElementById('um-role').value;
  const isStudent = role === 'Student';
  const quotaText = document.getElementById('um-quota').value.trim();
  const payload = {
    username: document.getElementById('um-username').value.trim(),
    password: document.getElementById('um-password').value,
    displayName: document.getElementById('um-displayname').value.trim(),
    role,
    className: isStudent
      ? document.getElementById('um-class-select').value.trim()
      : document.getElementById('um-class').value.trim(),
    seatNumber: document.getElementById('um-seat').value ? Number(document.getElementById('um-seat').value) : null,
    isActive: document.getElementById('um-active').value === 'true',
    studentQuota: quotaText === '' ? null : Number(quotaText),
    updateQuota: role === 'Teacher' && state.user?.role === 'Admin',
    managedClasses: role === 'Teacher' && state.user?.role === 'Admin'
      ? Array.from(document.querySelectorAll('.um-class-chk:checked')).map(el => el.value)
      : null
  };

  let res;
  if (!id) {
    res = await apiFetch('/api/users', { method: 'POST', body: JSON.stringify(payload) });
  } else {
    res = await apiFetch(`/api/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify({
        displayName: payload.displayName,
        password: payload.password || null,
        className: payload.className,
        seatNumber: payload.seatNumber,
        isActive: payload.isActive,
        role: payload.role,
        studentQuota: payload.studentQuota,
        updateQuota: payload.updateQuota,
        managedClasses: payload.managedClasses
      })
    });
  }

  if (!res.ok) {
    errEl.textContent = res.data?.error || '儲存失敗';
    return;
  }

  closeModal('user-modal');
  showToast(id ? '帳號資料已更新！' : '已成功建立帳號！');
  await loadClasses();
  if (!document.getElementById('view-admin').classList.contains('hidden')) initAdminConsole();
  if (!document.getElementById('view-teacher').classList.contains('hidden')) loadTeacherStudents();
}

async function deleteUser(id, username, source) {
  if (!confirm(`確定要刪除帳號「${username}」嗎？如果是學生，評測紀錄也會一併刪除。`)) return;
  const res = await apiFetch(`/api/users/${id}`, { method: 'DELETE' });
  if (!res.ok) {
    showToast(res.data?.error || '刪除失敗');
    return;
  }
  showToast(`已刪除帳號 ${username}`);
  if (source === 'admin') initAdminConsole();
  else loadTeacherStudents();
  loadClasses();
}

// ==================== PROBLEM CRUD MODAL ====================
function openProblemModal(p = null) {
  document.getElementById('pm-id').value = p ? p.id : '';
  document.getElementById('prob-modal-title').textContent = p ? `編輯關卡：${p.code}` : '新增自訂關卡';
  document.getElementById('pm-code').value = p ? p.code : '';
  document.getElementById('pm-title').value = p ? p.title : '';
  document.getElementById('pm-diff').value = p ? p.difficulty : 'Beginner';
  document.getElementById('pm-cat').value = p ? p.category : '自訂演算法';
  document.getElementById('pm-xp').value = p ? p.xpReward : 100;
  document.getElementById('pm-order').value = p ? p.orderIndex : 20;
  document.getElementById('pm-story').value = p ? p.story : '';
  document.getElementById('pm-desc').value = p ? p.description : '';
  document.getElementById('pm-input').value = p ? p.inputSpec : '無輸入';
  document.getElementById('pm-output').value = p ? p.outputSpec : '說出指定答案';
  document.getElementById('pm-rules').value = p ? p.judgeRulesJson : JSON.stringify({
    RequiredHatOpcodes: ['event_whenflagclicked'],
    RequiredOpcodes: ['looks_say'],
    MinBlocks: 2,
    TestCases: [
      { Name: '測資 #1：積木結構檢查', Weight: 40, CheckType: 'StaticAST', Inputs: [], ExpectedOutputs: [], FailureHint: '請接上綠旗積木' },
      { Name: '測資 #2：輸出檢查', Weight: 60, CheckType: 'ExecutionSayContains', Inputs: [], ExpectedOutputs: ['Hello'], FailureHint: '請說出 Hello' }
    ]
  }, null, 2);
  document.getElementById('problem-modal').classList.remove('hidden');
}

async function saveProblemModal() {
  const id = document.getElementById('pm-id').value;
  const payload = {
    code: document.getElementById('pm-code').value.trim(),
    title: document.getElementById('pm-title').value.trim(),
    difficulty: document.getElementById('pm-diff').value,
    category: document.getElementById('pm-cat').value.trim(),
    story: document.getElementById('pm-story').value.trim(),
    description: document.getElementById('pm-desc').value.trim(),
    inputSpec: document.getElementById('pm-input').value.trim(),
    outputSpec: document.getElementById('pm-output').value.trim(),
    hintBlocksJson: '[]',
    starterConfigJson: '{}',
    judgeRulesJson: document.getElementById('pm-rules').value,
    xpReward: Number(document.getElementById('pm-xp').value),
    orderIndex: Number(document.getElementById('pm-order').value),
    isActive: true
  };

  const res = id
    ? await apiFetch(`/api/problems/${id}`, { method: 'PUT', body: JSON.stringify(payload) })
    : await apiFetch('/api/problems', { method: 'POST', body: JSON.stringify(payload) });

  if (!res.ok) {
    showToast(res.data?.error || '儲存題目失敗');
    return;
  }
  closeModal('problem-modal');
  showToast('關卡已儲存！');
  await loadProblems();
  loadTeacherProblems();
}

async function deleteProblem(id, code) {
  if (!confirm(`確定要刪除關卡「${code}」嗎？`)) return;
  const res = await apiFetch(`/api/problems/${id}`, { method: 'DELETE' });
  if (res.ok) {
    showToast(`已刪除關卡 ${code}`);
    await loadProblems();
    loadTeacherProblems();
  }
}

window.addEventListener('DOMContentLoaded', initApp);

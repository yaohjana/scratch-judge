(function () {
  const RARITY_META = {
    Common: { label: '普通 Common', ring: '#10b981', fill: '#064e3b', stroke: '#34d399', accent: '#6ee7b7' },
    Rare: { label: '稀有 Rare', ring: '#38bdf8', fill: '#0c4a6e', stroke: '#7dd3fc', accent: '#bae6fd' },
    Epic: { label: '史詩 Epic', ring: '#a855f7', fill: '#4c1d95', stroke: '#d8b4fe', accent: '#f3e8ff' },
    Legendary: { label: '傳奇 Legendary', ring: '#facc15', fill: '#78350f', stroke: '#fde047', accent: '#fef08a' }
  };

  const CATEGORY_LABELS = {
    all: '全部成就',
    milestone: '🗺️ 大陸里程碑',
    region: '🏰 四大區域',
    concept: '🧩 程式觀念',
    boss: '⚔️ 首領與特殊',
    secret: '🎮 彩蛋與榮耀'
  };

  const uiState = {
    statusFilter: 'all',
    categoryFilter: 'all',
    searchQuery: '',
    pokedNpc: false,
    knownUnlockedIds: null
  };

  function getStoreKey() {
    const uname = (typeof state !== 'undefined' && state.user?.username) ? state.user.username : 'guest';
    return `sq_ach_${uname}`;
  }

  function loadPersisted() {
    try {
      return JSON.parse(localStorage.getItem(getStoreKey()) || '{"unlockedAt":{},"pokedNpc":false}');
    } catch {
      return { unlockedAt: {}, pokedNpc: false };
    }
  }

  function savePersisted(data) {
    try {
      localStorage.setItem(getStoreKey(), JSON.stringify(data));
    } catch { /* ignore storage quota errors */ }
  }

  function escapeAchHtml(s) {
    return String(s ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function formatUnlockDate(ts) {
    if (!ts) return '已達成成就';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '已達成成就';
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `解鎖於 ${d.getFullYear()}/${mm}/${dd} ${hh}:${mi}`;
  }

  function getMotifSvg(artType, fg, sub) {
    switch (artType) {
      case 'sprout':
        return `<path d="M32 46V27M32 33C23 33 19 25 22 19C28 19 32 24 32 33ZM32 28C32 21 37 16 44 17C45 25 40 30 32 28Z" fill="${fg}" stroke="${sub}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
      case 'sword':
        return `<path d="M43 17L25 35L21 31L18 34L23 39L17 45L19 47L25 41L30 46L33 43L29 39L47 21L47 17Z" fill="${fg}" stroke="${sub}" stroke-width="1.6" stroke-linejoin="round"/>`;
      case 'shields':
        return `<path d="M22 20L32 16L42 20V32C42 39 37 44 32 47C27 44 22 39 22 32Z" fill="${fg}" stroke="${sub}" stroke-width="2"/><path d="M32 22V41M26 29H38" stroke="${sub}" stroke-width="2.2" stroke-linecap="round"/>`;
      case 'knight':
        return `<path d="M23 44V30C23 22 27 18 32 18C38 18 42 23 42 30V44Z" fill="${fg}" stroke="${sub}" stroke-width="1.8"/><path d="M25 29H40M32 29V40" stroke="${sub}" stroke-width="2.2"/><path d="M28 18L32 12L36 18" fill="${sub}"/>`;
      case 'crown':
        return `<path d="M17 42L19 23L27 31L32 19L37 31L45 23L47 42Z" fill="${fg}" stroke="${sub}" stroke-width="2" stroke-linejoin="round"/><rect x="18" y="43" width="28" height="4" rx="2" fill="${sub}"/>`;
      case 'archmage':
        return `<path d="M19 37H45L41 32L32 14L23 32Z" fill="${fg}" stroke="${sub}" stroke-width="2" stroke-linejoin="round"/><polygon points="32,23 34,28 39,28 35,31 36,36 32,33 28,36 29,31 25,28 30,28" fill="${sub}"/><circle cx="32" cy="44" r="4" fill="${sub}"/>`;
      case 'globe':
        return `<circle cx="32" cy="32" r="14" fill="none" stroke="${fg}" stroke-width="2.5"/><ellipse cx="32" cy="32" rx="7" ry="14" fill="none" stroke="${sub}" stroke-width="1.8"/><line x1="18" y1="32" x2="46" y2="32" stroke="${sub}" stroke-width="1.8"/><path d="M21 24H43M21 40H43" stroke="${fg}" stroke-width="1.5"/>`;
      case 'forest_tree':
        return `<rect x="29" y="36" width="6" height="12" rx="1.5" fill="${sub}"/><polygon points="32,14 45,30 37,30 46,40 18,40 27,30 19,30" fill="${fg}" stroke="${sub}" stroke-width="1.6" stroke-linejoin="round"/>`;
      case 'forest_castle':
        return `<rect x="20" y="29" width="24" height="17" fill="${fg}" stroke="${sub}" stroke-width="1.8"/><polygon points="18,29 24,18 30,29" fill="${sub}"/><polygon points="34,29 40,18 46,29" fill="${sub}"/><polygon points="27,25 32,14 37,25" fill="${fg}" stroke="${sub}" stroke-width="1.5"/><rect x="29" y="37" width="6" height="9" rx="3" fill="${sub}"/>`;
      case 'anchor':
        return `<circle cx="32" cy="20" r="3.5" fill="none" stroke="${sub}" stroke-width="2.2"/><path d="M32 24V44M24 28H40M20 35C20 42 26 46 32 46C38 46 44 42 44 35" fill="none" stroke="${fg}" stroke-width="2.8" stroke-linecap="round"/>`;
      case 'ship':
        return `<path d="M18 38H46L42 46H22Z" fill="${sub}"/><path d="M32 16V38M32 18L44 33H32ZM30 22L20 33H30Z" fill="${fg}" stroke="${sub}" stroke-width="1.6" stroke-linejoin="round"/>`;
      case 'gear':
        return `<circle cx="32" cy="32" r="9" fill="none" stroke="${fg}" stroke-width="5"/><circle cx="32" cy="32" r="4" fill="${sub}"/><path d="M32 16V21M32 43V48M16 32H21M43 32H48M21 21L24 24M40 40L43 43M43 21L40 24M24 40L21 43" stroke="${sub}" stroke-width="3.2" stroke-linecap="round"/>`;
      case 'furnace':
        return `<path d="M21 45V27C21 21 26 17 32 17C38 17 43 21 43 27V45Z" fill="${fg}" stroke="${sub}" stroke-width="2"/><path d="M27 45V35C27 31 32 27 32 27C32 27 37 31 37 35V45Z" fill="${sub}"/>`;
      case 'star':
        return `<polygon points="32,14 36.8,25.5 49,26.6 39.6,34.7 42.5,47 32,40.4 21.5,47 24.4,34.7 15,26.6 27.2,25.5" fill="${fg}" stroke="${sub}" stroke-width="2" stroke-linejoin="round"/>`;
      case 'galaxy':
        return `<ellipse cx="32" cy="32" rx="16" ry="6.5" transform="rotate(-25 32 32)" fill="none" stroke="${sub}" stroke-width="2.2"/><ellipse cx="32" cy="32" rx="16" ry="6.5" transform="rotate(35 32 32)" fill="none" stroke="${fg}" stroke-width="2.2"/><circle cx="32" cy="32" r="5" fill="${sub}"/>`;
      case 'chat':
        return `<path d="M18 21H46V38H30L22 45V38H18Z" fill="${fg}" stroke="${sub}" stroke-width="2" stroke-linejoin="round"/><circle cx="26" cy="29.5" r="2" fill="${sub}"/><circle cx="32" cy="29.5" r="2" fill="${sub}"/><circle cx="38" cy="29.5" r="2" fill="${sub}"/>`;
      case 'compass':
        return `<circle cx="32" cy="32" r="14" fill="none" stroke="${sub}" stroke-width="2.2"/><polygon points="32,20 36,32 32,44 28,32" fill="${fg}" stroke="${sub}" stroke-width="1.5"/><circle cx="32" cy="32" r="2.2" fill="${sub}"/>`;
      case 'loop':
        return `<path d="M21 30C21 23 26 19 32 19C38 19 42 22 44 27M43 34C43 41 38 45 32 45C26 45 22 42 20 37" fill="none" stroke="${fg}" stroke-width="3" stroke-linecap="round"/><polygon points="45,21 46,29 38,27" fill="${sub}"/><polygon points="19,43 18,35 26,37" fill="${sub}"/>`;
      case 'scales':
        return `<path d="M32 17V45M22 45H42M20 24H44" stroke="${sub}" stroke-width="2.5" stroke-linecap="round"/><path d="M20 24L16 34H24ZM44 24L40 34H48Z" fill="${fg}" stroke="${sub}" stroke-width="1.5" stroke-linejoin="round"/>`;
      case 'potion':
        return `<rect x="28" y="16" width="8" height="5" rx="1.5" fill="${sub}"/><path d="M28 21V26L18 41C17 44 19 46 22 46H42C45 46 47 44 46 41L36 26V21Z" fill="${fg}" stroke="${sub}" stroke-width="2" stroke-linejoin="round"/><line x1="23" y1="38" x2="41" y2="38" stroke="${sub}" stroke-width="2"/>`;
      case 'scroll':
        return `<rect x="21" y="19" width="22" height="26" rx="3" fill="${fg}" stroke="${sub}" stroke-width="2"/><path d="M26 26H38M26 32H38M26 38H34" stroke="${sub}" stroke-width="2.2" stroke-linecap="round"/>`;
      case 'boss_skull':
        return `<path d="M22 30C22 21 26 18 32 18C38 18 42 21 42 30C42 35 39 38 37 40V45H27V40C25 38 22 35 22 30Z" fill="${fg}" stroke="${sub}" stroke-width="2"/><circle cx="27.5" cy="30" r="2.6" fill="${sub}"/><circle cx="36.5" cy="30" r="2.6" fill="${sub}"/>`;
      case 'dragon':
        return `<path d="M18 41L23 27L19 20L27 23L32 16L37 23L45 20L41 27L46 41L36 37L32 45L28 37Z" fill="${fg}" stroke="${sub}" stroke-width="1.8" stroke-linejoin="round"/><circle cx="28" cy="29" r="2" fill="${sub}"/><circle cx="36" cy="29" r="2" fill="${sub}"/>`;
      case 'map':
        return `<polygon points="18,21 27,18 37,22 46,19 46,43 37,46 27,42 18,45" fill="${fg}" stroke="${sub}" stroke-width="2" stroke-linejoin="round"/><path d="M27 18V42M37 22V46" stroke="${sub}" stroke-width="1.6"/>`;
      case 'xp_gem':
        return `<polygon points="32,15 46,27 32,48 18,27" fill="${fg}" stroke="${sub}" stroke-width="2" stroke-linejoin="round"/><polygon points="32,15 38,27 32,48 26,27" fill="${sub}" opacity="0.55"/>`;
      case 'flame':
        return `<path d="M32 16C32 16 44 26 44 35C44 42 39 47 32 47C25 47 20 42 20 35C20 29 24 24 27 22C26 27 29 29 29 29C29 23 32 16 32 16Z" fill="${fg}" stroke="${sub}" stroke-width="2" stroke-linejoin="round"/>`;
      case 'monster':
      default:
        return `<path d="M19 37C19 26 25 21 32 21C39 21 45 26 45 37C45 43 40 46 32 46C24 46 19 43 19 37Z" fill="${fg}" stroke="${sub}" stroke-width="2"/><path d="M32 21V15L37 17" fill="none" stroke="${sub}" stroke-width="2.2" stroke-linecap="round"/><circle cx="27" cy="34" r="2.5" fill="${sub}"/><circle cx="37" cy="34" r="2.5" fill="${sub}"/>`;
    }
  }

  function buildAchievementSvg(artType, rarity, unlocked) {
    const meta = RARITY_META[rarity] || RARITY_META.Common;
    const bgFill = unlocked ? meta.fill : '#1e293b';
    const borderCol = unlocked ? meta.stroke : '#475569';
    const ringCol = unlocked ? meta.ring : '#334155';
    const fg = unlocked ? '#ffffff' : '#64748b';
    const sub = unlocked ? meta.accent : '#475569';

    let frameSvg = '';
    if (rarity === 'Legendary') {
      frameSvg = `
        <polygon points="32,2 41,10 53,9 54,21 62,32 54,43 53,55 41,54 32,62 23,54 11,55 10,43 2,32 10,21 11,9 23,10" fill="${bgFill}" stroke="${borderCol}" stroke-width="2.5" />
        <circle cx="32" cy="32" r="22" fill="none" stroke="${ringCol}" stroke-width="1.5" stroke-dasharray="3 3" />
      `;
    } else if (rarity === 'Epic') {
      frameSvg = `
        <polygon points="20,4 44,4 60,20 60,44 44,60 20,60 4,44 4,20" fill="${bgFill}" stroke="${borderCol}" stroke-width="2.8" />
        <polygon points="22,9 42,9 55,22 55,42 42,55 22,55 9,42 9,22" fill="none" stroke="${ringCol}" stroke-width="1.4" />
      `;
    } else if (rarity === 'Rare') {
      frameSvg = `
        <polygon points="32,3 57,17 57,47 32,61 7,47 7,17" fill="${bgFill}" stroke="${borderCol}" stroke-width="2.8" />
        <polygon points="32,8 52,20 52,44 32,56 12,44 12,20" fill="none" stroke="${ringCol}" stroke-width="1.3" />
      `;
    } else {
      frameSvg = `
        <rect x="4" y="4" width="56" height="56" rx="14" fill="${bgFill}" stroke="${borderCol}" stroke-width="2.8" />
        <rect x="9" y="9" width="46" height="46" rx="10" fill="none" stroke="${ringCol}" stroke-width="1.3" opacity="0.65" />
      `;
    }

    const lockOverlay = unlocked ? '' : `
      <g transform="translate(42,42)">
        <circle cx="10" cy="10" r="9" fill="#0f172a" stroke="#64748b" stroke-width="1.5"/>
        <path d="M7 9V7.5C7 5.8 8.3 4.8 10 4.8C11.7 4.8 13 5.8 13 7.5V9M6.5 9H13.5V14.5H6.5Z" fill="#94a3b8"/>
      </g>
    `;

    return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">${frameSvg}${getMotifSvg(artType, fg, sub)}${lockOverlay}</svg>`;
  }

  function computeMetrics() {
    const probs = (typeof state !== 'undefined' && Array.isArray(state.problems)) ? state.problems : [];
    const acProbs = probs.filter(p => p.userBestVerdict === 'AC');
    const byTier = t => acProbs.filter(p => p.difficulty === t).length;
    const matchText = (rx, extraFn) => acProbs.filter(p => rx.test(`${p.category} ${p.title} ${p.description}`) || (extraFn && extraFn(p))).length;

    const z0Ac = byTier('Beginner');
    const z1Ac = byTier('Basic');
    const z2Ac = byTier('Intermediate');
    const z3Ac = byTier('Advanced');
    const bossAc = acProbs.filter(p => {
      const n = parseInt(String(p.code || '').slice(1), 10);
      return n === 10 || n === 20;
    }).length;
    const realmsVisited = [z0Ac, z1Ac, z2Ac, z3Ac].filter(c => c > 0).length;

    const stored = loadPersisted();
    if (stored.pokedNpc) uiState.pokedNpc = true;

    const xp = (typeof state !== 'undefined' && state.user?.xp) ? state.user.xp : 0;
    const streak = (typeof state !== 'undefined' && state.acStreak) ? state.acStreak : 0;
    const pureSPlusAc = acProbs.filter(p => (p.userBestScore ?? 0) >= 100).length;
    const selfReliantAc = acProbs.filter(p => (p.userBestScore ?? 0) >= 70).length;

    return {
      totalAc: acProbs.length,
      pureSPlusAc,
      selfReliantAc,
      z0Ac,
      z1Ac,
      z2Ac,
      z3Ac,
      ioAc: matchText(/外觀|輸入|輸出|字串|序|事件|打招呼|廣播|歡呼/),
      motionAc: matchText(/坐標|座標|原點|移動|象限|幾何|多邊形|轉角|轉向|走廊|方向/),
      loopAc: matchText(/迴圈|循環|巡邏|巡迴|遞推|重複|階梯|階層|數列/),
      condAc: matchText(/條件|比較|分支|邏輯|餘數|奇偶|判定|審判/),
      dataAc: matchText(/變數|清單|運算|陣列|統計|平均|總和|極值|面積|平方/),
      algoAc: matchText(/演算法|質數|完全數|反轉|進制|搜尋|排序|方程式|迴文|數列/, p => p.difficulty === 'Advanced'),
      bossAc,
      realmsVisited,
      xp,
      streak,
      pokedNpc: uiState.pokedNpc
    };
  }

  const ACHIEVEMENTS_CATALOG = [
    // Milestone (7)
    { id: 'first_ac', cat: 'milestone', rarity: 'Common', art: 'sprout', globalPct: 86, title: '初啼新星', desc: '完成第 1 道 Scratch AC 自動評測關卡。', eval: m => ({ cur: Math.min(m.totalAc, 1), max: 1 }) },
    { id: 'ac_5', cat: 'milestone', rarity: 'Common', art: 'sword', globalPct: 68, title: '見習冒險者', desc: '累計突破 5 道不同的 Scratch 關卡。', eval: m => ({ cur: Math.min(m.totalAc, 5), max: 5 }) },
    { id: 'ac_10', cat: 'milestone', rarity: 'Common', art: 'shields', globalPct: 51, title: '十連破陣', desc: '累計突破 10 道不同的 Scratch 關卡。', eval: m => ({ cur: Math.min(m.totalAc, 10), max: 10 }) },
    { id: 'ac_20', cat: 'milestone', rarity: 'Rare', art: 'knight', globalPct: 34, title: '二十關斬將', desc: '累計突破 20 道關卡，晉升堅強戰力！', eval: m => ({ cur: Math.min(m.totalAc, 20), max: 20 }) },
    { id: 'ac_40', cat: 'milestone', rarity: 'Epic', art: 'crown', globalPct: 16, title: '半壁江山', desc: '完成一半以上的大陸試煉（40 / 80 關）。', eval: m => ({ cur: Math.min(m.totalAc, 40), max: 40 }) },
    { id: 'ac_60', cat: 'milestone', rarity: 'Epic', art: 'archmage', globalPct: 8, title: '魔導宗師', desc: '累計突破 60 道高難度試煉關卡。', eval: m => ({ cur: Math.min(m.totalAc, 60), max: 60 }) },
    { id: 'ac_80', cat: 'milestone', rarity: 'Legendary', art: 'globe', globalPct: 2, title: '艾爾戈全制霸', desc: '升起全大陸 80 座勝利紅旗，完成完美制霸！', eval: m => ({ cur: Math.min(m.totalAc, 80), max: 80 }) },

    // Region (8)
    { id: 'z0_5', cat: 'region', rarity: 'Common', art: 'forest_tree', globalPct: 62, title: '森域守護者', desc: '在入門「🌿 晨曦精靈森域」突破 5 關。', eval: m => ({ cur: Math.min(m.z0Ac, 5), max: 5 }) },
    { id: 'z0_20', cat: 'region', rarity: 'Rare', art: 'forest_castle', globalPct: 28, title: '晨曦王城領主', desc: '全數通關入門「🌿 晨曦精靈森域」20 關。', eval: m => ({ cur: Math.min(m.z0Ac, 20), max: 20 }) },
    { id: 'z1_3', cat: 'region', rarity: 'Common', art: 'anchor', globalPct: 54, title: '星砂航海家', desc: '在基礎「💎 琉璃星砂群島」突破 3 關。', eval: m => ({ cur: Math.min(m.z1Ac, 3), max: 3 }) },
    { id: 'z1_20', cat: 'region', rarity: 'Rare', art: 'ship', globalPct: 19, title: '七海領航王', desc: '全數通關基礎「💎 琉璃星砂群島」20 關。', eval: m => ({ cur: Math.min(m.z1Ac, 20), max: 20 }) },
    { id: 'z2_3', cat: 'region', rarity: 'Common', art: 'gear', globalPct: 44, title: '機巧工程師', desc: '在進階「⚙️ 赤焰機巧城塞」突破 3 關。', eval: m => ({ cur: Math.min(m.z2Ac, 3), max: 3 }) },
    { id: 'z2_20', cat: 'region', rarity: 'Epic', art: 'furnace', globalPct: 11, title: '赤焰鍛造宗師', desc: '全數通關進階「⚙️ 赤焰機巧城塞」20 關。', eval: m => ({ cur: Math.min(m.z2Ac, 20), max: 20 }) },
    { id: 'z3_3', cat: 'region', rarity: 'Rare', art: 'star', globalPct: 31, title: '星界魔導師', desc: '在高階「🌌 蒼穹星界聖域」突破 3 關。', eval: m => ({ cur: Math.min(m.z3Ac, 3), max: 3 }) },
    { id: 'z3_20', cat: 'region', rarity: 'Legendary', art: 'galaxy', globalPct: 4, title: '蒼穹演算法之神', desc: '全數通關高階「🌌 蒼穹星界聖域」20 關。', eval: m => ({ cur: Math.min(m.z3Ac, 20), max: 20 }) },

    // Concept (6)
    { id: 'cs_io', cat: 'concept', rarity: 'Common', art: 'chat', globalPct: 72, title: '對話魔術師', desc: '通過 2 題外觀輸出與互動詢問類關卡。', eval: m => ({ cur: Math.min(m.ioAc, 2), max: 2 }) },
    { id: 'cs_motion', cat: 'concept', rarity: 'Common', art: 'compass', globalPct: 58, title: '幾何巡航員', desc: '通過 2 題舞台直角座標與方向位移關卡。', eval: m => ({ cur: Math.min(m.motionAc, 2), max: 2 }) },
    { id: 'cs_loop', cat: 'concept', rarity: 'Rare', art: 'loop', globalPct: 41, title: '迴圈永動機', desc: '通過 3 題重複迴圈與幾何巡迴結構關卡。', eval: m => ({ cur: Math.min(m.loopAc, 3), max: 3 }) },
    { id: 'cs_cond', cat: 'concept', rarity: 'Rare', art: 'scales', globalPct: 37, title: '邏輯審判官', desc: '通過 3 題條件判斷與關係邏輯分支關卡。', eval: m => ({ cur: Math.min(m.condAc, 3), max: 3 }) },
    { id: 'cs_data', cat: 'concept', rarity: 'Epic', art: 'potion', globalPct: 24, title: '資料鍊金師', desc: '通過 4 題變數運算或清單陣列資料關卡。', eval: m => ({ cur: Math.min(m.dataAc, 4), max: 4 }) },
    { id: 'cs_algo', cat: 'concept', rarity: 'Legendary', art: 'scroll', globalPct: 9, title: '演算法建築師', desc: '通過 4 題進階／高階演算法與數論關卡。', eval: m => ({ cur: Math.min(m.algoAc, 4), max: 4 }) },

    // Boss & Special (4)
    { id: 'boss_1', cat: 'boss', rarity: 'Rare', art: 'boss_skull', globalPct: 33, title: '首領討伐者', desc: '擊破任 1 座區域守門首領關（第 10 或 20 關）。', eval: m => ({ cur: Math.min(m.bossAc, 1), max: 1 }) },
    { id: 'boss_4', cat: 'boss', rarity: 'Epic', art: 'sword', globalPct: 14, title: '四界破陣王', desc: '累計擊破 4 座以上區域守門首領關卡。', eval: m => ({ cur: Math.min(m.bossAc, 4), max: 4 }) },
    { id: 'boss_8', cat: 'boss', rarity: 'Legendary', art: 'dragon', globalPct: 3, title: '八大魔王剋星', desc: '征服全大陸 8 座區域守門首領魔王關卡！', eval: m => ({ cur: Math.min(m.bossAc, 8), max: 8 }) },
    { id: 'four_realms', cat: 'boss', rarity: 'Rare', art: 'map', globalPct: 29, title: '四界旅行家', desc: '四大奇幻區域皆至少突破 1 道關卡。', eval: m => ({ cur: Math.min(m.realmsVisited, 4), max: 4 }) },

    // Secret & Glory (6)
    { id: 'xp_2000', cat: 'secret', rarity: 'Epic', art: 'xp_gem', globalPct: 21, title: '兩千經驗大關', desc: '勇者累積獲得 2,000 XP 以上經驗值。', eval: m => ({ cur: Math.min(m.xp, 2000), max: 2000 }) },
    { id: 'streak_master', cat: 'secret', rarity: 'Rare', art: 'flame', globalPct: 26, title: '連戰皆捷', desc: '單次連續 AC 破關 3 題，或累計通過 12 關。', eval: m => ({ cur: m.streak >= 3 ? 12 : Math.min(m.totalAc, 12), max: 12 }) },
    { id: 'npc_whisperer', cat: 'secret', rarity: 'Common', art: 'monster', globalPct: 47, title: '魔物圖鑑學家', desc: '在 3D 地圖點擊沿途怪物、寶箱或四大主城觸發互動。', eval: m => ({ cur: m.pokedNpc ? 1 : 0, max: 1 }) },
    { id: 'kungfu_first', cat: 'secret', rarity: 'Rare', art: 'crown', globalPct: 39, title: '真功夫初陣', desc: '不使用提示與大絕招，以 100 分（👑 S+ 無雙）突破任 1 道關卡。', eval: m => ({ cur: Math.min(m.pureSPlusAc, 1), max: 1 }) },
    { id: 'mostly_self_5', cat: 'secret', rarity: 'Epic', art: 'shields', globalPct: 22, title: '獨當一面真勇者', desc: '累計 5 道關卡以 70 分以上（靠自己或僅用小招／骨架）成功通過。', eval: m => ({ cur: Math.min(m.selfReliantAc, 5), max: 5 }) },
    { id: 'kungfu_master_10', cat: 'secret', rarity: 'Legendary', art: 'dragon', globalPct: 7, title: '無雙真功夫宗師', desc: '累計 10 道關卡以 100 分（👑 S+ 零提示真功夫）完美通關！', eval: m => ({ cur: Math.min(m.pureSPlusAc, 10), max: 10 }) }
  ];

  function evaluateAll(notifyNew = false) {
    const metrics = computeMetrics();
    const stored = loadPersisted();
    const now = Date.now();
    const newlyUnlocked = [];

    const results = ACHIEVEMENTS_CATALOG.map(def => {
      const prog = def.eval(metrics);
      const unlocked = prog.cur >= prog.max;
      if (unlocked && !stored.unlockedAt[def.id]) {
        stored.unlockedAt[def.id] = now;
      }
      if (unlocked && uiState.knownUnlockedIds && !uiState.knownUnlockedIds.has(def.id)) {
        newlyUnlocked.push(def);
      }
      return {
        ...def,
        cur: prog.cur,
        max: prog.max,
        pct: prog.max > 0 ? Math.min(100, Math.round((prog.cur / prog.max) * 100)) : 0,
        unlocked,
        unlockedAt: unlocked ? stored.unlockedAt[def.id] : null
      };
    });

    if (uiState.pokedNpc) stored.pokedNpc = true;
    savePersisted(stored);

    if (!uiState.knownUnlockedIds) {
      uiState.knownUnlockedIds = new Set(results.filter(r => r.unlocked).map(r => r.id));
    } else if (notifyNew && newlyUnlocked.length > 0) {
      newlyUnlocked.forEach(a => uiState.knownUnlockedIds.add(a.id));
      const fullNew = results.find(r => r.id === newlyUnlocked[0].id);
      if (fullNew) showSteamUnlockPopup(fullNew, false);
    }

    return results;
  }

  function showSteamUnlockPopup(ach, isPreview = true) {
    const popup = document.getElementById('steam-ach-popup');
    if (!popup || !ach) return;
    window.ScratchAudio?.playAchievementUnlock?.(ach.rarity);
    const rarityLabel = (RARITY_META[ach.rarity] || RARITY_META.Common).label;
    popup.innerHTML = `
      <div class="steam-ach-icon">${buildAchievementSvg(ach.art, ach.rarity, true)}</div>
      <div class="steam-ach-info">
        <div class="steam-ach-kicker">${isPreview ? '🎖️ 成就勳章詳情預覽' : '🏆 解鎖新成就！'} · ${escapeAchHtml(rarityLabel)}</div>
        <div class="steam-ach-title">${escapeAchHtml(ach.title)}</div>
        <div class="steam-ach-desc">${escapeAchHtml(ach.desc)}</div>
      </div>
    `;
    popup.classList.remove('hidden');
    clearTimeout(popup._timer);
    popup._timer = setTimeout(() => popup.classList.add('hidden'), 4200);
  }

  function renderHeroStrip() {
    const el = document.getElementById('hero-achievements');
    if (!el) return;
    const all = evaluateAll(false);
    const unlockedCount = all.filter(a => a.unlocked).length;
    const spotlightIds = ['first_ac', 'z0_5', 'z1_3', 'z2_3', 'z3_3', 'ac_10', 'ac_40'];
    const spotlight = spotlightIds.map(id => all.find(a => a.id === id)).filter(Boolean);

    const streakVal = (typeof state !== 'undefined' && state.acStreak) ? state.acStreak : 0;
    const streakHtml = streakVal >= 1
      ? `<span class="combo-streak-pill" title="連續通過 AC 次數">🔥 ${streakVal} 連勝 Combo</span>`
      : '';

    el.innerHTML = spotlight.map(b => `
      <button type="button"
        class="ach-badge ${b.unlocked ? 'unlocked' : 'locked'}"
        title="${escapeAchHtml(b.desc)}"
        onclick="window.ScratchAudio?.playMonsterPoke('chest');window.ScratchAchievements?.previewById('${b.id}')">
        <span class="ach-mini-svg">${buildAchievementSvg(b.art, b.rarity, b.unlocked)}</span>
        <span>${escapeAchHtml(b.title)}</span>
      </button>
    `).join('') +
      `<button type="button" class="ach-badge ach-all-btn" onclick="navigateTo('achievements')">🎖️ 全部成就 (${unlockedCount}/${all.length}) →</button>` +
      streakHtml;
  }

  function renderPage() {
    const all = evaluateAll(false);
    const unlocked = all.filter(a => a.unlocked);
    const pct = all.length ? Math.round((unlocked.length / all.length) * 100) : 0;

    // Header summary
    const headerEl = document.getElementById('ach-header-summary');
    if (headerEl) {
      const u = (typeof state !== 'undefined') ? state.user : null;
      const ownerName = u ? `${u.displayName} (${u.username}${u.className ? ` · ${u.className}` : ''})` : '訪客冒險者（登入可對應個人紀錄）';
      const byRarity = r => unlocked.filter(a => a.rarity === r).length;
      const totRarity = r => all.filter(a => a.rarity === r).length;
      headerEl.innerHTML = `
        <div class="ach-summary-top">
          <div>
            <div style="font-size:0.82rem;color:#94a3b8;font-weight:700;">個人成就陳列館</div>
            <h2 style="margin:4px 0 6px;font-size:1.55rem;color:#f8fafc;">🎖️ ${escapeAchHtml(ownerName)} 的成就殿堂</h2>
            <div class="ach-rarity-pills">
              <span class="r-pill r-Common">普通 ${byRarity('Common')}/${totRarity('Common')}</span>
              <span class="r-pill r-Rare">稀有 ${byRarity('Rare')}/${totRarity('Rare')}</span>
              <span class="r-pill r-Epic">史詩 ${byRarity('Epic')}/${totRarity('Epic')}</span>
              <span class="r-pill r-Legendary">傳奇 ${byRarity('Legendary')}/${totRarity('Legendary')}</span>
            </div>
          </div>
          <div style="text-align:right;min-width:210px;">
            <div style="font-size:1.7rem;font-weight:900;color:#fde047;">${unlocked.length} / ${all.length} <span style="font-size:1rem;color:#38bdf8;">(${pct}%)</span></div>
            <div class="ach-overall-bar"><div style="width:${pct}%"></div></div>
            <div style="font-size:0.78rem;color:#cbd5e1;margin-top:4px;">點擊任一張成就卡可於右下角預覽成就榮耀彈窗</div>
          </div>
        </div>
      `;
    }

    // 4-slot Rare Achievement Showcase shelf
    const shelfEl = document.getElementById('ach-showcase-shelf');
    if (shelfEl) {
      const rankWeight = { Legendary: 4, Epic: 3, Rare: 2, Common: 1 };
      const topUnlocked = [...unlocked]
        .sort((a, b) => (rankWeight[b.rarity] - rankWeight[a.rarity]) || (a.globalPct - b.globalPct))
        .slice(0, 4);
      const slots = [0, 1, 2, 3].map(idx => {
        const item = topUnlocked[idx];
        if (!item) {
          return `<div class="ach-showcase-item is-empty"><div>🔒 尚待解鎖稀有陳列格</div></div>`;
        }
        return `
          <div class="ach-showcase-item rarity-${item.rarity}" onclick="window.ScratchAudio?.playMonsterPoke('chest');window.ScratchAchievements?.previewById('${item.id}')">
            <div class="ach-showcase-svg">${buildAchievementSvg(item.art, item.rarity, true)}</div>
            <div>
              <div class="ach-sc-title">${escapeAchHtml(item.title)}</div>
              <div class="ach-sc-sub">${escapeAchHtml(RARITY_META[item.rarity].label)} · 全球僅 ${item.globalPct}% 擁有</div>
            </div>
          </div>
        `;
      }).join('');
      shelfEl.innerHTML = `<div class="ach-showcase-grid">${slots}</div>`;
    }

    // Cards grid with filters
    const gridEl = document.getElementById('ach-cards-grid');
    if (gridEl) {
      const q = uiState.searchQuery.trim().toLowerCase();
      const filtered = all.filter(a => {
        if (uiState.statusFilter === 'unlocked' && !a.unlocked) return false;
        if (uiState.statusFilter === 'locked' && a.unlocked) return false;
        if (uiState.categoryFilter !== 'all' && a.cat !== uiState.categoryFilter) return false;
        if (q && !`${a.title} ${a.desc} ${CATEGORY_LABELS[a.cat]}`.toLowerCase().includes(q)) return false;
        return true;
      });

      if (!filtered.length) {
        gridEl.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;color:var(--text-muted);">目前篩選條件下尚無符合的成就項目！</div>`;
        return;
      }

      gridEl.innerHTML = filtered.map(a => {
        const meta = RARITY_META[a.rarity] || RARITY_META.Common;
        return `
          <div class="ach-steam-card rarity-${a.rarity} ${a.unlocked ? 'is-unlocked' : 'is-locked'}"
               onclick="window.ScratchAudio?.playMonsterPoke('chest');window.ScratchAchievements?.previewById('${a.id}')">
            <div class="ach-icon-box">${buildAchievementSvg(a.art, a.rarity, a.unlocked)}</div>
            <div class="ach-card-body">
              <div class="ach-card-head">
                <span class="ach-card-title">${escapeAchHtml(a.title)}</span>
                <span class="ach-rarity-tag">${escapeAchHtml(meta.label)}</span>
              </div>
              <div class="ach-card-desc">${escapeAchHtml(a.desc)}</div>
              <div class="ach-prog-row">
                <div class="ach-prog-bar"><div style="width:${a.pct}%"></div></div>
                <span class="ach-prog-num">${a.cur} / ${a.max}</span>
              </div>
              <div class="ach-global-meta">
                <span>${a.unlocked ? `✅ ${escapeAchHtml(formatUnlockDate(a.unlockedAt))}` : '🔒 尚未解鎖'}</span>
                <span>全球玩家 ${a.globalPct}% 已取得</span>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  window.ScratchAchievements = {
    getAll: evaluateAll,
    renderHeroStrip,
    renderPage,
    setStatusFilter(status) {
      uiState.statusFilter = status;
      document.querySelectorAll('[data-ach-status]').forEach(b => b.classList.toggle('active', b.dataset.achStatus === status));
      renderPage();
    },
    setCategoryFilter(cat) {
      uiState.categoryFilter = cat;
      document.querySelectorAll('[data-ach-cat]').forEach(b => b.classList.toggle('active', b.dataset.achCat === cat));
      renderPage();
    },
    setSearchQuery(q) {
      uiState.searchQuery = String(q || '');
      renderPage();
    },
    previewById(id) {
      const found = evaluateAll(false).find(a => a.id === id);
      if (found) showSteamUnlockPopup(found, !found.unlocked);
    },
    onJudgeCompleted(isAc) {
      if (isAc) evaluateAll(true);
      renderHeroStrip();
      const sec = document.getElementById('view-achievements');
      if (sec && !sec.classList.contains('hidden')) renderPage();
    },
    onNpcPoked() {
      uiState.pokedNpc = true;
      evaluateAll(true);
      renderHeroStrip();
    },
    resetSessionCache() {
      uiState.knownUnlockedIds = null;
      uiState.pokedNpc = loadPersisted().pokedNpc || false;
    }
  };
})();

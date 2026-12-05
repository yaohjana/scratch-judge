(function () {
  const MENTORS = {
    Beginner: {
      key: 'mentor_Beginner',
      name: '🌿 精靈導師・艾莉絲',
      role: '晨曦森域導師',
      accent: '#10b981',
      region: '晨曦精靈森域'
    },
    Basic: {
      key: 'mentor_Basic',
      name: '💎 星砂船長・雷恩',
      role: '星砂群島領航員',
      accent: '#06b6d4',
      region: '琉璃星砂群島'
    },
    Intermediate: {
      key: 'mentor_Intermediate',
      name: '⚙️ 機巧技師・瓦爾特',
      role: '機巧城塞工程師',
      accent: '#f97316',
      region: '赤焰機巧城塞'
    },
    Advanced: {
      key: 'mentor_Advanced',
      name: '🌌 星界大賢者・瑟蕾絲',
      role: '星界聖域大賢者',
      accent: '#a855f7',
      region: '蒼穹星界聖域'
    },
    Citadel: {
      key: 'mentor_Citadel',
      name: '🕯️ 密室傳令長・霍恩',
      role: '機巧堡傳令長',
      accent: '#f59e0b',
      region: '赤焰機巧堡傳令密室'
    }
  };

  const GUARDIANS = {
    Beginner: { normal: '🍄 森林試煉精靈', boss: '🌳 古木森域霸主' },
    Basic: { normal: '🦀 珊瑚礁岩守衛', boss: '🐙 深海海妖領主' },
    Intermediate: { normal: '🤖 熔爐機巧偶人', boss: '🔥 炎核機神司令' },
    Advanced: { normal: '🔮 星輝守門幻象', boss: '🐉 蒼穹星龍魔王' },
    Citadel: { normal: '🕯️ 密室守門人', boss: '🕯️ 密室守門人' }
  };

  const slgState = {
    problem: null,
    hints: [],
    rules: {},
    isBoss: false,
    script: [],
    stepIdx: 0,
    typingTimer: null,
    fullText: '',
    typedLen: 0,
    collapsed: false,
    leftSpeaker: null,
    rightSpeaker: null,
    activeSide: 'left',
    verdictMode: null
  };

  function escapeSlgHtml(str) {
    return String(str ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function buildMouthAndEyes(mood, baseEyeColor = '#0f172a') {
    if (mood === 'cheer' || mood === 'smile') {
      return `
        <path d="M29 44 Q33 39 37 44" stroke="${baseEyeColor}" stroke-width="2.8" stroke-linecap="round" fill="none"/>
        <path d="M47 44 Q51 39 55 44" stroke="${baseEyeColor}" stroke-width="2.8" stroke-linecap="round" fill="none"/>
        <path d="M35 53 Q42 60 49 53" stroke="#be123c" stroke-width="2.6" stroke-linecap="round" fill="#fda4af"/>
        <circle cx="27" cy="49" r="3" fill="#fda4af" opacity="0.75"/>
        <circle cx="57" cy="49" r="3" fill="#fda4af" opacity="0.75"/>
      `;
    }
    if (mood === 'shock') {
      return `
        <circle cx="33" cy="43" r="4.2" fill="#fff" stroke="${baseEyeColor}" stroke-width="2"/>
        <circle cx="33" cy="43" r="1.8" fill="${baseEyeColor}"/>
        <circle cx="51" cy="43" r="4.2" fill="#fff" stroke="${baseEyeColor}" stroke-width="2"/>
        <circle cx="51" cy="43" r="1.8" fill="${baseEyeColor}"/>
        <ellipse cx="42" cy="54" rx="4.2" ry="5" fill="#9f1239"/>
        <path d="M63 32 Q66 37 63 40 Q60 37 63 32Z" fill="#38bdf8"/>
      `;
    }
    if (mood === 'thinking') {
      return `
        <circle cx="33" cy="43" r="3.2" fill="${baseEyeColor}"/>
        <circle cx="34" cy="42" r="1" fill="#fff"/>
        <circle cx="51" cy="43" r="3.2" fill="${baseEyeColor}"/>
        <circle cx="52" cy="42" r="1" fill="#fff"/>
        <line x1="29" y1="37" x2="37" y2="39" stroke="${baseEyeColor}" stroke-width="2" stroke-linecap="round"/>
        <line x1="47" y1="39" x2="55" y2="37" stroke="${baseEyeColor}" stroke-width="2" stroke-linecap="round"/>
        <path d="M37 54 H47" stroke="${baseEyeColor}" stroke-width="2.4" stroke-linecap="round"/>
      `;
    }
    // normal
    return `
      <circle cx="33" cy="43" r="3.4" fill="${baseEyeColor}"/>
      <circle cx="34.2" cy="41.8" r="1.1" fill="#fff"/>
      <circle cx="51" cy="43" r="3.4" fill="${baseEyeColor}"/>
      <circle cx="52.2" cy="41.8" r="1.1" fill="#fff"/>
      <path d="M36 53 Q42 57 48 53" stroke="${baseEyeColor}" stroke-width="2.4" stroke-linecap="round" fill="none"/>
    `;
  }

  function buildPortraitSvg(charKey, mood = 'normal') {
    const auraRing = mood === 'cheer' ? '#fde047' : (mood === 'shock' ? '#fb7185' : '#38bdf8');
    const faceFx = buildMouthAndEyes(mood);

    if (charKey === 'hero') {
      return `
        <svg viewBox="0 0 84 84" width="84" height="84" aria-hidden="true">
          <defs>
            <radialGradient id="slgBgHero" cx="50%" cy="40%" r="55%">
              <stop offset="0%" stop-color="#312e81"/>
              <stop offset="100%" stop-color="#0f172a"/>
            </radialGradient>
          </defs>
          <rect x="2" y="2" width="80" height="80" rx="16" fill="url(#slgBgHero)" stroke="${auraRing}" stroke-width="2.5"/>
          <path d="M20 80 C22 61 62 61 64 80Z" fill="#1e1b4b"/>
          <path d="M26 62 Q42 69 58 62 L55 71 Q42 75 29 71Z" fill="#06b6d4"/>
          <polygon points="22,38 26,18 36,30" fill="#ff8c1a" stroke="#c2410c" stroke-width="1.5"/>
          <polygon points="62,38 58,18 48,30" fill="#ff8c1a" stroke="#c2410c" stroke-width="1.5"/>
          <ellipse cx="42" cy="46" rx="20" ry="18" fill="#fb923c" stroke="#c2410c" stroke-width="1.5"/>
          <ellipse cx="42" cy="50" rx="15" ry="12" fill="#fed7aa"/>
          <!-- Wizard Hat -->
          <ellipse cx="42" cy="28" rx="24" ry="5.5" fill="#312e81" stroke="#6366f1" stroke-width="1.4"/>
          <polygon points="29,28 42,6 55,28" fill="#3730a3" stroke="#6366f1" stroke-width="1.4"/>
          <polygon points="42,13 44,18 49,18 45,21 46,25 42,23 38,25 39,21 35,18 40,18" fill="#facc15"/>
          ${faceFx}
          <polygon points="42,48 40,51 44,51" fill="#ea580c"/>
          ${mood === 'cheer' ? '<circle cx="15" cy="18" r="2.5" fill="#fde047"/><circle cx="70" cy="22" r="2" fill="#fde047"/>' : ''}
        </svg>
      `;
    }

    if (charKey === 'mentor_Beginner') {
      return `
        <svg viewBox="0 0 84 84" width="84" height="84" aria-hidden="true">
          <rect x="2" y="2" width="80" height="80" rx="16" fill="#064e3b" stroke="${auraRing}" stroke-width="2.5"/>
          <path d="M18 80 C21 59 63 59 66 80Z" fill="#059669"/>
          <polygon points="16,44 25,38 25,50" fill="#fde68a"/>
          <polygon points="68,44 59,38 59,50" fill="#fde68a"/>
          <circle cx="42" cy="39" r="21" fill="#34d399"/>
          <circle cx="42" cy="45" r="17" fill="#fef3c7"/>
          <path d="M24 41 Q42 21 60 41 Q54 27 42 27 Q30 27 24 41Z" fill="#10b981"/>
          <path d="M29 27 L35 19 L42 25 L49 19 L55 27" fill="none" stroke="#facc15" stroke-width="2.6" stroke-linejoin="round"/>
          ${faceFx}
          <circle cx="42" cy="69" r="4" fill="#6ee7b7" stroke="#fef08a" stroke-width="1.5"/>
        </svg>
      `;
    }

    if (charKey === 'mentor_Basic') {
      return `
        <svg viewBox="0 0 84 84" width="84" height="84" aria-hidden="true">
          <rect x="2" y="2" width="80" height="80" rx="16" fill="#0c4a6e" stroke="${auraRing}" stroke-width="2.5"/>
          <path d="M18 80 C21 60 63 60 66 80Z" fill="#0284c7"/>
          <path d="M34 62 L42 74 L50 62Z" fill="#f8fafc"/>
          <circle cx="42" cy="45" r="17" fill="#fde68a"/>
          <path d="M24 38 Q42 24 60 38Z" fill="#0f172a"/>
          <!-- Captain Hat -->
          <path d="M16 32 Q42 15 68 32 Q55 28 42 28 Q29 28 16 32Z" fill="#1e293b" stroke="#38bdf8" stroke-width="1.8"/>
          <polygon points="42,17 47,23 42,27 37,23" fill="#67e8f9"/>
          ${faceFx}
        </svg>
      `;
    }

    if (charKey === 'mentor_Intermediate') {
      return `
        <svg viewBox="0 0 84 84" width="84" height="84" aria-hidden="true">
          <rect x="2" y="2" width="80" height="80" rx="16" fill="#451a03" stroke="${auraRing}" stroke-width="2.5"/>
          <path d="M18 80 C21 60 63 60 66 80Z" fill="#b45309"/>
          <rect x="31" y="63" width="22" height="12" rx="4" fill="#334155" stroke="#facc15" stroke-width="1.4"/>
          <circle cx="42" cy="46" r="17" fill="#fed7aa"/>
          <polygon points="24,38 28,20 38,29 45,17 53,28 60,21 60,38" fill="#ea580c"/>
          <!-- Brass Goggles -->
          <rect x="25" y="24" width="14" height="10" rx="4" fill="#38bdf8" stroke="#facc15" stroke-width="2.2"/>
          <rect x="45" y="24" width="14" height="10" rx="4" fill="#38bdf8" stroke="#facc15" stroke-width="2.2"/>
          <line x1="39" y1="29" x2="45" y2="29" stroke="#facc15" stroke-width="2.2"/>
          ${faceFx}
        </svg>
      `;
    }

    if (charKey === 'mentor_Advanced') {
      return `
        <svg viewBox="0 0 84 84" width="84" height="84" aria-hidden="true">
          <rect x="2" y="2" width="80" height="80" rx="16" fill="#2e1065" stroke="${auraRing}" stroke-width="2.5"/>
          <ellipse cx="42" cy="18" rx="18" ry="5" fill="none" stroke="#facc15" stroke-width="2.2"/>
          <path d="M17 80 C20 58 64 58 67 80Z" fill="#5b21b6"/>
          <circle cx="42" cy="43" r="20" fill="#c084fc"/>
          <circle cx="42" cy="46" r="16" fill="#fef3c7"/>
          <path d="M24 38 Q42 20 60 38 Q50 28 42 29 Q34 28 24 38Z" fill="#7c3aed"/>
          <polygon points="42,30 45,35 42,40 39,35" fill="#38bdf8"/>
          ${faceFx}
        </svg>
      `;
    }

    // Stage Guardian / Boss SVG
    const isBoss = charKey === 'guardian_boss';
    const bodyCol = isBoss ? '#e11d48' : '#0ea5e9';
    const hornCol = isBoss ? '#facc15' : '#bae6fd';
    const eyeCol = mood === 'shock' ? '#fef08a' : '#fef08a';
    return `
      <svg viewBox="0 0 84 84" width="84" height="84" aria-hidden="true">
        <rect x="2" y="2" width="80" height="80" rx="16" fill="${isBoss ? '#4c0519' : '#0f172a'}" stroke="${isBoss ? '#facc15' : auraRing}" stroke-width="2.5"/>
        <polygon points="22,34 15,14 31,26" fill="${hornCol}"/>
        <polygon points="62,34 69,14 53,26" fill="${hornCol}"/>
        ${isBoss ? '<polygon points="31,23 36,12 42,20 48,12 53,23" fill="#facc15" stroke="#78350f" stroke-width="1.2"/>' : ''}
        <ellipse cx="42" cy="52" rx="22" ry="21" fill="${bodyCol}" stroke="#fff" stroke-opacity="0.35" stroke-width="1.5"/>
        ${buildMouthAndEyes(mood, eyeCol)}
      </svg>
    `;
  }

  function isBossCode(code) {
    const m = String(code || '').match(/(\d+)$/);
    if (!m) return false;
    const n = Number(m[1]);
    return n === 10 || n === 20;
  }

  function buildStageScript(p, hints, rules) {
    const diff = p.difficulty || 'Beginner';
    const mentor = MENTORS[diff] || MENTORS.Beginner;
    const boss = isBossCode(p.code);
    const guardSet = GUARDIANS[diff] || GUARDIANS.Beginner;
    const guardian = {
      key: boss ? 'guardian_boss' : 'guardian_normal',
      name: boss ? guardSet.boss : guardSet.normal,
      role: boss ? `${mentor.region}首領` : `${mentor.region}守衛`
    };
    const hero = {
      key: 'hero',
      name: '🐱 星語魔導貓',
      role: '勇者主角'
    };

    const strategyLine = `只要不拆閱提示與不召喚標準答案，完全靠自己思索破關，即可奪得「👑 S+ 真功夫無雙（100分 · 125% XP加成）」！卡關時也可依需求選擇不同輕重的支援喔！`;

    return [
      {
        side: 'right',
        speaker: guardian,
        mood: boss ? 'shock' : 'normal',
        text: `${boss ? '【頭目警戒！】' : '【關卡守衛現身】'}${p.story}`
      },
      {
        side: 'left',
        speaker: hero,
        mood: 'smile',
        text: `交給我吧！我的任務目標很明確：「${p.description}」`
      },
      {
        side: 'left',
        speaker: mentor,
        mood: 'thinking',
        text: `勇者加油！戰場情報顯示：📥 輸入「${p.inputSpec}」，📤 檢核目標是「${p.outputSpec}」。`
      },
      {
        side: 'left',
        speaker: mentor,
        mood: 'cheer',
        text: strategyLine
      }
    ];
  }

  function clearTyping() {
    if (slgState.typingTimer) {
      clearInterval(slgState.typingTimer);
      slgState.typingTimer = null;
    }
  }

  function playCurrentLine(line) {
    clearTyping();
    slgState.verdictMode = null;
    slgState.activeSide = line.side;
    if (line.side === 'left') {
      slgState.leftSpeaker = { ...line.speaker, mood: line.mood };
    } else {
      slgState.rightSpeaker = { ...line.speaker, mood: line.mood };
    }

    slgState.fullText = String(line.text || '');
    slgState.typedLen = 0;

    renderTheaterShell();

    const textEl = document.getElementById('slg-dialogue-text');
    if (!textEl) return;

    slgState.typingTimer = setInterval(() => {
      slgState.typedLen += 2;
      if (slgState.typedLen >= slgState.fullText.length) {
        slgState.typedLen = slgState.fullText.length;
        clearTyping();
        updateTextNode(true);
      } else {
        updateTextNode(false);
      }
    }, 22);
  }

  function updateTextNode(done) {
    const textEl = document.getElementById('slg-dialogue-text');
    if (!textEl) return;
    const slice = slgState.fullText.slice(0, slgState.typedLen);
    textEl.innerHTML = `${escapeSlgHtml(slice)}${done ? '' : '<span class="slg-cursor">▍</span>'}`;
  }

  function finishTypingImmediately() {
    if (!slgState.typingTimer) return false;
    clearTyping();
    slgState.typedLen = slgState.fullText.length;
    updateTextNode(true);
    return true;
  }

  function renderTheaterShell() {
    const container = document.getElementById('slg-stage-theater');
    if (!container || !slgState.problem) return;

    const p = slgState.problem;
    const diff = p.difficulty || 'Beginner';
    const mentor = MENTORS[diff] || MENTORS.Beginner;
    const leftChar = slgState.leftSpeaker || mentor;
    const rightChar = slgState.rightSpeaker || {
      key: slgState.isBoss ? 'guardian_boss' : 'guardian_normal',
      name: (GUARDIANS[diff] || GUARDIANS.Beginner)[slgState.isBoss ? 'boss' : 'normal'],
      role: mentor.region,
      mood: 'normal'
    };

    const currentSpeaker = slgState.activeSide === 'left' ? leftChar : rightChar;
    const total = slgState.script.length || 1;
    const pipsHtml = slgState.script.map((_, idx) =>
      `<span class="slg-pip ${idx === slgState.stepIdx && !slgState.verdictMode ? 'active' : idx < slgState.stepIdx ? 'done' : ''}" onclick="ScratchSlgTheater.jumpToStep(${idx})" title="第 ${idx + 1} 句對白"></span>`
    ).join('');

    const isLast = slgState.stepIdx >= total - 1;
    const nextBtnLabel = slgState.verdictMode
      ? '🔄 回到關前對話'
      : (isLast ? '🔄 重播對白 (1/' + total + ')' : `▶ 下一句 (${slgState.stepIdx + 1}/${total})`);

    const acNextBtn = slgState.verdictMode === 'AC'
      ? `<button type="button" class="slg-choice-btn slg-choice-victory" onclick="openNextProblemFromArena()">⚔️ 前往下一關 ▶</button>`
      : '';

    container.className = `slg-stage-theater theme-${escapeSlgHtml(diff)}${slgState.isBoss ? ' is-boss-stage' : ''}${slgState.collapsed ? ' collapsed' : ''}`;
    container.innerHTML = `
      <div class="slg-theater-topbar">
        <div class="slg-mission-badge">
          <span>${slgState.isBoss ? '👑 首領決戰' : '⚔️ 劇情引導'}</span>
          <strong>${escapeSlgHtml(p.code)} · ${escapeSlgHtml(mentor.region)}</strong>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <div class="slg-pips">${pipsHtml}</div>
          <button type="button" class="slg-collapse-btn" onclick="ScratchSlgTheater.toggleCollapse()">
            ${slgState.collapsed ? '🎭 展開角色對話 ▾' : '🗕 收合對話劇院 ▲'}
          </button>
        </div>
      </div>

      <div class="slg-theater-body">
        <div class="slg-portrait-card ${slgState.activeSide === 'left' ? 'is-speaking' : 'is-listening'}">
          <div class="slg-portrait-frame">${buildPortraitSvg(leftChar.key, leftChar.mood)}</div>
          <div class="slg-portrait-role">${escapeSlgHtml(leftChar.role || '夥伴')}</div>
        </div>

        <div class="slg-dialogue-panel">
          <div class="slg-dialogue-head">
            <span class="slg-speaker-tag">${escapeSlgHtml(currentSpeaker.name)}</span>
            <span class="slg-speak-side-hint">${slgState.activeSide === 'left' ? '◀ 我方陣營' : '關卡試煉 ▶'}</span>
          </div>
          <div class="slg-dialogue-text" id="slg-dialogue-text" onclick="ScratchSlgTheater.advanceOrComplete()" title="點擊可快速完成顯示或切換下一句"></div>
          <div class="slg-choice-bar">
            <button type="button" class="slg-choice-btn slg-choice-primary" id="slg-btn-next" onclick="ScratchSlgTheater.nextLine()">${nextBtnLabel}</button>
            <button type="button" class="slg-choice-btn" id="slg-btn-tactic" onclick="ScratchSlgTheater.askTacticAdvice()">🔍 戰術提示分析 (-5分)</button>
            <button type="button" class="slg-choice-btn" id="slg-btn-samples" onclick="ScratchSlgTheater.previewTestSamples()">🧪 測資情報預覽 (-5分)</button>
            <div class="mentor-assist-dropdown">
              <button type="button" class="slg-choice-btn mentor-assist-btn" id="slg-btn-mentor-assist" onclick="ScratchSlgTheater.toggleAssistMenu(event)" title="向導師請求協助會降低本關最高得分與 XP">🤝 請導師助攻（得分折減）▾</button>
              <div class="mentor-assist-menu hidden" id="slg-assist-menu">
                <div class="mentor-assist-note">⚠️ 請導師幫忙會降低本關最高得分與 XP（全靠自己可得 100分 ＋ 125% XP）</div>
                <button type="button" class="mentor-assist-item tier-1" id="slg-btn-summon-1" onclick="ScratchSlgTheater.selectAssistTier(1)">
                  <span><strong>🗡️ 小打一下</strong>（導師提示開頭）</span>
                  <span class="assist-cap-pill">上限 85 分 · 85% XP</span>
                </button>
                <button type="button" class="mentor-assist-item tier-2" id="slg-btn-summon-2" onclick="ScratchSlgTheater.selectAssistTier(2)">
                  <span><strong>⚔️ 普通攻擊</strong>（導師排好骨架）</span>
                  <span class="assist-cap-pill">上限 70 分 · 70% XP</span>
                </button>
                <button type="button" class="mentor-assist-item tier-3" id="slg-btn-summon-3" onclick="ScratchSlgTheater.selectAssistTier(3)">
                  <span><strong>☄️ 大絕招</strong>（導師示範全解）</span>
                  <span class="assist-cap-pill">上限 50 分 · 40% XP</span>
                </button>
              </div>
            </div>
            ${acNextBtn}
          </div>
        </div>

        <div class="slg-portrait-card ${slgState.activeSide === 'right' ? 'is-speaking' : 'is-listening'}">
          <div class="slg-portrait-frame">${buildPortraitSvg(rightChar.key, rightChar.mood)}</div>
          <div class="slg-portrait-role">${escapeSlgHtml(rightChar.role || '守衛')}</div>
        </div>
      </div>
    `;

    updateTextNode(slgState.typedLen >= slgState.fullText.length);
  }

  function speakCustomLine(side, speaker, mood, text, verdictMode = null) {
    clearTyping();
    slgState.verdictMode = verdictMode;
    slgState.activeSide = side;
    if (side === 'left') {
      slgState.leftSpeaker = { ...speaker, mood };
    } else {
      slgState.rightSpeaker = { ...speaker, mood };
    }
    slgState.fullText = text;
    slgState.typedLen = 0;
    renderTheaterShell();

    slgState.typingTimer = setInterval(() => {
      slgState.typedLen += 3;
      if (slgState.typedLen >= slgState.fullText.length) {
        slgState.typedLen = slgState.fullText.length;
        clearTyping();
        updateTextNode(true);
      } else {
        updateTextNode(false);
      }
    }, 18);
  }

  window.ScratchSlgTheater = {
    openStage(problem, hints) {
      if (!problem) return;
      let rules = {};
      try { rules = JSON.parse(problem.judgeRulesJson || '{}'); } catch { rules = {}; }

      slgState.problem = problem;
      slgState.hints = Array.isArray(hints) ? hints : [];
      slgState.rules = rules;
      slgState.isBoss = isBossCode(problem.code);

      const diff = problem.difficulty || 'Beginner';
      const mentor = MENTORS[diff] || MENTORS.Beginner;
      const guardSet = GUARDIANS[diff] || GUARDIANS.Beginner;

      slgState.leftSpeaker = { key: 'hero', name: '🐱 星語魔導貓', role: '勇者主角', mood: 'normal' };
      slgState.rightSpeaker = {
        key: slgState.isBoss ? 'guardian_boss' : 'guardian_normal',
        name: slgState.isBoss ? guardSet.boss : guardSet.normal,
        role: slgState.isBoss ? `${mentor.region}首領` : `${mentor.region}守衛`,
        mood: 'normal'
      };
      slgState.script = buildStageScript(problem, slgState.hints, rules);
      slgState.stepIdx = 0;
      slgState.verdictMode = null;

      playCurrentLine(slgState.script[0]);
    },

    advanceOrComplete() {
      if (finishTypingImmediately()) return;
      this.nextLine();
    },

    nextLine() {
      if (slgState.verdictMode) {
        slgState.stepIdx = 0;
        const targetLine = slgState.script[0];
        window.ScratchAudio?.playDialogueAdvance?.(targetLine?.speaker?.key);
        playCurrentLine(targetLine);
        return;
      }
      if (!slgState.script.length) return;
      slgState.stepIdx = (slgState.stepIdx + 1) % slgState.script.length;
      const targetLine = slgState.script[slgState.stepIdx];
      window.ScratchAudio?.playDialogueAdvance?.(targetLine?.speaker?.key);
      playCurrentLine(targetLine);
    },

    jumpToStep(idx) {
      if (idx < 0 || idx >= slgState.script.length) return;
      slgState.stepIdx = idx;
      const targetLine = slgState.script[idx];
      window.ScratchAudio?.playDialogueAdvance?.(targetLine?.speaker?.key);
      playCurrentLine(targetLine);
    },

    toggleAssistMenu(event) {
      if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
      const menu = document.getElementById('slg-assist-menu');
      const other = document.getElementById('studio-assist-menu');
      if (other) other.classList.add('hidden');
      if (menu) menu.classList.toggle('hidden');
    },

    selectAssistTier(tier) {
      const menu = document.getElementById('slg-assist-menu');
      if (menu) menu.classList.add('hidden');
      this.summonTier(tier);
    },

    askTacticAdvice() {
      if (!slgState.problem) return;
      if (typeof window.recordStageHintUsage === 'function') {
        window.recordStageHintUsage('tactic');
      }
      const p = slgState.problem;
      const mentor = MENTORS[p.difficulty] || MENTORS.Beginner;
      const opcodes = slgState.rules.RequiredOpcodes || slgState.rules.requiredOpcodes || [];
      const minB = slgState.rules.MinBlocks || slgState.rules.minBlocks || 1;
      const hintLabels = slgState.hints.map(h => h.label || h.Label).filter(Boolean);
      const blocksTxt = hintLabels.length ? hintLabels.join(' → ') : '當綠旗被點擊 → 依題意執行積木';

      window.ScratchAudio?.playMonsterPoke('chest');
      speakCustomLine(
        'left',
        mentor,
        'thinking',
        `【戰術分析 (-5分)｜${p.category}】這關至少需要 ${minB} 個有效積木${opcodes.length ? `，並檢核必要指令（${opcodes.length} 項）` : ''}。核心建議積木：「${blocksTxt}」。若想節省分數，自己試著拼出剩下的邏輯吧！`
      );
    },

    previewTestSamples() {
      if (!slgState.problem) return;
      if (typeof window.recordStageHintUsage === 'function') {
        window.recordStageHintUsage('samples');
      }
      const p = slgState.problem;
      const mentor = MENTORS[p.difficulty] || MENTORS.Beginner;
      const tcs = (slgState.rules.TestCases || slgState.rules.testCases || []).filter(tc =>
        (tc.CheckType || tc.checkType) !== 'StaticAST'
      );

      window.ScratchAudio?.playMonsterPoke('slime');
      if (!tcs.length) {
        speakCustomLine(
          'left',
          mentor,
          'smile',
          `【測資情報 (-5分)】這關主要檢查程式結構與規格：「${p.outputSpec}」。只要確保積木都有接在「當綠旗被點擊」下方就沒問題！`
        );
        return;
      }

      const samples = tcs.slice(0, 2).map(tc => {
        const name = tc.Name || tc.name || '測資';
        const ins = tc.Inputs || tc.inputs || [];
        const outs = tc.ExpectedOutputs || tc.expectedOutputs || [];
        const ct = tc.CheckType || tc.checkType;
        if (ct === 'ExecutionPosition') {
          const ex = tc.ExpectedX ?? tc.expectedX ?? 0;
          const ey = tc.ExpectedY ?? tc.expectedY ?? 0;
          return `${name} → 最終座標需停在 (${ex}, ${ey})`;
        }
        const inStr = ins.length ? `輸入 [${ins.join(', ')}]` : '無輸入';
        const outStr = outs.length ? `期待說出「${outs.join(' / ')}」` : '依規格輸出';
        return `${name}：${inStr} ⇒ ${outStr}`;
      });

      speakCustomLine(
        'left',
        mentor,
        'smile',
        `【測資偵察 (-5分)】我截獲了部分試煉測資範例！${samples.join(' ｜ ')}。送出評測前可以先自己心算驗證一下喔！`
      );
    },

    summonTier(tier) {
      if (typeof window.summonStarterByTier === 'function') {
        window.summonStarterByTier(tier);
      }
      const mentor = MENTORS[slgState.problem?.difficulty || 'Beginner'] || MENTORS.Beginner;
      const tierMsgs = {
        1: '🤝 已為你施展「導師助攻・小打一下」（得分上限降至 85 分 · 85% XP）！因為請導師幫忙起手，本關最高分會折減喔，剩下的交給你親自完成！',
        2: '🤝 已為你施展「導師助攻・普通攻擊」（得分上限降至 70 分 · 70% XP）！我先幫你排好積木骨架與（？）空格，快動腦填入運算邏輯吧！',
        3: '🤝 已為你施展「導師助攻・大絕招」（得分上限降至 50 分 · 40% XP）！因為由導師直接示範標準答案，得分與 XP 較少；學會後可點「🥋 重置真功夫」靠自己拿 100 分！'
      };
      speakCustomLine('left', mentor, tier === 3 ? 'thinking' : 'cheer', tierMsgs[tier] || tierMsgs[2]);
    },

    onJudgeVerdict(problem, report) {
      if (!problem || !report) return;
      slgState.problem = problem;
      const diff = problem.difficulty || 'Beginner';
      const mentor = MENTORS[diff] || MENTORS.Beginner;
      const guardSet = GUARDIANS[diff] || GUARDIANS.Beginner;
      const isAc = report.verdict === 'AC';

      slgState.rightSpeaker = {
        key: slgState.isBoss ? 'guardian_boss' : 'guardian_normal',
        name: slgState.isBoss ? guardSet.boss : guardSet.normal,
        role: slgState.isBoss ? `${mentor.region}首領` : `${mentor.region}守衛`,
        mood: isAc ? 'shock' : 'smile'
      };

      if (isAc) {
        const rank = report.masteryRank || 'S+';
        let victoryMsg = `🎉 恭喜過關！評測獲得 AC（${report.score} 分 · ${rank} 級 · ${report.assistTag || '試煉通關'}）！`;
        if (report.score >= 100) {
          victoryMsg = `👑 太強了！！零提示真功夫 S+ 滿分（100 分 · 125% XP 加成 · 耗時 ${report.executionTimeMs} ms）！全靠自己過關就是帥，點擊「⚔️ 前往下一關 ▶」吧！`;
        } else if (report.score >= 70) {
          victoryMsg = `⚔️ 漂亮的實力通關！獲得 ${report.score} 分（${rank} 級 · ${report.assistTag}），表現很出色！點擊「⚔️ 前往下一關 ▶」繼續征途！`;
        } else {
          victoryMsg = `☄️ 已透過標準答案觀摩通過（${report.score} 分 · ${rank} 級 · 40% XP）！學會這題的邏輯後，不妨點上方「🥋 重置真功夫」不看答案重打一次拿 100 分 S+ 喔！`;
        }
        speakCustomLine(
          'left',
          { key: 'hero', name: '🐱 星語魔導貓', role: '勇者主角' },
          'cheer',
          victoryMsg,
          'AC'
        );
        return;
      }

      const failedTc = (report.testCaseResults || []).find(t => !t.passed);
      const hintDetail = failedTc
        ? `在「${failedTc.name}」卡關了（實際輸出：${failedTc.actualOutput || '無'}，期待：${failedTc.expectedOutputSummary || '見題目規格'}；提示：${failedTc.message}）`
        : report.summary;

      speakCustomLine(
        'left',
        mentor,
        'shock',
        `⚡ 評測結果為 ${report.verdict}（${report.score} 分），別氣餒！我幫你看了診斷報告：${hintDetail}。修正後再戰一次！`,
        report.verdict
      );
    },

    toggleCollapse() {
      slgState.collapsed = !slgState.collapsed;
      renderTheaterShell();
    }
  };
})();

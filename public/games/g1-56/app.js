// ==================== 形状点击挑战 - 三模式合一引擎 ====================
(function () {
  'use strict';

  const STORAGE_KEY = 'shapeClickerV2Records';

  // ==================== 形状与配色库 ====================
  const SHAPES = [
    { id: 'circle',   name: '圆形',   path: '<circle cx="32" cy="32" r="24" fill="FILL" stroke="#fff" stroke-width="3.5"/>' },
    { id: 'square',   name: '方形',   path: '<rect x="10" y="10" width="44" height="44" rx="10" fill="FILL" stroke="#fff" stroke-width="3.5"/>' },
    { id: 'triangle', name: '三角形', path: '<polygon points="32,8 56,52 8,52" fill="FILL" stroke="#fff" stroke-width="3.5" stroke-linejoin="round"/>' },
    { id: 'star',     name: '星形',   path: '<polygon points="32,6 39,23 58,24 43,36 48,55 32,44 16,55 21,36 6,24 25,23" fill="FILL" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>' },
    { id: 'diamond',  name: '菱形',   path: '<polygon points="32,6 56,32 32,58 8,32" fill="FILL" stroke="#fff" stroke-width="3.5" stroke-linejoin="round"/>' }
  ];

  const COLORS = [
    { id: 'red',    name: '红色', hex: '#ef4444' },
    { id: 'blue',   name: '蓝色', hex: '#3b82f6' },
    { id: 'green',  name: '绿色', hex: '#22c55e' },
    { id: 'yellow', name: '黄色', hex: '#facc15' },
    { id: 'purple', name: '紫色', hex: '#a855f7' }
  ];

  const MODE_META = {
    rush: {
      icon: '🔥',
      title: '极限连点 · 30秒冲分',
      desc: '在倒计时圆环消失前点中形状拿连击倍率！金星 +25分/+3秒，避开黑色炸弹！',
      hint: '🔥 30秒内尽快点中出现的形状，连击越高倍率越高！'
    },
    hunter: {
      icon: '🎯',
      title: '精准猎手 · 45秒视觉搜索',
      desc: '从多个干扰图形中快速找出顶部指定的「颜色+形状」，连击越高图形越多且会移动！',
      hint: '🎯 按顶部提示找出唯一目标图形，答对加分加时！'
    },
    reaction: {
      icon: '⚡',
      title: '极速反应 · 10轮测速',
      desc: '每轮随机等待 1~2.5 秒后出现图形，第一时间点击测出你的真实反应段位！',
      hint: '⚡ 10轮反应速度挑战，图形出现瞬间立刻点击！'
    }
  };

  // ==================== DOM 引用 ====================
  const outputEl = document.getElementById('output');
  const messageEl = document.getElementById('message');
  const startOverlay = document.getElementById('startOverlay');
  const startIcon = document.getElementById('startIcon');
  const startTitle = document.getElementById('startTitle');
  const startDesc = document.getElementById('startDesc');
  const startBtn = document.getElementById('startBtn');

  const tabRush = document.getElementById('tabRush');
  const tabHunter = document.getElementById('tabHunter');
  const tabReaction = document.getElementById('tabReaction');
  const modeTabs = [tabRush, tabHunter, tabReaction];

  const stat1Label = document.getElementById('stat1Label');
  const stat1Val = document.getElementById('stat1Val');
  const stat2Label = document.getElementById('stat2Label');
  const stat2Val = document.getElementById('stat2Val');
  const stat3Label = document.getElementById('stat3Label');
  const stat3Val = document.getElementById('stat3Val');
  const stat4Label = document.getElementById('stat4Label');
  const stat4Val = document.getElementById('stat4Val');

  const restartBtn = document.getElementById('restartBtn');
  const soundBtn = document.getElementById('soundBtn');

  const resultModal = document.getElementById('resultModal');
  const resIcon = document.getElementById('resIcon');
  const resTitle = document.getElementById('resTitle');
  const resBadge = document.getElementById('resBadge');
  const resK1 = document.getElementById('resK1');
  const resV1 = document.getElementById('resV1');
  const resK2 = document.getElementById('resK2');
  const resV2 = document.getElementById('resV2');
  const resK3 = document.getElementById('resK3');
  const resV3 = document.getElementById('resV3');
  const resK4 = document.getElementById('resK4');
  const resV4 = document.getElementById('resV4');
  const playAgainBtn = document.getElementById('playAgainBtn');
  const switchModeBtn = document.getElementById('switchModeBtn');

  // ==================== Web Audio 合成音效 ====================
  let audioCtx = null;
  let soundOn = true;

  function ensureAudio() {
    if (!soundOn) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function tone(freq, dur, type, vol, endFreq) {
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
      gain.gain.setValueAtTime(vol || 0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur);
    } catch (_) {}
  }

  function sfxHit(combo) {
    const f = 420 + Math.min(combo, 14) * 35;
    tone(f, 0.11, 'triangle', 0.15, f * 1.18);
  }

  function sfxGold() {
    tone(660, 0.12, 'sine', 0.16, 990);
    setTimeout(() => tone(1046, 0.16, 'triangle', 0.14), 60);
  }

  function sfxBad() {
    tone(160, 0.18, 'sawtooth', 0.14, 90);
  }

  function sfxFinish() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'triangle', 0.13), i * 80));
  }

  // ==================== 本地最佳纪录 ====================
  function loadRecords() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        return {
          rushBest: d.rushBest || 0,
          hunterBest: d.hunterBest || 0,
          reactionBestAvg: d.reactionBestAvg || null,
          reactionBestSingle: d.reactionBestSingle || null
        };
      }
    } catch (_) {}
    return { rushBest: 0, hunterBest: 0, reactionBestAvg: null, reactionBestSingle: null };
  }

  function saveRecords() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch (_) {}
  }

  const records = loadRecords();

  // ==================== 游戏状态 ====================
  const state = {
    mode: 'rush',       // 'rush' | 'hunter' | 'reaction'
    running: false,
    paused: false,
    score: 0,
    hits: 0,
    misses: 0,
    combo: 0,
    maxCombo: 0,
    timeLeft: 30,
    nodes: [],          // 场上活跃图形
    // 反应模式专用
    round: 0,
    maxRounds: 10,
    waitingReaction: false,
    reactionStart: 0,
    reactionTimes: [],
    waitTimer: null,
    // 精准猎手目标
    hunterTarget: null
  };

  // ==================== SVG 生成工具 ====================
  function buildShapeSvg(shapeObj, colorHex, specialType) {
    if (specialType === 'gold') {
      return '<svg viewBox="0 0 64 64"><polygon points="32,4 40,22 60,24 45,37 49,57 32,46 15,57 19,37 4,24 24,22" fill="#facc15" stroke="#fff" stroke-width="3.5" stroke-linejoin="round"/><text x="32" y="39" text-anchor="middle" fill="#92400e" font-size="16" font-weight="900">★</text></svg>';
    }
    if (specialType === 'bomb') {
      return '<svg viewBox="0 0 64 64"><circle cx="32" cy="36" r="21" fill="#1e293b" stroke="#ef4444" stroke-width="3.5"/><path d="M32,15 Q38,6 46,10" stroke="#fbbf24" stroke-width="3.5" fill="none" stroke-linecap="round"/><circle cx="47" cy="10" r="3.5" fill="#ef4444"/><text x="32" y="42" text-anchor="middle" fill="#f87171" font-size="20" font-weight="900">💣</text></svg>';
    }
    return `<svg viewBox="0 0 64 64">${shapeObj.path.replace('FILL', colorHex)}</svg>`;
  }

  function buildRingSvg() {
    return '<svg class="shape-ring" viewBox="0 0 80 80"><circle cx="40" cy="40" r="36" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="4"/><circle class="ring-progress" cx="40" cy="40" r="36" fill="none" stroke="#38bdf8" stroke-width="4" stroke-linecap="round" stroke-dasharray="226.2" stroke-dashoffset="0" transform="rotate(-90 40 40)"/></svg>';
  }

  // ==================== 特效：粒子 + 飘字 + 震动 ====================
  function spawnParticles(cx, cy, color, count) {
    for (let i = 0; i < count; i++) {
      const p = document.createElement('div');
      p.className = 'fx-particle';
      const sz = 5 + Math.random() * 5;
      p.style.width = `${sz}px`;
      p.style.height = `${sz}px`;
      p.style.left = `${cx}px`;
      p.style.top = `${cy}px`;
      p.style.background = color;
      outputEl.appendChild(p);
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
      const dist = 28 + Math.random() * 44;
      requestAnimationFrame(() => {
        p.style.transform = `translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist}px) scale(0.2)`;
        p.style.opacity = '0';
      });
      setTimeout(() => p.remove(), 440);
    }
  }

  function spawnPopup(x, y, text, color) {
    const el = document.createElement('div');
    el.className = 'fx-popup';
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.color = color || '#fde047';
    el.textContent = text;
    outputEl.appendChild(el);
    setTimeout(() => el.remove(), 680);
  }

  function shakeArena() {
    outputEl.classList.remove('shake');
    void outputEl.offsetWidth;
    outputEl.classList.add('shake');
  }

  // ==================== 清理与模式切换 ====================
  function clearArenaNodes() {
    if (state.waitTimer) {
      clearTimeout(state.waitTimer);
      state.waitTimer = null;
    }
    state.nodes.forEach(n => n.el.remove());
    state.nodes = [];
  }

  function getComboMult(combo) {
    if (combo >= 18) return 5;
    if (combo >= 10) return 3;
    if (combo >= 5) return 2;
    return 1;
  }

  function selectMode(mode) {
    state.mode = mode;
    state.running = false;
    clearArenaNodes();
    resultModal.classList.remove('active');

    modeTabs.forEach(btn => btn.classList.toggle('active', btn.dataset.mode === mode));

    const meta = MODE_META[mode];
    startIcon.textContent = meta.icon;
    startTitle.textContent = meta.title;
    startDesc.textContent = meta.desc;
    startOverlay.classList.remove('hide');
    messageEl.textContent = meta.hint;

    if (mode === 'rush') {
      stat1Label.textContent = '剩余时间';
      stat2Label.textContent = '当前得分';
      stat3Label.textContent = '连击';
      stat4Label.textContent = '最高纪录';
      state.timeLeft = 30;
    } else if (mode === 'hunter') {
      stat1Label.textContent = '剩余时间';
      stat2Label.textContent = '当前得分';
      stat3Label.textContent = '连击';
      stat4Label.textContent = '最高纪录';
      state.timeLeft = 45;
    } else {
      stat1Label.textContent = '当前轮次';
      stat2Label.textContent = '本次反应';
      stat3Label.textContent = '平均反应';
      stat4Label.textContent = '最快纪录';
    }

    state.score = 0;
    state.hits = 0;
    state.misses = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.round = 0;
    state.reactionTimes = [];
    updateHUD();
  }

  function startCurrentMode() {
    ensureAudio();
    clearArenaNodes();
    resultModal.classList.remove('active');
    startOverlay.classList.add('hide');

    state.running = true;
    state.score = 0;
    state.hits = 0;
    state.misses = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.round = 0;
    state.reactionTimes = [];
    state.waitingReaction = false;

    if (state.mode === 'rush') {
      state.timeLeft = 30;
      messageEl.textContent = '🔥 快点击圆环内的图形，别让它消失！';
      spawnRushNode('normal');
    } else if (state.mode === 'hunter') {
      state.timeLeft = 45;
      spawnHunterWave();
    } else {
      scheduleReactionRound();
    }
    updateHUD();
  }

  function updateHUD() {
    stat1Val.classList.remove('low-warn');
    if (state.mode === 'rush' || state.mode === 'hunter') {
      stat1Val.textContent = `${state.timeLeft.toFixed(1)}s`;
      if (state.timeLeft <= 7) stat1Val.classList.add('low-warn');
      stat2Val.textContent = state.score;
      stat3Val.textContent = state.combo > 1 ? `${state.combo}连` : String(state.combo);
      stat4Val.textContent = state.mode === 'rush' ? records.rushBest : records.hunterBest;
      if (window.__gameBridge) window.__gameBridge.setScore(state.score);
    } else {
      stat1Val.textContent = `${state.round}/${state.maxRounds}`;
      const last = state.reactionTimes.length ? state.reactionTimes[state.reactionTimes.length - 1] : null;
      stat2Val.textContent = last !== null ? `${last.toFixed(3)}s` : '-';
      if (state.reactionTimes.length) {
        const avg = state.reactionTimes.reduce((a, b) => a + b, 0) / state.reactionTimes.length;
        stat3Val.textContent = `${avg.toFixed(3)}s`;
      } else {
        stat3Val.textContent = '-';
      }
      stat4Val.textContent = records.reactionBestSingle !== null ? `${records.reactionBestSingle.toFixed(3)}s` : '-';
      if (window.__gameBridge && state.reactionTimes.length) {
        const avgMs = (state.reactionTimes.reduce((a, b) => a + b, 0) / state.reactionTimes.length) * 1000;
        window.__gameBridge.setScore(Math.max(10, Math.round(1000 - avgMs)));
      }
    }
  }

  // ==================== 通用不重叠坐标生成 ====================
  function findFreePosition(size, existing) {
    const rect = outputEl.getBoundingClientRect();
    const pad = 16;
    const maxX = Math.max(pad, rect.width - size - pad);
    const maxY = Math.max(pad, rect.height - size - pad);
    for (let attempt = 0; attempt < 30; attempt++) {
      const x = pad + Math.random() * Math.max(1, maxX - pad);
      const y = pad + Math.random() * Math.max(1, maxY - pad);
      const cx = x + size / 2;
      const cy = y + size / 2;
      let ok = true;
      for (const n of existing) {
        const d = Math.hypot(cx - (n.x + n.size / 2), cy - (n.y + n.size / 2));
        if (d < (size + n.size) * 0.62) {
          ok = false;
          break;
        }
      }
      if (ok) return { x, y };
    }
    return {
      x: pad + Math.random() * Math.max(1, maxX - pad),
      y: pad + Math.random() * Math.max(1, maxY - pad)
    };
  }

  // ==================== 模式 1：极限连点 (Rush) ====================
  function spawnRushNode(forceType) {
    if (!state.running || state.mode !== 'rush') return;
    let type = forceType;
    if (!type) {
      const r = Math.random();
      if (r < 0.14) type = 'gold';
      else if (r < 0.28 && state.hits >= 3) type = 'bomb';
      else type = 'normal';
    }

    const baseSize = type === 'gold' ? 66 : type === 'bomb' ? 62 : Math.max(52, 80 - state.hits * 0.7);
    const size = Math.round(baseSize);
    const pos = findFreePosition(size, state.nodes);
    const shapeObj = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    const colorObj = COLORS[Math.floor(Math.random() * COLORS.length)];

    const ttl = type === 'gold'
      ? 1.55
      : type === 'bomb'
        ? 1.9
        : Math.max(1.05, 2.35 - state.hits * 0.032);

    const el = document.createElement('div');
    el.className = `shape-node ${type === 'gold' ? 'special-gold' : type === 'bomb' ? 'special-bomb' : ''}`;
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.left = `${pos.x}px`;
    el.style.top = `${pos.y}px`;
    el.innerHTML = buildShapeSvg(shapeObj, colorObj.hex, type === 'normal' ? null : type) + (type !== 'bomb' ? buildRingSvg() : '');

    const node = {
      el,
      type,
      x: pos.x,
      y: pos.y,
      size,
      color: type === 'gold' ? '#facc15' : type === 'bomb' ? '#ef4444' : colorObj.hex,
      ttl,
      life: ttl,
      ringEl: el.querySelector('.ring-progress')
    };

    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (!state.running || state.paused) return;
      handleRushClick(node);
    });

    outputEl.appendChild(el);
    state.nodes.push(node);
  }

  function handleRushClick(node) {
    const idx = state.nodes.indexOf(node);
    if (idx === -1) return;
    state.nodes.splice(idx, 1);
    node.el.remove();

    const cx = node.x + node.size / 2;
    const cy = node.y + node.size / 2;

    if (node.type === 'bomb') {
      state.combo = 0;
      state.misses++;
      state.score = Math.max(0, state.score - 10);
      sfxBad();
      shakeArena();
      spawnParticles(cx, cy, '#ef4444', 12);
      spawnPopup(cx, cy, '💥 -10分', '#f87171');
    } else if (node.type === 'gold') {
      state.hits++;
      state.combo++;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      state.score += 25;
      state.timeLeft = Math.min(60, state.timeLeft + 3);
      sfxGold();
      spawnParticles(cx, cy, '#facc15', 16);
      spawnPopup(cx, cy, '⭐ +25分 +3s!', '#fde047');
    } else {
      state.hits++;
      state.combo++;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      const mult = getComboMult(state.combo);
      const pts = 10 * mult;
      state.score += pts;
      sfxHit(state.combo);
      spawnParticles(cx, cy, node.color, 10);
      spawnPopup(cx, cy, mult > 1 ? `+${pts} (×${mult})` : `+${pts}`, mult > 1 ? '#fde047' : '#ffffff');
    }

    // 保证场上至少有 1 个普通目标，高连击时偶尔双目标/加彩蛋
    const hasNormal = state.nodes.some(n => n.type === 'normal');
    if (!hasNormal) spawnRushNode('normal');
    if (state.nodes.length < 2 && (state.combo >= 5 || Math.random() < 0.35)) {
      spawnRushNode();
    }
    updateHUD();
  }

  // ==================== 模式 2：精准猎手 (Hunter) ====================
  function spawnHunterWave() {
    if (!state.running || state.mode !== 'hunter') return;
    clearArenaNodes();

    const targetShape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    const targetColor = COLORS[Math.floor(Math.random() * COLORS.length)];
    state.hunterTarget = { shape: targetShape, color: targetColor };

    // 更新顶部目标芯片提示
    messageEl.innerHTML = `<span>🎯 快点找出：</span><span class="target-chip">${buildShapeSvg(targetShape, targetColor.hex)}<span>${targetColor.name}${targetShape.name}</span></span>`;

    const count = Math.min(9, 4 + Math.floor(state.hits / 3));
    const size = Math.max(52, 74 - Math.floor(state.hits / 3) * 2);
    const shouldMove = state.combo >= 4;

    // 构造 1 个正确目标 + (count - 1) 个干扰项
    const items = [{ shape: targetShape, color: targetColor, isTarget: true }];
    for (let i = 1; i < count; i++) {
      let s, c;
      do {
        s = SHAPES[Math.floor(Math.random() * SHAPES.length)];
        c = COLORS[Math.floor(Math.random() * COLORS.length)];
      } while (s.id === targetShape.id && c.id === targetColor.id);
      items.push({ shape: s, color: c, isTarget: false });
    }

    // 洗牌
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }

    items.forEach(item => {
      const pos = findFreePosition(size, state.nodes);
      const el = document.createElement('div');
      el.className = 'shape-node';
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;
      el.style.left = `${pos.x}px`;
      el.style.top = `${pos.y}px`;
      el.innerHTML = buildShapeSvg(item.shape, item.color.hex);

      const spd = shouldMove ? 32 + Math.min(55, state.combo * 5) : 0;
      const ang = Math.random() * Math.PI * 2;
      const node = {
        el,
        isTarget: item.isTarget,
        x: pos.x,
        y: pos.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size,
        color: item.color.hex
      };

      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (!state.running || state.paused) return;
        handleHunterClick(node);
      });

      outputEl.appendChild(el);
      state.nodes.push(node);
    });
  }

  function handleHunterClick(node) {
    const cx = node.x + node.size / 2;
    const cy = node.y + node.size / 2;

    if (node.isTarget) {
      state.hits++;
      state.combo++;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      const mult = getComboMult(state.combo);
      const pts = 15 * mult;
      state.score += pts;
      state.timeLeft = Math.min(60, state.timeLeft + 1.5);
      sfxHit(state.combo);
      spawnParticles(cx, cy, node.color, 14);
      spawnPopup(cx, cy, mult > 1 ? `+${pts} (×${mult}) +1.5s` : `+${pts} +1.5s`, '#4ade80');
      updateHUD();
      spawnHunterWave();
    } else {
      state.misses++;
      state.combo = 0;
      state.timeLeft = Math.max(0, state.timeLeft - 2);
      sfxBad();
      shakeArena();
      spawnPopup(cx, cy, '点错了 -2s', '#f87171');
      updateHUD();
    }
  }

  // ==================== 模式 3：极速反应 (Reaction) ====================
  function scheduleReactionRound() {
    if (!state.running || state.mode !== 'reaction') return;
    clearArenaNodes();
    state.waitingReaction = true;
    messageEl.textContent = `⚡ 第 ${state.round + 1}/${state.maxRounds} 轮：集中注意力，等待图形出现...`;

    const delay = 900 + Math.random() * 1700;
    state.waitTimer = setTimeout(() => {
      if (!state.running || state.mode !== 'reaction') return;
      state.waitingReaction = false;
      state.reactionStart = performance.now();

      const size = 66 + Math.floor(Math.random() * 28);
      const pos = findFreePosition(size, []);
      const shapeObj = SHAPES[Math.floor(Math.random() * SHAPES.length)];
      const colorObj = COLORS[Math.floor(Math.random() * COLORS.length)];

      const el = document.createElement('div');
      el.className = 'shape-node';
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;
      el.style.left = `${pos.x}px`;
      el.style.top = `${pos.y}px`;
      el.innerHTML = buildShapeSvg(shapeObj, colorObj.hex);

      const node = { el, x: pos.x, y: pos.y, size, color: colorObj.hex };
      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (!state.running || state.paused) return;
        handleReactionHit(node);
      });

      outputEl.appendChild(el);
      state.nodes.push(node);
      messageEl.textContent = '🎯 快点击！';
    }, delay);
  }

  function handleReactionHit(node) {
    const rt = (performance.now() - state.reactionStart) / 1000;
    clearArenaNodes();
    state.round++;
    state.hits++;
    state.reactionTimes.push(rt);

    if (records.reactionBestSingle === null || rt < records.reactionBestSingle) {
      records.reactionBestSingle = rt;
      saveRecords();
    }

    sfxHit(rt < 0.3 ? 10 : rt < 0.45 ? 5 : 1);
    const cx = node.x + node.size / 2;
    const cy = node.y + node.size / 2;
    spawnParticles(cx, cy, node.color, 12);
    const tag = rt < 0.28 ? '🚀 超快!' : rt < 0.42 ? '🔥 很好!' : '👍 不错';
    spawnPopup(cx, cy, `${rt.toFixed(3)}s ${tag}`, rt < 0.35 ? '#fde047' : '#4ade80');
    messageEl.textContent = `✅ 本轮反应：${rt.toFixed(3)}秒 ${tag}`;
    updateHUD();

    if (state.round >= state.maxRounds) {
      setTimeout(finishGame, 500);
    } else {
      state.waitTimer = setTimeout(scheduleReactionRound, 550);
    }
  }

  // 等待期间提前点击画布提示“太早了”
  outputEl.addEventListener('pointerdown', (e) => {
    if (!state.running || state.paused) return;
    if (state.mode === 'reaction' && state.waitingReaction) {
      e.preventDefault();
      sfxBad();
      shakeArena();
      messageEl.textContent = '⚠️ 太早了！请等图形出现后再点';
      scheduleReactionRound();
    }
  });

  // ==================== 游戏结束与结算 ====================
  function finishGame() {
    state.running = false;
    clearArenaNodes();
    sfxFinish();

    if (state.mode === 'rush' || state.mode === 'hunter') {
      const isRush = state.mode === 'rush';
      const prevBest = isRush ? records.rushBest : records.hunterBest;
      const isNew = state.score > prevBest;
      if (isNew) {
        if (isRush) records.rushBest = state.score;
        else records.hunterBest = state.score;
        saveRecords();
      }
      const bestNow = isRush ? records.rushBest : records.hunterBest;
      resIcon.textContent = isNew ? '🎉' : '🏆';
      resTitle.textContent = isNew ? '刷新最高纪录！' : (isRush ? '极限连点结束！' : '精准猎手结束！');
      resBadge.textContent = state.score >= 400 ? '👑 反应之神' : state.score >= 220 ? '⚡ 疾风手速' : state.score >= 100 ? '🎯 实力选手' : '🌱 继续加油';
      resK1.textContent = '本局得分';
      resV1.textContent = state.score;
      resK2.textContent = '命中次数';
      resV2.textContent = state.hits;
      resK3.textContent = '最高连击';
      resV3.textContent = `${state.maxCombo} 连`;
      resK4.textContent = '历史最佳';
      resV4.textContent = bestNow;
    } else {
      const avg = state.reactionTimes.reduce((a, b) => a + b, 0) / Math.max(1, state.reactionTimes.length);
      const bestThis = Math.min(...state.reactionTimes);
      const isNewAvg = records.reactionBestAvg === null || avg < records.reactionBestAvg;
      if (isNewAvg) {
        records.reactionBestAvg = avg;
        saveRecords();
      }
      resIcon.textContent = avg < 0.32 ? '⚡' : '🏆';
      resTitle.textContent = isNewAvg ? '🎉 刷新平均反应纪录！' : '10轮测速完成！';
      resBadge.textContent = avg < 0.28 ? '⚡ 闪电侠级' : avg < 0.38 ? '🐆 猎豹级' : avg < 0.5 ? '🎯 稳健派' : '🌱 潜力新星';
      resK1.textContent = '平均反应';
      resV1.textContent = `${avg.toFixed(3)}s`;
      resK2.textContent = '本局最快';
      resV2.textContent = `${bestThis.toFixed(3)}s`;
      resK3.textContent = '完成轮次';
      resV3.textContent = `${state.round}/${state.maxRounds}`;
      resK4.textContent = '历史最快';
      resV4.textContent = `${records.reactionBestSingle.toFixed(3)}s`;
    }

    updateHUD();
    resultModal.classList.add('active');
  }

  // ==================== 主循环 (倒计时 + 圆环 + 漂移) ====================
  let lastTs = performance.now();
  function tick(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (state.running && !state.paused) {
      // 限时模式倒计时
      if (state.mode === 'rush' || state.mode === 'hunter') {
        state.timeLeft = Math.max(0, state.timeLeft - dt);
        if (state.timeLeft <= 0) {
          finishGame();
        } else {
          updateHUD();
        }
      }

      // 极限连点：圆环倒计时与过期处理
      if (state.mode === 'rush' && state.running) {
        for (let i = state.nodes.length - 1; i >= 0; i--) {
          const n = state.nodes[i];
          n.life -= dt;
          if (n.ringEl) {
            const pct = Math.max(0, n.life / n.ttl);
            n.ringEl.setAttribute('stroke-dashoffset', (226.2 * (1 - pct)).toFixed(1));
            n.ringEl.setAttribute('stroke', pct < 0.3 ? '#ef4444' : pct < 0.6 ? '#facc15' : '#38bdf8');
          }
          if (n.life <= 0) {
            n.el.remove();
            state.nodes.splice(i, 1);
            if (n.type === 'normal') {
              state.combo = 0;
              state.misses++;
              spawnPopup(n.x + n.size / 2, n.y + n.size / 2, '错过了', '#f87171');
            }
          }
        }
        if (state.running && !state.nodes.some(n => n.type === 'normal')) {
          spawnRushNode('normal');
        }
      }

      // 精准猎手：高连击缓慢漂移
      if (state.mode === 'hunter' && state.running) {
        const rect = outputEl.getBoundingClientRect();
        const pad = 10;
        for (const n of state.nodes) {
          if (n.vx === 0 && n.vy === 0) continue;
          n.x += n.vx * dt;
          n.y += n.vy * dt;
          if (n.x < pad) { n.x = pad; n.vx = Math.abs(n.vx); }
          if (n.x > rect.width - n.size - pad) { n.x = rect.width - n.size - pad; n.vx = -Math.abs(n.vx); }
          if (n.y < pad) { n.y = pad; n.vy = Math.abs(n.vy); }
          if (n.y > rect.height - n.size - pad) { n.y = rect.height - n.size - pad; n.vy = -Math.abs(n.vy); }
          n.el.style.left = `${n.x.toFixed(1)}px`;
          n.el.style.top = `${n.y.toFixed(1)}px`;
        }
      }
    }

    requestAnimationFrame(tick);
  }

  // ==================== 按钮与宿主事件 ====================
  modeTabs.forEach(btn => {
    btn.addEventListener('click', () => selectMode(btn.dataset.mode));
  });

  startBtn.addEventListener('click', startCurrentMode);
  restartBtn.addEventListener('click', startCurrentMode);
  playAgainBtn.addEventListener('click', startCurrentMode);
  switchModeBtn.addEventListener('click', () => {
    const order = ['rush', 'hunter', 'reaction'];
    const next = order[(order.indexOf(state.mode) + 1) % order.length];
    selectMode(next);
  });

  soundBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    soundBtn.textContent = soundOn ? '🔊 音效: 开' : '🔇 音效: 关';
  });

  window.addEventListener('message', (e) => {
    const d = e.data;
    if (!d || d.__gameBridge !== true) return;
    if (d.type === 'pause') state.paused = true;
    if (d.type === 'resume') state.paused = false;
  });

  // 默认进入最抓人的「极限连点」模式
  selectMode('rush');
  requestAnimationFrame(tick);
})();

// ==================== 射箭挑战 - 升级版（闯关 + 60秒冲分 + 动态靶 + 气球彩蛋 + 合成音效） ====================
(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const GRAVITY = 720;          // 重力加速度 (px/s^2)
  const WIND_ACCEL = 42;        // 每级风力横向加速度 (px/s^2)
  const BOW_X = 105;
  const BOW_Y = 250;
  const MAX_PULL = 135;
  const MIN_SPEED = 420;
  const MAX_SPEED = 1120;
  const STORAGE_KEY = 'archeryChallengeV2Stats';

  // ==================== DOM 引用 ====================
  const svg = document.getElementById('game');
  const aimDotsEl = document.getElementById('aimDots');
  const powerGauge = document.getElementById('powerGauge');
  const powerFill = document.getElementById('powerFill');
  const powerText = document.getElementById('powerText');
  const targetGroup = document.getElementById('targetGroup');
  const stuckArrowsEl = document.getElementById('stuckArrows');
  const bowGroup = document.getElementById('bowGroup');
  const bowString = document.getElementById('bowString');
  const nockedArrow = document.getElementById('nockedArrow');
  const flyingArrowsEl = document.getElementById('flyingArrows');
  const balloonsLayer = document.getElementById('balloonsLayer');
  const obstacleLayer = document.getElementById('obstacleLayer');
  const obstacleRect = document.getElementById('obstacleRect');
  const obstacleStripe = document.getElementById('obstacleStripe');
  const fxLayer = document.getElementById('fxLayer');

  const stageLabel = document.getElementById('stageLabel');
  const stageVal = document.getElementById('stageVal');
  const scoreVal = document.getElementById('score');
  const goalLabel = document.getElementById('goalLabel');
  const goalVal = document.getElementById('goalVal');
  const arrowsLabel = document.getElementById('arrowsLabel');
  const arrowsVal = document.getElementById('arrowsVal');
  const comboVal = document.getElementById('comboVal');
  const windVal = document.getElementById('windVal');
  const gameHint = document.getElementById('gameHint');

  const modeStageBtn = document.getElementById('modeStageBtn');
  const modeTimedBtn = document.getElementById('modeTimedBtn');
  const resetBtn = document.getElementById('resetBtn');
  const soundBtn = document.getElementById('soundBtn');

  const resultModal = document.getElementById('resultModal');
  const resultStars = document.getElementById('resultStars');
  const resultTitle = document.getElementById('resultTitle');
  const resultBadge = document.getElementById('resultBadge');
  const resScore = document.getElementById('resScore');
  const resAcc = document.getElementById('resAcc');
  const resCombo = document.getElementById('resCombo');
  const resBest = document.getElementById('resBest');
  const nextStageBtn = document.getElementById('nextStageBtn');
  const retryBtn = document.getElementById('retryBtn');

  // ==================== 音效合成器 (Web Audio) ====================
  let audioCtx = null;
  let soundEnabled = true;

  function ensureAudio() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type, volume, endFreq) {
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      }
      gain.gain.setValueAtTime(volume || 0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    } catch (_) {}
  }

  function sfxDraw() {
    playTone(170, 0.08, 'triangle', 0.07, 230);
  }

  function sfxShoot() {
    playTone(420, 0.14, 'sawtooth', 0.08, 120);
  }

  function sfxHit(combo) {
    const base = 360 + Math.min(combo, 10) * 32;
    playTone(base, 0.12, 'triangle', 0.16, base * 1.12);
  }

  function sfxBullseye(combo) {
    const base = 560 + Math.min(combo, 10) * 40;
    playTone(base, 0.16, 'sine', 0.18, base * 1.25);
    setTimeout(() => playTone(base * 1.5, 0.22, 'sine', 0.16), 70);
  }

  function sfxBalloon() {
    playTone(680, 0.09, 'sine', 0.15, 1180);
    setTimeout(() => playTone(980, 0.12, 'triangle', 0.12), 55);
  }

  function sfxShield() {
    playTone(130, 0.12, 'square', 0.12, 85);
  }

  function sfxMiss() {
    playTone(210, 0.18, 'sine', 0.08, 120);
  }

  function sfxWin() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => playTone(f, 0.22, 'triangle', 0.14), i * 95);
    });
  }

  // ==================== 关卡配置 ====================
  function getStageConfig(stage) {
    const presets = [
      { stage: 1, arrows: 8,  goal: 40,  moveAmp: 0,   moveSpeed: 0,    scale: 1.08, windMax: 0, obstacle: false, relocate: true,  desc: '命中后靶子会随机换高度' },
      { stage: 2, arrows: 8,  goal: 55,  moveAmp: 0,   moveSpeed: 0,    scale: 1.0,  windMax: 0, obstacle: false, relocate: true,  desc: '远近随机换位，找准抛物线' },
      { stage: 3, arrows: 8,  goal: 65,  moveAmp: 75,  moveSpeed: 1.4,  scale: 1.0,  windMax: 0, obstacle: false, relocate: false, desc: '上下移动靶！预判提前量' },
      { stage: 4, arrows: 9,  goal: 80,  moveAmp: 85,  moveSpeed: 1.6,  scale: 0.96, windMax: 2, obstacle: false, relocate: false, desc: '微风吹拂，留意上方风向标' },
      { stage: 5, arrows: 9,  goal: 95,  moveAmp: 95,  moveSpeed: 1.85, scale: 0.9,  windMax: 3, obstacle: false, relocate: false, desc: '小靶 + 气球高频出现，一箭双雕！' },
      { stage: 6, arrows: 9,  goal: 105, moveAmp: 85,  moveSpeed: 1.7,  scale: 0.92, windMax: 2, obstacle: true,  relocate: false, desc: '躲开中场升降挡板，精准穿射' },
      { stage: 7, arrows: 10, goal: 120, moveAmp: 105, moveSpeed: 2.1,  scale: 0.86, windMax: 4, obstacle: true,  relocate: false, desc: '强风 + 移动小靶 + 挡板挑战' }
    ];
    if (stage <= presets.length) return presets[stage - 1];
    const extra = stage - presets.length;
    return {
      stage,
      arrows: 10,
      goal: 120 + extra * 18,
      moveAmp: Math.min(125, 105 + extra * 5),
      moveSpeed: Math.min(3.1, 2.1 + extra * 0.18),
      scale: Math.max(0.76, 0.86 - extra * 0.02),
      windMax: Math.min(5, 3 + Math.floor(extra / 2)),
      obstacle: true,
      relocate: false,
      desc: `大师第 ${stage} 关：全要素综合考验！`
    };
  }

  // ==================== 本地存档 ====================
  function loadBest() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        return {
          bestStageScore: d.bestStageScore || 0,
          maxStage: d.maxStage || 1,
          bestTimedScore: d.bestTimedScore || 0
        };
      }
    } catch (_) {}
    return { bestStageScore: 0, maxStage: 1, bestTimedScore: 0 };
  }

  function saveBest(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_) {}
  }

  let bestRecords = loadBest();

  // ==================== 游戏状态 ====================
  const state = {
    mode: 'stage',        // 'stage' | 'timed'
    stage: 1,
    score: 0,
    totalScore: 0,        // 上报给宿主桥接的累计分
    goal: 40,
    arrowsLeft: 8,
    timeLeft: 60,
    shots: 0,
    hits: 0,
    bullseyes: 0,
    combo: 0,
    maxCombo: 0,
    bullseyeStreak: 0,
    wind: 0,              // -5 ~ +5
    isDrawing: false,
    pullAngle: -0.25,
    pullPower: 0,
    roundEnded: false,
    paused: false,
    stageCfg: null,
    // 靶子状态
    targetX: 880,
    targetY: 220,
    targetBaseY: 220,
    targetScale: 1,
    targetPhase: 0,
    // 挡板状态
    hasObstacle: false,
    obsX: 560,
    obsY: 160,
    obsW: 16,
    obsH: 96,
    obsPhase: 0,
    // 实体列表
    flyingArrows: [],
    balloons: [],
    particles: [],
    popups: [],
    balloonCooldown: 3.5,
    timerAccum: 0
  };

  // ==================== 坐标转换 ====================
  const svgPt = svg.createSVGPoint();
  function clientToSvg(clientX, clientY) {
    svgPt.x = clientX;
    svgPt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: BOW_X, y: BOW_Y };
    return svgPt.matrixTransform(ctm.inverse());
  }

  // ==================== 关卡 / 模式初始化 ====================
  function startMode(mode, stageNum) {
    state.mode = mode;
    state.stage = stageNum || 1;
    state.score = 0;
    state.shots = 0;
    state.hits = 0;
    state.bullseyes = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.bullseyeStreak = 0;
    state.roundEnded = false;
    state.isDrawing = false;
    state.flyingArrows.forEach(a => a.el.remove());
    state.flyingArrows = [];
    state.balloons.forEach(b => b.el.remove());
    state.balloons = [];
    stuckArrowsEl.innerHTML = '';
    aimDotsEl.innerHTML = '';
    powerGauge.setAttribute('opacity', '0');
    nockedArrow.setAttribute('opacity', '0');
    resultModal.classList.remove('active');

    modeStageBtn.classList.toggle('active', mode === 'stage');
    modeTimedBtn.classList.toggle('active', mode === 'timed');

    if (mode === 'stage') {
      const cfg = getStageConfig(state.stage);
      state.stageCfg = cfg;
      state.goal = cfg.goal;
      state.arrowsLeft = cfg.arrows;
      state.targetScale = cfg.scale;
      state.targetX = state.stage === 1 ? 880 : 760 + Math.random() * 140;
      state.targetBaseY = 215;
      state.targetY = 215;
      state.targetPhase = 0;
      state.hasObstacle = cfg.obstacle;
      state.obsPhase = 0;
      state.balloonCooldown = 3.2;
      rollWind(cfg.windMax);

      stageLabel.textContent = '关卡';
      goalLabel.textContent = '目标';
      arrowsLabel.textContent = '余箭';
      gameHint.innerHTML = `<span>🎯 第 ${cfg.stage} 关：${cfg.desc}</span>`;
    } else {
      state.stageCfg = null;
      state.timeLeft = 60;
      state.timerAccum = 0;
      state.targetScale = 0.98;
      state.targetX = 850;
      state.targetBaseY = 215;
      state.targetY = 215;
      state.targetPhase = 0;
      state.hasObstacle = false;
      state.balloonCooldown = 2.2;
      rollWind(2);

      stageLabel.textContent = '倒计时';
      goalLabel.textContent = '纪录';
      arrowsLabel.textContent = '命中率';
      gameHint.innerHTML = '<span>⏱️ 60秒冲分：连续命中倍率翻倍，射中绿气球 +5秒！</span>';
    }

    obstacleLayer.setAttribute('opacity', state.hasObstacle ? '1' : '0');
    updateTargetTransform();
    updateHUD();
  }

  function rollWind(maxWind) {
    if (!maxWind) {
      state.wind = 0;
    } else {
      const mag = Math.floor(Math.random() * maxWind) + 1;
      state.wind = Math.random() < 0.5 ? mag : -mag;
    }
    updateWindDisplay();
  }

  function updateWindDisplay() {
    if (state.wind === 0) {
      windVal.textContent = '无风';
      windVal.style.color = '#94a3b8';
    } else if (state.wind > 0) {
      windVal.textContent = `→ ${state.wind}级`;
      windVal.style.color = '#38bdf8';
    } else {
      windVal.textContent = `← ${Math.abs(state.wind)}级`;
      windVal.style.color = '#fb923c';
    }
  }

  function updateHUD() {
    scoreVal.textContent = state.score;
    comboVal.textContent = state.combo > 1 ? `${state.combo}连` : String(state.combo);

    if (state.mode === 'stage') {
      stageVal.textContent = `第${state.stage}关`;
      stageVal.classList.remove('low-warn');
      goalVal.textContent = state.goal;
      arrowsVal.textContent = state.arrowsLeft;
      arrowsVal.classList.toggle('low-warn', state.arrowsLeft <= 2);
    } else {
      stageVal.textContent = `${Math.ceil(state.timeLeft)}s`;
      stageVal.classList.toggle('low-warn', state.timeLeft <= 10);
      goalVal.textContent = bestRecords.bestTimedScore;
      const acc = state.shots > 0 ? Math.round((state.hits / state.shots) * 100) : 0;
      arrowsVal.textContent = `${acc}%`;
      arrowsVal.classList.remove('low-warn');
    }

    if (window.__gameBridge) {
      window.__gameBridge.setScore(Math.max(state.totalScore, state.score));
    }
  }

  function pulseEl(el) {
    el.classList.remove('pulse');
    void el.offsetWidth;
    el.classList.add('pulse');
    setTimeout(() => el.classList.remove('pulse'), 240);
  }

  // ==================== 拉弓与瞄准 ====================
  function canShoot() {
    if (state.roundEnded || state.paused) return false;
    if (state.mode === 'stage' && state.arrowsLeft <= 0) return false;
    return true;
  }

  function startDraw(clientX, clientY) {
    if (!canShoot()) return;
    ensureAudio();
    sfxDraw();
    state.isDrawing = true;
    nockedArrow.setAttribute('opacity', '1');
    powerGauge.setAttribute('opacity', '1');
    updateAim(clientX, clientY);
  }

  function updateAim(clientX, clientY) {
    if (!state.isDrawing) return;
    const pt = clientToSvg(clientX, clientY);
    // 向左下方拉弓 -> 箭向右上方射出
    let dx = BOW_X - pt.x;
    let dy = BOW_Y - pt.y;
    // 如果用户点在弓右侧，也允许直观朝向拉动
    if (dx < 14) dx = 14;
    const rawDist = Math.hypot(dx, dy);
    const clampedDist = Math.min(rawDist, MAX_PULL);
    state.pullPower = Math.max(0.12, clampedDist / MAX_PULL);
    state.pullAngle = Math.max(-1.15, Math.min(0.65, Math.atan2(dy, dx)));

    const deg = (state.pullAngle * 180) / Math.PI;
    const pullPx = state.pullPower * 34;

    bowGroup.setAttribute('transform', `translate(${BOW_X}, ${BOW_Y}) rotate(${deg.toFixed(1)})`);
    bowString.setAttribute('points', `-12,-52 ${(-12 - pullPx).toFixed(1)},0 -12,52`);
    nockedArrow.setAttribute('transform', `translate(${(-pullPx).toFixed(1)}, 0)`);

    // 力度条
    const pct = Math.round(state.pullPower * 100);
    powerFill.setAttribute('width', String(Math.round(114 * state.pullPower)));
    powerFill.setAttribute('fill', pct > 80 ? '#f97316' : pct > 45 ? '#22c55e' : '#38bdf8');
    powerText.textContent = `力度 ${pct}%`;

    renderAimTrajectory();
  }

  function renderAimTrajectory() {
    const speed = MIN_SPEED + (MAX_SPEED - MIN_SPEED) * state.pullPower;
    const vx = Math.cos(state.pullAngle) * speed;
    const vy = Math.sin(state.pullAngle) * speed;
    const ax = state.wind * WIND_ACCEL;

    aimDotsEl.innerHTML = '';
    const dotCount = 13;
    for (let i = 1; i <= dotCount; i++) {
      const t = i * 0.042;
      const x = BOW_X + vx * t + 0.5 * ax * t * t;
      const y = BOW_Y + vy * t + 0.5 * GRAVITY * t * t;
      if (x > 980 || y > 415 || y < 5) break;
      const c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('cx', x.toFixed(1));
      c.setAttribute('cy', y.toFixed(1));
      c.setAttribute('r', (3.6 - i * 0.16).toFixed(1));
      c.setAttribute('fill', '#f8fafc');
      c.setAttribute('opacity', (0.72 - i * 0.048).toFixed(2));
      aimDotsEl.appendChild(c);
    }
  }

  function releaseArrow() {
    if (!state.isDrawing) return;
    state.isDrawing = false;
    aimDotsEl.innerHTML = '';
    powerGauge.setAttribute('opacity', '0');
    nockedArrow.setAttribute('opacity', '0');
    bowString.setAttribute('points', '-12,-52 -12,0 -12,52');

    if (!canShoot()) return;

    sfxShoot();
    state.shots++;
    if (state.mode === 'stage') {
      state.arrowsLeft = Math.max(0, state.arrowsLeft - 1);
    }
    updateHUD();

    const speed = MIN_SPEED + (MAX_SPEED - MIN_SPEED) * state.pullPower;
    const vx = Math.cos(state.pullAngle) * speed;
    const vy = Math.sin(state.pullAngle) * speed;

    const el = document.createElementNS(SVG_NS, 'use');
    el.setAttribute('href', '#arrowDef');
    el.setAttribute('transform', `translate(${BOW_X}, ${BOW_Y}) rotate(${((state.pullAngle * 180) / Math.PI).toFixed(1)})`);
    flyingArrowsEl.appendChild(el);

    state.flyingArrows.push({
      el,
      x: BOW_X,
      y: BOW_Y,
      vx,
      vy,
      hitBalloon: false
    });
  }

  // ==================== 气球彩蛋系统 ====================
  function spawnBalloon() {
    if (state.balloons.length >= 2 || state.roundEnded) return;
    const isBonus = Math.random() < 0.48; // 绿气球(+2箭 / +5秒) vs 金气球(+20/+25分)
    const bx = 380 + Math.random() * 340;
    const by = 435;
    const vy = -(34 + Math.random() * 24);
    const radius = 21;

    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('transform', `translate(${bx.toFixed(1)}, ${by.toFixed(1)})`);

    const line = document.createElementNS(SVG_NS, 'path');
    line.setAttribute('d', 'M0,21 Q4,31 -2,40');
    line.setAttribute('stroke', 'rgba(255,255,255,0.65)');
    line.setAttribute('stroke-width', '1.5');
    line.setAttribute('fill', 'none');

    const body = document.createElementNS(SVG_NS, 'ellipse');
    body.setAttribute('cx', '0');
    body.setAttribute('cy', '0');
    body.setAttribute('rx', String(radius - 2));
    body.setAttribute('ry', String(radius));
    body.setAttribute('fill', isBonus ? 'url(#bonusBalloon)' : 'url(#goldBalloon)');
    body.setAttribute('stroke', '#fff');
    body.setAttribute('stroke-width', '1.8');

    const label = document.createElementNS(SVG_NS, 'text');
    label.setAttribute('x', '0');
    label.setAttribute('y', '5');
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('fill', '#fff');
    label.setAttribute('font-size', '12');
    label.setAttribute('font-weight', '800');
    label.textContent = isBonus ? (state.mode === 'stage' ? '+2箭' : '+5s') : '+20';

    g.appendChild(line);
    g.appendChild(body);
    g.appendChild(label);
    balloonsLayer.appendChild(g);

    state.balloons.push({
      el: g,
      x: bx,
      y: by,
      baseX: bx,
      vy,
      phase: Math.random() * Math.PI * 2,
      r: radius,
      isBonus
    });
  }

  // ==================== 粒子与飘字特效 ====================
  function spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = 70 + Math.random() * 140;
      const c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('cx', x.toFixed(1));
      c.setAttribute('cy', y.toFixed(1));
      c.setAttribute('r', (2.5 + Math.random() * 2.5).toFixed(1));
      c.setAttribute('fill', color);
      fxLayer.appendChild(c);
      state.particles.push({
        el: c,
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        life: 0.55,
        maxLife: 0.55
      });
    }
  }

  function spawnPopup(x, y, text, color) {
    const t = document.createElementNS(SVG_NS, 'text');
    t.setAttribute('x', x.toFixed(1));
    t.setAttribute('y', y.toFixed(1));
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('fill', color || '#fde047');
    t.setAttribute('stroke', 'rgba(15,23,42,0.85)');
    t.setAttribute('stroke-width', '3.2');
    t.setAttribute('paint-order', 'stroke');
    t.setAttribute('font-size', '18');
    t.setAttribute('font-weight', '800');
    t.textContent = text;
    fxLayer.appendChild(t);
    state.popups.push({ el: t, x, y, life: 0.95, maxLife: 0.95 });
  }

  function triggerShake() {
    svg.classList.remove('shake');
    void svg.offsetWidth;
    svg.classList.add('shake');
  }

  // ==================== 命中与连击逻辑 ====================
  function getComboMultiplier(combo) {
    if (combo >= 8) return 3;
    if (combo >= 5) return 2;
    if (combo >= 3) return 1.5;
    return 1;
  }

  function handleTargetHit(arrow, hitY) {
    const relY = (hitY - state.targetY) / state.targetScale;
    const absY = Math.abs(relY);

    state.hits++;
    state.combo++;
    state.maxCombo = Math.max(state.maxCombo, state.combo);

    const mult = getComboMultiplier(state.combo);
    let basePts = 5;
    let label = '命中';
    let color = '#38bdf8';
    let isBullseye = false;

    if (absY <= 11) {
      basePts = 15;
      label = '🎯 靶心';
      color = '#fde047';
      isBullseye = true;
      state.bullseyes++;
      state.bullseyeStreak++;
      sfxBullseye(state.combo);
      spawnParticles(state.targetX - 4, hitY, '#fde047', 16);
      triggerShake();
    } else if (absY <= 25) {
      basePts = 10;
      label = '内环';
      color = '#4ade80';
      state.bullseyeStreak = 0;
      sfxHit(state.combo);
      spawnParticles(state.targetX - 4, hitY, '#4ade80', 9);
    } else {
      state.bullseyeStreak = 0;
      sfxHit(state.combo);
      spawnParticles(state.targetX - 4, hitY, '#38bdf8', 6);
    }

    let gained = Math.round(basePts * mult);
    if (arrow.hitBalloon) {
      gained += 10;
      spawnPopup(state.targetX - 40, hitY - 42, '⚡ 一箭双雕 +10!', '#f472b6');
    }

    state.score += gained;
    state.totalScore += gained;

    const multTag = mult > 1 ? ` ×${mult}` : '';
    spawnPopup(state.targetX - 30, hitY - 14, `${label} +${gained}${multTag}`, color);

    // 连续 2 次靶心奖励
    if (isBullseye && state.bullseyeStreak >= 2) {
      state.bullseyeStreak = 0;
      if (state.mode === 'stage') {
        state.arrowsLeft += 1;
        spawnPopup(state.targetX - 36, hitY - 62, '🔥 连中靶心 +1箭!', '#fb923c');
      } else {
        state.timeLeft = Math.min(99, state.timeLeft + 3);
        spawnPopup(state.targetX - 36, hitY - 62, '🔥 连中靶心 +3s!', '#fb923c');
      }
    }

    // 把箭插在靶子上随靶子移动（最多保留 6 支避免过乱）
    const stuck = document.createElementNS(SVG_NS, 'use');
    stuck.setAttribute('href', '#arrowDef');
    const deg = (Math.atan2(arrow.vy, arrow.vx) * 180) / Math.PI;
    stuck.setAttribute('transform', `translate(-10, ${relY.toFixed(1)}) rotate(${deg.toFixed(1)})`);
    stuckArrowsEl.appendChild(stuck);
    while (stuckArrowsEl.children.length > 6) {
      stuckArrowsEl.removeChild(stuckArrowsEl.firstChild);
    }

    // 第 1~2 关或限时模式：命中后随机微调靶子位置，避免死记一个点
    if (state.mode === 'timed') {
      state.targetX = 720 + Math.random() * 190;
      state.targetBaseY = 125 + Math.random() * 175;
      state.targetY = state.targetBaseY;
      stuckArrowsEl.innerHTML = '';
      if (state.combo >= 3) rollWind(Math.min(3, Math.floor(state.combo / 2)));
    } else if (state.stageCfg && state.stageCfg.relocate) {
      state.targetX = state.stage === 1 ? 870 : 730 + Math.random() * 170;
      state.targetBaseY = 115 + Math.random() * 185;
      state.targetY = state.targetBaseY;
      stuckArrowsEl.innerHTML = '';
    }

    pulseEl(scoreVal);
    updateTargetTransform();
    updateHUD();
  }

  function handleMiss(x, y) {
    state.combo = 0;
    state.bullseyeStreak = 0;
    sfxMiss();
    spawnPopup(Math.min(920, Math.max(120, x)), Math.min(380, Math.max(40, y)), '脱靶', '#f87171');
    updateHUD();
  }

  function checkStageFinish() {
    if (state.roundEnded) return;
    if (state.mode === 'stage') {
      // 过关或箭用完且无飞行中的箭
      if (state.arrowsLeft <= 0 && state.flyingArrows.length === 0) {
        finishRound();
      }
    } else if (state.mode === 'timed') {
      if (state.timeLeft <= 0) {
        finishRound();
      }
    }
  }

  function finishRound() {
    state.roundEnded = true;
    state.isDrawing = false;
    aimDotsEl.innerHTML = '';
    powerGauge.setAttribute('opacity', '0');
    nockedArrow.setAttribute('opacity', '0');

    const acc = state.shots > 0 ? Math.round((state.hits / state.shots) * 100) : 0;

    if (state.mode === 'stage') {
      const passed = state.score >= state.goal;
      let stars = 0;
      if (passed) {
        stars = 1;
        if (state.score >= Math.round(state.goal * 1.3)) stars = 2;
        if (state.score >= Math.round(state.goal * 1.65)) stars = 3;
        sfxWin();
        if (state.stage + 1 > bestRecords.maxStage) {
          bestRecords.maxStage = state.stage + 1;
        }
      } else {
        sfxMiss();
      }
      if (state.score > bestRecords.bestStageScore) {
        bestRecords.bestStageScore = state.score;
      }
      saveBest(bestRecords);

      resultStars.textContent = passed ? '⭐'.repeat(stars) + '☆'.repeat(3 - stars) : '💪';
      resultTitle.textContent = passed ? `第 ${state.stage} 关通关！` : `差一点！目标 ${state.goal} 分`;
      resultBadge.textContent = stars === 3 ? '🏆 传奇神射手' : stars === 2 ? '🎯 精准猎手' : passed ? '✨ 顺利过关' : '🔥 调整角度再战';
      resBest.textContent = `最高第 ${bestRecords.maxStage} 关`;
      nextStageBtn.style.display = passed ? 'inline-block' : 'none';
      retryBtn.textContent = passed ? '重玩本关' : '再试一次';
    } else {
      const isNewRecord = state.score > bestRecords.bestTimedScore;
      if (isNewRecord) {
        bestRecords.bestTimedScore = state.score;
        saveBest(bestRecords);
      }
      sfxWin();
      const stars = state.score >= 220 ? 3 : state.score >= 120 ? 2 : 1;
      resultStars.textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
      resultTitle.textContent = isNewRecord ? '🎉 刷新限时纪录！' : '⏱️ 时间到！';
      resultBadge.textContent = state.score >= 220 ? '🏆 疾风神射手' : state.score >= 120 ? '🎯 实力派弓手' : '🌱 新锐弓手';
      resBest.textContent = `${bestRecords.bestTimedScore} 分`;
      nextStageBtn.style.display = 'none';
      retryBtn.textContent = '再来一局';
    }

    resScore.textContent = state.score;
    resAcc.textContent = `${acc}%`;
    resCombo.textContent = `${state.maxCombo} 连击`;
    resultModal.classList.add('active');
  }

  // ==================== 更新靶子与挡板 ====================
  function updateTargetTransform() {
    targetGroup.setAttribute(
      'transform',
      `translate(${state.targetX.toFixed(1)}, ${state.targetY.toFixed(1)}) scale(${state.targetScale.toFixed(3)})`
    );
  }

  // ==================== 主循环 ====================
  let lastTs = performance.now();
  function tick(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (!state.paused && !state.roundEnded) {
      // 1. 限时倒计时
      if (state.mode === 'timed') {
        state.timeLeft = Math.max(0, state.timeLeft - dt);
        state.timerAccum += dt;
        if (state.timerAccum >= 0.2) {
          state.timerAccum = 0;
          updateHUD();
        }
        if (state.timeLeft <= 0) {
          checkStageFinish();
        }
      }

      // 2. 靶子移动
      if (state.mode === 'stage' && state.stageCfg && state.stageCfg.moveAmp > 0) {
        state.targetPhase += dt * state.stageCfg.moveSpeed;
        state.targetY = state.targetBaseY + Math.sin(state.targetPhase) * state.stageCfg.moveAmp;
        updateTargetTransform();
      } else if (state.mode === 'timed' && state.combo >= 2) {
        const amp = Math.min(85, 25 + state.combo * 10);
        const spd = Math.min(2.2, 0.9 + state.combo * 0.15);
        state.targetPhase += dt * spd;
        state.targetY = Math.max(70, Math.min(350, state.targetBaseY + Math.sin(state.targetPhase) * amp));
        updateTargetTransform();
      }

      // 3. 障碍挡板移动（6 关+）
      if (state.hasObstacle) {
        state.obsPhase += dt * 1.9;
        state.obsY = 162 + Math.sin(state.obsPhase) * 95;
        obstacleRect.setAttribute('y', state.obsY.toFixed(1));
        obstacleStripe.setAttribute('y1', (state.obsY + 8).toFixed(1));
        obstacleStripe.setAttribute('y2', (state.obsY + state.obsH - 8).toFixed(1));
      }

      // 4. 气球生成与飘动
      state.balloonCooldown -= dt;
      if (state.balloonCooldown <= 0) {
        spawnBalloon();
        state.balloonCooldown = state.mode === 'timed' ? 3.2 + Math.random() * 2.2 : 5.2 + Math.random() * 3.0;
      }
      for (let i = state.balloons.length - 1; i >= 0; i--) {
        const b = state.balloons[i];
        b.y += b.vy * dt;
        b.phase += dt * 2.6;
        b.x = b.baseX + Math.sin(b.phase) * 18;
        b.el.setAttribute('transform', `translate(${b.x.toFixed(1)}, ${b.y.toFixed(1)})`);
        if (b.y < -45) {
          b.el.remove();
          state.balloons.splice(i, 1);
        }
      }
    }

    // 5. 飞行中的箭矢物理模拟
    if (!state.paused) {
      const ax = state.wind * WIND_ACCEL;
      for (let i = state.flyingArrows.length - 1; i >= 0; i--) {
        const a = state.flyingArrows[i];
        const prevX = a.x;
        const prevY = a.y;
        a.vx += ax * dt;
        a.vy += GRAVITY * dt;
        a.x += a.vx * dt;
        a.y += a.vy * dt;

        const ang = Math.atan2(a.vy, a.vx);
        const tipX = a.x + Math.cos(ang) * 20;
        const tipY = a.y + Math.sin(ang) * 20;
        const prevTipX = prevX + Math.cos(ang) * 20;
        const prevTipY = prevY + Math.sin(ang) * 20;

        a.el.setAttribute('transform', `translate(${a.x.toFixed(1)}, ${a.y.toFixed(1)}) rotate(${((ang * 180) / Math.PI).toFixed(1)})`);

        // 检测气球（穿透不停止）
        for (let bi = state.balloons.length - 1; bi >= 0; bi--) {
          const b = state.balloons[bi];
          if (Math.hypot(tipX - b.x, tipY - b.y) <= b.r + 8) {
            sfxBalloon();
            a.hitBalloon = true;
            spawnParticles(b.x, b.y, b.isBonus ? '#34d399' : '#fbbf24', 12);
            if (b.isBonus) {
              if (state.mode === 'stage') {
                state.arrowsLeft += 2;
                spawnPopup(b.x, b.y - 10, '🎈 奖励 +2箭!', '#34d399');
              } else {
                state.timeLeft = Math.min(99, state.timeLeft + 5);
                spawnPopup(b.x, b.y - 10, '🎈 奖励 +5秒!', '#34d399');
              }
            } else {
              const pts = state.mode === 'timed' ? 25 : 20;
              state.score += pts;
              state.totalScore += pts;
              spawnPopup(b.x, b.y - 10, `🎈 金气球 +${pts}!`, '#fde047');
            }
            b.el.remove();
            state.balloons.splice(bi, 1);
            updateHUD();
          }
        }

        // 检测障碍挡板
        if (state.hasObstacle) {
          if (
            tipX >= state.obsX &&
            tipX <= state.obsX + state.obsW + 6 &&
            tipY >= state.obsY &&
            tipY <= state.obsY + state.obsH
          ) {
            sfxShield();
            spawnParticles(tipX, tipY, '#f59e0b', 10);
            spawnPopup(tipX, tipY - 14, '🛡️ 挡住了！', '#fb923c');
            a.el.remove();
            state.flyingArrows.splice(i, 1);
            state.combo = 0;
            state.bullseyeStreak = 0;
            updateHUD();
            checkStageFinish();
            continue;
          }
        }

        // 检测靶子命中（跨越靶心 x 平面）
        const targetPlaneX = state.targetX - 6;
        const targetHalfH = 44 * state.targetScale;
        if (prevTipX <= targetPlaneX && tipX >= targetPlaneX) {
          const ratio = (targetPlaneX - prevTipX) / Math.max(0.001, tipX - prevTipX);
          const hitY = prevTipY + (tipY - prevTipY) * ratio;
          if (Math.abs(hitY - state.targetY) <= targetHalfH) {
            handleTargetHit(a, hitY);
            a.el.remove();
            state.flyingArrows.splice(i, 1);
            checkStageFinish();
            continue;
          }
        }

        // 出界判定脱靶
        if (a.x > 1060 || a.y > 460 || a.x < -60) {
          if (!a.hitBalloon) {
            handleMiss(Math.min(960, a.x), Math.min(395, a.y));
          }
          a.el.remove();
          state.flyingArrows.splice(i, 1);
          checkStageFinish();
        }
      }

      // 6. 粒子更新
      for (let i = state.particles.length - 1; i >= 0; i--) {
        const p = state.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          p.el.remove();
          state.particles.splice(i, 1);
          continue;
        }
        p.vy += 320 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.el.setAttribute('cx', p.x.toFixed(1));
        p.el.setAttribute('cy', p.y.toFixed(1));
        p.el.setAttribute('opacity', (p.life / p.maxLife).toFixed(2));
      }

      // 7. 飘字更新
      for (let i = state.popups.length - 1; i >= 0; i--) {
        const pop = state.popups[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          pop.el.remove();
          state.popups.splice(i, 1);
          continue;
        }
        pop.y -= 36 * dt;
        pop.el.setAttribute('y', pop.y.toFixed(1));
        pop.el.setAttribute('opacity', Math.min(1, (pop.life / pop.maxLife) * 1.4).toFixed(2));
      }
    }

    requestAnimationFrame(tick);
  }

  // ==================== 交互事件 ====================
  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    try { svg.setPointerCapture(e.pointerId); } catch (_) {}
    startDraw(e.clientX, e.clientY);
  });

  window.addEventListener('pointermove', (e) => {
    if (!state.isDrawing) return;
    e.preventDefault();
    updateAim(e.clientX, e.clientY);
  }, { passive: false });

  window.addEventListener('pointerup', () => {
    if (!state.isDrawing) return;
    releaseArrow();
  });

  window.addEventListener('pointercancel', () => {
    if (!state.isDrawing) return;
    state.isDrawing = false;
    aimDotsEl.innerHTML = '';
    powerGauge.setAttribute('opacity', '0');
    nockedArrow.setAttribute('opacity', '0');
    bowString.setAttribute('points', '-12,-52 -12,0 -12,52');
  });

  modeStageBtn.addEventListener('click', () => startMode('stage', 1));
  modeTimedBtn.addEventListener('click', () => startMode('timed', 1));

  resetBtn.addEventListener('click', () => {
    startMode(state.mode, state.mode === 'stage' ? state.stage : 1);
  });

  soundBtn.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    soundBtn.textContent = soundEnabled ? '🔊 音效: 开' : '🔇 音效: 关';
  });

  nextStageBtn.addEventListener('click', () => {
    startMode('stage', state.stage + 1);
  });

  retryBtn.addEventListener('click', () => {
    startMode(state.mode, state.mode === 'stage' ? state.stage : 1);
  });

  // 响应宿主暂停/继续消息
  window.addEventListener('message', (e) => {
    const d = e.data;
    if (!d || d.__gameBridge !== true) return;
    if (d.type === 'pause') state.paused = true;
    if (d.type === 'resume') state.paused = false;
  });

  // 启动游戏
  startMode('stage', 1);
  requestAnimationFrame(tick);
})();

/* 通用桥接：光栅背景 + 父窗口通信 + 移动端适配 + 中文提示
 * 所有移植游戏在 index.html 里通过 <script src="../grating-bridge.js"></script> 引入。
 * 游戏页面可通过以下全局 API 与父窗口通信：
 *   window.__gameBridge.score(n)     累计得分
 *   window.__gameBridge.gameOver()   结束游戏
 *   window.__gameBridge.setScore(n)  设置绝对分数
 */
(function () {
  'use strict';
  var CFG = window.__GAME_CFG__ || {};
  var acuity = localStorage.getItem('visualAcuity') || '0.2-0.4';

  // 拦截游戏内部的原生全屏请求
  // 背景：移植游戏运行在 iframe 中，一旦 iframe 进入浏览器原生全屏，
  //       浏览器只渲染该 iframe，父页面（React 工具栏 / 返回按钮）会整体消失。
  // 处理：把全屏请求转发给父页面，由父页面做整页全屏，工具栏始终可见。
  (function blockNativeFullscreen() {
    var names = [
      'requestFullscreen', 'requestFullScreen',
      'webkitRequestFullscreen', 'webkitRequestFullScreen',
      'mozRequestFullScreen', 'msRequestFullscreen', 'msRequestFullScreen'
    ];
    function forward() {
      try { window.parent.postMessage({ __gameBridge: true, type: 'fullscreen' }, '*'); } catch (e) {}
      return Promise.resolve();
    }
    if (typeof Element === 'undefined') return;
    names.forEach(function (name) {
      try { Element.prototype[name] = forward; } catch (e) {}
    });
    // documentElement 上的实例方法也需要覆盖（旧版 API 挂在实例上）
    try {
      if (document.documentElement) {
        names.forEach(function (name) {
          try { document.documentElement[name] = forward; } catch (e) {}
        });
      }
    } catch (e) {}
  })();

  function getStripeSize(a, minD) {
    switch (a) {
      case '0.0-0.1': return Math.max(20, Math.floor(minD / 6));
      case '0.2-0.4': return Math.max(10, Math.floor(minD / 12));
      case '0.5-0.6': return Math.max(5, Math.floor(minD / 25));
      case '0.7-0.9': return Math.max(2, Math.floor(minD / 50));
      default: return Math.floor(minD / 12);
    }
  }
  function getFreq(a) {
    switch (a) {
      case '0.0-0.1': return { freq: 1, rotSpeed: 0.005 };
      case '0.2-0.4': return { freq: 2, rotSpeed: 0.01 };
      case '0.5-0.6': return { freq: 4, rotSpeed: 0.02 };
      case '0.7-0.9': return { freq: 6, rotSpeed: 0.02 };
      default: return { freq: 2, rotSpeed: 0.01 };
    }
  }
  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    var a = s * Math.min(l, 1 - l);
    function f(n) {
      var k = (n + h / 30) % 12;
      var color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
      return Math.round(255 * color).toString(16).padStart(2, '0');
    }
    return '#' + f(0) + f(8) + f(4);
  }
  function seededRandom(seed) {
    var x = Math.sin(seed * 9301 + 49297) * 233280;
    return x - Math.floor(x);
  }

  var FRAME_MS = 1000 / 60, lastT = 0, rotationAngle = 0, gratingOffset = 0, ringPhase = 0;

  function renderGrating(ctx, w, h) {
    var now = performance.now();
    var deltaMs = lastT === 0 ? FRAME_MS : Math.min(now - lastT, 100);
    lastT = now;
    var minD = Math.min(w, h);
    var stripeSize = getStripeSize(acuity, minD);
    var fr = getFreq(acuity);

    var savedMode = localStorage.getItem('bg_stimulation_mode') || '3';
    var manualMode = parseInt(savedMode, 10);
    var savedColor = localStorage.getItem('bg_color_scheme') || '0';
    var manualColor = parseInt(savedColor, 10);
    var CYCLE = 90, COLOR_P = 30, cycle = [3, 1, 2];
    var total = parseInt(localStorage.getItem('bg_total_play_seconds') || '0', 10);
    var modeReset = parseInt(localStorage.getItem('bg_manual_reset_seconds') || '0', 10);
    var colorReset = parseInt(localStorage.getItem('bg_color_reset_seconds') || '0', 10);
    var aModeSec = Math.max(0, total - modeReset);
    var aColorSec = Math.max(0, total - colorReset);
    var modeIdx = cycle.indexOf(manualMode) === -1 ? 0 : cycle.indexOf(manualMode);
    var activeMode = cycle[(modeIdx + Math.floor(aModeSec / CYCLE)) % 3];
    var colorIdx = (manualColor + Math.floor(aColorSec / COLOR_P)) % 3;

    var schemes = [
      { h1: 0, s1: 0, l1: 0, h2: 0, s2: 0, l2: 100 },
      { h1: 0, s1: 100, l1: 50, h2: 120, s2: 100, l2: 50 },
      { h1: 60, s1: 100, l1: 50, h2: 240, s2: 100, l2: 50 }
    ];
    var period = Math.floor((aColorSec % COLOR_P) / 5);
    var pure = period % 2 === 0;
    var s = schemes[colorIdx];
    var f1h = s.h1, f1s = s.s1, f1l = s.l1, f2h = s.h2, f2s = s.s2, f2l = s.l2;
    if (!pure) {
      var rs1 = period * 7 + colorIdx * 13, rs2 = period * 11 + colorIdx * 17;
      f1s = Math.max(0, s.s1 - (12 + seededRandom(rs1) * 13));
      f2s = Math.max(0, s.s2 - (12 + seededRandom(rs2) * 13));
      f1l = Math.max(0, Math.min(100, s.l1 + (seededRandom(rs1 + 100) - 0.5) * 8));
      f2l = Math.max(0, Math.min(100, s.l2 + (seededRandom(rs2 + 100) - 0.5) * 8));
    }
    var c1 = hslToHex(f1h, f1s, f1l), c2 = hslToHex(f2h, f2s, f2l);

    if (activeMode === 3) {
      var cx = w / 2, cy = h / 2;
      var maxR = Math.ceil(Math.sqrt(cx * cx + cy * cy));
      ringPhase = (ringPhase + fr.freq * stripeSize * (deltaMs / 1000)) % (stripeSize * 2);
      ctx.fillStyle = c2; ctx.fillRect(0, 0, w, h);
      var totalRings = Math.ceil(maxR / stripeSize) + 1;
      for (var i = totalRings; i >= -2; i--) {
        var radius = i * stripeSize + ringPhase;
        if (radius <= 0) continue;
        ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = Math.abs(i % 2) === 1 ? c1 : c2; ctx.fill();
      }
    } else if (activeMode === 2) {
      var mx = Math.sqrt(w * w + h * h);
      ctx.save(); ctx.translate(w / 2, h / 2);
      rotationAngle += fr.rotSpeed * (deltaMs / FRAME_MS);
      ctx.rotate(rotationAngle);
      ctx.fillStyle = c2; ctx.fillRect(-mx, -mx, mx * 2, mx * 2);
      ctx.fillStyle = c1;
      for (var x = -mx; x < mx; x += stripeSize * 2) ctx.fillRect(x, -mx, stripeSize, mx * 2);
      ctx.restore();
    } else {
      gratingOffset = (gratingOffset + fr.freq * stripeSize * (deltaMs / 1000)) % (stripeSize * 2);
      ctx.fillStyle = c1; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = c2;
      for (var gx = -stripeSize * 2; gx < w + stripeSize * 2; gx += stripeSize * 2) ctx.fillRect(gx + gratingOffset, 0, stripeSize, h);
    }
  }

  function build() {
    // 1) 背景 canvas
    var bg = document.createElement('canvas');
    bg.id = '__gratingBg';
    bg.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;';
    document.body.insertBefore(bg, document.body.firstChild);
    var ctx = bg.getContext('2d');

    // 2) 不再移动 DOM 内容（部分游戏脚本会在 DOMContentLoaded 之后才生成棋盘，
    //    若此时用一个全屏容器包裹会把后续内容盖住导致黑屏）。
    //    改为直接在 body 上做布局，光栅 canvas 作 fixed 背景即可。
    document.body.style.cssText += 'margin:0;overflow:hidden;background:transparent;';

    // 3) 通用中文化样式补丁 + 半透明现代化卡片
    var style = document.createElement('style');
    style.textContent = [
      'html,body{width:100%;height:100%;margin:0;padding:0;}',
      'body{font-family:"Microsoft YaHei","PingFang SC",sans-serif;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:6px;box-sizing:border-box;background:rgba(6,10,26,.32);}',
      'body h1,body h2{color:#fff;text-shadow:0 2px 8px #000;margin:4px 0;}',
      '.result-box,.help-modal{background:rgba(12,18,40,.88);border:2px solid rgba(120,170,255,.5);border-radius:18px;padding:14px;box-shadow:0 8px 32px rgba(0,0,0,.6);backdrop-filter:blur(4px);}',
      '.level-desc,.level-name{color:#e8eefc;}',
      'body button{font-family:inherit;font-size:16px;border-radius:10px;border:2px solid rgba(255,255,255,.5);padding:8px 14px;cursor:pointer;background:linear-gradient(135deg,#4facfe,#2b6cb0);color:#fff;box-shadow:0 3px 10px rgba(0,0,0,.5);touch-action:manipulation;text-shadow:none;}',
      'body button:active{transform:scale(.96);}',
      'body canvas:not(#__gratingBg){max-width:100%;max-height:calc(100vh - 170px);height:auto;width:auto;object-fit:contain;border-radius:12px;}',
      'body input,body select{font-family:inherit;font-size:16px;border-radius:8px;border:1px solid #888;padding:6px 10px;color:#1e293b;background:#fff;text-shadow:none;}',
      'canvas#__gratingBg{filter:none;}'
    ].join('\n');
    document.head.appendChild(style);

    function resize() {
      var dpr = window.devicePixelRatio || 1;
      bg.width = Math.floor(window.innerWidth * dpr);
      bg.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
    }
    window.addEventListener('resize', resize);
    resize();

    var running = true;
    function loop() {
      if (running) renderGrating(ctx, window.innerWidth, window.innerHeight);
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);

    // 4) 父窗口通信桥
    var scoreAccum = 0;
    function post(type, value) {
      try { window.parent.postMessage({ __gameBridge: true, type: type, value: value }, '*'); } catch (e) {}
    }
    window.__gameBridge = {
      score: function (n) {
        var delta = Number(n) || 0;
        scoreAccum += delta;
        post('score', delta);
      },
      setScore: function (n) {
        scoreAccum = Number(n) || 0;
        post('setscore', scoreAccum);
      },
      gameOver: function () { post('gameover', scoreAccum); },
      backToList: function () { post('backtolist'); },
      pause: function (v) { running = !v; },
      config: CFG
    };
    // 累计游玩秒数（与项目一致）
    setInterval(function () {
      if (!running) return;
      try { localStorage.setItem('bg_total_play_seconds', String((parseInt(localStorage.getItem('bg_total_play_seconds') || '0', 10) || 0) + 1)); } catch (e) {}
    }, 1000);

    // 5) 监听父层暂停/重开
    window.addEventListener('message', function (e) {
      if (!e.data || !e.data.__gameBridge) return;
      if (e.data.type === 'pause') running = false;
      else if (e.data.type === 'resume') running = true;
      else if (e.data.type === 'reload') window.location.reload();
    });

    // 6) 移动端：把 mousedown/mousemove/mouseup 同时映射为 touch（解决摇杆等只绑鼠标的游戏）
    function fireTouchLike(target, type, x, y) {
      var ev;
      try { ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }); }
      catch (e) { ev = document.createEvent('MouseEvents'); ev.initMouseEvent(type, true, true, window, 0, 0, 0, x, y, false, false, false, false, 0, null); }
      target.dispatchEvent(ev);
    }
    document.addEventListener('touchstart', function (e) {
      if (e.touches.length) {
        var t = e.touches[0];
        fireTouchLike(t.target, 'mousedown', t.clientX, t.clientY);
      }
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (e.touches.length) {
        var t = e.touches[0];
        fireTouchLike(t.target, 'mousemove', t.clientX, t.clientY);
      }
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
      var t = e.changedTouches[0];
      if (t) fireTouchLike(t.target || document.body, 'mouseup', t.clientX, t.clientY);
    }, { passive: true });

    // 7) 触屏按钮：按配置生成
    //   CFG.touchPad === 'pong'  乒乓球：两侧各一组上下按钮
    //   CFG.touchPad === 'tap'   飞鸟：一个大拍打按钮
    //   CFG.touchPad === true    默认：右下角方向键
    var KC = { ArrowUp:38, ArrowDown:40, ArrowLeft:37, ArrowRight:39, w:87, s:83, W:87, S:83, ' ':32 };
    function makeBtn(label, key, size) {
      var b = document.createElement('button');
      b.textContent = label;
      b.className = '__touchBtn';
      b.style.cssText = 'width:' + size + 'px;height:' + size + 'px;border-radius:16px;font-size:' + Math.round(size*0.45) + 'px;' +
        'background:linear-gradient(135deg,rgba(79,172,254,.92),rgba(43,108,176,.92));color:#fff;' +
        'border:2px solid rgba(255,255,255,.75);box-shadow:0 4px 14px rgba(0,0,0,.45);' +
        'touch-action:none;user-select:none;-webkit-user-select:none;font-weight:700;';
      function fire(type) {
        var ev;
        try { ev = new KeyboardEvent(type, { key: key, code: key, bubbles: true, cancelable: true }); }
        catch (e) { ev = document.createEvent('Event'); ev.initEvent(type, true, true); }
        try { Object.defineProperty(ev, 'keyCode', { get: function () { return KC[key] || 0; } }); } catch (e) {}
        try { Object.defineProperty(ev, 'which', { get: function () { return KC[key] || 0; } }); } catch (e) {}
        document.dispatchEvent(ev);
      }
      b.addEventListener('pointerdown', function (ev) { ev.preventDefault(); ev.stopPropagation(); fire('keydown'); });
      b.addEventListener('pointerup', function (ev) { ev.preventDefault(); ev.stopPropagation(); fire('keyup'); });
      b.addEventListener('pointercancel', function (ev) { fire('keyup'); });
      return b;
    }
    if (CFG.touchPad === 'numkey') {
      // 猜数字：大号数字键盘，直接写入 input，无需软键盘
      var input = document.querySelector('input[type=number], input');
      var checkBtn = document.querySelector('button');
      var kb = document.createElement('div');
      kb.style.cssText = 'position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:99;' +
        'display:grid;grid-template-columns:repeat(6,52px);gap:8px;justify-content:center;';
      if (input) input.style.fontSize = '26px';
      function appendDigit(d) {
        if (!input || input.disabled) return;
        if (d === 'C') input.value = '';
        else if (d === '⌫') input.value = input.value.slice(0, -1);
        else if (input.value.length < 3) input.value += d;
      }
      ['1','2','3','4','5','6','7','8','9','0','C','⌫'].forEach(function (d) {
        var b = document.createElement('button');
        b.textContent = d;
        b.style.cssText = 'width:52px;height:52px;border-radius:12px;font-size:22px;font-weight:700;' +
          'background:linear-gradient(135deg,rgba(79,172,254,.95),rgba(43,108,176,.95));color:#fff;' +
          'border:2px solid rgba(255,255,255,.8);touch-action:manipulation;';
        b.addEventListener('pointerdown', function (ev) { ev.preventDefault(); appendDigit(d); });
        kb.appendChild(b);
      });
      var ok = document.createElement('button');
      ok.textContent = '确定';
      ok.style.cssText = 'grid-column:1/-1;width:100%;height:52px;border-radius:12px;font-size:20px;font-weight:700;' +
        'background:linear-gradient(135deg,#22c55e,#16a34a);color:#fff;border:2px solid rgba(255,255,255,.8);touch-action:manipulation;';
      ok.addEventListener('pointerdown', function (ev) { ev.preventDefault(); if (checkBtn && !checkBtn.disabled) checkBtn.click(); });
      kb.appendChild(ok);
      document.body.appendChild(kb);
      document.body.style.paddingBottom = '230px';
    } else if (CFG.touchPad === 'pong') {
      // 左侧玩家 W/S
      var leftPad = document.createElement('div');
      leftPad.style.cssText = 'position:fixed;left:14px;top:50%;transform:translateY(-50%);z-index:99;display:flex;flex-direction:column;gap:14px;';
      var lu = makeBtn('▲', 'w', 64), ld = makeBtn('▼', 's', 64);
      leftPad.appendChild(lu); leftPad.appendChild(ld);
      document.body.appendChild(leftPad);
      // 右侧玩家 ↑/↓
      var rightPad = document.createElement('div');
      rightPad.style.cssText = 'position:fixed;right:14px;top:50%;transform:translateY(-50%);z-index:99;display:flex;flex-direction:column;gap:14px;';
      var ru = makeBtn('▲', 'ArrowUp', 64), rd = makeBtn('▼', 'ArrowDown', 64);
      rightPad.appendChild(ru); rightPad.appendChild(rd);
      document.body.appendChild(rightPad);
    } else if (CFG.touchPad === 'tap') {
      var tap = makeBtn('🐦', ' ', 96);
      tap.setAttribute('aria-label', '拍打');
      tap.style.cssText += 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99;font-size:44px;' +
        'border-radius:50%;background:radial-gradient(circle at 32% 26%,rgba(255,255,255,.96),rgba(125,211,252,.92) 42%,rgba(37,99,235,.96));' +
        'border:3px solid rgba(255,255,255,.85);box-shadow:0 12px 30px rgba(0,0,0,.45),inset 0 2px 10px rgba(255,255,255,.65);' +
        'display:flex;align-items:center;justify-content:center;padding:0;';
      tap.addEventListener('pointerdown', function () { tap.style.transform = 'translateX(-50%) scale(.92)'; });
      tap.addEventListener('pointerup', function () { tap.style.transform = 'translateX(-50%) scale(1)'; });
      document.body.appendChild(tap);
    } else if (CFG.touchPad) {
      var pad = document.createElement('div');
      pad.style.cssText = 'position:fixed;right:14px;bottom:14px;z-index:99;display:grid;grid-template-columns:repeat(3,56px);grid-template-rows:repeat(2,56px);gap:6px;';
      var defs = [['↑','ArrowUp',2,1],['←','ArrowLeft',1,2],['↓','ArrowDown',2,2],['→','ArrowRight',3,2]];
      defs.forEach(function (d) {
        var b = makeBtn(d[0], d[1], 56);
        b.style.cssText += 'grid-column:' + d[2] + ';grid-row:' + d[3] + ';';
        pad.appendChild(b);
      });
      document.body.appendChild(pad);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();

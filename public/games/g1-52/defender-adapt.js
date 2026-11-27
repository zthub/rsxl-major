(function () {
  'use strict';

  function fitDefender() {
    var container = document.getElementById('container');
    if (!container) return;
    var vw = window.innerWidth || 924;
    var vh = window.innerHeight || 616;
    var baseW = 924;
    var baseH = 616;

    // 避让顶部通用工具栏 (64px) 与右上角光栅设置按钮 (top: 64~136, right: 0~72)
    var topSafe = 68;
    var bottomSafe = 16;
    var sideSafe = vw >= 720 ? 156 : 20;
    var availW = Math.max(240, vw - sideSafe);
    var availH = Math.max(200, vh - topSafe - bottomSafe);

    var maxScale = vw >= 1024 ? 0.88 : 0.96;
    var scale = Math.min(availW / baseW, availH / baseH, maxScale);
    scale = Math.max(0.28, scale);

    window.__DEFENDER_SCALE__ = scale;

    container.style.position = 'fixed';
    container.style.left = '50%';
    container.style.top = (topSafe + availH / 2) + 'px';
    container.style.right = 'auto';
    container.style.bottom = 'auto';
    container.style.margin = '0';
    container.style.transformOrigin = 'center center';
    container.style.transform = 'translate(-50%, -50%) scale(' + scale.toFixed(4) + ')';
  }

  window.addEventListener('resize', fitDefender);
  window.addEventListener('orientationchange', function () {
    setTimeout(fitDefender, 120);
  });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', fitDefender);
  } else {
    fitDefender();
  }
})();

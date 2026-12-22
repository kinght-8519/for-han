(() => {
  'use strict';
  const C = window.CINEMA;
  const zone = document.getElementById('stageZone');
  const frame = document.getElementById('stageViewport');
  let observer, queued = false, last;
  function measure(force = false) {
    const height = window.visualViewport?.height;
    if (height && window.visualViewport.scale === 1) {
      const css = `${height}px`;
      if (document.documentElement.style.getPropertyValue('--vh') !== css) document.documentElement.style.setProperty('--vh', css);
    }
    const { width: availW, height: availH } = zone.getBoundingClientRect();
    const aspect = C.scene?.aspect || 2 / 3;
    // 让画布与底片共享整数比例；向下取整只增加留白，不从相片边缘借像素。
    const unit = aspect === 2 / 3 ? 2 : aspect === 3 / 2 ? 3 : 1;
    const w = Math.floor(Math.min(availW, availH * aspect) / unit) * unit;
    const h = w / aspect;
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    if (w <= 0 || h <= 0) return;
    if (!force && last && last.w === w && last.h === h && last.dpr === dpr) return last;
    frame.style.width = `${w}px`;
    frame.style.height = `${h}px`;
    last = { w, h, dpr };
    C.instance?.resize?.(w, h, dpr);
    return last;
  }
  function queue() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; measure(); });
  }
  function init() {
    window.addEventListener('resize', queue);
    window.visualViewport?.addEventListener('resize', queue);
    if (window.ResizeObserver) {
      observer = new ResizeObserver(queue);
      observer.observe(zone);
    }
    measure(true);
  }
  C.viewport = { init, measure, resize: () => measure(true), get size() { return last; } };
})();

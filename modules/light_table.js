(() => {
  'use strict';

  const name = 'light_table';
  const lights = { 2700: '#FFDFB1', 3200: '#FFF0D6', 5000: '#F8F9FA' };
  let ctx, root, panel, frame, controls, slider, lock, unlock, observer;
  let temperature = 3200, held = null, timer = 0, blockRelease = false;

  const css = `
    [data-ritual="light_table"] .lt-panel {
      position:absolute; inset:0; overflow:hidden; isolation:isolate; color:#332e26;
      font:14px/1.45 var(--font-serif,serif); user-select:none;
      -webkit-user-select:none; -webkit-touch-callout:none; touch-action:none;
      --lt-top:max(12px,env(safe-area-inset-top)); --lt-bottom:max(14px,env(safe-area-inset-bottom));
      --lt-left:max(12px,env(safe-area-inset-left)); --lt-right:max(12px,env(safe-area-inset-right));
    }
    .lt-panel * { box-sizing:border-box; }
    .lt-panel [hidden] { display:none!important; }
    .lt-panel button { appearance:none; border:0; background:none; box-shadow:none; border-radius:0;
      min-height:44px; margin:0; padding:0 8px; color:inherit; cursor:pointer; font:inherit;
      letter-spacing:.03em; touch-action:manipulation; -webkit-tap-highlight-color:transparent; }
    .lt-panel button:focus-visible,.lt-panel input:focus-visible { outline:1px solid currentColor; outline-offset:2px; }
    .lt-panel [data-frame] { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%);
      aspect-ratio:47/137; pointer-events:none; color:rgba(44,36,27,.47); }
    .lt-panel [data-frame]::before,.lt-panel [data-frame]::after { content:''; position:absolute; left:50%;
      height:6px; width:1px; background:currentColor; transform:translateX(-50%); }
    .lt-panel [data-frame]::before { bottom:calc(100% + 4px); }
    .lt-panel [data-frame]::after { top:calc(100% + 4px); }
    .lt-panel .lt-scale { position:absolute; height:100%; width:9px; top:0; right:calc(100% + 6px); fill:none;
      stroke:currentColor; stroke-width:.8; opacity:.54; }
    .lt-panel .lt-scale:last-child { right:auto; left:calc(100% + 6px); transform:scaleX(-1); }
    .lt-panel [data-frame] i { position:absolute; width:clamp(8px,9%,17px); aspect-ratio:1;
      border:0 solid currentColor; border-width:1px 0 0 1px; }
    .lt-panel [data-frame] i:nth-child(1) { top:0; left:0; }
    .lt-panel [data-frame] i:nth-child(2) { top:0; right:0; transform:rotate(90deg); }
    .lt-panel [data-frame] i:nth-child(3) { bottom:0; right:0; transform:rotate(180deg); }
    .lt-panel [data-frame] i:nth-child(4) { bottom:0; left:0; transform:rotate(270deg); }
    .lt-panel .lt-top,.lt-panel .lt-bottom { display:flex; align-items:center; position:absolute;
      left:var(--lt-left); right:var(--lt-right); max-width:520px; margin:auto; gap:8px; }
    .lt-panel .lt-top { top:var(--lt-top); }
    .lt-panel .lt-bottom { bottom:var(--lt-bottom); }
    .lt-panel [data-temperature] { flex:1; opacity:.68; position:relative; white-space:nowrap; }
    .lt-panel [data-temperature] span { font:12px var(--font-mono,monospace); margin-right:.55em; letter-spacing:.04em; }
    .lt-panel [aria-pressed=true] { opacity:1; }
    .lt-panel [aria-pressed=true]::after { content:''; position:absolute; width:22px; left:50%; bottom:1px;
      height:1px; background:currentColor; transform:translateX(-50%); }
    .lt-panel .lt-close { width:44px; font:300 26px/1 system-ui; }
    .lt-panel label { display:flex; flex:1; align-items:center; gap:12px; padding-left:6px; }
    .lt-panel input { flex:1; min-width:0; width:30px; height:44px; margin:0; cursor:pointer;
      appearance:none; background:none; color:inherit; touch-action:none; }
    .lt-panel input::-webkit-slider-runnable-track { height:1px; background:#44372d80; }
    .lt-panel input::-moz-range-track { height:1px; background:#44372d80; }
    .lt-panel input::-webkit-slider-thumb { appearance:none; margin-top:-6px; width:13px; height:13px; border-radius:50%; background:#473a30; }
    .lt-panel input::-moz-range-thumb { width:13px; height:13px; border:0; border-radius:50%; background:#473a30; }
    .lt-panel [data-unlock] { position:absolute; right:var(--lt-right); bottom:var(--lt-bottom);
      padding:0 10px; opacity:.29; font-size:12px; touch-action:none; }
    .lt-panel [data-unlock].lt-holding { opacity:.72; }
    .lt-panel .lt-holding::after { content:''; position:absolute; bottom:3px; left:10px; right:10px; height:1px;
      background:currentColor; transform-origin:left; animation:lt-hold 1.5s linear both; }
    @keyframes lt-hold { from { transform:scaleX(0); } to { transform:scaleX(1); } }
    @media(prefers-reduced-motion:reduce){ .lt-panel .lt-holding::after{ animation:none; } }
    @media(max-width:490px), (orientation:landscape) and (max-width:620px){
      .lt-panel .lt-top { gap:0; }
      .lt-panel [data-temperature] { padding:0 2px; font-size:13px; line-height:1.4; }
      .lt-panel [data-temperature] span { display:block; margin:0 0 2px; font-size:11px; }
      .lt-panel .lt-close { flex:none; }
    }
    @media(max-width:360px){ .lt-panel button { font-size:12px; padding:0 4px; } }
    @media(orientation:landscape) and (min-width:500px) {
      .lt-panel .lt-top,.lt-panel .lt-bottom { top:var(--lt-top); bottom:var(--lt-bottom); width:27%;
        max-width:205px; flex-direction:column; justify-content:center; }
      .lt-panel .lt-top { right:auto; } .lt-panel .lt-bottom { left:auto; }
      .lt-panel [data-temperature],.lt-panel label { flex:0 0 auto; }
      .lt-panel label { width:100%; padding:0; flex-direction:column; gap:2px; }
      .lt-panel input { flex:none; width:100%; }
    }
  `;

  // 以中线为基准，按 35 毫米正片每孔 4.75 毫米、每格八孔刻线。两条尺均在贴片外。
  function filmScale() {
    const ticks = [];
    for (let i = -14; i <= 14; i++) {
      const length = i % 8 === 0 ? 9 : i % 4 === 0 ? 6 : 3;
      ticks.push(`M9 ${68.5 + 4.75 * i}h-${length}`);
    }
    return `<svg class="lt-scale" viewBox="0 0 9 137" preserveAspectRatio="none"><path vector-effect="non-scaling-stroke" d="${ticks.join(' ')}"/></svg>`;
  }

  // 锁定前后保留相同定位，不让贴好位置的书签随控件一起移动。
  function fit() {
    const { clientWidth: w, clientHeight: h } = panel;
    if (!w || !h) return;
    const r = panel.getBoundingClientRect();
    const top = panel.querySelector('.lt-top').getBoundingClientRect();
    const bottom = panel.querySelector('.lt-bottom').getBoundingClientRect();
    const side = top.right < r.left + w / 2;
    const inset = side ? Math.max(16, top.top - r.top, r.bottom - bottom.bottom) : Math.max(top.bottom - r.top, r.bottom - bottom.top) + 18;
    const gutter = side ? Math.max(top.right - r.left, r.right - bottom.left) + 18 : 18;
    const height = Math.max(1, Math.min(h - inset * 2, (w - gutter * 2) * 137 / 47));
    frame.style.height = height + 'px';
    frame.style.width = height * 47 / 137 + 'px';
  }

  function illuminate() {
    // 只调背光色值，保持覆盖其上的角线和操作区域清晰。
    const hex = lights[temperature];
    const channels = hex.slice(1).match(/../g).map(x => Math.round(parseInt(x, 16) * slider.valueAsNumber / 100));
    panel.style.backgroundColor = `rgb(${channels.join(',')})`;
    panel.dataset.kelvin = temperature;
    for (const b of panel.querySelectorAll('[data-temperature]')) {
      b.setAttribute('aria-pressed', String(+b.dataset.temperature === temperature));
    }
  }

  function cancelHold(event) {
    if (event?.pointerId != null && event.pointerId !== held?.id) return;
    if (event?.type === 'keyup' && event.key !== held?.key) return;
    clearTimeout(timer);
    unlock.classList.remove('lt-holding');
    held = null;
  }

  function setLock(value) {
    cancelHold();
    root.dataset.locked = String(value);
    // 让不可见的控件继续占原来的位置，旋屏时可重新量取边距。
    controls.style.visibility = value ? 'hidden' : 'visible';
    controls.inert = value;
    unlock.hidden = !value;
    (value ? unlock : lock).focus({ preventScroll:true });
  }

  function beginHold(event) {
    if (unlock.hidden || event.button > 0) return;
    event.preventDefault();
    if (held || event.repeat || event.isPrimary === false) return;
    if (event.pointerId != null && event.isTrusted) {
      try { unlock.setPointerCapture(event.pointerId); } catch { return; }
    }
    held = { id:event.pointerId, key:event.key, x:event.clientX, y:event.clientY };
    unlock.classList.add('lt-holding');
    timer = setTimeout(() => {
      if (!held || document.hidden || root.hidden) return cancelHold();
      // 触屏松手时浏览器会重做命中测试，拦截穿透到下层锁定键的合成点击。
      blockRelease = held.id != null;
      setLock(false);
    }, 1500);
  }

  function init(context) {
    ctx = context;
    root = ctx.ui.getOverlayRoot(name);
    root.setAttribute('aria-label', '观片灯箱');
    root.innerHTML = `<style id="style-ritual-light_table">${css}</style>
      <div class="lt-panel">
        <div data-frame aria-hidden="true"><i></i><i></i><i></i><i></i>${filmScale().repeat(2)}</div>
        <div class="lt-controls">
          <div class="lt-top">
            <button type="button" data-temperature="2700"><span>2700K</span>暗房琥珀</button>
            <button type="button" data-temperature="3200"><span>3200K</span>暖一点</button>
            <button type="button" data-temperature="5000"><span>5000K</span>原色</button>
            <button type="button" class="lt-close" aria-label="关闭灯箱">×</button>
          </div>
          <div class="lt-bottom">
            <label>亮度<input type="range" min="60" max="100" value="100" step="1"></label>
            <button type="button" data-lock>锁住画面</button>
          </div>
        </div>
        <button type="button" data-unlock hidden>长按 1.5s 解锁</button>
      </div>`;
    panel = root.querySelector('.lt-panel');
    frame = panel.querySelector('[data-frame]');
    controls = panel.querySelector('.lt-controls');
    slider = panel.querySelector('input');
    lock = panel.querySelector('[data-lock]');
    unlock = panel.querySelector('[data-unlock]');
    panel.addEventListener('pointerdown', () => { blockRelease = false; }, true);
    controls.addEventListener('click', e => {
      if (root.dataset.locked === 'true' || (blockRelease && e.detail > 0)) return;
      const target = e.target.closest('button');
      if (!target) return;
      if (target === lock) setLock(true);
      else if (target.dataset.temperature) {
        temperature = +target.dataset.temperature;
        illuminate();
      } else ctx.nav.closeRitual(name);
    });
    slider.addEventListener('input', illuminate);
    panel.addEventListener('click', e => e.stopPropagation());
    panel.addEventListener('contextmenu', e => e.preventDefault());
    unlock.addEventListener('pointerdown', beginHold);
    // 空格长按解锁会把焦点交给锁定键，吞掉仍在重复的按键，避免立刻再次上锁。
    lock.addEventListener('keydown', e => {
      if (e.repeat && [' ','Enter'].includes(e.key)) e.preventDefault();
    });
    unlock.addEventListener('pointermove', e => {
      if (held && e.pointerId === held.id && Math.hypot(held.x - e.clientX, held.y - e.clientY) > 16) cancelHold();
    });
    for (const event of ['pointerup','pointercancel','lostpointercapture','blur','keyup']) {
      unlock.addEventListener(event, cancelHold);
    }
    unlock.addEventListener('keydown', e => {
      if (e.key === ' ' || e.key === 'Enter') beginHold(e);
    });
    if (window.ResizeObserver) observer = new ResizeObserver(fit);
  }

  function open() {
    blockRelease = false;
    root.hidden = false;
    setLock(false);
    illuminate();
    fit();
    observer?.observe(panel);
    window.addEventListener('resize', fit);
    window.addEventListener('blur', cancelHold);
    document.addEventListener('visibilitychange', cancelHold);
  }

  function close() {
    cancelHold();
    root.hidden = true;
    delete root.dataset.locked;
    observer?.disconnect();
    window.removeEventListener('resize', fit);
    window.removeEventListener('blur', cancelHold);
    document.removeEventListener('visibilitychange', cancelHold);
  }

  window.CINEMA.registerRitual(name, { init, open, close, isOpen:() => !!root && !root.hidden });
})();

(() => {
  'use strict';

  const nav = document.getElementById('particle-menu');
  const button = document.getElementById('menu-trigger');
  const links = document.getElementById('menu-links');
  const key = 'navigation.position';
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  let position;
  let pointer;
  let dragged = false;

  // Remember the relative position so the button stays in reach across pages and rotations.
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) position = saved;
  } catch { /* Storage is optional. */ }

  function move(left, top) {
    const size = button.offsetWidth;
    const x = clamp(left, 6, document.documentElement.clientWidth - size - 6);
    const y = clamp(top, 6, innerHeight - size - 6);
    button.style.left = x + 'px';
    button.style.top = y + 'px';
    button.classList.add('floating');
  }

  function restore() {
    if (!position) return;
    const half = button.offsetWidth / 2;
    move(position.x * document.documentElement.clientWidth - half, position.y * innerHeight - half);
  }

  function save() {
    const rect = button.getBoundingClientRect();
    const slot = nav.getBoundingClientRect();
    // Dropping near the original slot docks the button again.
    if (Math.hypot(rect.x - slot.x, rect.y - slot.y) < rect.width * .65) {
      position = null;
      button.classList.remove('floating');
      button.style.left = button.style.top = '';
    } else {
      position = {
        x: (rect.left + rect.width / 2) / document.documentElement.clientWidth,
        y: (rect.top + rect.height / 2) / innerHeight
      };
    }
    try {
      if (position) sessionStorage.setItem(key, JSON.stringify(position));
      else sessionStorage.removeItem(key);
    } catch { /* The button can still move without storage. */ }
  }

  function alignMenu() {
    if (links.hidden) return;
    const rect = button.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const below = innerHeight - rect.bottom - 20;
    const above = rect.top - 20;
    links.style.maxHeight = Math.max(above, below) + 'px';
    const x = rect.left < width / 2 ? rect.left : rect.right - links.offsetWidth;
    const y = below >= links.offsetHeight ? rect.bottom + 8 : rect.top - links.offsetHeight - 8;
    links.style.left = clamp(x, 12, width - links.offsetWidth - 12) + 'px';
    links.style.top = Math.max(12, y) + 'px';
  }

  function show(open) {
    links.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    alignMenu();
  }

  button.hidden = false;
  show(false);
  nav.classList.add('ready');
  restore();

  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    const rect = button.getBoundingClientRect();
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, rect };
    dragged = false;
    button.setPointerCapture(pointer.id);
  });
  button.addEventListener('pointermove', event => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (!dragged) {
      if (Math.hypot(dx, dy) < 6) return;
      dragged = true;
      show(false);
    }
    move(pointer.rect.x + dx, pointer.rect.y + dy);
  });
  button.addEventListener('lostpointercapture', event => {
    if (!pointer || event.pointerId !== pointer.id) return;
    if (dragged) save();
    pointer = null;
  });
  button.addEventListener('click', event => {
    if (dragged && event.detail) return;
    show(links.hidden);
  });
  button.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    show(true);
    const items = links.querySelectorAll('a');
    items[event.key === 'ArrowDown' ? 0 : items.length - 1].focus();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !links.hidden) {
      show(false);
      button.focus({ preventScroll: true });
    }
  });
  for (const type of ['pointerdown', 'focusin']) {
    document.addEventListener(type, event => {
      if (!links.hidden && !nav.contains(event.target)) show(false);
    });
  }
  window.addEventListener('resize', () => {
    restore();
    alignMenu();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) show(false);
  });

  // A small version of the trefoil. Sample the tube once, then rotate and project its points.
  const canvas = button.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    button.textContent = '☰';
    return;
  }
  canvas.width = canvas.height = 192;
  ctx.scale(2, 2);
  const { sin, cos, PI } = Math;
  const strands = 24;
  const samples = 128;
  const points = new Float32Array(strands * samples * 3);
  let index = 0;
  for (let row = 0; row < strands; row++) {
    for (let i = 0; i < samples; i++) {
      const u = 2 * PI * i / samples;
      const v = 2 * PI * row / strands + 3 * u;
      const dx = cos(u) + 4 * cos(2 * u);
      const dy = -sin(u) + 4 * sin(2 * u);
      const dz = -3 * cos(3 * u);
      const xy = Math.hypot(dx, dy);
      const length = Math.hypot(xy, dz);
      const a = .68 * cos(v);
      const b = .68 * sin(v);
      points[index++] = sin(u) + 2 * sin(2 * u) - a * dy / xy - b * dx * dz / (xy * length);
      points[index++] = cos(u) - 2 * cos(2 * u) + a * dx / xy - b * dy * dz / (xy * length);
      points[index++] = -sin(3 * u) + b * xy / length;
    }
  }

  function draw(time) {
    const dark = document.documentElement.dataset.theme === 'dark';
    const ax = .32 + .32 * sin(time * .64);
    const ay = -.22 + .55 * sin(time * .53);
    const az = -.39 + .27 * sin(time * .38);
    const cx = cos(ax), sx = sin(ax), cy = cos(ay), sy = sin(ay), cz = cos(az), sz = sin(az);
    ctx.clearRect(0, 0, 96, 96);
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    for (let row = 0; row < strands; row++) {
      const gold = row >= 3 && row <= 5;
      ctx.fillStyle = gold ? (dark ? '#ffb442' : '#ce7c16') : (dark ? '#ff102b' : '#bc0d2c');
      const start = row * samples * 3;
      for (let p = start; p < start + samples * 3; p += 3) {
        const y = points[p+1] * cx - points[p+2] * sx;
        const z = points[p+1] * sx + points[p+2] * cx;
        const x = points[p] * cy + z * sy;
        const depth = z * cy - points[p] * sy;
        const scale = 156 / (14 - depth);
        const size = 1.03 + depth * .17;
        ctx.globalAlpha = clamp(.64 + .22 * depth, .18, 1);
        ctx.fillRect((x * cz - y * sz) * scale + 48, (x * sz + y * cz) * scale + 48, size, size);
      }
    }
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame;
  let previous = 0;
  function tick(now) {
    if (now - previous >= 1000 / 24) {
      previous = now;
      draw(now / 1000);
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    draw(0);
    if (!reduced.matches && !document.hidden) frame = requestAnimationFrame(tick);
  }
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  sync();
})();

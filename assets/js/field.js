(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const glyphs = '01ABCDEF0123456789{}[]<>+*/=$#%:';
  const glyph = () => glyphs[Math.floor(Math.random() * glyphs.length)];

  function fit(canvas, context, maxRatio) {
    const { width, height } = canvas.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio || 1, maxRatio);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    return { width, height };
  }

  // The intro is a transparent, non-interactive layer. Input dismisses it immediately.
  const rain = $('rain');
  const drops = rain.getContext('2d');
  let rainFrame;

  function stopRain() {
    if (rain.hidden) return;
    cancelAnimationFrame(rainFrame);
    rain.hidden = true;
    rain.width = rain.height = 0;
  }

  function playRain() {
    if (!drops) return;
    stopRain();
    rain.hidden = false;
    const { width, height } = fit(rain, drops, 1.5);
    const step = width < 600 ? 14 : 17;
    const columns = Array.from({ length: Math.ceil(width / step) }, () => ({
      offset: Math.random() * .8 - .5,
      speed: .8 + Math.random() * .85,
      trail: Array.from({ length: 14 + Math.floor(Math.random() * 22) }, glyph),
      gold: Math.random() < .16
    }));
    drops.font = 'bold ' + (step - 3) + 'px monospace';
    const start = performance.now();

    function frame(time) {
      const progress = (time - start) / 1700;
      if (progress >= 1) return stopRain();
      rain.style.opacity = Math.min(1, (1 - progress) * 2.1);
      drops.clearRect(0, 0, width, height);
      drops.fillStyle = 'rgba(7, 5, 9, ' + Math.max(0, .92 - progress * 1.15) + ')';
      drops.fillRect(0, 0, width, height);
      columns.forEach(({ offset, speed, trail, gold }, index) => {
        const head = Math.floor((offset + progress * speed * 1.65) * height / step);
        const x = (index + .2) * step;
        for (let i = 0; i < trail.length; i++) {
          const y = (head - i) * step;
          if (y < 0 || y > height + step) continue;
          if (Math.random() < .055) trail[i] = glyph();
          drops.fillStyle = i === 0 ? '#fff1c4' : gold ? '#f5b666' : '#ff2342';
          drops.globalAlpha = (1 - i / trail.length) ** 2;
          drops.fillText(trail[i], x, y);
        }
      });
      drops.globalAlpha = 1;
      rainFrame = requestAnimationFrame(frame);
    }
    frame(start);
  }

  for (const event of ['pointerdown', 'keydown', 'scroll', 'pagehide']) {
    window.addEventListener(event, stopRain, { passive: true });
  }
  $('replay').addEventListener('click', playRain);
  if (!reduced.matches && !location.hash) {
    try {
      if (!sessionStorage.getItem('lw.rain')) {
        sessionStorage.setItem('lw.rain', '1');
        playRain();
      }
    } catch {
      // Storage may be disabled. Replay remains available.
    }
  }

  const canvas = $('surface');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { sin, cos, PI } = Math;
  const tau = PI * 2;
  const names = ['Torus knot', 'Wave field', 'Twisted ring'];
  const rows = 72;
  const steps = 336;
  const points = new Float32Array(rows * steps * 3);
  const screen = new Float32Array(rows * steps * 3);
  const backdrop = document.createElement('canvas');
  let width, height, scale;
  let shape = 0;
  let elapsed = 0;
  let visible = true;
  let paused = reduced.matches;
  let animation, lastTime;
  let mouseX = 0, mouseY = 0, yaw = 0, tilt = 0;

  // Sweep a tube along a trefoil using its tangent and two perpendicular unit vectors.
  function knot(u, v) {
    const dx = cos(u) + 4 * cos(2 * u);
    const dy = -sin(u) + 4 * sin(2 * u);
    const dz = -3 * cos(3 * u);
    const xy = Math.hypot(dx, dy);
    const length = Math.hypot(xy, dz);
    const a = .73 * cos(v + u * 3);
    const b = .73 * sin(v + u * 3);
    return [
      sin(u) + 2 * sin(2 * u) - a * dy / xy - b * dx * dz / (xy * length),
      cos(u) - 2 * cos(2 * u) + a * dx / xy - b * dy * dz / (xy * length),
      -sin(3 * u) + b * xy / length
    ];
  }

  function surface(u, v) {
    if (shape === 0) return knot(u, v);
    if (shape === 1) {
      const x = (u - PI) * 1.04;
      const z = (v - PI) * .94;
      return [x, 1.12 * sin(1.65 * x + z * .55) + .43 * cos(2.1 * z - x), z];
    }
    const radius = 2.28 + .94 * cos(v) * cos(u * 2);
    return [radius * cos(u), radius * sin(u), 1.18 * cos(v) * sin(u * 2) + .42 * sin(v)];
  }

  function makeSurface() {
    let n = 0;
    for (let row = 0; row < rows; row++) {
      for (let i = 0; i < steps; i++) {
        const point = surface(tau * i / (steps - 1), tau * row / rows);
        points[n++] = point[0];
        points[n++] = point[1];
        points[n++] = point[2];
      }
    }
  }

  // Cache the dim code and scattered lights once per resize.
  function drawBackdrop() {
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    const layer = backdrop.getContext('2d');
    layer.scale(canvas.width / width, canvas.height / height);
    layer.font = '11px monospace';
    for (let x = 22; x < width; x += 21) {
      const y = Math.random() * height;
      const count = 5 + Math.random() * 25;
      const strength = .07 + Math.random() * .22;
      layer.fillStyle = Math.random() < .15 ? '#d09055' : '#fc2442';
      for (let i = 0; i < count; i++) {
        layer.globalAlpha = strength * (1 - i / count) * Math.sin(PI * x / width);
        layer.fillText(glyph(), x, y - i * 15);
      }
    }
    for (let i = 0; i < 820; i++) {
      const x = Math.random() * width;
      const y = Math.random() * height * .91;
      const size = .5 + 1.45 * Math.random() ** 4;
      layer.globalAlpha = Math.random() * .86 * sin(PI * x / width) * sin(PI * y / height);
      layer.fillStyle = i % 6 ? '#ff3b4c' : '#ffd283';
      layer.fillRect(x, y, size, size);
    }
    layer.globalAlpha = .62;
    layer.fillStyle = '#d96265';
    for (const x of [.165, .865]) {
      for (const y of [.14, .81]) {
        layer.fillRect(x * width - 5, y * height, 11, 1);
        layer.fillRect(x * width, y * height - 5, 1, 11);
      }
    }
  }

  function project() {
    const t = elapsed;
    const ax = (shape === 1 ? -.55 : .38) + sin(t * .34) * .24 + tilt;
    const ay = (shape === 1 ? -.18 : -.28) + sin(t * .24) * .49 + yaw;
    const az = (shape === 1 ? -.08 : -.39) + sin(t * .22) * .22;
    const cx = cos(ax), sx = sin(ax), cy = cos(ay), sy = sin(ay), cz = cos(az), sz = sin(az);
    const unit = scale * (shape === 1 ? .86 : 1);
    for (let p = 0; p < points.length; p += 3) {
      const y = points[p+1] * cx - points[p+2] * sx;
      const z = points[p+1] * sx + points[p+2] * cx;
      const x = points[p] * cy + z * sy;
      const depth = z * cy - points[p] * sy;
      const perspective = unit * 14 / (14 - depth);
      screen[p] = (x * cz - y * sz) * perspective + width * .5;
      screen[p+1] = (x * sz + y * cz) * perspective + height * .46;
      screen[p+2] = Math.max(.1, Math.min(1.4, .69 + depth * .29));
    }
  }

  function draw() {
    project();
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(backdrop, 0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';
    const size = Math.max(.78, scale * .0185);
    for (let row = 0; row < rows; row++) {
      const begin = row * steps * 3;
      const end = begin + steps * 3;
      const gold = row > 7 && row < 17;
      const bright = row % 9 === 0;
      ctx.fillStyle = gold ? '#ffb34e' : bright ? '#ff7862' : '#ff1235';
      ctx.strokeStyle = gold ? '#ff9e37' : '#fc0622';
      ctx.lineWidth = bright ? 1 : .6;
      ctx.globalAlpha = gold ? .20 : bright ? .23 : .135;
      ctx.beginPath();
      for (let p = begin; p < end; p += 3) ctx.lineTo(screen[p], screen[p+1]);
      ctx.stroke();

      for (let p = begin; p < end; p += 3) {
        const wave = .5 + .5 * cos((p - begin) / (steps * 3) * tau * 3 - elapsed * 1.6 + row * .06);
        const d = screen[p+2];
        const r = size * (.58 + d * .7) * (bright ? 1.35 : 1);
        ctx.globalAlpha = Math.min(1, (.40 + .54 * wave) * d);
        ctx.fillRect(screen[p] - r / 2, screen[p+1] - r / 2, r, r);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function tick(now) {
    if (now - lastTime >= 1000 / 30) {
      elapsed += Math.min(now - lastTime, 80) / 1000;
      lastTime = now;
      yaw += (mouseX - yaw) * .07;
      tilt += (mouseY - tilt) * .07;
      draw();
    }
    animation = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(animation);
    const label = paused ? 'Play animation' : 'Pause animation';
    $('motion').classList.toggle('paused', paused);
    $('motion').setAttribute('aria-label', label);
    $('motion').title = label;
    if (visible && !document.hidden && !paused) {
      lastTime = performance.now();
      animation = requestAnimationFrame(tick);
    }
  }

  function change(direction) {
    shape = (shape + direction + names.length) % names.length;
    $('figure-number').textContent = 'Fig. 0' + (shape + 1);
    $('figure-title').textContent = names[shape];
    makeSurface();
    draw();
  }

  function resize() {
    ({ width, height } = fit(canvas, ctx, 2));
    if (!width || !height) return;
    scale = Math.min(width * .105, height * .105);
    drawBackdrop();
    draw();
  }

  const figure = canvas.parentElement;
  figure.querySelector('figcaption').hidden = false;
  figure.addEventListener('pointermove', event => {
    if (paused || event.pointerType !== 'mouse') return;
    const bounds = figure.getBoundingClientRect();
    mouseX = ((event.clientX - bounds.left) / bounds.width - .5) * .6;
    mouseY = (.5 - (event.clientY - bounds.top) / bounds.height) * .55;
  });
  figure.addEventListener('pointerleave', () => { mouseX = mouseY = 0; });
  $('previous').addEventListener('click', () => change(-1));
  $('next').addEventListener('click', () => change(1));
  $('motion').addEventListener('click', () => {
    paused = !paused;
    sync();
  });
  reduced.addEventListener('change', () => {
    paused = reduced.matches;
    stopRain();
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  makeSurface();
  resize();
  sync();
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(canvas);
})();

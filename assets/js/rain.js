(() => {
  'use strict';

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
  const rain = document.getElementById('rain');
  const drops = rain.getContext('2d');
  if (!drops) return;
  let rainFrame;

  function stopRain() {
    if (rain.hidden) return;
    cancelAnimationFrame(rainFrame);
    rain.hidden = true;
    rain.width = rain.height = 0;
  }

  function playRain() {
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
      const progress = (time - start) / 1400;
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

  for (const event of ['pointerdown', 'keydown', 'wheel', 'touchmove', 'pagehide']) {
    window.addEventListener(event, stopRain, { passive: true });
  }
  reduced.addEventListener('change', stopRain);
  if (!reduced.matches) playRain();
  // History restores reuse the page without re-running this script.
  window.addEventListener('pageshow', event => {
    if (event.persisted && !reduced.matches) playRain();
  });
})();

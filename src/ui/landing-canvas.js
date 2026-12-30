// The v0.8 landing background — grid, twinkling nodes, slow scan line —
// ported as-is, with an explicit stop() so it never runs off-screen, and a
// static frame for users who prefer reduced motion.

export function startLandingCanvas(canvas) {
  const ctx = canvas.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const cyan = css.getPropertyValue('--cyan-rgb').trim(), grid = css.getPropertyValue('--canvas-grid').trim();
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, nodes = [], frame = 0, raf = 0, alive = true;

  function resize() {
    W = canvas.width = canvas.clientWidth || window.innerWidth;
    H = canvas.height = canvas.clientHeight || window.innerHeight;
    nodes = [];
    for (let r = 0; r < Math.ceil(H / 60); r++) {
      for (let c = 0; c < Math.ceil(W / 60); c++) {
        if (Math.random() > 0.7) {
          nodes.push({
            x: c * 60 + Math.random() * 30, y: r * 60 + Math.random() * 30,
            alpha: Math.random() * 0.4 + 0.05, speed: Math.random() * 0.003 + 0.001, phase: Math.random() * Math.PI * 2,
          });
        }
      }
    }
    if (still) draw();
  }

  function draw() {
    if (!alive) return;
    ctx.clearRect(0, 0, W, H);
    frame++;
    ctx.strokeStyle = grid;
    ctx.lineWidth = 0.5;
    for (let x = 0; x < W; x += 80) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 80) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    for (const n of nodes) {
      const a = (Math.sin(frame * n.speed + n.phase) * 0.5 + 0.5) * n.alpha;
      ctx.beginPath(); ctx.arc(n.x, n.y, 1.5, 0, Math.PI * 2);
      ctx.fillStyle = `rgb(${cyan} / ${a})`; ctx.fill();
    }
    if (!still && frame % 180 < 60) {
      const y = ((frame % 180) / 60) * H;
      const g = ctx.createLinearGradient(0, y - 30, 0, y + 2);
      g.addColorStop(0, `rgb(${cyan} / 0)`); g.addColorStop(1, `rgb(${cyan} / 0.03)`);
      ctx.fillStyle = g; ctx.fillRect(0, y - 30, W, 32);
    }
    if (!still) raf = requestAnimationFrame(draw);
  }

  window.addEventListener('resize', resize);
  resize();
  if (!still) draw();

  return function stop() {
    alive = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
  };
}

/* OBS-Quelle: zeichnet dieselbe Pose wie das Programm, mit durchsichtigem Hintergrund. */
(async () => {
  const c = document.getElementById('c'), rig = new Rig(c); await rig.load(FIGUR);
  let goal = null, cur = Rig.neutral(), last = 0;
  new EventSource('strom').onmessage = e => { goal = JSON.parse(e.data); }; // verbindet sich von selbst neu
  const frame = now => {
    requestAnimationFrame(frame);
    const w = innerWidth, h = innerHeight; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const k = 1 - Math.exp(-Math.min(.1, (now - last) / 1000) * 45); last = now;
    if (goal) { for (const n in cur) if (Number.isFinite(goal.p[n])) cur[n] += (goal.p[n] - cur[n]) * k; rig.view = goal.v; }
    rig.p = cur; rig.render(); window.POSE = cur;
  };
  requestAnimationFrame(frame);
})();

window.D750 = window.D750 || {};
(function (W) {
  W.axisMoney = v => Math.abs(v) >= 10000 ? Math.round(v / 10000) + '万' : String(Math.round(v));
  W.lineChart = function (sets, opts) {
    opts = opts || {};
    const Wd = opts.width || 640, H = opts.height || 200, padL = Wd < 480 ? 46 : 56, padR = 14, padT = 12, padB = 30;
    let xmin = Infinity, xmax = -Infinity, ymin = 0, ymax = -Infinity;
    for (const s of sets) for (const p of s.points) {
      if (p.y == null) continue;
      xmin = Math.min(xmin, p.x); xmax = Math.max(xmax, p.x); ymax = Math.max(ymax, p.y); ymin = Math.min(ymin, p.y);
    }
    if (!isFinite(xmin) || xmax === xmin) return '<p class="empty">还没有可以画的内容。</p>';
    if (opts.min != null) ymin = Math.min(opts.min, ymin);
    if (opts.max != null) ymax = opts.max;
    else ymax = ymax + (ymax - ymin) * 0.06;
    ymax = ymax === ymin ? ymin + 1 : ymax;
    const sx = x => padL + (x - xmin) / (xmax - xmin) * (Wd - padL - padR);
    const sy = y => padT + (1 - (y - ymin) / (ymax - ymin)) * (H - padT - padB);
    let g = '';
    for (let i = 0; i <= 4; i++) {
      const v = ymin + (ymax - ymin) * i / 4, y = sy(v).toFixed(1);
      g += '<line class="grid" x1="' + padL + '" y1="' + y + '" x2="' + (Wd - padR) + '" y2="' + y + '"/>';
      g += '<text x="' + (padL - 6) + '" y="' + (sy(v) + 4).toFixed(1) + '" text-anchor="end">' + (opts.yFormat ? opts.yFormat(v) : Math.round(v)) + '</text>';
    }
    const nt = Math.max(2, Math.min(6, Math.round((xmax - xmin) / 4) + 1)), seen = {};
    for (let i = 0; i <= nt; i++) {
      const v = Math.round(xmin + (xmax - xmin) * i / nt);
      if (seen[v]) continue;
      seen[v] = 1;
      g += '<text x="' + sx(v).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + v + '</text>';
    }
    let paths = '';
    sets.forEach((s, i) => {
      let d = '', pen = false;
      for (const p of s.points) {
        if (p.y == null) { pen = false; continue; }
        d += (pen ? 'L' : 'M') + sx(p.x).toFixed(1) + ' ' + sy(p.y).toFixed(1);
        pen = true;
      }
      paths += '<path class="' + (s.cls || (i % 2 ? 'ln2' : 'ln')) + '" d="' + d + '"/>';
    });
    return '<svg class="chart" viewBox="0 0 ' + Wd + ' ' + H + '" role="img" aria-label="' + W.esc(opts.label || '') + '">' + g + paths + '</svg>';
  };
})(window.D750);

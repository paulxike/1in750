window.D750 = window.D750 || {};
(function (W) {
  // ---------- 一生的轨迹：地图 ----------
  // 各省的轮廓（geo/china.json，Natural Earth 简化而来）上点出老家、住过的地方、搬家的路线，出差、旅游去过的地方画成小圈。
  // 返回 { viewBox, svg }，坐标的单位是百分之一度，线宽和字号都跟着 viewBox 走。id 是箭头标记的名字，一张页面上有几张图就得不一样
  W.MAP_MARGIN = 190;
  W.chinaMapSVG = function (cfg, selected) {
    const esc = W.esc || (s => String(s == null ? '' : s));
    const G = cfg && cfg.geoChina;
    if (!G) return '';
    const avail = new Set((cfg.provinces || []).map(p => p.name));
    let land = '';
    for (const p of G.provinces) {
      const on = p.name === selected, can = avail.has(p.name);
      for (const ring of p.polys) land += '<path class="prov' + (can ? ' avail' : ' unavailable') + (on ? ' on' : '') + '"' +
        (can ? ' data-prov="' + esc(p.name) + '" tabindex="0" role="button" aria-label="选择' + esc(p.name) + '作为高考生源地" aria-pressed="' + on + '"' : ' aria-disabled="true"') +
        ' d="M' + ring.map(q => q[0] + ' ' + q[1]).join('L') + 'Z"><title>' + esc(p.name) + (can ? (on ? '（已选）' : '（点击选择）') : '（暂未收录）') + '</title></path>';
    }
    return '<svg viewBox="0 0 ' + G.w + ' ' + G.h + '" role="group" aria-label="中国地图：点击省份选择高考生源地">' + land + '</svg>';
  };
  W.lifeMapSVG = function (r, id, cfg, compact) {
    const esc = W.esc || (s => String(s == null ? '' : s));
    const G = (cfg || W.cfgData || {}).geoChina, path = r.path || [];
    if (!G || !path.length) return { viewBox: '', svg: '' };
    const m = compact ? 70 : W.MAP_MARGIN, pts = W.pathPoints(path), trips = r.trips || [];
    const route = [];
    for (const p of path) {
      if (!p.pos) continue;
      const q = route[route.length - 1];
      if (!q || q.pos.x !== p.pos.x || q.pos.y !== p.pos.y) route.push(p);
    }
    const rad = p => compact ? (p.kind === 'home' ? 78 : Math.max(62, Math.min(120, 55 + p.years * 3))) : p.kind === 'home' ? 52 : Math.max(36, Math.min(110, 30 + p.years * 5));
    let land = '';
    for (const p of G.provinces) for (const ring of p.polys) land += '<path class="prov" d="M' + ring.map(q => q[0] + ' ' + q[1]).join('L') + 'Z"><title>' + esc(p.name) + '</title></path>';
    // 按人生顺序把老家、读书、工作、待业等每一站连起来；绕回同一个地方时也保留返程
    let lines = '';
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      const dx = b.pos.x - a.pos.x, dy = b.pos.y - a.pos.y, k = Math.min(0.18, 260 / (Math.hypot(dx, dy) || 1));
      lines += '<path class="move" d="M' + a.pos.x + ' ' + a.pos.y + 'Q' + Math.round((a.pos.x + b.pos.x) / 2 - dy * k) + ' ' + Math.round((a.pos.y + b.pos.y) / 2 + dx * k) + ' ' + b.pos.x + ' ' + b.pos.y + '" marker-end="url(#' + id + 'a)"><title>' + esc(a.why + ' → ' + b.why) + '</title></path>';
    }
    // 去过的地方（住过的地方不再画小圈），出差和旅游的小圈也按时间顺序连起来
    let dots = '', tripLines = '', tripRoute = r.tripRoute || [];
    if (!tripRoute.length && trips.length) {
      const homes = pts.some(p => p.kind !== 'home') ? pts.filter(p => p.kind !== 'home') : pts;
      for (const t of trips) {
        const home = homes.reduce((a, b) => Math.hypot(a.x - t.pos.x, a.y - t.pos.y) <= Math.hypot(b.x - t.pos.x, b.y - t.pos.y) ? a : b);
        const p = { city: home.place, pos: { x: home.x, y: home.y } };
        tripRoute.push(p, { city: t.city, pos: t.pos }, p);
      }
    }
    for (let i = 1; i < tripRoute.length; i++) {
      const a = tripRoute[i - 1], b = tripRoute[i];
      if (!a.pos || !b.pos || (a.pos.x === b.pos.x && a.pos.y === b.pos.y)) continue;
      const dx = b.pos.x - a.pos.x, dy = b.pos.y - a.pos.y, k = Math.min(0.14, 220 / (Math.hypot(dx, dy) || 1));
      tripLines += '<path class="trip-move" d="M' + a.pos.x + ' ' + a.pos.y + 'Q' + Math.round((a.pos.x + b.pos.x) / 2 - dy * k) + ' ' + Math.round((a.pos.y + b.pos.y) / 2 + dx * k) + ' ' + b.pos.x + ' ' + b.pos.y + '"><title>' + esc(a.city + ' → ' + b.city) + '</title></path>';
    }
    for (const t of trips) {
      if (!t.pos || pts.some(s => s.x === t.pos.x && s.y === t.pos.y)) continue;
      dots += '<circle class="trip" cx="' + t.pos.x + '" cy="' + t.pos.y + '" r="' + (compact ? 42 : 24) + '"><title>' + esc(t.city + '：去过 ' + t.n + ' 次（出差 ' + t.biz + '、旅游 ' + t.tour + '）') + '</title></circle>';
    }
    let circles = '';
    pts.forEach((p, i) => { circles += '<circle class="' + (p.kind === 'home' ? 'home' : 'live' + (i === pts.length - 1 ? ' last' : '')) + '" cx="' + p.x + '" cy="' + p.y + '" r="' + rad(p) + '"><title>' + esc(p.why + '（' + p.span + '）') + '</title></circle>'; });
    // 地名：先放点的上面，和已经放过的挤在一起就换到下面、右边、左边
    const boxes = []; let labels = '';
    for (const p of pts.slice().reverse()) {
      const w = p.place.length * (compact ? 150 : 100) + 20, h = compact ? 220 : 160, r0 = rad(p), sub = p.kind === 'home' ? '老家' : p.years + ' 年';
      const tryAt = [[p.x - w / 2, p.y - r0 - h - 12], [p.x - w / 2, p.y + r0 + 12], [p.x + r0 + 18, p.y - h / 2], [p.x - r0 - 18 - w, p.y - h / 2]];
      let box = null;
      for (const t of tryAt) {
        const b = { x: t[0], y: t[1], w, h };
        if (b.x < -m + 8 || b.x + w > G.w + m - 8 || b.y < -m + 8 || b.y + h > G.h + m - 8) continue;
        if (!boxes.some(o => o.x < b.x + b.w && b.x < o.x + o.w && o.y < b.y + b.h && b.y < o.y + o.h)) { box = b; break; }
      }
      if (!box) box = { x: tryAt[0][0], y: tryAt[0][1], w, h };
      boxes.push(box);
      const cx = Math.round(box.x + w / 2);
      labels += '<text class="lm-name" x="' + cx + '" y="' + Math.round(box.y + (compact ? 10 : 8)) + '" text-anchor="middle">' + esc(p.place) + '</text>' +
        (compact ? '' : '<text class="lm-sub" x="' + cx + '" y="' + Math.round(box.y + 106) + '" text-anchor="middle">' + esc(sub) + '</text>');
    }
    // 在国外住过的那一段点不到图上，在角上写一句
    const away = path.filter(p => !p.pos && p.kind !== 'home');
    const awayText = away.length ? '<text class="lm-away" x="' + (G.w + m - 30) + '" y="' + (-m + 70) + '" text-anchor="end">还有一段在' + esc(away.map(p => p.city || p.prov).join('、')) + '</text>' : '';
    return {
      viewBox: (-m) + ' ' + (-m) + ' ' + (G.w + m * 2) + ' ' + (G.h + m * 2),
      svg: '<svg viewBox="' + (-m) + ' ' + (-m) + ' ' + (G.w + m * 2) + ' ' + (G.h + m * 2) + '" role="img" aria-label="一生的轨迹：' + esc(path.map(p => p.why).join('，')) + '">' +
        '<defs><marker id="' + id + 'a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto"><path d="M0 0L10 5L0 10z" style="fill:var(--accent)"/></marker></defs>' +
        land + lines + tripLines + dots + circles + labels + awayText + '</svg>'
    };
  };
})(window.D750);

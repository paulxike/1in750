window.D750 = window.D750 || {};
(function (W) {
  // ---------- 分享：把一段人生画成一张图片 ----------
  // 图片用画布画出来；二维码是自己写的（字节模式、纠错等级 M、1～10 号，最多放 213 个字节的网址），不依赖外部库。
  const C = { paper: '#F1EEE6', card: '#FBF9F3', ink: '#1F2328', ink2: '#55606A', ink3: '#6B7580', rule: '#D5CFC1', accent: '#A3312B', stamp: '#2F5D62', white: '#FFFFFF' };
  const SANS = '"PingFang SC","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif';
  const SERIF = '"Noto Serif SC","Source Han Serif SC","Songti SC","SimSun",serif';
  const NAME = '750分之1', SLOGAN = '随机成为一名考生，从 18 岁走到退休';
  // 网站放到公网以后，把网址填在这里，分享图片的二维码就指向它；留空时用当前页面的地址（本机地址不算）
  W.SITE_URL = W.SITE_URL || '';

  // ---------- 二维码 ----------
  const QR = W.QR = {};
  // 每个版本的总码字、纠错等级 M 的数据码字、数据块的个数、定位图形的中心坐标（下标是版本号减一）
  const TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
  const DATA = [16, 28, 44, 64, 86, 108, 124, 154, 182, 216];
  const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  // 伽罗瓦域 GF(256)，本原多项式 x^8 + x^4 + x^3 + x^2 + 1
  const EXP = [], LOG = [];
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11D; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const gmul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
  const toBytes = s => {
    const out = [];
    for (const ch of String(s)) {
      const cp = ch.codePointAt(0);
      if (cp < 0x80) out.push(cp);
      else if (cp < 0x800) out.push(0xC0 | cp >> 6, 0x80 | cp & 63);
      else if (cp < 0x10000) out.push(0xE0 | cp >> 12, 0x80 | cp >> 6 & 63, 0x80 | cp & 63);
      else out.push(0xF0 | cp >> 18, 0x80 | cp >> 12 & 63, 0x80 | cp >> 6 & 63, 0x80 | cp & 63);
    }
    return out;
  };
  // 里德-所罗门：数据多项式乘 x^n 后除以生成多项式，余数就是纠错码
  function rsRemainder(data, n) {
    let g = [1];
    for (let i = 0; i < n; i++) {
      const root = EXP[i], nx = new Array(g.length + 1).fill(0);
      for (let j = 0; j < g.length; j++) { nx[j] ^= g[j]; nx[j + 1] ^= gmul(g[j], root); }
      g = nx;
    }
    const res = new Array(n).fill(0);
    for (const b of data) {
      const f = b ^ res[0];
      res.shift(); res.push(0);
      for (let j = 0; j < n; j++) res[j] ^= gmul(g[j + 1], f);
    }
    return res;
  }
  const MASK = [
    (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
    (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0
  ];
  // 评一个掩码好不好：连成一片的同色、2×2 的同色块、像寻像图形的条纹、暗模块占比偏离一半，都要扣分
  function penalty(m) {
    const n = m.length, col = j => m.map(r => r[j]);
    let s = 0;
    for (let k = 0; k < n; k++) {
      for (const a of [m[k], col(k)]) {
        let run = 1;
        for (let i = 1; i <= n; i++) { if (i < n && a[i] === a[i - 1]) run++; else { if (run >= 5) s += run - 2; run = 1; } }
        for (let i = 0; i + 11 <= n; i++) {
          const core = a[i + 4] && !a[i + 5] && a[i + 6] && a[i + 7] && a[i + 8] && !a[i + 9] && a[i + 10];
          if (core && !a[i] && !a[i + 1] && !a[i + 2] && !a[i + 3]) s += 40;
        }
        for (let i = 0; i + 11 <= n; i++) {
          const core = a[i] && !a[i + 1] && a[i + 2] && a[i + 3] && a[i + 4] && !a[i + 5] && a[i + 6];
          if (core && !a[i + 7] && !a[i + 8] && !a[i + 9] && !a[i + 10]) s += 40;
        }
      }
    }
    let dark = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      dark += m[y][x];
      if (y < n - 1 && x < n - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) s += 3;
    }
    return s + 10 * Math.floor(Math.abs(dark * 100 / (n * n) - 50) / 5);
  }
  // 15 位的格式信息：3 位纠错等级（M 是 000）+ 3 位掩码编号 + 10 位 BCH，再异或一个固定的串
  const formatBits = mask => {
    let rem = mask;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    return (mask << 10 | rem) ^ 0x5412;
  };
  // 文字 → 二维码。放不下（超过 213 个字节）返回 null
  QR.encode = function (text, forceMask) {
    const bytes = toBytes(text);
    let v = 0;
    while (v < TOTAL.length && DATA[v] - (v >= 9 ? 3 : 2) < bytes.length) v++;
    if (v >= TOTAL.length) return null;
    const n = 17 + 4 * (v + 1), numBlocks = BLOCKS[v], ecLen = (TOTAL[v] - DATA[v]) / numBlocks;
    // 数据位：模式、字数、内容、结束符、补齐字节
    const bits = [];
    const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    push(4, 4); push(bytes.length, v >= 9 ? 16 : 8);
    for (const b of bytes) push(b, 8);
    push(0, Math.min(4, DATA[v] * 8 - bits.length));
    if (bits.length % 8) push(0, 8 - bits.length % 8);
    for (let pad = 0xEC; bits.length < DATA[v] * 8; pad ^= 0xEC ^ 0x11) push(pad, 8);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) { let b = 0; for (let j = 0; j < 8; j++) b = b << 1 | bits[i + j]; data.push(b); }
    // 分块，每块各算纠错码；长块在后面。最后按列交错
    const shortLen = Math.floor(data.length / numBlocks), numShort = numBlocks - data.length % numBlocks, blocks = [];
    for (let i = 0, k = 0; i < numBlocks; i++) {
      const d = data.slice(k, k + shortLen + (i < numShort ? 0 : 1));
      blocks.push({ data: d, ec: rsRemainder(d, ecLen) });
      k += d.length;
    }
    const all = [];
    for (let i = 0; i <= shortLen; i++) for (const b of blocks) if (i < b.data.length) all.push(b.data[i]);
    for (let i = 0; i < ecLen; i++) for (const b of blocks) all.push(b.ec[i]);
    // 功能图形：寻像图形和分隔带、校正图形、定时图形，还有留给格式信息、版本信息的地方
    const base = [], fn = [];
    for (let y = 0; y < n; y++) { base.push(new Array(n).fill(0)); fn.push(new Array(n).fill(false)); }
    const set = (x, y, dark) => { base[y][x] = dark ? 1 : 0; fn[y][x] = true; };
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
        if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, d !== 2 && d !== 4);
      }
    };
    finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
    for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    const ap = ALIGN[v], last = ap.length - 1;
    for (let i = 0; i < ap.length; i++) for (let j = 0; j < ap.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(ap[j] + dx, ap[i] + dy, d !== 1 && d !== 3); }
    }
    for (let i = 0; i < 15; i++) {
      if (i < 6) set(8, i, false); else if (i === 6) set(8, 7, false); else if (i === 7) set(8, 8, false); else if (i === 8) set(7, 8, false); else set(14 - i, 8, false);
      if (i < 8) set(n - 1 - i, 8, false); else set(8, n - 15 + i, false);
    }
    set(8, n - 8, true);
    if (v >= 6) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { set(n - 11 + j, i, false); set(i, n - 11 + j, false); }
    // 八种掩码各试一遍，扣分最少的那种
    let best = null;
    for (let mask = 0; mask < 8; mask++) {
      if (forceMask != null && mask !== forceMask) continue;
      const m = base.map(r => r.slice()), f = MASK[mask];
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fn[y][x]) m[y][x] = f(x, y) ? 1 : 0;
      const fmt = formatBits(mask);
      for (let i = 0; i < 15; i++) {
        const b = fmt >> i & 1, a = i < 6 ? [8, i] : i === 6 ? [8, 7] : i === 7 ? [8, 8] : i === 8 ? [7, 8] : [14 - i, 8];
        m[a[1]][a[0]] = b;
        if (i < 8) m[8][n - 1 - i] = b; else m[n - 15 + i][8] = b;
      }
      m[n - 8][8] = 1;
      if (v >= 6) {
        let rem = v + 1;
        for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
        const vb = (v + 1) << 12 | rem;
        for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const b = vb >> i * 3 + j & 1; m[i][n - 11 + j] = b; m[n - 11 + j][i] = b; }
      }
      // 数据从右下角起，两列一组、来回蛇形放置，跳过第 6 列
      let k = 0, pair = 0;
      for (let right = n - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        const up = pair++ % 2 === 0;
        for (let i = 0; i < n; i++) for (let d = 0; d < 2; d++) {
          const x = right - d, y = up ? n - 1 - i : i;
          if (fn[y][x]) continue;
          if (k < all.length * 8) { m[y][x] ^= all[k >> 3] >> (7 - (k & 7)) & 1; k++; }
        }
      }
      const score = penalty(m);
      if (!best || score < best.score) best = { score, mask, m };
    }
    const m = best.m;
    return { size: n, version: v + 1, mask: best.mask, score: best.score, blocks, codewords: all, free: m.reduce((a, r, y) => a + r.reduce((b, v2, x) => b + (fn[y][x] ? 0 : 1), 0), 0), get: (x, y) => !!m[y][x] };
  };
  QR.capacity = TOTAL.map((t, i) => DATA[i] - (i >= 9 ? 3 : 2));

  // ---------- 画图 ----------
  function wrap(ctx, text, maxW) {
    const lines = [];
    let line = '';
    for (const ch of String(text || '')) {
      if (ch === '\n') { lines.push(line); line = ''; continue; }
      const word = /[0-9A-Za-z./:]/.test(ch) && /[0-9A-Za-z./:]/.test(line.slice(-1));
      if (line && !word && ctx.measureText(line + ch).width > maxW) { lines.push(line); line = ch; } else line += ch;
    }
    if (line) lines.push(line);
    return lines;
  }
  // 字太大就一点点缩小，最小缩到六成
  function fit(ctx, text, maxW, size, weight, family) {
    let s = size;
    for (;;) { ctx.font = weight + ' ' + s + 'px ' + family; if (ctx.measureText(text).width <= maxW || s <= Math.round(size * 0.6)) break; s -= 1; }
    return s;
  }
  function cut(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let t = String(text);
    while (t.length && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }
  // 先把字号定下来再折行（量宽度和写下去用的是同一个字号，否则会写出界）；最多 max 行，多出来的截断
  function lines(ctx, text, maxW, size, weight, family, max) {
    ctx.font = (weight || 400) + ' ' + size + 'px ' + (family || SANS);
    let ls = wrap(ctx, text, maxW);
    if (max && ls.length > max) ls = ls.slice(0, max - 1).concat(cut(ctx, ls[max - 1], maxW));
    return ls;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  // 一行字：写下去，记下它占的地方（核对版面用），返回这一行的高度
  function put(ctx, boxes, name, str, x, y, size, color, weight, family, lh) {
    ctx.font = (weight || 400) + ' ' + size + 'px ' + (family || SANS);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    if (boxes) boxes.push({ name, text: str, x, y, w: Math.ceil(ctx.measureText(str).width), h: lh || Math.round(size * 1.4) });
    return lh || Math.round(size * 1.4);
  }
  // 品牌名：「750」是红的，「分之1」是墨色。返回宽度
  function brand(ctx, x, y, size) {
    ctx.font = '700 ' + size + 'px ' + SANS;
    const a = ctx.measureText('750').width, b = ctx.measureText('分之1').width;
    ctx.fillStyle = C.accent; ctx.fillText('750', x, y);
    ctx.fillStyle = C.ink; ctx.fillText('分之1', x + a, y);
    return a + b;
  }
  const nice = v => { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, v)))), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 3 ? 3 : m <= 5 ? 5 : 10) * p; };
  // 年收入曲线：横轴是年龄，标出峰值
  function chart(ctx, boxes, r, x, y, w, h) {
    const s = (r.series || []).filter(p => p.age >= 18);
    const end = Math.max(20, r.retireAge || 19), px = x + 118, pw = w - 118, top = nice(Math.max(1, r.peakIncome || 1));
    const X = age => px + (age - 18) / (end - 18) * pw, Y = v => y + h - 34 - Math.min(1, v / top) * (h - 66);
    ctx.font = '400 21px ' + SANS;
    for (const f of [0, 0.5, 1]) {
      ctx.strokeStyle = f ? C.rule : C.ink3; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px, Y(top * f)); ctx.lineTo(x + w, Y(top * f)); ctx.stroke();
      ctx.fillStyle = C.ink3; ctx.textAlign = 'right'; ctx.fillText(f ? W.wan(top * f) : '0', px - 14, Y(top * f) - 12); ctx.textAlign = 'left';
    }
    const pts = s.filter(p => p.income > 0).map(p => [X(p.age), Y(p.income), p]);
    if (pts.length > 1) {
      ctx.beginPath(); ctx.moveTo(pts[0][0], Y(0));
      for (const p of pts) ctx.lineTo(p[0], p[1]);
      ctx.lineTo(pts[pts.length - 1][0], Y(0)); ctx.closePath();
      ctx.fillStyle = 'rgba(163,49,43,.12)'; ctx.fill();
      ctx.beginPath();
      pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
      ctx.strokeStyle = C.accent; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
      const pk = pts.reduce((a, p) => p[1] < a[1] ? p : a, pts[0]);
      ctx.fillStyle = C.accent; ctx.beginPath(); ctx.arc(pk[0], pk[1], 8, 0, Math.PI * 2); ctx.fill();
      const label = '峰值 ' + pk[2].age + ' 岁 · ' + W.wan(pk[2].income) + ' 元';
      const lx = Math.min(pk[0] + 16, x + w - ctx.measureText(label).width), ly = Math.max(y, pk[1] - 44);
      ctx.fillStyle = C.accent; ctx.fillText(label, lx, ly);
      if (boxes) boxes.push({ name: 'chartPeak', x: lx, y: ly, w: Math.ceil(ctx.measureText(label).width), h: 30 });
    } else {
      ctx.fillStyle = C.ink3; ctx.fillText('这一生没有稳定的工作收入', px + 20, y + 90);
    }
    ctx.fillStyle = C.ink3;
    const mid = Math.round((18 + end) / 2);
    ctx.fillText('18 岁', px, y + h - 26);
    ctx.textAlign = 'center'; ctx.fillText(mid + ' 岁', X(mid), y + h - 26); ctx.textAlign = 'left';
    ctx.textAlign = 'right'; ctx.fillText(end + ' 岁', x + w, y + h - 26); ctx.textAlign = 'left';
  }
  // 人生的几个节点：高考、第一份工作、结婚、孩子、退休……最多六条
  const KEY = /走进考场|查到了自己的成绩|录取通知书没有来|读了|分配通知|开始做|开始找活干|毕业了|结了婚|出生了|买了房|分给你一套房|投简历|跑单|蹬起了三轮|上了南下的火车|辞了职|考上了|去国外读|退伍|退休了/;
  function milestones(r) {
    const log = (r.log || []).filter(x => !x.era && x.text.indexOf('你写下') < 0);
    const hit = log.filter(x => KEY.test(x.text));
    if (!hit.length) return log.length ? [log[log.length - 1]] : [];
    const want = 5, ri = hit.findIndex(x => /退休了/.test(x.text)), pick = [];
    if (hit.length <= want) pick.push.apply(pick, hit);
    else {
      const pool = hit.filter((x, i) => i !== ri), need = want - (ri >= 0 ? 1 : 0);
      for (let i = 0; i < need; i++) pick.push(pool[Math.round(i * (pool.length - 1) / (need - 1))]);
      if (ri >= 0) pick.push(hit[ri]);
    }
    return pick.filter((x, i) => pick.findIndex(p => p.text === x.text) === i);
  }
  // 高考结果：分数、哪一年在哪儿考的、全省第几、录取到哪儿，下面一排小标签。返回这一块的底边
  function gaokao(ctx, boxes, r, x0, y, cw) {
    const ug = r.ug || { school: r.school, major: r.major, note: '' }, fm = r.fullMark || 750;
    y += put(ctx, boxes, 'gkTitle', '高考结果', x0, y, 28, C.ink, 700, SANS, 40) + 18;
    const top = y, lx = x0 + 36, rx = x0 + 330, rw = cw - 330 - 36;
    const ss = fit(ctx, String(r.score), 250, 128, 700, SANS);
    const sh = put(ctx, boxes, 'gkScore', String(r.score), lx, top + 22, ss, C.accent, 700, SANS, Math.round(ss * 1.12));
    put(ctx, boxes, 'gkFull', '满分 ' + fm + ' 分', lx, top + 22 + sh + 4, 24, C.ink3, 400, SANS, 32);
    let ry = top + 30;
    ry += put(ctx, boxes, 'gkWhere', r.examYear + ' 年 · ' + r.prov + ' · ' + r.track + ' · ' + (r.gender === 'm' ? '男' : '女'), rx, ry, 27, C.ink2, 400, SANS, 40);
    // 名次很靠前的（万分之几）写成两位小数，不然是「前 0.0%」
    const pos = r.pct < 0.001 ? (r.pct * 100).toFixed(2) + '%' : W.pct1(r.pct);
    ry += put(ctx, boxes, 'gkRank', '全省第 ' + Number(r.rank).toLocaleString('zh-CN') + ' 名 · 前 ' + pos + (r.firstScore != null ? '（第一年 ' + r.firstScore + ' 分）' : ''), rx, ry, 27, C.ink2, 400, SANS, 40);
    // 录取到哪儿：没填志愿的和落榜的分开写
    const pd = (r.decisions || []).find(d => d.id === 'path');
    let adm = '没有被录取';
    if (ug.school) adm = ug.school + (ug.major ? ' · ' + ug.major : '');
    else if (pd && pd.choice === '不读了，去工作') adm = '没有填志愿';
    else if (pd && pd.choice === '出国读本科') adm = pd.choice;
    for (const t of lines(ctx, adm, rw, 33, 700)) ry += put(ctx, boxes, 'gkAdmit', t, rx, ry, 33, C.ink, 700, SANS, 47);
    // 小标签：录取通知书上的注记、复读过、公费师范生、过去的世界……
    const chips = [];
    if (ug.note) chips.push(ug.note);
    for (const t of r.tags || []) if (/^(复读过|公费师范生|跨专业读研|退伍)/.test(t)) chips.push(t);
    if (r.pastYear) chips.push('按当年的录取率录取');
    let cx = lx, cy = Math.max(top + 22 + sh + 44, ry) + 14;
    ctx.font = '600 22px ' + SANS;
    for (const t of chips) {
      const w = Math.ceil(ctx.measureText(t).width) + 30;
      if (cx + w > x0 + cw - 36) { cx = lx; cy += 50; }
      ctx.fillStyle = C.paper; roundRect(ctx, cx, cy, w, 40, 20); ctx.fill();
      put(ctx, boxes, 'gkChip', t, cx + 15, cy + 8, 22, C.stamp, 600, SANS, 28);
      if (boxes) boxes.push({ name: 'gkChipBox', x: cx, y: cy, w, h: 40 });
      cx += w + 12;
    }
    return (chips.length ? cy + 40 : Math.max(top + 22 + sh + 44, ry)) + 34;
  }
  // 把一段人生画到画布上。H 是整张图的高度（第一遍不知道，传 0）；boxes 用来记每一块的位置。
  // 顺序：高考结果 → 重大抉择（每一张卡片上选了什么，后面是接着发生的事）→ 一生概述 → 几个数 → 年收入曲线
  function paint(ctx, r, url, qr, H, boxes) {
    const x0 = 88, cw = 1080 - x0 * 2, x1 = x0 + cw;
    ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    ctx.fillStyle = C.paper; ctx.fillRect(0, 0, 1080, H || 6000);
    ctx.fillStyle = C.card; roundRect(ctx, 36, 36, 1008, (H || 6072) - 72, 18); ctx.fill();
    ctx.strokeStyle = C.rule; ctx.lineWidth = 2; ctx.stroke();
    let y = 92;
    // 最上面：网站名和这是哪一年的高考
    const bw = brand(ctx, x0, y, 34);
    if (boxes) boxes.push({ name: 'brand', x: x0, y, w: Math.ceil(bw), h: 46 });
    const tag = r.examYear + ' 年高考' + (r.pastYear ? ' · 过去的世界' : '');
    ctx.font = '600 22px ' + SANS;
    const tw = ctx.measureText(tag).width, pw = tw + 36, ph = 44, ppx = x1 - pw;
    ctx.fillStyle = C.paper; roundRect(ctx, ppx, y - 4, pw, ph, 22); ctx.fill();
    ctx.strokeStyle = C.stamp; ctx.lineWidth = 2; ctx.stroke();
    put(ctx, boxes, 'tag', tag, ppx + 18, y + 4, 22, C.stamp, 600);
    y += 44 + 54;
    // 标题和一句话
    const title = r.name + ' 的这一生';
    const ts = fit(ctx, title, cw, 78, 700, SERIF);
    put(ctx, boxes, 'title', title, x0, y, ts, C.ink, 700, SERIF, 100);
    y += 104;
    const lead = r.yearStart + ' – ' + r.yearEnd + ' · ' + r.retireAge + ' 岁退休 · 最后住在 ' + (r.city || r.prov) + ' · ' + (r.gender === 'm' ? '男' : '女');
    y += put(ctx, boxes, 'lead', lead, x0, y, 28, C.ink2, 400, SANS, 42) + 30;
    ctx.fillStyle = C.rule; ctx.fillRect(x0, y, cw, 2);
    y += 44;
    // 高考结果
    y = gaokao(ctx, boxes, r, x0, y, cw);
    // 重大抉择（以前的报告没有记过卡片，退回「人生的几个节点」）
    const dec = Array.isArray(r.decisions) && r.decisions.length ? r.decisions : null;
    y += put(ctx, boxes, 'decTitle', dec ? '重大抉择' : '人生的几个节点', x0, y, 28, C.ink, 700, SANS, 40) + 20;
    const list = dec || milestones(r);
    list.forEach((d, i) => {
      if (i) { ctx.fillStyle = C.rule; ctx.fillRect(x0, y, cw, 2); y += 22; }
      if (d.gk) { ctx.fillStyle = C.accent; ctx.fillRect(x0 - 18, y + 4, 6, 60); }
      if (dec) {
        put(ctx, boxes, 'decAge', d.age + ' 岁', x0, y + 4, 26, C.stamp, 700, SANS, 36);
        put(ctx, boxes, 'decYear', String(d.year), x0, y + 40, 23, C.ink3, 400, SANS, 32);
      } else put(ctx, boxes, 'msTag', String(d.tag || d.age + '岁').split(' ')[0], x0, y + 6, 24, C.stamp, 700, SANS, 34);
      const mx = x0 + 150, mw = cw - 150;
      for (const t of lines(ctx, dec ? d.what + (d.choice ? '：' + d.choice : '') : d.text, mw, dec ? 28 : 26, dec ? 600 : 400, SANS, 2)) y += put(ctx, boxes, 'decHead', t, mx, y, dec ? 28 : 26, C.ink, dec ? 600 : 400, SANS, 42);
      if (dec && d.result) for (const t of lines(ctx, '→ ' + d.result, mw, 25, 400, SANS, 2)) y += put(ctx, boxes, 'decRes', t, mx, y, 25, C.ink2, 400, SANS, 38);
      y += 16;
    });
    y += 24;
    // 一生概述
    for (const t of lines(ctx, r.summary || '', cw, 27)) y += put(ctx, boxes, 'summary', t, x0, y, 27, C.ink2, 400, SANS, 40);
    y += 36;
    ctx.fillStyle = C.rule; ctx.fillRect(x0, y, cw, 2);
    y += 44;
    // 六个主要的数
    const pen = r.pension || {};
    const tiles = [
      ['最后的工作', r.jobTitle || '—', r.workYears ? '工作了 ' + r.workYears + ' 年' : ''],
      ['本人年收入峰值', W.wan(r.peakIncome || 0) + ' 元', r.peakIncome ? r.peakAge + ' 岁那年' : ''],
      ['预估月养老金', pen.monthly ? Math.round(pen.monthly).toLocaleString('zh-CN') + ' 元' : '—', pen.years ? '缴了 ' + pen.years + ' 年' : ''],
      ['家庭净资产', W.wan(r.netWorth || 0) + ' 元', (r.married ? '两个人的' : '自己的') + (r.house ? ' · 含房子' : '')],
      ['家庭', W.familyLabel(r), ''],
      ['平均幸福', Math.round(r.avgH || 0) + ' / 100', r.happiestAge ? '最幸福的一年 ' + r.happiestAge + ' 岁' : '']
    ];
    const gap = 16, tw2 = (cw - gap * 2) / 3, th = 146;
    tiles.forEach((t, i) => {
      const tx = x0 + (i % 3) * (tw2 + gap), ty = y + Math.floor(i / 3) * (th + gap);
      ctx.fillStyle = C.paper; roundRect(ctx, tx, ty, tw2, th, 12); ctx.fill();
      put(ctx, boxes, 'tileLabel' + i, t[0], tx + 24, ty + 20, 23, C.ink3, 400, SANS, 32);
      const s = fit(ctx, t[1], tw2 - 48, 40, 700, SANS);
      put(ctx, boxes, 'tileValue' + i, t[1], tx + 24, ty + 58, s, i === 2 || i === 3 ? C.accent : C.ink, 700, SANS, Math.round(s * 1.3));
      if (t[2]) put(ctx, boxes, 'tileSub' + i, cut(ctx, t[2], tw2 - 48), tx + 24, ty + 114, 22, C.ink3, 400, SANS, 28);
      if (boxes) boxes.push({ name: 'tile' + i, x: tx, y: ty, w: tw2, h: th });
    });
    y += th * 2 + gap + 44;
    // 年收入曲线
    y += put(ctx, boxes, 'chartTitle', '年收入（元）· 按年龄', x0, y, 22, C.ink3, 400, SANS, 30) + 14;
    chart(ctx, boxes, r, x0, y, cw, 224);
    if (boxes) boxes.push({ name: 'chart', x: x0, y, w: cw, h: 224 });
    y += 224 + 44;
    // 说明
    const notes = ['金额以 ' + r.dataYear + ' 年物价计。模拟依照公开统计，不是对任何人未来的预测。'];
    if (r.pastYear) notes.push(r.examYear + ' 年的高考按当年的录取率录取。');
    if (dec) notes.push('「重大抉择」是这个人在每张卡片上选的，箭头后面是紧接着发生的事。');
    ctx.font = '400 21px ' + SANS;
    for (const n0 of notes) for (const t of wrap(ctx, n0, cw)) y += put(ctx, boxes, 'note', t, x0, y, 21, C.ink3, 400, SANS, 32);
    y += 30;
    ctx.fillStyle = C.rule; ctx.fillRect(x0, y, cw, 2);
    y += 40;
    // 最下面：网站名称和二维码
    const QS = 236, textW = url && qr ? cw - QS - 40 : cw;
    const bw2 = brand(ctx, x0, y, 48);
    if (boxes) boxes.push({ name: 'footBrand', x: x0, y, w: Math.ceil(bw2), h: 64 });
    put(ctx, boxes, 'slogan', cut(ctx, SLOGAN, textW), x0, y + 72, 26, C.ink2, 400, SANS, 38);
    if (url) put(ctx, boxes, 'footUrl', cut(ctx, url, textW), x0, y + 116, 25, C.ink3, 400, SANS, 36);
    if (url && qr) {
      const n = qr.size, q = 4, cell = Math.floor(QS / (n + q * 2)), side = cell * (n + q * 2), qx = x1 - QS + Math.floor((QS - side) / 2), qy = y + Math.floor((QS - side) / 2);
      ctx.fillStyle = C.white; ctx.fillRect(qx, qy, side, side);
      ctx.fillStyle = '#111111';
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (qr.get(i, j)) ctx.fillRect(qx + (i + q) * cell, qy + (j + q) * cell, cell, cell);
      if (boxes) boxes.push({ name: 'qr', x: qx, y: qy, w: side, h: side, cell });
      put(ctx, boxes, 'qrCaption', '扫码进入', x1 - QS, y + QS + 12, 22, C.ink3, 400, SANS, 30);
    }
    y += qr ? QS + 52 : url ? 164 : 150;
    return y + 36;
  }
  // 把一段人生画成 1080 宽的图片（一个画布）
  W.shareCanvas = function (r, url) {
    const qr = url ? QR.encode(url) : null;
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 3200;
    const h = Math.ceil(paint(c.getContext('2d'), r, url, qr, 0));
    c.height = h;
    paint(c.getContext('2d'), r, url, qr, h);
    return c;
  };
  // 画的时候每一块的位置，核对版面用
  W.shareLayout = function (r, url) {
    const qr = url ? QR.encode(url) : null, c = document.createElement('canvas'), boxes = [];
    c.width = 1080; c.height = 3200;
    paint(c.getContext('2d'), r, url, qr, 0, boxes);
    return boxes;
  };

  // ---------- 二维码指向哪里 ----------
  // 指向这个网站自己的地址（部署时也可以用 W.SITE_URL 指定）。本机地址（localhost）别人打不开，不放进去。
  W.siteUrl = function () {
    if (W.SITE_URL) return String(W.SITE_URL);
    const h = location.hostname, local = !h || /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[?::1\]?)$/i.test(h);
    if (/^https?:$/.test(location.protocol) && !local) return location.origin + location.pathname.replace(/[^/]*$/, '');
    return '';
  };
  const say = msg => { if (W.flash) W.flash(msg); };

  // ---------- 分享的窗口 ----------
  W.openShare = function (r) {
    const old = document.getElementById('shareBox');
    if (old) old.remove();
    let url = W.siteUrl();
    const el = document.createElement('div');
    el.className = 'scrim share'; el.id = 'shareBox';
    el.innerHTML = '<div class="card share" role="dialog" aria-modal="true" aria-label="分享这一生">' +
      '<div class="kicker">分享</div><h2>把这一生做成一张图片</h2>' +
      '<p class="sub">图片最上面是高考结果，下面是这一生里的重大抉择（每张卡片上选了什么、接着发生了什么），再往后是这一生的几个数和年收入曲线，最下面是网站名称和进入网站的二维码。手机上长按图片、电脑上右键图片可以保存。</p>' +
      '<div class="share-view"><img id="shareImg" alt="这一生的人生结果图片"></div>' +
      '<p class="tiny" id="shareNote"></p>' +
      '<div class="card-tools">' +
      '<button type="button" class="tb accent" id="shareSave">保存图片</button>' +
      '<button type="button" class="tb" id="shareCopy">复制图片</button>' +
      '<button type="button" class="tb" id="shareNative">分享…</button>' +
      '<button type="button" class="tb" id="shareClose">关闭</button></div></div>';
    document.body.appendChild(el);
    const img = document.getElementById('shareImg'), note = document.getElementById('shareNote');
    const back = document.activeElement;
    const render = () => {
      const c = W.shareCanvas(r, url), has = !!(url && W.QR.encode(url));
      img.src = c.toDataURL('image/png');
      img.width = c.width; img.height = c.height;
      // 能放进二维码就不多说什么；放不进去的两种情形在图片下面写一句
      if (!url) note.textContent = '现在是从本机打开的，这个地址别人打不开，所以图片最下面只写了网站名称。';
      else if (!has) note.textContent = '这个网址太长，放不进二维码，图片最下面只写了网站名称和这个网址。';
      else note.textContent = '';
    };
    render();
    const onKey = ev => { if (ev.key === 'Escape') close(); };
    const close = () => {
      el.remove();
      document.removeEventListener('keydown', onKey);
      if (back && back.focus) back.focus();
    };
    el.addEventListener('click', ev => { if (ev.target === el) close(); });
    document.addEventListener('keydown', onKey);
    document.getElementById('shareClose').addEventListener('click', close);
    const blob = () => new Promise(resolve => W.shareCanvas(r, url).toBlob(resolve, 'image/png'));
    const file = b => new File([b], NAME + '-' + r.name + '-' + r.examYear + '.png', { type: 'image/png' });
    document.getElementById('shareSave').addEventListener('click', async () => {
      const b = await blob();
      if (!b) return say('图片没有生成成功');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = file(b).name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    });
    const copy = document.getElementById('shareCopy'), native = document.getElementById('shareNative');
    copy.hidden = !(window.isSecureContext && navigator.clipboard && window.ClipboardItem);
    native.hidden = !navigator.share;
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': await blob() })]); say('图片已复制'); }
      catch (e) { say('复制失败，请用「保存图片」'); }
    });
    native.addEventListener('click', async () => {
      const f = file(await blob());
      if (navigator.canShare && !navigator.canShare({ files: [f] })) return say('这个浏览器不能直接分享图片，请先保存图片');
      try { await navigator.share({ files: [f], title: NAME, text: r.name + ' 在「' + NAME + '」里的一生' }); }
      catch (e) { if (e && e.name !== 'AbortError') say('分享没有成功，请先保存图片'); }
    });
    document.getElementById('shareSave').focus();
    return el;
  };
})(window.D750);

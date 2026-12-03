window.D750 = window.D750 || {};
(function (W) {
  // ---------- 关系网 ----------
  // 以「你」为中心：上面一行是家人（父母在左，爱人、孩子在右），下面三格是高中同学、考出同一个分数的人和同省同分的人，
  // 都按收入从高到低排。每个人现在在哪儿、在做什么，取自各自那段人生走到此刻的那一行；点一个人，下面写他的近况。
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const KIND = { f: '家人', c: '高中同学', p: '同分的人', s: '同省同分' };
  // 同分的人在某个年龄时的状态
  W.peerStatus = function (pl, age) {
    const r = pl.report;
    if (r && age >= r.retireAge) return '已退休 · 曾是' + (r.jobTitle || '—');
    const row = pl.series.filter(x => x.age <= age).pop();
    if (!row) return '刚查到分数';
    if (row.phase === 'work') return (row.title || '工作') + (row.married ? ' · 已婚' : '') + (row.children ? ' · ' + row.children + ' 个孩子' : '');
    return { score: '刚查到分数', bachelor: '读本科', college: '读专科', master: '读研', prep: pl.flags.upgrade ? '备考专升本' : '考研', civil: '考编', army: '服兵役', phd: '读博', grass: '基层服务', abroad: '在国外读书', gap: '待业' }[row.phase] || row.phase;
  };
  // 一个人在某个岁数时那一段人生走到的那一行
  W.peerRow = function (pl, age) { const rows = (pl.series || []).filter(x => x.age <= age); return rows[rows.length - 1] || null; };
  W.peerIncome = (pl, age) => { const r = W.peerRow(pl, age); return r ? (r.income || 0) : -1; };
  // 他在哪儿：城市，城市不在城市表里时就写所在的省
  W.peerWhere = function (pl, age) { const r = W.peerRow(pl, age); return r ? (r.city || r.cityProv || '') : ''; };

  // 每个人一条：k 是哪一圈（f 家人、c 高中同学、p 同分的人、s 同省同分），rel 关系，name 名字，sub 名字下面的小字，line 近况，extra 补充
  W.networkNodes = function (L, S) {
    const f = L.family, nodes = [];
    const elder = L.flags.care ? '年纪大了，需要人照顾' : (L.flags.parentIll ? '住过院，还在老家' : '在老家');
    if (!L.flags.lostFather) nodes.push({ k: 'f', side: 'l', rel: '父亲', name: '父亲', sub: (L.age + 28) + ' 岁', line: elder });
    if (!L.flags.lostMother) nodes.push({ k: 'f', side: 'l', rel: '母亲', name: '母亲', sub: (L.age + 26) + ' 岁', line: elder });
    if (f.partner) {
      const sp = f.spouse;
      nodes.push({ k: 'f', side: 'r', rel: f.married ? '配偶' : '恋人', name: f.partner, sub: sp ? (L.age + sp.ageDiff) + ' 岁' : '', line: (sp ? W.spouseStatus(L) : '') || (f.married ? '两个人一起过日子' : '正在处对象') });
    }
    for (const k of (f.kids || [])) {
      const a = L.year - k.born;
      const stage = a <= 2 ? '牙牙学语' : a <= 5 ? '上幼儿园' : a <= 11 ? '上小学' : a <= 14 ? '上初中' : a <= 17 ? '上高中' : a === 18 ? '高三' : (k.college && a <= 22 ? '上大学' : '工作了');
      nodes.push({ k: 'f', side: 'r', rel: k.gender === 'f' ? '女儿' : '儿子', name: k.name, sub: a + ' 岁', line: stage });
    }
    const out = [];
    for (const pl of (S.classmates || [])) out.push({ pl, k: 'c', rel: '高中同学', extra: pl.cand.track.name + ' ' + pl.cand.score + ' 分' });
    for (const pl of (S.peers || [])) out.push({ pl, k: 'p', rel: '同分的人', extra: pl.cand.prov.name + ' · ' + pl.cand.track.name + ' ' + pl.cand.score + ' 分' });
    for (const pl of (S.same || [])) out.push({ pl, k: 's', rel: '同省同分', extra: (pl.edu && pl.edu.school ? pl.edu.school.name : '') + (pl.edu && pl.edu.major ? ' · ' + pl.edu.major.name : '') });
    out.sort((a, b) => W.peerIncome(b.pl, L.age) - W.peerIncome(a.pl, L.age) || (a.k < b.k ? -1 : a.k > b.k ? 1 : 0));
    for (const o of out) nodes.push({ k: o.k, rel: o.rel, name: o.pl.cand.name, sub: W.peerWhere(o.pl, L.age), line: W.peerStatus(o.pl, L.age), extra: o.extra, income: W.peerIncome(o.pl, L.age) });
    return nodes;
  };

  W.networkHtml = function (L, S) {
    const nodes = W.networkNodes(L, S), sel = S.netSel != null ? nodes[S.netSel] : null;
    const pill = (n, i) => '<button type="button" class="netnode ' + n.k + (sel === n ? ' on' : '') + '" data-n="' + i + '" aria-label="' + esc(n.name + '，' + n.rel) + '" aria-pressed="' + (sel === n) + '"><b>' + esc(n.name) + '</b>' + (n.k === 'f' && n.sub ? '<span>' + esc(n.sub) + '</span>' : '') + '</button>';
    const left = [], right = [];
    nodes.forEach((n, idx) => { if (n.k === 'f') (n.side === 'l' ? left : right).push(pill(n, idx)); });
    const fam = left.length || right.length
      ? '<div class="netfam"><div class="netfam-side l">' + left.join('') + '</div><div class="netme"><b>你</b><span>' + esc(String(L.city || L.cand.prov.name || '')) + '</span></div><div class="netfam-side r">' + right.join('') + '</div></div><div class="netstem"></div>'
      : '<div class="netfam solo"><div class="netme"><b>你</b><span>' + esc(String(L.city || L.cand.prov.name || '')) + '</span></div></div><div class="netstem"></div>';
    const groups = ['c', 'p', 's'].map(k => {
      const list = nodes.map((n, idx) => ({ n, idx })).filter(x => x.n.k === k).map(x => pill(x.n, x.idx));
      return '<div class="netgroup"><b><i class="l' + k + '"></i>' + KIND[k] + '</b><div class="netchips">' + (list.length ? list.join('') : '<span class="tiny">还在算他们的人生…</span>') + '</div></div>';
    }).join('');
    let detail = '';
    if (sel) {
      detail = '<p class="netdetail"><b>' + esc(sel.name) + '</b> · ' + esc(sel.rel) + (sel.extra ? '（' + esc(sel.extra) + '）' : '') + '<br>' + esc(sel.line);
      if (sel.k !== 'f') {
        if (sel.income > 0) detail += '<br><span class="tiny">年收入约 ' + (Math.round(sel.income / 1000) * 1000).toLocaleString('zh-CN') + ' 元' + (sel.sub ? ' · 在 ' + esc(sel.sub) : '') + '</span>';
        else if (sel.sub) detail += '<br><span class="tiny">在 ' + esc(sel.sub) + '</span>';
      }
      detail += '</p>';
    }
    // 外圈的人按收入从高到低排（头一个最有钱），格子的标题带着这一格的颜色
    return '<div class="kicker" style="margin-bottom:4px">关系网 · 此刻 · 点一个人看近况</div>' + fam + '<div class="netgroups">' + groups + '</div>' + detail;
  };
})(window.D750);

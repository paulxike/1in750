window.D750 = window.D750 || {};
(function (W) {
  const S = W.state;
  const $ = id => document.getElementById(id);
  const esc = W.esc, wan = W.wan;
  const STUDENT = ['bachelor', 'college', 'master'];

  function syncBar() {
    const b = document.querySelector('.bar'), t = document.querySelector('.top');
    const h = el => (el ? el.offsetHeight : 0) + 'px';
    const root = document.documentElement.style;
    root.setProperty('--barh', h(b));
    root.setProperty('--toph', h(t));
  }

  function eduLine(L) {
    const e = L.edu;
    if (e.level === 'highschool') return '高中';
    const st = e.gradYear ? '已毕业' : '在读';
    const sch = W.schoolLabel(e.school) || (W.TIER_NAME[e.tier] || '');
    if (e.level === 'master') return '硕士 · ' + (e.major ? e.major.name : '') + (e.majorFrom && e.majorFrom !== (e.major && e.major.name) ? '（本科' + e.majorFrom + '，跨考）' : '') + '（' + st + '）';
    if (e.level === 'phd') return '博士 · ' + (e.major ? e.major.name : '') + (e.majorFrom && e.majorFrom !== (e.major && e.major.name) ? '（本科' + e.majorFrom + '，跨考）' : '') + '（' + st + (e.phd ? '，' + e.phd.via : '') + '）';
    return sch + ' · ' + (e.major ? e.major.name : '') + '（' + st + '）';
  }
  // 学校那一栏：所在地、软科名次、标签
  function schoolLine(L) {
    const s = L.edu.school;
    if (!s) return '';
    const bits = [];
    if (s.prov && s.prov !== s.city) bits.push(s.prov);
    if (s.city) bits.push(s.city);
    // 过去的年份只写所在地：今天的排名和「985 / 211」这些说法那时还没有
    if (s.today) return bits.join(' · ');
    if (s.rk != null) bits.push('软科第 ' + s.rk + ' 名');
    if (s.provOf) bits.push(s.provOf + '办的学校');
    const rk = W.rankOf(L.cfg, s.name);
    if (rk && rk.the) bits.push('泰晤士' + W.theText(rk.the));
    if (s.tags && s.tags.length) bits.push(s.tags.join(' / '));
    return bits.join(' · ');
  }

  function kidStage(L, k) {
    const a = L.year - k.born;
    if (a <= 2) return '牙牙学语';
    if (a <= 5) return '上幼儿园';
    if (a <= 11) return '上小学';
    if (a <= 14) return '上初中';
    if (a <= 17) return '上高中';
    if (a === 18) return '高三';
    if (k.college == null) return a <= 22 ? '刚走出考场' : '开始工作';
    return k.college && a <= 22 ? '上大学' : '工作';
  }

  function familyHtml(L) {
    const f = L.family, rows = [];
    const sp = f.spouse;
    if (f.married) rows.push(['配偶', esc(f.partner) + ' · 结婚 ' + Math.max(1, L.year - f.marriedYear + 1) + ' 年' + (sp ? ' · ' + (W.spouseStage(sp, L.age + sp.ageDiff) ? '' : W.EDU_NAME[sp.eduLevel] + ' · ') + W.spouseStatus(L) : '')]);
    else if (f.partner) rows.push(['恋人', esc(f.partner) + ' · 在一起 ' + Math.max(1, L.year - (f.since || L.year) + 1) + ' 年' + (sp ? ' · ' + (L.age + sp.ageDiff) + ' 岁 · ' + (W.spouseStage(sp, L.age + sp.ageDiff) ? '' : W.EDU_NAME[sp.eduLevel] + ' · ') + W.spouseStatus(L) : '')]);
    if (sp) rows.push(['对方家里', (sp.urban ? '城镇' : '农村') + ' · 第 ' + sp.q + ' 分位 · ' + W.spouseKindName(L)]);
    else rows.push(['感情', L.flags.divorced ? '离过婚，现在一个人' : '单身']);
    const kids = f.kids || [];
    if (!kids.length) rows.push(['孩子', '还没有']);
    for (const k of kids) rows.push([(k.gender === 'f' ? '女儿 ' : '儿子 ') + k.name, (L.year - k.born) + ' 岁 · ' + kidStage(L, k)]);
    const pa = [];
    if (!L.flags.lostFather) pa.push('父亲 ' + (L.age + 28) + ' 岁');
    if (!L.flags.lostMother) pa.push('母亲 ' + (L.age + 26) + ' 岁');
    rows.push(['父母', pa.length ? pa.join(' · ') + (L.flags.parentIll ? '（有人住过院）' : '') : '都不在了']);
    rows.push(['住的地方', L.money.house ? esc(L.city) + ' · 自己的房子' : (STUDENT.indexOf(L.phase) >= 0 ? '住学校' : (L.phase === 'work' ? esc(L.city || '') + ' · 租房' : '家里'))]);
    return '<div class="kicker" style="margin-bottom:8px">家人与生活</div><dl class="kv">' + rows.map(r => '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>').join('') + '</dl>';
  }


  function classmatesHtml(L) {
    const list = S.classmates || [];
    if (!list.length) return '<div class="kicker">高中同班同学</div><p class="tiny">还在打听他们的近况。</p>';
    return '<div class="kicker">高中同班同学 · 近况</div><ul class="folks">' + list.map(pl =>
      '<li><b>' + esc(pl.cand.name) + '</b><span>' + esc(pl.cand.track.name) + ' ' + pl.cand.score + ' 分</span><em>' + esc(W.peerStatus(pl, L.age)) + '</em></li>').join('') +
      '</ul><p class="tiny">同一个县、同一所高中出来的六个人。同学群里偶尔会传来他们的消息。</p>';
  }

  // 同年龄段：在校看成绩，工作看薪资和资产
  function rankHtml(L) {
    const r = W.cohortRank(L);
    if (!r || r.pct == null) return '<div class="kicker">同年龄段</div><p class="tiny">暂时没有可以比较的数据。</p>';
    const top = r.pct < 0.001 ? '0.1%' : r.pct < 0.01 ? (r.pct * 100).toFixed(2) + '%' : (r.pct * 100).toFixed(1) + '%';
    let detail;
    if (r.mode === 'school') {
      detail = '按成绩：' + (L.edu.school && L.edu.school.line ? L.edu.school.name + '的录取位次在全省前 ' + W.pct1(r.intake) : '学校层次在全省前 ' + W.pct1(r.intake)) + '，你在学校里排前 ' + W.pct1(r.within) + '。';
    } else {
      const f = p => p == null ? '—' : Math.max(1, Math.round(p * 100)) + '%';
      detail = '按薪资和资产：年收入超过 ' + f(r.incomePct) + ' 的同龄人，净资产超过 ' + f(r.assetPct) + ' 的同龄人。' +
        (r.incomeMedian ? '同年龄的人年收入中位数约 ' + wan(r.incomeMedian) + ' 元，净资产中位数约 ' + wan(r.netMedian) + ' 元。' : '');
    }
    return '<div class="kicker">同年龄段 · 你排前 ' + top + '</div>' +
      '<div class="rankbar" role="img" aria-label="在同龄人里排前 ' + top + '"><i style="left:' + (100 - r.pct * 100).toFixed(1) + '%"></i></div>' +
      '<div class="tiny" style="display:flex;justify-content:space-between"><span>靠后</span><span>靠前</span></div>' +
      '<p class="tiny" style="margin:6px 0 0">' + esc(detail) + '</p>' +
      '<p class="tiny">参照：2025 年全国居民收入五等分分组、应届起薪、家庭净资产调查；各年龄的倍率是模型估计。</p>';
  }
  // 同省同分的人：同一个省、同科类、同分数，志愿填法和家境不同
  function sameHtml(L) {
    const list = S.same || [];
    if (!list.length) return '<div class="kicker">同省同分的人</div><p class="tiny">和你同省同分的人还在走他们的人生，算完会出现在这里。</p>';
    const row = (pl, me) => {
      const last = pl.series.filter(x => x.age <= L.age).pop();
      const inc = last && last.income > 0 ? '年收入 ' + wan(last.income) + ' 元' : '';
      const sch = W.schoolLabel(pl.edu.school) || (pl.edu.level === 'highschool' ? '高中毕业' : W.TIER_NAME[pl.edu.tier] || '');
      return '<li' + (me ? ' class="me"' : '') + '><b>' + esc(me ? '你' : pl.cand.name) + '</b><span>' + esc(sch) + (pl.edu.school && pl.edu.school.city ? ' · ' + esc(pl.edu.school.city) : '') + '</span><em>' + esc(W.peerStatus(pl, L.age)) + (inc ? ' · ' + inc : '') + '</em></li>';
    };
    return '<div class="kicker">同省同分的人 · 去了不同的学校</div><ul class="folks">' + row(L, true) + list.map(pl => row(pl, false)).join('') + '</ul>' +
      '<p class="tiny">和你' + (L.flags.repeats ? '第一年' : '') + '同一个省、同科类、同分数。志愿的填法和家境不同，后面的路也不同。</p>';
  }
  const FX_SHORT = [[/幸福/g, '福'], [/人际/g, '人'], [/知识/g, '知'], [/健康/g, '健'], [/体力/g, '体'], [/经验/g, '经'], [/技能/g, '技'], [/\s*([+−-])\s*/g, '$1'], [/\s*·\s*/g, '·']];
  function spendHtml(L) {
    const student = STUDENT.indexOf(L.phase) >= 0;
    const budget = student ? (L.flags.pocket || 0) : L.money.savings;
    return '<div class="kicker">花钱与行动 · ' + (student ? '这个学年还剩零花钱 ' + wan(budget) + ' 元' : '存款 ' + wan(budget) + ' 元') + '</div>' +
      '<p class="tiny" style="margin:2px 0 0">每样一年只能一次' + (student ? '' : ' · 没存款也能花') + '</p>' +
      '<div class="spend">' + W.SPEND.map(it => {
        const cost = W.spendCost(L, it), ok = W.canSpend(L, it);
        const fx = FX_SHORT.reduce((s, r) => s.replace(r[0], r[1]), it.hint);
        return '<button type="button" class="spend-btn' + (it.voluntary ? ' danger' : '') + '" data-spend="' + it.id + '"' + (ok ? '' : ' disabled') + ' title="' + esc(it.name + '：' + it.hint) + '"><b>' + esc(it.name) + '</b><span class="fx">' + esc(fx) + '</span><span class="cost">' + (cost ? wan(cost) + ' 元' : '') + '</span></button>';
      }).join('') + '</div>';
  }

  W.updateGame = function () {
    const L = S.life;
    if (!L || S.view !== 'game') return;
    const c = L.cand, st = L.st, flow = L.flags.flow;
    const ageEl = $('age');
    if (!ageEl) return;
    ageEl.textContent = L.age + '岁';
    $('stage').textContent = L.year + '年 · ' + c.name + ' · ' + S.stage;
    syncBar();
    const prev = S.cache.vals || {};
    const now = { he: st.he, h: st.h, k: st.k, s: st.s, inc: L.money.income || 0, net: W.netWorth(L) };
    // 数值一变就高亮 1.2 秒左右；期间界面可能刷新多次，所以按「上次变化的时间」判断
    const chg = k => {
      const t = S.cache.changedAt || (S.cache.changedAt = {});
      if (prev[k] != null && Math.abs(prev[k] - now[k]) >= (k === 'inc' || k === 'net' ? 1 : 0.5)) t[k] = performance.now();
      return (t[k] && performance.now() - t[k] < 1200) ? ' class="chg"' : '';
    };
    S.cache.vals = now;
    const student = STUDENT.indexOf(L.phase) >= 0;
    const strip = $('strip');
    if (strip) strip.innerHTML = '<span>健 <b' + chg('he') + '>' + Math.round(st.he) + '</b></span><span>福 <b' + chg('h') + '>' + Math.round(st.h) + '</b></span>' +
      '<span>知 <b' + chg('k') + '>' + Math.round(st.k) + '</b></span><span>人 <b' + chg('s') + '>' + Math.round(st.s) + '</b></span>' +
      '<span>' + (student ? '零花钱 ' + wan(L.flags.pocket || 0) : '年收入 <b' + chg('inc') + '>' + (L.money.income ? wan(L.money.income) : '—')) + (student ? '' : '</b>') + '</span>' +
      (student ? '' : '<span>家庭净资产 <b' + chg('net') + '>' + wan(W.netWorth(L)) + '</b></span>');

    $('idcard').innerHTML = '<div class="kicker" style="margin-bottom:8px">身份纪录 · ' + esc(c.prov.code) + '</div><dl class="kv">' +
      '<dt>姓名</dt><dd>' + esc(c.name) + ' · ' + (c.gender === 'm' ? '男' : '女') + '</dd>' +
      '<dt>高考</dt><dd>' + L.baseYear + ' 年 · ' + esc(c.prov.name) + ' · ' + esc(c.track.name) + ' ' + c.score + ' 分 · 第 ' + c.rank.toLocaleString('zh-CN') + ' 名</dd>' +
      '<dt>学历</dt><dd>' + esc(eduLine(L)) + '</dd>' +
      '<dt>当前职位</dt><dd>' + esc(W.jobLabel(L)) + '</dd>' +
      '<dt>特长</dt><dd>' + esc((W.TALENT_BY[L.cand.talent] || {}).name || '') + (L.flags.club && W.CLUBS[L.flags.club] ? ' · ' + esc(W.CLUBS[L.flags.club].name) : '') + '</dd>' +
      (L.flags.party ? '<dt>政治面貌</dt><dd>' + (L.flags.party >= 2 ? '中共党员' : '预备党员') + '</dd>' : '') +
      (schoolLine(L) ? '<dt>学校</dt><dd>' + esc(schoolLine(L)) + '</dd>' : '') +
      '<dt>居住地</dt><dd>' + esc(L.city || c.prov.name) + '</dd>' +
      '<dt>出身</dt><dd>第 ' + c.q + ' 分位 · ' + (c.urban ? '城镇' : '农村') + ' · ' + esc(c.hs) + '</dd></dl>';
    const habits = W.habitLine ? W.habitLine(L) : '';
    const topStats = $('topStats');
    if (topStats) {
      topStats.title = habits || '';
      topStats.innerHTML = '<span class="kicker">状态 <span>· 0–100</span></span>' + [['健康', 'he'], ['幸福', 'h'], ['知识', 'k'], ['人际', 's']].map(x =>
        '<span class="top-stat"><span>' + x[0] + '</span><b' + chg(x[1]) + '>' + Math.round(st[x[1]]) + '</b></span>').join('');
    }
    // 本人到手和配偶到手分开写；旧存档里没有分开记的，用原来的「家里到手」
    const fo = flow || {}, ownM = fo.own != null ? fo.own : fo.net, spM = fo.spouse || 0, perMonth = v => Math.round(v / 12).toLocaleString('zh-CN') + ' 元';
    $('money').innerHTML = '<div class="kicker" style="margin-bottom:8px">钱 · 以 ' + L.cfg.dataYear + ' 年物价计</div><dl class="kv">' +
      '<dt>年收入（本人）</dt><dd' + chg('inc') + '>' + (L.money.income ? wan(L.money.income) + ' 元' : '—') + '</dd>' +
      (student ? '<dt>零花钱</dt><dd>' + wan(L.flags.pocket || 0) + ' 元</dd>' : '') +
      (flow ? '<dt>每月到手</dt><dd>本人 ' + perMonth(ownM) + (spM ? '<br>配偶 ' + perMonth(spM) : '') + '<br><span class="tiny">扣完社保、个税和公积金</span></dd>' +
        '<dt>每月开销</dt><dd>' + perMonth(fo.out) + (fo.out > (fo.need || 0) * 1.05 ? '<br><span class="tiny">日子随收入过得好了一些</span>' : '') + '</dd>' : '') +
      (L.fund && L.fund.balance > 0 ? '<dt>公积金</dt><dd>' + wan(L.fund.balance) + ' 元' + (flow && flow.fund ? '<br><span class="tiny">单位和你每月各缴 ' + Math.round(flow.fund / 12).toLocaleString('zh-CN') + ' 元</span>' : '<br><span class="tiny">以前缴的，买房时能用</span>') + '</dd>' : '') +
      '<dt>家庭净资产</dt><dd' + chg('net') + '>' + wan(W.netWorth(L)) + ' 元' + (L.money.debt > 0 ? '（还有 ' + wan(L.money.debt) + ' 贷款）' : '') + '<br><span class="tiny">' + (L.family.married ? '两个人的积蓄加房子' : '自己的积蓄加房子') + '</span></dd></dl>';
    $('family').innerHTML = familyHtml(L);
    const net = $('network');
    if (net) {
      net.innerHTML = W.networkHtml(L, S);
      const pick = g => { const n = Number(g.getAttribute('data-n')); S.netSel = S.netSel === n ? null : n; W.updateGame(); };
      net.querySelectorAll('.netnode[data-n]').forEach(g => { g.addEventListener('click', () => pick(g)); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(g); } }); });
    }

    const noFocus = L.phase === 'army' || L.phase === 'grass';
    const list = W.isUndergrad(L) ? W.FOCUS_UNIV : W.isGrad(L) ? W.FOCUS_GRAD : W.FOCUS_WORK;
    if (noFocus) {
      $('focus').innerHTML = '<div class="kicker">今年的重心</div><p class="hint">' + (L.phase === 'army' ? '在部队，一切听号令，重心由不得你选。' : '在基层服务，活儿排得满满的，重心由不得你选。') + '</p>';
    } else {
      $('focus').innerHTML = '<div class="kicker">今年的重心 · 随时可改</div><div class="chips" style="margin-top:8px">' +
        list.map(f => '<button type="button" class="chip" data-focus="' + f.id + '" aria-pressed="' + (L.focus === f.id) + '">' + esc(f.name) + ' <small>' + esc(f.fx) + '</small></button>').join('') + '</div>' +
        (S.auto ? '<p class="tiny">自动抉择期间，重心也会自动选择。点一下小标签，之后就由你决定。</p>' : '');
      $('focus').querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => { L.focus = b.getAttribute('data-focus'); S.auto = false; W.journalEvent({ k: 'focus', id: L.focus }); W.updateGame(); }));
    }
    $('spend').innerHTML = spendHtml(L);
    $('spend').querySelectorAll('[data-spend]').forEach(b => b.addEventListener('click', () => {
      const it = W.SPEND.find(x => x.id === b.getAttribute('data-spend'));
      if (W.spend(L, it, { refresh: () => W.updateGame() })) { W.journalEvent({ k: 'spend', id: it.id }); W.updateGame(); }
    }));

    const n = L.log.length;
    if (S.cache.log !== n) {
      // 正在往下翻旧纪录时来了新纪事：把新增那几条的高度补回去，眼睛还停在原来那一行
      const lp = $('logpanel'), keep = lp && lp.scrollTop > 0 ? { st: lp.scrollTop, n: S.cache.log || n } : null;
      S.cache.log = n;
      $('log').innerHTML = L.log.slice(-160).reverse().map(x =>
        '<li><span class="a">' + esc(x.tag || x.age + '岁') + '</span>' + esc(x.text) + (x.mark ? '<span class="m' + (x.mark === '-' ? ' neg' : '') + '">' + x.mark + '</span>' : '') +
        (x.fact ? '<div class="fact">' + esc(x.fact.text) + (x.fact.source ? '（' + esc(x.fact.source) + '）' : '') + '</div>' : '') + '</li>').join('');
      if (keep) {
        const added = Array.from($('log').children).slice(0, Math.max(0, n - keep.n)).reduce((a, li) => a + li.offsetHeight, 0);
        lp.scrollTop = keep.st + added;
      }
      // 宽屏上纪录始终在视口里；手机上它在最上面，有新纪事时回到顶部
      if (window.innerWidth < 900) window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    $('peers').innerHTML = '<div class="kicker">同分的人 · 此刻，在同样的年纪</div><ul class="folks">' + S.peers.map(pl =>
      '<li><b>' + esc(pl.cand.name) + '</b><span>' + esc(pl.cand.prov.name) + ' · ' + esc(pl.cand.track.name) + ' ' + pl.cand.score + ' 分</span><em>' + esc(W.peerStatus(pl, L.age)) + '</em></li>').join('') +
      '</ul><p class="tiny">考出同一个分数、生源地不同的四个人。没有人选择过自己在哪里考试。</p>';
    $('classmates').innerHTML = classmatesHtml(L);
    $('same').innerHTML = sameHtml(L);
    $('rank').innerHTML = rankHtml(L);

    const mapKey = L.series.length + ':' + (L.city || '') + ':' + L.phase;
    if (S.cache.mapKey !== mapKey) {
      S.cache.mapKey = mapKey;
      const path = W.lifePath(L), map = path && path.length ? W.lifeMapSVG({ path, trips: W.tripList(L), tripRoute: W.tripRoute(L) }, 'gm' + mapKey.replace(/[^a-z0-9]/gi, ''), L.cfg, true) : null;
      $('gamemap').innerHTML = '<div class="kicker">去过的地方</div>' + (map ? '<div class="life-map">' + map.svg + '</div><p class="tiny">按人生顺序连线；小圈是出差或旅游去过的地方。</p>' : '<p class="tiny">走过更多地方以后，这里会画出你的轨迹。</p>');
    }

    const sn = L.series.length + ':' + (S.same || []).length, tab = S.chartTab || 'income';
    // 曲线分页切换，免得右栏被撑得很长
    if (S.cache.series !== sn || S.cache.chartTab !== tab) {
      S.cache.series = sn; S.cache.chartTab = tab;
      const s = L.series, H = 150;
      const sameSets = [{ points: s.filter(x => x.age <= L.age).map(x => ({ x: x.age, y: x.income > 0 ? x.income : null })) }].concat((S.same || []).map(pl => ({ cls: 'ln2', points: pl.series.filter(x => x.age <= L.age).map(x => ({ x: x.age, y: x.income > 0 ? x.income : null })) })));
      const charts = {
        income: '<p class="tiny">年收入（元）· 按年龄</p>' + W.lineChart([{ points: s.map(x => ({ x: x.age, y: x.income > 0 ? x.income : null })) }], { width: 320, height: H, min: 0, yFormat: W.axisMoney, label: '收入曲线' }),
        happy: '<p class="tiny">0–100 · 按年龄</p>' + W.lineChart([{ points: s.map(x => ({ x: x.age, y: x.h })) }, { points: s.map(x => ({ x: x.age, y: x.he })) }], { width: 320, height: H, min: 0, max: 100, label: '幸福与健康' }) + '<div class="legend"><i></i>幸福<i class="d"></i>健康</div>',
        net: '<p class="tiny">存款、投资和房子，减去贷款（元）</p>' + W.lineChart([{ points: s.map(x => ({ x: x.age, y: x.net })) }], { width: 320, height: H, yFormat: W.axisMoney, label: '净资产' }),
        same: '<p class="tiny">年收入（元）· 你和同省同分的人，按年龄</p>' + (S.same && S.same.length ? W.lineChart(sameSets, { width: 320, height: H, min: 0, yFormat: W.axisMoney, label: '同省同分的人的年收入' }) + '<div class="legend"><i></i>你<i class="d"></i>同省同分的人</div>' : '<p class="empty">同省同分的人还没算完。</p>')
      };
      $('charts').innerHTML = '<div class="kicker">曲线 · 按年龄</div><div class="tabs">' +
        [['income', '收入'], ['same', '同省同分'], ['happy', '幸福与健康'], ['net', '净资产']].map(x => '<button type="button" class="tab" data-chart="' + x[0] + '" aria-pressed="' + (x[0] === tab) + '">' + x[1] + '</button>').join('') +
        '</div>' + charts[tab];
      $('charts').querySelectorAll('[data-chart]').forEach(b => b.addEventListener('click', () => { S.chartTab = b.getAttribute('data-chart'); W.updateGame(); }));
    }
  };

  // 工具列上的「写下想法」：给今年留一句话
  W.writeNote = async function () {
    const L = S.life;
    if (!L || S.view !== 'game' || S.card) return;
    const wasPaused = S.paused;
    S.paused = true;
    const r = await W.askCard({ id: 'writenote', kicker: '写下想法', title: L.age + ' 岁，' + L.year + ' 年', meta: '', text: ['想到什么就写什么。会留在这段人生的纪录和退休报告里。'], note: '比如：这一年，我最想记住的是……', options: [{ id: 'save', label: '写下', hint: '留在纪录里' }, { id: 'cancel', label: '算了', hint: '什么也不留' }] });
    if (r === 'save' && S.lastNote) {
      (L.notes = L.notes || []).push({ age: L.age, year: L.year, q: '', text: S.lastNote });
      W.log(L, { refresh: () => W.updateGame() }, '你写下：「' + S.lastNote + '」', '+');
      W.journalEvent({ k: 'note', t: S.lastNote });
      W.updateGame();
    }
    S.lastNote = '';
    S.paused = wasPaused;
    S.lastT = performance.now();
  };
})(window.D750);

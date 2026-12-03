window.D750 = window.D750 || {};
(function (W) {
  const S = W.state;
  const $ = id => document.getElementById(id);
  const esc = W.esc, wan = W.wan, pct1 = W.pct1;
  try {
    const backup = localStorage.getItem('d750.achv-test-backup');
    if (backup !== null) {
      if (backup === '__NONE__') localStorage.removeItem('d750.achv');
      else localStorage.setItem('d750.achv', backup);
      localStorage.removeItem('d750.achv-test-backup');
    }
  } catch (e) { /* ignore */ }
  let cfg = null;
  // 在校阶段按月推进后，一年不再是固定格数，这三个档位按「走完一段约 8 / 12 / 16 分钟」重新标定
  const LEN = [{ ms: 3800, label: '约 8 分钟' }, { ms: 7000, label: '约 12 分钟' }, { ms: 10500, label: '约 16 分钟' }];
  // 以前存过的档位（在校按年推进时的 6 / 10 / 14 秒）换算成现在的档位
  const migrateLen = ms => ({ 6000: 3800, 10000: 7000, 14000: 10500 })[ms] || ms;

  async function loadData() {
    const out = {};
    // 投档线有 6 MB 多，占全部数据的近九成：先只加载其余的，到出分填志愿、查学校时再加载投档线（W.ensureLines）
    W.LAZY_LINES = true;
    // 先探一个文件：这个服务器上有没有 data/（只挂了网页文件的托管、或者直接双击打开时没有）。没有就直接用内置副本，不必每个文件都白请求一遍
    let hasData = false;
    try { hasData = (await fetch('data/' + W.CORE_FILES[0])).ok; } catch (e) { hasData = false; }
    if (hasData) await Promise.all(W.CORE_FILES.map(f => fetch('data/' + f).then(r => r.ok ? r.json() : null).catch(() => null).then(j => { if (j && typeof j === 'object') out[f] = j; })));
    // 读不到 data/ 时改用内置副本
    if (!Object.keys(out).length && !window.D750_DATA) {
      await new Promise(resolve => {
        const sc = document.createElement('script');
        sc.src = 'js/data-bundle.js';
        sc.onload = resolve;
        sc.onerror = resolve;
        document.head.appendChild(sc);
      });
    }
    if (!Object.keys(out).length && window.D750_DATA) {
      for (const k of Object.keys(window.D750_DATA)) if (k.charAt(0) !== '_') out[k] = window.D750_DATA[k];
      S.fromBundle = true;
      S.bundleDate = window.D750_DATA._generatedAt;
    }
    S.dataLoaded = Object.keys(out).length;
    S.linesLoaded = 0;
    cfg = W.buildConfig(out);
    W.cfgData = cfg;
    return cfg;
  }

  // 投档线：第一次要用的时候加载一次（服务器上按省取，直接双击打开时另加载一份内置的），来了以后并进配置
  let linesPromise = null;
  W.ensureLines = function () {
    if (S.linesLoaded >= W.LINE_FILES.length) return Promise.resolve(cfg.lines);
    if (linesPromise) return linesPromise;
    linesPromise = (async () => {
      const raw = cfg.raw;
      if (S.fromBundle) {
        if (!window.D750_LINES) await new Promise(resolve => { const sc = document.createElement('script'); sc.src = 'js/data-lines.js'; sc.onload = resolve; sc.onerror = resolve; document.head.appendChild(sc); });
        for (const k of Object.keys(window.D750_LINES || {})) if (k.charAt(0) !== '_') raw[k] = window.D750_LINES[k];
      } else {
        await Promise.all(W.LINE_FILES.map(f => fetch('data/' + f).then(r => r.ok ? r.json() : null).catch(() => null).then(j => { if (j && j.tracks) raw[f] = j; })));
      }
      W.buildLines(raw, cfg);
      S.linesLoaded = Object.keys(cfg.lines).length;
      S.linesDone = true;
      lineIdx = null;
      // 投档线没加载到：报告里要说明是按录取率估的
      if (!S.linesLoaded) cfg.used.lines = true; else delete cfg.used.lines;
      cfg.assumptionKeys = Object.keys(cfg.used);
      return cfg.lines;
    })();
    return linesPromise;
  };

  function flash(msg) {
    let el = $('flash');
    if (!el) { el = document.createElement('div'); el.id = 'flash'; el.className = 'flash'; document.body.appendChild(el); }
    el.textContent = msg;
    clearTimeout(el._t);
    el._t = setTimeout(() => el.remove(), 2200);
  }
  function store(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* ignore */ } }
  function load(key, d) { try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? d : v; } catch (e) { return d; } }
  W.flash = flash; W.store = store; W.load = load;
  // 往届纪录。钱的算法在 2026-11-26 改过（过去的年代按当年的实际工资和房价算，开销随收入走），那以前存的纪录数字对不上：
  // 第一次打开时把它们另存到一个键里（没有删），以后只显示新算法的
  function pastRecords() {
    let past = load('d750.past', []);
    if (!load('d750.pastMigrated', false)) {
      const keep = past.filter(r => r.model === 2);
      if (past.length !== keep.length) {
        const oldKey = 'd750.past-before-2026-11-26';
        store(oldKey, load(oldKey, []).concat(past.filter(r => r.model !== 2)));
        store('d750.past', keep);
      }
      store('d750.pastMigrated', true);
      past = keep;
    }
    return past;
  }

  // keepAdmit：同分的人是被录取了就去读的，不然他们复读了就不再同分
  const autoCtx = (opts, keepAdmit) => ({ opts: opts || {}, ask: async card => (keepAdmit && card.id === 'admit' ? 'ok' : W.autoChoice(card)), waitYear: async () => {}, waitFor: async () => {}, view() {}, stage() {}, refresh() {} });

  // 首页的高考数据汇总：都从已经核对过的数据文件里现算
  function homeFacts() {
    const raw = cfg.raw || {}, N = raw['gaokao/national.json'] || {}, H = raw['education/higher_edu.json'] || {}, P = cfg.prob || {};
    const yearsOf = o => Object.keys(o || {}).filter(y => o[y]).sort();
    const by = N.candidatesByYear || {}, years = yearsOf(by);
    const last = years[years.length - 1];
    const ugAdmitted = N.undergradAdmittedByYear || {}, ugYear = yearsOf(ugAdmitted).pop();
    // 750 分制的生源地：一分一段表里的考生中 600 分以上的比例；本科线、特控线的范围
    let cand = 0, c600 = 0;
    const ugLines = [], spLines = [];
    for (const p of cfg.provinces) {
      if ((p.fullMark || 750) !== 750) continue;
      for (const t of p.tracks || []) {
        const c = t.cutoffs || {};
        if (c.undergrad) ugLines.push([c.undergrad, p.name]);
        if (c.special) spLines.push([c.special, p.name]);
        if (!(t.scorePoints || []).length) continue;
        cand += t.candidates || 0;
        const r6 = t.scorePoints.filter(x => x[0] >= 600).pop();
        if (r6) c600 += r6[1];
      }
    }
    const range = a => a.length ? Math.min.apply(null, a.map(x => x[0])) + '～' + Math.max.apply(null, a.map(x => x[0])) : '';
    const same = (a, pick) => a.length ? a.filter(x => x[0] === pick.apply(null, a.map(y => y[0]))).map(x => x[1]).join('、') : '';
    const pg = H.postgrad || {}, pgBy = pg.applicantsByYear || {}, pgYears = yearsOf(pgBy);
    const pgLast = pgYears[pgYears.length - 1], pgPeak = pgYears.slice().sort((a, b) => pgBy[b] - pgBy[a])[0];
    const CS = (P.civil && P.civil.national && P.civil.national.byYear) || {}, csYears = yearsOf(CS), cs = CS[csYears[csYears.length - 1]] || null;
    return {
      candidates: by[last], lastYear: last, total: years.reduce((a, y) => a + by[y], 0), firstYear: years[0],
      ugRate: ugYear && by[ugYear] ? ugAdmitted[ugYear] / by[ugYear] : null, ugAdmitted: ugAdmitted[ugYear], ugYear, ugReg: by[ugYear],
      c985: P.c985National, c211: P.c211National,
      share600: cand ? c600 / cand : null, n600: c600,
      ugRange: range(ugLines), spRange: range(spLines), ugLow: same(ugLines, Math.min), ugHigh: same(ugLines, Math.max), spLow: same(spLines, Math.min), spHigh: same(spLines, Math.max),
      graduates: cfg.graduates, gradYear: yearsOf(H.graduates && H.graduates.byYear).pop(),
      pgLast: pgLast ? { year: pgLast, n: pgBy[pgLast], peakYear: pgPeak, peak: pgBy[pgPeak] } : null,
      civil: cs ? { year: csYears[csYears.length - 1], applicants: cs.applicants, hired: cs.hired } : null,
      salary: { year: (H.startingSalary || {}).year, bachelor: cfg.startSalary.bachelor, college: cfg.startSalary.college, real: !cfg.used['startSalary.bachelor'] && !cfg.used['startSalary.college'] }
    };
  }
  const wanTxt = n => n >= 1e8 ? (n / 1e8).toFixed(2).replace(/\.?0+$/, '') + ' 亿' : (n / 10000).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + ' 万';

  // ---------- 看看有没有你的学校 ----------
  // 档案（schools.json）只有几百所，投档线（lines）里有三千多所：两种都查，分开显示
  const ALL_PROV = ['北京', '天津', '河北', '山西', '内蒙古', '辽宁', '吉林', '黑龙江', '上海', '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南', '广东', '广西', '海南', '重庆', '四川', '贵州', '云南', '西藏', '陕西', '甘肃', '青海', '宁夏', '新疆'];
  const SCHOOL_TYPES = ['综合', '理工', '师范', '财经', '政法', '医药', '中医药', '农业', '林业', '民族', '语言', '体育', '艺术', '其它'];
  const normSch = s => String(s || '').replace(/[（]/g, '(').replace(/[）]/g, ')').replace(/\s+/g, '').trim().toLowerCase();
  const sigName = t => (cfg.tagDefs[t] || {}).name || t;
  const lineTxt = r => (r.y ? r.y + ' 年' : '') + '最低 ' + (r.s ? r.s + ' 分，' : '') + '全省第 ' + r.r.toLocaleString('zh-CN') + ' 名' + (r.est ? '（位次是估算的）' : '');
  let lineIdx = null, rankIdx = null, schSel = '', schShown = '';
  // 只在国际排名名单里、档案和投档线都没有的学校
  function rankIndex() {
    if (rankIdx) return rankIdx;
    rankIdx = new Map();
    const R = cfg.rank;
    if (!R) return rankIdx;
    const keyOf = s => String(s).replace(/[（]/g, '(').replace(/[）]/g, ')');
    const add = n => { if (n && !cfg.schoolByName[keyOf(n)] && !lineIndex().has(keyOf(n)) && ![...rankIdx.keys()].some(k => keyOf(k) === keyOf(n))) rankIdx.set(n, { name: n }); };
    for (const r of R.the.list) add(r[0]);
    for (const r of R.usnews.list) add(r[0]);
    for (const r of R.esi.list) add(r[1]);
    for (const k of Object.keys(R.alias || {})) add(R.alias[k]);
    return rankIdx;
  }
  // 每所学校在哪些省有本科、专科投档线
  function lineIndex() {
    if (lineIdx) return lineIdx;
    lineIdx = new Map();
    for (const pn of Object.keys(cfg.lines)) for (const tid of Object.keys(cfg.lines[pn].tracks)) {
      const t = cfg.lines[pn].tracks[tid];
      for (const cls of ['benke', 'zhuanke']) for (const r of t[cls]) {
        let o = lineIdx.get(r.n);
        if (!o) lineIdx.set(r.n, o = { name: r.n, benke: new Set(), zhuanke: new Set() });
        o[cls].add(pn);
      }
    }
    return lineIdx;
  }
  function schoolSearch(q) {
    const rank = n => { const k = normSch(n); return k === q ? 0 : k.startsWith(q) ? 1 : 2; };
    const profiles = cfg.schools.filter(s => normSch(s.name).includes(q));
    profiles.sort((a, b) => rank(a.name) - rank(b.name) || (a.rk || 9999) - (b.rk || 9999));
    const only = [];
    for (const o of lineIndex().values()) if (!cfg.schoolByName[o.name] && normSch(o.name).includes(q)) only.push(o);
    only.sort((a, b) => rank(a.name) - rank(b.name) || b.benke.size - a.benke.size);
    const ro = [];
    for (const o of rankIndex().values()) if (normSch(o.name).includes(q)) ro.push(o);
    ro.sort((a, b) => rank(a.name) - rank(b.name));
    return profiles.concat(only, ro).slice(0, 12);
  }
  // 「补充学校」交给自己的服务器（本地运行时）或者网站的接口（线上）；直接双击打开时没有地方交，入口就不出来
  const canSuggest = () => location.protocol !== 'file:';
  function schoolSearchPanel() {
    return '<section class="panel"><h2 style="margin-top:0">看看有没有你的学校</h2>' +
      '<p class="tiny">档案里有 ' + cfg.schools.length + ' 所学校（软科名次、保研率、特色社团），' + (S.linesLoaded ? '投档线里有 ' + lineIndex().size + ' 所，' : '输的时候才加载各校的投档线，') + '国际排名名单里还有 ' + rankIndex().size + ' 所只有排名数据的。' + (canSuggest() ? '搜不到的可以补充。' : '') + '</p>' +
      '<div class="search"><input id="schoolQ" type="search" placeholder="输入学校名称，比如：华中科技大学" autocomplete="off" aria-label="学校名称"><button type="button" class="btn sm" id="schoolGo">查一查</button></div>' +
      '<p class="tiny" id="suggPending" style="margin:6px 0 0"></p><div id="schoolRes"></div></section>';
  }
  function bindSchoolSearch() {
    const q = $('schoolQ'), box = $('schoolRes');
    if (!q || !box) return;
    let timer = 0;
    q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(renderSchoolRes, 180); });
    q.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); clearTimeout(timer); renderSchoolRes(); } });
    $('schoolGo').addEventListener('click', renderSchoolRes);
    box.addEventListener('click', ev => {
      const b = ev.target.closest('[data-sch]');
      if (b) { schSel = b.getAttribute('data-sch'); renderSchoolRes(); return; }
      const s = ev.target.closest('[data-sugg]');
      if (s) showSuggestForm(suggPrefill(s.getAttribute('data-sugg')));
    });
    box.addEventListener('change', ev => {
      if (ev.target.id === 'schProv') { S.schProv = ev.target.value; schSel = schShown; renderSchoolRes(); }
    });
    loadSuggestions();
  }
  function suggPrefill(name) {
    const guess = cfg.cityGuess[name], city = guess ? '' : (cfg.cityOfSchool[name] || '');
    return { name, city, prov: (guess && cfg.cityProv[guess]) || (city && cfg.cityProv[city]) || '' };
  }
  function renderSchoolRes() {
    const box = $('schoolRes'), q = $('schoolQ');
    if (!box || !q) return;
    const k = normSch(q.value), known = cfg.schoolByName;
    schShown = '';
    if (k.length < 2) { box.innerHTML = '<p class="tiny" style="margin:8px 0 0">输入两个以上的字开始查。</p>'; return; }
    // 只在投档线里的三千多所学校要等投档线到了才查得到
    if (!S.linesDone) {
      box.innerHTML = '<p class="tiny" style="margin:8px 0 0">正在加载各校的投档线…</p>';
      W.ensureLines().then(renderSchoolRes);
      return;
    }
    const all = schoolSearch(k);
    if (!all.length) {
      box.innerHTML = '<div class="schcard"><b>没有找到「' + esc(q.value.trim()) + '」</b>' +
        '<p class="hint">' + cfg.schools.length + ' 所学校的档案、' + lineIndex().size + ' 所有投档线的学校和 ' + rankIndex().size + ' 所只有排名数据的学校里，都没有这个名字。可以换个写法再试（比如去掉「校区」）。' + (canSuggest() ? '知道这所学校的情况的话，也可以告诉我们。' : '') + '</p>' +
        (canSuggest() && S.suggPending && S.suggPending.has(k) ? '<p class="notice">这所学校已经有人补充过，核对以后就会出现在这里。</p>' : '') +
        (canSuggest() ? '<button type="button" class="btn sm" data-sugg="' + esc(q.value.trim()) + '">补充这所学校</button>' : '') + '</div>';
      return;
    }
    const sel = all.find(x => x.name === schSel) || all[0];
    schSel = ''; schShown = sel.name;
    box.innerHTML = (all.length > 1 ? '<div class="schlist">' + all.map(x => '<button type="button" class="schitem' + (x === sel ? ' on' : '') + '" data-sch="' + esc(x.name) + '">' + esc(x.name) + '<small>' + (known[x.name] ? '有档案' : lineIndex().has(x.name) ? '只有投档线' : '只有排名') + '</small></button>').join('') + '</div>' : '') +
      (known[sel.name] ? profileHtml(sel.name) : lineIndex().has(sel.name) ? lineOnlyHtml(sel.name) : rankOnlyHtml(sel.name));
  }
  const defaultProv = () => S.schProv || (S.own && S.own.prov) || (S.custom && S.custom.prov) || '';
  function linesSelect() {
    const cur = defaultProv(), loaded = Object.keys(cfg.lines).length > 0, provs = loaded ? Object.keys(cfg.lines) : cfg.provinces.map(p => p.name), sel = loaded && !cfg.lines[cur] ? '' : cur;
    return '<select id="schProv" aria-label="生源地"><option value="">选生源地</option>' + provs.map(p => '<option' + (p === sel ? ' selected' : '') + '>' + esc(p) + '</option>').join('') + '</select>';
  }
  // 这所学校在所选生源地的投档线；没选生源地就提示先选
  function lineFor(name) {
    const f = cfg.lines[defaultProv()];
    if (!Object.keys(cfg.lines).length) return '<span class="tiny">投档线还在加载。</span>';
    if (!f) return '<span class="tiny">选一个生源地，看它在你省的投档线。</span>';
    const out = [];
    for (const tid of Object.keys(f.tracks)) {
      const t = f.tracks[tid], b = t.benke.find(x => x.n === name), z = t.zhuanke.find(x => x.n === name);
      if (b) out.push((t.category || tid) + '本科批：' + lineTxt(b));
      if (z) out.push((t.category || tid) + '专科批：' + lineTxt(z));
    }
    return out.length ? out.map(esc).join('<br>') : '<span class="tiny">这个生源地没有它的投档线。</span>';
  }
  function profileHtml(name) {
    const s = cfg.schoolByName[name], o = lineIndex().get(name), tags = s.tags || [], has = !!(o && (o.benke.size || o.zhuanke.size));
    const lv = o && o.benke.size ? '本科' : o && o.zhuanke.size ? '高职专科' : s.level === 'zhuanke' ? '高职专科' : '';
    // 省份是学校实际所在的省；办在外省的（西藏民族大学在咸阳、河北工业大学在天津）注明是谁办的
    const where = [s.prov && s.prov !== s.city ? s.prov : '', s.city].filter(Boolean).join(' · ') + (s.type ? ' · ' + s.type + '类' : '') + (s.provOf ? '（' + s.provOf + '办的学校）' : '');
    const top = tags.concat([s.nature, lv].filter(Boolean)).join(' · ');
    const sig = (s.sig || []).map(t => (s.teams && s.teams[t]) || sigName(t));
    const rows = [];
    if (top) rows.push(['层次', esc(top)]);
    rows.push(['软科名次', s.rk != null ? esc((cfg.schoolMeta ? cfg.schoolMeta.rankingYear : 2026) + ' 年总榜第 ' + s.rk + ' 名' + (s.sub ? '（' + s.sub + '）' : '')) : '不在软科总榜里']);
    if (s.by != null) rows.push(['保研率', '约 ' + pct1(s.by)]);
    for (const r of rankRows(name)) rows.push(r);
    if (sig.length) rows.push(['招牌', esc(sig.join('、'))]);
    if (s.clubs) rows.push(['社团与传统', esc(s.clubs)]);
    if (s.campus) rows.push(['校园', esc(s.campus)]);
    rows.push(['投档线', (has ? esc((o.benke.size ? '本科批 ' + o.benke.size + ' 个省' : '') + (o.benke.size && o.zhuanke.size ? '；' : '') + (o.zhuanke.size ? '专科批 ' + o.zhuanke.size + ' 个省' : '') + '。') : '') + linesSelect() + '<span class="linetext">' + lineFor(name) + '</span>']);
    return '<div class="schcard"><b>' + esc(name) + '</b><span>' + esc(where) + '</span>' +
      '<dl class="kv">' + rows.map(r => '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>').join('') + '</dl>' +
      (s.src === 'user' ? '<p class="tiny">这份资料是网友补充的，' + esc(s.added || '') + ' 核对通过。</p>' : '') +
      '<p class="tiny">' + (has ? '模拟里录取到这里以后，按它的保研率、招牌社团和所在城市往下走。' : '还没有它的投档线，模拟里暂时录取不到。') + '</p></div>';
  }
  function lineOnlyHtml(name) {
    const o = lineIndex().get(name), city = cfg.cityOfSchool[name], guess = cfg.cityGuess[name];
    const pv = guess ? cfg.cityProv[guess] : cfg.cityProv[city];
    const where = guess ? (pv || '') + '（具体城市待核实）' : (pv && pv !== city ? pv + ' · ' : '') + (city || '城市待核实');
    const cnt = (o.benke.size ? '本科批 ' + o.benke.size + ' 个省' : '') + (o.benke.size && o.zhuanke.size ? '；' : '') + (o.zhuanke.size ? '专科批 ' + o.zhuanke.size + ' 个省' : '');
    const rk = rankRows(name);
    return '<div class="schcard"><b>' + esc(name) + '</b><span>' + esc(where) + '</span>' +
      '<dl class="kv"><dt>投档线</dt><dd>' + esc(cnt) + '。' + linesSelect() + '<span class="linetext">' + lineFor(name) + '</span></dd>' + rk.map(r => '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>').join('') + '</dl>' +
      '<p class="hint">这里有它的投档线，模拟里能录取到；还没有详细的档案（软科名次、保研率、特色社团）。' + (canSuggest() ? '<button type="button" class="btn sm ghost" data-sugg="' + esc(name) + '">补充它的档案</button>' : '') + '</p></div>';
  }
  // 只在国际排名名单里的学校：只有排名和学科数据，邀请补充档案和投档线
  function rankOnlyHtml(name) {
    const rk = rankRows(name);
    return '<div class="schcard"><b>' + esc(name) + '</b><span>只有国际排名的数据</span>' +
      (rk.length ? '<dl class="kv">' + rk.map(r => '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>').join('') + '</dl>' : '') +
      '<p class="hint">这里只有它的国际排名和学科数据，还没有档案，也没有投档线。' + (canSuggest() ? '<button type="button" class="btn sm ghost" data-sugg="' + esc(name) + '">补充这所学校</button>' : '') + '</p></div>';
  }
  const fld = (label, inner) => '<label class="fld">' + label + ' ' + inner + '</label>';
  // 三项国际排名在卡片上的两行：世界排名（泰晤士、U.S. News）和 ESI 学科；没有上榜的不出这一行
  function rankRows(name) {
    const rk = W.rankOf(cfg, name), R = cfg.rank;
    if (!rk) return [];
    const rows = [];
    const world = [];
    // 名单上有的标出版年份；用户补充的标明是补充的
    if (rk.the) world.push('泰晤士' + W.theText(rk.the) + (rk.the.user ? '（网友补充）' : '（' + esc(String(R.the.edition).replace(/世界大学排名\s*/, '')) + '）'));
    if (rk.us) world.push('U.S. News ' + W.usText(rk.us) + (rk.us.user ? '（网友补充）' : '（' + esc(R.usnews.edition.replace(/.*）/, '').replace(/-/g, '–')) + '）'));
    if (world.length) rows.push(['世界排名', esc(world.join('；'))]);
    if (rk.esi) {
      const period = String(R.esi.period).replace(/^(\d{4})-(\d{2})$/, '$1 年 $2 月');
      rows.push(['ESI 学科', rk.esi.user ? esc('科睿唯安 ESI：' + rk.esi.f1 + ' 个学科进入全球前 1%（网友补充）')
        : esc('科睿唯安 ESI（' + period + '）：' + W.esiText(rk.esi) + '。' + (rk.esi.top && rk.esi.top.length ? '前万分之一的学科：' + rk.esi.top.join('、') + '。' : ''))]);
    }
    return rows;
  }
  const trackOptions = pn => { const f = cfg.lines[pn]; return f ? Object.keys(f.tracks).map(tid => '<option value="' + tid + '">' + esc(f.tracks[tid].category || tid) + '</option>').join('') : ''; };
  function lineRowHtml(pn) {
    return '<div class="line-row"><select class="lprov" aria-label="省份">' + Object.keys(cfg.lines).map(p => '<option' + (p === pn ? ' selected' : '') + '>' + esc(p) + '</option>').join('') + '</select>' +
      '<select class="ltrack" aria-label="科类">' + trackOptions(pn) + '</select>' +
      '<select class="lcls" aria-label="批次"><option value="benke">本科批</option><option value="zhuanke">专科批</option></select>' +
      '<input class="lyear" type="number" min="2020" max="' + cfg.dataYear + '" placeholder="年份" aria-label="年份"><input class="lscore" type="number" min="0" placeholder="最低分" aria-label="最低分"><input class="lrank" type="number" min="1" placeholder="最低位次" aria-label="最低位次"></div>';
  }
  // 搜不到（或只有投档线）时：把知道的情况填成一个表单，交给服务器存起来等核对
  function showSuggestForm(pre) {
    if (!canSuggest()) return;
    const box = $('schoolRes'), own = defaultProv(), year = cfg.schoolMeta ? cfg.schoolMeta.rankingYear : 2026;
    box.innerHTML = '<form id="suggForm" class="sugg" novalidate><div class="kicker">补充一所学校</div>' +
      '<p class="tiny">带 * 的必填，其余知道多少填多少。提交以后先核对，通过以后这所学校就能查到、也能录取到。</p>' +
      '<div class="rows">' +
      fld('* 学校名称', '<input name="name" id="suggName" type="text" required maxlength="40" placeholder="写全称" value="' + esc(pre.name || '') + '">') +
      fld('* 所在省份', '<select name="prov" id="suggProv"><option value="">请选择</option>' + ALL_PROV.map(p => '<option' + (p === pre.prov ? ' selected' : '') + '>' + p + '</option>').join('') + '</select>') +
      fld('* 所在城市', '<input name="city" type="text" required maxlength="20" list="suggCities" placeholder="比如：武汉" value="' + esc(pre.city || '') + '"><datalist id="suggCities"></datalist>') +
      fld('* 办学层次', '<select name="level"><option value="benke">本科</option><option value="zhuanke">高职专科</option></select>') +
      fld('* 办学性质', '<select name="nature"><option>公办</option><option>民办</option><option>中外合作办学</option></select>') +
      fld('* 学校类型', '<select name="type">' + SCHOOL_TYPES.map(t => '<option>' + t + '</option>').join('') + '</select>') +
      fld('* 信息出处', '<input name="source" type="text" required maxlength="120" placeholder="比如：学校官网 2025 年招生简章；省考试院的投档线表">') +
      '</div>' +
      '<details class="suggmore" id="suggMore"><summary>还有更多（都选填）：名次、标签、特色活动、校园、投档线</summary>' +
      '<div class="rows">' +
      fld('软科名次', '<input name="rk" type="number" min="1" max="1000" step="1" placeholder="比如 128"><span class="tiny">' + year + ' 年总榜的名次</span>') +
      fld('保研率', '<input name="by" type="number" min="0" max="80" step="0.1" placeholder="比如 12.5"><span class="tiny">百分数</span>') +
      '</div>' +
      '<div class="rows">' +
      fld('泰晤士世界排名', '<input name="rkThe" type="text" maxlength="12" placeholder="比如 351–375 或 1501+"><span class="tiny">具体名次或区间</span>') +
      fld('U.S. News 全球排名', '<input name="rkUsnews" type="number" min="1" max="3000" step="1" placeholder="比如 511"><span class="tiny">名</span>') +
      fld('ESI 前 1% 学科数', '<input name="esi1" type="number" min="0" max="22" step="1" placeholder="0～22"><span class="tiny">科睿唯安 ESI，进入全球前 1% 的学科</span>') +
      '</div>' +
      '<div class="fldbox"><span>标签</span>' + ['985', '211', '双一流'].map(t => '<label class="chk"><input type="checkbox" name="tag" value="' + t + '">' + t + '</label>').join('') + '</div>' +
      '<div class="fldbox"><span>学校特色活动</span>' + Object.keys(cfg.tagDefs).map(t => '<label class="chk"><input type="checkbox" name="sig" value="' + t + '">' + esc(cfg.tagDefs[t].name) + '</label>').join('') + '<div id="teamNames"></div>' +
      '<input name="clubs" type="text" maxlength="120" placeholder="别的社团或传统，比如：龙舟队、航模协会" aria-label="别的社团或传统"></div>' +
      fld('校园里最有名的一景', '<input name="campus" type="text" maxlength="60" placeholder="比如：三月的樱花季，老斋舍前人山人海">') +
      '<div class="fldbox"><span>投档线</span><span class="tiny">知道哪一年、哪个省的，就填哪条；分数可以留空，位次要有。有了投档线，模拟里才录取得到这所学校</span><div id="lineRows">' + lineRowHtml(cfg.lines[own] ? own : Object.keys(cfg.lines)[0]) + '</div><button type="button" class="btn sm ghost" id="addLine">再加一条</button></div>' +
      fld('备注', '<textarea name="note" rows="2" maxlength="500" placeholder="想补充说明的话"></textarea>') +
      '</details>' +
      '<p class="notice" id="suggErr" role="alert" hidden></p>' +
      '<div class="rows" style="margin-top:12px"><button class="btn" type="submit">提交</button><button class="btn ghost" type="button" id="suggCancel">取消</button></div></form>';
    fillSuggCities();
    const f = $('suggForm');
    $('suggProv').addEventListener('change', fillSuggCities);
    $('addLine').addEventListener('click', () => { if (f.querySelectorAll('.line-row').length < 6) $('lineRows').insertAdjacentHTML('beforeend', lineRowHtml($('suggProv').value || Object.keys(cfg.lines)[0])); });
    $('suggCancel').addEventListener('click', renderSchoolRes);
    f.addEventListener('change', ev => {
      if (ev.target.name === 'sig') renderTeamNames();
      if (ev.target.classList.contains('lprov')) ev.target.nextElementSibling.innerHTML = trackOptions(ev.target.value);
    });
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      const err = $('suggErr'), show = m => { err.textContent = m || ''; err.hidden = !m; if (m) { if (/软科|保研|投档线|泰晤士|U\.S\. News|ESI/.test(m)) $('suggMore').open = true; err.scrollIntoView({ block: 'nearest' }); } };
      const doc = readSuggForm(f), bad = checkSugg(doc);
      if (bad) return show(bad);
      const btn = f.querySelector('[type="submit"]');
      btn.disabled = true;
      const r = await saveSuggestion(doc);
      btn.disabled = false;
      if (!r.ok) return show(r.error || '没有保存成功，请再试一次。');
      showSaved(doc, r);
    });
    renderTeamNames();
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  // 城市栏的候选：档案里这个省有过的城市
  function fillSuggCities() {
    const pn = $('suggProv').value, list = $('suggCities');
    if (!list) return;
    list.innerHTML = Object.keys(cfg.cityProv).filter(c => cfg.cityProv[c] === pn).sort().map(c => '<option value="' + esc(c) + '">').join('');
  }
  // 勾了比赛类的特色，才有「队伍在这所学校叫什么」
  function renderTeamNames() {
    const f = $('suggForm'), box = $('teamNames');
    if (!f || !box) return;
    const vals = {};
    box.querySelectorAll('[data-team]').forEach(i => { vals[i.getAttribute('data-team')] = i.value; });
    box.innerHTML = [...f.querySelectorAll('input[name="sig"]:checked')].map(x => x.value).filter(t => (cfg.tagDefs[t] || {}).kind === 'compete').map(t =>
      '<input type="text" class="teamname" data-team="' + t + '" maxlength="40" placeholder="' + esc(sigName(t) + '在这所学校叫什么（选填）') + '" value="' + esc(vals[t] || '') + '" aria-label="' + esc(sigName(t) + '的队伍名') + '">').join('');
  }
  function readSuggForm(f) {
    const v = n => { const el = f.elements[n]; return el ? el.value.trim() : ''; };
    const num = n => { const x = v(n); return x === '' ? null : Number(x); };
    const sig = [...f.querySelectorAll('input[name="sig"]:checked')].map(x => x.value), teams = {};
    f.querySelectorAll('[data-team]').forEach(i => { const t = i.getAttribute('data-team'); if (i.value.trim() && sig.indexOf(t) >= 0) teams[t] = i.value.trim(); });
    const lines = [...f.querySelectorAll('.line-row')].map(r => {
      const g = c => r.querySelector(c).value.trim();
      return { prov: g('.lprov'), track: g('.ltrack'), cls: g('.lcls'), year: g('.lyear') === '' ? null : Number(g('.lyear')), score: g('.lscore') === '' ? null : Number(g('.lscore')), rank: g('.lrank') === '' ? null : Number(g('.lrank')) };
    }).filter(l => l.year != null || l.score != null || l.rank != null);
    return { schema: '750/school-suggestion/1', name: v('name'), prov: v('prov'), city: v('city').replace(/市$/, ''), level: v('level'), nature: v('nature'), type: v('type'),
      tags: [...f.querySelectorAll('input[name="tag"]:checked')].map(x => x.value), rk: num('rk'), by: num('by'), sig, teams, clubs: v('clubs'), campus: v('campus'), lines,
      rkThe: v('rkThe'), rkUsnews: num('rkUsnews'), esi1: num('esi1'),
      source: v('source'), note: v('note'), dataVersion: { schools: cfg.schools.length, generated: cfg.schoolMeta ? cfg.schoolMeta.generated : '' } };
  }
  function checkSugg(d) {
    if (normSch(d.name).length < 2) return '学校名称至少两个字。';
    const known = S.cache.schoolNorm || (S.cache.schoolNorm = Object.fromEntries(cfg.schools.map(s => [normSch(s.name), s.name])));
    if (known[normSch(d.name)]) return '「' + known[normSch(d.name)] + '」已经有档案了，不用补充。';
    if (!d.prov) return '请选所在省份。';
    if (d.city.length < 2) return '请填所在城市。';
    if (d.rk != null && !(d.rk >= 1 && d.rk <= 1000)) return '软科名次应在 1 到 1000 之间。';
    if (d.by != null && !(d.by >= 0 && d.by <= 80)) return '保研率应在 0 到 80 之间。';
    if (d.rkThe && !/^\d{1,4}(–\d{1,4})?\+?$/.test(d.rkThe)) return '泰晤士的名次请填具体名次或区间，比如 351–375、1501+。';
    if (d.rkUsnews != null && !(d.rkUsnews >= 1 && d.rkUsnews <= 3000)) return 'U.S. News 的全球排名应在 1 到 3000 之间。';
    if (d.esi1 != null && !(d.esi1 >= 0 && d.esi1 <= 22)) return 'ESI 前 1% 的学科数应在 0 到 22 之间（ESI 一共 22 个学科）。';
    for (const l of d.lines) {
      const p = cfg.provinces.find(x => x.name === l.prov);
      if (!p || !cfg.lines[l.prov]) return '投档线里选的省份「' + l.prov + '」没有数据。';
      if (!(l.year >= 2020 && l.year <= cfg.dataYear)) return '投档线的年份应在 2020 到 ' + cfg.dataYear + ' 之间。';
      if (l.score != null && l.score > (p.fullMark || 750)) return l.prov + '的满分是 ' + (p.fullMark || 750) + ' 分，最低分填错了。';
      if (!(l.rank >= 1) || !Number.isInteger(l.rank)) return '投档线要填最低位次（' + l.prov + ' 那一条）。';
    }
    if (d.source.length < 2) return '请写信息出处，核对的时候要对着看。';
    return '';
  }
  // 提交：先交给自己的服务器（本地运行时），再交给网站的接口（线上：存在网站的数据库里，站长用脚本拉回本机）；都不行才改成下载一份文件
  async function saveSuggestion(doc) {
    if (location.protocol !== 'file:' && !S.fromBundle) {
      try {
        const r = await fetch('api/school-suggestion', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(doc) });
        if (r.status >= 500) throw new Error('server');
        const j = await r.json();
        if (j && j.ok) { S.suggList = j.pending || []; S.suggPending = new Set(S.suggList.map(x => normSch(x.name))); return { ok: true, via: 'server', file: j.file }; }
        if (j && j.error) return { ok: false, error: j.error };
      } catch (e) { /* 再试网站的接口 */ }
    }
    if (location.protocol !== 'file:') {
      try {
        const r = await fetch('functions/v1/app/api/suggestions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(doc) });
        const j = await r.json();
        if (j && j.ok) { S.suggList = (S.suggList || []).concat([{ name: doc.name }]); S.suggPending = new Set(S.suggList.map(x => normSch(x.name))); return { ok: true, via: 'site' }; }
        if (j && j.error) return { ok: false, error: ({ invalid_input: '有必填项没填对。', payload_too_large: '内容太多，提交不了。', inbox_full: '提交的人太多，过几天再试。' })[j.error] || '这次没有提交成功，请稍后再试。' };
      } catch (e) { /* 这个网站没有这个接口，或者断网了：改成下载 */ }
    }
    const id = 'dl-' + Date.now().toString(36), file = '学校补充-' + doc.name.replace(/[\\/:*?"<>|]/g, '') + '-' + id + '.json';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(Object.assign({ id, submittedAt: new Date().toISOString(), via: 'download' }, doc), null, 2) + '\n'], { type: 'application/json' }));
    a.download = file;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
    S.suggList = (S.suggList || []).concat([{ name: doc.name }]);
    S.suggPending = new Set(S.suggList.map(x => normSch(x.name)));
    return { ok: true, via: 'download', file };
  }
  function showSaved(doc, r) {
    const box = $('schoolRes');
    box.innerHTML = '<div class="schcard"><b>已保存「' + esc(doc.name) + '」</b>' +
      (r.via !== 'download'
        ? '<p class="hint">已经提交。核对通过以后，这里就能搜到这所学校。</p>'
        : '<p class="hint">资料已经整理成一份文件「' + esc(r.file) + '」，请把它交给网站的维护者。</p>') +
      '<button type="button" class="btn sm ghost" id="suggAgain">再查一所</button></div>';
    $('suggAgain').addEventListener('click', renderSchoolRes);
    showPendingLine();
  }
  function showPendingLine() {
    const el = $('suggPending'), names = (S.suggList || []).map(x => x.name);
    if (el) el.textContent = names.length ? '已经交来 ' + names.length + ' 份补充，等核对：' + names.join('、') : '';
  }
  async function loadSuggestions() {
    // 直接双击打开时没有可以提交的地方，不用去问
    if (location.protocol === 'file:') return;
    if (!S.fromBundle) {
      try {
        const r = await fetch('api/school-suggestions', { cache: 'no-store' }), j = await r.json();
        if (j && j.ok) { S.suggList = j.pending || []; S.suggPending = new Set(S.suggList.map(x => normSch(x.name))); showPendingLine(); return; }
      } catch (e) { /* 再问网站的接口 */ }
    }
    try {
      const r = await fetch('functions/v1/app/api/suggestions/pending', { cache: 'no-store' }), j = await r.json();
      if (j && j.ok) { S.suggList = (j.names || []).map(n => ({ name: n })); S.suggPending = new Set(S.suggList.map(x => normSch(x.name))); showPendingLine(); }
    } catch (e) { /* 这个网站没有这个接口 */ }
  }

  // ---------- 首页的柱状图：1977 年恢复高考以来，逐年的报名人数 ----------
  // 数据：cfg.national.candidatesByYear（人）。画法：每个年份一根柱子，纵轴按人数，鼠标移上去或手指点一下看那一年
  function candSeries() {
    const by = (cfg.national && cfg.national.candidatesByYear) || {};
    const years = Object.keys(by).map(Number).filter(y => by[y] > 0).sort((a, b) => a - b);
    return { by, years, first: years[0], last: years[years.length - 1], n: (years[years.length - 1] - years[0] + 1) || 0, cur: Number(cfg.national.candidatesYear) || years[years.length - 1] };
  }
  // 图上方那行说明：选中哪一年、比上一年多了还是少了、是不是最多或最少的一年
  const candPeak = cs => cs.years.slice().sort((a, b) => cs.by[b] - cs.by[a])[0];
  function candSub(cs, y) {
    const by = cs.by, n = by[y], prev = by[y - 1];
    const peak = candPeak(cs), low = cs.years.slice().sort((a, b) => by[a] - by[b])[0];
    if (y === cs.first) return y + ' 年恢复高考，考试在冬天。';
    let s = y + ' 年报名高考';
    if (prev) s += '，比上一年' + (n >= prev ? '多了 ' + wanTxt(n - prev) : '少了 ' + wanTxt(prev - n));
    if (y === peak) s += '，是 1977 年以来最多的一年';
    else if (y === low) s += '，是 1977 年以来最少的一年';
    return s + '。';
  }
  // 默认（今年）的说明：今年不是最多的一年时，顺带说出最多的一年
  function candCurSub(cs) {
    const peak = candPeak(cs);
    return candSub(cs, cs.cur).replace(cs.cur + ' 年报名高考', '今年报名高考').replace(/。$/, peak !== cs.cur ? '；1977 年以来最多的一年是 ' + peak + ' 年，' + wanTxt(cs.by[peak]) + '。' : '');
  }
  function candChart() {
    const cs = candSeries();
    if (!cs.n) return '';
    const { by, years, first, n, cur } = cs;
    const max = Math.max.apply(null, years.map(y => by[y]));
    const top = Math.ceil(max / 2e6) * 2e6;                       // 纵轴最高取 200 万的整数倍，最高的柱子上面留一点
    const peak = years.slice().sort((a, b) => by[b] - by[a])[0], low = years.slice().sort((a, b) => by[a] - by[b])[0];
    const W = 1000, H = 100, slot = W / n, gap = Math.min(3.5, slot * 0.22), sel = examYear(cs);
    let bars = '';
    for (const y of years) {
      const i = y - first, h = by[y] / top * H;
      bars += '<rect class="bar' + (y === sel ? ' cur' : y === peak ? ' peak' : '') + '" data-y="' + y + '"' + (y === peak ? ' data-peak="1"' : '') + ' x="' + (i * slot + gap / 2).toFixed(2) + '" y="' + (H - h).toFixed(2) +
        '" width="' + (slot - gap).toFixed(2) + '" height="' + h.toFixed(2) + '" style="--i:' + i + '"><title>' + y + ' 年：' + esc(wanTxt(by[y])) + '人报名</title></rect>';
    }
    const ticks = [0, 5e6, 1e7].filter(v => v < top);
    const grid = ticks.filter(v => v > 0).map(v => '<line class="grid" x1="0" x2="' + W + '" y1="' + (H - v / top * H).toFixed(2) + '" y2="' + (H - v / top * H).toFixed(2) + '"/>').join('') +
      '<line class="base" x1="0" x2="' + W + '" y1="' + H + '" y2="' + H + '"/>';
    const yLabels = ticks.slice().reverse().map(v => '<span style="bottom:' + (v / top * 100).toFixed(1) + '%">' + (v ? wanTxt(v) : '0') + '</span>').join('');
    const xYears = [first, 1990, 2000, 2010, 2020, cs.last].filter((y, i, a) => y >= first && y <= cs.last && a.indexOf(y) === i);
    const xLabels = xYears.map((y, i) => '<span style="left:' + ((y - first + 0.5) / n * 100).toFixed(2) + '%">' + y + '</span>').join('');
    // 图上方：选定的那一年（默认今年；今年不是最多的一年时顺带说出最多的一年）
    const head = sel === cur ? candCurSub(cs) : candSelSub(cs, sel);
    const headSize = years.reduce((longest, y) => [candSub(cs, y), candSelSub(cs, y)].reduce((a, text) => text.length > a.length ? text : a, longest), candCurSub(cs));
    return '<figure class="candchart" id="candchart">' +
      '<figcaption><div class="kicker">1977 年恢复高考以来，每年的报名人数 · 红色的那一年是你选定的时间</div>' +
      '<div class="chead"><b class="num" id="ccNum">' + esc(wanTxt(by[sel])) + '</b><span id="ccSub">' + esc(head) + '</span>' +
      '<span class="chead-sizer" aria-hidden="true">' + esc(headSize) + '</span></div></figcaption>' +
      '<div class="cbody"><div class="cy" aria-hidden="true">' + yLabels + '</div>' +
      '<div class="cplot"><svg id="ccSvg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" tabindex="0" role="img" aria-label="柱状图：1977 年到 ' + cs.last + ' 年每年的高考报名人数，选定的年份是 ' + sel + ' 年，' + esc(wanTxt(by[sel])) + '人报名。左右方向键逐年移动，回车选定。">' + grid + bars + '</svg></div></div>' +
      '<div class="cx" aria-hidden="true">' + xLabels + '</div>' +
      '<p class="tiny">把鼠标移到柱子上可以看每一年；点一下（手机上点一下）就把那一年定为你的高考年份，红色的柱子就是选定的年份。' +
      '<button type="button" class="tb" id="ccReset"' + (sel === cur ? ' hidden' : '') + '>回到今年</button><br>数据：教育部公布的高考报名人数，1977～2018 年是媒体汇总的历年数字。</p></figure>';
  }
  // 选定的高考年份：默认今年；存在浏览器设置里
  const examYear = cs => { const c = cs || candSeries(), y = Number(S.examYear); return y >= c.first && y <= c.last ? y : c.cur; };
  const saveExamYear = y => { const st = load('d750.settings', {}) || {}; st.examYear = y; store('d750.settings', st); };
  // 选了过去某一年时图上方的说明：将在那一年参加高考，以及那一年的录取人数
  function candSelSub(cs, y) {
    const H = cfg.history && cfg.history.years[y];
    let s = y + ' 年报名高考。已选定这一年，按下「出分」后你就在 ' + y + ' 年参加高考，按那一年的录取率录取。';
    if (H && H[1] != null) s += '全国 ' + H[0] + ' 万人报名，录取 ' + H[1] + ' 万人（' + pct1(H[1] / H[0]) + '）' + (H[2] != null ? '，本科 ' + H[2] + ' 万人' : '') + '。';
    return s;
  }
  // 一段人生的长度：一年大约过几秒
  const lenHint = () => '一年大约 ' + Math.round(S.yearMs / 1000) + ' 秒；可以暂停、加速。';
  function setDock(open) {
    const d = $('dock');
    if (!d) return;
    d.classList.toggle('open', open);
    const t = $('dockToggle');
    if (t) t.setAttribute('aria-expanded', String(open));
  }
  // 点到横条和按钮以外的地方，固定展开的横条收起
  document.addEventListener('pointerdown', ev => {
    const d = $('dock');
    if (d && d.classList.contains('open') && !d.contains(ev.target)) setDock(false);
  });
  // 横条里「高考年份」那一格：选的是哪一年，怎么换
  function examYearHint() {
    const cs = candSeries(), sel = examYear(cs);
    return sel === cs.cur ? sel + ' 年（今年）· 换一年：点上面的柱状图'
      : '<b>' + sel + ' 年</b> · 你将在 ' + sel + ' 年参加高考';
  }
  function bindCandChart() {
    const fig = $('candchart');
    if (!fig) return;
    const cs = candSeries(), svg = $('ccSvg'), num = $('ccNum'), sub = $('ccSub');
    let shown = examYear(cs);
    const mark = () => {
      const sel = examYear(cs);
      svg.querySelectorAll('rect.bar').forEach(r => { r.classList.toggle('cur', Number(r.getAttribute('data-y')) === sel); r.classList.toggle('peak', r.getAttribute('data-peak') === '1' && Number(r.getAttribute('data-y')) !== sel); });
      if ($('ccReset')) $('ccReset').hidden = sel === cs.cur;
      if ($('dockReset')) $('dockReset').hidden = sel === cs.cur;
      if ($('examYearHint')) $('examYearHint').innerHTML = examYearHint();
    };
    const show = y => {
      y = Math.max(cs.first, Math.min(cs.last, y));
      shown = y;
      const sel = examYear(cs);
      num.textContent = cs.by[y] ? wanTxt(cs.by[y]) : '—';
      sub.textContent = y === sel ? (sel === cs.cur ? candCurSub(cs) : candSelSub(cs, sel)) : candSub(cs, y);
      svg.querySelectorAll('rect.on').forEach(r => r.classList.remove('on'));
      const r = svg.querySelector('rect[data-y="' + y + '"]');
      if (r) r.classList.add('on');
    };
    // 选定高考年份：柱子变红，写进浏览器设置
    const select = y => {
      y = Math.max(cs.first, Math.min(cs.last, y));
      S.examYear = y; saveExamYear(y);
      mark(); show(y);
    };
    const at = ev => { const b = svg.getBoundingClientRect(); return cs.first + Math.floor((ev.clientX - b.left) / Math.max(1, b.width) * cs.n); };
    let touch = false;
    svg.addEventListener('pointermove', ev => { if (ev.pointerType === 'touch') return; show(at(ev)); });
    svg.addEventListener('pointerdown', ev => { touch = ev.pointerType === 'touch'; select(at(ev)); });
    // 鼠标移开回到选定的那一年；手机上点过的留着
    svg.addEventListener('pointerleave', () => { if (!touch) show(examYear(cs)); });
    svg.addEventListener('keydown', ev => {
      const k = ev.key;
      if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Home' || k === 'End') { ev.preventDefault(); show(k === 'Home' ? cs.first : k === 'End' ? cs.last : shown + (k === 'ArrowRight' ? 1 : -1)); }
      else if (k === 'Enter' || k === ' ') { ev.preventDefault(); select(shown); }
    });
    if ($('ccReset')) $('ccReset').addEventListener('click', () => select(cs.cur));
    if ($('dockReset')) $('dockReset').addEventListener('click', () => select(cs.cur));
    mark(); show(examYear(cs));
  }

  function renderHome() {
    S.view = 'home'; S.life = null; S.journal = null;
    document.body.classList.add('has-dock');
    document.querySelector('.top').classList.remove('ingame');
    $('main').classList.remove('wide');
    cancelAnimationFrame(S.raf);
    const provs = cfg.provinces.slice().sort((a, b) => b.candidatesTotal - a.candidatesTotal);
    const mapProv = S.mode === 'custom' && S.custom ? S.custom.prov : '';
    const total = provs.reduce((a, p) => a + p.candidatesTotal, 0) || 1, max = provs.length ? provs[0].candidatesTotal : 1;
    const bar = p => '<li><span>' + esc(p.name) + '</span><span class="tr"><i style="width:' + (p.candidatesTotal / max * 100).toFixed(1) + '%"></i></span><b>' + (p.candidatesTotal / total * 100).toFixed(1) + '%</b></li>';
    const rest = provs.slice(8).reduce((a, p) => a + p.candidatesTotal, 0);
    $('foot').innerHTML = '<p>这是一个依照公开统计做的人生模拟，不是对任何人未来的预测。</p>';
    $('main').innerHTML =
      '<section class="hero"><div class="hero-copy"><p class="kicker">免费人生模拟 · 根据 ' + provs.length + ' 个生源地的公开统计 · 15 岁以上</p>' +
      // 开屏只读 W.CORE_FILES 这 22 个（投档线到出分填志愿时再读），所以只和它比
      (S.dataLoaded < W.CORE_FILES.length ? '<p class="notice">有一小部分数据没能加载，这一部分按估计值计算。</p>' : '') +
      '<h1>750分之<em>1</em></h1>' +
      '<p class="lead">每年六月，一千多万人走进考场。出分那天，他们同时查到自己的分数。你将成为其中一个，从 18 岁一直活到退休。</p>' +
      '<p class="lead">考多少分、在哪里考，都已经写在成绩单上了，无法选择。就像你当初一样。</p></div>' +
      '<div class="hero-map panel"><div class="kicker">在地图上选择高考生源地</div><div id="homeMap" class="china-map">' + W.chinaMapSVG(cfg, mapProv) + '</div>' +
      '<p class="tiny" id="mapPickHint">' + (mapProv ? '已选择 <b>' + esc(mapProv) + '</b>，也可以在下方「我来定生源地和分数」里修改。' : '点击省份即可选择；未收录的省份暂不能开始。') + '</p></div></section>' +
      resumePanel() +
      candChart() +
      homeSummary() +
      '<section class="panel"><h2 style="margin-top:0">如果你是今年的考生</h2>' +
      '<p class="tiny">教育部及各省教育考试院 · 以 ' + esc(cfg.national.candidatesYear || cfg.dataYear) + ' 年高考报名人数计算</p><ul class="barlist">' +
      provs.slice(0, 8).map(bar).join('') + (provs.length > 8 ? '<li><span>其余 ' + (provs.length - 8) + ' 个</span><span class="tr"><i style="width:' + (rest / max * 100).toFixed(1) + '%"></i></span><b>' + (rest / total * 100).toFixed(1) + '%</b></li>' : '') +
      '</ul>' + provinceTable() + '<p class="tiny">按下「出分」后，按各省报名人数抽选生源地。</p></section>' +
      schoolSearchPanel() +
      // 出分按钮浮在页面底部正中；开局设置在按钮上方的横条里，鼠标移上去才展开（手机上点「开局设置」）
      '<div class="dock" id="dock">' +
      '<div class="dock-sheet" id="dockSheet"><div class="dock-card">' +
      '<div class="dg"><div class="kicker">怎么开始</div><div class="seg" id="segMode">' +
      '<button type="button" data-mode="random" aria-pressed="' + (S.mode !== 'custom') + '">全随机</button>' +
      '<button type="button" data-mode="custom" aria-pressed="' + (S.mode === 'custom') + '">我来定生源地和分数</button></div>' +
      '<p class="hint" id="modeHint"></p></div>' +
      '<div class="dg"><div class="kicker">一段人生的长度</div><div class="seg" id="segLen">' + LEN.map((x, i) => '<button type="button" data-i="' + i + '" aria-pressed="' + (x.ms === S.yearMs) + '">' + x.label + '</button>').join('') + '</div>' +
      '<p class="hint" id="lenHint"></p></div>' +
      '<div class="dg"><details class="own" id="ownBox"><summary>拿来对照的你自己的高考（选填）</summary>' +
      '<p class="hint">这一生的生源地和分数是随机抽的，这里填什么都不影响抽选，只在成绩登记页并排比较。只存在这个浏览器里。</p><div class="rows">' +
      '<label class="fld">生源地 <select id="ownProv"><option value="">不想选择</option>' + cfg.provinces.map(p => '<option value="' + esc(p.name) + '"' + (S.own && S.own.prov === p.name ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label>' +
      '<label class="fld">分数 <input id="ownScore" type="number" min="0" max="900" step="1" value="' + (S.own && S.own.score != null ? S.own.score : '') + '"></label></div>' +
      '</details></div>' +
      '<div class="dg"><div class="kicker">高考年份</div><p class="hint" id="examYearHint"></p><button type="button" class="tb" id="dockReset" hidden>回到今年</button></div>' +
      '<div id="customBox" class="custom" hidden><div class="rows">' +
      '<label class="fld">生源地 <select id="cProv"><option value="">请选择</option>' + cfg.provinces.map(p => '<option value="' + esc(p.name) + '"' + (S.custom && S.custom.prov === p.name ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label>' +
      '<label class="fld">科类 <select id="cTrack"><option value="">随机</option></select></label>' +
      '<label class="fld">分数 <input id="cScore" type="number" min="0" max="750" step="1" value="' + (S.custom && S.custom.score != null ? S.custom.score : '') + '"></label>' +
      '<label class="fld">性别 <select id="cGender"><option value="">随机</option><option value="m"' + (S.custom && S.custom.gender === 'm' ? ' selected' : '') + '>男</option><option value="f"' + (S.custom && S.custom.gender === 'f' ? ' selected' : '') + '>女</option></select></label></div>' +
      '<p class="hint" id="cHint"></p></div>' +
      '</div></div>' +
      '<div class="dock-foot"><button type="button" class="tb" id="dockToggle" aria-expanded="false" aria-controls="dockSheet">开局设置</button>' +
      '<button class="btn" id="startBtn">出分</button><span class="tiny dock-tip" id="startHint"></span></div></div>' +
      wallSection() +
      howItWorks() +
      '<details class="panel"><summary>难懂的词：名词解释</summary><dl class="kv glossary" style="margin-top:10px">' + W.GLOSSARY.map(g => '<dt>' + esc(g[0]) + '</dt><dd>' + esc(g[1]) + '</dd>').join('') + '</dl></details>';
    bindCandChart();
    $('segLen').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      S.yearMs = LEN[Number(b.getAttribute('data-i'))].ms;
      $('segLen').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      $('lenHint').textContent = lenHint();
    }));
    $('lenHint').textContent = lenHint();
    const saveOwn = () => { const v = $('ownScore').value; S.own = { prov: $('ownProv').value, score: v === '' ? null : Number(v) }; store('d750.settings', { yearMs: S.yearMs, own: S.own, examYear: examYear() }); };
    const cProv = $('cProv'), cTrack = $('cTrack'), cScore = $('cScore'), cGender = $('cGender');
    const customProv = () => cfg.provinces.find(x => x.name === cProv.value);
    const fillTracks = () => {
      const p = customProv();
      cTrack.innerHTML = '<option value="">随机</option>' + (p ? (p.tracks || []).map(t => '<option value="' + esc(t.id) + '"' + (S.custom && S.custom.track === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>').join('') : '');
    };
    const customHint = () => {
      const p = customProv(), el = $('cHint');
      if (!p) { el.textContent = '选一个省，再填分数。'; return; }
      const t = (p.tracks || []).find(x => x.id === cTrack.value) || (p.tracks || [])[0], fm = p.fullMark || 750, v = cScore.value;
      cScore.max = fm;
      let text = '满分 ' + fm + '；今年 ' + ((p.candidatesTotal || 0) / 10000).toFixed(1) + ' 万考生。';
      if (t && t.cutoffs && t.cutoffs.undergrad) text += (t.name || '') + '本科线 ' + t.cutoffs.undergrad + ' 分' + (t.cutoffs.special ? '，特控线 ' + t.cutoffs.special + ' 分' : '') + '。';
      if (v !== '' && !Number.isNaN(Number(v))) {
        const tr = t;
        if (tr) text += '这个分数大约是全省第 ' + W.rankForScore(p, tr, Number(v)).toLocaleString('zh-CN') + ' 名。';
      }
      el.textContent = text;
    };
    const saveCustom = () => {
      S.custom = { prov: cProv.value, track: cTrack.value || '', score: cScore.value === '' ? null : Number(cScore.value), gender: cGender.value };
      store('d750.custom', S.custom);
    };
    const setMode = mode => {
      S.mode = mode === 'custom' ? 'custom' : 'random';
      store('d750.mode', S.mode);
      const custom = S.mode === 'custom';
      document.querySelectorAll('#segMode button').forEach(b => b.setAttribute('aria-pressed', String((b.getAttribute('data-mode') === 'custom') === custom)));
      $('modeHint').textContent = custom ? '按你填的生源地和分数走；家境、高中等仍随机抽。' : '生源地和分数都按真实比例抽。';
      $('customBox').hidden = !custom;
      $('ownBox').hidden = custom;
      $('startBtn').textContent = custom ? '按这个分数开始' : '出分';
      // 按钮右边不写「移上来改开局设置」了：鼠标移上去自然会展开，手机上有「开局设置」按钮
      $('startHint').textContent = custom ? '按这个分数出分 · 位次按一分一段表反查' : '';
    };
    document.querySelectorAll('#segMode button').forEach(b => b.addEventListener('click', () => setMode(b.getAttribute('data-mode'))));
    fillTracks();
    setMode(S.mode);
    customHint();
    const homeMap = $('homeMap');
    const syncMapPick = name => {
      if (!homeMap) return;
      homeMap.querySelectorAll('[data-prov]').forEach(el => {
        const on = el.getAttribute('data-prov') === name;
        el.classList.toggle('on', on);
        el.setAttribute('aria-pressed', String(on));
      });
      $('mapPickHint').innerHTML = name ? '已选择 <b>' + esc(name) + '</b>，也可以在下方「我来定生源地和分数」里修改。' : '点击省份即可选择；未收录的省份暂不能开始。';
    };
    const pickMapProv = name => {
      const p = cfg.provinces.find(x => x.name === name);
      if (!p) return flash('这个省份暂未收录。');
      const prev = S.custom || {};
      S.mode = 'custom';
      S.custom = { prov: name, track: '', score: null, gender: prev.gender || '' };
      store('d750.mode', S.mode);
      store('d750.custom', S.custom);
      cProv.value = name;
      fillTracks();
      customHint();
      setMode('custom');
      saveCustom();
      syncMapPick(name);
      flash('已选择 ' + name + '，填好分数后即可出分。');
    };
    if (homeMap) {
      homeMap.addEventListener('click', ev => {
        const el = ev.target.closest('[data-prov]');
        if (el) pickMapProv(el.getAttribute('data-prov'));
      });
      homeMap.addEventListener('keydown', ev => {
        if (ev.key !== 'Enter' && ev.key !== ' ') return;
        const el = ev.target.closest('[data-prov]');
        if (!el) return;
        ev.preventDefault();
        pickMapProv(el.getAttribute('data-prov'));
      });
      syncMapPick(mapProv);
    }
    cProv.addEventListener('change', () => { fillTracks(); cTrack.value = ''; customHint(); saveCustom(); syncMapPick(cProv.value); });
    cTrack.addEventListener('change', () => { customHint(); saveCustom(); });
    cScore.addEventListener('input', () => { customHint(); saveCustom(); });
    cGender.addEventListener('change', saveCustom);
    $('ownProv').addEventListener('change', saveOwn);
    $('ownScore').addEventListener('change', saveOwn);
    $('startBtn').addEventListener('click', () => startLife());
    // 手机上没有悬停：点「开局设置」把横条固定展开，再点一下或点别处收起
    $('dockToggle').addEventListener('click', () => setDock(!$('dock').classList.contains('open')));
    bindWall();
    // 上一段没有走完的人生：接着走，或者删掉存档重新开始
    const rj = loadResume();
    if (rj) {
      if ($('resumeBtn')) $('resumeBtn').addEventListener('click', () => startLife(rj));
      $('dropResumeBtn').addEventListener('click', () => { clearResume(); renderHome(); });
    }
    bindSchoolSearch();
    window.scrollTo(0, 0);
  }

  // ---------- 出分并开始 ----------
  function customOpts() {
    if (S.mode !== 'custom' || !S.custom || !S.custom.prov) return {};
    const p = cfg.provinces.find(x => x.name === S.custom.prov);
    if (!p) return {};
    return { province: p, trackId: S.custom.track || null, score: Number(S.custom.score), gender: S.custom.gender || null };
  }
  // 自己定生源地和分数时的开局选项：存得下来的样子
  const customSnap = () => S.mode === 'custom' && S.custom && S.custom.prov ? { prov: S.custom.prov, track: S.custom.track || null, score: Number(S.custom.score), gender: S.custom.gender || null } : null;
  const optsOf = J => {
    const year = J.year || undefined;
    if (J.mode !== 'custom' || !J.custom || !J.custom.prov) return { year, talent: J.talent || null };
    const p = cfg.provinces.find(x => x.name === J.custom.prov);
    return p ? { province: p, trackId: J.custom.track || null, score: Number(J.custom.score), gender: J.custom.gender || null, year, talent: J.talent || null } : { year, talent: J.talent || null };
  };

  // ---------- 中途退出后接着走 ----------
  // 存档只留最近的一段，存在浏览器里。每走一格、每做一次选择、每次花钱都存一次，所以关掉页面、刷新、崩溃都不丢。
  const RESUME_KEY = 'd750.resume';
  // 这一刻在做什么（首页提示里用）
  function lifeStatus(L) {
    if (L.phase === 'work') return L.job ? (L.year > L.job.startYear ? '在做' + L.job.title : '刚换了一份工作') : '还没找到稳定的工作';
    if (L.phase === 'abroad') return '在国外读书';
    return { score: '刚查到分数', bachelor: '在读本科', college: '在读专科', master: '在读研', prep: L.flags.upgrade ? '在备考专升本' : '在备考', civil: '在备考编制', army: '在部队服役', phd: '在读博', grass: '在基层服务', gap: '待业' }[L.phase] || '';
  }
  function loadResume() { const j = load(RESUME_KEY, null); return j && j.v === 1 && j.seed && Array.isArray(j.choices) && Array.isArray(j.ev) ? j : null; }
  function clearResume() { try { localStorage.removeItem(RESUME_KEY); } catch (e) { /* ignore */ } S.journal = null; }
  function saveResume(J) {
    const L = S.life;
    if (!J || !L) return;
    J.elapsed = Math.max(J.elapsed || 0, Math.round(performance.now() - S.startedAt));
    J.auto = !!S.auto;
    J.head = { name: L.cand.name, prov: L.cand.prov.name, year: L.year, age: L.age, status: lifeStatus(L) };
    J.savedAt = Date.now();
    store(RESUME_KEY, J);
  }
  // 玩家在等待时做的事（花钱、换重心、写想法）：记进存档，重放时按原来的顺序补做
  W.journalEvent = e => { const J = S.journal; if (!J || !S.life) return; J.ev.push(Object.assign({ w: J.waits }, e)); saveResume(J); };
  // 关掉或刷新页面时把用掉的时间记下来；还停在成绩登记页、没开始走的，不留存档
  window.addEventListener('pagehide', () => { if (S.journal && (S.journal.waits || S.journal.pending)) saveResume(S.journal); });
  const ago = ms => { const m = Math.round(ms / 60000); if (m < 1) return '刚刚'; if (m < 60) return m + ' 分钟前'; const h = Math.round(m / 60); return h < 24 ? h + ' 小时前' : Math.round(h / 24) + ' 天前'; };
  // 首页上的提示：上一段人生还没有走完
  function resumePanel() {
    const J = loadResume();
    if (!J || !J.head) return '';
    return '<section class="panel resume"><h2 style="margin-top:0">上一段人生还没有走完</h2>' +
      '<p><b>' + esc(J.head.name) + '</b>，' + esc(J.head.prov) + '，' + J.head.year + ' 年，' + J.head.age + ' 岁' + (J.head.status ? '，' + esc(J.head.status) : '') + '。' + esc(ago(Date.now() - J.savedAt)) + '离开的。</p>' +
      (J.broken ? '<p class="notice">' + esc(J.broken) + '</p>' : '<p class="tiny">接着走会回到离开时的那一年，已经走过的纪录、做过的选择都还在；重新开始会删掉这段存档。只保存在这个浏览器里。</p>') +
      '<div class="rows" style="margin-top:10px">' + (J.broken ? '' : '<button class="btn" id="resumeBtn">接着走</button>') +
      '<button class="btn ghost" id="dropResumeBtn">' + (J.broken ? '知道了，删掉这段存档' : '重新开始') + '</button></div></section>';
  }
  // 同分四人、同班同学、同省同分的人：出分后就在后台各走各的
  function startSideLives(L) {
    S.peersPromise = runPeers(L).then(ps => { S.peers = ps; if (S.view === 'game') W.updateGame(); });
    S.classmatesPromise = runClassmates(L).then(cs => { S.classmates = cs; if (S.view === 'game') W.updateGame(); });
    S.samePromise = runSame(L).then(ss => { S.same = ss; if (S.view === 'game') W.updateGame(); else if (S.view === 'report' && S.life && S.life.report) { S.life.report.same = sameReport(); renderReport(null, true); } });
  }
  // 跑人生时界面这边要做的事：存档、卡片、计时、成绩页和报告（重放和接着走的逻辑在 resume.js）
  function lifeUi(L, J, resumed) {
    return {
      opts: () => resumed ? optsOf(J) : Object.assign(customOpts(), { year: examYear(), talent: S.talent || null }),
      // 每一张卡片问过什么、有哪些选项、选了哪一项，都记在存档 J.choices 里（resume.js）：往后的「平行时空」靠它列出可以改的选择
      ask: async card => W.askCard(card),
      waitYear: part => W.waitYear(part),
      waitFor: () => new Promise(resolve => { S.resolveStart = resolve; }),
      setNote: t => { S.lastNote = t; },
      note: () => S.lastNote || '',
      classmates: () => S.classmates || [],
      score2: info => new Promise(resolve => W.revealScore(L, info, resolve)),
      peersLine: age => S.peers.length ? '考出同一个分数的人们，此刻：' + S.peers.map(pl => pl.cand.name + '（' + pl.cand.prov.name + '）' + W.peerStatus(pl, age)).join('；') + '。' : '',
      save: j => saveResume(j),
      onHandover: () => { W.updateGame(); flash('已回到 ' + L.year + ' 年、' + L.age + ' 岁时的地方，接着走。'); },
      stage: label => { W.setStage(label); W.updateGame(); },
      refresh: () => W.updateGame(),
      view: name => {
        if (name === 'score') {
          if (resumed) {
            // 接着走：出分结果已经按原样抽好，从这里进游戏界面（不出成绩页），用掉的时间接着算，旁人的人生也在后台算，然后开始重放
            W.renderGame();
            S.startedAt -= J.elapsed || 0;
            W.toggleAuto(!!J.auto);
            startSideLives(L);
            return;
          }
          S.view = 'score';
          const show = () => { renderScore(); startSideLives(L); };
          if (S.mode === 'custom') show(); else W.revealDraw(L, show);
        } else if (name === 'report') {
          L.report.classmates = (S.classmates || []).map(pl => ({ name: pl.cand.name, score: pl.cand.score, track: pl.cand.track.name, school: pl.report.school, major: pl.report.major, job: pl.report.jobTitle, city: pl.report.city }));
          L.report.same = sameReport();
          L.report.incomes = L.series.map(x => x.income);
          // 这一局是怎么走下来的：种子、开局、每张卡片问的是什么、选了哪一项、等待时做了什么。往后的算法更新了，可以照着它重走一遍；
          // t、a、o 是卡片的标题、岁数和选项，报告页的「平行时空」从这里列出可以改的选择
          L.report.replay = { seed: L.seed, lifeVersion: S.journal.lifeVersion, year: J.year, mode: J.mode, custom: J.custom, talent: J.talent, choices: (S.journal.choices || []).map(c => ({ id: c.id, c: c.c, n: c.n, y: c.y, t: c.t, a: c.a, o: c.o })), ev: (S.journal.ev || []).slice(0), cls: (S.journal.cls || []).slice(0) };
          // 问过的每一张卡片（和 replay.choices 的次序一一对应，平行时空按这个次序号找到要改的那一张）
          L.report.cards = (S.journal.choices || []).map(c => ({ id: c.id, title: c.t || '', year: c.y, age: c.a, options: (c.o || []).map(x => ({ id: x[0], label: x[1] })), chosen: c.c }));
          clearResume();
          renderReport();
        }
      }
    };
  }
  // resumed 是存档：按它重放到离开的那一格再接着走；没有存档就新开一段
  async function startLife(resumed) {
    document.body.classList.remove('has-dock');
    // 投档线是出分填志愿时才用的：到这里才加载（已经在页面上的不会再取）
    if (!(S.linesLoaded >= W.LINE_FILES.length)) flash('正在加载各校的投档线…');
    await W.ensureLines();
    const J = resumed || null;    if (J) {
      S.yearMs = migrateLen(J.yearMs) || S.yearMs;
      S.mode = J.mode === 'custom' ? 'custom' : 'random';
      if (J.custom) S.custom = J.custom;
      S.talent = J.talent || null;
    } else {
      S.talent = null;
      const saved = load('d750.settings', null);
      if (saved && saved.yearMs) S.yearMs = migrateLen(saved.yearMs);
      if (saved && saved.examYear) S.examYear = Number(saved.examYear);
      if (S.mode === 'custom') {
        const p = cfg.provinces.find(x => x.name === (S.custom && S.custom.prov));
        const v = S.custom && S.custom.score;
        if (!p) return flash('请先选一个生源地。');
        if (v == null || Number.isNaN(Number(v)) || v < 0 || v > (p.fullMark || 750)) return flash('请填一个 0 到 ' + (p.fullMark || 750) + ' 之间的分数。');
      }
    }
    const L = W.createLife(J ? J.seed : String(Date.now()) + '-' + Math.random().toString(36).slice(2, 8), cfg);
    if (J && !(J.lifeVersion >= 2)) delete L.flags.trajectoryLife;
    S.life = L; S.peers = []; S.peersPromise = null; S.classmates = []; S.classmatesPromise = null; S.same = []; S.samePromise = null; S.netSel = null; S.speed = 1; S.paused = false; S.auto = false;
    if (!J) clearResume();                      // 新开一段：先清掉上一段的存档（它会把内存里的档也清掉，所以要放在建新档之前）
    S.journal = J || W.newJournal(L, { mode: S.mode, custom: customSnap(), yearMs: S.yearMs, year: examYear(), talent: S.talent || null });
    const Jn = S.journal;
    try {
      // 接着走：按存档重放到离开的那一格（重放时不等计时、不弹卡片），对上了再交给玩家
      await W.runLife(L, W.makeLifeCtx(L, Jn, !!J, lifeUi(L, Jn, !!J)));
      if (Jn.broken) throw new Error(Jn.broken);
      clearResume();
    } catch (err) {
      if (Jn.broken) {
        // 对不上：这段存档不能再接着走了。留着它，回首页说明原因，让玩家决定删掉
        store(RESUME_KEY, Jn);
        S.journal = null;
        console.error(err.message);
        return renderHome();
      }
      console.error(err); flash('出了点问题：' + err.message);
    }
  }
  // 高中同班同学：同一个省、分数在你上下，各走各的路
  async function runClassmates(L) {
    if (!cfg.provinces.length) return [];
    const out = [];
    for (let i = 0; i < 6; i++) {
      const pl = W.createLife(L.seed + ':cls' + i, cfg);
      const score = Math.round(L.cand.score + W.normal(pl) * 55);
      try {
        await W.runLife(pl, autoCtx({ province: L.cand.prov, score, year: L.cand.firstYear || L.baseYear }));
        out.push(pl); S.classmates = out.slice();
        if (S.view === 'game') W.updateGame();
      } catch (e) { console.error('同班同学出错', e); }
    }
    return out;
  }
  // 同省同分的人在退休报告里的样子：结论加逐年的收入
  const sameReport = () => (S.same || []).map(pl => ({ name: pl.cand.name, school: pl.report.school, major: pl.report.major, jobTitle: pl.report.jobTitle, city: pl.report.city, workYears: pl.report.workYears, peakIncome: pl.report.peakIncome, netWorth: pl.report.netWorth, pension: pl.report.pension ? pl.report.pension.monthly : null, married: pl.report.married, divorced: pl.report.divorced, children: pl.report.children, incomes: pl.series.map(x => x.income) }));
  // 同省同分的人：同一个省、同科类、同分数，志愿填法和家境不同，去了不同的学校
  async function runSame(L) {
    const plans = [['school', 'rush'], ['major', 'steady'], ['city', 'rushNoAdj'], ['major', 'safe'], ['school', 'steady']];
    const out = [];
    for (let i = 0; i < plans.length; i++) {
      const pl = W.createLife(L.seed + ':same' + i, cfg);
      const ctx = autoCtx({ province: L.cand.prov, trackId: L.cand.track.id, score: L.cand.firstScore != null ? L.cand.firstScore : L.cand.score, gender: L.cand.gender, year: L.cand.firstYear || L.baseYear }, true);
      const auto = ctx.ask;
      ctx.ask = async card => {
        if (card.id === 'path') return card.options.some(o => o.id === 'fill') ? 'fill' : auto(card);
        if (card.id === 'priority') return plans[i][0];
        if (card.id === 'strategy') return plans[i][1];
        if (card.id === 'gongfei') return 'no';
        if (card.id === 'major') return card.options[i % card.options.length].id;
        return auto(card);
      };
      try { await W.runLife(pl, ctx); out.push(pl); S.same = out.slice(); if (S.view === 'game') W.updateGame(); } catch (e) { console.error('同省同分的人出错', e); }
    }
    return out;
  }

  async function runPeers(L) {
    if (!cfg.provinces.length) return [];
    const rate = (L.cand.firstScore != null ? L.cand.firstScore : L.cand.score) / (L.cand.prov.fullMark || 750), out = [], used = {};
    used[L.cand.prov.name] = true;
    // 挑生源地用单独的一串随机数，不碰本人这段人生的（接着走的时候要按原样重放）
    const picker = W.createLife(L.seed + ':pick', cfg);
    for (let i = 0; i < 4; i++) {
      let prov = null;
      for (let t = 0; t < 40 && !prov; t++) { const p = W.wpick(picker, cfg.provinces, x => x.candidatesTotal); if (!used[p.name]) prov = p; }
      if (!prov) break;
      used[prov.name] = true;
      const pl = W.createLife(L.seed + ':peer' + i, cfg);
      try { await W.runLife(pl, autoCtx({ province: prov, scoreRate: rate, year: L.cand.firstYear || L.baseYear }, true)); out.push(pl); S.peers = out.slice(); if (S.view === 'game') W.updateGame(); } catch (e) { console.error('平行人生出错', e); }
    }
    return out;
  }

  // ---------- 成绩登记 ----------
  // 首页的「今年的高考，几个数字」
  function homeSummary() {
    const F = homeFacts();
    const card = (num, text, src) => '<div class="tile"><b>' + esc(num) + '</b><span>' + esc(text) + '</span>' + (src ? '<span class="tiny">' + esc(src) + '</span>' : '') + '</div>';
    const pct = (v, d) => (v * 100).toFixed(d).replace(/\.0$/, '') + '%';
    const wanN = n => n ? wanTxt(n) : '—';
    const has211 = F.c985 != null && F.c211 != null;
    const pgTxt = F.pgLast ? F.pgLast.year + ' 考研报名人数' + (F.pgLast.peakYear !== F.pgLast.year ? '（' + F.pgLast.peakYear + ' 年的峰值是 ' + wanN(F.pgLast.peak * 10000) + '）' : '') : '';
    const csTxt = F.civil ? F.civil.year + ' 年度国考过审 ' + wanN(F.civil.applicants) + '，计划招录 ' + wanN(F.civil.hired) : '';
    const cards = [
      card(F.total ? wanTxt(F.total) + '人次' : '—', F.total ? F.firstYear + ' 年恢复高考以来，累计报名高考的人次（各年的报名人数相加，含复读）' : '报名人数没有加载到', '教育部；1977～2018 年是媒体汇总的历年数字'),
      card(F.ugRate != null ? pct(F.ugRate, 0) : '—', F.ugRate != null ? F.ugYear + ' 年报名的人里能被本科录取的比例：本科招生 ' + wanN(F.ugAdmitted) + '，报名 ' + wanN(F.ugReg) : '本科录取率没有加载到', F.ugRate != null ? '教育部统计公报，按招生 ÷ 报名估' : ''),
      card(has211 ? pct(F.c211, 0) + ' / ' + pct(F.c985, 1) : '—', '考生里能上 211 / 985 的比例（211 含 985）' + (has211 && F.candidates ? '：' + F.lastYear + ' 年约录取 ' + wanTxt(F.c211 * F.candidates) + '人和 ' + wanTxt(F.c985 * F.candidates) + '人' : ''), has211 ? '按各省招生计划汇总，媒体估算' : ''),
      card(F.share600 != null ? pct(F.share600, 1) : '—', F.share600 != null ? '一分一段表里的考生中，600 分以上的比例：共约 ' + wanN(F.n600) + '人' : '分数分布没有加载到', F.share600 != null ? '各省教育考试院一分一段表' : ''),
      card(F.ugRange || '—', F.ugRange ? '各省本科线的范围（' + F.ugLow + '最低，' + F.ugHigh + '最高）；特控线 ' + F.spRange + '（' + F.spLow + '到' + F.spHigh + '）' : '分数线没有加载到', F.ugRange ? '各省教育考试院 ' + cfg.dataYear + ' 年' : ''),
      card(wanN(F.graduates), F.graduates ? F.gradYear + ' 届高校毕业生（教育部的预计规模）' : '', '教育部'),
      card(F.pgLast ? wanN(F.pgLast.n * 10000) : F.civil ? wanN(F.civil.applicants) : '—', pgTxt && csTxt ? pgTxt + '；' + csTxt : pgTxt || csTxt || '考研、国考的人数没有加载到', '教育部、国家公务员局'),
      card(F.salary.bachelor && F.salary.college ? F.salary.bachelor + ' / ' + F.salary.college + ' 元' : '—', F.salary.year ? F.salary.year + ' 届本科 / 高职毕业生毕业半年后的月收入（税前）' : '', F.salary.year ? (F.salary.real ? '麦可思《' + (F.salary.year + 1) + ' 年中国大学生就业报告》' : '模型估计') : '')
    ];
    return '<section class="panel"><h2 style="margin-top:0">今年的高考，几个数字</h2><p class="tiny">数字都来自公开统计，出处在各项下面。标「估」的是按公开数据推算的。</p>' +
      '<div class="tiles facts">' + cards.join('') + '</div></section>';
  }
  // 29 个生源地的明细：考生人数、本科线、特控线、本科录取率
  function provinceTable() {
    const AP = (cfg.raw && cfg.raw['education/admission_probabilities.json']) || {}, byP = {};
    for (const x of (AP.undergradRate && AP.undergradRate.byProvince) || []) if (x && x.province) byP[x.province] = x;
    const rows = cfg.provinces.slice().sort((a, b) => b.candidatesTotal - a.candidatesTotal).map(p => {
      const cut = (p.tracks || []).map(t => t.cutoffs || {});
      const join = k => { const v = cut.map(c => c[k]).filter(x => x != null); return v.length ? v.join(' / ') : '—'; };
      const u = byP[p.name];
      return '<tr><td>' + esc(p.name) + '</td><td>' + (p.candidatesTotal ? (p.candidatesTotal / 10000).toFixed(1) + ' 万' : '—') + '</td><td>' + join('undergrad') + '</td><td>' + join('special') + '</td><td>' + (u && u.rate != null ? Math.round(u.rate * 100) + '%' + (u.estimated ? '（估）' : '') : '—') + '</td></tr>';
    });
    return '<details class="own" style="margin-top:10px"><summary>查看全部 ' + cfg.provinces.length + ' 个生源地的统计</summary><div style="overflow:auto"><table class="plain"><thead><tr><th>生源地</th><th>考生人数</th><th>本科线</th><th>特控线</th><th>本科录取率</th></tr></thead><tbody>' + rows.join('') + '</tbody></table></div>' +
      '<p class="tiny">' + esc(cfg.dataYear) + ' 年。考生人数取各省公布的高考人数，有的省是报名人数，有的省是实际参加考试的人数。本科线、特控线按科类列出。本科录取率 = 本科招生计划 ÷ 考生人数，是媒体汇总的估算值。</p></details>';
  }
  // 仿照原站的「这是怎么运作的」
  function howItWorks() {
    return '<section class="panel"><h2 style="margin-top:0">这是怎么运作的？</h2>' +
      '<h3>在同一秒查分的人们</h3><p>出分那一刻，四个人和你得分率相同、生源地不同；五个人和你同省同分、志愿填法不同；还有六个同县同校、分数在你上下的同班同学。他们的人生按同样的统计算出来，和你并排走着。没有人选择过自己在哪里考试。</p>' +
      '<h3>暂停片刻</h3><p>23、30、40、50 岁和退休前一年，时间会停下来，向你提一个问题。愿意的话写下一行字，它会留在人生纪录和退休报告里。</p>' +
      '<h3>身边的人，和走到退休以后</h3><p>仿真进行时，右栏的关系网画着家人、高中同学、考出同一个分数的人此刻都在哪儿、在做什么。退休报告里有一个称号和这一生的成就，一张账单（钱从哪来、到哪去），还有一个「平行时空」：挑一个当年的抉择换成另一种选法，看同一个人会走成什么样。首页的记录墙留着走过的每一段人生，成就图鉴记着所有人生里解锁过的成就。</p>' +
      '<h3>哪些是真实资料</h3><p>29 个生源地的考生人数、一分一段表、本科线和特控线；29 个省 2022～2025 年的院校投档线；2026 软科中国大学排名；分省本科录取率、985 / 211 录取率、推免、考公、应届生进国企的比例；学费、生活费、应届起薪；考研的报名和录取人数、国考的过审人数和计划招录数；全国与分省平均工资、离职率、分年龄失业率；结婚、离婚、生育、父母离世、人均预期寿命；养老金计发办法和分省计发基数；教育同质婚和夫妻年龄差；收入五等分分组和家庭净资产调查；各学校开始招收本科的年份和 1977 年以后的曾用名；2010 年以后应届生毕业半年后的月收入（麦可思）。</p>' +
      '<p>录取到哪所学校按真实的投档线（过去的高考年份没有逐校的投档线，按当年的录取率定档次，再在这一档里挑一所那年已经有的学校、写那年的校名）；工资、考公、推免、离职、失业、结婚、离婚、父母离世、配偶收入按公开统计；烟、酒、赌的患病率，交通事故、诈骗、火灾、工伤、住院的发生率也按公开统计。查不到的（工资随年龄的增长、各类卡片出现的频率、家庭开销、复读提分的分布、弹性退休的养老金增减、意外事件出现的频率、各专业在不同年代的冷热、2010 年以前应届起薪相当于平均工资的多少、配偶的缴费年限）才是模型估计，退休报告里会列出来。</p>' +
      '<p class="tiny">落榜、失业、离别，还有赌、酒、烟和飞来的事故，也会照真实统计发生，但不会描写画面，也不会模拟死亡。这是一个依照公开统计做的模拟，不是对任何人未来的预测，也不能当作志愿填报的建议。</p></section>';
  }

  function renderScore() {
    document.querySelector('.top').classList.remove('ingame');
    $('main').classList.remove('wide');
    const L = S.life, c = L.cand, co = c.track.cutoffs || {};
    let cmp = '';
    if (S.mode === 'custom') cmp = '<p class="notice">这是你自己选的生源地和分数。家境、父母学历、高中，是按' + esc(c.prov.name) + '的比例随机抽的。</p>';
    else if (S.own && S.own.prov && S.own.score != null) {
      const p = cfg.provinces.find(x => x.name === S.own.prov);
      if (p && p.tracks && p.tracks.length) {
        const tr = p.tracks[0], ownRank = W.rankForScore(p, tr, S.own.score), ownN = Math.max(1, tr.candidates || p.candidatesTotal);
        const here = Math.round(W.scoreForRank(p, tr, c.pct * ownN));
        cmp = '<h2>同一份成绩单，放到你自己的生源地</h2><table class="plain"><tr><th> </th><th>' + esc(c.prov.name) + '</th><th>' + esc(p.name) + '（你填的）</th></tr>' +
          '<tr><td>分数</td><td>' + c.score + ' / ' + (c.prov.fullMark || 750) + '</td><td>' + here + ' / ' + (p.fullMark || 750) + '</td></tr>' +
          '<tr><td>位次</td><td>第 ' + c.rank.toLocaleString('zh-CN') + ' 名</td><td>第 ' + Math.round(c.pct * ownN).toLocaleString('zh-CN') + ' 名</td></tr>' +
          '<tr><td>你的实际分数</td><td>—</td><td>' + S.own.score + ' 分 · 第 ' + ownRank.toLocaleString('zh-CN') + ' 名（前 ' + pct1(ownRank / ownN) + '）</td></tr></table>' +
          '<p class="tiny">只是把位次换算过去，不代表录取结果。</p>';
      }
    }
    const share = c.prov.candidatesTotal ? Math.round(1 / (c.prov.candidatesTotal / (cfg.provinces.reduce((a, p) => a + p.candidatesTotal, 0) || 1))) : null;
    // 过去的高考年份：没有那一年的满分和批次线，说全国的报名和录取人数；分数是按位次用现在的分布折算的
    const past = !!(W.isPastYear && W.isPastYear(L)), ys = past ? W.yearStats(L) : null;
    const cutRows = past ? '<dt>科类</dt><dd>' + esc(c.track.name) + '</dd><dt>位次</dt><dd>全省前 ' + pct1(c.pct) + '</dd>'
      : '<dt>科类</dt><dd>' + esc(c.track.name) + '</dd><dt>满分</dt><dd>' + (c.prov.fullMark || 750) + ' 分' + ((c.prov.fullMark || 750) >= 900 ? '（标准分）' : '') + '</dd><dt>得分率</dt><dd>' + pct1(c.score / (c.prov.fullMark || 750)) + '</dd>' +
      (co.undergrad ? '<dt>本科线</dt><dd>' + co.undergrad + ' 分 · ' + (c.score >= co.undergrad ? '过了 ' + (c.score - co.undergrad) + ' 分' : '差 ' + (co.undergrad - c.score) + ' 分') + '</dd>' : '') +
      (co.special ? '<dt>特控线</dt><dd>' + co.special + ' 分' + (c.score >= co.special ? ' · 已过线' : '') + '</dd>' : '');
    const intro = past ? ys[0] + ' 万人报名高考' + (ys[1] != null ? '，录取 ' + ys[1] + ' 万人（' + pct1(ys[1] / ys[0]) + '）' + (ys[2] != null ? '，本科 ' + ys[2] + ' 万人' : '') : '') + '。那一年各省的试卷和满分与现在不同，这里的分数和位次是按你在考生中的位置、用现在的分数分布折算的，只用来比较。'
      : (c.prov.candidatesTotal ? '今年' + esc(c.prov.name) + '有 ' + (c.prov.candidatesTotal / 10000).toFixed(1) + ' 万考生。' : '') + (share ? '全国大约每 ' + share.toLocaleString('zh-CN') + ' 个考生里，就有 1 个在这里高考。' : '');
    $('main').innerHTML = '<div class="report"><p class="kicker">成绩登记 · RECORD OF SCORE</p><p class="tiny">No. ' + esc(c.prov.code) + '-' + L.baseYear + '-' + (W.hashSeed(L.seed) % 900 + 100) + '</p>' +
      '<h1>' + esc(c.name) + '，' + esc(c.prov.name) + '，' + esc(c.track.name) + ' ' + c.score + ' 分</h1>' +
      '<p class="lead">全省第 ' + c.rank.toLocaleString('zh-CN') + ' 名，前 ' + pct1(c.pct) + '。</p>' +
      '<div class="panel"><dl class="kv"><dt>性别</dt><dd>' + (c.gender === 'm' ? '男' : '女') + '</dd>' +
      '<dt>生源地</dt><dd>' + esc(c.prov.name) + ' · ' + (c.urban ? '城镇' : '县城或乡村') + '</dd>' + cutRows +
      '<dt>特长</dt><dd><select id="talentSel" aria-label="特长">' + W.TALENTS.map(t => '<option value="' + t.id + '"' + (c.talent === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>').join('') + '</select></dd>' +
      '<dt>高中</dt><dd>' + esc(c.hs) + '</dd><dt>家境</dt><dd>第 ' + c.q + ' 分位</dd><dt>父母学历</dt><dd>' + esc(c.parentsEdu) + '</dd></dl></div>' +
      '<p>' + intro + '</p>' +
      (c.usedFallback ? '<p class="tiny">※ 这个生源地没有公布一分一段表，分数分布是估的。</p>' : '') +
      '<div class="panel"><h2 style="margin-top:0">活到退休要多久</h2><p>按现在的设定，工作后大约 ' + (S.yearMs / 1000).toFixed(1) + ' 秒过一年，在校时每 ' + (S.yearMs * 0.75 / 1000).toFixed(1) + ' 秒过一个月，走完这一段大约 ' + Math.round((62 - 18 + 4 * 6.5) * S.yearMs / 60000) + ' 分钟（不含做选择的时间）。中途关掉页面，回来还能从关掉的地方接着走。</p></div>' +
      cmp +
      '<div class="rows" style="margin:16px 0"><button class="btn" id="startBtn2">开始这一生</button>' +
      '<button class="btn ghost" id="shareBtn">复制成绩卡文字</button>' +
      '<button class="btn ghost" id="rerollBtn">再抽一次</button></div></div>';
    // 换了特长也记进存档：接着走的时候还是这个特长
    $('talentSel').addEventListener('change', ev => { c.talent = ev.target.value; S.talent = ev.target.value; if (S.journal) { S.journal.talent = c.talent; if (S.journal.waits || S.journal.pending) saveResume(S.journal); } });
    $('startBtn2').addEventListener('click', () => {
      if (!S.resolveStart) return;
      const go = S.resolveStart;
      S.resolveStart = null;
      W.renderGame();
      go();
    });
    $('rerollBtn').addEventListener('click', () => startLife());
    $('shareBtn').addEventListener('click', () => {
      const fm = c.prov.fullMark || 750;
      const t = L.baseYear + ' 年，' + c.prov.name + ' ' + c.track.name + ' ' + c.score + ' 分' + (fm !== 750 ? '（满分 ' + fm + '）' : '') + '，全省第 ' + c.rank.toLocaleString('zh-CN') + ' 名。——「750分之1」';
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => flash('已复制'), () => flash('复制失败，请手动选择文字'));
    });
    window.scrollTo(0, 0);
  }

  // 退休报告里「同省同分的人」：去了不同的学校，以后每年挣多少
  function samePanel(r) {
    const list = r.same || [];
    if (!list.length) return '';
    const ages = [25, 30, 35, 40, 45, 50, 55];
    const col = o => '<td class="' + (o.me ? 'me' : '') + '">' + o.v + '</td>';
    const at = (incomes, age) => { const v = incomes[age - 18]; return v > 0 ? (v / 10000).toFixed(1) + ' 万' : '—'; };
    // 表头第一格空着，和下面每一行的项目名对齐
    const head = [{ v: '' }].concat([{ me: true, v: '<b>这一生</b>' }], list.map(q => ({ v: '<b>' + esc(q.name) + '</b>' })));
    const rows = [['学校', r.school || '高中毕业'].concat(list.map(q => q.school || '高中毕业')),
      ['专业', r.major || '—'].concat(list.map(q => q.major || '—'))]
      .concat(ages.map(a => [a + ' 岁年收入', at(r.incomes || [], a)].concat(list.map(q => at(q.incomes || [], a)))))
      .concat([['年收入峰值', wan(r.peakIncome) + ' 元'].concat(list.map(q => wan(q.peakIncome) + ' 元')),
        ['净资产', wan(r.netWorth) + ' 元'].concat(list.map(q => wan(q.netWorth) + ' 元')),
        ['预估月养老金', (r.pension && r.pension.monthly ? r.pension.monthly.toLocaleString('zh-CN') : '—') + ' 元'].concat(list.map(q => q.pension ? q.pension.toLocaleString('zh-CN') + ' 元' : '—')),
        ['最后的工作', (r.jobTitle || '—') + ' · ' + r.workYears + ' 年'].concat(list.map(q => (q.jobTitle || '—') + ' · ' + q.workYears + ' 年'))]);
    const sets = [{ points: (r.incomes || []).map((v, i) => ({ x: 18 + i, y: v > 0 ? v : null })) }].concat(list.map(q => ({ cls: 'ln2', points: q.incomes.map((v, i) => ({ x: 18 + i, y: v > 0 ? v : null })) })));
    return '<div class="panel"><div class="kicker">同省同分的人 · 去了不同的学校</div><p class="tiny">和你同一个省、同科类、同分数。志愿的填法和家境不同，后面的路也不同。</p>' +
      W.lineChart(sets, { width: 640, height: 220, min: 0, yFormat: W.axisMoney, label: '同省同分的人的年收入' }) + '<div class="legend"><i></i>这一生<i class="d"></i>同省同分的人</div>' +
      '<div style="overflow:auto"><table class="cmp"><thead><tr>' + head.map(col).join('') + '</tr></thead><tbody>' + rows.map(row => '<tr><td>' + esc(row[0]) + '</td>' + row.slice(1).map((v, i) => col({ me: i === 0, v: esc(v) })).join('') + '</tr>').join('') + '</tbody></table></div></div>';
  }

  // 一生的轨迹：地图（W.lifeMapSVG 画）加下面的时间线
  function lifeMapPanel(r) {
    const G = cfg.geoChina, path = r.path || [], trips = r.trips || [], tv = r.travel || {};
    if (!G || !path.length) return '';
    const seq = (S.mapSeq = (S.mapSeq || 0) + 1), m = W.MAP_MARGIN;
    const map = W.lifeMapSVG(r, 'lm' + seq, cfg);
    const biz = trips.filter(t => t.biz), tour = trips.filter(t => t.tour);
    const top = list => list.slice().sort((x, y) => y.n - x.n).slice(0, 3).map(t => t.city).join('、');
    const travelLine = trips.length || (r.abroad || []).length
      ? '出差到过 ' + biz.length + ' 个地方' + (biz.length ? '（最常去的是' + top(biz) + '）' : '') + '，旅游到过 ' + tour.length + ' 个地方' + (tour.length ? '（' + top(tour) + '）' : '') +
        (r.abroad && r.abroad.length ? '，出境游 ' + r.abroad.reduce((s2, x) => s2 + x.n, 0) + ' 次（' + r.abroad.map(x => x.place).join('、') + '）' : '') +
        (tv.home ? '；在外地工作的那些年，回老家过年 ' + tv.home + ' 回' : '') + '。'
      : '这一生没有出过远门。';
    return '<div class="panel life-map"><div class="kicker">一生的轨迹</div>' + map.svg +
      '<div class="legend"><i class="h"></i>老家<i class="p"></i>住过的地方（点的大小是住的年数）<i class="d"></i>生活轨迹<i class="td"></i>出差、旅游顺序<i class="t"></i>去过的地方</div>' +
      '<ol class="path-list">' + path.map(p => '<li><span class="a">' + esc(p.span) + '</span>' + esc(p.why) + '</li>').join('') + '</ol>' +
      '<p class="tiny">' + esc(travelLine) + ' 底图是一张示意图，省界由 Natural Earth 的公开数据简化而来；只知道是哪个省的，点在省的中心。</p></div>';
  }

  // ---------- 首页的记录墙 ----------
  // 每走完一段，往 d750.wall 里记一条摘要（最多 100 条）。完整的报告只留最近 15 段（d750.past），更早的在墙上只剩摘要
  const WALL_KEY = 'd750.wall';
  const wallEntry = (r, wid) => ({ wid, no: r.no, name: r.name, prov: r.prov, track: r.track, score: r.score, year: r.yearStart, school: r.school || '', major: r.major || '',
    jobTitle: r.jobTitle || '', workYears: r.workYears, pension: r.pension && r.pension.monthly ? r.pension.monthly : 0, netWorth: r.netWorth, avgH: Math.round(r.avgH),
    retireAge: r.retireAge, title: W.lifeTitle(r).name, achv: W.achievementList(r).length });
  function wallRecords() {
    let wall = load(WALL_KEY, null);
    if (!wall) {
      // 第一次打开：已有的往届纪录抄成摘要（那一些没有 wid，按编号去找完整的报告）
      wall = pastRecords().map(r => Object.assign(wallEntry(r, r.no), { full: r.no }));
      store(WALL_KEY, wall);
    }
    return wall;
  }
  function saveToWall(r) {
    const wall = wallRecords();
    wall.unshift(Object.assign(wallEntry(r, r.wid), { full: r.wid }));
    store(WALL_KEY, wall.slice(0, 100));
  }
  function wallSection() {
    const wall = wallRecords(), past = pastRecords(), st = S.wall || (S.wall = { era: 'all', sort: 'recent', pick: [], show: 24 });
    if (!wall.length) return '';
    st.pick = st.pick.filter(id => wall.some(x => x.wid === id));
    const ERAS = [['all', '全部年份'], ['a', '1977–1989'], ['b', '1990–1999'], ['c', '2000–2009'], ['d', '2010 年以后']];
    const SORTS = [['recent', '最近的在前'], ['score', '按分数'], ['pension', '按月养老金'], ['net', '按净资产'], ['happy', '按幸福']];
    const inEra = x => st.era === 'all' || (st.era === 'a' ? x.year <= 1989 : st.era === 'b' ? x.year <= 1999 : st.era === 'c' ? x.year <= 2009 : x.year >= 2010);
    const key = { score: x => x.score, pension: x => x.pension, net: x => x.netWorth, happy: x => x.avgH }[st.sort];
    const list = wall.filter(inEra).map((x, i) => ({ x, i })).sort((a, b) => key ? key(b.x) - key(a.x) || a.i - b.i : a.i - b.i).map(o => o.x);
    const fullOf = x => past.find(p => (p.wid ? p.wid === x.full : p.no === x.full));
    const shown = list.slice(0, st.show || 24), col = x => '<td class="' + (x.me ? 'me' : '') + '">' + x.v + '</td>';
    const tiles = shown.map(x => {
      const full = fullOf(x), on = st.pick.indexOf(x.wid) >= 0;
      return '<div class="tile walltile' + (on ? ' on' : '') + '">' +
        '<button type="button" class="tmain" data-wall="' + esc(x.wid) + '"' + (full ? '' : ' disabled title="完整的报告只留最近 15 段"') + '><b>' + esc(x.name) + '</b><span class="wtitle">' + esc(x.title) + '</span>' +
        '<span>' + x.year + ' · ' + esc(x.prov) + ' · ' + esc(x.track) + ' ' + x.score + ' 分</span><span>' + esc(x.school || '高中毕业') + (x.major ? ' · ' + esc(x.major) : '') + '</span>' +
        '<span>' + esc(x.jobTitle || '—') + '</span><span class="tiny">' + x.retireAge + ' 岁退休 · 月养老金约 ' + x.pension.toLocaleString('zh-CN') + ' 元 · 净资产 ' + wan(x.netWorth) + ' 元 · 成就 ' + x.achv + ' 个</span></button>' +
        '<button type="button" class="tcmp" data-pick="' + esc(x.wid) + '" aria-pressed="' + on + '">' + (on ? '已选' : '对比') + '</button></div>';
    }).join('');
    const picks = st.pick.map(id => list.find(x => x.wid === id)).filter(Boolean);
    let cmp = '';
    if (picks.length >= 2) {
      const rows = [['高考', x => x.year + ' 年'], ['生源地', x => x.prov], ['分数', x => x.track + ' ' + x.score + ' 分'], ['学校', x => x.school || '高中毕业'], ['专业', x => x.major || '—'],
        ['最后的工作', x => (x.jobTitle || '—') + ' · ' + x.workYears + ' 年'], ['退休', x => x.retireAge + ' 岁'], ['月养老金', x => x.pension.toLocaleString('zh-CN') + ' 元'],
        ['家庭净资产', x => wan(x.netWorth) + ' 元'], ['平均幸福', x => x.avgH + ' / 100'], ['称号', x => x.title], ['成就', x => x.achv + ' 个']];
      cmp = '<div class="kicker" style="margin-top:16px">并排比较</div><div style="overflow:auto;margin-top:6px"><table class="cmp"><thead><tr>' + [{ v: '' }].concat(picks.map(x => ({ me: st.pick.indexOf(x.wid) === 0, v: '<b>' + esc(x.name) + '</b>' }))).map(col).join('') +
        '</tr></thead><tbody>' + rows.map(row => '<tr><td>' + row[0] + '</td>' + picks.map((x, i) => col({ me: i === 0, v: esc(row[1](x)) })).join('') + '</tr>').join('') + '</tbody></table></div>';
    }
    const seg = (cls, items, cur) => '<div class="seg ' + cls + '">' + items.map(x => '<button type="button" data-v="' + x[0] + '" aria-pressed="' + (cur === x[0]) + '">' + x[1] + '</button>').join('') + '</div>';
    return '<section class="panel" id="wall"><h2 style="margin-top:0">记录墙</h2><p class="tiny">走过的 ' + wall.length + ' 段人生。点一张可以再看一次完整的报告；选两三张可以并排比较。只留在这个浏览器里。</p>' +
      '<div class="wallbar"><span class="tiny">高考年份</span>' + seg('era', ERAS, st.era) + '<span class="tiny">排序</span>' + seg('sort', SORTS, st.sort) + '</div>' +
      (list.length ? '<div class="tiles wallgrid">' + tiles + '</div>' : '<p class="hint">这些年份里还没有记录。</p>') +
      (list.length > shown.length ? '<p><button type="button" class="tb" id="wallMore">再看 ' + Math.min(24, list.length - shown.length) + ' 段</button></p>' : '') +
      (cmp || (picks.length === 1 ? '<p class="hint">再选一段，就能并排比较。</p>' : '')) + awardDex() + '</section>';
  }
  // 记录墙上的点按：只换这一块，页面不整个重画，滚动条停在原处
  function bindWall() {
    const el = $('wall');
    if (!el) return;
    el.addEventListener('click', ev => {
      const b = ev.target.closest('button');
      if (!b) return;
      const st = S.wall, redraw = () => { el.outerHTML = wallSection(); bindWall(); };
      if (b.hasAttribute('data-wall')) {
        const x = wallRecords().find(w => w.wid === b.getAttribute('data-wall')), full = x && pastRecords().find(p => (p.wid ? p.wid === x.full : p.no === x.full));
        if (full) renderReport(full);
      } else if (b.hasAttribute('data-pick')) {
        const id = b.getAttribute('data-pick'), i = st.pick.indexOf(id);
        if (i >= 0) st.pick.splice(i, 1); else { if (st.pick.length >= 3) st.pick.shift(); st.pick.push(id); }
        redraw();
      } else if (b.closest('.era')) { st.era = b.getAttribute('data-v'); st.show = 24; redraw(); }
      else if (b.closest('.sort')) { st.sort = b.getAttribute('data-v'); redraw(); }
      else if (b.id === 'wallMore') { st.show = (st.show || 24) + 24; redraw(); }
    });
  }

  // ---------- 退休报告里的三样新东西：称号和成就、这一生的账单、平行时空 ----------
  const ACHV_KEY = 'd750.achv';
  // 称号和这一段解锁的成就。fresh：是刚走完的这一段，新解锁的记进 d750.achv（往届纪录里翻出来的、重走的、平行时空里的都不算新解锁）
  function awardPanel(r, fresh) {
    const all = W.ACHIEVEMENTS, got = W.achievementList(r), ids = got.map(a => a.id);
    const saved = W.mergeAchievementIds(load(ACHV_KEY, []), ids), known = saved.ids, isNew = {};
    if (fresh && saved.added.length) {
      for (const id of saved.added) isNew[id] = true;
      store(ACHV_KEY, known);
    }
    const t = W.lifeTitle(r), previous = all.filter(a => ids.indexOf(a.id) < 0 && known.indexOf(a.id) >= 0), locked = all.filter(a => known.indexOf(a.id) < 0);
    const li = a => {
      const here = ids.indexOf(a.id) >= 0, kept = known.indexOf(a.id) >= 0;
      const note = isNew[a.id] ? '新解锁' : here ? '这一生' : '之前已解锁';
      return '<li class="achv' + (kept ? ' got' : ' lock') + (isNew[a.id] ? ' new' : '') + '"><b>' + esc(a.name) + '</b><span>' + esc(a.desc) + '</span>' + (kept ? '<em>' + note + '</em>' : '') + '</li>';
    };
    return '<div class="panel awards"><div class="kicker">这一生的称号</div><p class="lifetitle">' + esc(t.name) + '</p><p class="tiny">' + esc(t.why) + '。</p>' +
      '<div class="kicker" style="margin-top:18px">本机成就收藏 · ' + known.length + ' / ' + all.length + '</div>' +
      '<p class="tiny">成就会对应这一生的实际经历解锁，并一直保存在这个浏览器里；重开、刷新或走另一段人生都不会清除。</p>' +
      (got.length ? '<ul class="achvs">' + got.map(li).join('') + '</ul>' : '<p class="hint">这一生没有新成就，以前解锁过的仍会保留。</p>') +
      (previous.length ? '<details class="own"><summary>这一生之外，还解锁过 ' + previous.length + ' 个</summary><ul class="achvs">' + previous.map(li).join('') + '</ul></details>' : '') +
      (locked.length ? '<details class="own"><summary>还有 ' + locked.length + ' 个没解锁</summary><ul class="achvs">' + locked.map(li).join('') + '</ul></details>' : '') + '</div>';
  }
  // 成就图鉴（首页）：跨着所有走过的人生
  function awardDex() {
    const known = W.mergeAchievementIds(load(ACHV_KEY, []), []).ids, all = W.ACHIEVEMENTS;
    const li = a => '<li class="achv' + (known.indexOf(a.id) >= 0 ? ' got' : ' lock') + '"><b>' + esc(a.name) + '</b><span>' + esc(a.desc) + '</span></li>';
    const got = all.filter(a => known.indexOf(a.id) >= 0);
    return '<details class="own" style="margin-top:12px"><summary>成就图鉴 · 解锁过 ' + got.length + ' / ' + all.length + '</summary><p class="tiny" style="margin:8px 0 0">对应每一段人生的实际经历解锁，保存在这个浏览器里；重开、刷新或走另一段人生都不会清除，清除网站数据会一起清掉。</p><ul class="achvs">' + got.map(li).join('') + all.filter(a => known.indexOf(a.id) < 0).map(li).join('') + '</ul></details>';
  }
  // 这一生的账单（W.ledgerRows 把两边对平）
  function ledgerPanel(r) {
    const b = W.ledgerRows(r);
    if (!b) return '';
    const wanN = v => v >= 10000 ? wan(v) + ' 元' : Math.round(v).toLocaleString('zh-CN') + ' 元';
    const dedTotal = b.deduct.reduce((a, x) => a + x[2], 0);
    const col = (title, list, total) => {
      const max = Math.max.apply(null, list.map(x => x[2]).concat([1]));
      return '<div class="lcol"><h4>' + title + '<b>' + wan(total) + ' 元</b></h4><ul class="lrows">' + list.map(x =>
        '<li><i style="width:' + Math.max(2, x[2] / max * 100).toFixed(1) + '%"></i><span class="n">' + esc(x[1]) + '</span><span class="v">' + wanN(x[2]) + '<small>' + (x[2] / total * 100).toFixed(0) + '%</small></span></li>').join('') + '</ul></div>';
    };
    return '<div class="panel"><div class="kicker">这一生的账单 · 赚到的钱去哪了</div><p class="tiny">工作以后的钱，一律按 ' + r.dataYear + ' 年物价。进账 − 扣掉的 − 花掉的 = 最后剩下的。首付和房贷里的本金是压在房子里的，不算花掉；房子涨的钱算进账。</p>' +
      '<div class="ledger">' + col('钱从哪来', b.ins, b.inTotal) + col('扣掉的', b.deduct, dedTotal) + col('花掉的', b.rows, b.outTotal) + '</div>' +
      '<p class="lsum">最后剩下 <b>' + wan(b.left) + ' 元</b>：存款 ' + wan(b.savings) + ' 元' + (b.house ? '，房子里自己的 ' + wan(b.house) + ' 元（本钱 ' + wan(b.locked) + (b.houseGain ? '，涨了 ' + wan(b.houseGain) : '') + '）' : '') + '</p></div>';
  }
  // 这一生问过的每一张卡片。往届纪录里不另存一份：replay.choices 里带着标题、年份、岁数和选项，从这里还原
  const cardsOf = r => r.cards || ((r.replay && r.replay.choices) || []).map(c => ({ id: c.id, title: c.t || '', year: c.y, age: c.a, options: (c.o || []).map(x => ({ id: x[0], label: x[1] })), chosen: c.c }));
  // 平行时空：这一生问过的每一张卡片，换一个选法从头重走
  function forkPanel(r) {
    const rp = r.replay, cards = cardsOf(r);
    if (!rp || !rp.seed || !cards.length) return '';
    const list = cards.map((c, i) => ({ c, i })).filter(x => x.c.options && x.c.options.length > 1 && x.c.options.some(o => o.id !== x.c.chosen));
    if (!list.length) return '';
    return '<div class="panel fork-panel" id="forkPanel"><h3 class="fork-title">平行时空 · 如果当时换一个选法</h3>' +
      '<p class="tiny">挑一个当年的抉择换成另一种选法，这段人生会从头重走一遍：那一年以前和你原来走的一样；换了以后，后面原来在同一年也遇到的问题，还按你原来的选法，因为这一步才多出来的抉择按大多数人的选法来。同一个人、同一个分数，只是路口拐了个弯。</p>' +
      '<details class="own"><summary>看看这一生做过的 ' + list.length + ' 个抉择</summary><ol class="forklist">' + list.map(x => {
        const c = x.c, chosen = (c.options.find(o => o.id === c.chosen) || {}).label || c.chosen;
        return '<li><span class="a">' + c.age + ' 岁 · ' + c.year + '</span><b>' + esc(c.title) + '</b><span class="tiny">你选了「' + esc(chosen) + '」</span><span class="alts">' +
          c.options.filter(o => o.id !== c.chosen).map(o => '<button type="button" class="chip" data-fork="' + x.i + '" data-alt="' + esc(o.id) + '">换成「' + esc(o.label) + '」</button>').join('') + '</span></li>';
      }).join('') + '</ol></details><div id="forkOut"></div></div>';
  }
  function forkResult(orig, f, n, alt) {
    const c = cardsOf(orig)[n], was = (c.options.find(o => o.id === c.chosen) || {}).label || c.chosen, now = (c.options.find(o => o.id === alt) || {}).label || alt;
    const pen = x => x.pension && x.pension.monthly ? x.pension.monthly.toLocaleString('zh-CN') + ' 元' : '—';
    const rows = [
      ['学校', orig.school || '高中毕业', f.school || '高中毕业'], ['专业', orig.major || '—', f.major || '—'],
      ['最后的工作', (orig.jobTitle || '—') + ' · ' + orig.workYears + ' 年', (f.jobTitle || '—') + ' · ' + f.workYears + ' 年'],
      ['年收入峰值', wan(orig.peakIncome) + ' 元', wan(f.peakIncome) + ' 元'], ['本人税前收入合计', wan(orig.totalIncome) + ' 元', wan(f.totalIncome) + ' 元'],
      ['预估月养老金', pen(orig), pen(f)], ['家庭净资产', wan(orig.netWorth) + ' 元', wan(f.netWorth) + ' 元'],
      ['家庭', W.familyLabel(orig), W.familyLabel(f)], ['平均幸福', Math.round(orig.avgH) + ' / 100', Math.round(f.avgH) + ' / 100'],
      ['称号', W.lifeTitle(orig).name, W.lifeTitle(f).name]
    ];
    return '<p class="kicker" style="margin-top:14px">' + c.age + ' 岁那年（' + c.year + '），「' + esc(c.title) + '」从「' + esc(was) + '」换成了「' + esc(now) + '」</p>' +
      '<p>' + esc(f.summary) + '</p>' +
      (f.mismatch ? '<p class="tiny">有 ' + f.mismatch + ' 张卡片和原来对不上，从那里起两段都用了自动抉择。</p>' : '') +
      '<div style="overflow:auto"><table class="cmp"><thead><tr><th></th><th>原来的一生</th><th>换了以后</th></tr></thead><tbody>' +
      rows.map(row => '<tr><td>' + esc(row[0]) + '</td><td>' + esc(row[1]) + '</td><td class="me">' + esc(row[2]) + '</td></tr>').join('') + '</tbody></table></div>' +
      '<p class="tiny">平行时空里的成就不算数。</p>';
  }
  async function runFork(r, n, alt, btn) {
    const out = $('forkOut'), seq = (S.forkSeq = (S.forkSeq || 0) + 1);
    if (!out) return;
    btn.disabled = true; out.innerHTML = '<p class="tiny">正在重走这一段人生…</p>';
    const f = await W.replayReport(r.replay, { n, c: alt });
    if (S.forkSeq !== seq || !$('forkOut')) return;
    if (btn) btn.disabled = false;
    $('forkOut').innerHTML = f && !f.badAlter ? forkResult(r, f, n, alt) : '<p class="notice">这一段照原来的走法重走不下来，还是看原来那一份。</p>';
    $('forkOut').scrollIntoView({ block: 'nearest' });
  }

  // ---------- 退休报告 ----------
  // 照着一段往届纪录把它重走一遍（W.replayLife）：开局按存下来的来，走完把报告交出去。alter = { n, c }：第 n 张卡片改选 c（平行时空）
  W.replayReport = async function (rp, alter) {
    if (!rp || !rp.seed || !cfg) return null;
    const r = await W.replayLife(rp, cfg, optsOf({ year: rp.year, mode: rp.mode, custom: rp.custom, talent: rp.talent }), alter);
    if (!r || !r.L.report) return null;
    if (alter && !r.forked) return { badAlter: true };
    return Object.assign(r.L.report, { replay: rp, mismatch: r.mismatch, cards: r.cards, forked: !!r.forked });
  };
  function renderReport(stored, again) {
    S.view = 'report';
    document.body.classList.remove('has-dock');
    document.querySelector('.top').classList.remove('ingame');
    $('main').classList.add('wide');
    cancelAnimationFrame(S.raf);
    const r = stored || (S.life && S.life.report);
    if (!r) return renderHome();
    // 刚走完的这一段：记进往届纪录和记录墙，新解锁的成就也算数
    const fresh = !stored && !again;
    // 从往届纪录打开的那一份留一个引用：按现在的算法重走一遍以后可以回来看
    if (stored && !r.recomputed) S.lastOriginal = stored;
    const peers = stored ? (stored.peers || []) : S.peers.map(pl => pl.report);
    const p = r.pension, s = r.series || [];
    const col = x => '<td class="' + (x.me ? 'me' : '') + '">' + x.v + '</td>';
    // 表头第一格空着：下面每一行的第一格是项目名（生源地、高考……），人名从第二格起
    const head = [{ v: '' }].concat([{ me: true, v: '<b>这一生</b>' }], peers.map(q => ({ v: '<b>' + esc(q.name) + '</b>' })));
    const rows = [
      ['生源地', r.prov].concat(peers.map(q => q.prov)),
      ['高考', r.track + ' ' + r.score + ' 分'].concat(peers.map(q => q.track + ' ' + q.score + ' 分')),
      ['学校', r.school || '高中毕业'].concat(peers.map(q => q.school || '高中毕业')),
      ['专业', r.major || '—'].concat(peers.map(q => q.major || '—')),
      ['最后住在', r.city || r.prov].concat(peers.map(q => q.city || q.prov)),
      ['最后的工作', (r.jobTitle || '—') + ' · ' + r.workYears + ' 年'].concat(peers.map(q => (q.jobTitle || '—') + ' · ' + q.workYears + ' 年')),
      ['年收入峰值（本人）', wan(r.peakIncome) + ' 元'].concat(peers.map(q => wan(q.peakIncome) + ' 元')),
      ['预估月养老金', p.monthly.toLocaleString('zh-CN') + ' 元'].concat(peers.map(q => q.pension.monthly.toLocaleString('zh-CN') + ' 元')),
      ['家庭净资产', wan(r.netWorth) + ' 元'].concat(peers.map(q => wan(q.netWorth) + ' 元')),
      ['家庭', W.familyLabel(r)].concat(peers.map(q => W.familyLabel(q))),
      ['平均幸福', Math.round(r.avgH) + ' / 100'].concat(peers.map(q => Math.round(q.avgH) + ' / 100'))
    ];
    const fork = forkPanel(r);
    const scorePanel = '<div class="panel"><div class="kicker">18 岁那年的分数</div><div style="display:flex;gap:18px;align-items:baseline;flex-wrap:wrap">' +
      '<span class="num" style="font-size:56px;line-height:1">' + r.score + '</span><span class="lead">/ ' + r.fullMark + ' · ' + esc(r.track) + '</span>' +
      '<span class="tiny">全省第 ' + r.rank.toLocaleString('zh-CN') + ' 名 · 前 ' + pct1(r.pct) + '</span><span class="stamp">' + r.yearStart + ' 年 · ' + esc(r.prov) + '</span></div>' +
      '<p class="tiny">在这张报告里，这个分数只占一行。</p></div>';
    const dataPanel = '<div class="panel"><div class="kicker">数据与假设</div><p class="tiny">分数分布、批次线、毕业生人数、起薪、平均工资、退休年龄与计发办法来自公开统计。' +
      (r.assumptions && r.assumptions.length ? '这一段人生用到的模型估计：' + esc(r.assumptions.map(k => W.ASSUMPTION_LABELS[k] || k).join('、')) + '。' : '') +
      (r.pastYear && cfg.history && cfg.history.years[r.examYear] ? (function () { const H = cfg.history.years[r.examYear]; return ' ' + r.examYear + ' 年的高考按当年的录取率录取：全国 ' + H[0] + ' 万人报名' + (H[1] != null ? '，录取 ' + H[1] + ' 万人（' + pct1(H[1] / H[0]) + '）' + (H[2] != null ? '，本科 ' + H[2] + ' 万人' : '') : '') + (H[1] != null && (H[3] & 4) ? '。这一年的录取数是按前后的几年插值估的。' : '。') + '相当于 985 / 211 的层次是按占本科录取的比例估算的，再在这一档里挑一所那年已经有的学校、写那年的校名（是模型挑的，不是真实的录取结果）。1993 年及以前参加工作的人由国家统一分配；工资、开销和房价按当年相对今天的实际水平折算（1978 年的工资只有今天的 3.4%，2000 年的房价只有今天的 36%），再统一成 2026 年的物价；生第二个孩子按当年的生育政策，下岗潮那几年国企职工被裁的风险更高，1998 年停止单位分房。'; })() : '') +
      (r.usedFallback ? ' 这个生源地没有公布一分一段表，分数是按通用分布估的。' : '') + '金额一律按 ' + r.dataYear + ' 年物价计。年收入和累计收入是本人的，家庭净资产是夫妻两个人的（积蓄加房子，减去贷款）；家里的开销随收入走，收入越高存下的比例越大。' + '录取、考公、推免、离职、失业、结婚、离婚、父母离世、配偶收入用的是公开统计。烟、酒、赌的患病率，交通事故、诈骗、火灾、工伤、住院的发生率也是公开统计；这些事多久碰到一回、沾上以后往哪一步走，是按那些统计校准的模型估计。工资随年龄的增长、各类卡片出现的频率、家庭开销、复读提分的分布、弹性退休的增减，仍是模型估计。</p></div>';
    const logPanel = r.log && r.log.length ? '<details class="panel"><summary>这一生的人生纪录（' + r.log.length + ' 条）</summary><ul class="log" style="margin-top:10px">' +
      r.log.slice().reverse().map(x => '<li><span class="a">' + esc(x.tag || x.age + '岁') + '</span>' + esc(x.text) + (x.mark ? '<span class="m' + (x.mark === '-' ? ' neg' : '') + '">' + x.mark + '</span>' : '') +
      (x.fact ? '<div class="fact">' + esc(x.fact.text) + (x.fact.source ? '（' + esc(x.fact.source) + '）' : '') + '</div>' : '') + '</li>').join('') + '</ul></details>' : '';
    $('main').innerHTML = '<div class="report"><p class="kicker">退休报告 · RECORD OF RETIREMENT</p>' +
      '<p class="tiny">No. ' + esc(r.no) + ' · ' + esc(r.prov) + ' · ' + (r.gender === 'm' ? '男' : '女') + '</p>' +
      '<h1>' + esc(r.name) + ' 的一生</h1>' +
      '<p class="lead">' + r.yearStart + ' – ' + r.yearEnd + ' · ' + r.retireAge + ' 岁退休 · 最后住在 ' + esc(r.city || r.prov) + '</p>' +
      '<p>' + esc(r.summary) + '</p>' +
      (r.recomputed ? '<p class="notice">这一份是按现在的算法、照着这一局原来的每一次选择重走了一遍' + (r.mismatch ? '（有 ' + r.mismatch + ' 个选择和原来对不上，从那里起按大多数人的选法走）' : '') + '。同分的人、同省同分的人、同班同学还是原来算的那一份，原来的报告也还在记录墙里。</p>' : '') +
      (r.tags && r.tags.length ? '<p class="tiny">这一生的几个标记：' + esc(r.tags.join(' · ')) + '</p>' : '') +
      (r.talent && r.talent !== '说不上有什么特长' ? '<p class="tiny">特长：' + esc(r.talent) + (r.club ? ' · ' + esc(r.club) : '') + '</p>' : '') +
      (r.rankLine ? '<p class="tiny">读的学校：' + esc(r.rankLine) + '。</p>' : '') +
      '<div class="report-layout"><div class="report-main"><div class="rk">' +
      '<div><b>' + esc(r.school || '高中') + '</b><span>' + r.levelName + (r.major ? ' · ' + esc(r.major) : '') + '</span></div>' +
      '<div><b>' + esc(r.jobTitle || '—') + '</b><span>最后的工作 · 累计工作 ' + r.workYears + ' 年</span></div>' +
      '<div><b>' + wan(r.peakIncome) + ' 元</b><span>本人年收入峰值（' + r.peakAge + ' 岁）</span></div>' +
      '<div><b>' + wan(r.totalIncome) + ' 元</b><span>本人工作这些年的税前收入合计</span></div>' +
      '<div><b>' + p.monthly.toLocaleString('zh-CN') + ' 元</b><span>预估月养老金 · ' + esc(p.type) + '</span></div>' +
      '<div><b>' + wan(r.netWorth) + ' 元</b><span>家庭净资产 · ' + (r.married ? '两个人的' : '自己的') + (r.house ? '积蓄加房子，已减房贷' : '积蓄') + (r.fundWithdrawn ? '（含退休时取出的公积金 ' + wan(r.fundWithdrawn) + ' 元）' : '') + (r.debt > 0 ? ' · 还有 ' + wan(r.debt) + ' 贷款' : '') + '</span></div>' +
      '<div><b>' + W.familyLabel(r) + '</b><span>家庭</span></div>' +
      '<div><b>' + Math.round(r.avgH) + ' / 100</b><span>一生的平均幸福 · 最幸福的一年 ' + r.happiestAge + ' 岁</span></div></div>' +
      lifeMapPanel(r) +
      ledgerPanel(r) +
      '<div class="panel"><div class="kicker">收入曲线</div><p class="tiny">年收入（元）· 按年龄</p>' + W.lineChart([{ points: s.map(x => ({ x: x.age, y: x.income > 0 ? x.income : null })) }], { min: 0, yFormat: W.axisMoney, label: '收入曲线' }) +
      '<div class="kicker">幸福与健康</div><p class="tiny">0–100 · 按年龄</p>' + W.lineChart([{ points: s.map(x => ({ x: x.age, y: x.h })) }, { points: s.map(x => ({ x: x.age, y: x.he })) }], { min: 0, max: 100, label: '幸福与健康' }) +
      '<div class="legend"><i></i>幸福<i class="d"></i>健康</div>' +
      '<div class="kicker">净资产</div><p class="tiny">存款、投资和房子，减去贷款（元）</p>' + W.lineChart([{ points: s.map(x => ({ x: x.age, y: x.net })) }], { yFormat: W.axisMoney, label: '净资产' }) + '</div>' +
      '<div class="panel"><div class="kicker">成年后时间花在哪里</div><p>读书、当兵 ' + r.time.school + ' 年 · 工作 ' + r.time.work + ' 年' + (r.time.grass ? ' · 基层服务 ' + r.time.grass + ' 年' : '') + ' · 待业 ' + r.time.idle + ' 年。工作的那些年：' +
      (r.timeList.length ? r.timeList.map(t => esc(t.name) + ' ' + t.years + ' 年').join(' · ') : '—') + '</p></div>' +
      (r.notes && r.notes.length ? '<div class="panel"><div class="kicker">你留下的几句话</div><ul class="log" style="margin-top:6px">' + r.notes.map(n => '<li><span class="a">' + n.age + '岁</span>' + (n.q ? '<span class="tiny">' + esc(n.q) + '</span><br>' : '') + esc(n.text) + '</li>').join('') + '</ul></div>' : '') +
      (r.mishaps && r.mishaps.length ? '<div class="panel"><div class="kicker">意外与波折</div><ul class="log" style="margin-top:6px">' + r.mishaps.map(n => '<li><span class="a">' + n.age + '岁</span>' + esc(n.text) + '</li>').join('') + '</ul></div>' : '') +
      (r.classmates && r.classmates.length ? '<div class="panel"><div class="kicker">高中同班同学 · 退休时都在哪儿</div><ul class="log" style="margin-top:6px">' + r.classmates.map(c => '<li><span class="a">' + esc(c.name) + '</span>' + c.track + ' ' + c.score + ' 分 · ' + esc(c.school || '高中') + (c.major ? ' · ' + esc(c.major) : '') + ' · ' + esc(c.job || '—') + (c.city ? ' · ' + esc(c.city) : '') + '</li>').join('') + '</ul></div>' : '') +
      (peers.length ? '<div class="panel"><div class="kicker">同样的分数，不同的人生</div><p class="tiny">四个人和你得分率相同、生源地不同。没有人选择过自己在哪里考试。</p>' +
      '<div style="overflow:auto"><table class="cmp"><thead><tr>' + head.map(col).join('') + '</tr></thead><tbody>' + rows.map(row => '<tr><td>' + esc(row[0]) + '</td>' + row.slice(1).map((v, i) => col({ me: i === 0, v: esc(v) })).join('') + '</tr>').join('') + '</tbody></table></div></div>' : '') +
      samePanel(r) +
      dataPanel + logPanel + '</div><aside class="report-side" aria-label="这一生的称号、分数与平行时空">' + awardPanel(r, fresh) + scorePanel + fork + '</aside></div>' +
      '<div class="rows" style="margin:18px 0"><button class="btn" id="homeBtn">回到主页</button><button class="btn" id="againBtn">再来一次</button>' + (r.recomputed ? '<button class="btn ghost" id="origBtn">看原来那一份</button>' : stored && r.replay && r.replay.seed ? '<button class="btn ghost" id="recalcBtn">按现在的算法重走一遍</button>' : '') + '<button class="btn ghost" id="shareBtn">分享这一生</button><button class="btn ghost" id="copyBtn">复制这段人生</button></div></div>';
    $('homeBtn').addEventListener('click', renderHome);
    $('againBtn').addEventListener('click', () => startLife());
    $('shareBtn').addEventListener('click', () => { if (W.openShare) W.openShare(r); });
    $('copyBtn').addEventListener('click', () => {
      const t = r.summary + '预估月养老金约 ' + p.monthly + ' 元。「750分之1」';
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => flash('已复制'), () => flash('复制失败，请手动选择文字'));
    });
    if ($('recalcBtn')) $('recalcBtn').addEventListener('click', async () => {
      const b = $('recalcBtn');
      b.disabled = true; b.textContent = '重走中…';
      const rep = await W.replayReport(r.replay);
      if (!rep || !$('recalcBtn')) { b.disabled = false; b.textContent = '按现在的算法重走一遍'; flash('这一段照原来的走法重走不下来，还是看原来那一份。'); return; }
      // 旁人（同分的人、同省同分的人、同班同学）还是原来算的那一份
      Object.assign(rep, { no: r.no, peers: r.peers || [], classmates: r.classmates || [], same: r.same || [], recomputed: true });
      renderReport(rep, true);
    });
    if ($('origBtn')) $('origBtn').addEventListener('click', () => { if (S.lastOriginal) renderReport(S.lastOriginal); });
    document.querySelectorAll('[data-fork]').forEach(b => b.addEventListener('click', () => runFork(r, Number(b.getAttribute('data-fork')), b.getAttribute('data-alt'), b)));
    if (!stored && !again) {
      const past = pastRecords();
      const wid = r.no + '-' + Date.now().toString(36);
      const rec = Object.assign({}, r, { model: 2, wid, series: s, peers, incomes: s.map(x => x.income), same: (r.same || []).map(q => Object.assign({}, q, { incomes: q.incomes })) });
      delete rec.cards;    // 问过的卡片从 replay.choices 还原，不另存
      past.unshift(rec);
      store('d750.past', past.slice(0, 15));
      saveToWall(Object.assign({}, r, { wid }));
    }
    window.scrollTo(0, 0);
  }

  // ---------- 启动 ----------
  (function boot() {
    const savedTheme = load('d750.theme', null);
    if (savedTheme === 'dark' || (!savedTheme && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.classList.add('dark');
    $('themeBtn') && document.getElementById('themeBtn').addEventListener('click', () => {
      const dark = document.documentElement.classList.toggle('dark');
      store('d750.theme', dark ? 'dark' : 'light');
    });
    const saved = load('d750.settings', null);
    if (saved) { if (saved.yearMs) S.yearMs = migrateLen(saved.yearMs); S.own = saved.own || null; if (saved.examYear) S.examYear = Number(saved.examYear); }
    S.mode = load('d750.mode', 'random');
    S.custom = load('d750.custom', null);
    document.getElementById('main').innerHTML = '<p class="empty">正在准备……</p>';
    loadData().then(() => {
      if (!S.dataLoaded) {
        document.getElementById('main').innerHTML = '<p class="empty">数据没有加载成功。请刷新一次页面；还不行的话，关掉这个页面重新打开。</p>';
        return;
      }
      renderHome();
    }).catch(err => { console.error(err); document.getElementById('main').innerHTML = '<p class="empty">数据没有加载成功。请刷新一次页面再试。</p>'; });
  })();
})(window.D750);

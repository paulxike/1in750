window.D750 = window.D750 || {};
(function (W) {
  // 家庭那一栏：已婚（有孩子的话写几个）、离异、未婚。放在模块这一层：刷新以后直接点开往届纪录时也要有
  W.familyLabel = r => r.married ? (r.children ? '已婚 · ' + r.children + ' 个孩子' : '已婚') : r.divorced ? '离异' : '未婚';
  W.buildReport = function (L) {
    const c = L.cand, cfg = L.cfg, pen = W.computePension(L);
    const s = L.series.filter(x => x.income > 0);
    const peak = s.reduce((a, x) => x.income > a.income ? x : a, s[0] || { income: 0, age: 0 });
    const happiest = L.series.reduce((a, x) => x.h > a.h ? x : a, L.series[0] || { h: 0, age: 0 });
    const avg = k => L.series.length ? L.series.reduce((a, x) => a + x[k], 0) / L.series.length : 0;
    const totalIncome = s.reduce((a, x) => a + x.income, 0);
    const schoolPhases = ['bachelor', 'college', 'master', 'phd', 'prep', 'civil', 'abroad', 'army'];
    const time = { school: 0, work: 0, idle: 0, grass: 0 }, focusTime = {};
    for (const y of L.years || []) {
      if (schoolPhases.indexOf(y.phase) >= 0) time.school++;
      else if (y.phase === 'work') { time.work++; focusTime[y.focus] = (focusTime[y.focus] || 0) + 1; }
      else if (y.phase === 'grass') time.grass++;
      else time.idle++;
    }
    const timeList = Object.keys(focusTime).map(k => ({ name: (W.FOCUS_WORK.find(f => f.id === k) || { name: '均衡' }).name, years: focusTime[k] })).sort((a, b) => b.years - a.years);
    const levelName = { highschool: '高中', college: '专科', bachelor: '本科', master: '硕士', phd: '博士' }[L.edu.level] || '高中';
    const schName = W.schoolLabel(L.edu.school) || (L.edu.level === 'highschool' ? '' : W.TIER_NAME[L.edu.tier]);
    const school = L.edu.level === 'phd' ? schName + ' · 博士' : L.edu.level === 'master' ? schName + ' · ' + (L.edu.masterFrom === '海外' ? '海外硕士' : '硕士') : schName;
    const job = L.job, jobChanges = (L.flags.jobChanges || 0) + (L.flags.laid ? 1 : 0) + (job && job.sector === 'flex' ? 1 : 0);
    const lastYears = job ? Math.max(1, L.year - job.startYear + 1) : 0;
    const whereNow = L.city ? '，在' + L.city : '';
    const jobLine = !job ? '没能稳定地工作。'
      : job.sector === 'public' ? (job.kind === 'teacher' ? '当了老师，有编制' : '考上公务员') + '，在体制内干了 ' + lastYears + ' 年。'
      : job.track === 'soe' ? '进了国企，最后做到' + job.title + whereNow + '。'
      : job.track === 'doctor' ? '当了' + job.title + whereNow + '。'
      : job.track === 'nurse' ? '当了' + job.title + whereNow + '。'
      : job.track === 'teacher' ? '在学校当了老师，最后是' + job.title + whereNow + '。'
      : job.track === 'research' ? '在科研院所做研究，最后是' + job.title + whereNow + '。'
      : job.track === 'ngo' ? '在公益组织做事，最后是' + job.title + whereNow + '。'
      : job.track === 'police' ? '当了警察，最后是' + job.title + whereNow + '。'
      : job.tag === '转业安置' ? '在部队干了几年，转业进了机关，最后是' + job.title + '。'
      : job.track === 'officer' ? '在部队干到了' + job.title + '。'
      : job.sector === 'soe' ? '在单位里做到了' + job.title + whereNow + '。'
      : job.biz ? (job.biz.big ? '自己创业做大了，成了一家企业。' : '自己做了点小生意，一直做到退休。')
      : job.track === 'faculty' ? '在高校当老师' + (job.tenured ? '，评上了副教授' : '') + '。'
      : job.track === 'postdoc' ? '出了站还在做博士后。'
      : job.jobs === W.GIG_JOBS ? '被裁以后靠跑网约车、送外卖过日子。'
      : job.sector === 'flex' ? '后来自己干，成了' + job.title + '。'
      : '最后一份工作是' + job.title + whereNow + '。';
    const familyLine = L.family.married
      ? ('结了婚，' + (L.family.children ? '有 ' + L.family.children + ' 个孩子。' : '没有孩子。'))
      : L.flags.divorced ? '结过婚，后来离了，现在一个人。' : '没有结婚。';
    const where = c.urban ? '的城市' : '的县城';
    const majorName = L.edu.major ? L.edu.major.name : '';
    const eduLine = L.edu.level === 'highschool' ? '高中毕业后开始工作。'
      : L.flags.gongfei ? '读了公费师范生。'
      : (L.flags.abroadUg && L.edu.level === 'bachelor') ? '本科在国外读。'
      : L.edu.level === 'phd' ? (L.edu.majorFrom && L.edu.majorFrom !== majorName ? '本科读了' + L.edu.majorFrom + '，跨考读了' + schName + '的' + majorName : '读了' + schName + '的' + majorName) + '，一路读到博士' + (L.edu.phd ? '（' + L.edu.phd.via + '）' : '') + '。' + (L.flags.bizClosed ? '中间创过一次业。' : '')
      : L.edu.majorFrom && L.edu.majorFrom !== majorName ? '本科读了' + L.edu.majorFrom + '，跨考读了' + schName + '的' + majorName + '（硕士）。'
        : '读了' + school + '的' + majorName + '。';
    const summary = '在' + c.prov.name + where + '长大，' + L.baseYear + ' 年高考 ' + c.track.name + ' ' + c.score + ' 分，全省第 ' + c.rank.toLocaleString('zh-CN') + ' 名。' + eduLine +
      (L.flags.veteran ? '大学期间去当了两年兵。' : '') + (time.grass ? '毕业后去基层服务了两年。' : '') +
      jobLine + familyLine + (L.flags.gambleBroke ? '中间赌输光过一次积蓄。' : '') + L.retireAge + ' 岁退休，工作 ' + time.work + ' 年。';
    // 意外与波折：小住院只留花得多、动了手术的；同一种事最多留四条（头一条和最后三条），免得赌的那几年把别的都挤掉
    const mishapList = (() => {
      const all = (L.mishaps || []).filter(x => x.kind !== 'hospital' || x.loss >= 10000 || /手术|支架/.test(x.text)), by = {};
      for (const x of all) (by[x.kind === 'gambleBroke' ? 'gamble' : x.kind] = by[x.kind === 'gambleBroke' ? 'gamble' : x.kind] || []).push(x);
      const out = [];
      for (const k of Object.keys(by)) { const g = by[k]; for (const x of (g.length <= 4 ? g : g.slice(0, 1).concat(g.slice(-3)))) out.push(x); }
      return out.sort((a, b) => a.age - b.age || a.year - b.year).slice(-16);
    })();
    return {
      no: c.prov.code + '-' + L.baseYear + '-' + (W.hashSeed(L.seed) % 900 + 100),
      name: c.name, gender: c.gender, prov: c.prov.name, urban: c.urban, q: c.q, hs: c.hs,
      track: c.track.name, score: c.score, fullMark: c.prov.fullMark || 750, rank: c.rank, pct: c.pct,
      yearStart: L.baseYear, yearEnd: L.year, retireAge: L.retireAge, elastic: L.elastic || 0,
      examYear: L.baseYear, pastYear: !!(W.isPastYear && W.isPastYear(L)),
      levelName, school, major: L.edu.major ? L.edu.major.name : '', wanted: L.edu.wanted || '',
      city: L.city, cityTier: L.cityTier,
      rankLine: L.edu.school && L.edu.school.name && !L.edu.school.today ? W.rankLine(cfg, L.edu.school.name) : '',
      jobTitle: job ? job.title : '', sector: job ? job.sector : '',
      tags: [L.flags.veteran && '退伍', L.flags.gongfei && '公费师范生', L.flags.uniform && ({ officer: '军校出身', police: '警校出身', xuandiao: '选调生', tegang: '特岗教师', ruraldoc: '免费医学生' })[L.flags.uniform], L.flags.party >= 2 && '党员', L.flags.qiangji && '强基计划', L.flags.coop && '中外合作办学', time.grass && '基层项目', L.flags.ptDone && '在职硕士', L.flags.laid && '被裁过', L.flags.divorced && '离过婚', L.flags.car && '有车', L.edu.level === 'phd' && '博士', (L.flags.bizClosed || (job && job.biz)) && '创过业', job && job.track === 'faculty' && '高校教师', job && job.track === 'postdoc' && '博士后', L.flags.side && '做过副业', L.flags.quitSmoke && '戒过烟', L.flags.quitDrink && '戒过酒', L.flags.duiCriminal && '醉驾获过刑', L.flags.gambleBroke && '赌输光过积蓄', L.flags.scammed && '被骗过', L.flags.clubStar, L.edu.majorFrom && '跨专业读研', L.flags.repeats && (L.flags.repeats > 1 ? '复读过 ' + L.flags.repeats + ' 年' : '复读过一年')].concat(L.flags.waveTags || []).filter(Boolean),
      notes: L.notes || [],
      workYears: time.work, pensionYears: pen.years, jobChanges,
      firstIncome: s.length ? s[0].income : 0, peakIncome: peak.income, peakAge: peak.age, totalIncome,
      pension: pen, netWorth: W.netWorth(L), savings: Math.round(L.money.savings), debt: Math.round(L.money.debt),
      // 退休时从公积金账户里取出来的钱（已经并进存款）
      fundWithdrawn: L.fund && L.fund.withdrawn ? L.fund.withdrawn : 0,
      ledger: L.ledger ? Object.assign({}, L.ledger) : null,
      house: L.money.house ? { value: W.houseValue(L), balance: Math.round(L.money.house.balance) } : null,
      married: !!L.family.married, divorced: !!L.flags.divorced, partner: L.family.partner, children: L.family.children,
      talent: (W.TALENT_BY[L.cand.talent] || {}).name || '', club: L.flags.club && W.CLUBS[L.flags.club] ? W.CLUBS[L.flags.club].name : '',
      // 社团里的高光（学生会骨干、优秀志愿者……）、比赛拿没拿过国赛的奖：成就用
      clubStar: L.flags.clubStar || '', awardNat: (L.flags.awards || []).some(x => x.level === '国赛'),
      st: { he: Math.round(L.st.he), h: Math.round(L.st.h), k: Math.round(L.st.k), s: Math.round(L.st.s) },
      avgH: avg('h'), avgHe: avg('he'), happiestAge: happiest.age,
      time, timeList, summary, series: L.series, log: L.log,
      mishaps: mishapList,
      // 本科读的哪儿（读过研的，school 那一项后面带着「· 硕士」）、录取通知书上的注记、第一年高考的分数、重大抉择
      ug: { school: schName, major: L.edu.majorFrom || (L.edu.major && L.edu.major.name) || '', note: L.edu.admitNote || '' },
      firstScore: c.firstScore != null && c.firstScore !== c.score ? c.firstScore : null, firstYear: c.firstYear || null,
      decisions: W.lifeDecisions(L),
      // 一生的轨迹（退休报告里的地图）：每一阶段在哪儿，去过哪些地方
      path: W.lifePath(L), trips: W.tripList(L), tripRoute: W.tripRoute(L), abroad: W.tripList(L, 'abroad'), travel: L.travel ? Object.assign({}, L.travel) : null,
      usedFallback: c.usedFallback, assumptions: cfg.assumptionKeys, dataYear: cfg.dataYear
    };
  };
  // ---------- 一生的轨迹 ----------
  // 地图的坐标和 geo/china.json 同一个投影：x =（经度 − x0）× k × 100，y =（y0 − 纬度）× 100
  W.geoProject = function (cfg, lon, lat) {
    const p = cfg && cfg.geoChina && cfg.geoChina.projection;
    return p ? [Math.round((lon - p.x0) * p.k * 100), Math.round((p.y0 - lat) * 100)] : null;
  };
  // 一个地方在地图上的位置：城市用城市的坐标；「省内地级市」「河南（县城）」这类只知道省的，点在省的中心；国外的和找不到的不点
  W.geoOf = function (cfg, city, prov) {
    const G = cfg && cfg.geoChina, C = cfg && cfg.geoCities && cfg.geoCities.cities;
    if (!G || !C) return null;
    if (city && C[city]) return { x: C[city][0], y: C[city][1], exact: true };
    if (/海外|国外/.test(city || '')) return null;
    const m = /^(.+?)（(地级市|县城)）$/.exec(city || '');
    const p = (m && m[1]) || prov || (city && W.CITY_PROV && W.CITY_PROV[city]) || '';
    const pr = G.provinces.find(x => x.name === p || x.full === p);
    return pr ? { x: pr.c[0], y: pr.c[1], exact: false, sub: m ? m[2] : /地级市/.test(city || '') ? '地级市' : '', prov: pr.name } : null;
  };
  // 地图上两点之间隔着多少公里
  W.geoKm = function (cfg, a, b) {
    if (!a || !b) return 0;
    const p = cfg.geoChina.projection, k = p.k, lat = a[1] / 100;
    const dx = (b[0] - a[0]) / 100 / k * Math.PI / 180 * Math.cos(lat * Math.PI / 180), dy = (b[1] - a[1]) / 100 * Math.PI / 180;
    return Math.round(Math.sqrt(dx * dx + dy * dy) * 6371);
  };
  const PLACE = p => !p ? '' : p.kind === 'home' ? p.prov + (p.urban ? '的城市' : '的县城或乡村') : p.exact ? p.city : p.prov + (p.sub === '县城' ? '的县城' : p.sub === '地级市' ? '的地级市' : '省内');
  const SPAN = p => p.from >= p.to ? p.from + ' 岁' : (p.from <= 0 ? p.to + ' 岁前' : p.from + '～' + p.to + ' 岁');
  const STUDY = ['bachelor', 'college', 'master', 'phd'];
  // 一生的轨迹：每一年在哪儿（series 里的 city）合成一段一段的。第一段是 18 岁以前的老家（只知道是哪个省），
  // 之后按读书、工作分开（在同一个城市读了书又留下来工作的，是两段）；每一段带着它在地图上的位置
  W.lifePath = function (L) {
    const s = (L.series || []).filter(x => x.city !== undefined && x.phase !== 'score');
    if (!s.length) return null;
    const cfg = L.cfg, segs = [];
    let cur = null;
    for (const x of s) {
      const ph = x.mid || x.phase, kind = ph === 'work' ? 'work' : STUDY.indexOf(ph) >= 0 ? 'study' : 'other';
      const key = kind + '|' + (x.city || '') + '|' + (x.cityProv || '');
      if (!cur || cur.key !== key) { cur = { key, kind, city: x.city || '', prov: x.cityProv || '', from: x.age, to: x.age, phases: {} }; segs.push(cur); }
      cur.to = x.age; cur.phases[ph] = true;
    }
    if (segs.length) segs[segs.length - 1].to = Math.max(segs[segs.length - 1].to, L.retireAge || segs[segs.length - 1].to);
    const mk = o => {
      const p = Object.assign({ pos: null, exact: false, sub: '' }, o);
      p.pos = W.geoOf(cfg, p.city, p.prov);
      if (p.pos) { p.exact = !!p.pos.exact; p.sub = p.pos.sub || ''; p.prov = p.pos.prov || p.prov; }
      p.years = p.to - p.from + 1;
      p.place = PLACE(p);
      p.span = SPAN(p);
      return p;
    };
    const out = [mk({ kind: 'home', city: '', prov: L.cand.prov.name, from: 0, to: 18, urban: L.cand.urban })];
    let worked = false, studied = false;
    for (const g of segs) {
      const prov = g.prov || (g.city && W.CITY_PROV && W.CITY_PROV[g.city]) || L.cand.prov.name;
      const p = mk({ kind: g.kind, city: g.city, prov, from: g.from, to: g.to });
      const ps = Object.keys(g.phases), post = ps.some(x => x === 'master' || x === 'phd');
      if (p.kind === 'study') p.why = studied ? (post ? '回学校读研' : '接着读书') : '去' + p.place + (ps.indexOf('college') >= 0 ? '上专科' : '上大学');
      else if (p.kind === 'work') {
        const prev = out[out.length - 1], stayed = prev && prev.place === p.place, wasHere = out.some(x => x.kind === 'work' && x.place === p.place);
        if (stayed) p.why = worked ? (prev.kind === 'gap' || prev.kind === 'other' ? '留在' + p.place + '，重新工作' : '留在' + p.place + '继续工作') : '留在' + p.place + '工作';
        else if (wasHere) p.why = '回到' + p.place + '工作';
        else p.why = worked ? '搬到' + p.place : '到' + p.place + '工作';
      }
      else {
        // 备考、待业、当兵、基层服务：还在原来那个城市就是「留下」，换了地方就是「回到」
        const NAMES = { prep: '备考', civil: '考编', gap: '待业', army: '当兵', grass: '基层服务' }, what = ps.map(x => NAMES[x] || '').filter(Boolean);
        const q = out[out.length - 1];
        p.why = (q && q.place === p.place ? '留在' : '回到') + p.place + (what.length ? '（' + what.join('、') + '）' : '');
      }
      out.push(p);
      if (p.kind === 'work') worked = true;
      if (p.kind === 'study') studied = true;
    }
    out[0].to = out.length > 1 ? out[1].from : 18;
    out[0].years = out[0].to; out[0].span = out[0].to + ' 岁前';
    out[0].why = '在' + out[0].place + '长大';
    // 连着两段是同一种、又在同一个地方的并成一段（比如在同一个城市读了专科又升本）
    const merged = [];
    for (const p of out) {
      const q = merged[merged.length - 1];
      if (q && q.kind === p.kind && q.place === p.place) { q.to = p.to; q.years = q.to - q.from + 1; q.span = SPAN(q); }
      else merged.push(p);
    }
    return merged;
  };
  // 轨迹落到地图上：同一个地方的几段（读书、工作）合成一个点，几年加在一起
  W.pathPoints = function (path) {
    const pts = [];
    for (const p of path || []) {
      if (!p.pos) continue;
      // 同一个地方的几段（读书、工作、备考）合成一个点，几年加在一起；老家单独算
      const q = pts.find(x => x.x === p.pos.x && x.y === p.pos.y);
      if (q) { q.years += p.years; q.to = p.to; q.span = q.from + '～' + q.to + ' 岁'; }
      else pts.push({ x: p.pos.x, y: p.pos.y, kind: p.kind, place: p.place, why: p.why, from: p.from, to: p.to, years: p.years, span: p.kind === 'home' ? p.span : p.from + '～' + p.to + ' 岁', exact: p.exact });
    }
    return pts;
  };
  // 去过哪些地方：出差、旅游各几次（回家的不点在地图上，老家本来就是起点）；kinds 是 'abroad' 时汇总出境游
  W.tripList = function (L, kinds) {
    const agg = {};
    for (const t of L.trips || []) {
      if (kinds === 'abroad') { if (t.kind === 'abroad') agg[t.city] = (agg[t.city] || 0) + 1; continue; }
      if (t.kind === 'home' || t.kind === 'abroad' || !t.city) continue;
      const a = agg[t.city] = agg[t.city] || { city: t.city, prov: t.prov || '', n: 0, tour: 0, biz: 0, pos: W.geoOf(L.cfg, t.city, t.prov) };
      a.n++; if (t.kind === 'tour') a.tour++; else if (t.kind === 'biz') a.biz++;
    }
    const out = Object.keys(agg).map(k => kinds === 'abroad' ? { place: k, n: agg[k] } : agg[k]).filter(x => kinds === 'abroad' || x.pos);
    out.sort((a, b) => b.n - a.n || String(a.city || a.place || '').localeCompare(String(b.city || b.place || ''), 'zh'));
    return out;
  };
  // 出差、旅游按趟连线：单站行程从居住地出发再回去；同一趟的多站行程才在目的地之间连续
  W.tripRoute = function (L) {
    const out = [], series = L.series || [];
    const push = p => {
      if (!p || !p.pos) return;
      const q = out[out.length - 1];
      if (!q || q.pos.x !== p.pos.x || q.pos.y !== p.pos.y) out.push(p);
    };
    const stay = t => {
      const rec = series.find(x => x.age === t.age && x.city) || series.slice().reverse().find(x => x.age <= t.age && x.city);
      const city = rec && rec.city || '';
      return { city: city || '居住地', pos: W.geoOf(L.cfg, city, rec && rec.cityProv) };
    };
    let group = [], tid = null;
    const flush = () => {
      if (!group.length) return;
      const home = stay(group[0]);
      push(home);
      for (const t of group) push({ city: t.city, pos: W.geoOf(L.cfg, t.city, t.prov) });
      push(home);
      group = [];
    };
    for (const t of L.trips || []) {
      if (t.kind === 'home' || t.kind === 'abroad' || !t.city) continue;
      if (tid !== null && t.tid !== tid) flush();
      tid = t.tid == null ? null : t.tid;
      if (tid === null) flush();
      group.push(t);
    }
    flush();
    return out;
  };
  // ---------- 重大抉择 ----------
  // 主流程里每问一张卡片，就把选了什么记在 L.decisions 上（不动随机数，存档重放时也一样记）。
  // prev 是问之前纪事里的最后一句（非时代事件）：一年结束前时代事件会按月份插回纪事，按下标找会错位，按这一句找才稳
  W.noteDecision = function (L, card, r) {
    if (!card || !card.id || r == null || card.id === 'pause' || card.id === 'writenote') return;
    const opt = (card.options || []).find(o => o.id === r);
    const log = L.log || [];
    let prev = null;
    for (let i = log.length - 1; i >= 0; i--) if (log[i] && !log[i].era && !log[i].dated) { prev = log[i]; break; }
    (L.decisions = L.decisions || []).push({ id: card.id, c: r, age: L.age, year: L.year, title: card.title || '', label: opt ? opt.label : String(r), prev });
  };
  // 哪些卡片算重大抉择、叫什么、有多重要（1 最重要，4 只有空位才放）。skip 里的选项是「没做」，不占版面；
  // title 为真时用卡片自己的标题；re 是结果那一句里该有的字（没有就取紧接着的那一句）
  const DECIDE = {
    path: { name: '出分以后', rank: 1, re: /复读|找活干|签证/ }, priority: { name: '志愿', rank: 1 }, strategy: { name: '志愿', rank: 1 }, major: { name: '志愿', rank: 1 }, gongfei: { name: '志愿', rank: 1 },
    early: { name: '提前批和特殊类型', rank: 2, skip: ['none'], re: /录取结果|校测/ }, party: { name: '入党', rank: 4, skip: ['no'], re: /入党申请书/ },
    campusLoan: { name: '校园贷', rank: 3, skip: ['no'] }, bankcard: { name: '出借银行卡', rank: 3, skip: ['no'] }, mental: { name: '心理健康', rank: 3, title: true },
    demob: { name: '转业', rank: 2 }, ruralStay: { name: '定向服务期满', rank: 3 },
    admit: { name: '录取通知书', rank: 1, re: /读了|复读/ }, fail: { name: '没有等到录取通知书', rank: 1, re: /复读|找活干|再考/ },
    army: { name: '征兵', rank: 2, skip: ['no'], re: /入伍|当兵|军营|复学/ }, transfer: { name: '转专业', rank: 1, skip: ['no'], re: /转到/ }, graduate: { name: '最后一年', rank: 1, re: /考研|推免|直博|公务员|国考|行测|编制|备考|找工作|分配|专升本|基层|国外|准备了/ }, cross: { name: '跨考', rank: 1, skip: ['stay'], re: /跨考/ },
    second: { name: '二战', rank: 2 }, third: { name: '三战', rank: 2 }, civilAgain: { name: '考编', rank: 2 }, sbld: { name: '硕博连读', rank: 2 }, masterGrad: { name: '硕士毕业以后', rank: 1 }, grassEnd: { name: '基层服务期满', rank: 2 },
    firstJob: { name: '第一份工作', rank: 1, re: /开始做|分配通知|个体户/ }, careerStart: { name: '毕业去向', rank: 1, re: /开始做|实习生|休整一年|自由职业/ }, south: { name: '南下深圳', rank: 1, re: /上了南下的火车|留在了原地/ }, startup: { name: '创业', rank: 1, skip: ['no'], re: /公司|副业|生意|执照|店/ }, bizFail: { name: '生意做不下去了', rank: 2 }, switch: { name: '换个行当', rank: 3, skip: ['no'] }, civilMid: { name: '在职考编', rank: 2, skip: ['stay'] }, jobchange: { name: '跳槽', rank: 3, skip: ['stay'] }, parttimeMaster: { name: '在职研究生', rank: 3, skip: ['no'] },
    minor: { name: '辅修与双学位', rank: 4, skip: ['no'], re: /双学位|旁听/ }, exchange: { name: '交流机会', rank: 4, skip: ['no'], re: /交换|线上/ }, internalMove: { name: '内部转岗', rank: 3, skip: ['stay'], re: /转了岗|留在原岗/ }, relocate: { name: '跨城迁移', rank: 3, skip: ['stay'], re: /搬到了|留在现在/ }, overtime: { name: '加班与边界', rank: 3, re: /优先级|扛过|按时下班/ }, parentingSplit: { name: '育儿分工', rank: 2, re: /孩子|育儿嫂|老人/ }, schoolChoice: { name: '孩子上学', rank: 3, re: /小学|上学/ }, emergencyFund: { name: '第一笔积蓄', rank: 4, re: /应急金|上课|消费/ }, prepayMortgage: { name: '房贷安排', rank: 3, re: /提前还|现金|转贷/ }, chronicPlan: { name: '慢性病管理', rank: 3, re: /治疗|作息|体检报告/ }, parentsNear: { name: '父母住在附近', rank: 3, re: /住处|回家|多寄/ }, retireWork: { name: '退休以后', rank: 2, re: /返聘|教书|生意|家人|旅行/ },
    jointTraining: { name: '联合培养', rank: 2, title: true }, researchTransfer: { name: '科研转化', rank: 2, title: true }, degreeRequired: { name: '学历门槛', rank: 2, title: true, skip: ['decline'] }, industryOffer: { name: '风口行业', rank: 1, title: true, skip: ['stay'] }, companyRestructure: { name: '公司重组', rank: 2, title: true }, newVenture: { name: '内部新业务', rank: 2, title: true, skip: ['stay'] }, policyShift: { name: '行业转向', rank: 1, title: true }, familyBusiness: { name: '家族生意', rank: 1, title: true, skip: ['decline'] }, workVisible: { name: '作品被看见', rank: 3, title: true, skip: ['ignore'] }, megaProject: { name: '重大工程', rank: 2, title: true, skip: ['decline'] }, partnerMove: { name: '伴侣迁居', rank: 2, title: true }, buyHukou: { name: '异地落户', rank: 2, title: true, skip: ['decline'] }, returnHome: { name: '回乡发展', rank: 2, title: true, skip: ['stay'] }, immigrate: { name: '海外与移民', rank: 1, title: true, skip: ['decline'] }, disasterMove: { name: '灾后迁居', rank: 1, title: true, skip: ['wait'] }, prenup: { name: '婚前财产', rank: 2, title: true, skip: ['postpone'] }, partnerBiz: { name: '伴侣创业', rank: 2, title: true, skip: ['oppose'] }, careSpouse: { name: '长期照护', rank: 2, title: true }, kidPath: { name: '子女升学', rank: 2, title: true }, adopt: { name: '领养', rank: 1, title: true, skip: ['later', 'no'] }, legacy: { name: '老房子', rank: 3, title: true }, legalDispute: { name: '合同纠纷', rank: 3, title: true, skip: ['drop'] }, patent: { name: '专利与版权', rank: 3, title: true }, viral: { name: '网络关注', rank: 3, title: true, skip: ['ignore'] }, volunteer: { name: '公益行动', rank: 4, title: true, skip: ['decline'] }, communityLead: { name: '社区事务', rank: 4, title: true, skip: ['decline'] }, retireMove: { name: '退休迁居', rank: 2, title: true },
    marriage: { name: '结婚', rank: 1, skip: ['later'], re: /结了婚|分开了|散了/ }, marriageCrisis: { name: '家里吵得厉害', rank: 2 }, child: { name: '要不要孩子', rank: 1, skip: ['later'], re: /出生|孩子/ }, child2: { name: '第二个孩子', rank: 2, skip: ['no'], re: /出生|孩子/ }, house: { name: '买房', rank: 2, re: /买|房|贷/ }, car: { name: '买车', rank: 4, skip: ['no'] },
    layoff: { name: '岗位没了', rank: 1, title: true, re: /下家|考编|零工|小生意|歇|自己干|投简历|跑单|三轮/ }, parents: { name: '父母住院', rank: 3, title: true }, health: { name: '体检', rank: 3 }, elastic: { name: '退休', rank: 2, re: /退/ }, postdocEnd: { name: '博士后出站', rank: 3 }, tenureFail: { name: '高校考核', rank: 3 },
    team: { name: '学校的战队', rank: 4, skip: ['no'] }, club: { name: '社团', rank: 4, skip: ['none'] }, lab: { name: '进课题组', rank: 4, skip: ['no'] }, parttime: { name: '兼职', rank: 4, skip: ['no'] }, love: { name: '恋爱', rank: 4, skip: ['no'] }
  };
  // 九次时代的机会：卡片是在那一年那一个月问的，选了以后那句带着时代事件的标记、按月份插回纪事，所以按那句话里的字找
  const CHANCE = { xiahai84: /公司的牌子|停薪留职|守着单位/, hainan: /琼州海峡|海南，没动|人才交流中心/, stock92: /认购证，锁|这东西不靠谱/, wto: /外贸公司|只是听了听/, taobao: /注册了店铺|不太相信/, weibo: /注册了公众号|没动写公众号/, video: /拍了第一条视频|把手机放下了/, ev: /电池厂|没投/, ai: /AI|人工智能的事，你先看着/ };
  for (const id of Object.keys(CHANCE)) DECIDE[id] = { name: '时代的机会', rank: 1, title: true, re: CHANCE[id] };
  for (const id of ['smoke', 'smokeQuit', 'drink', 'drinkMore', 'drinkQuit', 'gamble', 'gambleMore', 'gambleQuit', 'gambleBroke', 'invest', 'lend', 'pyramid', 'lottery', 'dui']) DECIDE[id] = { name: '意外和诱惑', rank: 3, title: true, skip: ['no', 'cab'] };
  W.DECISIONS = DECIDE;
  // 重大抉择清单，按时间排。高考那几条（出分以后怎么走、志愿怎么填、录取以后去了还是复读；复读的人每一轮都有）排在最前面，
  // 后面最多 cap 条，放不下时先去掉不重要的。每一条带着紧接着写下的那句结果。没有记过卡片的（以前的报告）返回 null
  W.lifeDecisions = function (L, cap) {
    const ds = (L && L.decisions) || [];
    if (!ds.length) return null;
    const total = cap || 9;
    const log = L.log || [], gk = [], rest = [], jobs = { n: 0 }, houses = { n: 0 };
    let cur = null;
    const after = d => {
      const def = DECIDE[d.id], chance = CHANCE[d.id];
      let pool;
      // 时代的机会、南下深圳的结果那一句带着时代事件的标记（按自己的月份插回纪事），不能排除它们
      if (chance || d.id === 'south') pool = log.filter(e => e && typeof e.text === 'string' && e.age >= d.age - 1 && e.age <= d.age + 2);
      else {
        const i0 = d.prev ? log.indexOf(d.prev) + 1 : 0;
        pool = log.slice(i0 < 0 ? 0 : i0, (i0 < 0 ? 0 : i0) + 80).filter(e => e && typeof e.text === 'string' && !e.era && !e.dated && !e.fact && !e.src && !/你写下/.test(e.text) && e.age <= d.age + 2);
      }
      const x = def && def.re ? pool.find(e => def.re.test(e.text)) : pool.find(e => e.age <= d.age + 1 && !/^\d{4} 年/.test(e.text));
      return x ? x.text : '';
    };
    for (const d of ds) {
      const def = DECIDE[d.id];
      if (d.id === 'path') {
        cur = { id: 'path', gk: true, age: d.age, year: d.year, what: d.c === 'fill' ? '填志愿' : '出分以后', choice: d.label, parts: [], result: d.c === 'fill' ? '' : after(d) };
        gk.push(cur);
      } else if (d.id === 'priority' || d.id === 'strategy' || d.id === 'major' || d.id === 'gongfei') {
        if (!cur || cur.what !== '填志愿') continue;
        if (d.id === 'strategy') cur.parts.push(d.label.replace('（', '，').replace('）', ''));
        else if (d.id === 'major') cur.parts.push('学 ' + d.label);
        else if (d.id === 'gongfei') { if (d.c === 'yes') cur.parts.push('报公费师范生'); }
        else cur.parts.push(d.label);
      } else if (d.id === 'admit' || d.id === 'fail') {
        cur = null;
        gk.push({ id: d.id, gk: true, age: d.age, year: d.year, what: def.name, choice: d.label, result: after(d) });
      } else if (def) {
        if ((def.skip || []).indexOf(String(d.c)) >= 0) continue;
        let what = def.title ? d.title : def.name, rank = def.rank;
        // 第一份工作以后再进这张卡片的（被裁、备考没成以后重新找）叫「再找工作」；第二套房也不如第一套要紧
        if (d.id === 'firstJob' && ++jobs.n > 1) { what = '再找工作'; rank = 3; }
        if (d.id === 'house' && ++houses.n > 1) rank = 3;
        rest.push({ id: d.id, gk: false, age: d.age, year: d.year, what, choice: d.label, result: after(d), rank });
      }
    }
    for (const g of gk) if (g.parts && g.parts.length) g.choice = g.parts.join('，');
    rest.sort((a, b) => a.year - b.year || a.age - b.age);
    // 整张图里最多九条：复读的人每一轮志愿都算高考那几条，后面就少放几条
    const room = Math.max(3, total - gk.length);
    let keep = rest;
    for (const r of [4, 3, 2]) { if (keep.length <= room) break; keep = keep.filter(x => x.rank < r); }
    // 都很重要还放不下：从头到尾均匀地留几条，别只留前半生
    if (keep.length > room) { const n = keep.length; keep = keep.filter((x, i) => { for (let k = 0; k < room; k++) if (Math.round(k * (n - 1) / (room - 1)) === i) return true; return false; }); }
    return gk.map(g => ({ id: g.id, gk: true, age: g.age, year: g.year, what: g.what, choice: g.choice, result: g.result })).concat(keep.slice(0, room));
  };
  // ---------- 退休报告里「养老金是怎么算的」 ----------
  // 各项加起来是封顶以前的合计；封了顶的另写一句按多少发，这样这一段和上面「预估月养老金」对得上。
  // 以前的往届纪录没存封顶这两项（uncapped 为空），是按当时的算法定格的，照样认出它为什么对不上：
  // 封了顶的（恰好是退休前年收入的 65%、70% 或 80%）；弹性提前退休每年另少 4%、多干几年每年另多 5%（现在不另外加减）；各项各自取整差的一两元；
  // 都不是的，只说明是按早先的算法算的
  W.penCap = function (p, r) {
    const sum = p.basic + p.personal + (p.trans || 0) + (p.annuity || 0);
    const capped = p.cap != null ? p.cap > 0 : !!(p.replacement && [0.8, 0.7, 0.65].some(x => Math.abs(p.replacement - x) < 1e-6));
    const old = p.uncapped == null, elastic = r ? r.elastic || 0 : 0;
    const early = !capped && old && elastic < 0 && Math.abs(sum * (1 + 0.04 * elastic) - p.monthly) <= 2.5 ? -elastic : 0;
    const late = !capped && old && elastic > 0 && Math.abs(sum * (1 + 0.05 * elastic) - p.monthly) <= 2.5 ? elastic : 0;
    // 合计写成月养老金，差的补在个人账户那一项上
    const off = old && !capped && !early && !late && Math.abs(sum - p.monthly) <= 2 ? p.monthly - sum : 0;
    const other = old && !capped && !early && !late && Math.abs(sum - p.monthly) > 2;
    return { uncapped: old ? sum + off : p.uncapped, cap: capped ? (p.cap || p.monthly) : 0, capRate: capped ? Math.round((p.capRate || p.replacement) * 100) : 0, early, late, off, other };
  };
  W.pensionHow = function (p, r) {
    const num = v => v.toLocaleString('zh-CN');
    const retire = r.elastic ? (r.elastic < 0 ? '弹性提前了 ' + (-r.elastic) + ' 年。' : '多干了 ' + r.elastic + ' 年。') : '按法定年龄退休。';
    if (!p.years) return '没有缴过职工养老保险，按城乡居民基本养老保险算，每月基础养老金 ' + num(p.monthly) + ' 元。' + retire;
    const q = W.penCap(p, r);
    const how = q.cap ? '。养老金' + (p.annuity ? '（含职业年金）' : '') + '不超过退休前年收入的 ' + q.capRate + '%，按 ' + num(q.cap) + ' 元发。'
      : q.early ? '。按那时的算法，弹性提前 ' + q.early + ' 年，每年少 4%，按 ' + num(p.monthly) + ' 元发。'
      : q.late ? '。按那时的算法，多干 ' + q.late + ' 年，每年多 5%，按 ' + num(p.monthly) + ' 元发。'
      : q.other ? '。这段人生算出来的时候用的是早先的算法，按 ' + num(p.monthly) + ' 元发。' : '。';
    return '基础养老金 ' + num(p.basic) + ' 元 + 个人账户养老金 ' + num(p.personal + q.off) + ' 元' +
      (p.trans ? ' + 过渡性养老金 ' + num(p.trans) + ' 元（个人账户建立以前的 ' + p.transYears + ' 年算视同缴费）' : '') +
      (p.annuity ? ' + 职业年金 ' + num(p.annuity) + ' 元' : '') +
      '，合计 ' + num(q.uncapped) + ' 元' + how +
      '养老保险缴了 ' + p.years + ' 年' + (p.years < p.required ? '（没满最低 ' + p.required + ' 年，按比例计发）' : '（最低 ' + p.required + ' 年）') +
      '，平均缴费指数 ' + p.idx.toFixed(2) + '（按单位申报的缴费基数算），退休时当地的计发基数约 ' + num(p.smi) + ' 元/月。' +
      retire + (p.replacement ? '大约是退休前年收入的 ' + W.pct1(p.replacement) + '。' : '');
  };
})(window.D750);

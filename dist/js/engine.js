window.D750 = window.D750 || {};
(function (W) {
  const nz = W.nz;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  W.clamp = clamp;

  // ---- 确定性随机 ----
  W.hashSeed = function (str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  W.mulberry32 = function (a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  };
  const rnd = L => L.rng();
  const pick = (L, arr) => arr[Math.floor(L.rng() * arr.length)];
  const chance = (L, p) => L.rng() < p;
  const normal = L => { const u = 1 - L.rng(), v = L.rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const wpick = (L, arr, wfn) => {
    let tot = 0;
    for (const x of arr) tot += Math.max(0, wfn(x));
    let r = L.rng() * tot;
    for (const x of arr) { r -= Math.max(0, wfn(x)); if (r <= 0) return x; }
    return arr[arr.length - 1];
  };
  W.rnd = rnd; W.pick = pick; W.chance = chance; W.normal = normal; W.wpick = wpick;

  W.createLife = function (seedStr, cfg) {
    const L = {
      seed: String(seedStr), rng: W.mulberry32(W.hashSeed(String(seedStr))), cfg,
      age: 18, year: cfg.dataYear, st: { he: 86, h: 62, k: 58, s: 60 },
      money: { savings: 0, debt: 0, income: 0, house: null },
      // 住房公积金账户：单位和个人缴的都在里面，买房时能用，退休时整笔取出
      fund: { balance: 0, rate: 0 },
      // 一生的账单：钱从哪来（本人挣的、爱人挣的、别的进项、投资和补偿的盈亏）、缴了多少税和社保公积金、花掉的分哪几样
      ledger: { earn: 0, spouse: 0, otherIn: 0, gain: 0, tax: 0, social: 0, fundSelf: 0, fundIn: 0, fundOut: 0, mortgage: 0, rent: 0, kids: 0, parents: 0, car: 0, insurance: 0, support: 0, study: 0, living: 0, out: 0, repay: 0, fun: 0, carBuy: 0, wedding: 0, vice: 0, medical: 0, loss: 0, biz: 0, other: 0, interest: 0, gift: 0, fundUsed: 0, mortgageInt: 0, houseDown: 0, housePrincipal: 0, short: 0 },
      pen: { years: 0, sumIdx: 0, n: 0, account: 0, res: 0 },
      log: [], series: [], focus: 'balance', flags: { expandedLife: true, trajectoryLife: true },
      edu: { level: 'highschool', tier: 'none', major: null, gradYear: null },
      job: null, family: { partner: null, marriedYear: null, children: 0, childBorn: [] },
      city: null, cityTier: null
    };
    return L;
  };

  // ---- 分数与位次 ----
  function trackPoints(prov, track) {
    const pts = (track.scorePoints || []).filter(p => Array.isArray(p) && p[0] > 0 && p[1] >= 0).sort((a, b) => b[0] - a[0]);
    return pts.length >= 3 ? pts : null;
  }
  function genericCumToScore(gRank) {
    const pts = W.FALLBACK_POINTS;
    let s = pts[pts.length - 1][0];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (gRank >= a[1] && gRank <= b[1]) { s = a[0] + (b[0] - a[0]) * (gRank - a[1]) / Math.max(1, b[1] - a[1]); break; }
    }
    return s;
  }
  function genericScoreToFrac(score) {
    const pts = W.FALLBACK_POINTS, gTotal = pts[pts.length - 1][1];
    let cum = pts[0][1];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (score <= a[0] && score >= b[0]) { cum = a[1] + (b[1] - a[1]) * (a[0] - score) / Math.max(1, a[0] - b[0]); break; }
      if (score < b[0]) cum = b[1];
    }
    return Math.min(0.9999, cum / gTotal);
  }
  W.scoreForRank = function (prov, track, rank) {
    const pts = trackPoints(prov, track);
    if (!pts) {
      const total = Math.max(1, track.candidates || prov.candidatesTotal || 600000);
      const s = genericCumToScore(Math.max(1, Math.min(0.9999, rank / total) * W.FALLBACK_POINTS[W.FALLBACK_POINTS.length - 1][1]));
      return Math.round(s * (prov.fullMark || 750) / 750);
    }
    const top = pts[0], last = pts[pts.length - 1];
    if (rank <= top[1]) return Math.min(prov.fullMark, top[0] + (top[1] - rank) / Math.max(1, top[1]) * 8);
    if (rank >= last[1]) return Math.max(0, last[0] - 30);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (rank >= a[1] && rank <= b[1]) {
        const la = Math.log(a[1] + 1), lb = Math.log(b[1] + 1), lr = Math.log(rank + 1);
        return a[0] + (b[0] - a[0]) * (lb > la ? (lr - la) / (lb - la) : 0);
      }
    }
    return last[0];
  };
  W.rankForScore = function (prov, track, score) {
    const pts = trackPoints(prov, track);
    const total = Math.max(1, track.candidates || prov.candidatesTotal || 600000);
    if (!pts) return Math.max(1, Math.round(genericScoreToFrac(score * 750 / (prov.fullMark || 750)) * total));
    if (score >= pts[0][0]) return Math.max(1, Math.round(pts[0][1]));
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (score <= a[0] && score >= b[0]) {
        const la = Math.log(a[1] + 1), lb = Math.log(b[1] + 1), f = (a[0] - score) / Math.max(1, a[0] - b[0]);
        return Math.max(1, Math.round(Math.exp(la + (lb - la) * f) - 1));
      }
    }
    return Math.max(1, Math.round(pts[pts.length - 1][1]));
  };
  W.hasScoreTable = trackPoints;

  // ---- 出分：抽取生源地、科类、分数、出身 ----
  W.drawCandidate = function (L, opts) {
    opts = opts || {};
    const cfg = L.cfg, A = W.ASSUME;
    let prov = opts.province;
    if (!prov) {
      const pool = cfg.provinces.length ? cfg.provinces : [{ code: 'GEN', name: '全国（示例）', fullMark: 750, candidatesTotal: 600000, tracks: [{ id: 'general', name: '综合', candidates: 600000 }] }];
      prov = wpick(L, pool.filter(p => p !== opts.exclude), p => p.candidatesTotal || 1);
    }
    let track = wpick(L, (prov.tracks || []).filter(t => (t.candidates || 0) > 0), t => t.candidates);
    if (!track) track = { id: 'general', name: '综合', candidates: prov.candidatesTotal || 600000 };
    if (opts.trackId) track = (prov.tracks || []).filter(t => t.id === opts.trackId)[0] || track;
    const candidates = Math.max(1, track.candidates || prov.candidatesTotal || 600000);
    let score, rank;
    if (opts.scoreRate != null) {
      score = Math.round(opts.scoreRate * (prov.fullMark || 750));
      rank = W.rankForScore(prov, track, score);
    } else if (opts.score != null) {
      // 自己定分数：位次仍按这个省的一分一段表反查
      score = Math.round(opts.score);
      rank = W.rankForScore(prov, track, score);
    } else {
      rank = Math.max(1, Math.round(L.rng() * candidates));
      score = Math.round(W.scoreForRank(prov, track, rank));
    }
    score = clamp(score, 0, prov.fullMark || 750);
    const gender = opts.gender || (L.rng() < A.maleShare ? 'm' : 'f');
    const lp = cfg.life.byProvince[prov.name] || {};
    const urban = L.rng() < W.pct(lp.urbanizationRate, A.urbanRate);
    const q = wpick(L, [1, 2, 3, 4, 5], x => A.quintile[urban ? 'urban' : 'rural'][x - 1]);
    const eduPool = q <= 2 ? ['初中及以下', '初中及以下', '高中/中专'] : q === 3 ? ['高中/中专', '大专', '初中及以下'] : ['本科', '大专', '高中/中专'];
    const parentsEdu = pick(L, q === 5 ? ['本科', '研究生', '本科'] : eduPool);
    const hs = urban
      ? wpick(L, ['超级中学', '市重点', '普通高中', '民办高中'], h => ({ '超级中学': 4 + q, '市重点': 16 + q * 2, '普通高中': 40, '民办高中': 10 })[h])
      : wpick(L, ['县中', '普通高中', '市重点', '民办高中'], h => ({ '县中': 60, '普通高中': 22, '市重点': 12, '民办高中': 6 })[h]);
    const eduIdx = { '初中及以下': 0, '高中/中专': 0.5, '大专': 0.7, '本科': 1, '研究生': 1 }[parentsEdu] || 0;
    const hsIdx = { '超级中学': 1, '市重点': 0.75, '县中': 0.45, '普通高中': 0.3, '民办高中': 0.25 }[hs] || 0.3;
    const info = clamp(0.25 * eduIdx + 0.3 * (urban ? 1 : 0) + 0.25 * (q / 5) + 0.2 * hsIdx, 0.08, 0.95);
    // 特长：先照占比抽一次（有没有指定都抽，随机数的次序才和接着走的时候一样），成绩登记页上换过的优先
    const name = W.makeName(L.rng, gender), rates = W.tierRates(prov, track, cfg, opts.year), talentDrawn = wpick(L, W.TALENTS, t => t.w).id;
    L.cand = {
      prov, track, rank, score, pct: rank / candidates, candidates, gender, urban, q, parentsEdu, hs, info,
      name, rates,
      usedFallback: !W.hasScoreTable(prov, track),
      talent: opts.talent && W.TALENT_BY[opts.talent] ? opts.talent : talentDrawn
    };
    L.st.k = clamp(35 + (1 - rank / candidates) * 50 + normal(L) * 5, 20, 95);
    L.st.h = clamp(60 + normal(L) * 8, 25, 90);
    return L.cand;
  };

  // 各省各档的门槛：有真实的录取率就直接用；只有「本科线上线率」时按 lineToAdmit 折算。选了过去的高考年份时用当年全国的录取率
  W.tierRates = function (prov, track, cfg, year) {
    const past = year != null && cfg && cfg.history && W.yearRates ? W.yearRates(year, cfg) : null;
    if (past) return past;
    const A = W.ASSUME.admission, r = prov.admissionRates || {}, P = (cfg && cfg.prob) || {};
    let u = r.undergrad, fromLine = r.estimated === true;
    if (u == null && track.cutoffs && track.cutoffs.undergrad != null && W.hasScoreTable(prov, track)) {
      u = W.rankForScore(prov, track, track.cutoffs.undergrad) / Math.max(1, track.candidates || prov.candidatesTotal);
      fromLine = true;
    }
    u = clamp(nz(u, A.undergrad), 0.05, 0.95);
    const real = P.undergrad && P.undergrad[prov.name];
    if (real && real.rate != null) u = clamp(real.rate, 0.05, 0.95);
    else if (fromLine) u = clamp(u * A.lineToAdmit, 0.05, 0.9);
    const p985 = (P.c985 && P.c985[prov.name] && P.c985[prov.name].rate) || P.c985National;
    const p211 = (P.c211 && P.c211[prov.name] && P.c211[prov.name].rate) || P.c211National;
    const c211 = clamp(nz(r.c211, nz(p211, A.c211)), 0.005, u);
    const c985 = clamp(nz(r.c985, nz(p985, A.c985)), 0.001, c211);
    return { top2: Math.min(A.top2, c985 * 0.3), c985, c211, pub: u * A.publicShare, u, real: !!(real && real.rate != null) };
  };

  W.TIERS = ['top2', '985', '211', 'public', 'private', 'college'];
  W.TIER_NAME = { top2: '顶尖高校', '985': '985 高校', '211': '211 高校', public: '公办本科', private: '民办本科', college: '高职专科', none: '未录取' };
  W.tierFor = function (rates, pct) {
    if (pct <= rates.top2) return 'top2';
    if (pct <= rates.c985) return '985';
    if (pct <= rates.c211) return '211';
    if (pct <= rates.pub) return 'public';
    // 按年份录取的（过去的高考年份）：公办本科以外就是专科，民办本科还没有成规模；过了本专科线也没被录取的，就是没考上
    if (rates.byYear) return pct <= rates.u ? 'college' : 'none';
    if (pct <= rates.u) return 'private';
    return 'college';
  };

  // ---- 录取 ----
  // 按本省的院校投档线：每所学校取最好进的那个专业组的最低位次。这套线是近四年里最新的那一年，界面会注明年份。
  // choice: { priority: school|major|city, strategy: rush|rushNoAdj|steady|safe, major: 专业 id }
  const TOP2 = ['清华大学', '北京大学'];
  W.tierOfRow = function (row, cfg) {
    if (!row) return 'college';
    const prof = cfg && cfg.schoolByName ? cfg.schoolByName[row.n] : null;
    const tags = prof && prof.tags || [];
    if ((row.f & 1) || tags.indexOf('985') >= 0) return TOP2.indexOf(row.n) >= 0 ? 'top2' : '985';
    if ((row.f & 2) || tags.indexOf('211') >= 0) return '211';
    if (row.f & 12) return 'private';
    return 'public';
  };
  W.linesFor = function (L) {
    const f = L.cfg.lines[L.cand.prov.name];
    return f && f.tracks[L.cand.track.id] || null;
  };
  // 在按位次从难到易排好的数组里找最接近 x 的那所学校；位次相同的几所里随机挑一所
  function nearestLine(L, arr, x) {
    let lo = 0, hi = arr.length - 1;
    if (x >= arr[0].r) return tiePick(L, arr, 0);
    if (x <= arr[hi].r) return tiePick(L, arr, hi);
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (arr[mid].r >= x) lo = mid; else hi = mid; }
    return tiePick(L, arr, (Math.log(x) - Math.log(arr[lo].r) <= Math.log(arr[hi].r) - Math.log(x)) ? lo : hi);
  }
  function tiePick(L, arr, i) {
    let a = i, b = i;
    while (a > 0 && arr[a - 1].r === arr[i].r) a--;
    while (b < arr.length - 1 && arr[b + 1].r === arr[i].r) b++;
    return b > a ? arr[a + Math.floor(L.rng() * (b - a + 1))] : arr[i];
  }
  // 学校类型和所学对不对口：1 最对口
  W.typeFit = function (type, major) {
    const eng = ['cs', 'ee', 'auto', 'civil', 'bio', 'sci'];
    const lib = ['law', 'lang', 'media', 'econ', 'biz'];
    const t = { '理工': { eng: 1, sci: 1, teach: 0.9, med: 0.6, lib: 0.7, agri: 0.8, art: 0.75 }, '综合': { all: 0.97 }, '师范': { teach: 1, lang: 0.92, sci: 0.9, media: 0.85, econ: 0.75, eng: 0.7, med: 0.5 },
      '财经': { econ: 1, biz: 1, law: 0.9, lang: 0.85, media: 0.85, eng: 0.6, med: 0.4, teach: 0.6 }, '医药': { med: 1, bio: 0.9, sci: 0.8, eng: 0.6, lib: 0.4, teach: 0.4 },
      '政法': { law: 1, lib: 0.85, econ: 0.85, eng: 0.55, med: 0.4 }, '语言': { lang: 1, media: 1, law: 0.85, econ: 0.85, eng: 0.55, med: 0.4 },
      '农业': { agri: 1, bio: 1, eng: 0.85, sci: 0.85, lib: 0.65, med: 0.4 }, '林业': { agri: 1, bio: 1, eng: 0.85, sci: 0.85, lib: 0.6 }, '民族': { all: 0.85 }, '体育': { all: 0.8 } }[type] || { all: 0.9 };
    return (eng.indexOf(major) >= 0 ? t.eng : lib.indexOf(major) >= 0 ? t.lib : t[major]) || t.all || 0.9;
  };
  const CITY_RANK = { '一线': 0, '新一线': 1, '二线': 2, '三四线': 3 };
  W.admit = function (L, choice) {
    // 过去的高考年份没有逐校的投档线，按当年的录取率录取（学校只分层次）
    if (W.isPastYear && W.isPastYear(L)) return W.admitByRate(L, choice);
    const lines = W.linesFor(L);
    if (!lines || !lines.benke.length) return W.admitByRate(L, choice);
    const cfg = L.cfg, c = L.cand, R = Math.max(1, Math.round(c.rank * (L.flags.rankBonus || 1))), s = choice.strategy, p = choice.priority;
    const benke = lines.benke, zhuanke = lines.zhuanke;
    const mk = (row, note, adjusted) => ({ tier: W.tierOfRow(row, cfg), school: row, profile: cfg.schoolByName[row.n] || null, note: note || '', adjusted: !!adjusted, merited: W.tierFor(c.rates, c.pct) });
    const profOf = row => cfg.schoolByName[row.n] || null;
    // 本科批里最好进的学校都要更靠前的位次：上不了本科，按位次挑一所高职。
    // 过了本科线也不一定走本科（有人报专科、有人没被录取）：线上偏后的人按 55% 走本科，对应河南 2025 年上线 51.5%、录取约 42.5%
    const ug = c.track.cutoffs && c.track.cutoffs.undergrad;
    const lineR = ug != null && W.hasScoreTable(c.prov, c.track) ? W.rankForScore(c.prov, c.track, ug) : 0;
    if (R > benke[0].r || (lineR && R > lineR * 0.6 && L.rng() > 0.55)) {
      // 在和自己位次相当的高职里挑一所；位次太靠后的，就在最好进的那些里挑
      const zs = zhuanke.filter(x => x.r >= R * 0.8);
      const z = zhuanke.length ? (zs.length ? pick(L, zs.slice(-25)) : pick(L, zhuanke.slice(-25))) : null;
      const res = mk(z || { n: '省内的一所高职院校', s: 0, r: R, f: 0, y: 0, est: true }, R > benke[0].r ? '没过本科线' : '志愿填得保守，走了专科');
      res.tier = 'college';
      return res;
    }
    // 目标位次：冲一冲是比自己靠前的学校，求稳是差不多的，保底是靠后很多的
    let target = R * ({ rush: 0.6 + L.rng() * 0.22, rushNoAdj: 0.66 + L.rng() * 0.2, steady: 1.02 + L.rng() * 0.16, safe: 1.7 + L.rng() * 0.8 }[s] || 1);
    if (p === 'major') target *= 1.1;
    let wasted = false;
    if (c.info < 0.42 && (s === 'steady' || s === 'safe') && chance(L, 0.12)) { target *= 1.5; wasted = true; }
    // 在目标位次附近的一段里，按「学校 / 专业 / 城市优先」挑
    const wide = (p === 'school' || p === 'city') ? [0.78, 1.28] : [0.9, 1.1];
    let pool = benke.filter(x => x.r >= target * wide[0] && x.r <= target * wide[1]);
    if (!pool.length) pool = [nearestLine(L, benke, target)];
    // 学校要开得出这个专业：医药大学里没有师范专业，这一段里先挑类型对口的
    const fitOf = x => { const p = profOf(x); return p && p.type ? W.typeFit(p.type, choice.major) : 0.9; };
    const byFit = arr => arr.slice().sort((a, b) => fitOf(b) - fitOf(a));
    const fitted = pool.filter(x => fitOf(x) >= 0.75);
    // 对口的够两所就只在对口里挑；不够就留最对口的一半
    if (fitted.length >= 2) pool = fitted; else if (pool.length > 2) pool = byFit(pool).slice(0, Math.max(2, Math.ceil(pool.length / 2)));
    // 从某一行起，往更容易进的方向找类型对口的学校；找不到就用这一段里最对口的那所
    const withFit = i => { const end = Math.min(benke.length, i + 40); for (let j = i; j < end; j++) if (fitOf(benke[j]) >= 0.75) return benke[j]; return byFit(benke.slice(i, Math.min(benke.length, i + 12)))[0] || benke[Math.min(benke.length - 1, i)]; };
    const indexNear = x => { let lo = 0, hi = benke.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (benke[mid].r >= x) lo = mid; else hi = mid; } return tiePick(L, benke, (Math.log(x) - Math.log(benke[lo].r) <= Math.log(benke[hi].r) - Math.log(x)) ? lo : hi); };
    let row;
    if (p === 'school') row = pool.slice().sort((a, b) => (profOf(a) && profOf(a).rk || 9999) - (profOf(b) && profOf(b).rk || 9999))[0];
    else if (p === 'major') row = pool.slice().sort((a, b) => W.typeFit(profOf(b) && profOf(b).type, choice.major) - W.typeFit(profOf(a) && profOf(a).type, choice.major))[0];
    else if (p === 'city') row = pool.slice().sort((a, b) => (CITY_RANK[W.cityTierOf(profOf(a) && profOf(a).city)] == null ? 9 : CITY_RANK[W.cityTierOf(profOf(a) && profOf(a).city)]) - (CITY_RANK[W.cityTierOf(profOf(b) && profOf(b).city)] == null ? 9 : CITY_RANK[W.cityTierOf(profOf(b) && profOf(b).city)]))[0];
    else row = nearestLine(L, pool, target);
    // 今年的投档线在上一年的位次附近浮动；冲的学校波动大，保底的波动小
    const sigma = (s === 'rush' || s === 'rushNoAdj') ? 0.16 : s === 'steady' ? 0.09 : 0.05;
    if (R <= row.r * Math.exp(sigma * normal(L))) return mk(row, wasted ? '志愿没填好，浪费了一些分' : ((s === 'rush' || s === 'rushNoAdj') && row.r < R * 0.85 ? '冲上了' : ''), wasted);
    // 没录上：服从调剂就退到刚好能进的那所；不服从调剂就滑档；求稳撞上涨线就退一步
    const firstSafe = () => { let i = benke.indexOf(indexNear(R * 0.995)); if (benke[i].r < R * 0.995) i = Math.min(benke.length - 1, i + 1); return withFit(i); };
    if (s === 'rush') return mk(firstSafe(), '被调剂了', true);
    if (s === 'rushNoAdj') return mk(withFit(benke.indexOf(indexNear(R * (2.4 + L.rng() * 0.8)))), '滑档了', true);
    if (s === 'steady') return mk(firstSafe(), '分数线涨了', true);
    return mk(firstSafe(), '', false);
  };
  W.admitByRate = function (L, choice) {
    const c = L.cand, pct = c.pct * (L.flags.rankBonus || 1), T = W.TIERS, merited = W.tierFor(c.rates, pct), mi = T.indexOf(merited);
    if (merited === 'none') return { tier: 'none', merited, note: '', adjusted: false };
    let tier = merited, note = '', changed = false;
    // 按年份录取的没有「民办本科」这一档：公办本科以下就是专科，往上一档、往下一档都跳过它
    const prevIdx = i => { let k = Math.max(0, i - 1); if (c.rates.byYear && T[k] === 'private') k = Math.max(0, k - 1); return k; };
    const nextIdx = i => { let k = Math.min(T.length - 1, i + 1); if (c.rates.byYear && T[k] === 'private') k = Math.min(T.length - 1, k + 1); return k; };
    const down = () => { const t = T[nextIdx(mi)]; if (t !== tier) { tier = t; changed = true; } };
    const s = choice.strategy;
    if (s === 'rush' || s === 'rushNoAdj') {
      const target = T[prevIdx(mi)];
      const th = target === 'top2' ? c.rates.top2 : target === '985' ? c.rates.c985 : target === '211' ? c.rates.c211 : target === 'public' ? c.rates.pub : c.rates.u;
      const ratio = th > 0 ? pct / th : 9;
      const p = target === merited ? 0 : ratio <= 1.15 ? 0.5 : ratio <= 1.4 ? 0.28 : 0.12;
      if (target !== merited && chance(L, p)) { tier = target; note = '冲上了'; changed = true; }
      else if (s === 'rushNoAdj' && target !== merited) { down(); note = changed ? '滑档了' : ''; }
      else if (target !== merited) { note = '被调剂了'; }
    } else if (s === 'steady') {
      if (c.info < 0.42 && chance(L, 0.12)) { down(); note = changed ? '志愿没填好，浪费了一些分' : ''; }
      else if (chance(L, 0.05)) { down(); note = changed ? '分数线涨了' : ''; }
    } else if (mi < 3) { down(); note = changed ? '走了保底' : ''; }
    if (choice.priority === 'city' && s !== 'safe' && chance(L, 0.15)) { down(); note = changed ? '为了城市，学校降了一档' : note; }
    if (choice.priority === 'major' && (s === 'rush' || s === 'rushNoAdj') && !changed && chance(L, 0.4)) note = '被调剂了';
    if (choice.priority === 'major' && s === 'steady' && !changed && chance(L, 0.12)) { down(); note = changed ? '为了专业，学校降了一档' : ''; }
    const res = { tier, merited, note, adjusted: note === '被调剂了' };
    // 在这一档里挑一所那年已经有的学校，写那年的校名
    const p = W.pastSchool(L, choice, tier);
    if (p) { res.profile = p; res.name = W.schoolNameAt(L.cfg, p.name, L.baseYear); res.past = true; }
    return res;
  };
  // ---- 过去的高考年份：挑一所那年已经有的学校 ----
  // 哪一年起招收本科生（data/universities/history.json）；表里没有的，从 defaultFrom 那年起才用
  W.schoolFounded = function (cfg, name) {
    const H = cfg && cfg.schoolHistory, s = H && H.schools && H.schools[name];
    return s && s.f ? s.f : H && H.defaultFrom ? H.defaultFrom : 9999;
  };
  W.schoolExisted = function (cfg, name, year) { return year >= W.schoolFounded(cfg, name); };
  // 这一年叫什么：曾用名按年份区间查，其余年份就是现在的校名
  W.schoolNameAt = function (cfg, name, year) {
    const H = cfg && cfg.schoolHistory, s = H && H.schools && H.schools[name];
    if (s && s.n) for (const r of s.n) if (year >= r[0] && year <= r[1]) return r[2];
    return name;
  };
  // 界面上写学校：用那年的校名，和今天不一样的注一句今天的
  W.schoolLabel = function (s) { return s && s.name ? s.name + (s.today && s.today !== s.name ? '（今 ' + s.today + '）' : '') : ''; };
  // 按录取率定下来的是档次；在那一档里挑一所学校：那年要已经招收本科生，专业和学校类型对得上的优先，
  // 多半在本省，成绩在这一档里靠前的进这一档里靠前的学校（档次内部按今天的名次从好到差排）
  W.pastSchool = function (L, choice, tier) {
    const cfg = L.cfg;
    if (!cfg.schoolHistory || cfg.schools.length < 50 || tier === 'college' || tier === 'none' || tier === 'private') return null;
    const y = L.baseYear, tierOf = p => p.tags && p.tags.indexOf('985') >= 0 ? (TOP2.indexOf(p.name) >= 0 ? 'top2' : '985') : p.tags && p.tags.indexOf('211') >= 0 ? '211' : 'public';
    let pool = cfg.schools.filter(p => p.nature !== '民办' && p.src !== 'user' && W.schoolExisted(cfg, p.name, y) && tierOf(p) === tier);
    if (!pool.length) return null;
    // 清华、北大之间随便挑一个
    if (tier === 'top2') return pool[Math.floor(L.rng() * pool.length)];
    const fitted = pool.filter(p => W.typeFit(p.type, choice.major) >= 0.75);
    if (fitted.length >= 3) pool = fitted;
    const home = pool.filter(p => p.prov === L.cand.prov.name);
    if (home.length >= 2 && L.rng() < Math.min(0.6, 0.25 + home.length / pool.length)) pool = home;
    if (pool.length === 1) return pool[0];
    const r = L.cand.rates, th = { '985': r.c985, '211': r.c211, public: r.pub }[tier], lo = { '985': r.top2, '211': r.c985, public: r.c211 }[tier];
    const pos = clamp((L.cand.pct - lo) / Math.max(1e-9, th - lo), 0, 1);
    const sorted = pool.slice().sort((a, b) => (a.rk || 9999) - (b.rk || 9999));
    return sorted[clamp(Math.round(pos * (sorted.length - 1) + (L.rng() - 0.5) * Math.min(8, sorted.length) * 0.5), 0, sorted.length - 1)];
  };
  // ---- 配偶 ----
  // 恋爱时给对方画像：学历按真实的婚配模式（一半同学历，其余「男高女低」或「女高男低」），
  // 年龄差按 1980 年以来的分布，家境和户口有很强的同质性，收入按学历、性别工资比和劳动参与率来，再和本人的收入挂钩
  const EDU_LEVELS = ['highschool', 'college', 'bachelor', 'master', 'phd'];
  W.EDU_NAME = { highschool: '高中', college: '专科', bachelor: '本科', master: '硕士', phd: '博士' };
  // 对方读到哪一层、几岁毕业：高中毕业就工作的 18 岁，专科 21 岁，本科 22 岁，硕士 25 岁（本科四年加硕士三年），博士 28 岁
  const SPOUSE_GRAD = { highschool: 18, college: 21, bachelor: 22, master: 25, phd: 28 };
  const SPOUSE_STAGES = { college: [[18, '专科']], bachelor: [[18, '本科']], master: [[18, '本科'], [22, '硕士']], phd: [[18, '本科'], [22, '硕士'], [25, '博士']] };
  // 对方这个年纪还在读书的话，读到哪一层了；毕业了返回空串
  W.spouseStage = function (s, age) {
    if (age < 18) return '还在读高中';
    if (age >= (SPOUSE_GRAD[s.eduLevel] || 22)) return '';
    const stages = SPOUSE_STAGES[s.eduLevel] || SPOUSE_STAGES.bachelor;
    let name = stages[0][1];
    for (const st of stages) if (age >= st[0]) name = st[1];
    return '在读' + name;
  };
  // 对方这个年纪在干什么（家人面板和结婚卡片上的那一句）
  W.spouseStatus = function (L) {
    const s = L.family.spouse;
    if (!s) return '';
    const stage = W.spouseStage(s, L.age + s.ageDiff);
    if (stage) return stage;
    const job = W.spouseJob(L, s);
    if (!s.working) return L.family.married ? '全职在家' : '没在上班';
    const k = W.eraLevel ? W.eraLevel(L).inc : 1;
    if (L.age + s.ageDiff >= W.spouseRetireAge(L, s)) return '已退休，月养老金约 ' + Math.round(W.spouseIncomeOf(L, s) * k / 12 / 100) * 100 + ' 元';
    return '做' + job.title + '，年收入约 ' + Math.round(W.spouseIncomeOf(L, s) * k / 10000 * 10) / 10 + ' 万';
  };
  // 能不能谈婚论嫁：双方都到了法定年龄（男 22、女 20），对方也毕业了
  W.spouseReady = function (L) {
    const s = L.family.spouse;
    const legal = g => g === 'm' ? 22 : 20;
    if (L.age < legal(L.cand.gender)) return false;
    if (!s) return true;
    const age = L.age + s.ageDiff;
    return age >= (SPOUSE_GRAD[s.eduLevel] || 22) && age >= legal(s.gender);
  };
  W.makePartner = function (L) {
    const male = L.cand.gender === 'm';
    const name = W.makeName(L.rng, male ? 'f' : 'm');
    L.family.partner = name;
    L.family.since = L.year;
    L.flags.love = true;
    L.family.spouse = W.makeSpouse(L, name);
    return name;
  };
  W.makeSpouse = function (L, name) {
    const M = L.cfg.matching || {}, P = L.cfg.prob || {}, A = W.ASSUME;
    const male = L.cand.gender === 'm';
    const spGender = male ? 'f' : 'm';
    // 学历
    const E = M.education || {};
    const H = nz(E.homogamyRate, 0.5);
    const het = E.heteroByCohort || {};
    const grad = het.husbandHigher && het.wifeHigher ? het.husbandHigher / (het.husbandHigher + het.wifeHigher) : 0.457;
    let i = Math.max(0, EDU_LEVELS.indexOf(L.edu.level === 'none' ? 'highschool' : L.edu.level));
    const r = L.rng();
    let j = i, kind = 'same';
    if (r >= H) {
      const up = male ? r < H + (1 - H) * (1 - grad) : r < H + (1 - H) * grad;   // 对方学历比自己高
      j = clamp(i + (up ? 1 : -1), 0, EDU_LEVELS.length - 1);
      const kindOf = higher => higher ? (male ? 'wifeHigher' : 'husbandHigher') : (male ? 'husbandHigher' : 'wifeHigher');
      if (j !== i) kind = kindOf(up);
      else if (chance(L, 0.5)) { j = up ? i - 1 : i + 1; kind = kindOf(j > i); }   // 到头了：一半变成同学历，一半退到相邻一层
    }
    const eduLevel = EDU_LEVELS[j];
    // 年龄差：丈夫减妻子
    const tbl = (M.ageDifference && M.ageDifference.table) || { '-2': 5, '-1': 10, '0': 20, '1': 18, '2': 15, '3': 11, '4': 8, '5': 6, '6': 5, '7': 2 };
    const d = Number(W.wpick(L, Object.keys(tbl), k => tbl[k]));
    const ageDiff = male ? -d : d;    // 对方比自己大几岁
    // 对方家里：家境、户口
    const FB = M.familyBackground || {};
    const q = clamp(Math.round(L.cand.q + W.normal(L) * nz(FB.sdQuintile, 0.9)), 1, 5);
    const urban = chance(L, nz(FB.sameHukouRate, 0.82)) ? L.cand.urban : !L.cand.urban;
    // 工作：按学历走一条路，用现有的 offer 逻辑
    // 对方的第一份工作到毕业那一年再定（W.spouseJob）：那时有什么出路、是什么行当，按毕业那年的算
    const s = { name, gender: spGender, ageDiff, eduLevel, kind, q, urban, k: clamp(L.st.k + W.normal(L) * 8, 20, 98), since: L.year, k0: L.st.k, tier0: L.cityTier };
    if (L.age + ageDiff >= (SPOUSE_GRAD[eduLevel] || 22)) W.spouseJob(L, s);
    return s;
  };
  // 对方的第一份工作：按学历走一条路（用现有的 offer 逻辑，年份按毕业那一年；对方已经毕业的，按毕业那年起算）。
  // 丈夫：已婚适龄男性几乎都在工作；妻子：用女性的劳动参与率（全口径 59.1%）
  W.spouseJob = function (L, s) {
    if (s.job) return s.job;
    const M = L.cfg.matching || {}, P = L.cfg.prob || {}, A = W.ASSUME, spGender = s.gender, eduLevel = s.eduLevel, born = L.year - (L.age + s.ageDiff), gy = born + (SPOUSE_GRAD[eduLevel] || 22);
    const majors = W.MAJORS.filter(m => m.t === 'ph' || (m.t === 'p') === (spGender === 'm'));
    // 这份工作用对方自己的一串随机数抽，什么时候算都一样：玩的时候家人面板一显示恋爱就先算了它，接着走重放时是引擎先算，
    // 用本人的随机数两边就错位了。收入高低挂钩的知识值、按哪一档城市挑工作，也都固定在认识的那一年
    const tier = s.tier0 || L.cityTier, R = W.mulberry32(W.hashSeed(String(L.seed) + ':spouse:' + s.name));
    const sp = { cfg: L.cfg, rng: R, st: { k: s.k, h: 60, s: 60, he: 80 }, flags: {}, money: {}, year: gy, age: gy - born,
      cand: { gender: spGender, prov: L.cand.prov, q: s.q, urban: s.urban, hs: '普通高中', info: 0.5, rates: L.cand.rates },
      edu: { level: eduLevel, tier: ({ highschool: 'none', college: 'college', bachelor: 'public', master: '211', phd: '211' })[eduLevel], major: W.pick({ rng: R }, majors), gradYear: null }, cityTier: tier, phase: 'work' };
    const offer = W.makeOffers(sp)[0] || { title: '职员', salary: nz(L.cfg.startSalary.highschool, 5000), jobs: ['职员', '主管', '经理'], sector: 'corporate', stab: 0.7, cityTier: tier };
    const LP = M.laborParticipation || {};
    s.working = chance(sp, spGender === 'm' ? nz(LP.husband, 0.95) : (P.lfpr && P.lfpr.female != null ? P.lfpr.female : A.spouseShare + 0.1));
    const payGap = spGender === 'f' ? nz(P.payGap, 0.85) : 1;
    // 收入的高低和本人挂钩（本人知识值当作能力的代理），再叠一层随机
    const rho = nz(M.incomeCorrelation, 0.4), ownZ = clamp(((s.k0 != null ? s.k0 : L.st.k) - 60) / 25, -2, 2);
    const noise = Math.exp(nz(M.model && M.model.incomeNoiseSd, 0.25) * (rho * ownZ + Math.sqrt(1 - rho * rho) * W.normal(sp)));
    s.job = { title: offer.title, jobs: offer.jobs, sector: offer.sector, track: offer.track, stab: offer.stab, startYear: gy };
    s.monthly = Math.round(offer.salary * payGap * noise);
    return s.job;
  };
  // 对方哪一年退休：和本人用同一个规定（男 60、女干部 55、女工人 50，2025 年起逐步延迟）；读过大专以上的按女干部算
  W.spouseRetireAge = function (L, s) {
    const r = L.cfg.ret.retire, flex = !!(s.job && s.job.sector === 'flex');
    const white = s.eduLevel !== 'highschool', male = s.gender === 'm';
    // 灵活就业的女性按原来 55 岁那一档，和女干部一样逐步延迟到 58 岁
    const final = male ? r.m : flex || white ? r.fWhite : r.fBlue;
    const orig = male ? 60 : final === r.fWhite ? 55 : 50;
    const months = (L.year - (L.age + s.ageDiff) + orig) * 12 + 6 - 2025 * 12;
    if (months <= 0 || final <= orig) return orig;
    return orig + Math.round(Math.min((final - orig) * 12, Math.floor(months / (orig === 50 ? 2 : 4))) / 12);
  };
  // 对方退休后的年养老金：和本人用同一套办法估（基础养老金 + 个人账户养老金）。缴费基数按单位的类型打折
  // （机关事业单位全额、国企九成半、企业八成、灵活就业按最低档），机关事业单位另有职业年金；缴费年限从毕业算到退休，女的按九折
  W.spousePension = function (L, s, last) {
    const cfg = L.cfg, A = W.ASSUME.pension, grad = SPOUSE_GRAD[s.eduLevel] || 22, ra = W.spouseRetireAge(L, s);
    const smi = (W.provSmiMonthly ? W.provSmiMonthly(L) : cfg.wages.smiMonthly) * 12;
    if (!(smi > 0)) return last * 0.45;
    const female = s.gender === 'f', flex = !!(s.job && s.job.sector === 'flex'), pub = !!(s.job && s.job.sector === 'public');
    const yrs = Math.max(0, ra - grad) * (female ? 0.9 : 1);
    const paid = last * (pub ? 1 : s.job.sector === 'soe' ? 0.95 : flex ? 0.6 : 0.8);
    const idx = clamp(paid / smi, 0.6, 3);
    const required = W.minYearsFor(L.year - (L.age + s.ageDiff) + ra), ratio = yrs >= required ? 1 : yrs / required;
    // 个人账户：每年缴工资的 8%，按记账利率累积；历年的工资按同一条增长曲线，从退休前的工资倒推回去
    const grow = spouseGrowth(L, s, grad, ra);
    let w = paid, acct = 0;
    for (const g of grow) w /= g;
    for (const g of grow) { acct = acct * (1 + nz(cfg.ret.accountReturn, A.accountReturn)) + w * 0.08; w *= g; }
    // 个人账户养老金按月算（储存额 ÷ 计发月数），这里统一成一年的数；职业年金按个人账户的 1.5 倍估（12% 对 8%）
    const basic = smi * (1 + idx) / 2 * yrs * 0.01 * ratio, personal = acct / W.annuityFor(L, ra) * 12 * ratio;
    // 养老金不超过退休前工资的 70%（机关事业单位）或 80%
    const annual = Math.min(basic + personal * (pub ? 2.5 : 1), last * (pub ? A.capPublic : A.capOther));
    return Math.round(annual);
  };
  // 对方从毕业到退休，每一年的工资比上一年多多少（按 2026 年物价）：过去的日子里，工资随大环境涨的那一部分已经算在 W.eraLevel 里，
  // 年龄曲线只留四成；哪一年按哪一年的算，跨过 2025 年不会突然跳一下
  function spouseGrowth(L, s, grad, ra) {
    const born = L.year - (L.age + s.ageDiff), out = [];
    for (let a = grad; a < ra; a++) {
      const g = W.ageWageGrowth(L.cfg.prob, a), past = W.eraLevel && W.eraLevel(L, born + a).inc !== 1;
      out.push(1 + (g != null ? g : a < 30 ? 0.05 : a < 40 ? 0.03 : a < 50 ? 0.01 : 0) * (past ? 0.4 : 1));
    }
    return out;
  }
  // 配偶今年的年收入（按 2026 年物价）：毕业那一年起按学历的起薪，之后随年龄增长；到了退休年龄就是养老金（和本人一样，退休那一年起不再上班）
  W.spouseIncomeOf = function (L, s) {
    if (!s || !s.working || !W.spouseJob(L, s)) return 0;
    const age = L.age + s.ageDiff, grad = SPOUSE_GRAD[s.eduLevel] || 22, ra = W.spouseRetireAge(L, s);
    if (age < grad) return 0;
    // 失业的那一两年没有收入
    if (s.jobless && L.year >= s.jobless.from && L.year <= s.jobless.until) return 0;
    const grow = spouseGrowth(L, s, grad, ra);
    let inc = s.monthly * 12;
    for (let i = 0; i < Math.min(age, ra) - grad; i++) inc *= grow[i];
    if (age < ra) return Math.round(inc);
    return Math.round(W.spousePension(L, s, inc));
  };
  // 配偶今年的收入（按 2026 年物价）：过去的日子里乘上当年的工资水平
  W.spouseIncome = function (L) { return L.family.married ? Math.round(W.spouseIncomeOf(L, L.family.spouse) * (W.eraLevel ? W.eraLevel(L).inc : 1)) : 0; };
  W.spouseLine = function (L) {
    const s = L.family.spouse;
    if (!s) return '';
    const age = L.age + s.ageDiff;
    // 还在读书的写读到哪一层（最终学历这时候还没拿到），毕业了的写学历和工作
    return s.name + '，' + age + ' 岁，' + (W.spouseStage(s, age) || W.EDU_NAME[s.eduLevel] + '，' + W.spouseStatus(L)) + '；对方家里是' + (s.urban ? '城镇' : '农村') + '第 ' + s.q + ' 分位。';
  };
  W.spouseKindName = function (L) {
    const s = L.family.spouse;
    if (!s) return '';
    return s.kind === 'same' ? '同学历' : s.kind === 'husbandHigher' ? '丈夫学历高一层' : '妻子学历高一层';
  };
  // 高学历同质夫妇、妻子学历高出丈夫的夫妇，二孩概率略低
  W.child2Factor = function (L) {
    const s = L.family.spouse, m = (L.cfg.matching && L.cfg.matching.model) || {};
    let f = 1;
    if (s && s.kind === 'same' && ['master', 'phd', 'bachelor'].indexOf(s.eduLevel) >= 0) f *= nz(m.child2HomogamyHighEdu, 0.8);
    if (s && s.kind === 'wifeHigher') f *= nz(m.child2WifeHigher, 0.8);
    // 过去的年份：按当年的生育政策（独生子女、单独二孩、全面二孩、三孩）
    if (L.cfg.era && W.childPolicyFactor) f *= W.childPolicyFactor(L);
    return f;
  };
  W.divorceRiskMult = function (L) { return L.family.spouse && L.family.spouse.kind === 'wifeHigher' ? nz(L.cfg.matching && L.cfg.matching.model && L.cfg.matching.model.divorceWifeHigher, 1.25) : 1; };
  // 一所学校在哪个城市：先查档案里的城市索引；只按省份推断出来的，城市是省会（只用来定档），显示时写省份
  W.schoolCityOf = function (L, name) {
    const c = L.cfg.cityOfSchool || {}, g = L.cfg.cityGuess || {};
    if (c[name]) return { city: c[name], guess: false };
    if (g[name]) return { city: g[name], guess: true, prov: (L.cfg.cityProv || {})[g[name]] || '' };
    return { city: '', guess: false };
  };
  // ---- 三项国际排名：泰晤士高等教育、U.S. News、科睿唯安 ESI。只用来显示，不参与模拟 ----
  // 返回 { the: { r, tie }, us: { g, cn, merged }, esi: { g, f1, f1k, f1w, p, c, h, top, merged } } 里有数据的几项，没上榜的返回 null
  W.rankOf = function (cfg, name) {
    const R = cfg && cfg.rank;
    if (!R || !name || !R.the || !R.usnews || !R.esi) return null;
    const key = String(name).replace(/[（]/g, '(').replace(/[）]/g, ')');
    if (!R._idx) {
      R._idx = { the: {}, us: {}, esi: {} };
      // 名单里有的用全角括号、有的用半角，统一成半角再建索引
      const keyOf = s => String(s).replace(/[（]/g, '(').replace(/[）]/g, ')');
      for (const r of R.the.list) R._idx.the[keyOf(r[0])] = r;
      for (const r of R.usnews.list) R._idx.us[keyOf(r[0])] = r;
      for (const r of R.esi.list) R._idx.esi[keyOf(r[1])] = r;
    }
    const n = R.alias[key] || key, idx = R._idx, out = {};
    // 两地办学在榜单上合并成一行的学校（中国地质大学、中国石油大学、中国矿业大学）
    const mergedRow = which => { if (idx[which][n]) return idx[which][n]; for (const k of Object.keys(R.merged || {})) if (R.merged[k].indexOf(n) >= 0 && idx[which][k]) return idx[which][k]; return null; };
    const t = idx.the[n]; if (t) out.the = { r: t[1], tie: !!t[2] };
    const u = mergedRow('us'); if (u) out.us = { g: u[1], cn: u[2], merged: !idx.us[n] || undefined };
    const e = mergedRow('esi'); if (e) out.esi = { g: e[2], f1: e[3], f1k: e[4], f1w: e[5], p: e[6], c: e[7], h: e[8], top: e[9] || [], merged: !idx.esi[n] || undefined };
    // 用户补充的学校：档案里自己带着排名，榜单上没有时才用
    const prof = cfg.schoolByName && cfg.schoolByName[key];
    if (prof && prof.src === 'user') {
      if (!out.the && prof.rkThe) out.the = { r: String(prof.rkThe), user: true };
      if (!out.us && prof.rkUsnews) out.us = { g: prof.rkUsnews, user: true };
      if (!out.esi && prof.esi1 != null) out.esi = { f1: prof.esi1, user: true };
    }
    return (out.the || out.us || out.esi) ? out : null;
  };
  W.theText = t => (t.tie ? '并列第 ' : '第 ') + t.r + (/\+$/.test(t.r) ? ' 名以后' : ' 名');
  W.usText = u => '全球第 ' + u.g + ' 名' + (u.cn ? '（内地第 ' + u.cn + '）' : '') + (u.merged ? '，两地办学合并计算' : '');
  W.esiText = e => (e.g != null ? '全球第 ' + e.g + ' 位，' : '') + e.f1 + ' 个学科进入全球前 1%' +
    (e.f1k ? '，其中 ' + e.f1k + ' 个进入前 1‰' : '') + (e.f1w ? '、' + e.f1w + ' 个进入前万分之一' : '') + (e.merged ? '（两地办学合并计算）' : '');
  // 一行文字；short 只留泰晤士和 U.S. News 的名次
  W.rankLine = function (cfg, name, short) {
    const r = W.rankOf(cfg, name);
    if (!r) return '';
    const parts = [];
    if (r.the) parts.push('泰晤士高等教育世界大学排名 ' + W.theText(r.the));
    if (r.us) parts.push('U.S. News ' + W.usText(r.us));
    if (r.esi && !short) parts.push('科睿唯安 ESI ' + W.esiText(r.esi));
    return parts.join('；');
  };
  // 你在同年龄段排前百分之几
  // 在校看成绩：学校的录取位次（全省前多少）× 你在学校里的排名；工作后看薪资和资产，各和同年龄的人比
  W.normCdf = function (z) {
    const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2);
    const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return z > 0 ? 1 - p : p;
  };
  // 同年龄的人的个人年收入中位数：22 岁用应届起薪按学历占比加权，之后按工资随年龄的曲线增长
  W.ageIncomeMedian = function (L, age) {
    const D = L.cfg.dist;
    if (!D || !D.startingSalary || !D.model) return null;
    const s = D.startingSalary, sh = D.model.educationShare, hs = L.cfg.startSalary.highschool;
    let mean = sh.bachelor * s.bachelorMonthly * 12 + sh.college * s.collegeMonthly * 12 + sh.other * hs * 12;
    for (let a = 22; a < age; a++) {
      const g = W.ageWageGrowth(L.cfg.prob, a);
      mean *= 1 + (g != null ? g : a < 30 ? 0.05 : a < 40 ? 0.03 : a < 50 ? 0.01 : 0);
    }
    return mean * Math.exp(-D.model.sigmaIncome * D.model.sigmaIncome / 2);
  };
  // 同年龄的人的家庭净资产中位数：全国中位数 × 各年龄的倍率（模型估计）
  W.ageNetWorthMedian = function (L, age) {
    const D = L.cfg.dist;
    if (!D || !D.netWorth || !D.model || !D.model.ageNetWorthMedianRatio) return null;
    const tbl = D.model.ageNetWorthMedianRatio, keys = Object.keys(tbl).map(Number).sort((a, b) => a - b);
    if (age <= keys[0]) return D.netWorth.nationalMedianEstimate * tbl[keys[0]];
    for (let i = 0; i < keys.length - 1; i++) if (age >= keys[i] && age <= keys[i + 1]) return D.netWorth.nationalMedianEstimate * (tbl[keys[i]] + (tbl[keys[i + 1]] - tbl[keys[i]]) * (age - keys[i]) / (keys[i + 1] - keys[i]));
    return D.netWorth.nationalMedianEstimate * tbl[keys[keys.length - 1]];
  };
  W.cohortRank = function (L) {
    const D = L.cfg.dist;
    const c = L.cand, rates = c.rates || {};
    const inSchool = W.isUndergrad(L) || W.isGrad(L) || ['prep', 'civil', 'army', 'grass', 'abroad'].indexOf(L.phase) >= 0;
    if (inSchool && (L.edu.school || L.edu.tier !== 'none')) {
      // 学校录取位次在全省考生里排前多少；没有投档线的省份按层次的录取率
      let intake = L.edu.school && L.edu.school.line && L.edu.school.line.rank ? L.edu.school.line.rank / Math.max(1, c.candidates) : ({ top2: rates.top2, '985': rates.c985, '211': rates.c211, public: rates.pub, private: rates.u, college: 0.8 })[L.edu.tier];
      if (intake == null) intake = rates.u || 0.5;
      intake = clamp(intake, 0.001, 0.98);
      const within = clamp(1.1 - 1.25 * L.st.k / 100, 0.02, 0.98);
      const pct = clamp(intake * within, 0.0005, 0.95);
      return { mode: 'school', pct, intake, within, incomePct: null, assetPct: null, incomeMedian: null, netMedian: null };
    }
    const inc = Math.max(1, L.money.income || 0), net = W.netWorth(L);
    // 同龄人的收入和净资产也是那一年的水平
    const incomeMedian0 = W.ageIncomeMedian(L, L.age), netMedian0 = W.ageNetWorthMedian(L, L.age);
    const incomeMedian = incomeMedian0 && incomeMedian0 * (W.eraLevel ? W.eraLevel(L).inc : 1), netMedian = netMedian0 && netMedian0 * (W.eraWealth ? W.eraWealth(L) : 1);
    const incomePct = incomeMedian && D ? W.normCdf((Math.log(inc) - Math.log(incomeMedian)) / D.model.sigmaIncome) : null;
    // 资产为零或负的：全国大约有一成多家庭资不抵债或几乎没有资产，排在最靠前的这一成里
    const assetPct = netMedian && D ? (net <= 0 ? 0.04 : W.normCdf((Math.log(net) - Math.log(netMedian)) / D.model.sigmaNetWorth)) : null;
    const both = incomePct != null && assetPct != null ? (incomePct + assetPct) / 2 : (incomePct != null ? incomePct : assetPct);
    // 两项算的都是「超过了百分之几的同龄人」，排前百分之几要倒过来，才和在校时（按成绩排前百分之几）一个口径
    return { mode: 'work', pct: both == null ? null : clamp(1 - both, 0.001, 0.95), intake: null, within: null, incomePct, assetPct, incomeMedian, netMedian };
  };
  // 学校所在城市的档位：按城市表，不在表里的省会算二线，其余三四线
  W.cityTierOf = function (city) {
    if (!city) return '';
    const t = W.tierOfCity(city);
    if (t) return t;
    if (W.EXTRA_CITY_TIER && W.EXTRA_CITY_TIER[city]) return W.EXTRA_CITY_TIER[city];
    for (const k of Object.keys(W.PROV_CAPITAL || {})) if (W.PROV_CAPITAL[k] === city) return '二线';
    return '三四线';
  };
  W.univCityTier = function (L, tier, priority) {
    const r = L.rng();
    if (priority === 'city') return r < 0.5 ? '一线' : '新一线';
    if (tier === 'top2' || tier === '985') return r < 0.5 ? '一线' : r < 0.9 ? '新一线' : '二线';
    if (tier === '211' || tier === 'public') return r < 0.25 ? '一线' : r < 0.6 ? '新一线' : r < 0.9 ? '二线' : '三四线';
    return r < 0.12 ? '一线' : r < 0.4 ? '新一线' : r < 0.75 ? '二线' : '三四线';
  };

  // ---- 钱 ----
  W.startSalary = function (L, level, majorObj, tier, cityTier) {
    const cfg = L.cfg, A = W.ASSUME;
    const base = cfg.startSalary[level] || cfg.startSalary.highschool;
    let ratio = majorObj && majorObj.mult ? majorObj.mult : 1;
    if (level === 'bachelor' && majorObj && majorObj.cat && cfg.majorSalary[majorObj.cat] && cfg.startSalary.bachelor) {
      ratio = cfg.majorSalary[majorObj.cat] / cfg.startSalary.bachelor;
    }
    const cityMult = nz(cfg.citySalaryRatio && cfg.citySalaryRatio[cityTier], A.city[cityTier].salary);
    const noise = 0.82 + L.rng() * 0.36, kFactor = 0.9 + (L.st.k / 100) * 0.2;
    return Math.round(base * ratio * nz(A.tierSalary[tier], 1) * cityMult * noise * kFactor / 100) * 100;
  };
  W.cityOfTier = function (L, tier, originName) {
    const list = W.CITIES[tier] || [];
    if (tier === '三四线' && originName) return originName + (L.rng() < 0.5 ? '（地级市）' : '（县城）');
    return list.length ? pick(L, list) : '老家';
  };
  W.incomeTax = function (grossAfterSocial, ded) {
    const A = W.ASSUME.incomeTax;
    // 年收入减去起征点（一年 6 万）和专项附加扣除（2019 年起，W.taxDeduction）以后，按年的税率表算
    const taxable = Math.max(0, grossAfterSocial - A.threshold - Math.max(0, ded || 0));
    let tax = 0;
    for (const [cap, rate, d] of A.brackets) { if (taxable <= cap) { tax = taxable * rate - d; break; } }
    return Math.max(0, tax);
  };
  // 是不是独生子女：按出生年份和城乡（1980 年以后出生的城里人大多是，农村的少一些；估计）
  W.onlyChild = function (L) {
    const T = (W.ASSUME.onlyChild || {})[L.cand.urban ? 'urban' : 'rural'] || [[1900, 0.1]];
    const born = (L.baseYear || L.cfg.dataYear) - 18;
    let p = T[0][1];
    for (const r of T) if (born >= r[0]) p = r[1];
    return p;
  };
  W.mortgagePayment = function (principal, annualRate, years) {
    const r = annualRate / 12, n = years * 12;
    return r > 0 ? principal * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1) : principal / n;
  };

  // ---- 退休与养老金 ----
  W.minYearsFor = function (year) {
    const m = W.ASSUME.minYears;
    return year < 2030 ? m.base : Math.min(m.final, m.base + 0.5 * (year - 2029));
  };
  W.annuityFor = function (L, age) {
    const t = L.cfg.ret.annuity;
    if (t[age]) return t[age];
    const keys = Object.keys(t).map(Number).sort((a, b) => a - b);
    for (let i = 0; i < keys.length - 1; i++) {
      if (age > keys[i] && age < keys[i + 1]) return t[keys[i]] + (t[keys[i + 1]] - t[keys[i]]) * (age - keys[i]) / (keys[i + 1] - keys[i]);
    }
    return age <= keys[0] ? t[keys[0]] : t[keys[keys.length - 1]];
  };
  // 法定退休年龄。原来的规定是男 60、女干部 55、女工人 50；2025 年 1 月起逐步延迟到新的年龄
  // （男和女干部每 4 个月延迟 1 个月，女工人每 2 个月延迟 1 个月）。按这个人到原法定年龄的那一年算延迟了多久，
  // 按整年取整（全国人大常委会《关于实施渐进式延迟法定退休年龄的决定》，2024 年 9 月）
  W.retireAgeFor = function (L) {
    const r = L.cfg.ret.retire;
    if (L.flags.residentOnly) return r.resident;
    const white = L.edu.level === 'bachelor' || L.edu.level === 'master' || L.edu.level === 'phd' || L.edu.level === 'college';
    // 灵活就业的女性按原来 55 岁那一档（劳社部发〔2001〕20 号），和女干部一样逐步延迟到 58 岁
    const final = L.cand.gender === 'm' ? r.m : (L.job && L.job.sector === 'flex') || white ? r.fWhite : r.fBlue;
    const orig = L.cand.gender === 'm' ? 60 : final === r.fWhite ? 55 : 50;
    const months = (L.year + orig - L.age) * 12 + 6 - 2025 * 12;
    if (months <= 0 || final <= orig) return orig;
    return orig + Math.round(Math.min((final - orig) * 12, Math.floor(months / (orig === 50 ? 2 : 4))) / 12);
  };
  // ---- 查表：按年龄在「25-29」这种分段表里取值 ----
  W.rangeOf = function (s) { const m = String(s || '').match(/(\d+)\D+(\d+)/); return m ? [Number(m[1]), Number(m[2])] : null; };
  W.rowAt = function (rows, age) {
    const list = Array.isArray(rows) ? rows : Object.keys(rows || {}).map(k => rows[k]);
    for (const x of list) { const r = W.rangeOf(x && x.ageRange); if (r && age >= r[0] && age <= r[1]) return x; }
    return null;
  };
  // 单身的人在某一年结婚的概率：由「分年龄未婚比例」推出，相邻两组的未婚比例之比开组距次方
  W.marriageHazard = function (P, age, gender) {
    const rows = P && P.unmarried;
    if (!rows || rows.length < 2) return null;
    const key = gender === 'm' ? 'male' : 'female';
    const cur = W.rowAt(rows, age), i = rows.indexOf(cur);
    if (!cur || i < 0) return null;
    if (i + 1 >= rows.length) return age >= (W.rangeOf(cur.ageRange) || [45, 49])[1] ? 0.01 : 0.02;
    const nxt = rows[i + 1];
    const span = Math.max(1, (W.rangeOf(nxt.ageRange) || [age + 5])[0] - (W.rangeOf(cur.ageRange) || [age])[0]);
    const a = cur[key], b = nxt[key];
    if (!(a > 0) || b == null) return null;
    return clamp(1 - Math.pow(Math.max(0, b) / a, 1 / span), 0, 0.6);
  };
  // 分年龄死亡概率：父母用它
  W.mortalityQ = function (P, age, gender) {
    const t = P && P.mortality;
    if (!t || !t.length) return age >= 54 ? 0.05 : 0;
    const key = gender === 'm' ? 'male' : 'female';
    let lo = null, hi = null;
    for (const x of t) { if (typeof x.age !== 'number' || x[key] == null) continue; if (x.age <= age) lo = x; else { hi = x; break; } }
    if (!lo) return 0;
    if (!hi || hi.age === lo.age) return lo[key];
    return lo[key] + (hi[key] - lo[key]) * (age - lo.age) / (hi.age - lo.age);
  };
  // 已婚女性某一年生育的概率：分年龄生育率 ÷ 1000，再按已婚比例放大一些
  W.birthProb = function (P, age) {
    const row = W.rowAt(P && P.asfr, age);
    if (!row || row.ratePerThousand == null) return null;
    return clamp(row.ratePerThousand / 1000 * 1.4, 0, 0.6);
  };
  // 工资随年龄的变化：有分年龄工资曲线就用曲线，否则返回 null
  W.ageWageGrowth = function (P, age) {
    const rows = P && P.ageWage;
    if (!rows || rows.filter(x => x && x.index != null).length < 5) return null;
    const a = W.rowAt(rows, age), b = W.rowAt(rows, age + 1) || a;
    if (!a || !b || !a.index || !b.index) return null;
    return clamp(b.index / a.index - 1, -0.1, 0.25);
  };
  W.quitRate = function (P, age) { const r = W.rowAt(P && P.quit && P.quit.byAge, age); return r ? r.annualQuitRate : (P && P.quit && P.quit.rate != null ? P.quit.rate : null); };
  W.unempRate = function (P, age) { const r = W.rowAt(P && P.unemp, age); return r ? r.rate : null; };
  W.civilAgeLimit = function (L) { return (L.edu.level === 'master' || L.edu.level === 'phd') ? 40 : 35; };
  W.computePension = function (L) {
    const cfg = L.cfg, A = W.ASSUME.pension, pen = L.pen;
    const retireAge = L.retireAge;
    const yrs = Math.max(0, L.year - cfg.dataYear);
    const local = W.provSmiMonthly ? W.provSmiMonthly(L) : cfg.wages.smiMonthly;
    const pb = cfg.ret.pensionBase[L.workProv || L.cand.prov.name];
    const baseNow = pb && pb.pensionBaseMonthly ? pb.pensionBaseMonthly : local;
    // 退休那一年的社平工资：过去的日子里只有今天的几分之几（W.eraLevel）
    const smi = baseNow * Math.pow(1 + A.realSmiGrowth, yrs) * (W.eraLevel ? W.eraLevel(L, L.year).inc : 1);
    if (!pen.years) {
      // 没缴过职工养老的：城乡居民基本养老保险，基础养老金加个人账户；缴过居民养老的，每多缴一年每月多几元（各地加发的标准不一，估 5 元）
      const m = (pb && pb.residentBasicMonthly ? pb.residentBasicMonthly : cfg.ret.residentBasic) + Math.min(15, pen.res || 0) * 5 + (L.flags.residentPaid ? 120 : 0);
      return { monthly: Math.round(m), basic: Math.round(m), personal: 0, trans: 0, annuity: 0, years: 0, resYears: pen.res || 0, required: 0, type: '城乡居民基本养老保险', idx: 0, smi: Math.round(smi), uncapped: Math.round(m), cap: 0, capRate: 0, replacement: null };
    }
    const required = W.minYearsFor(L.year);
    const ratio = pen.years >= required ? 1 : pen.years / required;
    const idx = pen.n ? pen.sumIdx / pen.n : 1;
    const pub = !!(L.job && L.job.sector === 'public');
    const months = W.annuityFor(L, retireAge);
    // 基础养老金 + 个人账户养老金（国发〔2005〕38 号）
    const basic = smi * (1 + idx) / 2 * pen.years * 0.01 * ratio;
    const personal = pen.account / months * ratio;
    // 过渡性养老金：个人账户建立以前的工作年限按视同缴费算（企业 1997 年、机关事业单位 2014 年 10 月以前），
    // 过渡系数各省 1.0%～1.4%，取 1.2%；视同缴费指数按本人的平均缴费指数，最低按 1
    const trans = pen.trans ? smi * Math.max(1, Math.min(pub ? 1.5 : 1.2, idx)) * pen.trans * 0.012 * ratio : 0;
    // 职业年金：机关事业单位 2014 年 10 月起单位缴 8%、个人缴 4%，按同一个计发月数按月发
    const annuity = pen.annuity ? pen.annuity / months : 0;
    // 弹性退休没有另外的加减：提前的少缴几年、计发月数大，延迟的多缴几年、计发月数小，差别都在上面的算式里
    const total = basic + personal + trans + annuity;
    // 退休前最后一年有工资的年收入（最后一年在领失业保险金的，往前找有工资的那一年）
    let final = 0;
    for (let i = L.series.length - 1; i >= 0; i--) { const x = L.series[i], w = x.wage != null ? x.wage : x.income; if (w > 0) { final = w; break; } }
    // 养老金不超过退休前年收入的 70%（机关事业单位，含职业年金）或 80%
    const capRate = pub ? A.capPublic : A.capOther, cap = final > 0 ? final / 12 * capRate : 0;
    const capped = cap > 0 && total > cap;
    const parts = roundParts([basic, personal, trans, annuity], total);
    return {
      monthly: Math.round(capped ? cap : total), basic: parts[0], personal: parts[1], trans: parts[2], annuity: parts[3], years: pen.years, required, transYears: pen.trans || 0,
      type: pen.flex ? '灵活就业人员职工养老保险' : '城镇职工基本养老保险', idx: idx, smi: Math.round(smi),
      // 封顶以前各项的合计；cap 大于 0 说明封了顶，每月按 cap 元发
      uncapped: Math.round(total), cap: capped ? Math.round(cap) : 0, capRate: capped ? capRate : 0,
      replacement: final ? (capped ? cap : total) * 12 / final : null
    };
  };
  // 各项取整以后加起来要正好等于合计：先各自四舍五入，差的一两元补在小数部分最接近一半的那一项上（或者从它那儿扣），
  // 这样每一项和没取整的数相差都不超过 1 元
  function roundParts(parts, total) {
    const out = parts.map(x => Math.round(x)), done = [];
    let diff = Math.round(total) - out.reduce((a, b) => a + b, 0);
    while (diff !== 0) {
      let best = -1, bestGap = 2;
      for (let i = 0; i < parts.length; i++) {
        if (done[i]) continue;
        const f = parts[i] - Math.floor(parts[i]);
        // 合计比各项之和大：补在舍去了小数的那一项里小数部分最大的；合计小：从进了位的那一项里小数部分最小的扣
        const gap = diff > 0 ? (f < 0.5 ? 0.5 - f : 2) : (f >= 0.5 ? f - 0.5 : 2);
        if (gap < bestGap) { bestGap = gap; best = i; }
      }
      if (best < 0) break;
      out[best] += diff > 0 ? 1 : -1; done[best] = true; diff += diff > 0 ? -1 : 1;
    }
    return out;
  }
  // 房子现在值多少：买的时候或分房时的价钱是按今天的房价结构记的（base），再乘上这一年的实际房价水平
  W.houseValue = function (L) {
    const h = L.money.house;
    if (!h) return 0;
    return Math.round((h.base != null ? h.base : h.value) * (W.eraLevel ? W.eraLevel(L).house : 1));
  };
  // 家庭净资产：夫妻两个人的积蓄，加房子，减贷款
  W.netWorth = function (L) {
    const h = L.money.house;
    let v = L.money.savings - L.money.debt;
    if (h) v += W.houseValue(L) - h.balance;
    return Math.round(v);
  };
})(window.D750);

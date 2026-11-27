window.D750 = window.D750 || {};
(function (W) {
  function nz(v, d) {
    return v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v)) ? d : v;
  }
  function pct(v, d) {
    if (v === null || v === undefined || Number.isNaN(v)) return d;
    return v > 1 ? v / 100 : v;
  }
  function byName(arr, key) {
    const m = {};
    for (const x of arr || []) if (x && x[key]) m[x[key]] = x;
    return m;
  }
  W.nz = nz;
  W.pct = pct;
  W.byName = byName;

  // 模型假设：不是官方统计。数据文件里查不到对应的值时才使用，报告页脚会逐条列出。
  W.ASSUME = {
    maleShare: 0.5,
    urbanRate: 0.64,
    quintile: {
      urban: [0.07, 0.14, 0.23, 0.27, 0.29],
      rural: [0.30, 0.29, 0.22, 0.13, 0.06]
    },
    admission: { top2: 0.0004, c985: 0.018, c211: 0.056, undergrad: 0.40, publicShare: 0.78, lineToAdmit: 0.75 },
    city: {
      '一线': { salary: 1.5, live: 4200, rent: 3200, price: 62000 },
      '新一线': { salary: 1.2, live: 3200, rent: 2200, price: 21000 },
      '二线': { salary: 1.0, live: 2600, rent: 1600, price: 12000 },
      '三四线': { salary: 0.82, live: 2000, rent: 1000, price: 6500 }
    },
    startSalary: { master: 8500, bachelor: 6200, college: 4600, highschool: 3800 },
    tierSalary: { top2: 1.3, '985': 1.22, '211': 1.12, public: 1.0, private: 0.92, college: 0.86, none: 0.8 },
    tuition: { public: 5500, private: 26000, collegePublic: 5500, collegePrivate: 13000, master: 8000 },
    living: 1800,
    loanMax: 16000,
    abroadCost: 350000,
    growthCorporate: [[30, 0.05], [40, 0.03], [50, 0.01], [99, -0.015]],
    growthPublic: 0.015,
    growthFlex: 0.02,
    growthSoe: 0.02,
    layoff: [[34, 0.025], [44, 0.05], [54, 0.06], [99, 0.03]],
    socialInsurance: 0.105,
    // 健康随年龄的下降（一年掉多少分，模型估计）：25～44 岁、45～59 岁、60 岁以后。按这个退休时的健康中位约 47、一成分在 10 以下
    healthDrift: { midAge: 45, oldAge: 60, young: 0.15, mid: 0.4, old: 0.7 },
    // 灵活就业（个体户、自由职业、跑单、零工）没有单位：职工养老要自己去缴，按缴费基数的 20%，职工医保约 6%（估计）；
    // 城镇户口的约三成半、农村户口的约一成半在缴（估计；人社部：灵活就业 2 亿人，2023 年农民工参加工伤保险的约三分之一），其余的不缴或缴居民两险
    flexIns: { urban: 0.35, rural: 0.15, pension: 0.20, medical: 0.06, residentCost: 700, residentFrom: 2003 },
    // 住房公积金：单位和个人各缴缴费基数的 5%～12%（住建部《住房公积金归集业务标准》），1994 年起机关和国企、1999 年起企业（《住房公积金管理条例》）；
    // 公积金贷款利率比商业贷款低约 0.9 个百分点（2025 年 5 月起 5 年以上 2.6%，LPR 3.5%），额度各市不同
    fund: { publicRate: 0.12, soeRate: 0.12, soeLow: 0.08, corpShare: 0.35, corpMin: 0.05, corpMax: 0.12, fromPublic: 1994, fromCorp: 1999, loanCap: { '一线': 1200000, '新一线': 900000, '二线': 600000, '三四线': 400000 }, rateGap: 0.009 },
    // 个税专项附加扣除（2019 年起，元/月）：子女教育、3 岁以下婴幼儿、房贷利息或住房租金、赡养老人、继续教育（国发〔2018〕41 号，2022 年加婴幼儿照护，2023 年三项提高）
    taxDeduction: { child: 2000, childOld: 1000, infant: 2000, infantOld: 1000, mortgage: 1000, rent: { '一线': 1500, '新一线': 1100, '二线': 1100, '三四线': 800 }, parentsOnly: 3000, parentsOnlyOld: 2000, parentsShare: 1500, parentsShareOld: 1000, study: 400 },
    // 独生子女（按出生年份和城乡，估计）：赡养老人那一项独生子女全扣，别的和兄弟姐妹分摊
    onlyChild: { urban: [[1900, 0.05], [1976, 0.2], [1982, 0.7]], rural: [[1900, 0.02], [1976, 0.05], [1982, 0.25]] },
    // 被裁：经济补偿每满一年补一个月工资，最多 12 年，月工资超过当地平均工资 3 倍的按 3 倍算（《劳动合同法》第四十七条，2008 年起）；
    // 失业保险金是当地最低工资的九成左右（《失业保险条例》1999 年起），空窗的大半年里领 8 个月
    severance: { from: 2008, capYears: 12, capMult: 3 },
    dole: { from: 1999, share: 0.9, months: 8, wage: { '一线': 2520, '新一线': 2200, '二线': 1900, '三四线': 1700 } },
    // 彩礼、嫁妆（万元，模型估计：各地媒体和婚恋平台的调查差别很大，没有官方统计；农村普遍比城里高两成）
    bridePrice: { 浙江: 18, 福建: 13, 江西: 12, 山东: 12, 甘肃: 11, 黑龙江: 10, 内蒙古: 10, 陕西: 9, 河南: 9, 山西: 9, 安徽: 9, 河北: 8, 湖北: 8, 新疆: 8, 宁夏: 8, 青海: 8, 湖南: 7, 江苏: 7, 辽宁: 7, 吉林: 7, 天津: 6, 上海: 6, 北京: 6, 贵州: 7, 云南: 6, 广西: 6, 四川: 5, 重庆: 5, 西藏: 5, 海南: 4, 广东: 3 },
    brideRuralMult: 1.2, brideBanquet: { '一线': 150000, '新一线': 100000, '二线': 70000, '三四线': 50000 },
    // 一个孩子一年的开销（2026 年物价，乘城市的倍率）：0 岁那年含分娩和月嫂，3～5 岁上幼儿园，6～14 岁有课外班（双减以后少了）。
    // 合计按育娲人口研究《中国生育成本报告》的 53.8 万（到 17 岁）校准
    childCost: { 0: 60000, 2: 20000, 5: 24000, 14: 20000, 17: 26000, classBefore2021: 6000, classAfter2020: 2500, totalTo17: 538000 },
    // 父母失能以后的照护（一年，2026 年物价）：在家照顾的人收入打八折，请护工、住养老院要花钱；独生子女一个人担，有兄弟姐妹的分摊
    elderCare: { fromAge: 80, nurse: 36000, home: 60000, homeIncomeCut: 0.2, shareSiblings: 2.5, nurseTier: { '一线': 60000, '新一线': 45000 }, homeTier: { '一线': 90000, '新一线': 70000 } },
    // 离婚以后的孩子抚养费：不带孩子的一方每月给收入的两成，到孩子 18 岁；孩子八成跟母亲
    childSupport: { share: 0.2, motherCustody: 0.8 },
    // 慢性病（一年的花销和健康的影响）、癌症（各年龄一年的发病率是估计：按国家癌症中心 2022 年新发 482 万例的量级定）、自然灾害
    chronic: { htnCost: 1200, diabCost: 2400, htnHe: 0.3, diabHe: 0.5, cancerRate: [[18, 0.0002], [30, 0.001], [40, 0.003], [50, 0.006], [60, 0.011], [70, 0.015], [99, 0.015]], cancerPay: [150000, 400000] },
    hazard: { 四川: 0.006, 云南: 0.006, 新疆: 0.005, 西藏: 0.005, 甘肃: 0.004, 青海: 0.004, 河北: 0.003, 湖北: 0.004, 湖南: 0.004, 江西: 0.004, 安徽: 0.004, 江苏: 0.003, 浙江: 0.003, 河南: 0.004, 广东: 0.005, 广西: 0.004, 福建: 0.005, 海南: 0.005, 上海: 0.002, 重庆: 0.003, 贵州: 0.003, 陕西: 0.003, 宁夏: 0.002, 辽宁: 0.001, 山东: 0.002, 北京: 0.001, 天津: 0.001, 山西: 0.001, 吉林: 0.001, 黑龙江: 0.002, 内蒙古: 0.002 },
    savingsReturn: 0.01,
    // 家里的开销占可支配收入的比例：全国居民平均 68%，收入越高比例越低（数在 family_housing.json 的 consumption.propensity）
    consume: { ref: 43377, atRef: 0.68, slope: 0.2, min: 0.5, max: 0.9 },
    smiMonthly: 7000,
    pension: { realSmiGrowth: 0, accountReturn: 0.02, capPublic: 0.7, capOther: 0.8, residentBasic: 200 },
    retire: { m: 63, fWhite: 58, fBlue: 55, resident: 60 },
    minYears: { until: 2029, base: 15, step: 0.5, final: 20 },
    annuity: { 50: 195, 55: 170, 60: 139, 61: 132, 62: 125, 63: 117, 64: 109, 65: 101, 66: 93, 67: 84, 68: 75, 69: 65, 70: 56 },
    childCostPerYear: 26000,
    familyLiveMult: 1.6,
    spouseShare: 0.5,
    parentSupportPerMonth: 800,
    incomeTax: {
      threshold: 60000,
      brackets: [[36000, 0.03, 0], [144000, 0.1, 2520], [300000, 0.2, 16920], [420000, 0.25, 31920], [660000, 0.3, 52920], [960000, 0.35, 85920], [Infinity, 0.45, 181920]]
    }
  };

  // 报告页显示假设时用的中文名
  W.ASSUMPTION_LABELS = {
    dist: '同年龄段的收入与净资产分布', matching: '婚配模式（学历、年龄差）', risks: '烟、酒、赌的患病率和事故、住院的发生率', mishaps: '意外事件的频率与后果', schoolHistory: '学校的历史（哪一年开始招收本科生、曾用名）', travel: '出远门的概率（没有逐年的出游数据）', geo: '一生的轨迹那张地图的底图和城市坐标',
    provinces: '生源地数据', candidates: '全国考生人数', graduates: '高校毕业生人数',
    'tuition.public': '公办本科学费', 'tuition.private': '民办本科学费', 'tuition.collegePublic': '公办专科学费', 'tuition.collegePrivate': '民办专科学费', 'tuition.master': '硕士学费',
    living: '大学生生活费', loanMax: '助学贷款额度', 'startSalary.master': '硕士起薪', 'startSalary.bachelor': '本科起薪', 'startSalary.college': '专科起薪',
    consume: '开销占收入的比例', postgradRate: '考研录取比例', civilRate: '国考录取比例', smiMonthly: '社会平均工资', firstMarriageAge: '平均初婚年龄',
    social: '灵活就业的人参加职工养老的比例、自己缴的医保费率', fund: '住房公积金的缴存面和比例、公积金贷款的额度', onlyChild: '独生子女的比例', dole: '失业保险金的月数',
    bridePrice: '各省彩礼、嫁妆的金额', childCost: '孩子各年龄一年的开销', elderCare: '父母失能以后的照护费用', chronic: '慢性病的花销、癌症各年龄的发病率', hazard: '各省自然灾害的频率',
    'price.一线': '一线城市房价', 'price.新一线': '新一线城市房价', 'price.二线': '二线城市房价', 'price.三四线': '三四线城市房价'
  };

  // 通用分数分布兜底（约 60 万考生量级）。仅当 data/ 里没有该省一分一段表时使用，并按模型假设标注。
  W.FALLBACK_POINTS = [
    [750, 0], [720, 8], [700, 55], [680, 380], [660, 1400], [640, 3800], [620, 8600], [600, 17500], [580, 31000],
    [560, 50000], [540, 73000], [520, 100000], [500, 130000], [480, 163000], [460, 199000], [440, 236000],
    [420, 273000], [400, 310000], [380, 346000], [360, 381000], [340, 415000], [320, 447000], [300, 477000],
    [280, 505000], [250, 540000], [200, 575000], [150, 594000]
  ];

  W.DATA_FILES = [
    'gaokao/provinces_part1.json', 'gaokao/provinces_part2.json', 'gaokao/national.json',
    'education/higher_edu.json', 'labor/wages.json', 'labor/city_clusters.json', 'life/family_housing.json', 'retirement/retirement.json',
    'education/admission_probabilities.json', 'labor/career_probabilities.json', 'life/family_health_probabilities.json',
    'universities/schools.json', 'universities/history.json', 'universities/employment.json', 'universities/rankings.json', 'labor/income_distribution.json', 'life/marriage_matching.json',
    // 过去的世界：逐年的高考录取人数、GDP 增速、生育政策、时代事件
    'gaokao/history.json', 'life/era.json',
    // 意外和诱惑：烟、酒、赌的患病率，事故、诈骗、火灾、工伤、住院的发生率（每个数带出处）
    'life/risks.json',
    // 出远门：逐年的国内出游人次、年末人口、出境旅游人次；退休报告里那张地图的底图和城市坐标
    'life/travel.json', 'geo/china.json', 'geo/cities.json',
    // 各省院校投档线（2022～2025 年合并），文件较大，按省分开
    'universities/lines/anhui.json', 'universities/lines/beijing.json', 'universities/lines/chongqing.json', 'universities/lines/fujian.json', 'universities/lines/gansu.json', 'universities/lines/guangdong.json', 'universities/lines/guangxi.json', 'universities/lines/guizhou.json', 'universities/lines/hainan.json', 'universities/lines/hebei.json', 'universities/lines/heilongjiang.json', 'universities/lines/henan.json', 'universities/lines/hubei.json', 'universities/lines/hunan.json', 'universities/lines/jiangsu.json', 'universities/lines/jiangxi.json', 'universities/lines/jilin.json', 'universities/lines/liaoning.json', 'universities/lines/neimenggu.json', 'universities/lines/ningxia.json', 'universities/lines/qinghai.json', 'universities/lines/shaanxi.json', 'universities/lines/shandong.json', 'universities/lines/shanghai.json', 'universities/lines/sichuan.json', 'universities/lines/tianjin.json', 'universities/lines/xinjiang.json', 'universities/lines/yunnan.json', 'universities/lines/zhejiang.json'
  ];

  // 投档线：文件里每行是 [学校, 最低分, 最低位次, 标记, 年份]；标记 16 表示位次是估算的，分数按位次在真实行之间插值
  W.prepareLines = function (file, prov) {
    const out = { province: file.province, years: file.years || [], tracks: {} };
    for (const tid of Object.keys(file.tracks || {})) {
      const t = file.tracks[tid];
      // 本科批的投档线不会低于本科线：估算出来的位次最远只到本科线对应的那一名
      const tr = prov && (prov.tracks || []).find(x => x.id === tid);
      const ug = tr && tr.cutoffs && tr.cutoffs.undergrad;
      const cap = ug != null && W.hasScoreTable(prov, tr) ? Math.round(W.rankForScore(prov, tr, ug) * 1.01) : 0;
      const conv = (rows, isBenke) => {
        const real = (rows || []).filter(r => !(r[3] & 16) && r[1] > 0).sort((a, b) => a[2] - b[2]);
        return (rows || []).map(r => {
          let score = r[1], rank = r[2];
          if (isBenke && cap && (r[3] & 16) && rank > cap) { rank = cap; score = ug; }
          if (!score && real.length) {
            let lo = null, hi = null;
            for (const x of real) { if (x[2] <= rank) lo = x; else { hi = x; break; } }
            if (lo && hi && hi[2] > lo[2]) score = Math.round(lo[1] + (hi[1] - lo[1]) * (Math.log(rank) - Math.log(lo[2])) / (Math.log(hi[2]) - Math.log(lo[2])));
            else score = lo ? lo[1] - 8 : hi[1];
          }
          return { n: r[0], s: score, r: rank, f: r[3], y: r[4], est: !!(r[3] & 16) };
        }).sort((a, b) => b.r - a.r);
      };
      out.tracks[tid] = { category: t.category, benke: conv(t.benke, true), zhuanke: conv(t.zhuanke, false) };
    }
    return out;
  };

  // 投档线有 6 MB 多，占全部数据的近九成：页面上先只加载其余的（W.CORE_FILES），到出分填志愿、查学校时再加载投档线（W.ensureLines）
  W.LINE_FILES = W.DATA_FILES.filter(f => f.indexOf('universities/lines/') === 0);
  W.CORE_FILES = W.DATA_FILES.filter(f => f.indexOf('universities/lines/') < 0);
  // 各省的投档线：raw 里有的都整理进来（页面加载时有一份是一份，投档线晚到的时候再调一次）
  W.buildLines = function (raw, cfg) {
    cfg.lines = cfg.lines || {};
    for (const k of Object.keys(raw)) {
      const f = raw[k];
      if (k.indexOf('universities/lines/') === 0 && f && f.tracks && !cfg.lines[f.province]) cfg.lines[f.province] = W.prepareLines(f, cfg.provinces.find(p => p.name === f.province));
    }
    return cfg.lines;
  };

  // 把各数据文件整理成引擎直接使用的配置。所有缺失值都回落到 ASSUME，并在 usedAssumptions 里登记。
  W.buildConfig = function (raw) {
    const A = W.ASSUME, used = {};
    const need = (ok, key) => { if (!ok) used[key] = true; return ok; };
    const provinces = [];
    for (const k of ['gaokao/provinces_part1.json', 'gaokao/provinces_part2.json']) {
      const f = raw[k];
      if (f && Array.isArray(f.provinces)) {
        for (const p of f.provinces) if (p && p.candidatesTotal) provinces.push(p);
      }
    }
    const nat = raw['gaokao/national.json'] || {};
    const edu = raw['education/higher_edu.json'] || {};
    const wag = raw['labor/wages.json'] || {};
    const clusters = raw['labor/city_clusters.json'] || {};
    const lif = raw['life/family_housing.json'] || {};
    const ret = raw['retirement/retirement.json'] || {};
    const ap = raw['education/admission_probabilities.json'] || {};
    const cp = raw['labor/career_probabilities.json'] || {};
    const fh = raw['life/family_health_probabilities.json'] || {};

    const years = provinces.map(p => p.year).filter(Boolean);
    const count = {};
    for (const y of years) count[y] = (count[y] || 0) + 1;
    const dataYear = Object.keys(count).sort((a, b) => count[b] - count[a] || b - a)[0];

    const persons = v => (v && v < 100000 ? v * 10000 : v);
    const grad = edu.graduates && edu.graduates.byYear ? edu.graduates.byYear : {};
    const gradKeys = Object.keys(grad).filter(y => grad[y]).sort();
    const cand = nat.candidatesByYear || {};
    const candKeys = Object.keys(cand).filter(y => cand[y]).sort();
    const pg = edu.postgrad || {};
    const cs = edu.civilService || {};
    let pgRate = null, civilRate = null;
    for (const y of Object.keys(pg.admittedByYear || {}).sort().reverse()) {
      const a = pg.applicantsByYear && pg.applicantsByYear[y], b = pg.admittedByYear[y];
      if (a && b) { pgRate = b / a; break; }
    }
    for (const y of Object.keys(cs.nationalHiredByYear || {}).sort().reverse()) {
      const a = cs.nationalApplicantsByYear && persons(cs.nationalApplicantsByYear[y]), b = cs.nationalHiredByYear[y];
      if (a && b) { civilRate = b / a; break; }
    }

    const ss = edu.startingSalary || {};
    const tu = edu.tuitionPerYear || {};
    const citySalary = {};
    for (const x of ss.byCityTier || []) if (x && x.tier && x.bachelorMonthly) citySalary[x.tier] = x.bachelorMonthly;
    const majorSalary = {};
    for (const x of ss.byMajorCategory || []) if (x && x.category && x.bachelorMonthly) majorSalary[x.category] = x.bachelorMonthly;
    const cityRatio = {};
    if (ss.bachelorMonthly) {
      for (const x of ss.byCityTier || []) if (x && x.tier && x.bachelorMonthly) cityRatio[x.tier] = x.bachelorMonthly / ss.bachelorMonthly;
    }
    const citySalaryRatio = {
      '一线': cityRatio['一线'], '新一线': cityRatio['新一线'], '二线': cityRatio['其它'],
      '三四线': cityRatio['其它'] ? cityRatio['其它'] * 0.85 : undefined
    };

    const priceByTier = {};
    const hp = lif.housePrices || {};
    for (const x of hp.byTier || []) if (x && x.tier && x.pricePerSqm) priceByTier[x.tier] = x.pricePerSqm;
    for (const x of hp.byCity || []) if (x && x.city && x.pricePerSqm) priceByTier[x.tier] = priceByTier[x.tier] || x.pricePerSqm;

    const annuity = Object.assign({}, A.annuity);
    for (const k of Object.keys(ret.annuityMonths || {})) {
      const v = ret.annuityMonths[k];
      if (typeof v === 'number') annuity[Number(k)] = v;
    }
    const minYears = Object.assign({}, A.minYears);
    const m = ret.minContributionYears || {};
    if (m.before2030) minYears.base = m.before2030;
    if (m.finalYears) minYears.final = m.finalYears;
    if (m.fromYear) minYears.from = m.fromYear;
    minYears.step = (minYears.final - minYears.base) / Math.max(1, (minYears.from || 2039) - 2030);

    const ra = ret.statutoryRetirementAge || {};
    const retire = {
      m: nz(ra.male && ra.male.after, A.retire.m),
      fWhite: nz(ra.female55 && ra.female55.after, A.retire.fWhite),
      fBlue: nz(ra.female50 && ra.female50.after, A.retire.fBlue),
      resident: nz(ret.residentInsurance && ret.residentInsurance.claimAgeMale, A.retire.resident)
    };
    const elastic = ret.elastic || {};

    // 各项概率：有真实统计就用，没有的留给假设
    const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    const mapBy = (arr, key, val) => { const m = {}; for (const x of arr || []) if (x && x[key] != null && x[val] != null) m[x[key]] = x; return m; };
    const realKeys = [];
    const prob = {
      undergrad: mapBy(ap.undergradRate && ap.undergradRate.byProvince, 'province', 'rate'),
      undergradNational: num(ap.undergradRate && ap.undergradRate.national),
      c985: mapBy(ap.c985 && ap.c985.byProvince, 'province', 'rate'), c985National: num(ap.c985 && ap.c985.national),
      c211: mapBy(ap.c211 && ap.c211.byProvince, 'province', 'rate'), c211National: num(ap.c211 && ap.c211.national),
      repeatShare: num(ap.repeat && ap.repeat.shareOfCandidates),
      repeatGain: { mean: num(ap.repeat && ap.repeat.scoreGainMean), sd: num(ap.repeat && ap.repeat.scoreGainSd) },
      tuimianShare: num(ap.tuimian && ap.tuimian.share),
      tuimianByTier: mapBy(ap.tuimian && ap.tuimian.byTier, 'tier', 'share'),
      civil: ap.civilService || {}, teacher: ap.teacher || {},
      soe: { bachelor: num(ap.soeShare && ap.soeShare.bachelor), college: num(ap.soeShare && ap.soeShare.college) },
      enlist: ap.enlistment || {}, masterSalary: num(ap.masterStartingSalary && ap.masterStartingSalary.monthly),
      partTimeMaster: ap.partTimeMaster || {},
      quit: { rate: num(cp.turnover && cp.turnover.annualQuitRate), grad3: num(cp.turnover && cp.turnover.gradJobChangeWithin3Years), byAge: mapBy(cp.turnover && cp.turnover.byAge, 'ageRange', 'annualQuitRate') },
      unemp: (cp.unemploymentByAge && cp.unemploymentByAge.rates) || [],
      lfpr: { female: num(cp.laborParticipation && cp.laborParticipation.female), male: num(cp.laborParticipation && cp.laborParticipation.male), femaleByAge: (cp.laborParticipation && cp.laborParticipation.femaleByAge) || [] },
      payGap: num(cp.genderPayGap && cp.genderPayGap.femaleToMaleRatio),
      ageWage: (cp.ageWageProfile && cp.ageWageProfile.rows) || [],
      firstHomeAge: num(cp.housing && cp.housing.firstPurchaseAge), car: cp.car || {}, pensionLevels: cp.pensionLevels || {},
      mortality: (fh.mortality && fh.mortality.table) || [],
      unmarried: (fh.marriage && fh.marriage.unmarriedByAge) || [],
      divorce: fh.divorce || {}, asfr: (fh.fertility && fh.fertility.asfr) || [], birthOrder: (fh.fertility && fh.fertility.birthOrder) || {},
      bridePrice: { byProvince: mapBy(fh.bridePrice && fh.bridePrice.byProvince, 'province', 'mean'), national: num(fh.bridePrice && fh.bridePrice.nationalMean) },
      dualEarner: num(fh.dualEarnerShare && fh.dualEarnerShare.share),
      hypertension: (fh.chronic && fh.chronic.hypertensionByAge) || [],
      diabetes: (fh.chronic && fh.chronic.diabetesByAge) || [],
      phd: ap.phd || {}, startup: cp.startup || {},
      // 跨专业读研的比例（麦可思）：读研的人里 26% 跨了专业，管理学、经济学最多
      crossMajor: ap.crossMajor || null
    };
    for (const k of ['undergrad', 'c985', 'c211', 'mortality', 'unmarried', 'asfr']) if (Object.keys(prob[k]).length || prob[k].length) realKeys.push(k);
    if (prob.ageWage.some(x => x && x.index != null)) realKeys.push('ageWage');
    for (const k of ['tuimianShare', 'masterSalary', 'repeatShare']) if (prob[k] != null) realKeys.push(k);
    prob.realKeys = realKeys;
    // 养老金：个人账户按历年记账利率扣除物价后的平均值累积；机关事业单位和企业不再乘倍数，各按自己的缴费基数、职业年金、过渡性养老金算
    const yr = Object.keys(ret.personalAccountCreditRatesByYear || {}).sort();
    const rates = yr.slice(-3).map(y => num(ret.personalAccountCreditRatesByYear[y])).filter(v => v != null).map(v => v > 1 ? v / 100 : v);
    const cpi = num(wag.national && wag.national.cpiYoY);
    const accountReturn = rates.length ? W.clamp((rates.reduce((a, b) => a + b, 0) / rates.length) - nz(cpi, 2) / 100, 0, 0.06) : A.pension.accountReturn;
    const ent = num(ret.levels && ret.levels.enterpriseMonthly), pub = num(ret.levels && ret.levels.publicSectorMonthly);
    const nonPrivate = wag.national ? wag.national.urbanNonPrivateAnnual : null;
    let smiFallback = wag.national ? wag.national.smiMonthly : null;
    if (!smiFallback) {
      const provSmi = (wag.byProvince || []).map(x => x && x.smiMonthly).filter(v => v > 0);
      smiFallback = provSmi.length ? provSmi.reduce((a, b) => a + b, 0) / provSmi.length : null;
    }
    if (!smiFallback) smiFallback = nonPrivate ? (nonPrivate * 0.55 + nz(wag.national.urbanPrivateAnnual, nonPrivate * 0.55) * 0.45) / 12 : A.smiMonthly;
    const cfg = {
      raw, used, prob, provinces, dataYear: nz(dataYear, new Date().getFullYear()),
      national: { candidatesByYear: cand, candidates: candKeys.length ? persons(cand[candKeys[candKeys.length - 1]]) : null, candidatesYear: candKeys[candKeys.length - 1] || null },
      graduates: gradKeys.length ? persons(grad[gradKeys[gradKeys.length - 1]]) : null,
      postgradRate: need(pgRate, 'postgradRate') ? pgRate : 0.32,
      civilRate: need(civilRate, 'civilRate') ? civilRate : 0.035,
      tuition: {
        public: need(tu.publicBachelor && tu.publicBachelor.typical, 'tuition.public') ? tu.publicBachelor.typical : A.tuition.public,
        private: need(tu.privateBachelor && tu.privateBachelor.typical, 'tuition.private') ? tu.privateBachelor.typical : A.tuition.private,
        collegePublic: need(tu.publicCollege && tu.publicCollege.typical, 'tuition.collegePublic') ? tu.publicCollege.typical : A.tuition.collegePublic,
        collegePrivate: need(tu.privateCollege && tu.privateCollege.typical, 'tuition.collegePrivate') ? tu.privateCollege.typical : A.tuition.collegePrivate,
        master: need(tu.masterPublic && tu.masterPublic.typical, 'tuition.master') ? tu.masterPublic.typical : A.tuition.master
      },
      living: need(edu.livingCostMonthly && edu.livingCostMonthly.typical, 'living') ? edu.livingCostMonthly.typical : A.living,
      loanMax: need(edu.financialAid && edu.financialAid.nationalStudentLoanMaxPerYear, 'loanMax') ? edu.financialAid.nationalStudentLoanMaxPerYear : A.loanMax,
      startSalary: {
        master: ss.masterMonthly || (prob.masterSalary && ap.masterStartingSalary.sameReportBachelorMonthly ? Math.round(nz(ss.bachelorMonthly, A.startSalary.bachelor) * prob.masterSalary / ap.masterStartingSalary.sameReportBachelorMonthly) : null) || Math.round(nz(ss.bachelorMonthly, A.startSalary.bachelor) * 1.3),
        bachelor: need(ss.bachelorMonthly, 'startSalary.bachelor') ? ss.bachelorMonthly : A.startSalary.bachelor,
        phd: Math.round(nz(ss.bachelorMonthly, A.startSalary.bachelor) * (prob.phd.sameReportPhdMonthly && ap.masterStartingSalary.sameReportBachelorMonthly ? prob.phd.sameReportPhdMonthly / ap.masterStartingSalary.sameReportBachelorMonthly : 2.2)),
        college: need(ss.collegeMonthly, 'startSalary.college') ? ss.collegeMonthly : A.startSalary.college,
        highschool: A.startSalary.highschool
      },
      majorSalary, citySalary, citySalaryRatio,
      cityClusters: Array.isArray(clusters.clusters) ? clusters.clusters : [],
      cityClusterMeta: clusters.meta || null,
      wages: {
        nonPrivate, private: wag.national ? wag.national.urbanPrivateAnnual : null,
        smiMonthly: need(wag.national && wag.national.smiMonthly, 'smiMonthly') ? wag.national.smiMonthly : smiFallback,
        byProvince: byName(wag.byProvince, 'province')
      },
      life: {
        byProvince: byName(lif.incomeByProvince, 'province'),
        priceByTier, priceByCity: byName(hp.byCity, 'city'),
        lpr: pct(lif.mortgage && lif.mortgage.lpr5yPercent, 0.035),
        down: pct(lif.mortgage && lif.mortgage.firstHomeMinDownPayment, 0.15),
        expectancy: lif.lifeExpectancy && lif.lifeExpectancy.national != null ? String(lif.lifeExpectancy.national) : null,
        firstMarriageAge: need(lif.marriage && lif.marriage.meanFirstMarriageAge, 'firstMarriageAge') ? lif.marriage.meanFirstMarriageAge : 28.7,
        childTo17: nz(lif.childRearingCost && lif.childRearingCost.to17, A.childCostPerYear * 18),
        consume: need(lif.consumption && lif.consumption.propensity && lif.consumption.propensity.model, 'consume') ? lif.consumption.propensity.model : A.consume
      },
      ret: {
        annuity, minYears, retire,
        elasticEarlier: nz(elastic.earlierYears, 3), elasticLater: nz(elastic.laterYears, 3),
        pensionBase: byName(ret.byProvince, 'province'),
        levels: ret.levels || {},
        accountReturn: accountReturn,
        residentBasic: nz(ret.levels && ret.levels.residentBasicNationalMin, A.pension.residentBasic)
      }
    };
    if (!need(provinces.length, 'provinces')) cfg.used.provinces = true;
    if (!need(candKeys.length, 'candidates')) cfg.used.candidates = true;
    if (!need(gradKeys.length, 'graduates')) cfg.used.graduates = true;
    // 钱这一块里按估计定的：灵活就业参保的比例和医保费率、公积金的缴存面和比例、独生子女的比例、失业保险金领的月数
    used.social = used.fund = used.onlyChild = used.dole = used.bridePrice = used.childCost = used.elderCare = used.chronic = used.hazard = true;
    for (const t of Object.keys(A.city)) if (!priceByTier[t]) used['price.' + t] = true;
    // 院校档案（软科名次、城市、保研率、特色）和各省投档线
    const uni = raw['universities/schools.json'];
    cfg.tagDefs = (uni && uni.tagDefs) || {};
    cfg.schools = uni && Array.isArray(uni.schools) ? uni.schools : [];
    cfg.schoolByName = {};
    for (const x of cfg.schools) cfg.schoolByName[x.name] = x;
    cfg.schoolMeta = uni ? uni.meta : null;
    cfg.cityOfSchool = (uni && uni.cities) || {};
    cfg.cityGuess = (uni && uni.cityGuess) || {};
    cfg.cityProv = (uni && uni.cityProv) || {};
    // 每个城市在哪个省：档案里带来的并进城市表（工作城市的省份、社保口径要用）
    for (const c of Object.keys((uni && uni.cityProv) || {})) if (!W.CITY_PROV) break; else if (!W.CITY_PROV[c]) W.CITY_PROV[c] = uni.cityProv[c];
    cfg.employment = raw['universities/employment.json'] || null;
    // 三项国际排名（泰晤士、U.S. News、科睿唯安 ESI）里中国内地高校的数据，只用来显示
    cfg.rank = raw['universities/rankings.json'] || null;
    // 每所学校从哪一年起招收本科生、1977 年以后用过什么校名：过去的高考年份按它挑那年已经有的学校、写那年的校名
    cfg.schoolHistory = raw['universities/history.json'] || null;
    if (!cfg.schoolHistory) used.schoolHistory = true;
    // 过去的世界：逐年的高考录取人数，和按年份用的经济、生育、时代事件
    cfg.history = raw['gaokao/history.json'] || null;
    cfg.era = raw['life/era.json'] || null;
    // 意外和诱惑用到的公开统计（卡片出现的频率和每一步的比例是模型设定，在 mishaps.js 的 W.MISHAP）
    cfg.risks = raw['life/risks.json'] || null;
    if (!cfg.risks) used.risks = true;
    // 出远门：出游的概率按全国人均出游次数来（没有数据时退回一个固定的值）
    cfg.travel = raw['life/travel.json'] || null;
    if (!cfg.travel) used.travel = true;
    // 退休报告里「一生的轨迹」那张地图：各省的轮廓和城市的坐标（Natural Earth，公有领域）
    cfg.geoChina = raw['geo/china.json'] || null;
    cfg.geoCities = raw['geo/cities.json'] || null;
    if (!cfg.geoChina || !cfg.geoCities) used.geo = true;
    // 同年龄段的收入和净资产分布（用来算「你排前百分之几」）
    cfg.dist = raw['labor/income_distribution.json'] || null;
    // 婚配模式：教育同质婚、夫妻年龄差、家境和户口的同质性
    cfg.matching = raw['life/marriage_matching.json'] || null;
    if (!cfg.matching) used.matching = true;
    if (!cfg.dist) used.dist = true;
    cfg.lines = {};
    W.buildLines(raw, cfg);
    if (!need(cfg.schools.length, 'schools')) used.schools = true;
    // 投档线晚到的时候（W.LAZY_LINES）先不登记，等 W.ensureLines 加载完再看
    if (!W.LAZY_LINES && !need(Object.keys(cfg.lines).length, 'lines')) used.lines = true;
    cfg.assumptionKeys = Object.keys(used);
    return cfg;
  };
})(window.D750);

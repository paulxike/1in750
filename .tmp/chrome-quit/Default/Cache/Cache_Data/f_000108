window.D750 = window.D750 || {};
(function (W) {
  const nz = W.nz, clamp = W.clamp;
  const meta = L => W.ageNow(L) + '岁 · ' + W.yearNow(L) + '年';
  const log = W.log;

  function provSmiMonthly(L) {
    const w = L.cfg.wages, p = w.byProvince[L.workProv || L.cand.prov.name];
    if (p && p.smiAnnual) return p.smiAnnual / 12;
    if (p && p.nonPrivateAnnual && w.nonPrivate) return w.smiMonthly * Math.pow(clamp(p.nonPrivateAnnual / w.nonPrivate, 0.6, 1.6), 0.5);
    return w.smiMonthly;
  }
  W.provSmiMonthly = provSmiMonthly;

  // ---------- 第一份工作 ----------
  function makeOffer(L, title, mult, cityTier, stab, tag, jobs) {
    const cfg = L.cfg, A = W.ASSUME, level = L.edu.level;
    const cityMult = nz(cfg.citySalaryRatio && cfg.citySalaryRatio[cityTier], A.city[cityTier].salary);
    const tierMult = level === 'highschool' ? 1 : nz(A.tierSalary[L.edu.tier], 1);
    const noise = 0.9 + L.rng() * 0.2, kFactor = 0.9 + L.st.k / 100 * 0.2;
    const salary = Math.max(provSmiMonthly(L) * 0.45, Math.round((cfg.startSalary[level] || cfg.startSalary.highschool) * mult * tierMult * cityMult * noise * kFactor / 100) * 100);
    return { title, salary, cityTier, stab: nz(stab, 0.7), tag: tag || '', jobs: jobs || [title, title, title] };
  }
  W.levelKey = function (L) { return { highschool: 'hs', college: 'co', bachelor: 'ba', master: 'ma', phd: 'ph' }[L.edu.level] || 'ba'; };
  // 这条路和所学对不对口：1 对口，0.94 不对口
  W.trackMatch = function (L, t) {
    const m = L.edu.major;
    if (m && m.id && t.majors && t.majors.indexOf(m.id) >= 0) return 1;
    if (m && m.name && t.colleges && t.colleges.indexOf(m.name) >= 0) return 1;
    if (!t.majors || !t.majors.length) return 1;
    return 0.94;
  };
  W.TRACK = id => W.TRACKS.find(t => t.id === id);
  // 身份纪录里的「当前职位」：工作的人写头衔，后面带上行当（头衔里已经带着行当的，比如国企主管、个体户、骑手，不再写）；其余阶段写正在做的事
  const JOB_WHERE = { plant: '国营企事业单位', office: '机关', school: '学校', tech: '互联网 / 软件', rd: '企业研发', mfg: '制造业 / 工程', build: '土木 / 建筑', finance: '银行 / 金融', sales: '销售 / 运营', law: '法律', media: '媒体 / 新媒体', doctor: '医院', nurse: '医院', teacher: '学校 · 合同制', ngo: '公益组织', research: '科研院所', faculty: '高校', abroad: '出国工作', skilled: '工厂', service: '门店 / 餐饮零售', startup: '自己创业', police: '公安', officer: '部队' };
  W.jobLabel = function (L) {
    const ph = L.phase, j = L.job, year = String(W.logTag(L, 1) || '').replace(/ \d+月$/, '');
    if (ph === 'work') {
      if (!j) return '找工作中';
      if (j.gap > 0) return '暂时没工作';
      if (j.kind === 'tegang') return '特岗教师 · 乡镇学校';
      const where = j.track === 'public' ? (j.kind === 'teacher' ? '学校 · 有编制' : '机关') : JOB_WHERE[j.track];
      return j.title + (where ? ' · ' + where : '');
    }
    if (ph === 'bachelor' || ph === 'college') return '学生 · ' + year;
    if (ph === 'master') return '研究生 · ' + year;
    if (ph === 'phd') return '博士生 · ' + year;
    return { score: '高中毕业', abroad: '在国外读书', army: '服兵役', prep: '备考中', civil: '备考中', grass: '基层服务', gap: '待业' }[ph] || '';
  };
  // 1993 年及以前参加工作：工作由国家统一分配（大学生毕业分配、高中毕业进厂当工人）；1994 年起双向选择、自主择业
  W.isAssigned = function (L) { return L.year <= 1993; };
  // 这个人现在能走的路：教职和博士后只在博士毕业时出现，出国工作很少见，不直接出现在 offer 里；
  // 统一分配的年代只有国家分配的去处和那时已有的行当，之后的年代按每条出路出现的年份
  W.eligibleTracks = function (L) {
    const lv = W.levelKey(L), assigned = W.isAssigned(L);
    const inYears = t => (!t.from || L.year >= t.from) && (!t.to || L.year <= t.to);
    // 医生和护士只给学医的
    return W.TRACKS.filter(t => t.levels.indexOf(lv) >= 0 && !t.tenure && !t.temp && !t.rare && inYears(t) && (assigned ? !!(t.assigned || t.both) : !t.assigned) && (!/^(doctor|nurse)$/.test(t.id) || !!(L.edu.major && L.edu.major.id === 'med')));
  };
  function makeOffer(L, t, cityTier, tag) {
    const cfg = L.cfg, A = W.ASSUME, level = W.levelKey(L);
    const cityMult = nz(cfg.citySalaryRatio && cfg.citySalaryRatio[cityTier], A.city[cityTier].salary);
    // 专科的起薪基数本身就是专科平均，不再乘学校层次系数
    const tierMult = W.schoolSalaryMult(L, level);
    const noise = 0.9 + L.rng() * 0.2, kFactor = 0.9 + L.st.k / 100 * 0.2, match = W.trackMatch(L, t);
    // 所学的专业那几年吃不吃香（W.majorProspect）：对口的工作才看得出来；统一分配的年代工资由国家定，不吃这一套
    const prospect = match >= 1 && !(W.isAssigned && W.isAssigned(L)) ? W.majorProspect(L.edu.major && L.edu.major.id, L.year) : 1;
    const salary = Math.max(provSmiMonthly(L) * 0.45, Math.round((cfg.startSalary[{ hs: 'highschool', co: 'college', ba: 'bachelor', ma: 'master', ph: 'phd' }[level]] || cfg.startSalary.highschool) * W.startRatio(cfg, level, L.year) * t.mult * match * prospect * tierMult * cityMult * noise * kFactor / 100) * 100);
    // 2012 年以前没有新媒体，学新闻的进报社、电视台
    const jobs = L.year < 2012 && t.id === 'media' ? ['记者', '记者', '内容总监'] : t.jobs;
    return { title: jobs[0], salary, jobs, track: t.id, sector: t.sector, stab: nz(t.stab, 0.7), cityTier, tag: tag || t.name, tenure: !!t.tenure, tempYears: t.temp || 0, state: t.id !== 'stall' && (W.isAssigned(L) || !!t.assigned) };
  }
  W.makeOffer = makeOffer;
  // 应届起薪相当于当年平均工资的多少倍：大学生稀缺的年代高，扩招以后一路走低。
  // 2010 年以后按麦可思《中国本科生就业报告》里毕业半年后的月收入和国家统计局的城镇单位平均工资，以前的是估计；
  // 最后一个点是今天（cfg 里的应届起薪 ÷ 今天的平均工资），前面的点按它折算成倍数。硕士、博士跟着本科走
  const START_RATIO = {
    hs: [[1977, 0.5], [1993, 0.5], [2000, 0.4], [2005, 0.37], [2010, null]],
    co: [[1977, 0.8], [1985, 0.8], [1990, 0.95], [1993, 1.1], [1998, 1.0], [2003, 0.9], [2005, 0.82], [2008, 0.7], [2010, 0.67], [2012, 0.64], [2015, 0.58], [2018, 0.545], [2021, 0.474], [2022, 0.457], [2024, null]],
    ba: [[1977, 0.85], [1985, 0.85], [1990, 1.05], [1993, 1.25], [1998, 1.2], [2003, 1.1], [2005, 1.0], [2008, 0.85], [2010, 0.81], [2012, 0.78], [2015, 0.72], [2017, 0.665], [2020, 0.61], [2022, 0.596], [2024, null]]
  };
  START_RATIO.ma = START_RATIO.ba; START_RATIO.ph = START_RATIO.ba;
  const LEVEL_KEY = { hs: 'highschool', co: 'college', ba: 'bachelor', ma: 'master', ph: 'phd' };
  W.startRatio = function (cfg, level, year) {
    const pts = START_RATIO[level], avg = (cfg.wages.nonPrivate || 129441) / 12;
    const base = (cfg.startSalary[LEVEL_KEY[level] || level] || cfg.startSalary.highschool) / avg;
    if (!pts || !(avg > 0) || !(base > 0)) return 1;
    const val = p => p[1] == null ? base : p[1];
    let a = pts[0], b = pts[0], y = year;
    if (year >= pts[pts.length - 1][0]) { a = pts[pts.length - 2]; b = pts[pts.length - 1]; y = b[0]; }
    else if (year > pts[0][0]) for (let i = 0; i < pts.length - 1; i++) if (year >= pts[i][0] && year <= pts[i + 1][0]) { a = pts[i]; b = pts[i + 1]; break; }
    return (val(a) + (val(b) - val(a)) * (b[0] === a[0] ? 0 : (y - a[0]) / (b[0] - a[0]))) / base;
  };
  // 缴费基数：机关事业单位按实际工资；国企多数按实际工资（三成不含奖金）；民营企业里只有三成半完全合规，
  // 四成统一按下限缴、两成半只按固定工资算（《中国企业社保白皮书 2025》：完全合规 34.1%、按下限 22.7%、只算固定工资 24.6%；
  // 2024 年全国人大常委会执法检查报告也说按最低缴费基数缴费的情况普遍存在）；灵活就业的多半选最低档（估计）。
  // 每换一份工作抽一次，记在 job.declare 上（1 全额、0.85 不含奖金、0 按下限）
  // 每换一份工作抽一次（记在 job.social 上；换了单位类型或者开始年份就重抽）：申报的缴费基数 declare（1 全额、0.85 不含奖金、0 按下限）、
  // 有没有参加职工养老 ins、住房公积金的缴存比例 fund（单位和个人各缴这么多）
  W.jobSocial = function (L, job) {
    const key = job.sector + '|' + job.startYear;
    if (job.social && job.social.key === key) return job.social;
    const u = L.rng(), s = { key, declare: 1, ins: true, fund: 0 }, F = W.ASSUME.flexIns, H = W.ASSUME.fund;
    if (job.sector === 'flex') {
      // 灵活就业的人职工养老要自己去缴，多数人没有缴（城镇户口的三成半、农村户口的一成半在缴，估计）
      s.ins = L.rng() < (L.cand.urban ? F.urban : F.rural);
      s.declare = u < 0.8 ? 0 : 1;
    } else {
      s.declare = job.sector === 'public' ? 1 : job.sector === 'soe' ? (u < 0.7 ? 1 : 0.85) : (u < 0.35 ? 1 : u < 0.6 ? 0.85 : 0);
      // 公积金：机关事业单位和国企多数按 12%，企业里约三成半的人有，比例在 5%～12% 之间（估计）
      const v = L.rng();
      if (job.sector === 'public') s.fund = H.publicRate;
      else if (job.sector === 'soe') s.fund = v < 0.7 ? H.soeRate : H.soeLow;
      else s.fund = v < H.corpShare ? H.corpMin + (H.corpMax - H.corpMin) * L.rng() : 0;
    }
    job.social = s; job.declare = s.declare;
    return s;
  };
  W.contributionBase = function (L, job, gross, smi) {
    const s = W.jobSocial(L, job);
    const wage = !s.ins || s.declare === 0 ? smi * 12 * 0.6 : Math.min(gross, smi * 12 * 3) * s.declare;
    return { wage, idx: clamp(wage / 12 / smi, 0.6, 3), ins: s.ins };
  };
  // 一年里自己掏的社保：有单位的个人缴 10.5%（养老 8%、医疗 2%、失业 0.5%）；灵活就业参加了职工养老的自己缴 20% 加医保 6%；
  // 没参加的缴居民养老和居民医保（2003 年新农合以后，一年几百元）
  W.socialCost = function (L, job, gross, paid) {
    const F = W.ASSUME.flexIns;
    if (job.sector !== 'flex') return gross * W.ASSUME.socialInsurance;
    return paid.ins ? paid.wage * (F.pension + F.medical) : (L.year >= F.residentFrom ? F.residentCost : 0);
  };
  // 这一年住房公积金单位和个人各缴的比例：1994 年起机关和国企、1999 年起企业；灵活就业的没有
  W.fundRate = function (L, job) {
    const s = W.jobSocial(L, job), H = W.ASSUME.fund;
    if (job.sector === 'flex' || !(s.fund > 0)) return 0;
    return L.year >= (job.sector === 'public' || job.sector === 'soe' ? H.fromPublic : H.fromCorp) ? s.fund : 0;
  };
  // 被裁时的一次性经济补偿（2008 年《劳动合同法》起的企业职工）：每满一年补一个月工资，最多 12 年；月工资超过当地平均工资 3 倍的按 3 倍算。
  // 九十年代国企的下岗没有这个，返回 0
  W.severance = function (L, job, soeCut) {
    const S = W.ASSUME.severance;
    if (soeCut || L.year < S.from) return { months: 0, amount: 0 };
    const months = Math.min(Math.max(1, L.year - job.startYear + 1), S.capYears);
    return { months, amount: Math.round(months * Math.min(job.salary / 12, provSmiMonthly(L) * S.capMult)) };
  };
  // 个税专项附加扣除（2019 年起，一年多少）：子女教育和 3 岁以下婴幼儿、房贷利息或者住房租金、赡养老人、继续教育
  W.taxDeduction = function (L) {
    if (L.year < 2019) return 0;
    const D = W.ASSUME.taxDeduction, y = L.year, late = y >= 2023;
    let m = 0;
    for (const by of L.family.childBorn) { const a = y - by; if (a < 3) m += late ? D.infant : D.infantOld; else if (a < 19) m += late ? D.child : D.childOld; }
    const h = L.money.house;
    if (h && !h.allocated && h.balance > 0) m += D.mortgage;
    else if (!h && L.job && L.cityTier) m += D.rent[L.cityTier] || 0;
    if ((L.age + 28 >= 60 && !L.flags.lostFather) || (L.age + 26 >= 60 && !L.flags.lostMother)) m += L.cand.only ? (late ? D.parentsOnly : D.parentsOnlyOld) : (late ? D.parentsShare : D.parentsShareOld);
    if (L.flags.ptMaster) m += D.study;
    return m * 12;
  };
  // 失业保险金：缴过职工养老的人被裁、被辞退以后，空窗的那一年领，每月是当地最低工资的九成，领 8 个月（1999 年《失业保险条例》起）
  W.dole = function (L) {
    const D = W.ASSUME.dole;
    if (L.year < D.from || !(L.pen.years > 0) || !L.flags.doleOk) return 0;
    const k = W.eraLevel ? W.eraLevel(L) : { cpi: 1 };
    return Math.round((D.wage[L.cityTier] || D.wage['二线']) * D.share * D.months * (k.cpi || 1));
  };
  // 学校对起薪的影响：有软科名次的按名次分档，和学校层次各占一半；没有名次的只看层次
  W.schoolSalaryMult = function (L, level) {
    if (level === 'hs' || level === 'co' || level === 'highschool' || level === 'college') return 1;
    const tierMult = nz(W.ASSUME.tierSalary[L.edu.tier], 1);
    const rk = L.edu.school && L.edu.school.rk;
    if (rk == null) return tierMult;
    const rkMult = rk <= 10 ? 1.3 : rk <= 30 ? 1.22 : rk <= 60 ? 1.14 : rk <= 100 ? 1.08 : rk <= 200 ? 1.04 : 1.0;
    // 统一分配的年代，大学生的工资和平均工资差不了多少（「脑体倒挂」），学校的牌子只值一点点
    if (W.isAssigned && W.isAssigned(L)) return 1 + (tierMult + rkMult - 2) * 0.15;
    return (tierMult + rkMult) / 2;
  };
  // 所学的专业在哪一年吃不吃香：和今天比，对口的工作起薪差多少（今年是 1；今天这个专业的高低已经在这条出路的起薪里）。
  // 按麦可思历年《中国大学生就业报告》的红牌、绿牌专业和各行各业的冷热，分年代粗估（模型估计）
  W.MAJOR_PROSPECT = {
    cs: [[1950, 2009, 1], [2010, 2013, 0.92], [2014, 2020, 1.12], [2021, 2022, 1.05], [2023, 2099, 1]],
    ee: [[1950, 2004, 0.91], [2005, 2014, 0.95], [2015, 2099, 1]],
    auto: [[1950, 2012, 0.91], [2013, 2020, 0.95], [2021, 2099, 1]],
    civil: [[1950, 2002, 1.18], [2003, 2013, 1.35], [2014, 2020, 1.24], [2021, 2099, 1]],
    law: [[1950, 2002, 1.17], [2003, 2012, 1.02], [2013, 2099, 1]],
    media: [[1950, 2004, 1.14], [2005, 2018, 1.09], [2019, 2099, 1]],
    teach: [[1950, 1999, 0.81], [2000, 2009, 0.88], [2010, 2017, 0.95], [2018, 2099, 1]],
    econ: [[1950, 1992, 1.1], [1993, 2014, 1.15], [2015, 2019, 1.12], [2020, 2099, 1]],
    biz: [[1950, 1992, 1.1], [1993, 2014, 1.15], [2015, 2019, 1.12], [2020, 2099, 1]],
    lang: [[1950, 1989, 1.22], [1990, 2001, 1.28], [2002, 2011, 1.17], [2012, 2099, 1]],
    med: [[1950, 2099, 1]],
    bio: [[1950, 2004, 1.05], [2005, 2013, 0.93], [2014, 2019, 0.95], [2020, 2099, 1]],
    sci: [[1950, 2009, 1.05], [2010, 2013, 0.95], [2014, 2019, 0.97], [2020, 2099, 1]],
    agri: [[1950, 2004, 0.95], [2005, 2014, 0.97], [2015, 2099, 1]],
    art: [[1950, 2011, 1.14], [2012, 2018, 1.05], [2019, 2099, 1]]
  };
  W.majorProspect = function (id, year) {
    const t = id && W.MAJOR_PROSPECT[id];
    if (!t) return 1;
    for (const r of t) if (year >= r[0] && year <= r[1]) return r[2];
    return 1;
  };
  // 这所学校的推免比例：有公示数据就用，没有就按学校所在层次的平均数
  W.schoolBaoyan = function (L) {
    const s = L.edu.school, E = L.cfg.employment;
    if (s && s.by != null) return s.by;
    if (!E || !E.baoyanByTier) return null;
    const dual = s && s.tags && s.tags.indexOf('双一流') >= 0;
    const key = ['top2', '985'].indexOf(L.edu.tier) >= 0 ? '985' : L.edu.tier === '211' ? '211' : dual ? '双一流' : L.edu.tier === 'private' ? '民办' : L.edu.tier === 'college' ? '专科' : '其他本科';
    return E.baoyanByTier[key];
  };
  // 毕业半年后的去向落实率：学校类型 × 学科门类（麦可思 2025 年就业报告），用相对高低来调整头一年顺不顺
  W.employRate = function (L) {
    const E = L.cfg.employment;
    if (!E || !E.bySchoolType || L.edu.level !== 'bachelor') return 1;
    const dual = ['top2', '985', '211'].indexOf(L.edu.tier) >= 0 || (L.edu.school && L.edu.school.tags && L.edu.school.tags.indexOf('双一流') >= 0);
    const school = nz(E.bySchoolType[dual ? '双一流' : '地方本科'], 0.87);
    const cat = (L.edu.major && E.majorCategoryOf && E.majorCategoryOf[L.edu.major.id]) || '';
    const d = nz(E.byMajorCategory.default, 0.86);
    // 四级没过的本科生，校招时受一些影响（模型估计）
    return clamp(school * nz(E.byMajorCategory[cat], d) / d * (L.edu.level === 'bachelor' && L.flags.cetTried && !L.flags.cet4 ? 0.88 : 1), 0.6, 1);
  };
  W.makeOffers = function (L) {
    const lv = W.levelKey(L), assigned = W.isAssigned(L), home = assigned && lv === 'hs';
    // 统一分配的年代，高中毕业的多在家附近的厂里做工
    const uniTier = home ? (L.cand.urban ? '二线' : '三四线') : ['一线', '新一线'].indexOf(L.edu.cityTier) >= 0 ? L.edu.cityTier : '新一线';
    const cap = W.PROV_CAPITAL[L.cand.prov.name], capTier = cap ? (W.tierOfCity(cap) || '二线') : '二线';
    if (lv === 'ph') {
      const out = [];
      // 统一分配的年代：博士一毕业就是稀缺人才，进高校或者科研院所，都是铁饭碗
      if (assigned) {
        const fac = makeOffer(L, W.TRACK('faculty'), uniTier, '高校教职 · 国家分配');
        fac.tenure = false; fac.stab = 0.95; fac.state = true;
        out.push(fac, makeOffer(L, W.TRACK('research'), '二线', '科研院所 · 国家分配'));
        return out;
      }
      // 博士毕业：高校教职（非升即走，35 岁以下）、博士后、企业研发、科研院所
      if (L.age <= 35) out.push(makeOffer(L, W.TRACK('faculty'), W.chance(L, 0.5) ? '二线' : '三四线', '高校教职 · 非升即走，六年后考核'));
      out.push(makeOffer(L, W.TRACK('postdoc'), '一线', '博士后 · 两年后再找教职'));
      out.push(makeOffer(L, W.TRACK('rd'), uniTier, '企业研发 · 薪资最高'));
      if (out.length < 3) out.push(makeOffer(L, W.TRACK('research'), '二线', '科研院所 · 稳定'));
      return out.slice(0, 3);
    }
    // 统一分配的年代，毕了业的大中专生都由国家分配，不会被「分配」去当个体户（高中毕业的待业青年才有这条出路）
    const all = W.eligibleTracks(L).filter(t => !(assigned && lv !== 'hs' && t.id === 'stall'));
    const match = all.filter(t => W.trackMatch(L, t) >= 1), others = all.filter(t => W.trackMatch(L, t) < 1);
    const first = match.length ? W.pick(L, match) : W.pick(L, others.length ? others : all);
    const thirdPool = others.filter(t => t !== first);
    const third = thirdPool.length ? W.pick(L, thirdPool) : (W.pick(L, all.filter(t => t !== first)) || first);
    const big = lv === 'ma' && W.chance(L, 0.5) ? '一线' : uniTier;
    // 「对口」说的是专业对得上，高中毕业的没有专业
    const fit = match.length && lv !== 'hs' ? '对口 · ' : '';
    const o1 = makeOffer(L, first, big, fit + first.name + (home ? ' · 离家近' : ' · 大城市'));
    const o2 = makeOffer(L, first, capTier, fit + first.name + ' · 回省会，离家近');
    o2.city = cap;
    const o3 = makeOffer(L, third, uniTier, '换条路：' + third.name);
    // 学校在一线、新一线或二线城市：多一个「留在学校所在城市」的校招 offer
    const sc = L.edu.school && L.edu.school.city, scTier = sc ? W.cityTierOf(sc) : '';
    const stay = [];
    if (sc && sc !== cap && ['一线', '新一线', '二线'].indexOf(scTier) >= 0 && uniTier !== scTier) {
      const o = makeOffer(L, first, scTier, fit + first.name + ' · 留在学校所在城市');
      o.city = sc; stay.push(o);
    }
    return [o1].concat(stay, [o2, o3]).slice(0, 4);
  };
  // ---------- 创业 ----------
  // 生意的关闭风险按原国家工商总局的逐年死亡率来；能不能做大是少数
  W.startBusiness = function (L, ctx, kind) {
    const S = (L.cfg.prob.startup) || {};
    const prev = L.job ? L.job.salary : provSmiMonthly(L) * 12;
    { const bc = Math.min(L.money.savings, (kind === 'side' ? 20000 : 50000) * (W.eraLevel ? W.eraLevel(L).inc : 1)); L.money.savings -= bc; W.ledgerAdd(L, 'biz', bc); }
    L.job = { title: '小老板', jobs: ['小老板', '创始人', '企业主'], salary: Math.round(prev * 0.7), base: 0, sector: 'flex', stab: 0.3, level: 0, startYear: L.year + 1, tag: '自己创业', major: L.edu.major, track: 'startup',
      biz: { start: L.year + 1, big: W.chance(L, S.bigSuccessShare != null ? S.bigSuccessShare : 0.02), kind: kind || 'full' } };
    L.st.h += 6;
  };
  // 父母还在、过了八十岁、选了请护工或住养老院的：一年要花多少（独生子女一个人担，有兄弟姐妹的分摊）。在家照顾的不花钱，收入打八折
  W.careActive = function (L) {
    const E = W.ASSUME.elderCare;
    return L.flags.care && ((!L.flags.lostFather && L.age + 28 >= E.fromAge) || (!L.flags.lostMother && L.age + 26 >= E.fromAge));
  };
  W.careCost = function (L) {
    const E = W.ASSUME.elderCare, mode = L.flags.care;
    if (!W.careActive(L) || mode === 'home') return 0;
    const tier = L.cityTier;
    return Math.round((mode === 'nurse' ? (E.nurseTier[tier] || E.nurse) : (E.homeTier[tier] || E.home)) / (L.cand.only ? 1 : E.shareSiblings));
  };
  // 一个孩子这一年的开销（按 2026 年物价，乘城市的倍率）：0 岁含分娩和月嫂，3～5 岁幼儿园，6～14 岁有课外班（双减以后少了）；
  // 各项合计按育娲人口研究《中国生育成本报告》的 53.8 万（到 17 岁）校准
  const CHILD_BASE = { 0: 60000, 2: 20000, 5: 24000, 14: 20000, 17: 26000 };
  function childBase(a) {
    const ks = Object.keys(CHILD_BASE).map(Number);
    for (let i = 0; i < ks.length - 1; i++) if (a >= ks[i] && a <= ks[i + 1]) return CHILD_BASE[ks[i]] + (CHILD_BASE[ks[i + 1]] - CHILD_BASE[ks[i]]) * (a - ks[i]) / (ks[i + 1] - ks[i]);
    return CHILD_BASE[ks[ks.length - 1]];
  }
  const CHILD_SUM = (() => { let s = 0; for (let a = 0; a < 18; a++) s += childBase(a) + (a >= 6 && a <= 14 ? W.ASSUME.childCost.classBefore2021 : 0); return s; })();
  W.childCost = function (L, a) {
    const C = W.ASSUME.childCost, cls = a >= 6 && a <= 14 ? (L.year >= 2021 ? C.classAfter2020 : L.year >= 2000 ? C.classBefore2021 : C.classBefore2021 * 0.5) : 0;
    return Math.round((childBase(a) + cls) * C.totalTo17 / CHILD_SUM);
  };
  // 彩礼、嫁妆：各省的行情（估计），农村高两成
  W.bridePrice = function (L) {
    const P = W.ASSUME.bridePrice || {};
    return Math.round((P[L.cand.prov.name] || 7) * 10000 * (L.cand.urban ? 1 : W.ASSUME.brideRuralMult));
  };
  W.closeRate = function (L, age) {
    const S = L.cfg.prob.startup || {}, t = S.annualCloseRate;
    // 疫情那三年，店关得比平时多
    const eraMult = L.year >= 2020 && L.year <= 2022 ? 2 : 1;
    if (t && t.length) return Math.min(0.6, (age <= t.length ? t[age - 1] : (S.laterCloseRate != null ? S.laterCloseRate : 0.04)) * eraMult);
    return Math.min(0.6, (age <= 3 ? 0.1 : 0.05) * eraMult);
  };
  // kind：civil 公务员；teacher 教师编制
  W.givePublicJob = function (L, kind) {
    const salary = Math.round(provSmiMonthly(L) * 12 * 0.95 / 100) * 100;
    const teacher = kind === 'teacher';
    L.job = { title: teacher ? '新任教师' : '科员', jobs: teacher ? W.TEACHER_JOBS : W.PUBLIC_JOBS, salary, base: salary, sector: 'public', stab: 1, level: 0, startYear: L.year + 1, tag: teacher ? '教师编制' : '公务员', major: L.edu.major, kind: teacher ? 'teacher' : 'civil', track: 'public' };
    L.cityTier = teacher && W.chance(L, 0.5) ? '三四线' : '二线';
    L.city = teacher && L.cityTier === '三四线' ? W.cityOfTier(L, '三四线', L.cand.prov.name) : L.cand.prov.name + '省内';
    L.workProv = L.cand.prov.name;
    L.money.income = salary;
  };
  // 一毕业就去定的岗位：军官、人民警察、选调生、特岗教师、定向的乡镇医生。头几年走不了（最低服务年限）；
  // 人民警察、选调生是机关事业单位的待遇；军官、乡镇医生、特岗教师起薪低一些，军官的晋升只看军龄
  const UNIFORM = {
    officer: { title: '少尉排长', jobs: ['少尉排长', '中尉连长', '上尉营长', '少校参谋'], mult: 1.1, track: 'officer', lock: 8, tag: '军官' },
    police: { title: '民警', jobs: ['民警', '警长', '派出所所长', '分局领导'], mult: 1.25, track: 'police', lock: 5, tag: '人民警察' },
    xuandiao: { title: '选调生', jobs: ['选调生', '科员', '科长', '处长'], mult: 1.0, track: 'public', lock: 2, tag: '选调生', fast: true },
    tegang: { title: '特岗教师', jobs: ['特岗教师', '新任教师', '骨干教师', '教研组长'], mult: 0.75, track: 'teacher', lock: 3, tag: '特岗教师' },
    ruraldoc: { title: '乡镇医生', jobs: ['乡镇医生', '主治医师', '副主任医师', '主任医师'], mult: 0.8, track: 'doctor', lock: 6, tag: '定向乡镇医生' }
  };
  W.UNIFORM = UNIFORM;
  W.giveUniformJob = function (L, kind) {
    const u = UNIFORM[kind], salary = Math.round(provSmiMonthly(L) * 12 * u.mult / 100) * 100, rural = kind === 'ruraldoc' || kind === 'tegang';
    L.job = { title: u.title, jobs: u.jobs, salary, base: salary, monthly: salary / 12, sector: 'public', stab: 1, level: 0, startYear: L.year, tag: u.tag, major: L.edu.major, track: u.track, kind, fast: !!u.fast };
    L.cityTier = rural ? '三四线' : '二线';
    L.city = rural ? L.cand.prov.name + '（县城）' : (W.PROV_CAPITAL[L.cand.prov.name] || L.cand.prov.name) + '省内';
    L.workProv = L.cand.prov.name;
    L.flags.lockUntil = L.year + u.lock;
    if (!L.flags.uniform) L.flags.uniform = kind;
    L.money.income = salary;
  };
  // 找工作从毕业后的那个夏天开始：这里只记下，下一年开头再选 offer
  W.startCareer = function (L) { L.phase = 'work'; L.flags.careerDue = true; };
  const LEVEL_RANK = { hs: 1, co: 2, ba: 3, ma: 4, ph: 5 };
  const LEVEL_PAY = { hs: 0.50, co: 0.52, ba: 0.48, ma: 0.78, ph: 1.1 };
  const wan = n => (n / 10000).toFixed(n >= 100000 ? 0 : 1);
  function marketJobs(L, industry) {
    const rank = LEVEL_RANK[W.levelKey(L)] || 3;
    return (industry.jobs || []).filter(j => !j.from || L.year >= j.from).filter(j => (j.level || 1) <= rank).slice(0, 4);
  }
  function majorMatches(L, item) {
    const m = L.edu.major;
    if (!m || !m.id) return true;
    const ids = item.majors || [];
    return ids.indexOf(m.id) >= 0 || (item.track && W.trackMatch(L, W.TRACK(item.track)) >= 1);
  }
  W.jobChance = function (L, cluster, industry, job) {
    const fit = majorMatches(L, industry) && (!job.track || W.trackMatch(L, W.TRACK(job.track)) >= 1);
    const demand = clamp(0.72 + nz(cluster.demand, 1) * 0.22 + nz(industry.scale, 3) * 0.035, 0.65, 1.12);
    const edu = { hs: 0.82, co: 0.86, ba: 0.9, ma: 0.94, ph: 0.96 }[W.levelKey(L)] || 0.9;
    const skill = clamp((L.st.k - 55) / 250, -0.12, 0.16);
    const base = fit ? 0.7 : 0.22;
    return clamp(base * demand * edu + skill + (industry.advantage ? 0.08 : 0) + (fit ? (W.employRate(L) - 0.86) * 0.35 : 0), 0.06, 0.95);
  };
  function clusterChoices(L, excluded) {
    const all = L.cfg.cityClusters || [];
    const major = L.edu.major && L.edu.major.id;
    const scored = all.map((c, i) => {
      const hits = major ? (c.industries || []).filter(x => (x.majors || []).indexOf(major) >= 0).length : 0;
      const home = (c.provinces || []).indexOf(L.cand.prov.name) >= 0 ? 1 : 0;
      return { c, i, score: hits * 10 + home * 2 + nz(c.demand, 1) * 2 };
    }).filter(x => excluded.indexOf(x.c.id) < 0).sort((a, b) => b.score - a.score);
    if (scored.length <= 6) return scored.map(x => x.c);
    const head = scored.slice(0, 4).map(x => x.c), tail = scored.slice(4);
    for (let i = 0; i < 2 && tail.length; i++) head.push(tail.splice(Math.floor(L.rng() * tail.length), 1)[0].c);
    return head;
  }
  function ownIndustry(L, cluster) {
    const m = L.edu.major;
    if (!m || !m.id) return null;
    const candidates = W.eligibleTracks(L).filter(t => W.trackMatch(L, t) >= 1 && t.jobs && t.jobs.length);
    if (!candidates.length) return null;
    const t = candidates.find(x => (cluster.industries || []).some(i => i.track === x.id)) || candidates[0];
    const related = (cluster.industries || []).find(i => i.track === t.id);
    const range = related && related.jobs && related.jobs[0] ? [related.jobs[0].min, related.jobs[0].max] : [70000, 130000];
    return { id: 'own', name: '继续本专业 · ' + m.name, track: t.id, majors: [m.id], scale: 3, jobs: t.jobs.slice(0, 3).map((title, i) => ({ title, track: t.id, level: LEVEL_RANK[W.levelKey(L)], min: Math.round(range[0] * (1 + i * 0.18)), max: Math.round(range[1] * (1 + i * 0.18)) })) };
  }
  function industryChoices(L, cluster) {
    const list = (cluster.industries || []).filter(i => marketJobs(L, i).length).map((i, n) => Object.assign({}, i, { advantage: n < 3 }));
    const own = ownIndustry(L, cluster);
    if (own && !list.some(i => i.track === own.track)) list.push(own);
    return list;
  }
  function pickCity(L, cluster) {
    const cities = cluster.cities && cluster.cities.length ? cluster.cities : [{ name: cluster.name, tier: '二线', weight: 1 }];
    const total = cities.reduce((s, c) => s + nz(c.weight, 1), 0);
    let r = L.rng() * total;
    for (const c of cities) { r -= nz(c.weight, 1); if (r <= 0) return c; }
    return cities[cities.length - 1];
  }
  function marketOffer(L, cluster, industry, job, fit) {
    const level = W.levelKey(L), city = pickCity(L, cluster), t = W.TRACK(job.track || industry.track) || W.TRACK('sales');
    const midpoint = (nz(job.min, 80000) + nz(job.max, 140000)) / 2;
    const cityMult = nz(L.cfg.citySalaryRatio && L.cfg.citySalaryRatio[city.tier], 1);
    const annual = Math.round(midpoint * LEVEL_PAY[level] * W.schoolSalaryMult(L, level) * cityMult * (0.92 + L.rng() * 0.16) / 1000) * 1000;
    const monthly = Math.round(annual / 12 / 100) * 100;
    return { title: job.title || t.jobs[0], jobs: t.jobs || [job.title], salary: monthly, annual, cityTier: city.tier || '二线', city: city.name, cluster: cluster.name, clusterId: cluster.id, industry: industry.name, industryId: industry.id, jobMatch: fit, track: t.id, sector: t.sector, stab: nz(t.stab, 0.7), tag: industry.name, tenure: !!t.tenure, tempYears: t.temp || 0, state: false };
  }
  async function chooseMarketJob(L, ctx, cluster, industry) {
    const jobs = marketJobs(L, industry);
    if (!jobs.length) return null;
    const major = L.edu.major;
    const r = await ctx.ask({
      id: 'jobRole', kicker: '毕业择业', title: cluster.name + ' · 选一个岗位', meta: meta(L),
      text: ['你看中了' + industry.name + '。这里的招聘需求较旺，但岗位门槛、收入和稳定性差别不小。',
        major ? '你的专业是' + major.name + '。对口岗位更容易通过筛选；不对口也能投，只是机会明显少一些。' : '你还没有大学专业，先从能入行的岗位看起。'],
      options: jobs.map((j, i) => {
        const fit = majorMatches(L, industry) && (!j.track || W.trackMatch(L, W.TRACK(j.track)) >= 1);
        return { id: 'j' + i, label: j.title, hint: '税前约 ' + wan(j.min) + '–' + wan(j.max) + ' 万/年（2026 年口径） · 录用机会约 ' + Math.round(W.jobChance(L, cluster, industry, j) * 100) + '% · ' + (fit ? '专业相关' : '需从基础岗切入') };
      })
    });
    const job = jobs[Number(String(r).slice(1))] || jobs[0];
    const fit = majorMatches(L, industry) && (!job.track || W.trackMatch(L, W.TRACK(job.track)) >= 1);
    if (W.chance(L, W.jobChance(L, cluster, industry, job))) return marketOffer(L, cluster, industry, job, fit);
    return { missed: true, job, fit };
  }
  W.chooseMarketCareer = async function (L, ctx, opts) {
    opts = opts || {};
    const attempted = [], generic = { id: 'general', name: '通用服务 / 灵活就业', track: 'service', majors: [], scale: 5, demand: 1, jobs: [
      { title: '门店运营专员', track: 'service', level: 1, min: 60000, max: 90000 },
      { title: '销售顾问', track: 'sales', level: 1, min: 70000, max: 120000 },
      { title: '行政助理', track: 'sales', level: 2, min: 65000, max: 100000 }
    ] };
    let lastCluster = null, retryCluster = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      let cluster = retryCluster || (opts.clusterId && !opts.considerMove) ? L.cfg.cityClusters.find(c => c.id === (retryCluster || opts.clusterId)) : null;
      if (!cluster) {
        const clusters = clusterChoices(L, attempted);
        if (!clusters.length) break;
        if (attempt === 0 && opts.considerMove) clusters.unshift({ id: '__stay', name: '留在现在的城市群', cities: (L.cfg.cityClusters.find(c => c.id === opts.clusterId) || {}).cities || [], note: '不搬家，只看这里的岗位' });
        const cr = await ctx.ask({
          id: 'jobCluster', kicker: opts.kicker || '毕业择业', title: opts.considerMove && attempt === 0 ? '这次换工作，要不要换城市群' : '先去哪个城市群', meta: meta(L),
          text: opts.considerMove && attempt === 0 ? ['你已经换过几次工作，可以重新看看哪里有机会。', '留在当地不必搬家；换城市群则重新挑选产业和岗位。'] : ['同样是第一份工作，城市群决定的不仅是房租，还有你能接触到哪些产业。', '先选一片区域，再看那里正在招人的行业。薪资为税前年包，生活成本另算。'],
          options: clusters.map((c, i) => ({ id: 'c' + i, label: c.name, hint: (c.cities || []).map(x => x.name).join(' / ') + ' · ' + (c.note || '产业门类较全') }))
        });
        const chosen = clusters[Number(String(cr).slice(1))] || clusters[0];
        cluster = chosen.id === '__stay' ? L.cfg.cityClusters.find(c => c.id === opts.clusterId) : chosen;
        if (!cluster) break;
        if (chosen.id === '__stay') retryCluster = cluster.id;
      }
      attempted.push(cluster.id);
      lastCluster = cluster;
      const industries = industryChoices(L, cluster);
      if (!industries.length) continue;
      const ir = await ctx.ask({
        id: 'jobIndustry', kicker: '毕业择业', title: cluster.name + ' · 选行业', meta: meta(L),
        text: ['这片城市群里，下面几类产业岗位较多。规模越大，选择通常越多，竞争也越激烈。'],
        options: industries.map((x, i) => ({ id: 'i' + i, label: x.name, hint: (x.advantage ? '当地优势产业 · ' : '其他产业 · ') + '产业规模：' + '●'.repeat(nz(x.scale, 3)) + '○'.repeat(5 - nz(x.scale, 3)) + ' · ' + (majorMatches(L, x) ? '与你的专业相关' : '可跨行应聘') }))
      });
      const industry = industries[Number(String(ir).slice(1))] || industries[0];
      const result = await chooseMarketJob(L, ctx, cluster, industry);
      if (result && !result.missed) return result;
      const mr = await ctx.ask({
        id: 'jobMiss', kicker: '毕业择业', title: '这个岗位暂时没录上', meta: meta(L),
        text: ['你投的' + (result && result.job ? result.job.title : '岗位') + '没有回音。附近的岗位也不是没有，只是需要换一种打法。'],
        options: [
          { id: 'another', label: opts.clusterId && !opts.considerMove ? '留在这里，再试别的岗位' : '去另一个城市群看看', hint: opts.clusterId && !opts.considerMove ? '不搬家，重新挑一个行业和岗位' : '扩大地域范围，再试一次' },
          { id: 'switch', label: '留在这里，换个行业', hint: '先从通用岗位做起来' },
          { id: 'general', label: '先就业，再慢慢找方向', hint: '收入低一些，但能马上开始' }
        ]
      });
      if (mr === 'switch') {
        const switched = await chooseMarketJob(L, ctx, cluster, generic);
        if (switched && !switched.missed) return switched;
      }
      if (mr === 'general') break;
    }
    return marketOffer(L, lastCluster || L.cfg.cityClusters[0], generic, generic.jobs[0], false);
  };
  async function offerLegacyCareer(L, ctx) {
    const offers = W.makeOffers(L), hs = L.edu.level === 'highschool', state = offers.some(o => o.state);
    // 统一分配的年代工资压得很平：国营单位和机关里的，不低于当地平均工资的 55%，不高于 2 倍
    if (W.isAssigned && W.isAssigned(L)) for (const x of offers) if (x.sector !== 'flex') x.salary = clamp(x.salary, provSmiMonthly(L) * 0.55, provSmiMonthly(L) * 2);
    // 月薪：过去的日子里写出当年的钱数，再注明换成 2026 年物价是多少（W.thenNow）
    const pay = o => W.thenNow ? W.thenNow(L, o.salary * W.eraLevel(L).inc) : Math.round(o.salary) + ' 元';
    const r = await ctx.ask({
      id: 'firstJob', kicker: '重大抉择', title: state ? (hs ? '参加工作' : '毕业分配') : '第一份工作', meta: meta(L),
      text: [state
        ? (hs ? '你高中毕业了。街道在统计待业青年，国营厂矿在招工。' : '你毕业了。国家对毕业生统一分配工作，分配志愿表上填的去向多半只是参考。')
        : (hs ? '你手里只有一张高中毕业证。' : '简历投出去，回来了几个 offer。'),
        '去哪儿，决定了接下来几年在哪个城市、过什么样的日子。'],
      options: offers.map((o, i) => ({ id: 'o' + i, label: o.title, hint: (o.tag ? o.tag + ' · ' : '') + '月薪约 ' + pay(o) + ' · ' + (o.city || o.cityTier) + ' · ' + (o.state ? '国家分配，稳当' : o.stab >= 0.9 ? '高' : o.stab >= 0.7 ? '中' : '低') }))
    });
    const o = offers[Number(String(r).slice(1))] || offers[0];
    const rough = !state && W.employRate(L) < 0.88 && W.chance(L, (0.9 - W.employRate(L)) * 1.6);
    L.job = { title: o.title, jobs: o.jobs, salary: o.salary * 12, base: o.salary * 12, monthly: o.salary, sector: o.sector || 'corporate', stab: o.stab, level: 0, startYear: L.year, tag: o.tag, major: L.edu.major, track: o.track || '', tenure: !!o.tenure, tempYears: o.tempYears || 0 };
    L.cityTier = o.cityTier;
    L.city = o.city || W.cityOfTier(L, o.cityTier, L.cand.prov.name);
    L.workProv = W.CITY_PROV[L.city] || L.cand.prov.name;
    L.phase = 'work';
    if (rough) { L.job.salary = Math.round(L.job.salary * 0.94); log(L, ctx, '毕业后的头几个月不太顺，offer 比想象中少。', '-', null, 7); }
    log(L, ctx, o.state ? '分配通知下来了：你去' + L.city + '做' + o.title + '，月薪约 ' + pay(o) + '。'
      : o.track === 'stall' ? '你在' + L.city + '领了执照，当上了个体户，一个月能挣 ' + pay(o) + '上下。'
      : '你开始做' + o.title + '，在' + L.city + '，月薪约 ' + pay(o) + '。', '+', null, 8);
  };
  W.applyMarketCareer = function (L, o) {
    const pay = W.thenNow ? W.thenNow(L, o.salary * W.eraLevel(L).inc) : Math.round(o.salary) + ' 元';
    L.job = { title: o.title, jobs: o.jobs, salary: o.salary * 12, base: o.salary * 12, monthly: o.salary, sector: o.sector || 'corporate', stab: o.stab, level: 0, startYear: L.year, tag: o.tag, major: L.edu.major, track: o.track || '', tenure: !!o.tenure, tempYears: o.tempYears || 0,
      cluster: o.cluster, clusterId: o.clusterId, industry: o.industry, industryId: o.industryId, jobMatch: o.jobMatch, marketSalary: o.annual };
    L.cityTier = o.cityTier;
    L.city = o.city;
    L.workProv = W.CITY_PROV[L.city] || L.cand.prov.name;
    L.phase = 'work';
    if (o.clusterId) L.flags.marketCluster = o.clusterId;
    return pay;
  };
  W.offerCareer = async function (L, ctx) {
    if (L.money.debt > 0 && !L.flags.loanRepay) L.flags.loanRepay = Math.round(L.money.debt / 10);
    const market = L.year >= 2012 && L.edu.level !== 'phd' && L.cfg.cityClusters && L.cfg.cityClusters.length;
    if (!market) return offerLegacyCareer(L, ctx);
    const previous = L.job || (L.flags.marketCluster ? { clusterId: L.flags.marketCluster } : null), changes = L.flags.jobChanges || 0;
    const choice = await ctx.ask({
      id: 'careerStart', kicker: '毕业去向', title: previous ? '重新开始，怎么走' : '第一份工作，怎么开始', meta: meta(L),
      text: [previous ? '上一段工作结束了。你可以留在熟悉的城市群重新找，也可以趁换工作看看别处。' : '毕业以后，可以去公司应聘，也可以不急着坐进办公室。', '自由职业和小生意从眼下所在的城市做起，不必每接一份活就换一个城市群。'],
      options: [
        { id: 'accept', label: previous ? '留在当地，重新找工作' : '正式找工作，去公司入职', hint: previous ? '不搬家，重新挑选产业和岗位' : '先选城市群，再挑产业和岗位' },
        { id: 'intern', label: '先实习一年，再找工作', hint: '收入较低 · 积累经验，明年重新择业' },
        { id: 'gap', label: '间隔一年，先想清楚', hint: '备考、休息或做项目 · 明年再进入就业市场' },
        { id: 'self', label: '先做自由职业 / 小生意', hint: '时间自由，收入不稳定 · 就在现在的城市接单和经营' }
      ],
      w: { accept: 0.72, intern: 0.12, gap: 0.08, self: 0.08 }
    });
    if (choice === 'self') {
      L.phase = 'work'; L.flags.careerWaitUntil = L.year + 1;
      if (!L.cityTier) L.cityTier = '三四线';
      if (!L.city) { L.city = L.cand.prov.name + '（家）'; L.workProv = L.cand.prov.name; }
      const annual = 96000, monthly = Math.round(annual / 12 / 100) * 100;
      L.job = { title: '自由职业者', jobs: ['自由职业者', '小团队负责人'], salary: annual, base: annual, monthly, sector: 'flex', stab: 0.7, level: 0, startYear: L.year, tag: '自由职业 / 个体经营', track: 'freelance', major: L.edu.major, selfStart: true };
      log(L, ctx, previous ? '你留在' + L.city + '，做起了自由职业。接单、报价、交付，每一件事都得自己张罗。' : '你没有去公司报到，而是在' + L.city + '做起了自由职业。接单、报价、交付，每一件事都得自己张罗。', '', null, 8);
      return;
    }
    const o = await W.chooseMarketCareer(L, ctx, previous ? { clusterId: previous.clusterId, considerMove: changes >= 2, kicker: '重新择业' } : null);
    if (choice !== 'accept') {
      L.phase = 'work'; L.flags.careerWaitUntil = L.year + 1;
      if (choice === 'intern') {
        const annual = Math.round(o.annual * 0.3 / 1000) * 1000;
        L.job = { title: '实习生', jobs: ['实习生', '助理'], salary: annual, base: annual, monthly: Math.round(annual / 12), sector: 'corporate', stab: 1, level: 0, startYear: L.year, tag: '毕业实习', track: o.track, major: L.edu.major, tempYears: 1 };
        L.cityTier = o.cityTier; L.city = o.city; L.workProv = W.CITY_PROV[L.city] || L.cand.prov.name;
        log(L, ctx, '你没有急着签正式合同，先在' + L.city + '做起了实习生，打算一年后再认真选一次。', '', null, 8);
      } else if (choice === 'gap') {
        L.job = null;
        L.cityTier = '三四线'; L.city = L.cand.prov.name + '（家）'; L.workProv = L.cand.prov.name;
        log(L, ctx, '你把录用通知婉拒了，先在家乡休整一年。这一年用来备考、做项目，也把想去的方向想清楚。', '', null, 8);
      }
      return;
    }
    const pay = W.applyMarketCareer(L, o);
    const fit = o.jobMatch ? '专业对口' : '跨行就业';
    log(L, ctx, '你来到' + o.cluster + '的' + L.city + '，进入' + o.industry + '，开始做' + o.title + '。税前月薪约 ' + pay + '（' + fit + '）。', '+', null, 8);
  };

  // ---------- 工作年份的收支 ----------
  W.workEconomics = function (L, ctx) {
    const cfg = L.cfg, A = W.ASSUME, job = L.job, c = A.city[L.cityTier] || A.city['二线'];
    // 过去的年代，这一年的工资和物价是今天的几分之几（W.eraLevel）。job.salary 存的一直是按今天的工资结构算的数，真正拿到手的要乘上它
    const k = W.eraLevel ? W.eraLevel(L).inc : 1, past = k !== 1;
    if (!job) { L.money.income = 0; const lv = Math.min(L.money.savings, c.live * 12 * k); L.money.savings -= lv; W.ledgerAdd(L, 'living', lv); return; }
    if (L.year > job.startYear) {
      let g;
      // 过去的日子里，工资随大环境涨落的那一部分已经算在 W.eraLevel 里，这里只留晋升和个人浮动
      if (job.sector === 'public') g = (past ? 0 : A.growthPublic) + (W.chance(L, 0.1) ? 0.04 : 0);
      else if (job.biz) g = (job.biz.big ? 0.32 : 0.06) + W.normal(L) * 0.25;
      else if (job.sector === 'flex') g = (past ? 0 : A.growthFlex) + W.normal(L) * 0.12;
      // 统一分配的年代，银行这些单位也一样：工资跟着国家统一调，自己只有一点浮动；高中毕业进厂的头几年有学徒转正、定级
      else if (job.sector === 'soe' || (past && W.isAssigned(L))) g = (past ? 0 : A.growthSoe) + W.normal(L) * 0.02 + (L.edu.level === 'highschool' && L.year - job.startYear <= 8 ? 0.04 : 0);
      else {
        const curve = W.ageWageGrowth(cfg.prob, L.age);
        g = (curve != null ? curve : A.growthCorporate.find(x => L.age <= x[0])[1]) + (L.focus === 'work' ? 0.02 : 0) + W.normal(L) * 0.04;
      }
      job.salary = Math.max(provSmiMonthly(L) * 12 * 0.45, Math.round(job.salary * (1 + g)));
      // 统一分配的年代工资压得很平：国营单位和机关里的，不低于当地平均工资的 55%，不高于 2 倍
      if (W.isAssigned && W.isAssigned(L) && job.sector !== 'flex') job.salary = clamp(job.salary, provSmiMonthly(L) * 12 * 0.55, provSmiMonthly(L) * 12 * 2);
    }
    let gross = job.salary * k * (W.eraBonus ? W.eraBonus(L) : 1);
    // 在家照顾走不动的父母的人，工作要受影响
    if (L.flags.care === 'home' && W.careActive(L)) gross *= 1 - W.ASSUME.elderCare.homeIncomeCut;
    const wv = L.flags.wave;
    if (wv && L.year >= wv.from && L.year <= wv.until) gross += job.salary * k * W.waveShare(wv, L.year);
    // 外派：补贴是工资的一倍多，两三年；远程办公：幸福高一点、人际淡一点
    const xp = L.flags.expat;
    if (xp && L.year >= xp.from && L.year <= xp.until) { gross += job.salary * k * 0.6; L.st.s -= 1; }
    else if (xp && L.year === xp.until + 1) { L.flags.expat = null; log(L, ctx, '外派期满，你回来了。', '+'); }
    if (L.flags.remote) { L.st.h += 0.6; L.st.s -= 0.4; }
    // 央企负责人限薪（2015 年 1 月起）：年薪降了一成多
    if (L.year === 2015 && job.sector === 'soe' && job.level >= 2 && !L.flags.payCut) { L.flags.payCut = true; job.salary = Math.round(job.salary * 0.85); log(L, ctx, '央企负责人限薪了，你的年收入降了一成多。', '-'); }
    let dole = 0;
    if (job.gap > 0) {
      job.gap--; gross = 0;
      // 空窗的大半年里领失业保险金
      dole = W.dole(L);
      // 被裁后的空窗期结束：这时才写结果
      if (job.gap === 0 && L.flags.gapFind) {
        job.salary = Math.round(job.salary * (L.flags.gapSalary || 0.9)); job.level = 0; job.title = job.jobs[0];
        log(L, ctx, '大半年以后，你找到了新工作，薪水比原来低。', '-', null, 3); L.st.h -= 4;
        L.flags.gapFind = false;
      }
    }
    L.money.income = gross + dole;
    // 缴费指数是本人的缴费基数 ÷ 当年的社平工资，两边都按那一年的水平算；缴费基数不一定是全部工资（W.contributionBase）
    const smi = gross > 0 ? provSmiMonthly(L) * Math.pow(1 + A.pension.realSmiGrowth, Math.max(0, L.year - cfg.dataYear)) * k : 0;
    let paid = null, fundPay = 0;
    if (gross > 0) {
      paid = W.contributionBase(L, job, gross, smi);
      if (paid.ins) {
        const r = nz(cfg.ret.accountReturn, A.pension.accountReturn);
        L.pen.years++; L.pen.n++;
        L.pen.sumIdx += paid.idx;
        // 个人账户建立以前的年头（企业 1997 年、机关事业单位 2014 年 10 月以前）没有个人账户，是视同缴费：算缴费年限，另有过渡性养老金
        const noAccount = job.sector === 'public' ? L.year < 2015 : L.year < 1997;
        if (!noAccount) L.pen.account = L.pen.account * (1 + r) + paid.wage * 0.08;
        if (job.sector === 'flex') L.pen.flex = true;
        // 机关事业单位 2014 年 10 月起另有职业年金（单位 8% + 个人 4%）
        if (job.sector === 'public') { if (L.year >= 2015) L.pen.annuity = (L.pen.annuity || 0) * (1 + r) + paid.wage * 0.12; else L.pen.trans = (L.pen.trans || 0) + 1; }
        else if (L.year < 1997) L.pen.trans = (L.pen.trans || 0) + 1;
      } else L.pen.res = (L.pen.res || 0) + 1;    // 没参加职工养老的年头：算居民养老的缴费年限
      // 住房公积金：单位和个人各缴一份，基数的上限是社平工资的 3 倍
      fundPay = Math.round(Math.min(gross, smi * 12 * 3) * W.fundRate(L, job));
      if (fundPay > 0) { if (!L.fund) L.fund = { balance: 0, rate: 0 }; L.fund.rate = W.fundRate(L, job); L.fund.balance += fundPay * 2; L.flags.fundEver = true; }
    }
    const social = paid ? W.socialCost(L, job, gross, paid) : 0, afterSocial = Math.max(0, gross - social) + dole, tax = afterSocial > 0 ? W.incomeTax(afterSocial, W.taxDeduction(L)) : 0;
    // 本人到手（扣完社保、个税和自己缴的那份公积金）；配偶的收入已经按那一年的水平算过（W.spouseIncome）
    const own = afterSocial - tax - fundPay, spouse = L.family.married ? W.spouseIncome(L) * 0.84 : 0;
    let net = own + spouse;
    if (L.flags.side && gross > 0) { net += gross * 0.12; W.ledgerAdd(L, 'otherIn', gross * 0.12); }
    const fam = L.family.children ? A.familyLiveMult : L.family.married ? 1.4 : 1;
    let out = c.live * 12 * fam * k;
    const h = L.money.house, rentAmt = c.rent * 12 * (L.family.married ? 1.6 : 1) * k;
    let mortgage = 0, rentPay = 0;
    if (h) {
      const bal0 = h.balance;
      for (let m = 0; m < 12; m++) {
        const interest = h.balance * h.rate / 12;
        h.balance = Math.max(0, h.balance - Math.max(0, h.pay - interest));
      }
      mortgage = h.pay * 12; out += mortgage;
      if (L.ledger) { const pr = Math.max(0, bal0 - h.balance); L.ledger.mortgageInt += Math.max(0, mortgage - pr); L.ledger.housePrincipal += pr; }
    } else {
      const atHome = L.cityTier === '三四线' && !L.family.married && L.cand.urban === L.city.startsWith(L.cand.prov.name) && W.chance(L, 0.5);
      if (!atHome) { rentPay = rentAmt; out += rentPay; }
    }
    let kids = 0, kidOut = 0;
    const kidMult = (L.cityTier === '一线' || L.cityTier === '新一线') ? 1.25 : L.cityTier === '三四线' ? 0.8 : 1;
    for (const by of L.family.childBorn) {
      const a = L.year - by;
      if (a < 0) continue;
      if (a < 18) { kids++; kidOut += W.childCost(L, a) * kidMult * k; }
      else if (a <= 22 && (L.family.kids || []).some(x => x.born === by && x.college)) kidOut += 30000 * k;    // 读了大学的：学费加生活费
    }
    out += kidOut;
    const parentPay = L.age >= 28 ? A.parentSupportPerMonth * 12 * (L.age >= 50 ? 1.5 : 1) * (L.cand.q <= 2 ? 1.3 : L.cand.q >= 4 ? 0.5 : 1) * k : 0;
    out += parentPay;
    const carPay = L.flags.car ? 12000 * k : 0;
    out += carPay;
    // 商业保险的保费；楼盘停工的那几年，一边还月供一边租房
    const insPay = L.flags.insure && L.age < 60 ? 6000 * k : 0;
    out += insPay;
    const presaleRent = L.flags.presaleStalled && !L.flags.presaleDone ? rentAmt : 0;
    out += presaleRent;
    // 离婚以后不带孩子的一方付抚养费（收入的两成，到孩子 18 岁）；带孩子的收到对方给的
    const sup = L.flags.support, supPay = sup && L.year <= sup.until && sup.pay ? Math.max(0, afterSocial - tax) * 0.2 * Math.min(2, sup.n) : 0, supIn = sup && L.year <= sup.until && !sup.pay ? 2500 * 12 * sup.n * k : 0;
    if (supPay) out += supPay;
    if (supIn) net += supIn;
    // 父母失能以后的照护：请护工、住养老院的钱（独生子女一个人担，有兄弟姐妹的分摊）；在家照顾的人收入打八折
    const careCost = W.careCost(L) * k;
    if (careCost > 0) out += careCost;
    const need = out;
    // 生活开销随收入走：全国居民平均把可支配收入的 68% 花掉，收入越高花掉的比例越低（《中国统计年鉴 2026》）。
    // 上面算的基本开销（住、孩子、父母、车）比这个数还小的时候，按这个比例花
    const size = 1 + (L.family.married ? 1 : 0) + kids;
    if (net > 0) out = Math.max(out, W.consumeShare(cfg, net / size) * net);
    // 记账（报告里的「这一生的账单」）：钱从哪来、到哪去，按年累加，都是 2026 年物价。
    // 「吃穿用度」是总开销里除了房租房贷、孩子、父母、养车、保险、抚养费、照护、读书以外的部分（含随收入走的那一部分）
    const lg = L.ledger;
    if (lg) {
      lg.earn += gross; lg.spouse += spouse; lg.otherIn += dole + supIn; lg.tax += tax; lg.social += social; lg.fundSelf += fundPay; lg.fundIn += fundPay;
      lg.mortgage += mortgage; lg.rent += rentPay + presaleRent; lg.kids += kidOut; lg.parents += parentPay + careCost; lg.car += carPay; lg.insurance += insPay; lg.support += supPay;
      lg.study += L.flags.ptMaster ? 20000 * k : 0;
      lg.out += out; lg.living += Math.max(0, out - (mortgage + rentPay + presaleRent + kidOut + parentPay + carPay + insPay + supPay + careCost));
    }
    let repay = 0;
    if (L.money.debt > 0) { repay = Math.min(L.money.debt, L.flags.loanRepay || 8000); L.money.debt -= repay; }
    if (L.ledger) L.ledger.repay += repay;
    { const sv = L.money.savings; L.money.savings = Math.max(0, sv + net - out - repay); if (L.ledger) L.ledger.short += Math.max(0, -(sv + net - out - repay)); }
    { const sv0 = L.money.savings; L.money.savings *= 1 + A.savingsReturn; W.ledgerAdd(L, 'interest', L.money.savings - sv0); }
    // 在职研究生：三年里每年花两万，周末都搭进去；读完以后升职的机会更大
    if (L.flags.ptMaster) {
      L.money.savings = Math.max(0, L.money.savings - 20000 * k); L.st.k += 4; L.st.he -= 0.5;
      if (L.year >= L.flags.ptMaster.until) {
        L.flags.ptMaster = null; L.flags.ptDone = true; job.salary = Math.round(job.salary * 1.06);
        if (ctx) log(L, ctx, '在职研究生读完了。文凭到手，工资也调了一档。', '+');
      }
    }
    // 本人到手 own、配偶到手 spouse、基本开销 need，界面分开显示
    L.flags.flow = { net, out, repay, kids, own, spouse, need, social, fund: fundPay, tax, dole };
    // 重心
    if (L.focus === 'work') { L.st.k += 2; L.st.he -= 1.5; L.st.h -= 0.5; L.st.s -= 0.5; }
    else if (L.focus === 'family' || L.year < (L.flags.familyUntil || 0)) { L.st.s += 4; L.st.h += 2.5; }
    else if (L.focus === 'health') { L.st.he += 3; L.money.savings = Math.max(0, L.money.savings - 1500); L.st.h += 0.5; }
    else if (L.focus === 'learn') { L.st.k += 4; L.st.h -= 0.5; }
    else if (L.focus === 'fun') { L.st.h += 3; }
    else { L.st.k += 1; L.st.h += 1; L.st.s += 1; }
  };

  // ---------- 每年都会检查的人生节点 ----------
  W.lifeEvents = function (L, ctx) {
    if (L.phase === 'bachelor' || L.phase === 'college' || L.phase === 'master' || L.phase === 'phd' || L.phase === 'score') return;
    if (L.flags.newborn === L.year) {
      const gender = W.chance(L, 0.5) ? 'f' : 'm';
      L.family.kids = L.family.kids || [];
      L.family.kids.push({ name: W.makeName(L.rng, gender), gender, born: L.year });
      L.family.children = L.family.childBorn.length;
      log(L, ctx, (gender === 'f' ? '女儿' : '儿子') + '出生了，取名' + L.family.kids[L.family.kids.length - 1].name + '。', '+'); L.st.h += 10; L.st.s += 6;
    }
    for (const k of L.family.kids || []) {
      const a = L.year - k.born;
      if (a === 3) log(L, ctx, k.name + '上幼儿园了。');
      if (a === 6 && L.year >= 2010) log(L, ctx, k.name + '上小学了。' + (L.money.house ? '' : '你们租的地方对着学校，房租贵了一些。'), '', null, 8);
      if (a === 15) log(L, ctx, k.name + '中考了。', '', null, 6);
      if (a === 18) log(L, ctx, k.name + '也走进了考场。', '+', null, 6);
      if (a === 19) {
        k.college = W.chance(L, 0.6);
        log(L, ctx, k.college ? k.name + '考上了大学，去外地读书了。学费、生活费，一年三万。' : k.name + '没有再读书，开始自己找工作。', '', null, 8);
      }
      if (a === 22 && k.college) log(L, ctx, k.name + '大学毕业，开始自己挣钱了。', '', null, 6);
      // 孩子结婚（25～33 岁之间）：多数父母会出一笔钱，儿子的首付、女儿的嫁妆
      if (a >= 25 && a <= 33 && !k.married && W.chance(L, 0.1)) {
        k.married = L.year;
        const kk = W.eraLevel ? W.eraLevel(L).inc : 1, boy = k.gender === 'm';
        const give = Math.min(L.money.savings, Math.round((L.cityTier === '一线' || L.cityTier === '新一线' ? 300000 : 150000) * (boy ? 1 : 0.6) * kk));
        if (W.chance(L, 0.6) && give >= 20000 * kk) { L.money.savings -= give; W.ledgerAdd(L, 'kids', give); log(L, ctx, k.name + '结婚了。' + (boy ? '首付' : '嫁妆') + '你出了一笔，掏空了大半积蓄。', '+'); }
        else log(L, ctx, k.name + '结婚了。你在婚礼上喝多了。', '+');
        L.st.h += 5;
      }
    }
    // 爱人的工作也会丢（一年约 3%，失业一两年）
    const sp = L.family.spouse;
    if (L.family.married && sp && sp.working && L.age + sp.ageDiff < W.spouseRetireAge(L, sp)) {
      if (sp.jobless && L.year > sp.jobless.until) { sp.jobless = null; log(L, ctx, '爱人又找到了工作。', '+'); }
      else if (!sp.jobless && W.chance(L, 0.03)) { sp.jobless = { from: L.year, until: L.year + (W.chance(L, 0.5) ? 1 : 2) }; log(L, ctx, '爱人失业了，在家待了一阵。', '-'); L.st.h -= 3; }
    }
    if (ctx && ctx.classmates && W.chance(L, 0.12)) {
      // 挑谁、挑哪一句，各抽一次随机数：同学的人生算没算出来、算得快不快，本人这段人生的随机数都不走样
      const u = L.rng(), v = L.rng();
      // 挑同学这一年带记号的事（句子里只有开头一个「你」的，换成名字才读得通）；2012 年以前没有同学群
      const make = () => {
        const list = ctx.classmates().filter(pl => !pl.report || L.age <= pl.report.retireAge), c = list.length ? list[Math.floor(u * list.length)] : null;
        if (!c) return null;
        const rows = c.log.filter(x => x.age === L.age && x.mark && x.text.indexOf('你写下') < 0 && x.text.indexOf('你', 1) < 0);
        if (!rows.length) return null;
        const row = rows[Math.floor(v * rows.length)];
        // 月份照那件事自己的写（不指定月份会再抽一次随机数）
        return { text: (L.year >= 2012 ? '同学群里：' : '同学来信说，') + c.cand.name + row.text.replace(/^你/, ''), mark: row.mark === '-' ? '-' : '', m: row.m || 6 };
      };
      // 界面那边有钩子：写下哪一句记进存档，接着走的时候照原样补回来
      if (ctx.clsNews) ctx.clsNews(make);
      else { const e = make(); if (e) log(L, ctx, e.text, e.mark, null, e.m); }
    }
    for (const m of [100000, 300000, 1000000, 3000000]) {
      if (L.money.savings >= m && !L.flags['m' + m]) { L.flags['m' + m] = true; log(L, ctx, '你的存款第一次到了 ' + W.wan(m) + '。', '+'); }
    }
    // 1998 年房改：单位分的房子按成本价卖给个人（分的多是六十平米左右的旧房，成本价按市价的三成估）
    const alloc = L.money.house;
    // 期房（2021 年以后买的）：两年以后交付；停了工的再等三年（「保交楼」）
    const ps = L.flags.presale;
    if (ps && !ps.done && L.year >= ps.year + 2) {
      ps.done = true;
      if (ps.bust) { L.flags.presaleStalled = L.year; L.st.h -= 12; L.st.s -= 4; log(L, ctx, '楼盘停工了。你一边租房一边还着月供，业主群里天天在商量怎么办。', '-'); }
      else { L.st.h -= 4; log(L, ctx, '楼盘延期交付了大半年，你终于搬进了自己的房子。', ''); }
    }
    if (L.flags.presaleStalled && !L.flags.presaleDone && L.year >= L.flags.presaleStalled + 3) { L.flags.presaleDone = true; L.st.h += 6; log(L, ctx, '「保交楼」的资金下来了，停工的楼盘交付了。', '+'); }
    if (alloc && alloc.allocated && !alloc.bought && L.year >= 1998) {
      const cfg = L.cfg, A = W.ASSUME, today = nz(cfg.life.priceByTier[L.cityTier], A.city[L.cityTier].price) * 60, mkt = today * (W.eraLevel ? W.eraLevel(L).house : 1), cost = Math.round(mkt * 0.3);
      alloc.bought = true;
      // 房改时差不多家家都把房子买了下来，成了自己的：一时拿不出全款的，欠着以后慢慢还
      alloc.base = Math.round(today * 0.85);
      const short = Math.max(0, cost - L.money.savings);
      L.money.savings = Math.max(0, L.money.savings - cost); W.ledgerAdd(L, 'houseDown', cost);
      if (short > 0) { L.money.debt += short; L.flags.loanRepay = Math.max(L.flags.loanRepay || 0, Math.round(L.money.debt / 10)); log(L, ctx, '房改了：你按成本价把单位分的房子买了下来，钱是欠着的，以后慢慢还。', '+'); }
      else log(L, ctx, '房改了：你按成本价把单位分的房子买了下来，成了自己的。', '+');
    }
    // 单位分的房子没有贷款，谈不上还清和降息
    if (L.money.house && !L.money.house.allocated && L.money.house.balance <= 0 && !L.flags.paidOff) { L.flags.paidOff = true; log(L, ctx, '房贷还清了。', '+'); }
    if (L.money.house && !L.money.house.allocated && !L.flags.rateCut && L.year - L.money.house.year >= 2 && W.chance(L, 0.08)) {
      L.flags.rateCut = L.year; L.money.house.pay *= 0.9;
      log(L, ctx, '房贷利率降了，月供少了一些。', '+');
    }
    // 父母总会老去：按分年龄死亡概率，每位健在的父母每年各算一次
    {
      const alive = [];
      if (!L.flags.lostFather) alive.push({ name: '父亲', q: W.mortalityQ(L.cfg.prob, L.age + 28, 'm') });
      if (!L.flags.lostMother) alive.push({ name: '母亲', q: W.mortalityQ(L.cfg.prob, L.age + 26, 'f') });
      for (const p of alive) {
        if (p.q > 0 && W.chance(L, p.q)) {
          L.flags.parentLost = (L.flags.parentLost || 0) + 1;
          if (p.name === '父亲') L.flags.lostFather = true; else L.flags.lostMother = true;
          log(L, ctx, p.name + '走了。', '-');
          L.st.h -= 10; L.st.s -= 5;
          { const fc = Math.min(L.money.savings, 10000 * (W.eraLevel ? W.eraLevel(L).inc : 1)); L.money.savings -= fc; W.ledgerAdd(L, 'parents', fc); }
        }
      }
    }
  };
  W.noteYear = function (L) {
    (L.years = L.years || []).push({ age: L.age, phase: L.phase, focus: L.focus });
  };


  // 第三个 offer 是国企的概率：按应届生进国企的真实比例放大三倍（三个 offer 里玩家大约三成一选它）
  W.soeOfferChance = function (L) {
    const s = L.edu.level === 'highschool' ? null : (L.edu.level === 'college' ? L.cfg.prob.soe.college : L.cfg.prob.soe.bachelor);
    return s != null ? clamp(s * 3, 0.1, 0.85) : 0.45;
  };

  // ---------- 花钱 ----------
  const isStudent = L => ['bachelor', 'college', 'master'].indexOf(L.phase) >= 0;
  // 学生的零花钱不折算；工作以后花的钱按那一年的水平算
  W.spendCost = (L, it) => { const c = isStudent(L) && it.costStudent != null ? it.costStudent : it.cost; return isStudent(L) ? c : c * (W.eraLevel ? W.eraLevel(L).inc : 1); };
  W.canSpend = function (L, it) {
    if (it.adult && L.age < 23) return false;
    if (it.available && !it.available(L)) return false;
    if (L.flags['spend_' + it.id] === L.year) return false;
    const c = W.spendCost(L, it);
    if (c == null) return false;
    // 工作的人就算没存款，也能从当月工资里挤出一点
    return isStudent(L) ? (L.flags.pocket || 0) >= c : L.money.savings + 2000 >= c;
  };
  W.spend = function (L, it, ctx) {
    if (!W.canSpend(L, it)) return false;
    const c = W.spendCost(L, it);
    if (isStudent(L)) L.flags.pocket -= c; else { const sc = Math.min(L.money.savings, c); L.money.savings -= sc; W.ledgerAdd(L, it.id === 'learn' || it.id === 'license' ? 'study' : it.id === 'parents' ? 'parents' : 'fun', sc); }
    L.flags['spend_' + it.id] = L.year;
    if (it.set) L.flags[it.set] = true;
    W.stat(L, it.fx);
    if (it.quit) it.quit(L, ctx);
    else if (ctx !== null) log(L, ctx, '你' + it.name + '。', '+');
    return true;
  };

  W.workEvents = function (L, ctx) {
    const pool = W.WORK_EVENTS.filter(e => (!e.if || e.if(L)) && (!e.from || L.year >= e.from) && (!e.to || L.year <= e.to));
    for (const e of W.pickEvents(L, pool, W.chance(L, 0.6) ? 1 : 0)) {
      // 带季节的事件（年终奖、春节、开学）只在自己的月份还没过时出现
      if (e.m != null && W.monthOrder(L, e.m) < (L.tm == null ? -1 : L.tm)) continue;
      W.stat(L, e.fx && e.fx.m && W.eraLevel ? Object.assign({}, e.fx, { m: e.fx.m * W.eraLevel(L).inc }) : e.fx); log(L, ctx, e.t, e.mark, null, e.m);
    }
  };
})(window.D750);

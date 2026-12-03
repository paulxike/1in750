window.D750 = window.D750 || {};
(function (W) {
  // ---------- 出远门：旅游、出差、回家 ----------
  // 工作以后（和读研的人）每年查一遍。出不出门旅游，按全国人均出游次数来定（data/life/travel.json：文化和旅游部的国内出游人次 ÷ 年末人口）；
  // 一年出几趟、去哪儿、怎么去、花多少钱，各行各业出差有多勤，是模型估计（下面的 W.TRAVEL）。
  // 写进纪事的这几句带着自己的月份（dated），一年结束前和时代事件一起按月份插回纪事中间
  const clamp = W.clamp;
  const P = W.TRAVEL = {
    // 各行各业一年里至少出一趟差的概率（模型估计：没有分行业的出差统计）
    BIZ: { sales: 0.85, tech: 0.5, rd: 0.55, mfg: 0.5, build: 0.75, finance: 0.3, office: 0.3, plant: 0.28, teacher: 0.22, worker: 0.12, med: 0.25, law: 0.35, media: 0.5, ngo: 0.3, academia: 0.55, boss: 0.5, stall: 0.6, selfmedia: 0.45, freelance: 0.25, gig: 0.05, farm: 0.08 },
    BIZ_LOG: 0.5,       // 出了差，写进纪事的比例（常出差的人不会年年都写）
    TOUR_LOG: 0.5,      // 出了门，写进纪事的比例
    HOME_LOG: 0.3,      // 在外省工作的人，春节回家那一句写进纪事的比例
    perCapitaK: 0.5,    // 这一年至少出一趟远门的概率 ≈ 1 − e^(−0.5 × 人均出游次数)
    tripsK: 0.32        // 一年出门的次数 ≈ 泊松（0.45 × 人均出游次数）：统计里有一日游和探亲，不是每一趟都是旅行
  };
  // 旅游的去处：[地方, 省, 类型, 热度, 哪一年起]。热度是相对的，再按离得近的优先
  const SPOTS = [
    ['北京', '北京', 'capital', 10, 1950], ['上海', '上海', 'shanghai', 6, 1950], ['杭州', '浙江', 'hangzhou', 8, 1950], ['苏州', '江苏', 'suzhou', 5, 1950], ['南京', '江苏', 'nanjing', 5, 1950],
    ['无锡', '江苏', 'taihu', 3, 1980], ['西安', '陕西', 'terracotta', 7, 1980], ['桂林', '广西', 'guilin', 7, 1980], ['黄山', '安徽', 'huangshan', 4, 1985], ['泰安', '山东', 'taishan', 4, 1985],
    ['峨眉山', '四川', 'emei', 3, 1990], ['承德', '河北', 'chengde', 2, 1990], ['秦皇岛', '河北', 'beidaihe', 5, 1980], ['青岛', '山东', 'seaside', 6, 1985], ['大连', '辽宁', 'seaside', 5, 1990],
    ['厦门', '福建', 'seaside', 6, 1995], ['三亚', '海南', 'beach', 5, 1996], ['昆明', '云南', 'kunming', 3, 1995], ['大理', '云南', 'dali', 3, 1997], ['丽江', '云南', 'lijiang', 5, 1997],
    ['张家界', '湖南', 'zhangjiajie', 4, 1999], ['九寨沟', '四川', 'jiuzhaigou', 4, 1998], ['哈尔滨', '黑龙江', 'ice', 4, 1999], ['拉萨', '西藏', 'lhasa', 3, 2004], ['敦煌', '甘肃', 'dunhuang', 2, 2000],
    ['呼伦贝尔', '内蒙古', 'grass', 2, 2005], ['成都', '四川', 'panda', 7, 2010], ['重庆', '重庆', 'chongqing', 6, 2016], ['长沙', '湖南', 'changsha', 5, 2017], ['稻城', '四川', 'daocheng', 2, 2016],
    ['海晏', '青海', 'qinghai', 2, 2016], ['淄博', '山东', 'zibo', 2, 2023], ['天水', '甘肃', 'tianshui', 1, 2024], ['阿勒泰', '新疆', 'altay', 1, 2024], ['伊宁', '新疆', 'yili', 2, 2015],
    ['长白山', '吉林', 'changbai', 2, 2010], ['洛阳', '河南', 'luoyang', 4, 1995]
  ];
  const ACT = {
    capital: ['在天安门前看了升旗，爬了一趟长城', '逛了故宫，在景山顶上看了一次日落'],
    shanghai: ['逛了外滩，在南京路上走了一晚'], hangzhou: ['绕着西湖走了一整天'], suzhou: ['逛了两处园林，在平江路上喝了一杯茶'], nanjing: ['去了中山陵，晚上在夫子庙吃了一碗鸭血粉丝'],
    taihu: ['在太湖边住了一晚'], terracotta: ['看了兵马俑，又在回民街吃了一圈'], guilin: ['坐竹筏游了漓江，在阳朔住了两晚'], huangshan: ['爬了两天，在山上的旅馆住了一宿'],
    taishan: ['夜里爬泰山，在山顶等到日出'], emei: ['爬到金顶，看到了云海'], chengde: ['逛了避暑山庄'], beidaihe: ['在北戴河的海边住了一个星期'], seaside: ['在海边住了两晚，天天下水'],
    beach: ['在沙滩上躺了三天，晒脱了一层皮'], kunming: ['在滇池边喂了一下午的红嘴鸥'], dali: ['租了辆自行车，环着洱海骑了一天'], lijiang: ['在古城里住了四天，哪儿也没去'],
    zhangjiajie: ['在山里走了三天，腿疼了一个星期'], jiuzhaigou: ['看了一路的彩池'], ice: ['看了冰灯，在中央大街啃了一根冰棍'], lhasa: ['在布达拉宫前拍了一张照，头疼了两天'],
    dunhuang: ['看了莫高窟，又在鸣沙山骑了骆驼'], grass: ['在草原上骑了马，晚上住在毡房里'], panda: ['看了大熊猫，吃了三顿火锅'], chongqing: ['吃了火锅，在洪崖洞挤了两个小时'],
    changsha: ['排了两小时的队，吃到小龙虾'], daocheng: ['在雪山下走了一天'], qinghai: ['绕着青海湖骑了一段，天蓝得不像话'], zibo: ['赶了一趟烤串，卷了两张小饼'],
    tianshui: ['看了麦积山石窟'], altay: ['在额尔齐斯河边发了一天呆'], yili: ['在草原上住了一晚'], changbai: ['看了天池，运气好没有雾'], luoyang: ['看了龙门石窟']
  };
  const NICK = { 秦皇岛: '北戴河', 泰安: '泰山', 海晏: '青海湖', 伊宁: '伊犁', 呼伦贝尔: '呼伦贝尔草原' };
  // 出境：[地方, 类型, 热度, 哪一年起]
  const ABROAD = [['香港', 'hk', 5, 1985], ['澳门', 'macau', 2, 1985], ['泰国', 'sea', 6, 1995], ['新马泰', 'tour', 3, 1993], ['日本', 'japan', 5, 2000], ['韩国', 'korea', 3, 2007], ['欧洲', 'europe', 3, 2004], ['台湾', 'taiwan', 2, 2008], ['马尔代夫', 'maldives', 2, 2010], ['土耳其', 'tour', 1, 2012]];
  const ACT_ABROAD = { hk: ['逛了维多利亚港，买了一堆药妆和金饰'], macau: ['逛了大三巴，在老城的蛋挞店排了队'], sea: ['在普吉岛的海边住了五天，晒黑了一圈'], tour: ['跟着旅行团十一天跑了八个国家', '报了团，一圈走下来天天在大巴上'], japan: ['赶上了樱花，在京都的巷子里走了三天'], korea: ['逛了明洞，在济州岛租了一辆车'], europe: ['在卢浮宫前排了两个小时的队'], taiwan: ['绕着岛骑了一段，吃了夜市'], maldives: ['在水屋里住了四晚，出门就是海'] };
  // 出差：各行各业常去的地方（都是城市；from 是这样的出差哪一年起才有）
  const BIZ = {
    sales: { text: ['你去了趟{c}见客户，在人家厂里守了两天才见到人。', '你跑了{c}的客户，签回来一张订单，回程的车上睡了一路。', '为了一个单子你跑了一趟{c}，晚上陪客户聊到十一点。'], cities: 'any' },
    tech: { text: ['公司派你去{c}给客户部署系统，在那边住了半个月。', '你去{c}支援项目，天天改到后半夜。', '你去{c}参加总部的评审，讲了一下午方案。'], cities: 'tech', from: 1998 },
    rd: { text: ['你去{c}对接试验，来回一个星期。', '你去{c}参加行业展会，在展台前站了三天。'], cities: 'tech', from: 1995 },
    mfg: { text: ['厂里派你去{c}的设备厂家学习，去了两个星期。', '你去{c}处理一批退货，在仓库里数了两天零件。'], cities: 'any', from: 1990 },
    build: { text: ['项目在{c}，你一个月才回一次家。', '你去{c}的工地驻场，住的是活动板房。'], cities: 'any', from: 1990 },
    finance: { text: ['你去{c}参加培训，考了一场试。', '你去{c}开会，回来带了一摞材料。', '你跟着行长去{c}考察了两个客户。'], cities: 'big' },
    office: { text: ['你跟着处里去{c}考察学习了一周。', '你去{c}开会，听了两天报告。', '单位组织去{c}参观学习，你在车上睡了一路。'], cities: 'big' },
    plant: { text: ['厂里组织去{c}的兄弟厂参观，你去了三天。', '你去{c}参加行业会议，领了一个奖。'], cities: 'any' },
    teacher: { text: ['你去{c}参加教研培训，听了三天课。', '你去{c}监考，早上五点就起了床。', '你带着学生去{c}参加比赛，比他们还紧张。'], cities: 'near' },
    worker: { text: ['厂里派你去{c}学习新设备，去了三天。', '你们班组去{c}交流，回来发了件纪念衫。'], cities: 'near' },
    med: { text: ['你去{c}参加学术会议，认识了不少同行。', '你去{c}的医院进修了三个月，每周只回一次家。', '你去{c}参加培训，考了一个证。'], cities: 'big' },
    law: { text: ['你去{c}出庭，头一天夜里还在改材料。', '你去{c}见当事人，在法院门口等了一个上午。'], cities: 'near' },
    media: { text: ['你去{c}出了一趟差，采访了三天。', '你去{c}拍片子，设备比人还多。'], cities: 'any' },
    ngo: { text: ['你去{c}的项目点跑了一个星期，回来晒黑了。'], cities: 'near' },
    academia: { text: ['你去{c}参加学术会议，做了一个十分钟的报告。', '导师带你去{c}开会，你负责放幻灯片。', '你去{c}参加答辩，站在台上手心全是汗。'], cities: 'tech', from: 1995 },
    boss: { text: ['你去{c}见客户，谈成了一单。', '你去{c}看市场，顺手谈下两个代理。'], cities: 'big' },
    stall: { text: ['你去{c}进了一批货，坐了两天一夜的火车扛回来。', '你听说{c}的批发市场便宜，起了个大早去赶集。'], cities: 'market' },
    selfmedia: { text: ['你去{c}拍了一期视频，在街头吃了一圈。', '你跑到{c}探店，一条视频拍了一整天。'], cities: 'big', from: 2013 },
    freelance: { text: ['你去{c}见客户，当场改了三版方案。'], cities: 'near', from: 2004 },
    farm: { text: ['你去{c}的农资市场转了一圈，顺道看了个展会。'], cities: 'near', from: 2010 },
    gig: { text: [], cities: 'near' }
  };
  const BIZ_CITIES = {
    big: ['北京', '上海', '广州', '深圳', '成都', '杭州', '武汉', '南京', '西安', '重庆'],
    tech: ['北京', '上海', '深圳', '杭州', '广州', '南京', '成都', '武汉', '西安'],
    market: ['广州', '义乌', '温州', '武汉', '沈阳', '郑州', '临沂', '成都']
  };
  const HOME_TEXT = {
    old: ['春节你挤上了回家的火车，站了十几个小时才到家。', '过年回家，你在火车站排队排了一夜才买到票。', '你没回家过年，一个人在宿舍煮了一锅饺子。'],
    mid: ['春运的火车票不好买，你定了三个闹钟才抢到一张硬座。', '春节你回家待了五天，一半时间在路上。', '今年你把爸妈接过来过年，一家人在出租屋里吃了年夜饭。'],
    new: ['你提前半个月就开始刷回家的票，开售一分钟就没了，候补了三天才补上。', '春节你开着车回了家，高速上堵了六个小时。', '春节回家的机票比平时贵了一倍，你还是买了。', '过年你把爸妈接来了，一家人在工作的地方吃了年夜饭。']
  };

  // 这一年全国人均出游次数、每百人出境旅游的人次
  function stat(cfg, year, table) {
    const t = cfg && cfg.travel && cfg.travel[table];
    if (!t) return null;
    let y = null;
    for (const k of Object.keys(t)) { const n = Number(k); if (n <= year && (y == null || n > y)) y = n; }
    if (y == null) y = Math.min.apply(null, Object.keys(t).map(Number));
    return t[y];
  }
  const population = (cfg, year) => stat(cfg, year, 'population') || 14;
  W.tourPerCapita = function (cfg, year) { const d = stat(cfg, year, 'domesticTrips'); return d == null ? null : d / population(cfg, year); };
  W.outboundPerCapita = function (cfg, year) { const d = stat(cfg, year, 'outboundTrips'); return d == null ? 0 : d / population(cfg, year); };
  // 本人年收入是当地社平工资的多少倍（没有收入的看存款）
  function incomeRel(L) {
    const job = L.job;
    if (job && L.money.income > 0 && W.provSmiMonthly) { const avg = W.provSmiMonthly(L) * 12 * (W.eraLevel ? W.eraLevel(L).inc : 1); if (avg > 0) return L.money.income / avg; }
    return L.money.savings > 60000 * (W.eraLevel ? W.eraLevel(L).inc : 1) ? 1.2 : 0.6;
  }
  W.travelIncomeRel = incomeRel;
  // 这一年出门旅游的概率
  W.tourProb = function (L) {
    const pc = W.tourPerCapita(L.cfg, L.year);
    if (pc == null) return 0;
    const rel = incomeRel(L);
    let p = 1 - Math.exp(-P.perCapitaK * pc);
    p *= rel < 0.7 ? 0.55 : rel < 1.5 ? 1 : 1.25;
    if (L.age >= 55) p *= 0.7;
    if (W.isGrad && W.isGrad(L)) p *= 0.6;
    return clamp(p, 0, 0.95);
  };
  W.tourYearProb = function (cfg, year, rel) { const pc = W.tourPerCapita(cfg, year); return pc == null ? 0 : clamp((1 - Math.exp(-P.perCapitaK * pc)) * (rel < 0.7 ? 0.55 : rel < 1.5 ? 1 : 1.25), 0, 0.95); };
  // 干的是哪一行（决定出差多不多）
  W.travelFamily = function (L) {
    const job = L.job;
    if (!job) return '';
    if (job.biz) return 'boss';
    if (job.sector === 'flex') return { stall: 'stall', selfmedia: 'selfmedia', freelance: 'freelance', gig: 'gig' }[job.track] || 'gig';
    return { plant: 'plant', soe: 'plant', office: 'office', public: 'office', school: 'teacher', teacher: 'teacher', worker: 'worker', skilled: 'worker', service: 'worker', tech: 'tech', rd: 'tech', mfg: 'mfg', build: 'build', finance: 'finance', sales: 'sales', law: 'law', media: 'media', doctor: 'med', nurse: 'med', ngo: 'ngo', research: 'academia', faculty: 'academia', postdoc: 'academia', farm: 'farm' }[job.track] || '';
  };
  function poisson(L, mean) {
    if (mean <= 0) return 0;
    const lim = Math.exp(-mean);
    let k = 0, p = 1;
    do { k++; p *= L.rng(); } while (p > lim && k < 12);
    return k - 1;
  }
  // 两个地方隔着多少公里（坐标和 china.json 同一个投影）
  function km(L, a, b) {
    if (!a || !b) return 0;
    const k = (L.cfg.geoChina && L.cfg.geoChina.projection.k) || 0.819;
    const dLat = (b[1] - a[1]) / 100, dLon = (b[0] - a[0]) / 100 / k;
    const x = dLon * Math.PI / 180 * Math.cos(a[1] / 100 * Math.PI / 180), y = dLat * Math.PI / 180;
    return Math.round(Math.sqrt(x * x + y * y) * 6371);
  }
  const pos = (L, city) => (L.cfg.geoCities && L.cfg.geoCities.cities && L.cfg.geoCities.cities[city]) || null;
  function wpickCity(L, list, w) {
    let sum = 0;
    const ws = list.map(c => { const v = Math.max(0.05, w(c)); sum += v; return v; });
    let u = L.rng() * sum;
    for (let i = 0; i < list.length; i++) { u -= ws[i]; if (u <= 0) return list[i]; }
    return list[list.length - 1];
  }
  // 怎么去：看年代和远近。坐飞机要 1995 年以后、路远、收入还得过得去
  function ride(L, d, canFly) {
    const y = L.year;
    if (d < 200) return y < 1995 ? '坐了半天的长途汽车' : y < 2012 ? '坐了三四个小时的大巴' : '坐了两个多小时的车';
    if (canFly) return '坐飞机';
    if (d < 800) return y < 1997 ? '坐了一夜的火车' : y < 2012 ? '坐了七八个小时的火车' : '坐了四个小时的高铁';
    return y < 1997 ? '坐了一天一夜的火车' : y < 2012 ? '坐了十几个小时的火车' : '坐了六七个小时的高铁';
  }
  function note(L, ctx, month, text, mark) {
    L.log.push({ age: L.age, year: L.year, m: month, cy: L.year + (L.frameOn && month < 7 ? 1 : 0), tag: W.logTag(L, month), text, mark: mark || '', dated: true });
    if (ctx && ctx.refresh) ctx.refresh();
  }
  const count = (L, kind) => { L.travel = L.travel || { tour: 0, biz: 0, home: 0, abroad: 0 }; L.travel[kind] = (L.travel[kind] || 0) + 1; };
  const trip = (L, kind, city, prov, month) => { (L.trips = L.trips || []).push({ kind, city, prov: prov || '', age: L.age, year: L.year, m: month }); count(L, kind); };
  const holiday = L => {
    const y = L.year;
    if (y < 1999) return null;
    if (y >= 2008 && W.chance(L, 0.25)) return { head: '休年假', m: W.pick(L, [4, 5, 9, 10, 11]) };
    if (y >= 2000 && W.chance(L, 0.4)) return { head: '五一假期', m: 5 };
    return { head: '十一假期', m: 10 };
  };
  const companions = L => L.family.married ? (L.family.children ? '带着一家人' : '和爱人') : (L.age < 32 ? '和朋友' : (W.chance(L, 0.5) ? '一个人' : '和同事'));

  W.travelYear = async function (L, ctx) {
    if (!L.cfg.travel || !L.cfg.geoCities) return;
    const grad = W.isGrad && W.isGrad(L);
    if (!grad && L.phase !== 'work') return;
    const y = L.year, here = pos(L, L.city) || null, job = L.job, fam = W.travelFamily(L);
    // 1. 春节回家：在外省工作的人
    const homeProv = L.cand.prov.name, workProv = L.workProv || (L.city && W.CITY_PROV[L.city]) || '';
    if (L.phase === 'work' && job && workProv && workProv !== homeProv && !(L.city && /老家/.test(L.city))) {
      if (W.chance(L, 0.85)) {
        trip(L, 'home', '', homeProv, W.chance(L, 0.3) ? 1 : 2);
        L.trips[L.trips.length - 1].wp = workProv;
        const pool = (y < 1997 ? HOME_TEXT.old : y < 2012 ? HOME_TEXT.mid : HOME_TEXT.new).filter(t => L.flags.car || !/开着车/.test(t));
        if (W.chance(L, P.HOME_LOG)) note(L, ctx, W.chance(L, 0.3) ? 1 : 2, W.pick(L, pool));
      }
    }
    // 2. 出差：看干的是哪一行
    if (grad) {
      if (y >= 2000 && W.chance(L, 0.3)) {
        const c = W.pick(L, ['北京', '上海', '南京', '武汉', '西安', '杭州', '成都', '广州'].filter(x => x !== L.city));
        trip(L, 'biz', c, W.CITY_PROV[c] || '', W.pick(L, [3, 4, 5, 9, 10, 11]));
        note(L, ctx, L.trips[L.trips.length - 1].m, W.pick(L, BIZ.academia.text.slice(0, 2)).replace('{c}', c));
      }
    } else if (fam && job && !job.gap) {
      const B = BIZ[fam], p = P.BIZ[fam] || 0;
      if (B && B.text.length && p > 0 && y >= (B.from || 0) && W.chance(L, p * (job.level >= 2 ? 1.15 : 1))) {
        let pool = BIZ_CITIES[B.cities] || ['北京', '上海', '广州', '深圳', '成都', '武汉', '西安', '南京', '杭州', '重庆', '长沙', '郑州', '青岛', '沈阳', '苏州', '天津'];
        if (B.cities === 'near') { const cap = W.PROV_CAPITAL[workProv || homeProv]; pool = [cap, L.city].filter(Boolean).concat(['北京', '上海', '郑州', '武汉', '西安', '南京', '成都', '广州', '沈阳', '济南'].filter(x => x !== L.city && x !== cap)); }
        const c = wpickCity(L, pool.filter(x => x !== L.city), x => 1 / (1 + km(L, here, pos(L, x)) / 700));
        trip(L, 'biz', c, W.CITY_PROV[c] || '', W.pick(L, [3, 4, 5, 9, 10, 11]));
        if (W.chance(L, P.BIZ_LOG)) note(L, ctx, L.trips[L.trips.length - 1].m, W.pick(L, B.text).replace('{c}', c));
      }
    }
    // 3. 旅游：先看有没有钱，再定去哪儿
    const rel = incomeRel(L), pc = W.tourPerCapita(L.cfg, y);
    if (pc == null) return;
    const pTour = W.tourProb(L);
    let n = W.chance(L, pTour) ? poisson(L, Math.min(3, P.tripsK * pc * (rel < 0.7 ? 0.6 : rel > 1.5 ? 1.3 : 1))) : 0;
    const persons = 1 + (L.family.married ? 1 : 0) + 0.6 * (L.family.kids || []).filter(k => y - k.born < 15).length;
    const price = v => Math.round(v * persons * (W.eraLevel ? W.eraLevel(L).inc : 1));
    let logged = false;
    // 蜜月：结婚的第二年
    if (L.family.married && L.family.marriedYear === y - 1 && y >= 1988 && !L.flags.honeymoon && W.chance(L, y < 2000 ? 0.4 : 0.7)) {
      L.flags.honeymoon = true;
      const pool = SPOTS.filter(s => y >= s[4] && (y < 2000 ? ['seaside', 'beidaihe', 'hangzhou', 'suzhou', 'beach', 'guilin', 'chengde'].indexOf(s[2]) >= 0 : true));
      const s = pool.length ? wpickCity(L, pool, x => x[3] / (1 + km(here, pos(L, x[0])) / 1200)) : null;
      const abroad = y >= 2010 && rel >= 1.5 && W.chance(L, 0.3) ? W.pick(L, ABROAD.filter(a => y >= a[3] && ['sea', 'maldives', 'europe', 'taiwan'].indexOf(a[1]) >= 0)) : null;
      if (abroad) {
        const cost = price(abroad[1] === 'maldives' ? 24000 : abroad[1] === 'europe' ? 18000 : 9000);
        if (L.money.savings >= cost * 1.2) {
          L.money.savings -= cost; W.ledgerAdd(L, 'fun', cost); trip(L, 'abroad', abroad[0], '', 10); logged = true;
          note(L, ctx, W.pick(L, [4, 5, 10]), '蜜月你们去了' + abroad[0] + '，' + W.pick(L, ACT_ABROAD[abroad[1]]) + '。', '+');
        }
      } else if (s) {
        const cost = price(km(L, here, pos(L, s[0])) > 1200 ? 6000 : 3500);
        if (L.money.savings >= cost * 1.2) {
          L.money.savings -= cost; W.ledgerAdd(L, 'fun', cost); trip(L, 'tour', s[0], s[1], W.pick(L, [4, 5, 10])); logged = true;
          note(L, ctx, L.trips[L.trips.length - 1].m, '蜜月你们' + ride(L, km(L, here, pos(L, s[0])), false) + '去了' + (NICK[s[0]] || s[0]) + '，' + W.pick(L, ACT[s[2]]) + '。', '+');
        }
      }
    }
    // 出境游：按出境旅游的人次来，收入高的人才去得起
    const oc = W.outboundPerCapita(L.cfg, y);
    if (oc > 0 && y >= 2000 && rel >= 1 && W.chance(L, (1 - Math.exp(-0.9 * oc)) * (rel >= 1.5 ? 1.3 : 0.3))) {
      const a = W.pick(L, ABROAD.filter(x => y >= x[3] && !(x[1] === 'maldives' && rel < 2.5)));
      const cost = price(a[1] === 'maldives' ? 24000 : a[1] === 'europe' ? 18000 : a[1] === 'hk' ? 5000 : 9000);
      if (a && L.money.savings >= cost * 1.2) {
        L.money.savings -= cost; W.ledgerAdd(L, 'fun', cost); trip(L, 'abroad', a[0], '', 10); n = Math.max(0, n - 1);
        if (!logged || W.chance(L, 0.5)) { logged = true; note(L, ctx, W.pick(L, y < 2003 ? [5, 10] : [1, 2, 5, 7, 8, 10]), (y < 2003 ? '你报了一个出境团，' : '你办了护照，') + '去了' + a[0] + '，' + W.pick(L, ACT_ABROAD[a[1]]) + '。', '+'); }
      }
    }
    for (let i = 0; i < n; i++) {
      const pool = SPOTS.filter(s => y >= s[4] && s[0] !== L.city);
      const s = wpickCity(L, pool, x => x[3] / (1 + km(here, pos(L, x[0])) / (rel >= 1.5 ? 1500 : 500)));
      const d = km(L, here, pos(L, s[0]));
      const cost = price(d > 1200 ? 4200 : d > 500 ? 2600 : 1300);
      if (L.money.savings < cost * 1.2) continue;
      L.money.savings -= cost; W.ledgerAdd(L, 'fun', cost);
      const h = holiday(L), m = h ? h.m : W.pick(L, [5, 8, 10]);
      trip(L, 'tour', s[0], s[1], m);
      if (!logged && W.chance(L, P.TOUR_LOG)) {
        logged = true;
        const canFly = d >= 1000 && y >= 1995 && (rel >= 1.2 || (y >= 2010 && W.chance(L, 0.5)));
        const first = canFly && !L.flags.flew;
        if (canFly) L.flags.flew = L.year;
        const head = h ? h.head : (job && (job.sector === 'soe' || job.sector === 'public') && y < 1996 && W.chance(L, 0.5) ? '单位组织疗养' : '请了几天假');
        let text = head + '，你' + companions(L) + ride(L, d, canFly) + '去了' + (NICK[s[0]] || s[0]) + '，' + W.pick(L, ACT[s[2]]) + '。';
        if (first) text = head + '，你' + companions(L) + '第一次坐了飞机，去了' + (NICK[s[0]] || s[0]) + '，' + W.pick(L, ACT[s[2]]) + '。';
        note(L, ctx, m, text, '+');
      }
    }
    // 带着爸妈出一趟远门
    if (!L.flags.parentsTrip && y >= 2005 && L.age >= 30 && L.age <= 50 && rel >= 1.2 && !(L.flags.lostFather && L.flags.lostMother) && W.chance(L, 0.05)) {
      L.flags.parentsTrip = true;
      const c = '北京'; trip(L, 'tour', c, '北京', 10);
      note(L, ctx, 10, '你带着爸妈去了北京，在天安门前照了一张全家福。', '+');
    }
  };
})(window.D750);

window.D750 = window.D750 || {};
(function (W) {
  // ---------- 过去的世界：按高考年份取数 ----------
  // 高考年份不是今年时：录取用当年全国的录取率，收入增长跟着当年的 GDP 增速起伏，生第二个孩子的概率按当年的生育政策，
  // 国企下岗潮那几年被裁的风险更高，人生纪录里出现那一年真实发生的事。数字在 data/gaokao/history.json 和 data/life/era.json。
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const STUDY = ['bachelor', 'college', 'master', 'phd', 'prep', 'civil'];
  W.isPastYear = function (L) {
    const c = L && L.cfg;
    return !!(c && c.history && c.era && L.baseYear && c.history.years[L.baseYear] && Number(L.baseYear) !== Number(c.dataYear));
  };
  // 这一年全国的高考数：[报名（万）, 本专科录取（万）, 本科录取（万）]
  W.yearStats = function (L) { return W.isPastYear(L) ? L.cfg.history.years[L.baseYear] : null; };

  // 当年的各档录取率：整体（本专科）和本科是真实的数；相当于 985 / 211 的层次按占本科录取的比例估
  W.yearRates = function (year, cfg) {
    const H = cfg.history && cfg.history.years[year];
    if (!H || H[1] == null || H[2] == null) return null;
    const cand = H[0] * 1e4, adm = H[1] * 1e4, ug = H[2] * 1e4, A = W.ASSUME.admission;
    const u = clamp(adm / cand, 0.02, 0.95), ugRate = Math.min(u, ug / cand);
    const publicShare = year < 2000 ? 0.97 : A.publicShare;
    const pts = cfg.history.eliteShare || [];
    const share = k => {
      if (!pts.length) return 0;
      let a = pts[0], b = pts[0];
      for (const p of pts) { if (p.year <= year) a = p; else { b = p; break; } }
      return a === b ? a[k] : a[k] + (b[k] - a[k]) * (year - a.year) / (b.year - a.year);
    };
    const c211 = ugRate * share('c211'), c985 = Math.min(c211 * 0.6, ugRate * share('c985'));
    return { top2: Math.min(A.top2 * (12900000 / cand), c985 * 0.3), c985, c211, pub: ugRate * publicShare, u, real: false, byYear: true };
  };

  // ---------- 过去的年代的钱 ----------
  // 当年的工资、物价和房价是今天的几分之几（data/life/era.json 的 levels）：全国平均工资 ÷ 累计物价，再和 2025 年比。今年及以后都是 1
  function levelOf(tbl, y) {
    if (!tbl) return 1;
    if (tbl[y] != null) return tbl[y];
    const ks = Object.keys(tbl).map(Number).sort((a, b) => a - b);
    return !ks.length || y > ks[ks.length - 1] ? 1 : tbl[ks[0]];
  }
  W.eraLevel = function (L, year) {
    const y = year || L.year, lv = L.cfg && L.cfg.era && L.cfg.era.levels;
    if (!lv || !W.isPastYear(L) || y >= Number(L.cfg.dataYear)) return { inc: 1, house: 1, cpi: 1 };
    return { inc: levelOf(lv.wage, y), house: levelOf(lv.house, y), cpi: levelOf(lv.cpi, y) };
  };
  // 同龄人的家庭净资产是逐年攒下来的：取此前 15 年工资水平的平均
  W.eraWealth = function (L) {
    if (!W.isPastYear(L)) return 1;
    let sum = 0, n = 0;
    for (let y = L.year; y > L.year - 15 && y >= 1978; y--) { sum += W.eraLevel(L, y).inc; n++; }
    return n ? sum / n : 1;
  };
  // 一个按 2026 年物价的金额，在过去的日子里同时写出当年实际的钱数
  W.thenNow = function (L, amount) {
    const k = W.eraLevel(L), now = Math.round(amount).toLocaleString('zh-CN') + ' 元';
    return k.inc === 1 || !(k.cpi > 0) ? now : Math.round(amount * k.cpi).toLocaleString('zh-CN') + ' 元（按 ' + L.cfg.dataYear + ' 年物价约 ' + now + '）';
  };
  // 大环境：过去的日子里，全国的工资比上一年实际涨（或跌）了多少。今年及以后没有数，取 0
  W.macroGrowth = function (L) {
    if (!W.isPastYear(L) || L.year >= Number(L.cfg.dataYear)) return 0;
    const a = W.eraLevel(L).inc, b = W.eraLevel(L, L.year + 1).inc;
    return a > 0 ? clamp(b / a - 1, -0.12, 0.2) : 0;
  };
  // 家里的开销占可支配收入的比例：全国居民平均把 68% 花掉，收入越高比例越低（《中国统计年鉴 2026》分省的数），最低 50%、最高 90%
  W.consumeShare = function (cfg, perCapita) {
    const M = (cfg.life && cfg.life.consume) || W.ASSUME.consume;
    return clamp(M.atRef - M.slope * Math.log(Math.max(1, perCapita) / M.ref), M.min, M.max);
  };
  // 生第二个孩子的乘数：按当年的生育政策和城乡
  W.childPolicyFactor = function (L) {
    const C = (L.cfg.era && L.cfg.era.childPolicy) || [];
    for (const p of C) if ((!p.from || L.year >= p.from) && (!p.to || L.year <= p.to)) return L.cand.urban ? p.urban : p.rural;
    return 1;
  };
  // 被裁风险的年代乘数：下岗潮那几年的国企、金融危机和疫情年份的企业
  W.layoffEraMult = function (L, sector) {
    // 「双减」以后，学科类培训机构大半关停
    if (L.job && L.job.track === 'edutrain' && L.year >= 2021) return 6;
    const rows = (L.cfg.era && L.cfg.era.layoff && L.cfg.era.layoff[sector]) || [];
    for (const r of rows) if (L.year >= r[0] && L.year <= r[1]) return r[2];
    return 1;
  };
  // 「暂停片刻」里的事实：按那一年的数
  W.yearGraduates = function (L) {
    const g = L.cfg.era && L.cfg.era.graduates;
    return g && g[L.year] != null ? g[L.year] * 1e4 : L.year >= L.cfg.dataYear ? L.cfg.graduates : null;
  };
  W.yearExpectancy = function (L) {
    const a = (L.cfg.era && L.cfg.era.lifeExpectancy && L.cfg.era.lifeExpectancy.anchors) || [];
    if (!a.length || L.year > a[a.length - 1][0]) return L.cfg.life.expectancy;
    if (L.year <= a[0][0]) return a[0][1].toFixed(1);
    for (let i = 1; i < a.length; i++) if (L.year <= a[i][0]) return (a[i - 1][1] + (a[i][1] - a[i - 1][1]) * (L.year - a[i - 1][0]) / (a[i][0] - a[i - 1][0])).toFixed(1);
    return L.cfg.life.expectancy;
  };

  // ---------- 时代的机会 ----------
  // 碰上一个正在起飞的行业：那一年那一个月问一回（和别的可选卡片共用一年一张的名额），选项的权重是模型估计，多数人观望。
  // 赶上了的人，往后几年有一份额外的收入（W.waveShare，按本人收入的比例，逐年往下走），或者换了一条路；后面的年月还有一两句后话
  const isWorker = L => L.phase === 'work' && !!L.job && !L.job.gap && !L.job.biz;
  const kx = L => W.eraLevel(L).inc;
  const addTag = (L, t) => { L.flags.waveTags = (L.flags.waveTags || []).concat([t]); };
  W.waveShare = function (w, year) { for (const r of w.share || []) if (year <= r[0]) return r[1]; return 0; };
  W.ERA_CHANCES = [
    {
      id: 'xiahai84', y: 1984, m: 11, who: L => isWorker(L) && L.age <= 45 && L.job.sector !== 'public',
      title: '「公司元年」，要不要下海',
      text: ['报刊上在讨论「打破大锅饭」「扩大企业自主权」。街坊里有人停薪留职，做起了买卖。', '铁饭碗还在；走出去，就没人管你了。'],
      options: [{ id: 'sea', label: '辞职办公司', hint: '收入看运气，头三年多数做不成' }, { id: 'side', label: '停薪留职，先做点小买卖', hint: '收入多一成多，本职不丢' }, { id: 'no', label: '守着单位', hint: '稳当' }],
      w: { sea: 0.01, side: 0.03 },
      apply: (L, ctx, r) => {
        if (r === 'sea') { W.startBusiness(L, ctx, 'full'); addTag(L, '下过海'); W.log(L, ctx, '你交了辞职报告，在街道租了间门面，挂上了公司的牌子。', '+'); }
        else if (r === 'side') { L.flags.side = true; addTag(L, '下过海'); W.log(L, ctx, '你办了停薪留职，白天上班，晚上进货。', '+'); }
        else W.log(L, ctx, '你想了几天，还是守着单位。');
      },
      follow: [{ y: 1988, m: 8, when: ['sea', 'side'], t: '抢购风那几天，你手里进的货被一抢而空。', fx: { h: 2 } }]
    },
    {
      id: 'hainan', y: 1988, m: 4, who: L => L.age >= 20 && L.age <= 35 && isWorker(L) && L.job.sector !== 'public',
      title: '去海南闯一闯？',
      text: ['海南建省，成了全国最大的经济特区。「十万人才下海南」，报纸上说那里处处是机会。', '去了，就是两眼一抹黑地从头来。'],
      options: [{ id: 'go', label: '去海南', hint: '机会多，风险也大' }, { id: 'no', label: '不去', hint: '留在熟悉的地方' }],
      w: { go: 0.01 },
      apply: (L, ctx, r) => {
        if (r !== 'go') { W.log(L, ctx, '你看着报纸上的海南，没动。'); return; }
        if (L.money.house && L.money.house.allocated) { L.money.house = null; L.flags.houseNo = false; }
        // 记下是从哪儿来的：泡沫破了买船票回内地的人，回到原来的地方。不放进 flags：flags 算进存档的指纹
        L.hainanFrom = { city: L.city, cityTier: L.cityTier, workProv: L.workProv };
        L.city = '海口'; L.cityTier = W.cityTierOf('海口'); L.workProv = '海南'; L.flags.hainan = L.year; L.flags.side = true;
        addTag(L, '闯过海南');
        W.log(L, ctx, '你渡过琼州海峡，在海口的人才交流中心排了一天的队。', '+');
      },
      follow: [{ y: 1993, m: 6, when: ['go'], outs: [
        { p: 0.4, t: '海南的房地产泡沫破了。你赶在前头把手里倒腾的房子卖了，挣了别人十年的工资。', gainYears: 4, fx: { h: 3 } },
        { p: 1, t: '海南的房地产泡沫破了，楼盖到一半就停了。你赔掉了大半积蓄，买了张回内地的船票。', loss: 0.5, bad: true, back: true, fx: { h: -6 } }
      ] }]
    },
    {
      id: 'stock92', y: 1992, m: 1, who: L => isWorker(L) && L.cand.urban,
      title: '股票认购证',
      text: ['上海开始发售股票认购证，一张 30 块钱，中签了才能买新股。', '有人说这是白捡钱，有人说买这个不如存银行。'],
      options: [{ id: 'buy', label: '买一批', hint: '花掉差不多两个月的收入' }, { id: 'no', label: '不买', hint: '踏踏实实上班' }],
      w: { buy: 0.05 },
      apply: (L, ctx, r) => {
        if (r !== 'buy') { W.log(L, ctx, '你摇了摇头：这东西不靠谱。'); return; }
        // 差不多花掉两个月的收入（存款不够的，就当是跟家里凑的）
        const cost = Math.max(Math.round((L.money.income || 3600 * kx(L)) / 6), 0);
        { const sc = Math.min(L.money.savings, cost); L.money.savings -= sc; W.ledgerAdd(L, 'fun', sc); } L.flags.stock92 = cost;
        addTag(L, '买过认购证');
        W.log(L, ctx, '你花 ' + W.thenNow(L, cost) + ' 买了一批认购证，锁进了抽屉。');
      },
      follow: [{ y: 1992, m: 6, when: ['buy'], gainOf: 'stock92', outs: [
        { p: 0.6, t: '认购证中签了。你把中的新股卖掉，钱翻了一倍。', gain: 1, fx: { h: 2 } },
        { p: 0.9, t: '你手里的认购证中了好几张，新股上市当天就翻了十几倍。', gain: 4, fx: { h: 4 } },
        { p: 1, t: '你那几张认购证成了那年最抢手的东西，转手就换了一辆车。', gain: 15, fx: { h: 6 } }
      ] }]
    },
    {
      id: 'wto', y: 2001, m: 12, who: L => isWorker(L) && L.age <= 40 && L.job.sector !== 'public',
      title: '入世了，要不要去做外贸',
      text: ['中国加入了世界贸易组织。珠江三角洲、长江三角洲的工厂都在扩产，招懂外语、能跑单子的业务员。', '做外贸，底薪不高，提成看单子。'],
      options: [{ id: 'go', label: '去做外贸', hint: '收入多三成，能干到金融危机以前' }, { id: 'no', label: '继续做本行', hint: '不走' }],
      w: { go: 0.04 },
      apply: (L, ctx, r) => {
        if (r !== 'go') { W.log(L, ctx, '外贸的事，你只是听了听。'); return; }
        const j = L.job;
        j.jobs = ['外贸业务员', '外贸经理', '外贸总监']; j.title = '外贸业务员'; j.track = 'sales'; j.sector = 'corporate'; j.level = 0; j.startYear = L.year;
        L.flags.wave = { id: 'wto', from: L.year + 1, until: 2011, share: [[2008, 0.3], [9999, 0.06]], tag: '赶上入世做外贸' };
        addTag(L, '赶上入世做外贸');
        W.log(L, ctx, '你跳去了一家外贸公司，桌上摆着一本集装箱的报价单。', '+');
      },
      follow: [
        { y: 2008, m: 11, when: ['go'], t: '金融危机传了过来，公司的订单少了一半，办公室开始轮着放假。', bad: true, fx: { h: -3 } },
        { y: 2013, m: 9, when: ['go'], t: '外贸不好做了，你靠着几个老客户的单子维持着。' }
      ]
    },
    {
      id: 'taobao', y: 2003, m: 5, who: L => L.age <= 45 && (isWorker(L) || (W.isStudent(L) && L.money.savings >= 1000)),
      title: '在网上开一家店',
      text: ['杭州冒出一家叫淘宝的网站，说在网上开店不要钱。你有一台电脑，也懂得怎么上网。', '进货、拍照、发货，都得自己来。'],
      options: [{ id: 'open', label: '开一家网店', hint: '下了班包快递，头几年最赚钱' }, { id: 'no', label: '不碰', hint: '网上买东西的人还不多' }],
      w: { open: 0.03 },
      apply: (L, ctx, r) => {
        if (r !== 'open') { W.log(L, ctx, '在网上开店？你不太相信。'); return; }
        L.flags.wave = { id: 'taobao', from: L.year + 1, until: 2015, share: [[2008, 0.5], [2012, 0.3], [9999, 0.06]], tag: '开过网店' };
        addTag(L, '开过网店');
        W.log(L, ctx, '你注册了店铺，把第一批货拍成照片挂了上去。', '+');
      },
      follow: [
        { y: 2009, m: 11, when: ['open'], t: '「双十一」那一天，你的小店卖出了平时一个月的量，你包快递包到了天亮。', fx: { h: 2 } },
        { y: 2013, m: 12, when: ['open'], t: '开网店的人越来越多，你的那家生意大不如前了。', fx: { h: -1 } }
      ]
    },
    {
      id: 'weibo', y: 2011, m: 1, who: L => L.age <= 38 && (isWorker(L) || W.isStudent(L)) && L.st.k >= 60,
      title: '微信来了，要不要写公众号',
      text: ['腾讯推出了微信。有人说，以后人人都能办一份自己的「报纸」。', '写文章、涨粉丝，前期没有一分钱收入。'],
      options: [{ id: 'do', label: '写公众号', hint: '头几年涨粉快，两三年后才有像样的收入' }, { id: 'no', label: '看看热闹', hint: '不写' }],
      w: { do: 0.02 },
      apply: (L, ctx, r) => {
        if (r !== 'do') { W.log(L, ctx, '你刷着朋友圈，没动写公众号的念头。'); return; }
        L.flags.wave = { id: 'selfmedia', from: L.year + 1, until: 2022, share: [[2016, 0.4], [2019, 0.25], [9999, 0.05]], tag: '做过自媒体' };
        addTag(L, '做过自媒体');
        W.log(L, ctx, '你注册了公众号，深夜写了第一篇文章。', '+');
      },
      follow: [{ y: 2016, m: 12, when: ['do'], outs: [
        { p: 0.08, t: '你的公众号粉丝过了百万，广告排到了三个月以后，你把它做成了主业。', job: 'selfmedia', fx: { h: 5 } },
        { p: 1, t: '公众号的打开率一年比一年低，你还在写，收入稳定了下来。', fx: { h: 1 } }
      ] }]
    },
    {
      id: 'video', y: 2016, m: 9, who: L => L.age <= 32 && (isWorker(L) || W.isStudent(L)),
      title: '拍短视频？',
      text: ['4G 便宜了，地铁上人人都在刷短视频。有人对着手机说几句话，就有几十万人看。', '得放得开，还得天天更新。'],
      options: [{ id: 'do', label: '开始拍', hint: '头三年涨粉快，后来人越来越多' }, { id: 'no', label: '只看不拍', hint: '当个观众' }],
      w: { do: 0.03 },
      apply: (L, ctx, r) => {
        if (r !== 'do') { W.log(L, ctx, '你刷了一会儿，把手机放下了。'); return; }
        L.flags.wave = { id: 'video', from: L.year + 1, until: 2025, share: [[2019, 0.6], [2022, 0.35], [9999, 0.06]], tag: '拍过短视频' };
        addTag(L, '拍过短视频');
        W.log(L, ctx, '你举着手机拍了第一条视频，剪到后半夜。', '+');
      },
      follow: [
        { y: 2019, m: 10, when: ['do'], outs: [
          { p: 0.03, t: '一条视频火了。你辞了职做起了全职主播，带货的佣金比原来的工资高得多。', job: 'selfmedia', fx: { h: 5 } },
          { p: 1, t: '直播带货火了起来，你也开了一场，挣的钱够交半年房租。', fx: { h: 2 } }
        ] },
        { y: 2023, m: 3, when: ['do'], t: '拍短视频的人越来越多，你的收入回到了正常水平。', fx: { h: -1 } }
      ]
    },
    {
      id: 'ev', y: 2021, m: 3, who: L => isWorker(L) && (['ee', 'auto', 'cs', 'sci'].indexOf((L.edu.major && L.edu.major.id) || '') >= 0 || ['tech', 'rd', 'mfg', 'plant', 'soe'].indexOf(L.job.track) >= 0),
      title: '新能源的车企在招人',
      text: ['新能源汽车卖爆了，电池厂、车企都在扩产，给工程师开出的年薪比互联网只高不低。', '跳过去，头两年特别忙。'],
      options: [{ id: 'go', label: '跳去新能源车企', hint: '收入高两成多' }, { id: 'no', label: '不动', hint: '现在的工作挺好' }],
      w: { go: 0.06 },
      apply: (L, ctx, r) => {
        if (r !== 'go') { W.log(L, ctx, '你看了一眼招聘广告，没投。'); return; }
        const j = L.job;
        j.jobs = ['电池工程师', '新能源研发经理', '技术总监']; j.title = '电池工程师'; j.track = 'rd'; j.sector = 'corporate'; j.level = 0; j.startYear = L.year; j.stab = Math.max(j.stab, 0.7);
        j.salary = Math.round(j.salary * 1.25);
        L.flags.wave = { id: 'ev', from: L.year, until: 2028, share: [[9999, 0.1]], tag: '赶上新能源' };
        addTag(L, '赶上新能源');
        W.log(L, ctx, '你跳去了一家电池厂，厂房还是新的，招聘的人一茬接一茬。', '+');
      },
      follow: [{ y: 2024, m: 11, when: ['go'], t: '公司今年的销量翻了一倍，年终奖发了四个月。', gainYears: 0.33, fx: { h: 3 } }]
    },
    {
      id: 'ai', y: 2023, m: 6, who: L => isWorker(L) && L.age <= 40 && (L.st.k >= 65 || ['tech', 'rd'].indexOf(L.job.track) >= 0 || ['cs', 'ee', 'sci', 'auto'].indexOf((L.edu.major && L.edu.major.id) || '') >= 0),
      title: '人工智能来了',
      text: ['ChatGPT 火了半年，公司里人人都在用。会写提示词、会调模型的人，招聘网站上的薪水一栏比去年多了三四成。', '一头扎进去要补不少数学；只是用一用，谁都会。'],
      options: [
        { id: 'pro', label: '转做算法 / AI 应用', hint: '收入高三成，要重新学' },
        { id: 'user', label: '用 AI 做点副业', hint: '写文案、做图，一个月多几千块' },
        { id: 'no', label: '观望', hint: '先把眼下的活干好' }
      ],
      w: { pro: 0.03, user: 0.06 },
      apply: (L, ctx, r) => {
        if (r === 'pro') {
          const j = L.job;
          j.jobs = ['AI 应用工程师', '算法专家', '技术负责人']; j.title = 'AI 应用工程师'; j.track = 'tech'; j.sector = 'corporate'; j.level = 0; j.startYear = L.year; j.stab = Math.max(j.stab, 0.55);
          j.salary = Math.round(j.salary * 1.3);
          L.flags.wave = { id: 'ai', from: L.year, until: 2030, share: [[9999, 0.12]], tag: '赶上人工智能' };
          addTag(L, '赶上人工智能');
          W.log(L, ctx, '你报了课，把线性和概率又捡了起来，半年后转去了做 AI 应用的组。', '+');
        } else if (r === 'user') {
          L.flags.wave = { id: 'aiuser', from: L.year, until: 2028, share: [[9999, 0.08]], tag: '用 AI 做过副业' };
          addTag(L, '用 AI 做过副业');
          W.log(L, ctx, '你学着用 AI 写文案、做图，接了几单小活。', '+');
        } else W.log(L, ctx, '人工智能的事，你先看着。');
      },
      follow: [{ y: 2025, m: 1, when: ['pro', 'user'], t: 'DeepSeek 刷屏的那个星期，公司里人人都在讨论怎么把模型接进自己的业务。', fx: { k: 2 } }]
    }
  ];
  // 行业的年代（乘在年薪上，模型估计）：四万亿以后基建的黄金时代，2021 年以后房地产下行；互联网的高薪期；入世后的制造业；疫情那几年的医药
  W.eraBonus = function (L) {
    const y = L.year, j = L.job, mid = (L.edu.major && L.edu.major.id) || '', tr = (j && j.track) || '';
    let m = 1;
    if (mid === 'civil' || tr === 'build') m *= y <= 2008 ? 1 : y <= 2014 ? 1.2 : y <= 2020 ? 1.05 : 0.92;
    if (tr === 'tech' || tr === 'selfmedia' || tr === 'media') m *= y <= 2013 ? 1 : y <= 2021 ? 1.1 : 1.06;
    if ((tr === 'mfg' || tr === 'plant' || mid === 'auto' || mid === 'ee') && y >= 2002 && y <= 2008) m *= 1.08;
    if ((mid === 'med' || tr === 'doctor' || tr === 'nurse') && y >= 2020 && y <= 2022) m *= 1.1;
    return m;
  };
  // 创业的念头：有的年头满街都在谈创业
  W.startupEraMult = L => ({ 1984: 2, 1985: 2, 1992: 2, 1993: 2, 2000: 1.5, 2010: 1.5, 2011: 1.5, 2015: 3, 2016: 3 })[L.year] || 1;

  // 这一年（7 月到次年 6 月）里真实发生的事。month 给了只写那个月的（在校生按月走）；'autumn'、'spring' 是研究生按学期走的两半；
  // 没给就把这一年的按月份顺序写下（其余阶段一年一格）
  const FRAME_POS = m => m >= 7 ? m - 7 : m + 5;
  // 一句纪事改记在它自己的月份（真实发生的那年那月：1～6 月属于下一年的上半年）
  const stamp = (L, e, m) => { e.m = m; e.cy = L.year + (m < 7 ? 1 : 0); e.tag = W.logTag(L, m); };
  W.eraEvents = async function (L, ctx, month) {
    const E = L.cfg.era;
    if (!E || !E.events || !E.events.length) return;
    const study = STUDY.indexOf(L.phase) >= 0, worker = L.phase === 'work';
    const inFrame = e => e.m >= 7 ? e.y === L.year : e.y === L.year + 1;
    const want = month === 'autumn' ? e => e.m >= 7 : month === 'spring' ? e => e.m < 7 : month == null ? null : e => e.m === month;
    const seen = L.eraSeen || (L.eraSeen = {});
    const list = E.events.slice().sort((a, b) => FRAME_POS(a.m) - FRAME_POS(b.m));
    for (let n = 0; n < list.length; n++) {
      // 一句只写一遍：学年过完的暑假写在上一格的末尾，下一格整年的事件里再有它也不重复
      if (seen[n]) continue;
      const e = list[n];
      if (!inFrame(e) || (want && !want(e))) continue;
      let text = e.t, fx = e.fx || {};
      if (e.who) {
        const fit = e.who === 'rural' ? !L.cand.urban : e.who === 'student' ? study : e.who === 'worker' ? worker : false;
        if (!fit) { if (!e.t2) continue; text = e.t2; fx = e.fx2 || {}; }
      }
      W.stat(L, fx);
      // 纪事里写明这件事真实的年月，月份用事件自己的（别的纪事按格子走，月份只会往前）；记下它是时代事件，一年结束前按月份插回别的纪事中间
      const i = L.log.length;
      W.log(L, ctx, e.y + ' 年 ' + e.m + ' 月，' + text, '', null, e.m);
      stamp(L, L.log[i], e.m); L.log[i].era = true;
      seen[n] = true;
    }
    // 南下深圳：1987 年、1992 年各问一次 38 岁以下的工作者。这件事有自己的月份（sz.months：1987 年 12 月土地拍卖「第一槌」以后，1992 年 11 月十四大以后），
    // 写下的那句记在那个月，像别的时代事件一样按月份插回这一年的纪事中间；没配月份的，按游标记在哪月就是哪月
    const sz = E.shenzhen;
    if (month == null && sz && sz.years && sz.years.indexOf(L.year) >= 0 && worker && L.age <= sz.maxAge && L.city !== '深圳' && !L.flags.southAsked) {
      L.flags.southAsked = true;
      const sm = (sz.months && sz.months[L.year]) || null, i0 = L.log.length;
      const why = L.year < 1992 ? '报纸上说深圳的国贸大厦三天盖一层楼，管这叫「深圳速度」。' : '南方谈话以后，又有一批人辞了铁饭碗南下。';
      const r = await ctx.ask({
        id: 'south', kicker: '重大抉择', title: '要不要南下深圳', meta: L.age + '岁 · ' + L.year + '年',
        text: [why, '那边到处是工地，工资比内地高出一截，可什么保障都没有。'],
        options: [{ id: 'go', label: '去深圳', hint: '收入按一线城市算，再高两成；离开熟悉的地方' }, { id: 'stay', label: '留下来', hint: '守着眼前的日子' }]
      });
      if (r === 'go') {
        // 单位分的房子是单位的，人走了就得交回去
        if (L.money.house && L.money.house.allocated) { L.money.house = null; L.flags.houseNo = false; }
        L.city = '深圳'; L.cityTier = '一线'; L.flags.shenzhen = L.year; L.workProv = W.CITY_PROV['深圳'] || L.workProv;
        L.hainanFrom = null;
        if (L.job) L.job.salary = Math.round(L.job.salary * 1.2);
        L.st.h += 4;
        W.log(L, ctx, '你辞了差事，上了南下的火车。深圳到处是工地，招工广告贴满了电线杆。', '+', null, sm);
      } else W.log(L, ctx, '你琢磨了几天南下的事，最后还是留在了原地。', '', null, sm);
      // 这一年后面月份的时代事件已经先写了，游标在后面，W.log 会把月份顺延过去：改回这件事自己的月份
      if (sm) for (let j = i0; j < L.log.length; j++) { stamp(L, L.log[j], sm); L.log[j].era = true; }
    }
    // 时代的机会：那一年那一个月问一回，一年只占一张可选卡片的名额
    const CH = W.ERA_CHANCES || [];
    const hitYear = c => c.m >= 7 ? c.y === L.year : c.y === L.year + 1;
    if (L.flags.askedYear !== L.year) {
      for (const ch of CH) {
        if (!hitYear(ch) || (month != null && month !== ch.m) || L.flags['ch_' + ch.id] || !ch.who(L)) continue;
        L.flags['ch_' + ch.id] = L.year; L.flags.askedYear = L.year;
        const r = (await ctx.ask({ id: ch.id, kicker: '时代的机会', title: ch.title, meta: L.age + '岁 · ' + L.year + '年', text: ch.text, options: ch.options, w: ch.w })) || 'no';
        L.flags['ch_' + ch.id + ':' + r] = true;
        // 选了以后写下的那几句，记在这件事自己的月份（卡片是在那一个月问的）
        const i0 = L.log.length;
        ch.apply(L, ctx, r);
        for (let j = i0; j < L.log.length; j++) {
          stamp(L, L.log[j], ch.m);
          if (!study) L.log[j].era = true;
        }
        break;
      }
    }
    // 后话：赶上了的（或没赶上的）人，往后某一年接着说一句
    for (const ch of CH) for (const f of ch.follow || []) {
      if (!hitYear(f) || (month != null && month !== f.m)) continue;
      const done = 'ch_' + ch.id + ':' + f.y;
      if (L.flags[done] || !f.when.some(r => L.flags['ch_' + ch.id + ':' + r])) continue;
      L.flags[done] = true;
      let out = f;
      if (f.outs) { const u = L.rng(); out = f.outs.find(o => u <= o.p) || f.outs[f.outs.length - 1]; }
      const mark = out.bad ? '-' : '+';
      if (study) W.log(L, ctx, out.t, mark, null, f.m);
      else {
        // 和别的时代事件一样：纪事里写明真实的年月，一年结束前按月份插回去
        const i = L.log.length;
        // 这一年后面月份的时代事件已经先写了，月份游标走到了后面，所以标签按这件事自己的月份重写
        W.log(L, ctx, f.y + ' 年 ' + f.m + ' 月，' + out.t, mark);
        stamp(L, L.log[i], f.m); L.log[i].era = true; L.log[i].follow = true;
      }
      if (out.fx) W.stat(L, out.fx);
      const gY = out.gainYears ? Math.round((L.money.income || 0) * out.gainYears) : 0, gG = out.gain && f.gainOf ? Math.round((L.flags[f.gainOf] || 0) * out.gain) : 0, gL = out.loss ? Math.round(L.money.savings * out.loss) : 0;
      L.money.savings += gY + gG - gL; W.ledgerAdd(L, 'gain', gY + gG - gL);
      if (out.back && L.hainanFrom) { Object.assign(L, L.hainanFrom); L.hainanFrom = null; }
      if (out.job && L.job) {
        const t = W.TRACK(out.job);
        if (t) { L.job.jobs = t.jobs; L.job.title = t.jobs[0]; L.job.track = t.id; L.job.sector = t.sector || 'flex'; L.job.stab = t.stab || L.job.stab; L.job.level = 0; L.job.startYear = L.year; L.job.salary = Math.round(L.job.salary * 1.3); }
      }
    }
  };
})(window.D750);

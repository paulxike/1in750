window.D750 = window.D750 || {};
(function (W) {
  // ---------- 意外和诱惑 ----------
  // 一年结束时查一次（story.js 的主循环里，在 endOfYear 以后、暂停片刻以前）。两类：
  // 落到头上的事（交通事故、被骗、被偷、着火、工伤、住院）只写一条纪事、扣钱扣健康，不弹卡片；
  // 要人拿主意的事（赌、酒、烟、高息投资、传销、借钱担保、彩票）弹卡片，一年最多一张，和别的可选卡片共用名额（L.flags.askedYear）。
  // 患病率和发生率在 data/life/risks.json，每个数带出处；下面 W.MISHAP 是模型设定：卡片出现的频率、点了以后每一步走到哪的比例，
  // 按那些统计校准（自动抉择下：男性约一半成了烟民，一辈子有酒精使用障碍的约 4%，赌博障碍约 1%）。这一块不模拟死亡。
  const log = W.log;
  const meta = L => W.ageNow(L) + '岁 · ' + W.yearNow(L) + '年';
  const SCHOOL = { bachelor: 1, college: 1, master: 1, phd: 1, prep: 1, civil: 1 };
  const OPEN = { bachelor: 1, college: 1, master: 1, phd: 1, prep: 1, civil: 1, abroad: 1, gap: 1, grass: 1, work: 1 };

  W.MISHAP = {
    smoke: {
      // 递烟的卡片出现在哪几年；接了的人后来成了烟民的比例按年代递减
      card: { m: [[18, 0.80], [19, 0.35], [22, 0.10], [26, 0]], f: [[18, 0.04], [25, 0]] },
      accept: { m: [[0, 0.90], [2001, 0.85], [2011, 0.78]], f: 0.18 },
      daily: { m: [[0, 0.84], [2001, 0.80]], f: 0.70 },
      cost: 6000, heLight: 0.12, heDaily: 0.4, quitCard: 0.014, quitOk: 0.70, bronchitis: 0.012, lung: 0.010
    },
    drink: {
      card: 0.10, maxAsks: 4, gap: 4, ages: [18, 50], accept: { m: 0.42, f: 0.10 },
      moreCard: 0.10, moreAccept: 0.13, moreAges: [22, 52],
      lightCost: 1200, lightHe: 0.15, heavyCost: 0.04, heavyHe: 1.6, trouble: 0.18, fight: 0.15, liver: 0.05,
      duiCard: 0.50, duiLight: 0.18, caught: 0.08, crash: 0.03, drunk: 0.45, quitCard: 0.20, quitOk: 0.60
    },
    gamble: {
      card: 0.07, male: 1.5, female: 0.8, ages: [18, 45], maxAsks: 3, gap: 3, accept: 0.13, win: 0.55,
      moreCard: 0.45, go: 0.11, deeper: 0.65, lose: [2, 6], borrow: 0.35, quitCard: 0.35, quitOk: 0.75, police: 0.04, brokePerYear: 0.04, brokeMax: 0.35, debt: [8, 20]
    },
    invest: {
      stock: 0.035, bull: [[0, 0.035], [2006, 0.10], [2008, 0.035], [2014, 0.09], [2016, 0.035], [2020, 0.07], [2022, 0.035]],
      p2p: 0.06, p2pYears: [2014, 2019], p2pShare: 0.6, ages: [24, 50], minSavings: 30000, gap: 6, accept: 0.35, share: 0.3,
      // 进场的年份：亏的概率、亏多少、赚的概率、赚多少
      // 上证综指逐年的涨跌幅（%），1993 年起到 2026 年 10 月（上交所 1990 年底才发布指数）。进场的那一格从 7 月到次年 6 月，跨两个日历年
      stockIndex: { 1993: 6.8, 1994: -22.3, 1995: -14.3, 1996: 65.1, 1997: 30.2, 1998: -3.9, 1999: 19.2, 2000: 51.7, 2001: -20.6, 2002: -17.5, 2003: 10.3, 2004: -15.4, 2005: -8.3, 2006: 130.4, 2007: 96.7, 2008: -65.4, 2009: 79.9, 2010: -14.3, 2011: -21.7, 2012: 3.2, 2013: -6.7, 2014: 52.9, 2015: 9.4, 2016: -12.3, 2017: 6.6, 2018: -24.6, 2019: 22.3, 2020: 13.9, 2021: 4.2, 2022: -15.1, 2023: -3.7, 2024: 12.7, 2025: 18.4, 2026: -3.9 },
      p2pFail: [[2014, 0.25], [2015, 0.30], [2016, 0.35], [2017, 0.45], [2018, 0.70], [2019, 0.75]],
    // 虚拟货币：进场的年份 → [从哪年起, 赚的概率, 赚了几倍, 不赚不亏的概率, 不赚不亏时的收益, 亏的时候亏掉的比例]。涨跌按公开报道的行情（模型估计的是概率）
    crypto: { card: 0.05, from: 2013, to: 2022, share: 0.15, accept: 0.3, rows: [[2013, 0.45, 8, 0, 0, -0.75], [2017, 0.4, 5, 0, 0, -0.7], [2020, 0.6, 2.5, 0, 0, -0.5], [2022, 0.3, 1.5, 0, 0, -0.6]] },
    // 信托、集资：2021 年前后恒大财富、中植集团接连爆雷，本金拿回三成；存款 100 万以上的人才会被推荐
    trust: { card: 0.04, from: 2018, to: 2023, minSavings: 1000000, share: 0.3, accept: 0.3, rows: [[2018, 0.5, 0.24, 0, 0, -0.7]] },
    // 银行理财：2022 年 3 月和 11 月债市调整，上千只银行理财的净值跌破了 1
    wm: { card: 0.06, years: [2022, 2023], share: 0.2, accept: 0.4, rows: [[2022, 0.35, 0.03, 0, 0, -0.06]] },
    // 第二套房当投资（2015～2018 年）：一线、新一线涨了三四成，三四线棚改推上去又落下来
    house2: { card: 0.05, from: 2015, to: 2018, accept: 0.3, years: 4, mult: { '一线': 1.35, '新一线': 1.3, '二线': 1.1, '三四线': 0.9 } },
    // 长租公寓「年付有优惠」（2020 年蛋壳公寓爆雷）
    rentScam: { card: 0.04, years: [2020, 2021], accept: 0.3, bust: 0.4 },
    },
    pyramid: { card: 0.012, ages: [18, 35], from: 1995, accept: 0.10, trapped: 0.55 },
    lend: { card: 0.04, ages: [25, 51], minSavings: 20000, maxAsks: 3, gap: 4, repaid: 0.60, delayed: 0.30, guarantee: 0.12 },
    lottery: { card: 0.06, from: 1987, accept: 0.35 },
    // 校园贷（2013～2019 年）、出借银行卡（2019 年起）、心理健康（2010 年起）：出现的频率和每一步的比例都是模型估计
    campusLoan: { from: 2013, to: 2019, card: 0.06, accept: 0.12, roll: 1.6, familyPays: 0.55 },
    bankcard: { card: 0.03, accept: 0.08, caught: 0.25 },
    mental: { card: 0.012, treat: 0.5, blueYears: 3 },
    traffic: { injured: [[0, 0.0003], [2000, 0.0002]], minor: [[0, 0], [2005, 0.003]] },
    fraud: [[1995, 0.0003], [2011, 0.0005], [2016, 0.0008], [2021, 0.0011]],
    theft: [[1990, 0.0030], [2000, 0.0028], [2015, 0.0022], [2020, 0.0007]],
    injury: { card: 0.005, tracks: ['mfg', 'build', 'plant', 'skilled', 'farm', 'gig', 'worker', 'service'], disability: 0.05 },
    fire: { card: 0.0005, hurt: 0.05 },
    hospital: {
      age: [[18, 0.22], [25, 0.45], [35, 0.55], [45, 0.85], [55, 1.3]],
      early: 0.035, after: 0.19, smoke: 1.35, drink: 1.6, lowHe: 1.5, highHe: 0.7, severe: 0.08,
      selfPay: 2000, severePay: [30000, 80000], costLevel: [[0, 0.40], [2003, 0.45], [2011, 0.73], [2021, 0.88], [9999, 1]]
    }
  };
  const M = W.MISHAP;

  const GAMBLE_OPEN = {
    student: ['宿舍楼下的小卖部里支了一张牌桌，押的是饭卡里的钱。', '放假回家，以前的同学攒了个牌局，桌上带彩。'],
    online: ['手机里又弹出那个博彩网站的广告，同事说他在上面赢过钱。', '牌友拉你进了一个群，说线上玩方便，扫码就能上分。'],
    table: ['周五晚上有人攒了个牌局，桌上带彩。', '朋友喊你去打牌，说玩小一点。'],
    six: ['有人拉你玩「六合彩」，说报个号码就行，中了赔四十倍。']
  };
  const GAMBLE_LOSE = ['你在牌桌上又输了一回。', '你往那个账户里充了钱，一个晚上就没了。', '你借钱去翻本，越翻越深。'];
  const TROUBLE = ['你喝多了，在工作群里发了一段语音，第二天谁都不提。', '应酬喝到半夜，第二天的重要会议你睡过去了。', '你吐在了出租车上，赔了两百块钱。'];
  const HOSP_OK = ['急性阑尾炎，住了一个星期院。', '胆囊里长了结石，做了手术，住了一个星期院。', '大叶性肺炎，烧到 39 度，住了十天院。', '腰椎间盘突出压迫到神经，住了两个星期院。', '急性肠胃炎脱水，输了三天液。', '肾结石发作，疼得直不起腰，住了五天院。', '鼻窦炎拖了很久，做了个小手术。', '甲亢，住了两个星期院调药。', '脸上的痘感染了，输了几天液。'];
  const HOSP_BAD = ['体检查出问题，进一步检查以后，医生安排了一个大手术，你住了半个月院。', '半夜心口疼得厉害，急救车把你送进了医院，放了两个支架。'];
  const CRASH_OK = ['过马路时被一辆车剐倒，在医院躺了一个月。', '骑电瓶车上班时摔了一跤，手臂骨裂，打了一个月石膏。'];
  const CRASH_BAD = ['一场车祸让你在医院和康复科待了小半年。', '被一辆闯红灯的车撞了，做了两次手术，休养了半年。'];
  const MINOR = ['路口被电瓶车剐了一下，人没事，修车花了一千多。', '倒车时蹭到了柱子，补漆花了几百块钱。', '车停在路上被剐了一道，对方留了张字条就走了。'];
  const FIRE = ['家里的插线板起了火，烧掉了半间屋的东西。', '楼下着了火，烟把你家熏黑了一半。'];
  const fraudTexts = y => y >= 2021
    ? ['一个自称「客服」的电话说你买的快递在运输途中丢了，要给你理赔。你照对方说的操作了半天，卡里的钱被转走了。', '网上认识的人带你「投资」，前几回都提了现。等你把积蓄放进去，平台就打不开了。', '有人冒充你的领导加了你的微信，说在开会，让你帮忙转一笔钱。']
    : y >= 2016
      ? ['有人在网上说带你做兼职刷单，前三单都返了钱，第四单垫付的钱再没有了回音。', '接到电话说你「涉嫌洗钱」，要把钱转到「安全账户」配合调查。']
      : y >= 2011
        ? ['短信说你中奖了，要先交「手续费」「保证金」才能领。', '有人打电话自称是公检法，要你把钱转到「安全账户」。']
        : ['街边有人摆局猜瓜子、押大小，你押进去的钱再也没能拿回来。', '有人兜售「祖传金元宝」，说家里急用钱贱卖。你把钱拿出来，人就不见了。'];
  const theftTexts = y => y >= 2015
    ? ['电瓶车的电瓶被撬走了。', '车窗被砸了，放在车里的包没了。']
    : y >= 2006
      ? ['手机在公交车上被摸走了。', '出租屋被撬了，笔记本电脑没了。']
      : ['公交车上有人的手伸进了你的口袋，钱包没了。', '自行车在楼下被偷了。'];

  // 表是 [[下限, 值], ...]，升序；取不超过 x 的最后一行的值
  function at(t, x) { let v = t[0][1]; for (let i = 0; i < t.length; i++) { if (x < t[i][0]) break; v = t[i][1]; } return v; }
  function kOf(L) { return W.eraLevel ? W.eraLevel(L) : { inc: 1, cpi: 1 }; }
  // 一个月的收入：上班的人用年收入；学生和没工作的人用一个月的生活费
  function monthBudget(L) { return L.job && L.money.income > 0 ? L.money.income / 12 : (L.cfg.living || 1800) * kOf(L).inc; }
  // 上证指数从某一年的 7 月到下一年 6 月涨跌了多少（整数百分比）；一个散户这两年大概拿到多少：指数涨跌的一半再加一点运气
  // （上交所统计过 2016～2019 年的全部账户：10 万元以下的散户平均亏 20.53%，多数人跑输指数）
  W.stockIndexMove = function (year) { const r = y => (M.invest.stockIndex[y] == null ? 0 : M.invest.stockIndex[y]) / 100; return Math.round(((1 + r(year)) * (1 + r(year + 1)) - 1) * 100); };
  W.stockReturn = function (L, year) { const idx = W.stockIndexMove(year) / 100; return W.clamp(idx * 0.5 + W.normal(L) * 0.08, -0.85, 2.5); };
  // 当年的钱，过去的日子里再注明换成今天的物价是多少
  function money(L, nominal) {
    const fmt = v => Math.round(v).toLocaleString('zh-CN') + ' 元', k = kOf(L);
    return k.inc === 1 || !(k.cpi > 0) ? fmt(nominal) : fmt(nominal) + '（按 ' + L.cfg.dataYear + ' 年物价约 ' + fmt(nominal / k.cpi) + '）';
  }
  // 花一笔钱：先动存款，学生再动零花钱；实际花了多少
  function pay(L, amount, key) {
    amount = Math.max(0, Math.round(amount));
    let got = Math.min(L.money.savings, amount);
    L.money.savings -= got;
    W.ledgerAdd(L, key || 'other', got);
    if (SCHOOL[L.phase]) { const p = Math.min(L.flags.pocket || 0, amount - got); L.flags.pocket = (L.flags.pocket || 0) - p; got += p; }
    return got;
  }
  function owe(L, amount) {
    L.money.debt += Math.round(amount);
    if (L.job) L.flags.loanRepay = Math.max(L.flags.loanRepay || 0, Math.round(L.money.debt / 10));
  }
  // 学生的意外统一写在暑假的 8 月（7 月那一格已经写过暑假），同一年里先后才对得上
  function say(L, ctx, text, mark) { log(L, ctx, text, mark || '', null, SCHOOL[L.phase] ? 8 : null); }
  function note(L, ctx, kind, text, mark, loss) {
    (L.mishaps = L.mishaps || []).push({ age: L.age, year: L.year, kind, text, loss: Math.round(loss || 0) });
    say(L, ctx, text, mark);
  }
  function askCard(L, ctx, card) { L.flags.askedYear = L.year; return ctx.ask(Object.assign({ kicker: '抉择', meta: meta(L) }, card)); }
  // 丢了工作：空一年，再找一份薪水低一些的
  function fired(L, ctx, text) {
    const job = L.job;
    if (!job) return;
    // 行当跟着头衔换：不再是机关里的，也不是做生意的了
    if (job.sector === 'public') { job.sector = 'corporate'; job.kind = undefined; job.tenure = false; job.jobs = ['职员', '主管', '经理']; job.title = '职员'; job.track = ''; }
    if (job.biz) { job.biz = null; job.jobs = ['职员', '主管', '经理']; job.title = '职员'; job.track = ''; }
    job.gap = 1; job.level = 0; L.flags.gapFind = true; L.flags.gapSalary = 0.7;
    L.flags.fired = L.year; L.flags.doleOk = job.sector !== 'public';
    L.st.h -= 8;
    say(L, ctx, text, '-');
    say(L, ctx, '你开始投简历。', '-');
  }

  // ---------- 已经沾上的：一年的代价和走向 ----------
  async function ongoing(L, ctx) {
    const F = L.flags, k = kOf(L).inc, male = L.cand.gender === 'm', job = L.job;
    // 校园贷到期还不上：利滚利；多半是家里知道了替你还上，其余的自己课余打工慢慢还
    if (F.campusLoanDue && L.year >= F.campusLoanDue) {
      F.campusLoanDue = 0;
      L.money.debt = Math.round(L.money.debt * M.campusLoan.roll);
      if (W.chance(L, M.campusLoan.familyPays)) { L.money.debt = Math.max(0, L.money.debt - Math.round(13000 * k)); L.st.h -= 6; L.st.s -= 2; say(L, ctx, '催收的电话打到了家里。父母把钱还上了，你半年没敢多要生活费。', '-'); }
      else say(L, ctx, '你瞒着家里，课余去发传单、做家教，一笔一笔地还那笔滚到一万多的债。', '-');
    }
    // 那阵子没管的心理低落，持续了两三年
    if (F.blue && L.year - F.blue <= M.mental.blueYears) L.st.h -= 1.2;
    // 慢性病：高血压、糖尿病按各年龄的患病率推出来（一个年龄组里每年新发的 ≷ 下一组的患病率 − 这一组的患病率，再除以组距；身体差的容易得）
    const onset = (rows, key) => {
      const r = W.rowAt(rows, L.age), rg = r && W.rangeOf(r.ageRange);
      if (!r || !rg) return 0;
      const next = W.rowAt(rows, rg[1] + 1);
      return Math.max(0, (next ? next[key] : r[key]) - r[key]) / 100 / (rg[1] - rg[0] + 1);
    };
    const frail = 1;   // 患病率本来就是全体人口的平均，不再按身体状况加成
    if (!F.htn && L.year >= 2000 && L.age >= 25 && W.chance(L, onset(L.cfg.prob.hypertension, 'prevalencePercent') * frail)) { F.htn = L.year; L.st.he -= 2; say(L, ctx, '体检查出高血压，以后要天天吃药，吃得清淡些。', '-'); }
    if (!F.diab && L.year >= 2000 && L.age >= 25 && W.chance(L, onset(L.cfg.prob.diabetes, 'prevalencePercent') * frail)) { F.diab = L.year; L.st.he -= 3; say(L, ctx, '血糖高了，医生说是糖尿病。从此不敢碰甜的。', '-'); }
    if (F.htn) pay(L, W.ASSUME.chronic.htnCost * k, 'medical');
    if (F.diab) { pay(L, W.ASSUME.chronic.diabCost * k, 'medical'); L.st.he -= 0.1; }
    // 第二套房：四年以后看涨跌（一线、新一线涨了三四成；三四线棚改推上去又落下来，没赚到）
    if (F.house2Deal && L.year - F.house2Deal.year >= M.invest.house2.years) {
      const d = F.house2Deal; F.house2Deal = null;
      const gain = Math.round(d.cost * (d.mult - 1));
      L.money.savings += Math.round(d.cost * 0.3) + gain;
      W.ledgerAdd(L, 'gain', gain + Math.round(d.cost * 0.3));
      L.st.h += gain > 0 ? 4 : -4;
      say(L, ctx, gain > 0 ? '你把那套投资房卖了。这几年' + d.tier + '的房价涨了，' + money(L, d.cost * 0.3) + ' 的首付变成了 ' + money(L, d.cost * 0.3 + gain) + '。' : '你把那套投资房卖了。' + d.tier + '的房价涨上去又落了下来，没赚到钱。', gain > 0 ? '+' : '-');
    }
    // 烟
    if (F.smoke === 1) {
      if (W.chance(L, male ? at(M.smoke.daily.m, L.year) : M.smoke.daily.f)) { F.smoke = 2; F.smokeSince = L.year; F.everSmoke = L.year; note(L, ctx, 'smoke', '你开始自己买烟，一天大半包。', '-'); }
      else { F.smoke = 0; F.smokeTried = L.year; say(L, ctx, '那根烟之后，你没有再抽。'); }
    } else if (F.smoke === 2) {
      L.st.he -= M.smoke.heDaily;
      pay(L, M.smoke.cost * k, 'vice');
      if (L.age >= 40 && W.chance(L, M.smoke.bronchitis)) { L.st.he -= 6; note(L, ctx, 'smoke', '一入冬就咳个不停，医生说是慢性支气管炎。', '-', pay(L, 2000 * k, 'medical')); }
      else if (L.age >= 50 && W.chance(L, M.smoke.lung)) { L.st.he -= 10; note(L, ctx, 'smoke', '肺上的毛病让你住了两个星期院。', '-', pay(L, 8000 * k, 'medical')); }
    }
    // 酒
    if (F.drink === 1) {
      L.st.he -= M.drink.lightHe; L.st.h += 0.4;
      pay(L, M.drink.lightCost * k, 'vice');
    } else if (F.drink === 2) {
      L.st.he -= M.drink.heavyHe; L.st.h -= 1.2; L.st.s -= 0.6;
      pay(L, Math.max(3000, (L.money.income || 0) * M.drink.heavyCost) * k, 'vice');
      if (job && W.chance(L, M.drink.trouble)) { job.stab = Math.max(0.2, job.stab - 0.05); L.st.h -= 3; note(L, ctx, 'drink', W.pick(L, TROUBLE), '-'); }
      if (L.family.married && W.chance(L, M.drink.fight)) { L.st.s -= 4; L.st.h -= 2; note(L, ctx, 'drink', '为喝酒的事，你们又吵了一架。', '-'); }
      if (L.age >= 40 && W.chance(L, M.drink.liver)) { L.st.he -= 8; note(L, ctx, 'drink', '体检报告上转氨酶高了一倍，医生说是酒精性肝病。', '-', pay(L, 3000 * k, 'medical')); }
    }
    // 赌：收不住的那几年，一年输掉几个月的收入，还会去借钱
    if (F.gamble === 2) {
      const mb = monthBudget(L);
      const lost = pay(L, mb * (M.gamble.lose[0] + L.rng() * (M.gamble.lose[1] - M.gamble.lose[0])), 'vice');
      if (L.age < 60 && W.chance(L, M.gamble.borrow)) owe(L, mb * (1 + L.rng()));
      L.st.h -= 8; L.st.s -= 3; L.st.he -= 1;
      note(L, ctx, 'gamble', W.pick(L, GAMBLE_LOSE) + (lost >= 200 ? '这一年输掉 ' + money(L, lost) + '。' : ''), '-', lost);
      if (job && job.sector === 'public' && W.chance(L, M.gamble.police * 2)) fired(L, ctx, '单位知道你赌钱被拘留，把你开除了。');
      else if (job && job.sector !== 'public' && W.chance(L, M.gamble.police)) {
        if (W.chance(L, 0.3)) fired(L, ctx, '因为赌钱，你旷工太多，被辞退了。');
        else { job.stab = Math.max(0.2, job.stab - 0.1); job.salary = Math.round(job.salary * 0.9); say(L, ctx, '赌钱的事传到了单位，你被调去了边缘岗位。', '-'); }
      }
    }
    // 投出去的钱见分晓
    if (F.invest && L.year - F.invest.year >= (['p2p', 'wm'].indexOf(F.invest.kind) >= 0 ? 1 : 2)) settleInvest(L, ctx);
    // 借出去的钱、签过字的担保
    if (F.lent && L.year - F.lent.year >= F.lent.after) settleLend(L, ctx);
    if (F.guarantee && L.year - F.guarantee.year >= 1) settleGuarantee(L, ctx);
  }

  async function broke(L, ctx) {
    const F = L.flags, mb = monthBudget(L), job = L.job;
    const debt = mb * (M.gamble.debt[0] + L.rng() * (M.gamble.debt[1] - M.gamble.debt[0]));
    owe(L, debt);
    F.gamble = 0; F.gambleBroke = L.year; F.gambleAsks = 99;
    L.st.h -= 15; L.st.s -= 6;
    let extra = '';
    if (L.money.house) {
      const equity = Math.max(0, (W.houseValue ? W.houseValue(L) : L.money.house.value) - L.money.house.balance);
      L.money.debt = Math.max(0, L.money.debt - Math.round(equity * 0.85));
      W.houseSold(L, 0);
      L.money.house = null; F.houseNo = true;
      extra = '房子卖了还债。';
    }
    if (L.family.married && W.chance(L, 0.5)) {
      L.family.married = false; L.family.partner = null; L.family.spouse = null; F.divorced = L.year; F.divorceRecent = L.year;
      extra += '这段婚姻也到了头。';
      L.st.s -= 8; L.st.h -= 6;
    }
    note(L, ctx, 'gambleBroke', '你把积蓄输得一分不剩，还欠下 ' + W.wan(L.money.debt) + '。' + extra, '-', debt);
    if (job && W.chance(L, 0.25)) fired(L, ctx, '因为赌，你把工作也丢了。');
    const r = await askCard(L, ctx, {
      id: 'gambleBroke', title: '输光了',
      text: ['债主开始给你家里打电话。', '你有存款 ' + W.wan(L.money.savings) + '。'],
      options: [
        { id: 'family', label: '跟家里说，让家里帮一把', hint: '家里人帮你还一部分，这份情要记一辈子' },
        { id: 'self', label: '自己扛', hint: '谁也不告诉，这笔债要还十年' }
      ],
      w: { family: 0.6, self: 0.4 }
    });
    if (r === 'family') {
      const help = Math.min(L.money.debt, Math.round(L.money.debt * ([0.1, 0.2, 0.4, 0.6, 0.8][L.cand.q - 1] || 0.4)));
      L.money.debt -= help; L.st.s -= 4; L.st.h += 2;
      if (L.job && L.money.debt > 0) L.flags.loanRepay = Math.round(L.money.debt / 10);
      note(L, ctx, 'gamble', (L.cand.q >= 4 ? '父母拿出了一笔钱' : '家里东拼西凑') + '，替你还了 ' + W.wan(help) + '。', '-', help);
    } else say(L, ctx, '你谁也没告诉。', '-');
  }

  function settleInvest(L, ctx) {
    const F = L.flags, inv = F.invest;
    F.invest = null;
    let delta, text;
    if (inv.kind === 'p2p') {
      if (W.chance(L, at(M.invest.p2pFail, inv.year))) { delta = -Math.round(inv.amount * 0.7); text = '平台突然提不出钱了，客服的电话成了空号。你投进去的 ' + money(L, inv.amount) + '，最后只拿回三成。'; }
      else { delta = Math.round(inv.amount * 0.22); text = '到期连本带息拿回来了，多了 ' + money(L, delta) + '。'; }
    } else if (inv.kind === 'crypto' || inv.kind === 'trust' || inv.kind === 'wm') {
      // 虚拟货币、信托集资、银行理财：按进场的年份查表
      const k = M.invest[inv.kind], row = k.rows.filter(x => inv.year >= x[0]).pop(), u = L.rng();
      delta = u < row[1] ? Math.round(inv.amount * row[2]) : u < row[1] + row[3] ? Math.round(inv.amount * row[4]) : Math.round(inv.amount * row[5]);
      text = inv.kind === 'crypto'
        ? (delta > 0 ? '你进去的那一年币价翻了 ' + row[2] + ' 倍，' + money(L, inv.amount) + ' 变成了 ' + money(L, inv.amount + delta) + '。你卖了。' : '币价掉头向下，你那点虚拟货币' + (delta < 0 ? '亏掉了 ' + Math.round(-row[5] * 100) + '%。' : '换成钱不赚不亏。') + '2021 年 9 月起，虚拟货币相关的业务被定为非法金融活动。')
        : inv.kind === 'trust'
          ? (delta > 0 ? '两年到期，连本带息拿回来了，多了 ' + money(L, delta) + '。' : '平台兑付不了了。你投进去的 ' + money(L, inv.amount) + '，最后只拿回三成。')
          : (delta < 0 ? '债市一调整，你买的银行理财净值跌破了一元，' + money(L, inv.amount) + ' 亏了 ' + money(L, -delta) + '。你赎回了。' : '一年下来，' + money(L, inv.amount) + ' 的银行理财' + (delta > 0 ? '变成了 ' + money(L, inv.amount + delta) : '不赚不亏') + '。');
    } else {
      // 按真实年份的行情：进场那格跨两个日历年，上证指数这两年的涨跌，散户拿到一半左右，再加一点运气（W.stockReturn）
      const pct = W.stockIndexMove(inv.year), idxLine = '两年下来，' + (pct === 0 ? '上证指数没怎么动' : '上证指数' + (pct > 0 ? '涨了 ' : '跌了 ') + Math.abs(pct) + '%');
      delta = Math.round(inv.amount * W.stockReturn(L, inv.year));
      text = delta < 0 ? idxLine + '，你投进去的 ' + money(L, inv.amount) + ' 只剩 ' + money(L, inv.amount + delta) + '。你清了仓。'
        : delta > 0 ? idxLine + '，' + money(L, inv.amount) + ' 变成了 ' + money(L, inv.amount + delta) + '。你落袋为安。'
          : idxLine + '，不赚不亏。你把钱取了出来。';
    }
    L.money.savings += inv.amount + delta;
    W.ledgerAdd(L, 'gain', delta);
    L.st.h += delta < 0 ? -8 : delta > 0 ? 4 : 0;
    note(L, ctx, 'invest', text, delta < 0 ? '-' : delta > 0 ? '+' : '', Math.max(0, -delta));
  }

  function settleLend(L, ctx) {
    const F = L.flags, ln = F.lent;
    F.lent = null;
    const u = L.rng();
    if (u < M.lend.repaid) { L.money.savings += ln.amount; L.st.s += 3; note(L, ctx, 'lend', ln.who + '把钱还了，还拎了两箱水果上门。', '+'); }
    else if (u < M.lend.repaid + M.lend.delayed) { L.st.s -= 3; L.st.h -= 3; note(L, ctx, 'lend', ln.who + '绝口不提还钱的事。你开不了口。', '-', ln.amount); }
    else { L.st.s -= 6; L.st.h -= 5; note(L, ctx, 'lend', ln.who + '换了号码，你再也联系不上了。', '-', ln.amount); }
  }
  function settleGuarantee(L, ctx) {
    const F = L.flags, g = F.guarantee;
    F.guarantee = null;
    if (!W.chance(L, M.lend.guarantee)) return;
    const paid = pay(L, g.amount, 'loss');
    if (paid < g.amount) owe(L, g.amount - paid);
    L.st.h -= 8; L.st.s -= 4;
    note(L, ctx, 'lend', '银行找上了你。' + g.who + '的贷款还不上了，按合同得你来还。', '-', g.amount);
  }

  // ---------- 要人拿主意的事：一年最多一张 ----------
  async function smokeOffer(L, ctx) {
    const F = L.flags, male = L.cand.gender === 'm';
    if (F.smoke || F.smokeAsked != null) return false;
    const p = male ? at(M.smoke.card.m, L.age) : at(M.smoke.card.f, L.age);
    if (!p || !W.chance(L, p)) return false;
    F.smokeAsked = L.year;
    const accept = male ? at(M.smoke.accept.m, L.year) : M.smoke.accept.f;
    const r = await askCard(L, ctx, {
      id: 'smoke', title: '「来一根？」',
      text: [SCHOOL[L.phase] ? '聚会散场前，有人隔着一圈人朝你晃了晃烟盒。' : '休息的空当，有人把烟盒递到了你面前。',
        male ? '15 岁以上的中国男性里，差不多一半在吸烟；开始每天抽的年龄平均不到 20 岁。' : '15 岁以上的中国女性里，大约每五十个人有一个吸烟。'],
      options: [{ id: 'yes', label: '接过来', hint: '幸福↑ 健康↓ 以后每个月多一笔烟钱' }, { id: 'no', label: '不抽', hint: '把烟盒推回去' }],
      w: { yes: accept, no: 1 - accept }
    });
    if (r === 'yes') { F.smoke = 1; L.st.h += 1; say(L, ctx, '你接了过来，呛得直咳嗽。'); }
    else say(L, ctx, '你摆了摆手，没接。');
    return true;
  }

  async function smokeQuitOffer(L, ctx) {
    const F = L.flags;
    if (F.smoke !== 2 || L.age < 24 || !W.chance(L, M.smoke.quitCard)) return false;
    const r = await askCard(L, ctx, {
      id: 'smokeQuit', title: '想把烟戒了',
      text: ['体检的时候医生看了你一眼：「吸烟吧？肺纹理都增粗了。」'],
      options: [{ id: 'quit', label: '戒', hint: '健康↑ 头几个星期难受' }, { id: 'no', label: '先不戒', hint: '压力大，离不开' }],
      w: { quit: 0.55, no: 0.45 }
    });
    if (r !== 'quit') { say(L, ctx, '你把体检报告折起来，放进了口袋。'); return true; }
    if (W.chance(L, M.smoke.quitOk)) { F.smoke = 0; F.quitSmoke = L.year; L.st.he += 3; note(L, ctx, 'smoke', '你把剩下的半包烟扔进了垃圾桶，之后没有再买。', '+'); }
    else { L.st.h -= 2; say(L, ctx, '戒了两个月，酒桌上有人递烟，你又接了。', '-'); }
    return true;
  }

  async function drinkOffer(L, ctx) {
    const F = L.flags, male = L.cand.gender === 'm';
    if (F.drink || (F.drinkAsks || 0) >= M.drink.maxAsks || L.age < M.drink.ages[0] || L.age > M.drink.ages[1] || (F.drinkYear && L.year - F.drinkYear < M.drink.gap)) return false;
    if (!W.chance(L, M.drink.card)) return false;
    F.drinkAsks = (F.drinkAsks || 0) + 1; F.drinkYear = L.year;
    const accept = male ? M.drink.accept.m : M.drink.accept.f;
    const r = await askCard(L, ctx, {
      id: 'drink', title: '有人给你倒酒',
      text: [SCHOOL[L.phase] ? '同学聚会，有人把杯子递了过来：「不喝就是不给面子。」' : '饭局上有人端着杯子站起来，一圈敬到了你这里。',
        male ? '中国男性里，过去一年喝过酒的约占六成；喝酒的人里，一成属于有害饮酒。' : '中国女性里，过去一年喝过酒的不到两成。'],
      options: [{ id: 'yes', label: '端起杯子', hint: '人际↑ 幸福↑ 健康略↓ 应酬多起来' }, { id: 'no', label: '以茶代酒', hint: '有人会说你不合群' }],
      w: { yes: accept, no: 1 - accept }
    });
    if (r === 'yes') { F.drink = 1; F.drinkTried = L.year; L.st.s += 2; L.st.h += 2; say(L, ctx, '你端起了杯子。这一晚你喝了不少。'); }
    else { L.st.s -= 1; say(L, ctx, '你举着茶杯站了起来。'); }
    return true;
  }

  async function drinkMoreOffer(L, ctx) {
    const F = L.flags;
    if (F.drink !== 1 || L.age < M.drink.moreAges[0] || L.age > M.drink.moreAges[1] || L.year < (F.drinkLessUntil || 0) || !W.chance(L, M.drink.moreCard)) return false;
    const r = await askCard(L, ctx, {
      id: 'drinkMore', title: '越喝越勤',
      text: ['下班先来两瓶，周末喝到断片。你发现自己一个人也在喝。'],
      options: [{ id: 'less', label: '收着点', hint: '应酬的时候才喝' }, { id: 'same', label: '就这样吧', hint: '不喝浑身不得劲' }],
      w: { less: 1 - M.drink.moreAccept, same: M.drink.moreAccept }
    });
    if (r !== 'same') { F.drinkLessUntil = L.year + 5; L.st.h += 1; say(L, ctx, '你把家里的酒收了起来，应酬的时候才喝。'); return true; }
    F.drink = 2; F.drinkSince = L.year; F.everDrink = L.year;
    note(L, ctx, 'drink', '你就这样喝下去了。', '-');
    return true;
  }

  async function drinkQuitOffer(L, ctx) {
    const F = L.flags;
    if (F.drink !== 2 || L.year - (F.drinkSince || L.year) < 2 || !W.chance(L, M.drink.quitCard)) return false;
    const who = L.family.married ? '家里人' : '老朋友';
    const r = await askCard(L, ctx, {
      id: 'drinkQuit', title: who + '把酒瓶都收走了',
      text: [who + '把家里的酒瓶都收走了。「再这样喝下去，日子就不过了。」'],
      options: [{ id: 'quit', label: '戒', hint: '健康↑ 幸福↑ 头几个月难熬' }, { id: 'no', label: '不戒', hint: '「不喝我睡不着」' }],
      w: { quit: 0.7, no: 0.3 }
    });
    if (r !== 'quit') { L.st.s -= 2; say(L, ctx, '你说了句「知道了」，晚上还是喝了。', '-'); return true; }
    if (W.chance(L, M.drink.quitOk)) { F.drink = 0; F.quitDrink = L.year; L.st.he += 4; L.st.s += 4; note(L, ctx, 'drink', '你把酒戒了。头三个月，手一直在抖。', '+'); }
    else { L.st.h -= 2; say(L, ctx, '戒了半年，同学聚会上又喝开了。', '-'); }
    return true;
  }

  // 喝了酒又要开车：2011 年 5 月起醉驾入刑
  async function duiOffer(L, ctx) {
    const F = L.flags;
    if (!F.car || !F.drink || L.year < 2004 || L.age > 60 || (F.duiYear && L.year - F.duiYear < 2)) return false;
    if (!W.chance(L, F.drink === 2 ? M.drink.duiCard : M.drink.duiLight)) return false;
    F.duiYear = L.year;
    const r = await askCard(L, ctx, {
      id: 'dui', title: '散席了，车在楼下',
      text: ['这一桌你喝了不少。家离这里 ' + (2 + Math.floor(L.rng() * 8)) + ' 公里。'],
      options: [{ id: 'drive', label: '自己开回去', hint: '这么晚了，路上未必有人查' }, { id: 'cab', label: L.year >= 2013 ? '叫个代驾' : '打车回去，明天来取车', hint: '多花几十块钱' }],
      w: { drive: 0.25, cab: 0.75 }
    });
    if (r !== 'drive') { say(L, ctx, L.year >= 2013 ? '你叫了代驾，在后座上睡着了。' : '你把车留在原地，打车回了家。'); return true; }
    const crash = W.chance(L, M.drink.crash);
    if (crash) { L.st.he -= 12; L.st.h -= 8; pay(L, monthBudget(L) * 3, 'loss'); say(L, ctx, '在路口你没看清那辆电动车，连人带车撞了出去。交警来了，一测，喝了酒。', '-'); }
    else if (!W.chance(L, M.drink.caught)) { L.st.h -= 1; note(L, ctx, 'dui', '一路上没遇到检查。你把车停好，手心全是汗。', '-'); return true; }
    const job = L.job;
    if (L.year >= 2011 && (crash || W.chance(L, M.drink.drunk))) {
      F.car = false; F.duiCriminal = L.year;
      const fine = pay(L, 4000, 'loss');
      L.st.h -= 12; L.st.s -= 6;
      note(L, ctx, 'dui', '醉驾被查了。驾照吊销，法院判了拘役、缓刑，罚金 ' + money(L, fine) + '。', '-', fine);
      if (job) {
        if (job.sector === 'public') fired(L, ctx, '因为这件事，单位把你开除了。');
        else if (W.chance(L, 0.3)) fired(L, ctx, '公司知道了这件事，把你辞退了。');
        else { job.stab = Math.max(0.2, job.stab - 0.15); say(L, ctx, '公司知道了这件事，给你记了一次过。', '-'); }
      }
    } else {
      const fine = pay(L, L.year >= 2011 ? 1500 : 400, 'loss');
      L.st.h -= 5; L.st.s -= 2;
      note(L, ctx, 'dui', (L.year >= 2011 ? '酒驾被交警拦下，罚款 ' + money(L, fine) + '，驾照暂扣六个月。' : '酒后开车被交警拦下，罚了款，驾照暂扣了三个月。'), '-', fine);
      if (job && job.sector === 'public') { job.stab = Math.max(0.3, job.stab - 0.1); say(L, ctx, '单位知道了，给了你一个处分。', '-'); }
    }
    return true;
  }

  async function gambleOffer(L, ctx) {
    const F = L.flags;
    if (F.gamble || F.gambleBroke || (F.gambleAsks || 0) >= M.gamble.maxAsks || L.age < M.gamble.ages[0] || L.age > M.gamble.ages[1]) return false;
    if (F.gambleAskedYear && L.year - F.gambleAskedYear < M.gamble.gap) return false;
    if (!W.chance(L, M.gamble.card * (L.cand.gender === 'm' ? M.gamble.male : M.gamble.female))) return false;
    F.gambleAsks = (F.gambleAsks || 0) + 1; F.gambleAskedYear = L.year;
    const pool = SCHOOL[L.phase] ? GAMBLE_OPEN.student : L.year >= 2012 ? (W.chance(L, 0.5) ? GAMBLE_OPEN.online : GAMBLE_OPEN.table) : L.year >= 2000 ? (W.chance(L, 0.5) ? GAMBLE_OPEN.six : GAMBLE_OPEN.table) : GAMBLE_OPEN.table;
    const r = await askCard(L, ctx, {
      id: 'gamble', title: '要不要上桌',
      text: [W.pick(L, pool), '我国成年人里，一辈子得上赌博障碍的约有 0.6%～1.2%，男的约是女的三倍；玩过的人里不到 5% 会走到那一步。'],
      options: [{ id: 'play', label: '玩两把', hint: '来钱快，去钱也快' }, { id: 'no', label: '不去', hint: '不碰这个' }],
      w: { play: M.gamble.accept, no: 1 - M.gamble.accept }
    });
    if (r !== 'play') { say(L, ctx, '你找了个借口，没去。'); return true; }
    F.gamble = 1; F.gamblePlayed = L.year;
    const mb = monthBudget(L);
    if (W.chance(L, M.gamble.win)) { const g = Math.round(mb * (0.3 + L.rng() * 0.5)); L.money.savings += g; L.st.h += 3; note(L, ctx, 'gamble', '头一回手气不错，你赢了 ' + money(L, g) + '。', '+'); }
    else { const l = pay(L, mb * (0.5 + L.rng()), 'vice'); L.st.h -= 2; note(L, ctx, 'gamble', '输了 ' + money(L, l) + '，你跟自己说，花钱买个乐。', '-', l); }
    return true;
  }

  async function gambleMoreOffer(L, ctx) {
    const F = L.flags;
    if (F.gamble !== 1 || L.age > 50 || !W.chance(L, M.gamble.moreCard)) return false;
    const r = await askCard(L, ctx, {
      id: 'gambleMore', title: '总想着再去一回',
      text: ['上回那个数，你一直惦记着。再去的念头按下去了，又冒出来。'],
      options: [{ id: 'stop', label: '收手', hint: '到此为止' }, { id: 'go', label: '再去', hint: '想把它赢回来' }],
      w: { stop: 1 - M.gamble.go, go: M.gamble.go }
    });
    const lost = pay(L, monthBudget(L) * (1 + L.rng()), 'vice');
    if (r !== 'go') { F.gamble = 0; F.gambleDone = L.year; say(L, ctx, '你把那个群退了。'); return true; }
    if (W.chance(L, M.gamble.deeper)) { F.gamble = 2; F.gambleSince = L.year; F.everGamble = L.year; L.st.h -= 6; note(L, ctx, 'gamble', '这一回你输了 ' + money(L, lost) + '。你满脑子都是把它赢回来。', '-', lost); }
    else { F.gamble = 0; F.gambleDone = L.year; L.st.h -= 4; note(L, ctx, 'gamble', '又输了 ' + money(L, lost) + '。你删掉了软件，发誓不再碰。', '-', lost); }
    return true;
  }

  async function gambleQuitOffer(L, ctx) {
    const F = L.flags;
    if (F.gamble !== 2 || L.year - (F.gambleSince || L.year) < 1 || !W.chance(L, M.gamble.quitCard)) return false;
    const who = L.family.married ? '爱人' : '母亲';
    const r = await askCard(L, ctx, {
      id: 'gambleQuit', title: who + '发现了',
      text: [who + '翻到了你藏在抽屉里的借条，坐在那儿一句话也不说。'],
      options: [{ id: 'quit', label: '戒', hint: '人际↑ 幸福↑ 欠下的债还要还' }, { id: 'no', label: '不戒', hint: '「翻本就收手」' }],
      w: { quit: 0.6, no: 0.4 }
    });
    if (r !== 'quit') { L.st.s -= 3; say(L, ctx, '你说「翻本就收手」。' + who + '摔门出去了。', '-'); return true; }
    if (W.chance(L, M.gamble.quitOk)) { F.gamble = 0; F.quitGamble = L.year; L.st.s += 4; L.st.h += 4; note(L, ctx, 'gamble', '你把手机里的软件都删了，把欠下的债一条一条写在纸上。', '+'); }
    else { L.st.h -= 3; say(L, ctx, '消停了几个月，有人又把你拉回了桌上。', '-'); }
    return true;
  }

  async function investOffer(L, ctx) {
    const F = L.flags, y = L.year;
    if (L.phase !== 'work' || !L.job || F.invest || y < 1993 || L.age < M.invest.ages[0] || L.age > M.invest.ages[1] || (F.investYear && y - F.investYear < M.invest.gap)) return false;
    if (L.money.savings < M.invest.minSavings * kOf(L).inc) return false;
    const p2p = y >= M.invest.p2pYears[0] && y <= M.invest.p2pYears[1] && W.chance(L, M.invest.p2pShare);
    if (!W.chance(L, p2p ? M.invest.p2p : at(M.invest.bull, y))) return false;
    F.investYear = y;
    const common = { id: 'invest', options: [{ id: 'put', label: p2p ? '拿三成存款去投' : '拿三成存款去炒', hint: p2p ? '一年以后见分晓' : '两年以后见分晓' }, { id: 'no', label: p2p ? '不投' : '不碰', hint: '钱放着' }], w: { put: M.invest.accept, no: 1 - M.invest.accept } };
    const boom = (y >= 2006 && y <= 2007) ? ['办公室里人人都在谈股票，有人说是「百年一遇的大牛市」。', '楼下看车棚的大爷都在推荐股票。']
      : (y >= 2014 && y <= 2015) ? ['股市又热了起来，天天有人晒收益。', '连着几个月，打开账户都是红的。']
        : (y >= 2020 && y <= 2021) ? ['基金上了热搜，同事说「买它」。', '身边的人都在晒基金的收益。']
          : ['同事天天聊股票，说行情不错。', '有人跟你说，钱放着就是贬值。'];
    const r = await askCard(L, ctx, p2p
      ? Object.assign({ title: '有一个理财，年化 12%', text: ['同事用了一个理财平台，年化 12%，随存随取，注册还送一桶油。', 'P2P 平台最多的时候有五千家左右，2020 年 11 月全部清零；到 2020 年 6 月，还有八千多亿元没还给出借人，涉及几千万人。', '你有存款 ' + W.wan(L.money.savings) + '。'] }, common)
      : Object.assign({ title: '股市不错，要不要进场', text: [W.pick(L, boom), '上海证券交易所统计过 2016 年 1 月到 2019 年 6 月的全部账户：10 万元以下的散户平均亏了 20.53%，10 万到 50 万的亏了 13.56%，机构平均赚了 11.22%。', '你有存款 ' + W.wan(L.money.savings) + '。'] }, common));
    if (r !== 'put') { say(L, ctx, '你想了想，没有动。'); return true; }
    const cut = Math.round(L.money.savings * M.invest.share);
    L.money.savings -= cut; F.invest = { year: y, amount: cut, kind: p2p ? 'p2p' : 'stock' };
    say(L, ctx, p2p ? '你在平台上充了 ' + money(L, cut) + '，第一个月的利息按时到账了。' : '你开了户，转进去 ' + money(L, cut) + '。');
    return true;
  }

  async function lendOffer(L, ctx) {
    const F = L.flags;
    if (L.phase !== 'work' || !L.job || F.lent || F.guarantee || L.age < M.lend.ages[0] || L.age > M.lend.ages[1] || (F.lendAsks || 0) >= M.lend.maxAsks || (F.lendYear && L.year - F.lendYear < M.lend.gap)) return false;
    if (L.money.savings < M.lend.minSavings * kOf(L).inc || !W.chance(L, M.lend.card)) return false;
    F.lendAsks = (F.lendAsks || 0) + 1; F.lendYear = L.year;
    const who = W.pick(L, ['表弟', '堂哥', '老同学', '发小', '连襟', '老家的邻居']), mb = monthBudget(L);
    if (W.chance(L, 0.4)) {
      const amt = Math.max(mb * 6, Math.min(L.money.savings * 0.5, mb * 24));
      const r = await askCard(L, ctx, {
        id: 'lend', title: who + '想让你给他做担保',
        text: [who + '要贷款买' + W.pick(L, ['一套房', '一辆货车', '一台挖掘机']) + '，银行要有人担保。他说就是签个字，走个流程。'],
        options: [{ id: 'surety', label: '签', hint: '他还不上，就得你来还' }, { id: 'no', label: '不签', hint: '这个字不好签' }],
        w: { surety: 0.15, no: 0.85 }
      });
      if (r === 'surety') { F.guarantee = { year: L.year, amount: Math.round(amt), who }; L.st.s += 3; say(L, ctx, '你签了字。' + who + '连声说谢谢。'); }
      else { L.st.s -= 2; say(L, ctx, '你说这个字签不了。' + who + '的脸沉了下来。', '-'); }
    } else {
      const amt = Math.max(mb, Math.min(L.money.savings * 0.3, mb * 6));
      const r = await askCard(L, ctx, {
        id: 'lend', title: who + '要借钱',
        text: [who + '打来电话，说' + W.pick(L, ['买房差个首付', '做生意周转不开', '家里老人生病']) + '，想借 ' + money(L, amt) + '，说一年内还。', '你有存款 ' + W.wan(L.money.savings) + '。'],
        options: [{ id: 'lend', label: '借', hint: '帮一把' }, { id: 'no', label: '婉拒', hint: '说手头也紧' }],
        w: { lend: 0.5, no: 0.5 }
      });
      if (r === 'lend') {
        const cut = Math.min(L.money.savings, Math.round(amt));
        L.money.savings -= cut; F.lent = { year: L.year, amount: cut, who, after: 1 + Math.floor(L.rng() * 3) };
        L.st.s += 3; say(L, ctx, '你把钱转了过去。' + who + '说年底一定还。');
      } else { L.st.s -= 2; say(L, ctx, '你说手头也紧。电话那头「哦」了一声。', '-'); }
    }
    return true;
  }

  async function pyramidOffer(L, ctx) {
    const F = L.flags, y = L.year;
    if (F.pyramid || y < M.pyramid.from || L.age < M.pyramid.ages[0] || L.age > M.pyramid.ages[1] || !W.chance(L, M.pyramid.card)) return false;
    F.pyramid = y;
    const who = W.pick(L, ['老同学', '表哥', '网友', '以前的同事']);
    const r = await askCard(L, ctx, {
      id: 'pyramid', title: who + '说那边有个好项目',
      text: [who + '打来电话，说那边有个项目，一个月能挣一万多，让你过去看看，路费他出。', y >= 2010 ? '他的朋友圈里全是开会和领奖金的照片。' : ''].filter(Boolean),
      options: [{ id: 'go', label: '去看看', hint: '路费他出，就当散心' }, { id: 'no', label: '不去', hint: '天上不会掉馅饼' }],
      w: { go: M.pyramid.accept, no: 1 - M.pyramid.accept }
    });
    if (r !== 'go') { say(L, ctx, '你没去。过了半年，听说他那边出了事。'); return true; }
    if (W.chance(L, M.pyramid.trapped)) {
      const c = pay(L, 5000 * kOf(L).inc, 'loss');
      L.st.h -= 12; L.st.s += 2;
      note(L, ctx, 'pyramid', '过去以后，对方收了你的手机，天天有人给你「上课」。你交了 ' + money(L, c) + ' 的「入门费」，半个月后家里报了警，才把你接回来。', '-', c);
      if (L.job) fired(L, ctx, '回来以后，你的工作也没了。');
    } else {
      const c = pay(L, 600 * kOf(L).inc, 'loss');
      L.st.h -= 2;
      note(L, ctx, 'pyramid', '你看了两天，越看越不对劲，找了个借口回来了。', '-', c);
    }
    return true;
  }

  // 校园贷（2013～2019 年，2017 年起整治）：想换手机、报培训班，有人介绍「只要身份证和学生证、几分钟放款」的网贷，先扣手续费、逾期利滚利
  async function campusLoanOffer(L, ctx) {
    const F = L.flags, y = L.year;
    if (!SCHOOL[L.phase] || y < M.campusLoan.from || y > M.campusLoan.to || F.campusLoan || !W.chance(L, M.campusLoan.card)) return false;
    F.campusLoan = y;
    const what = W.pick(L, ['新出的手机', '一台笔记本电脑', '一个培训班', '一双限量款的球鞋']);
    const r = await askCard(L, ctx, {
      id: 'campusLoan', title: '有人跟你说，缺钱可以「先借后还」',
      text: ['你想要' + what + '，手里的钱不够。同学说有个平台，只要身份证和学生证，几分钟就放款，「日息才万分之五」。', '这类平台多半先扣一笔「手续费」，逾期一天翻一截。'],
      options: [{ id: 'borrow', label: '借八千', hint: '先把东西买了，以后慢慢还' }, { id: 'no', label: '不借', hint: '等攒够钱再说' }],
      w: { borrow: M.campusLoan.accept, no: 1 - M.campusLoan.accept }
    });
    if (r !== 'borrow') { say(L, ctx, '你想了想，没借。'); return true; }
    // 砍头息：借八千到手七千二；一年还不上，利滚利到一万多
    const amt = Math.round(8000 * kOf(L).inc);
    owe(L, amt); L.money.savings += Math.round(amt * 0.9); L.st.h += 2;
    note(L, ctx, 'campusLoan', '你签了合同，借了八千，到手七千二。' + what + '是买上了。', '', amt);
    F.campusLoanDue = y + 1;
    return true;
  }

  // 出借银行卡、手机卡（2019 年起电信网络诈骗的「两卡」买卖多了；帮助信息网络犯罪活动罪 2021 年起诉了 12.9 万人）
  async function bankcardOffer(L, ctx) {
    const F = L.flags, y = L.year;
    if (y < 2019 || L.age > 32 || F.bankcard || !W.chance(L, M.bankcard.card)) return false;
    F.bankcard = y;
    const who = W.pick(L, ['网友', '老乡', '表哥的朋友', '楼下常碰见的一个人']);
    const r = await askCard(L, ctx, {
      id: 'bankcard', title: '一张银行卡，借出去给 ' + who + '「走个账」',
      text: [who + '说，把你的银行卡和手机卡借给他用几天，一张给八百块，「就是走个账，不干别的」。', '卡片会被拿去收诈骗来的钱。'],
      options: [{ id: 'yes', label: '借', hint: '八百块，卡过几天就还' }, { id: 'no', label: '不借', hint: '卡不能给别人用' }],
      w: { yes: M.bankcard.accept, no: 1 - M.bankcard.accept }
    });
    if (r !== 'yes') { say(L, ctx, '你没答应。'); return true; }
    const got = Math.round(800 * kOf(L).inc);
    L.money.savings += got;
    if (W.chance(L, M.bankcard.caught)) {
      const cut = Math.min(L.money.savings, Math.round(3000 * kOf(L).inc));
      L.money.savings -= cut; L.st.h -= 10; L.st.s -= 3; F.helpCrime = y;
      note(L, ctx, 'bankcard', '没过一个星期，卡被冻结了。警察找上门来：卡里过了几十万诈骗来的钱。你因为帮助信息网络犯罪活动被处理了，记进了档案。', '-', cut - got);
    } else say(L, ctx, '过了几天卡还给你，八百块到账。你隐隐觉得不对劲，没再理那个人。', '+');
    return true;
  }

  // 心理健康（2010 年起高校普遍设了心理咨询中心）：几个月睡不着、提不起劲
  async function mentalOffer(L, ctx) {
    const F = L.flags, y = L.year;
    if (y < 2010 || L.age > 45 || F.mental || !W.chance(L, M.mental.card)) return false;
    F.mental = y;
    const r = await askCard(L, ctx, {
      id: 'mental', title: '有几个月了，总是睡不着、提不起劲',
      text: ['对什么都提不起兴趣，饭吃几口就放下，夜里翻来覆去。', '学校的心理咨询室可以预约；医院的精神科也能看。'],
      options: [{ id: 'help', label: '去心理咨询室、医院看看', hint: '花一点钱，把这件事当回事' }, { id: 'hold', label: '扛一扛', hint: '过一阵也许就好了' }],
      w: { help: M.mental.treat, hold: 1 - M.mental.treat }
    });
    if (r === 'help') {
      const c = pay(L, 2000 * kOf(L).inc, 'medical');
    L.st.h += 5; L.st.he += 3;
      note(L, ctx, 'mental', '咨询做了几回，医生开了药。你开始按时睡觉，慢慢缓了过来。', '+', c);
    } else {
      L.st.h -= 6; L.st.he -= 3; F.blue = y;
      note(L, ctx, 'mental', '你谁也没告诉。那阵子你瘦了几斤，论文和课都是硬撑着过的。', '-');
    }
    return true;
  }

  // 虚拟货币：2013、2017、2020～2021 年各热过一回，每次都有人讲「一夜暴富」的故事
  async function cryptoOffer(L, ctx) {
    const F = L.flags, y = L.year, C = M.invest.crypto;
    if (L.phase !== 'work' || !L.job || F.invest || y < C.from || y > C.to || !W.chance(L, C.card) || L.money.savings < 30000 * kOf(L).inc) return false;
    F.investYear = y;
    const boom = y < 2016 ? '比特币从几十美元涨到了一千多美元，网上有人晒出了买房的截图。' : y < 2019 ? '2017 年比特币涨到了将近两万美元，同事说「区块链是下一个互联网」。' : '身边有人在手机上买「币」，说比特币又涨了。';
    const r = await askCard(L, ctx, {
      id: 'crypto', title: '有人拉你进了一个「币圈」的群',
      text: [boom, '没有人知道它明天值多少钱。交易平台跑路、银行卡被冻结的事，隔三差五就有。'],
      options: [{ id: 'buy', label: '拿一成半存款买一点', hint: '两年以后见分晓' }, { id: 'no', label: '不碰', hint: '看不懂的东西不投' }],
      w: { buy: C.accept, no: 1 - C.accept }
    });
    if (r !== 'buy') { say(L, ctx, '你没有买。'); return true; }
    const cut = Math.round(L.money.savings * C.share);
    L.money.savings -= cut; F.invest = { year: y, amount: cut, kind: 'crypto' };
    say(L, ctx, '你在交易平台上划出去 ' + money(L, cut) + '，账户里多了一串数字。');
    return true;
  }

  // 信托、集资：2018～2023 年，存款多的人被推荐「年化八九个点」的产品
  async function trustOffer(L, ctx) {
    const F = L.flags, y = L.year, T = M.invest.trust;
    if (L.phase !== 'work' || !L.job || F.invest || y < T.from || y > T.to || !W.chance(L, T.card) || L.money.savings < T.minSavings * kOf(L).inc) return false;
    F.investYear = y;
    const r = await askCard(L, ctx, {
      id: 'trust', title: '有一个「年化 8%」的产品',
      text: ['理财经理说这是某某集团的信托计划，年化 8%，「比银行理财高，也很稳」。', '这类产品的钱多半借给了房地产企业。'],
      options: [{ id: 'put', label: '拿三成存款买', hint: '两年以后见分晓' }, { id: 'no', label: '不买', hint: '收益高的，风险也在' }],
      w: { put: T.accept, no: 1 - T.accept }
    });
    if (r !== 'put') { say(L, ctx, '你没有买。'); return true; }
    const cut = Math.round(L.money.savings * T.share);
    L.money.savings -= cut; F.invest = { year: y, amount: cut, kind: 'trust' };
    say(L, ctx, '你签了合同，' + money(L, cut) + ' 转了进去。');
    return true;
  }

  // 银行理财：2022 年债市调整，净值跌破 1 的上千只
  async function wmOffer(L, ctx) {
    const F = L.flags, y = L.year, Wm = M.invest.wm;
    if (L.phase !== 'work' || !L.job || F.invest || y < Wm.years[0] || y > Wm.years[1] || !W.chance(L, Wm.card) || L.money.savings < 50000 * kOf(L).inc) return false;
    F.investYear = y;
    const r = await askCard(L, ctx, {
      id: 'wm', title: '银行 APP 上的理财产品',
      text: ['手机银行推给你一款 R2（中低风险）的理财，业绩比较基准 3.5%。', '资管新规以后，银行理财不保本了：净值会跟着债市走。'],
      options: [{ id: 'put', label: '拿两成存款买', hint: '一年以后见分晓' }, { id: 'no', label: '不买', hint: '钱放着' }],
      w: { put: Wm.accept, no: 1 - Wm.accept }
    });
    if (r !== 'put') { say(L, ctx, '你没有买。'); return true; }
    const cut = Math.round(L.money.savings * Wm.share);
    L.money.savings -= cut; F.invest = { year: y, amount: cut, kind: 'wm' };
    say(L, ctx, '你买了 ' + money(L, cut) + ' 的理财。');
    return true;
  }

  // 第二套房当投资（2015～2018 年）：棚改货币化把三四线的房价推了上去
  async function house2Offer(L, ctx) {
    const F = L.flags, y = L.year, H = M.invest.house2;
    if (L.phase !== 'work' || !L.job || F.house2 || y < H.from || y > H.to || !W.chance(L, H.card) || L.money.savings < 300000 * kOf(L).inc) return false;
    F.house2 = y;
    const tier = L.cityTier, m = H.mult[tier] || 1, here = tier === '三四线' || tier === '二线';
    const r = await askCard(L, ctx, {
      id: 'house2', title: '要不要再买一套房「放着」',
      text: [here ? '这几年棚改货币化，老家地级市的房价一年涨了两三成，售楼处排着队。' : '身边的人都在说，钱放着是贬值的，买房才踏实。', '投资房的首付要三成以上。'],
      options: [{ id: 'buy', label: '付首付，再买一套', hint: '四年以后看涨跌' }, { id: 'no', label: '不买', hint: '一套够住了' }],
      w: { buy: H.accept, no: 1 - H.accept }
    });
    if (r !== 'buy') { say(L, ctx, '你想了想，没有买第二套。'); return true; }
    const cost = Math.round((W.nz(L.cfg.life.priceByTier[tier], W.ASSUME.city[tier].price) * 60) * (W.eraLevel ? W.eraLevel(L).house : 1)), down = Math.round(cost * 0.3);
    { const dc = Math.min(L.money.savings, down); L.money.savings -= dc; W.ledgerAdd(L, 'gain', -dc); }
    F.house2Deal = { year: y, tier, cost, mult: m };
    say(L, ctx, '你付了 ' + money(L, down) + ' 的首付，又买了一套小户型。');
    return true;
  }

  // 长租公寓「年付有优惠」（2020 年蛋壳公寓爆雷）：租客年付了租金，房东没收到钱
  async function rentScamOffer(L, ctx) {
    const F = L.flags, y = L.year, R = M.invest.rentScam;
    if (L.phase !== 'work' || !L.job || L.money.house || F.rentScam || y < R.years[0] || y > R.years[1] || ['一线', '新一线'].indexOf(L.cityTier) < 0 || !W.chance(L, R.card)) return false;
    F.rentScam = y;
    const r = await askCard(L, ctx, {
      id: 'rentScam', title: '公寓说，年付租金有优惠',
      text: ['中介说，押一付一改成年付，每个月能便宜几百块；要是手头紧，还能「租金贷」。', '这些长租公寓是把房东的房子收进来、装修了再租出去的，靠租金差和你的预付款周转。'],
      options: [{ id: 'pay', label: '年付', hint: '一年能省几千块' }, { id: 'no', label: '照旧月付', hint: '踏实' }],
      w: { pay: R.accept, no: 1 - R.accept }
    });
    if (r !== 'pay') { say(L, ctx, '你还是按月付。'); return true; }
    if (W.chance(L, R.bust)) {
      const c = pay(L, (W.ASSUME.city[L.cityTier].rent * 3) * kOf(L).inc, 'loss');
      L.st.h -= 8; L.st.s -= 2;
      note(L, ctx, 'rentScam', '冬天，公寓的资金链断了：房东没收到租金来收房，你年付的租金没人退，只好连夜另找房子。', '-', c);
    } else say(L, ctx, '年付确实便宜了一些。住了一年，没出什么事。', '+');
    return true;
  }

  // 彩票：按双色球的规则算（三等奖 3000 元、四等奖 200 元、五等奖 10 元、六等奖 5 元）。两注里，八成七以上一注都不中
  async function lotteryOffer(L, ctx) {
    const F = L.flags, y = L.year;
    if (F.lottery || y < M.lottery.from || !W.chance(L, M.lottery.card)) return false;
    F.lottery = y;
    const ssq = y >= 2003;
    const r = await askCard(L, ctx, {
      id: 'lottery', title: ssq ? '路过彩票店' : '路边在卖彩票',
      text: [ssq ? '柜台前有人正在机选，墙上贴着大奖得主举着牌子拍照的照片。' : '路边摆开了一张长桌，有人在卖即开型彩票，喇叭里喊着「中奖面最大」。',
        ssq ? '双色球一等奖的概率是 1772 万分之一；每卖出 100 元，51 元是奖金，36 元是公益金，13 元是发行费。' : '彩票卖出去的钱，一多半是奖金，剩下的公益金和发行费各占一部分。'],
      options: [{ id: 'buy', label: ssq ? '机选两注' : '买两张刮刮看', hint: '几块钱' }, { id: 'no', label: '不买', hint: '走过去' }],
      w: { buy: M.lottery.accept, no: 1 - M.lottery.accept }
    });
    if (r !== 'buy') { say(L, ctx, '你从摊子前走了过去。'); return true; }
    const c = pay(L, ssq ? 4 : 2, 'vice'), u = L.rng();
    const back = u < 0.875 ? 0 : u < 0.9925 ? 5 : u < 0.999 ? 10 : 200;
    const line = ssq ? (back === 0 ? '对完号，一个都没中。' : back === 5 ? '中了个末等奖，5 块钱。' : back === 10 ? '中了个五等奖，10 块钱。' : '中了个四等奖，200 块钱。')
      : (back === 0 ? '刮开一看，谢谢惠顾。' : back === 5 ? '刮出个 5 块钱。' : '刮出个 10 块钱。');
    L.money.savings += back;
    say(L, ctx, '你花了 ' + money(L, c) + '。' + line, back > c ? '+' : '');
    return true;
  }

  // ---------- 落到头上的事：只写纪事 ----------
  function accidents(L, ctx) {
    const F = L.flags, y = L.year, mb = monthBudget(L), age = L.age, job = L.job;
    // 交通事故：全国一年受伤的约 25 万人
    if (age <= 62 && W.chance(L, at(M.traffic.injured, y) * (age < 30 ? 1.6 : age < 45 ? 1.2 : 0.9))) {
      const severe = W.chance(L, 0.15);
      let c = pay(L, mb * (severe ? 2.5 : 0.3), 'medical');
      L.st.he -= severe ? 18 : 6; L.st.h -= severe ? 10 : 4;
      if (severe && job) { c += pay(L, mb * 2, 'medical'); job.stab = Math.max(0.2, job.stab - 0.05); }
      note(L, ctx, 'crash', W.pick(L, severe ? CRASH_BAD : CRASH_OK), '-', c);
    } else if (y >= 2005 && job && W.chance(L, at(M.traffic.minor, y) * (F.car ? 1.6 : 1))) {
      L.st.h -= 2;
      note(L, ctx, 'crash', W.pick(L, MINOR), '-', pay(L, 300 + L.rng() * 2700, 'medical'));
    }
    // 被骗：诈骗案件一年立案一百多万起，多数是电话和网络
    if (y >= 1995 && W.chance(L, at(M.fraud, y) * (age < 30 ? 1.8 : age < 45 ? 1.3 : 1))) {
      const u = L.rng(), want = mb * (u < 0.7 ? 0.2 + L.rng() * 0.8 : u < 0.95 ? 1 + L.rng() * 3 : 5 + L.rng() * 7);
      F.scammed = y; L.st.h -= 7; L.st.s -= 1;
      note(L, ctx, 'fraud', W.pick(L, fraudTexts(y)), '-', pay(L, want, 'loss'));
    }
    // 被偷
    if (y >= 1990 && W.chance(L, at(M.theft, y) * (age < 30 ? 1.5 : age < 45 ? 1.2 : 0.8))) {
      L.st.h -= 3;
      note(L, ctx, 'theft', W.pick(L, theftTexts(y)), '-', pay(L, mb * (0.1 + L.rng() * 0.7), 'loss'));
    }
    // 工伤：高危的工种一年约千分之五
    if (job && M.injury.tracks.indexOf(job.track) >= 0 && W.chance(L, M.injury.card)) {
      if (W.chance(L, M.injury.disability)) {
        L.st.he -= 20; L.st.h -= 8;
        const comp = Math.round(60000 * kOf(L).inc);
        L.money.savings += comp;
        note(L, ctx, 'injury', '干活时受了重伤，评上了伤残等级。工伤保险赔了 ' + money(L, comp) + '。', '-', 0);
      } else {
        L.st.he -= 8; L.st.h -= 3;
        note(L, ctx, 'injury', job.track === 'build' ? '工地上从架子上摔了下来，骨折，歇了三个月。' : job.track === 'gig' ? '送单的路上摔了一跤，电动车散了架，歇了两个星期。' : job.track === 'farm' ? '干活时被农具划伤了腿，歇了一个月。' : '干活时受了伤，歇了一个月。工伤基金出了医药费。', '-');
      }
    }
    // 火灾：一年 84 万起，平均每起损失一万左右
    if (age >= 20 && W.chance(L, M.fire.card)) {
      L.st.h -= 4;
      if (W.chance(L, M.fire.hurt)) L.st.he -= 10;
      note(L, ctx, 'fire', W.pick(L, FIRE), '-', pay(L, mb * (0.5 + L.rng() * 3.5), 'loss'));
    }
    // 住院：全国居民一年的住院率从 2003 年的 4.7% 涨到 2023 年的 21.4%
    const hr = hospitalRate(L);
    if (hr && !(F.hospYear && y - F.hospYear < 2) && W.chance(L, hr)) {
      F.hospYear = y;
      const severe = W.chance(L, M.hospital.severe), lvl = at(M.hospital.costLevel, y + 1);
      // 买了商业保险的：百万医疗险报掉大部分（扣掉一万免赔额），重疾另有一次性给付
      const insured = !!F.insure && y > F.insure, full = Math.round(severe ? (M.hospital.severePay[0] + L.rng() * (M.hospital.severePay[1] - M.hospital.severePay[0])) * lvl : M.hospital.selfPay * lvl);
      let c = pay(L, insured ? Math.max(0, Math.round(full * 0.2) - 10000) : full, 'medical');
      L.st.he -= severe ? 12 : 5; L.st.h -= severe ? 10 : 3;
      if (severe && insured && !F.insurePaid) { F.insurePaid = y; L.money.savings += 300000; c -= 300000; say(L, ctx, '重疾险一次赔了三十万。', '+'); }
      if (severe && job) { c += pay(L, mb * 2, 'medical'); job.stab = Math.max(0.2, job.stab - 0.05); }
      // 小毛病五年内不重样
      const line = severe ? W.pick(L, HOSP_BAD) : (W.pickEvents(L, HOSP_OK.map(t => ({ t })), 1)[0] || W.pick(L, HOSP_OK.map(t => ({ t })))).t;
      note(L, ctx, 'hospital', line + '医保报销以后，自己掏了 ' + money(L, c) + (insured ? '（百万医疗险报过了）' : '') + '。', '-', Math.max(0, c));
    }
    // 癌症：只算治疗的花销和对身体的伤害，不模拟死亡。买了重疾险的一次赔三十万
    if (y >= 1995 && L.age >= 20 && W.chance(L, at(W.ASSUME.chronic.cancerRate, L.age) * (L.st.he < 50 ? 1.6 : L.st.he >= 80 ? 0.7 : 1))) {
      let c = pay(L, Math.round((W.ASSUME.chronic.cancerPay[0] + L.rng() * (W.ASSUME.chronic.cancerPay[1] - W.ASSUME.chronic.cancerPay[0])) * lvl0(L)), 'medical');
      L.st.he -= 12; L.st.h -= 15;
      let paid = '';
      if (F.insure && y > F.insure && !F.insurePaid) { F.insurePaid = y; L.money.savings += 300000; c -= 300000; paid = '重疾险赔了三十万。'; }
      note(L, ctx, 'cancer', W.pick(L, ['体检查出问题，进一步检查是癌症。手术、化疗，你停了大半年的工。', '咳嗽了两个月不见好，一查是肺癌。你住进了肿瘤医院。']) + paid + '医保报销以后，自己掏了 ' + money(L, Math.max(0, c)) + '。', '-', Math.max(0, c));
    }
    // 近视手术、颈椎腰、看牙
    if (y >= 2003 && L.age >= 20 && L.age <= 35 && !F.lasik && W.chance(L, 0.012)) { F.lasik = y; const c = pay(L, 15000 * kOf(L).inc * lvl0(L), 'medical'); L.st.he += 1; say(L, ctx, '你做了近视手术，摘掉了戴了十几年的眼镜。', '', c); }
    if (L.age >= 30 && job && ['tech', 'rd', 'office', 'finance', 'media'].indexOf(job.track) >= 0 && W.chance(L, 0.01)) { const c = pay(L, 3000 * kOf(L).inc, 'medical'); L.st.he -= 1; say(L, ctx, '颈椎、腰又疼了，你去做了几天理疗。', '-', c); }
    if (L.age >= 30 && W.chance(L, 0.015)) { const big = L.age >= 50 && W.chance(L, 0.3), c = pay(L, (big ? 15000 : 2000) * kOf(L).inc, 'medical'); say(L, ctx, big ? '一颗牙保不住了，你种了一颗。' : '牙疼了两天，你去补了牙。', '-', c); }
    // 自然灾害（地震、洪涝、台风）：按生源地和工作地的频率（模型估计）
    const HZ = W.ASSUME.hazard || {}, hz = Math.max(HZ[L.workProv || L.cand.prov.name] || 0, HZ[L.cand.prov.name] || 0);
    if (hz && W.chance(L, hz)) {
      const kind = W.pick(L, ['地震', '洪水', '台风']), c = pay(L, Math.round((L.money.house ? 30000 : 5000) * kOf(L).inc), 'loss');
      if (W.chance(L, 0.1)) { L.st.he -= 8; L.st.h -= 10; note(L, ctx, 'disaster', '老家那一带发生了' + kind + '，家里受了灾，你也受了点伤。', '-', c); }
      else { L.st.h -= 6; L.st.s -= 2; note(L, ctx, 'disaster', '老家那一带发生了' + kind + '，房子受了损，修了好一阵。', '-', c); }
    }
    // 疫情（2020～2022 年）：居家、封控、线上办公
    if (y === 2020 && !F.covid) { F.covid = y; L.st.h -= 2; L.st.s -= 1; say(L, ctx, '疫情来了。你在家里宅了两个月，出门要戴口罩、出示健康码。', '-'); }
    else if (y >= 2021 && y <= 2022 && !F.covid2 && W.chance(L, ['一线', '新一线'].indexOf(L.cityTier) >= 0 ? 0.25 : 0.1)) { F.covid2 = y; L.st.h -= 3; say(L, ctx, '小区封控了两个星期。你在家办公，抢菜、做核酸。', '-'); }
  }

  // 这一年医疗自费部分的水平（现在的数是 1，早年便宜）
  function lvl0(L) { return at(M.hospital.costLevel, L.year + 1); }
  // 住院率：全国的数（risks.json）按年份插值，再按年龄、烟酒和身体状况调整（后面这些是模型设定）
  function hospitalRate(L) {
    const R = L.cfg.risks && L.cfg.risks.hospital, H = M.hospital, F = L.flags;
    let base = H.after;
    if (R && R.rate) {
      const pts = Object.keys(R.rate).map(Number).sort((a, b) => a - b), y = L.year + 1;
      if (y <= pts[0]) base = H.early + (R.rate[pts[0]] - H.early) * Math.max(0, (y - 1990) / (pts[0] - 1990));
      else if (y >= pts[pts.length - 1]) base = y > 2023 ? H.after : R.rate[pts[pts.length - 1]];
      else for (let i = 1; i < pts.length; i++) if (y <= pts[i]) { base = R.rate[pts[i - 1]] + (R.rate[pts[i]] - R.rate[pts[i - 1]]) * (y - pts[i - 1]) / (pts[i] - pts[i - 1]); break; }
    }
    let mult = at(H.age, L.age);
    if (F.smoke === 2) mult *= H.smoke;
    if (F.drink === 2) mult *= H.drink;
    mult *= L.st.he < 50 ? H.lowHe : L.st.he >= 80 ? H.highHe : 1;
    return base * mult;
  }

  // 右栏「状态」下面的一行：烟、酒、赌
  W.habitLine = function (L) {
    const F = (L && L.flags) || {}, parts = [];
    if (F.club && W.CLUBS && W.CLUBS[F.club]) parts.push('社团 · ' + W.CLUBS[F.club].name);
    if (F.smoke === 2) parts.push('烟 · 每天大半包');
    if (F.drink === 2) parts.push('酒 · 越喝越勤');
    else if (F.drink === 1) parts.push('酒 · 应酬时喝');
    if (F.gamble === 2) parts.push('赌 · 收不住');
    else if (F.gamble === 1) parts.push('赌 · 玩过几回');
    return parts.join('　');
  };

  // 退休的时候，还投在外面、借在外面的钱：到了期的见分晓，没到期的把本钱收回来
  W.mishapsSettle = async function (L, ctx) {
    const F = L.flags;
    if (F.invest) {
      if (L.year - F.invest.year >= (['p2p', 'wm'].indexOf(F.invest.kind) >= 0 ? 1 : 2)) await settleInvest(L, ctx);
      else { L.money.savings += F.invest.amount; F.invest = null; say(L, ctx, '退休前，你把投在股票里的钱取了出来。', ''); }
    }
    if (F.lent) await settleLend(L, ctx);
    if (F.guarantee) await settleGuarantee(L, ctx);
  };

  W.mishaps = async function (L, ctx) {
    if (!OPEN[L.phase]) return;
    await ongoing(L, ctx);
    accidents(L, ctx);
    // 卡片：这一年已经弹过别的可选卡片，就不再弹。已有的毛病走到岔路口的排在前头
    if (L.flags.askedYear === L.year) return;
    // 每一张卡片轮到的机会都一样，先抽一个顺序。后加的几样（校园贷、出借银行卡、心理健康、虚拟货币、信托、银行理财、第二套房、长租公寓）排在后面：
    // 原有的那些都没轮到才轮到它们，烟、酒、赌、借钱的频率和原来一样
    const offers = [smokeQuitOffer, gambleQuitOffer, drinkQuitOffer, drinkMoreOffer, gambleMoreOffer, duiOffer, smokeOffer, drinkOffer, gambleOffer, investOffer, lendOffer, pyramidOffer, lotteryOffer];
    const extras = [campusLoanOffer, bankcardOffer, mentalOffer, cryptoOffer, trustOffer, wmOffer, house2Offer, rentScamOffer];
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(L.rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
    for (const f of shuffle(offers).concat(shuffle(extras))) { if (await f(L, ctx)) break; }
    // 输光了：收不住满一年、手上不到一个月的钱还在赌。年头越长越可能；这一年已经戒了的不算
    const years = L.year - (L.flags.gambleSince || L.year);
    if (L.flags.gamble === 2 && years >= 1 && L.money.savings < monthBudget(L) && W.chance(L, Math.min(M.gamble.brokeMax, M.gamble.brokePerYear * years))) await broke(L, ctx);
  };
})(window.D750);

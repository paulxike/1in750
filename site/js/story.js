window.D750 = window.D750 || {};
(function (W) {
  const nz = W.nz, clamp = W.clamp;
  const pct1 = v => (v * 100).toFixed(1) + '%';
  const wan = v => { const a = Math.abs(v); return a >= 100000 ? (v / 10000).toFixed(0) + ' 万' : a >= 10000 ? (v / 10000).toFixed(1) + ' 万' : String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
  W.pct1 = pct1; W.wan = wan;

  // 一年从 7 月数到次年 6 月：学生占其中的 9 月到 6 月，其余的人占满一整年
  const FRAME = [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6];
  const IS_STUDENT = L => ['bachelor', 'college', 'master', 'phd'].indexOf(L.phase) >= 0;
  W.isStudent = IS_STUDENT;
  // 学生阶段的月份由调用的地方指定（成批写的时候再排序）；其余阶段同一年里的月份只往前走，
  // 指定的月份早于已经写下的，就顺延到最近的那个月
  function monthNow(L, want) {
    if (IS_STUDENT(L)) return want != null ? want : W.defaultMonth(L);
    if (L.tm == null || L.tm < -1) L.tm = -1;
    let pos;
    if (want != null) pos = Math.max(FRAME.indexOf(want), L.tm);
    else { const low = Math.min(11, L.tm + 1), u = L.rng(); pos = Math.min(11, low + Math.round(u * u * (11 - low))); }
    L.tm = pos;
    return FRAME[pos];
  }
  function log(L, ctx, text, mark, fact, month) {
    const m = monthNow(L, month);
    // 这件事是哪一年的：走格子的时候 1～6 月属于下一年的上半年（纪事标签和排序都用它）
    L.log.push({ age: L.age, year: L.year, m, cy: L.year + (L.frameOn && m < 7 ? 1 : 0), tag: W.logTag(L, m), text, mark: mark || '', fact: fact || null });
    if (ctx && ctx.refresh) ctx.refresh();
  }
  W.log = log;
  // 纪事已经照原样补回来的一条（接着走的时候）：月份只往前走，和当场写的一样
  W.noteMonth = function (L, m) { if (IS_STUDENT(L)) return; if (L.tm == null || L.tm < -1) L.tm = -1; const i = FRAME.indexOf(m); if (i > L.tm) L.tm = i; };
  W.defaultMonth = function (L) {
    return W.pick(L, [9, 10, 10, 11, 11, 12, 12, 1, 3, 4, 5, 6]);
  };
  W.monthOrder = function (L, m) { return IS_STUDENT(L) ? (m >= 9 ? m - 9 : m + 3) : FRAME.indexOf(m); };
  W.logTag = function (L, m) {
    const names = (L.flags.zsb && L.phase === 'bachelor') ? ['专升本一年级', '专升本二年级']
      : { bachelor: ['大一', '大二', '大三', '大四'], college: ['大一', '大二', '大三'], master: ['研一', '研二', '研三'], phd: ['博一', '博二', '博三', '博四', '博五', '博六'] }[L.phase];
    const i = L.flags.zsb && L.phase === 'bachelor' ? L.acy - 2 : L.acy;
    if (names && i != null && names[i]) return names[i] + ' ' + m + '月';
    return (L.age + (L.frameOn && m >= 1 && m <= 6 ? 1 : 0)) + '岁' + (m ? ' ' + m + '月' : '');
  };
  // 此刻的岁数和年份：一年从 7 月数到次年 6 月，1～6 月已经是下一年的事，人也长了一岁（走格子的时候才这样算，出分和填志愿那一段就是 18 岁）
  W.ageNow = L => L.age + (L.frameOn && L.tm >= 6 ? 1 : 0);
  W.yearNow = L => L.year + (L.frameOn && L.tm >= 6 ? 1 : 0);
  function snapshot(L) {
    L.series.push({
      age: L.age, year: L.year, income: Math.round(L.money.income || 0), net: W.netWorth(L),
      // 其中工资是多少（空窗那一年只有失业保险金）
      wage: Math.round(Math.max(0, (L.money.income || 0) - ((L.flags.flow && L.flags.flow.dole) || 0))),
      he: Math.round(L.st.he), h: Math.round(L.st.h), k: Math.round(L.st.k), s: Math.round(L.st.s),
      phase: L.phase, title: L.job ? L.job.title : '', married: !!L.family.married, children: L.family.children,
      // 这一年在哪儿（退休报告里那张地图用）：城市，城市不在城市表里时记它所在的省
      city: L.city || '', cityProv: L.workProv || (L.city && W.CITY_PROV[L.city]) || (L.edu && L.edu.school && L.edu.school.prov) || '',
      // 这一年中间是哪个阶段（毕业、开始工作都发生在这一年的后半年，L.phase 已经是下一个阶段了）
      mid: L.years && L.years.length ? L.years[L.years.length - 1].phase : L.phase
    });
  }
  W.snapshot = snapshot;
  // 账本里记一笔（报告里的账单从这本来）
  W.ledgerAdd = function (L, key, v) { const lg = L.ledger; if (lg && v) lg[key] = (lg[key] || 0) + v; };
  // 房子卖了（或没了）：压在房子里的本钱从账上划走，卖出价和本钱的差算进收益
  W.houseSold = function (L, proceeds) { const lg = L.ledger; if (!lg) return; lg.gain += proceeds - lg.houseDown - lg.housePrincipal; lg.houseDown = 0; lg.housePrincipal = 0; };
  function stat(L, fx) {
    if (!fx) return;
    for (const k of ['k', 'h', 'he', 's']) if (fx[k]) L.st[k] = clamp(L.st[k] + fx[k], 0, 100);
    if (fx.m) L.money.savings = Math.max(0, L.money.savings + fx.m);
  }
  W.stat = stat;
  function factOf(L, key) { try { return W.FACTS[key] ? W.FACTS[key](L.cfg) : null; } catch (e) { return null; } }
  function meta(L) { return W.ageNow(L) + '岁 · ' + W.yearNow(L) + '年'; }

  W.trackKey = function (track) {
    const id = track && track.id;
    return id === 'history' || id === 'arts' ? 'h' : id === 'general' ? 'g' : 'p';
  };
  W.majorsFor = function (track) { const k = W.trackKey(track); return W.MAJORS.filter(m => k === 'g' || m.t.indexOf(k) >= 0); };

  function scoreLine(L) {
    const c = L.cand, co = c.track.cutoffs || {};
    // 过去的年份：没有那一年的批次线，说全国报名和录取的人数
    if (W.isPastYear && W.isPastYear(L)) {
      const ys = W.yearStats(L);
      return L.baseYear + ' 年，全国 ' + ys[0] + ' 万人报名高考' + (ys[1] != null ? '，录取 ' + ys[1] + ' 万人（' + pct1(ys[1] / ys[0]) + '）' : '') + '。你在全省考生里排前 ' + pct1(c.pct) + '。';
    }
    if (co.special && c.score >= co.special) return '高出特控线 ' + (c.score - co.special) + ' 分，全省前 ' + pct1(c.pct) + '。志愿表上能填的学校，比大多数人多。';
    if (co.undergrad && c.score >= co.undergrad) return '过本科线 ' + (c.score - co.undergrad) + ' 分，全省前 ' + pct1(c.pct) + '。志愿表上每一栏都要算清楚。';
    if (co.undergrad) return '离本科线还差 ' + (co.undergrad - c.score) + ' 分。志愿表上能填的，主要是专科。';
    return '全省第 ' + c.rank.toLocaleString('zh-CN') + ' 名，前 ' + pct1(c.pct) + '。';
  }

  // ---------- 主流程 ----------
  W.runLife = async function (L, ctx) {
    // 每一张卡片选了什么，都记在 L.decisions 上（退休报告和分享图片里的「重大抉择」用）；原来的 ask 照常问
    const ask0 = ctx.ask;
    if (typeof ask0 === 'function' && W.noteDecision) ctx.ask = async card => { const r = await ask0.call(ctx, card); W.noteDecision(L, card, r); return r; };
    const c = W.drawCandidate(L, ctx.opts);
    // 选了过去的高考年份，就从那一年开始（过去的世界的数见 era.js）
    L.baseYear = (ctx.opts && ctx.opts.year) || c.prov.year || L.cfg.dataYear;
    L.year = L.baseYear;
    // 独生子女（赡养老人那一项个税扣除、父母养老的负担都要看它）
    c.only = L.rng() < W.onlyChild(L);
    // 第一次高考的分数和年份：复读以后，「同分的人」还是按第一次的比
    c.firstScore = c.score; c.firstYear = L.baseYear;
    L.phase = 'score';
    // 1977 年恢复高考，考试在冬天（12 月），第二年春天发通知书；其余年份 6 月考试、8 月发通知书
    log(L, null, L.year === 1977
      ? '1977 年 12 月，恢复高考后的第一次考试开考。你在' + c.prov.name + (c.urban ? '的城市' : '的县城或乡村') + '长大，' + (c.gender === 'm' ? '是个男孩' : '是个女孩') + '，从' + c.hs + '毕业后走进了考场。第二年春天出分：' + c.track.name + ' ' + c.score + ' 分，全省第 ' + c.rank.toLocaleString('zh-CN') + ' 名。'
      : L.year + ' 年 6 月，你在' + c.prov.name + (c.urban ? '的城市' : '的县城或乡村') + '长大，' + (c.gender === 'm' ? '是个男孩' : '是个女孩') + '，从' + c.hs + '毕业，查到了自己的成绩：' + c.track.name + ' ' + c.score + ' 分，全省第 ' + c.rank.toLocaleString('zh-CN') + ' 名。', '', null, L.year === 1977 ? 12 : 6);
    snapshot(L);
    ctx.view('score');
    await ctx.waitFor('start');
    await prologue(L, ctx);
    // 人生的每一年从 7 月数到次年 6 月，记作开头那一年。1977 年的考试在冬天、入学在第二年春天，所以从 1978 年起算
    const yearBase = L.year;
    let frameStart = L.log.length;
    L.frameOn = true;
    for (let guard = 0; guard < 90; guard++) {
      // 退休年龄按那时的身份算（女工人 50、女干部和灵活就业 55）。临近退休换了工作性质——去上班了、生意歇了——算出来的可能比现在的岁数还小，
      // 不能倒回去：过了那个岁数还换工作的，照原来的年龄退
      const base = W.retireAgeFor(L);
      if (L.retireBase == null || base >= L.age) L.retireBase = base;
      L.retireAge = L.retireBase + (L.elastic || 0);
      if (L.age >= L.retireAge) break;
      L.tm = -1;
      if (IS_STUDENT(L)) L.acy = L.edu.year;
      ctx.stage(stageLabel(L));
      await startOfYear(L, ctx);
      ctx.stage(stageLabel(L));
      const byYear = !W.isUndergrad(L);
      const studentFrame = W.isUndergrad(L) || W.isGrad(L), gradFrame = W.isGrad(L);
      // 那一年真实发生的事（在校本科生按月、研究生按学期，写在 school.js 里）
      if (W.eraEvents && byYear && !W.isGrad(L)) await W.eraEvents(L, ctx);
      // 在校按月（研究生按学期）推进，效果和事件在各格里结算；其余阶段一年一格
      if (W.isUndergrad(L)) await W.schoolYear(L, ctx);
      else if (W.isGrad(L)) await W.gradYear(L, ctx);
      else await ctx.waitYear();
      if (!W.isUndergrad(L)) W.phaseYear(L, L.phase, ctx);
      W.noteYear(L);
      W.lifeEvents(L, ctx);
      // 出远门：旅游、出差、春节回家（在校的本科生按月走，假期旅行在 school.js 里）
      if (W.travelYear && !W.NO_TRAVEL) await W.travelYear(L, ctx);
      drift(L);
      const phaseBefore = L.phase;
      await endOfYear(L, ctx);
      // 意外和诱惑：这一年没有换阶段（毕业、辞去工作去备考）才查，卡片排在这一年所有事情的最后
      if (W.mishaps && L.phase === phaseBefore && !W.NO_MISHAPS) await W.mishaps(L, ctx);
      await maybePause(L, ctx);
      // 时代事件有自己真实的月份：把它们插回这一年别的纪事中间（别的事按格子走，彼此的先后不变）。
      // 出远门的那几句也是带着月份写的（dated），一起插回去
      const dated = x => (x.era || x.dated) && !x.pinned;
      // 工作的人一年从 7 月数到次年 6 月；读研的人按学年数（9 月起，暑假的 7、8 月排在最后）。按这一格开头是什么身份算：毕业那一格的末尾人已经算是工作的人了
      const pos = m => gradFrame ? (m >= 9 ? m - 9 : m + 3) : FRAME.indexOf(m);
      if (byYear && L.log.slice(frameStart).some(dated)) {
        const part = L.log.slice(frameStart), ev = part.filter(dated).sort((a, b) => pos(a.m) - pos(b.m));
        const merged = [];
        let k = 0;
        for (const x of part) {
          if (dated(x)) continue;
          while (k < ev.length && pos(ev[k].m) <= pos(x.m)) merged.push(ev[k++]);
          merged.push(x);
        }
        while (k < ev.length) merged.push(ev[k++]);
        L.log.splice.apply(L.log, [frameStart, part.length].concat(merged));
      }
      // 在校的人：这个学年过完的那个暑假 8 月的真实事件，排在学年结束以后的事（转专业、暑假里的意外、写下的想法）后面。见 school.js 的 summerEra。
      // 7 月的再补一次：毕业的人这时已经算工作的人，只写给工作的人的那几句（比如房改）才轮得到
      if (studentFrame && W.summerEra) { await W.summerEra(L, ctx, 7); await W.summerEra(L, ctx, 8); }
      snapshot(L);
      frameStart = L.log.length;
      L.age++;
      L.year = yearBase + (L.age - 18);
    }
    L.retireAge = L.retireBase + (L.elastic || 0);
    // 退休记在 7 月（最后一格的 6 月以后）；还投在外面、借在外面的钱见分晓；年底把公积金取出来
    L.tm = -1;
    log(L, ctx, L.retireAge + ' 岁这一年，你退休了。', '+', null, 7);
    if (W.retireChoice) await W.retireChoice(L, ctx);
    if (W.trajectoryRetireChoices) await W.trajectoryRetireChoices(L, ctx);
    // 还投在外面、借在外面的钱：到了期的见分晓，没到期的收回来
    if (W.mishapsSettle) await W.mishapsSettle(L, ctx);
    // 住房公积金：退休时整笔取出来，并进存款
    if (L.fund && L.fund.balance > 0) {
      L.fund.withdrawn = Math.round(L.fund.balance);
      if (L.ledger) L.ledger.fundOut = L.fund.withdrawn;
      L.money.savings += L.fund.withdrawn;
      log(L, ctx, '公积金账户里的 ' + W.wan(L.fund.balance) + ' 元一次性取了出来。', '+', null, 12);
      L.fund.balance = 0;
    }
    L.frameOn = false;
    L.report = W.buildReport(L);
    ctx.view('report');
  };

  function stageLabel(L) {
    const j = L.job, ph = L.phase;
    const sch = W.schoolStage(L);
    if (sch) return sch;
    if (ph === 'bachelor') return (L.edu.year + 1) <= 4 ? '本科第 ' + (L.edu.year + 1) + ' 年' : '本科';
    if (ph === 'college') return '专科第 ' + (L.edu.year + 1) + ' 年';
    if (ph === 'master') return '硕士第 ' + (L.edu.year + 1) + ' 年';
    if (ph === 'phd') return '读博 · 第 ' + (L.edu.year + 1) + ' 年';
    if (ph === 'prep') return L.flags.upgrade ? '备考专升本' : '考研' + ((L.flags.prepAttempts || 1) > 1 ? '二战' : '');
    if (ph === 'civil') return L.flags.teacherExam ? '备考教师编' : '备考公务员';
    if (ph === 'abroad') return (L.flags.abroadUg ? '国外读本科' : '留学读研') + ' · 第 ' + (L.edu.year + 1) + ' 年';
    if (ph === 'army') return '服兵役 · 第 ' + (3 - (L.edu.armyLeft || 1)) + ' 年';
    if (ph === 'grass') return '基层服务 · 第 ' + ((L.edu.grassYear || 0) + 1) + ' 年';
    if (ph === 'gap') return '待业';
    return j ? j.title + ' · 第 ' + Math.max(1, L.year - j.startYear + 1) + ' 年' : '找工作';
  }
  W.stageLabel = stageLabel;

  // ---------- 志愿 ----------
  function cardPath(L, attempts) {
    const past = W.isPastYear(L), modern = L.year >= 2013;
    const opts = [{ id: 'fill', label: '填志愿', hint: '拿着这份分数，填一张志愿表。' }];
    if (attempts < 2) opts.push({ id: 'repeat', label: '复读一年', hint: '多数人能提几十分，也有人原地踏步。' });
    // 自费出国读本科是 1990 年代中期以后才有的事
    if (L.cand.q >= 5 && L.year >= 1995) opts.push({ id: 'abroad', label: '出国读本科', hint: '四年大约要 ' + wan(W.ASSUME.abroadCost * 4) + '，家里出得起。' });
    opts.push({ id: 'work', label: '不读了，去工作', hint: modern ? '进厂、做销售、送外卖，先挣到钱。' : '进厂、做销售、打零工，先挣到钱。' });
    // 1977 年是停考十一年后的第一次，没有人说得准多少分能上哪儿
    const advice = L.cand.info < 0.42 ? '家里的长辈没填过志愿表，能问的人不多。'
      : L.year === 1977 ? '高考停了十一年，谁也说不准多少分能上哪儿。'
      : past ? '班主任帮你把前几年各校的录取情况翻了出来。'
      : '班主任帮你把去年的投档线找了出来。';
    return {
      id: 'path', kicker: '重大抉择', title: '接下来的路', meta: meta(L),
      text: [scoreLine(L), advice],
      options: opts
    };
  }
  // 提前批：军校、公安院校、免费医学生；另有强基计划（2020 年起）、中外合作办学。够条件的才出现在卡片上，多数人不报
  const MILITARY = [['国防科技大学', '长沙'], ['陆军工程大学', '南京'], ['海军工程大学', '武汉'], ['空军工程大学', '西安'], ['信息工程大学', '郑州']];
  const POLICE_TOP = [['中国人民公安大学', '北京'], ['中国刑事警察学院', '沈阳'], ['中国人民警察大学', '廊坊'], ['郑州警察学院', '郑州']];
  // 强基计划只招基础学科：物理类是数学、物理、化学、生物，历史类是历史、哲学、汉语言文学
  const QIANGJI = { p: ['数学与应用数学', '物理学', '化学', '生物科学'], h: ['历史学', '哲学', '汉语言文学'] };
  async function earlyBatch(L, ctx) {
    const c = L.cand, y = L.baseYear, co = c.track.cutoffs || {}, line = co.undergrad, special = co.special, he = L.st.he, out = {};
    // 面向农村学生的专项计划（国家专项、高校专项、地方专项，2012 年起）：自动多一个机会，相当于位次往前挪一成
    if (y >= 2012 && !c.urban && line && c.score >= line && L.rng() < 0.3) {
      L.flags.rankBonus = 0.9; L.flags.rankNote = '走了面向农村学生的专项计划';
      log(L, ctx, '你是农村户口，符合面向农村学生的专项计划，填志愿时多了一个机会。', '', null, 6);
    }
    const opts = [];
    if (y >= 2000 && line && c.score >= line && he >= 72) opts.push({ id: 'police', label: '报公安院校', hint: '公安专业，毕业前参加公安联考，九成以上能穿上警服' });
    // 军校：现在的校名多数是 2017 年前后调整过的，那以前不点校名
    if (y >= 2017 && special && c.score >= special && he >= 82) opts.push({ id: 'military', label: '报军校', hint: '免学费、有津贴，毕业就是军官，至少服役八年' });
    if (y >= 2010 && line && c.score >= line && !c.urban) opts.push({ id: 'med', label: '报免费医学生', hint: '免学费，毕业后回乡镇卫生院至少六年，有编制' });
    if (y >= 2020 && special && c.score >= special && c.pct <= 0.06) opts.push({ id: 'qiangji', label: '报强基计划', hint: '985 高校的基础学科，本硕博衔接，不能转专业；要先过校测' });
    if (y >= 2005 && line && c.score >= line && c.q >= 4) opts.push({ id: 'coop', label: '报中外合作办学', hint: '分数要求低一些，学费一年六万上下' });
    if (!opts.length) return out;
    const w = { police: 0.03, military: 0.01, med: 0.02, qiangji: 0.08, coop: 0.06 };
    const r = await ctx.ask({
      id: 'early', kicker: '志愿', title: '提前批和特殊类型，要不要报', meta: meta(L),
      text: ['除了普通批，还有提前批和一些特殊的招生类型。提前批录取了就去，没录取不影响普通批。', '你 ' + c.score + ' 分，本科线 ' + line + (special ? '，特控线 ' + special : '') + '。'],
      options: opts.concat([{ id: 'none', label: '都不报，只填普通批', hint: '稳当' }]),
      w: opts.reduce((o, x) => { o[x.id] = w[x.id]; return o; }, {})
    });
    const cap = W.PROV_CAPITAL[c.prov.name] || c.prov.name + '省内', capTier = W.cityTierOf(cap) || '二线';
    const majorOf = (id, name) => Object.assign({}, W.MAJORS.find(m => m.id === id) || {}, { id, name });
    if (r === 'police') {
      // 分数高出特控线很多的进公安部直属的院校（中国人民警察大学 2018 年组建、郑州警察学院 2013 年才叫这个名字，那以前只列前两所），其余进省里的公安院校
      const top = special && c.score >= special + 40, s = top ? W.pick(L, POLICE_TOP.slice(0, y >= 2018 ? 4 : 2)) : null;
      out.academy = 'police'; out.pick = r; out.type = '政法'; out.lock = 5;
      out.schoolName = s ? s[0] : '省内的一所公安院校'; out.city = s ? s[1] : cap; out.cityTier = s ? (W.cityTierOf(s[1]) || '二线') : capTier;
      out.major = majorOf('law', '侦查学');
      out.line = '录取结果：' + out.schoolName + ' · 侦查学（公安专业）。学校在' + out.city + '。毕业前要参加公安联考。';
    } else if (r === 'military') {
      const s = W.pick(L, MILITARY);
      out.academy = 'military'; out.pick = r; out.type = '军事'; out.lock = 8;
      out.schoolName = s[0]; out.city = s[1]; out.cityTier = W.cityTierOf(s[1]) || '二线';
      out.major = majorOf('sci', '指挥信息系统工程');
      out.line = '录取结果：' + s[0] + ' · 指挥信息系统工程（军校学员）。学校在' + s[1] + '。在校不交学费，每月有津贴；毕业后授衔，至少服役八年。';
    } else if (r === 'med') {
      out.academy = 'med'; out.pick = r; out.type = '医药'; out.lock = 6;
      out.schoolName = '省内的一所医学院（免费医学生）'; out.city = cap; out.cityTier = capTier;
      out.major = majorOf('med', '临床医学');
      out.line = '录取结果：省内一所医学院 · 临床医学（免费医学生，定向到乡镇卫生院）。学校在' + cap + '。不交学费；毕业后回老家的乡镇卫生院至少干六年，有编制。';
    } else if (r === 'qiangji') {
      out.pick = r;
      if (W.chance(L, 0.3)) {
        L.flags.rankBonus = 0.3; L.flags.rankNote = '强基计划的校测通过了'; L.flags.qiangji = true;
        const k = W.trackKey(c.track) === 'h' ? 'h' : 'p';
        out.major = majorOf(k === 'h' ? 'lang' : 'sci', W.pick(L, QIANGJI[k]));
        log(L, ctx, '强基计划的校测过了。你报的是基础学科，往后本硕博接着读，不能转专业。', '+', null, 7);
      } else log(L, ctx, '强基计划的校测没过，你回到普通批。', '', null, 7);
    } else if (r === 'coop') { out.pick = r; L.flags.rankBonus = 0.82; L.flags.rankNote = '中外合作办学，学费高'; }
    return out;
  }
  function cardPriority(L) {
    return {
      id: 'priority', kicker: '重大抉择', title: '先看什么', meta: meta(L),
      text: ['一张志愿表里，学校、专业、城市，往往顾不全。'],
      options: [
        { id: 'school', label: '学校优先', hint: '学校的牌子先放前面，专业可以调。' },
        { id: 'major', label: '专业优先', hint: '认准想学的，学校可以让一让。' },
        { id: 'city', label: '城市优先', hint: '去大城市，学校可以让一让。' }
      ]
    };
  }
  function cardStrategy(L) {
    return {
      id: 'strategy', kicker: '重大抉择', title: '怎么填', meta: meta(L),
      text: ['你全省第 ' + L.cand.rank.toLocaleString('zh-CN') + ' 名。志愿表上的每一栏，都是一次取舍。'],
      options: [
        { id: 'rush', label: '冲一冲（服从调剂）', hint: '可能上一档，也可能被调剂到别的专业。' },
        { id: 'rushNoAdj', label: '冲一冲（不服从调剂）', hint: '冲不上就可能滑档。' },
        { id: 'steady', label: '求稳', hint: '填和自己位次相当的学校。' },
        { id: 'safe', label: '保底', hint: '学校低一档，基本稳走。' }
      ]
    };
  }
  function cardMajor(L, majors) {
    return {
      id: 'major', kicker: '重大抉择', title: '学什么', meta: meta(L),
      text: ['专业不一定决定你一辈子做什么，但会决定你的第一份工作从哪里开始。'],
      options: majors.map((m, i) => ({ id: 'm' + i, label: m.name, hint: m.desc }))
    };
  }

  // 复读一年，第二年再考。有第二年的数的时候，录取率按第二年的数
  async function repeatYear(L, ctx, attempts) {
    L.flags.repeats = attempts;
    const early77 = L.baseYear === 1977;
    // 1977 年的录取在第二年春天，放弃以后回复读班已经是 1978 年的 8 月；其余年份复读班就在高考那年的 8 月
    if (early77) L.year++;
    ctx.stage('复读');
    log(L, ctx, '你回到了学校里的复读班。教室后墙上贴着今年的分数线。', '', null, 8);
    await ctx.waitYear();
    // 第二年的 6 月再考一次（1977 年那次是 1978 年的夏天）：从这一句起就是下一年了
    if (!early77) L.year++;
    const c = L.cand, fm = c.prov.fullMark || 750, prevScore = c.score;
    // 高考年份记最后一次考试的那一年；第二年的录取数（过去的世界才有）有的话就按第二年的算
    L.baseYear++;
    if (L.cfg.history && L.cfg.history.years[L.baseYear]) c.rates = W.tierRates(c.prov, c.track, L.cfg, L.baseYear);
    const RG = (L.cfg.prob && L.cfg.prob.repeatGain) || {};
    const gain = Math.round((RG.mean != null ? RG.mean : 28) + W.normal(L) * (RG.sd != null ? RG.sd : 42) - attempts * 10);
    c.score = clamp(c.score + gain, 0, fm);
    c.rank = W.rankForScore(c.prov, c.track, c.score);
    c.pct = c.rank / c.candidates;
    L.st.h = clamp(L.st.h + (gain >= 0 ? 2 : -6), 0, 100); L.st.he -= 2; L.st.k += 3;
    L.tm = -1;
    log(L, ctx, '第二年出分：' + c.score + ' 分，比去年' + (gain >= 0 ? '高了 ' + gain : '低了 ' + (-gain)) + ' 分。', gain >= 0 ? '+' : '-', null, 6);
    // 新分数像第一次那样在屏幕上浮出来（界面那边的事：不动随机数，不影响存档和重放）
    if (ctx.score2) await ctx.score2({ attempts, gain, prev: prevScore, first: c.firstScore });
    snapshot(L);
    // 这一年到这里才过完：复读班和第二次出分都记在 18 岁那一年里，和主循环「一格一年、6 月换岁」一致（1978 年夏天考的那次，考完才到 1979 年）
    L.age++;
    if (early77) L.year++;
  }
  // 不读了，去找活干
  async function startWork(L, ctx, text) {
    L.edu = { level: 'highschool', tier: 'none', major: null, gradYear: L.year, year: 0 };
    L.phase = 'work';
    // 1977 年发通知书的时候已经是第二年春天
    log(L, ctx, text, '', null, L.baseYear === 1977 ? 4 : 7);
    if (L.baseYear === 1977) L.year++;
    await W.startCareer(L, ctx);
  }

  async function prologue(L, ctx) {
    let attempts = 0;
    for (;;) {
      const path = await ctx.ask(cardPath(L, attempts));
      if (path === 'repeat') { attempts++; await repeatYear(L, ctx, attempts); continue; }
      if (path === 'abroad') {
        L.edu = { level: 'bachelor', tier: 'public', major: W.pick(L, W.majorsFor(L.cand.track)), wanted: '', gradYear: null, year: 0, tuition: 0, city: '海外', cityTier: '一线' };
        L.phase = 'abroad'; L.flags.abroadUg = true; L.flags.abroadLoan = false;
        L.city = '海外'; L.cityTier = '一线';
        L.tm = -1;
        log(L, ctx, '你没填志愿，办了签证，去国外读本科。', '+', null, 8);
        return;
      }
      if (path === 'work') { L.tm = -1; await startWork(L, ctx, '你没再填志愿。收拾了一下东西，开始找活干。'); return; }
      const priority = await ctx.ask(cardPriority(L));
      const strategy = await ctx.ask(cardStrategy(L));
      // 提前批：军校、公安院校、免费医学生；另有强基计划、中外合作办学。够条件的才问，多数人不报
      const early = await earlyBatch(L, ctx);
      const majors = W.majorsFor(L.cand.track);
      const pickIdx = early.major ? -1 : Number(String(await ctx.ask(cardMajor(L, majors))).slice(1));
      // 强基计划只学基础学科；军校、公安院校、免费医学生的专业是定好的
      const wanted = early.major || majors[pickIdx] || majors[0];
      const ugLine = L.cand.track.cutoffs && L.cand.track.cutoffs.undergrad;
      let gongfei = false;
      // 公费（免费）师范生 2007 年才开始
      if (wanted.id === 'teach' && ugLine && L.cand.score >= ugLine && L.baseYear >= 2007) {
        gongfei = (await ctx.ask({
          id: 'gongfei', kicker: '重大抉择', title: '要不要报公费师范生', meta: meta(L),
          text: [
            '公费师范生在校期间免学费、住宿费，另有生活补助；毕业以后回本省当中小学老师，有编制，至少要教满 6 年。',
            '今年的本科线是 ' + ugLine + ' 分，你的分数够。'
          ],
          options: [
            { id: 'yes', label: '报', hint: '不花学费，毕业有编制；但至少 6 年不能走' },
            { id: 'no', label: '不报', hint: '按普通志愿走' }
          ]
        })) === 'yes';
      }
            const res = early.academy
        ? { tier: 'public', merited: 'public', note: '', adjusted: false, school: { n: early.schoolName, s: 0, r: 0, f: 0, y: 0 }, profile: null }
        : W.admit(L, { priority, strategy, major: wanted.id });
      // 专项计划、强基计划、中外合作办学：录取通知书上注明走的是哪一条（原来的注记照留）
      if (!early.academy && L.flags.rankNote) res.note = res.note ? L.flags.rankNote + '，' + res.note : L.flags.rankNote;
      // 过去的年代大多数人考不上：没有录取通知书，只能再考一年，或者去工作
      if (res.tier === 'none') {
        const ys = W.yearStats(L), early = L.baseYear === 1977;
        const r2 = await ctx.ask({
          id: 'fail', kicker: '录取通知书', title: '没有等到录取通知书', meta: L.baseYear + ' 年 ' + (early ? '早春' : '8 月'),
          text: [L.baseYear + ' 年全国 ' + ys[0] + ' 万人报名高考，录取 ' + ys[1] + ' 万人（' + pct1(ys[1] / ys[0]) + '）。你排在全省前 ' + pct1(L.cand.pct) + '，差了一些。', '分数摆在那儿：再读一年，或者就这样开始过日子。'],
          options: (attempts < 2 ? [{ id: 'repeat', label: '再考一年', hint: attempts ? '这是最后一次机会了' : '明年再试一次' }] : [])
            .concat([{ id: 'work', label: '不读了，去工作', hint: L.year < 2013 ? '进厂、做销售、打零工，先挣到钱。' : '进厂、做销售、送外卖，先挣到钱。' }])
        });
        L.tm = -1;
        log(L, ctx, '录取通知书没有来。', '-', null, early ? 2 : 8);
        if (r2 === 'repeat') { attempts++; await repeatYear(L, ctx, attempts); continue; }
        await startWork(L, ctx, '你没再念书。收拾了一下东西，开始找活干。');
        return;
      }
      const sch = res.school, prof = res.profile, pastSchool = !!res.past;
      const tier = gongfei && W.TIERS.indexOf(res.tier) > W.TIERS.indexOf('public') ? 'public' : res.tier;
      const isCollege = tier === 'college';
      // 过去的年份没有「高职」这个说法，就叫专科
      const tierLabel = isCollege && W.isPastYear && W.isPastYear(L) ? '专科' : W.TIER_NAME[tier];
      let majorObj = wanted;
      // 被调剂到的专业，也得是这类学校开得出来的（医学院校里调不出土木，地院里调不出临床医学）
      if (res.adjusted && !isCollege && !gongfei) {
        const fitM = prof && prof.type ? majors.filter(m => m !== wanted && W.typeFit(prof.type, m.id) >= 0.6) : [];
        majorObj = W.pick(L, fitM.length ? fitM : majors.filter(m => m !== wanted)) || wanted;
      }
      if (isCollege) {
        const cm = W.pick(L, W.COLLEGE_MAJORS);
        majorObj = { name: cm.name, mult: cm.mult, jobs: cm.jobs, cat: null };
      }
      // 学校在哪儿：录取到具体学校就用学校所在的城市；只按省份推断出来的，显示省份、按省会定档；
      // 都没有的（多是没有城市信息的高职）写成「省内地级市」，不再按学校层次随机抽一个城市
      const schoolName = pastSchool && prof ? res.name : (sch && sch.n && !/高职院校/.test(sch.n) ? sch.n : '');
      const located = schoolName ? (prof && prof.city ? { city: prof.city, guess: false } : W.schoolCityOf(L, schoolName)) : { city: '', guess: false };
      const schoolCity = located.city;
      let cityTier, city;
      if (gongfei) { cityTier = W.chance(L, 0.6) ? '二线' : '三四线'; city = W.cityOfTier(L, cityTier, L.cand.prov.name); }
      else if (schoolCity && !located.guess) { city = schoolCity; cityTier = W.cityTierOf(city); }
      else if (schoolCity && located.guess) { city = located.prov || '省内'; cityTier = W.cityTierOf(schoolCity); }
      else { cityTier = tier === 'college' ? '三四线' : W.univCityTier(L, tier, priority); city = tier === 'college' ? '省内地级市' : W.cityOfTier(L, cityTier, L.cand.prov.name); }
      // 军校、公安院校、免费医学生：专业是定好的，学校在哪也是定好的
      if (early.academy) { cityTier = early.cityTier; city = early.city; }
      // 1989 年以前上大学不交学费，学校还发助学金；国家助学贷款 1999 年才有
      const free = L.baseYear < 1989;
      const tuition = gongfei || free ? 0 : (isCollege ? (W.chance(L, 0.15) ? L.cfg.tuition.collegePrivate : L.cfg.tuition.collegePublic) : (tier === 'private' ? L.cfg.tuition.private : L.cfg.tuition.public));
      const loan = !gongfei && !free && L.baseYear >= 1999 && (L.cand.q <= 2 || (L.cand.q === 3 && tuition > 15000));
      L.edu = { level: isCollege ? 'college' : 'bachelor', tier, major: majorObj, wanted: wanted.name, admitNote: res.note || '', gradYear: null, year: 0, tuition, city, cityTier,
        school: schoolName ? { name: schoolName, today: pastSchool && prof ? prof.name : '', rk: prof && prof.rk != null ? prof.rk : null, prov: prof && prof.prov || (located.guess ? located.prov : (L.cfg.cityProv || {})[schoolCity]) || (!schoolName ? L.cand.prov.name : ''), provOf: prof && prof.provOf || '', city: located.guess ? '' : schoolCity, cityGuess: !!located.guess, type: prof && prof.type || '', tags: prof && prof.tags || [], sig: prof && prof.sig || [], teams: prof && prof.teams || {}, campus: prof && prof.campus || '', campusM: prof && prof.campusM || null, by: prof && prof.by != null ? prof.by : null, clubs: prof && prof.clubs || '', nature: prof && prof.nature || '',
          line: pastSchool || !sch ? null : { score: sch.s, rank: sch.r, year: sch.y || 2025, est: !!sch.est } } : null };
      L.flags.loan = loan;
      L.flags.gongfei = gongfei;
      // 提前批录取的：不交学费，专业和学校按那一条走；中外合作办学的学费一年六万上下
      if (early.academy) {
        L.edu.tuition = 0; L.edu.major = early.major; L.flags.loan = false; L.flags.academy = early.academy;
        L.edu.school = Object.assign({}, L.edu.school, { name: early.schoolName, prov: L.cand.prov.name, city: early.city, type: early.type, tags: [] });
      }
      if (early.pick === 'coop') { L.edu.tuition = Math.max(L.edu.tuition, 60000); L.flags.coop = true; }
      if (gongfei) L.flags.lockUntil = L.year + (isCollege ? 3 : 4) + 6;
      L.phase = isCollege ? 'college' : 'bachelor';
      L.focus = 'study';
      L.city = city; L.cityTier = cityTier;
      const fmt = n => n.toLocaleString('zh-CN');
      const lines = [gongfei ? '公费师范生 · ' + majorObj.name + '。学校在' + city + '。'
        : schoolName ? '录取结果：' + schoolName + (prof && prof.sub ? '（' + prof.sub + '）' : '') + ' · ' + majorObj.name + '。学校在' + (prof && prof.prov && prof.prov !== city ? prof.prov + ' · ' : '') + city + (prof && prof.provOf ? '（这是' + prof.provOf + '办的学校）' : '') + '。'
        : '录取结果：' + tierLabel + ' · ' + majorObj.name + '。学校在' + city + '。'];
      // 过去的年份：今天的排名和「985 / 211」这些说法那时还没有，不写
      if (schoolName && prof) {
        const bits = [];
        if (!pastSchool && prof.rk != null) bits.push('软科中国大学排名 第 ' + prof.rk + ' 名');
        if (!pastSchool && prof.tags && prof.tags.length) bits.push(prof.tags.join(' / '));
        if (prof.type) bits.push(prof.type + '类');
        if (pastSchool && schoolName !== prof.name) bits.push('这所学校今天叫' + prof.name);
        if (bits.length) lines.push(bits.join(' · ') + '。');
      }
      if (sch && sch.s) {
        if (isCollege) lines.push((sch.y || 2025) + ' 年投档线：最低 ' + sch.s + ' 分' + (sch.est ? '（估算）' : '') + '。');
        else lines.push((sch.y || 2025) + ' 年投档线：最低 ' + sch.s + ' 分，全省第 ' + fmt(sch.r) + ' 名' + (sch.est ? '（按别的省的录取位次估算）' : '') + '。你 ' + L.cand.score + ' 分，第 ' + fmt(L.cand.rank) + ' 名。');
      }
      lines.push(gongfei ? '在读期间不交学费和住宿费。' : free ? '那时候上大学不交学费，学校每月还发助学金。' : '学费每年约 ' + tuition + ' 元。');
      // 过去的年份：说全国的数，层次是折算的（1995 年才有 211 工程、1998 年才有 985 工程）
      if (W.isPastYear && W.isPastYear(L)) {
        const ys = W.yearStats(L);
        lines.push(L.baseYear + ' 年全国 ' + ys[0] + ' 万人报名高考' + (ys[1] != null ? '，录取 ' + ys[1] + ' 万人' : '') + (schoolName ? '。' : '。学校按层次折算成今天的说法。'));
      }
      // 招牌只写那年已经有的队和社团（W.sigAvailable）
      const sigs = prof && prof.sig ? prof.sig.filter(t => W.sigAvailable(L, t)) : [];
      if (sigs.length) lines.push('这所学校的招牌：' + sigs.map(t => (prof.teams && prof.teams[t]) || (L.cfg.tagDefs[t] || {}).name || t).join('、') + '。');
      else if (!isCollege) lines.push(L.baseYear < 1995 ? '课余可以参加社团，也可以跟着老师做点事。' : '在校期间可以参加社团、竞赛，也可以进课题组。');
      if (prof && prof.by != null && !pastSchool) lines.push('2026 届的保研率约 ' + W.pct1(prof.by) + '。');
      if (prof && prof.clubs) lines.push('学校里还有：' + prof.clubs + '。');
      // 泰晤士、U.S. News 的名次和 ESI 学科（上了榜才写）
      const worldRank = schoolName && !(W.isPastYear && W.isPastYear(L)) ? W.rankLine(L.cfg, pastSchool ? prof.name : schoolName) : '';
      if (worldRank) lines.push('这所学校的世界排名：' + worldRank + '。');
      if (prof && prof.campus) lines.push(prof.campus + '。');
      if (res.note) lines.splice(0, 0, res.note + '。');
      // 提前批录取的：录取结果那一行和学费那一行换成它自己的
      if (early.academy) {
        const ti = lines.findIndex(x => /^学费每年约/.test(x)), ri = lines.findIndex(x => /^录取结果/.test(x));
        if (ti >= 0) lines.splice(ti, 1);
        if (ri >= 0) lines.splice(ri, 1, early.line); else lines.unshift(early.line);
      }
      if (isCollege && ugLine && L.cand.score < ugLine) lines.splice(0, 0, '你没过本科线。');
      if (loan) lines.push('家里拿不出这笔钱，你办了国家助学贷款。');
      // 对结果不满意的，可以不去报到，回去复读一年，第二年再考（和出分后的复读共用最多两次）。
      // 自动抉择下放弃的比例（模型估计，没有「被录取以后不报到」的统计）：掉到专科的 15%，掉到民办本科的 8%，只是被调剂的 4%，其余 1.5%
      const canRepeat = attempts < 2;
      const dropped = W.TIERS.indexOf(res.tier) > W.TIERS.indexOf(res.merited || res.tier);
      const giveUp = res.tier === 'college' ? 0.15 : dropped ? 0.08 : res.adjusted ? 0.04 : 0.015;
      const rp = L.cfg.prob && L.cfg.prob.repeatShare;
      if (canRepeat) lines.push('不满意这个结果，可以不去报到，回去复读一年，明年再考。' + (rp ? '复读的人约占考生的 ' + Math.round(rp * 100) + '%（推算）。' : '') + '多数人能提几十分，也有人原地踏步。');
      const ar = await ctx.ask({
        id: 'admit', kicker: '录取通知书', title: gongfei ? '公费师范生' : (schoolName || tierLabel), meta: (L.baseYear === 1977 ? '1978 年 早春' : L.baseYear + ' 年 8 月'), text: lines,
        options: [{ id: 'ok', label: '收拾行李，去' + city + '报到' }].concat(canRepeat ? [{ id: 'repeat', label: '不去报到，复读一年', hint: (attempts ? '这是最后一次机会了。' : '') + '放弃这份录取，明年再考一次' }] : []),
        w: canRepeat ? { ok: 1 - giveUp, repeat: giveUp } : null
      });
      if (ar === 'repeat') {
        log(L, ctx, '你把' + (gongfei ? '公费师范生' : schoolName || tierLabel) + '的录取通知书放进了抽屉，回学校复读了。', '-', null, L.baseYear === 1977 ? 4 : 8);
        L.tm = -1;
        attempts++; await repeatYear(L, ctx, attempts); continue;
      }
      // 开学以前的那个暑假（7、8 月）真实发生的事：按时间写在录取通知书和去报到之间。1977 年那一级是春天入学的，那时的 7、8 月在高考以前，不写。
      // 以后每个学年结尾的暑假在 school.js 的 schoolYear 末尾写
      if (W.eraEvents && L.baseYear !== 1977) { await W.eraEvents(L, ctx, 7); await W.eraEvents(L, ctx, 8); L.flags.summerEra = L.year; }
      log(L, ctx, '你去' + city + '的' + (gongfei ? '公费师范生' : schoolName || tierLabel) + '读了' + majorObj.name + (gongfei ? '' : (res.note ? '（' + res.note + '）' : '')) + '。', '+', null, L.baseYear === 1977 ? 3 : 9);
      if (L.baseYear === 1977) L.year++;
      return;
    }
  }

  // 当兵两年大概能留下多少钱：津贴、退役金、学费补偿，有标准就按标准算
W.armySavings = function (L) {
    const a = (L.cfg.prob && L.cfg.prob.enlist && L.cfg.prob.enlist.allowance) || {};
    const monthly = [a.private, a.privateFirstClass].filter(v => typeof v === 'number');
    const severance = typeof a.severancePerYear === 'number' ? a.severancePerYear * 2 : 0;
    const tuition = L.flags.loan && typeof a.tuitionCompensationPerYear === 'number' ? a.tuitionCompensationPerYear : 0;
    if (monthly.length) return monthly.reduce((x, y) => x + y, 0) / monthly.length * 24 + severance + tuition;
    return 90000;
  };
  W.armyNote = function (L) {
    const E = (L.cfg.prob && L.cfg.prob.enlist) || {};
    if (E.collegeEnlisted) return '这两年，全国大约有 ' + Math.round(E.collegeEnlisted / 10000) + ' 万大学生士兵入伍。';
    return '';
  };

  // ---------- 暂停片刻 ----------
  const PAUSE_AGES = [23, 30, 40, 50];
  async function maybePause(L, ctx) {
    if (L.flags.noPause) return;
    const isFinal = L.age === L.retireAge - 1;
    const key = isFinal ? 'pauseFinal' : 'pause' + L.age;
    if (L.flags[key] || (!isFinal && PAUSE_AGES.indexOf(L.age) < 0)) return;
    L.flags[key] = true;
    const p = isFinal ? { q: '退休前，对这个人说一句话吧。' } : W.PAUSE[L.age];
    const j = L.job, f = L.family;
    const status = L.phase === 'work'
      ? (j ? (L.year > j.startYear ? '在做' + j.title + '，在' + L.city : '刚换了一份工作') : '还没找到稳定的工作')
      : ({ bachelor: '在读本科', college: '在读专科', master: '在读研', prep: '在备考', civil: '在备考编制', grass: '在基层服务', gap: '待业在家' })[L.phase] || '';
    const fam = f.married ? (f.children ? '结了婚，有 ' + f.children + ' 个孩子。' : '结了婚，还没有孩子。') : (f.partner ? '在和一个叫' + f.partner + '的人谈恋爱。' : '还是一个人。');
    const grads = W.yearGraduates ? W.yearGraduates(L) : L.cfg.graduates;
    const facts = {
      23: grads ? '这一年全国有 ' + Math.round(grads / 10000) + ' 万高校毕业生。' : '',
      // 各省的平均初婚年龄是近几年的数，只在那几年写
      30: L.year >= 2010 ? '你所在的省份，平均初婚年龄大约是 ' + L.cfg.life.firstMarriageAge.toFixed(1) + ' 岁。' : '',
      40: '全国人均预期寿命是 ' + (W.yearExpectancy ? W.yearExpectancy(L) : L.cfg.life.expectancy || '79.3') + ' 岁。',
      50: '再过 ' + Math.max(0, L.retireAge - L.age) + ' 年，你就到退休年龄了。'
    };
    const peers = ctx.peersLine ? ctx.peersLine(L.age) : '';
    const r = await ctx.ask({
      id: 'pause', kicker: '暂停片刻', title: L.cand.name + '，' + W.ageNow(L) + ' 岁', meta: meta(L),
      text: [L.year + ' 年。' + status + '。' + fam, facts[L.age] || ''].concat(peers ? [peers] : []),
      q: p.q,
      note: '愿意的话，写一句话。写下的会留在这段人生的纪录和退休报告里。',
      options: [
        { id: 'write', label: '写下来，继续生活', hint: '把想到的写下来' },
        { id: 'heart', label: '放在心里，继续生活', hint: '不说也行' },
        { id: 'never', label: '以后不再停下', hint: '不再显示这个画面' }
      ]
    });
    if (r === 'never') { L.flags.noPause = true; return; }
    const note = ctx.note ? ctx.note() : '';
    if (note) {
      L.notes = L.notes || [];
      L.notes.push({ age: L.age, year: L.year, q: p.q, text: note });
      log(L, ctx, '你写下：「' + note + '」', '+', null, 7);
    }
  }

  // ---------- 每一年的效果 ----------
  W.phaseYear = function (L, ph, ctx) {
    const cfg = L.cfg, A = W.ASSUME, kx = W.eraLevel ? W.eraLevel(L).inc : 1;
    L.money.income = 0;
    if (ph === 'bachelor' || ph === 'college' || ph === 'master') {
      L.flags.pocket = (L.flags.pocket || 0) + (L.cand.q >= 3 ? 600 : 200);
      if (L.flags.loan) L.money.debt += L.edu.tuition;
      if (L.flags.love && L.family.partner && W.chance(L, 0.12)) { L.family.partner = null; L.flags.love = false; L.st.h -= 8; L.flags.brokeUp = L.year; }
    } else if (ph === 'phd') {
      // 博士期间：助学金加补贴够生活，存不下多少；读书是重心，身体在透支
      L.money.income = 30000 * kx;
      L.money.savings += 12000 * kx; W.ledgerAdd(L, 'otherIn', 12000 * kx);
    } else if (ph === 'army') {
      // 义务兵两年：津贴加退役金大约能留下九万，身体练出来了，书放下了一阵
      L.st.he += 6; L.st.s += 2; L.st.h -= 1; L.st.k -= 1;
      { const as = Math.round(W.armySavings(L) / 2); L.money.savings += as; W.ledgerAdd(L, 'otherIn', as); }
    } else if (ph === 'grass') {
      // 三支一扶、西部计划：每月补贴三千多，扣掉吃住所剩无几；算工龄，也缴社保
      L.st.k += 3; L.st.s += 4; L.st.h += 1; L.st.he -= 0.5;
      L.money.income = 36000 * kx;
      L.pen.years++; L.pen.n++; L.pen.sumIdx += 0.6;
      L.pen.account = L.pen.account * (1 + nz(cfg.ret.accountReturn, A.pension.accountReturn)) + 36000 * 0.08 * kx;
      L.money.savings += 12000 * kx; W.ledgerAdd(L, 'otherIn', 12000 * kx);
    } else if (ph === 'prep' || ph === 'civil') {
      const hard = L.focus === 'prep' || L.focus === 'study';
      L.st.k += hard ? 7 : 3; L.st.he -= hard ? 2 : 1; L.st.h -= hard ? 3 : 1.5; L.st.s -= 0.5;
      { const lv = Math.min(L.money.savings, cfg.living * 12 * 0.6); L.money.savings -= lv; W.ledgerAdd(L, 'living', lv); }
    } else if (ph === 'abroad') {
      L.st.k += 4; L.st.s += 2; L.st.h += 1;
      if (L.flags.abroadLoan) L.money.debt += A.abroadCost;
    } else if (ph === 'gap') {
      // 歇着的这一年：领失业保险金
      const d = W.dole ? W.dole(L) : 0;
      L.money.income = d;
      { const lv = Math.min(L.money.savings + d, A.city[L.cityTier || '二线'].live * 12 * kx); L.money.savings = L.money.savings + d - lv; W.ledgerAdd(L, 'otherIn', d); W.ledgerAdd(L, 'living', lv); }
      L.st.h -= 3;
    } else if (ph === 'work') {
      W.workEconomics(L, ctx);
    }
  };

  function drift(L) {
    const D = W.ASSUME.healthDrift;
    // 健康随年龄往下走：中年以前慢，45 岁以后快（退休时的健康分布按这个校准）
    if (L.age >= 25) L.st.he -= L.age >= D.oldAge ? D.old : L.age >= D.midAge ? D.mid : D.young;
    const base = 50 + (L.st.s - 50) * 0.2 + (L.st.he - 50) * 0.15;
    L.st.h += (base - L.st.h) * 0.12;
    if (L.age >= 35 && L.phase === 'work' && L.focus !== 'learn') L.st.k -= 0.5;
    for (const k of ['k', 'h', 'he', 's']) L.st[k] = clamp(L.st[k], 0, 100);
    L.money.savings = Math.max(0, L.money.savings);
  }

  // 同一条事件五年内不重复，一生最多出现两次
  W.pickEvents = function (L, pool, n) {
    const st = L.ev || (L.ev = { count: {}, last: {} });
    const ok = pool.filter(e => (st.count[e.t] || 0) < 2 && L.year - (st.last[e.t] == null ? -99 : st.last[e.t]) >= 5);
    const use = ok, out = [], picked = [];
    if (!ok.length) return out;
    for (let i = 0; i < n; i++) {
      const c = use.filter(x => picked.indexOf(x) < 0);
      if (!c.length) break;
      const e = W.wpick(L, c, x => x.w == null ? 1 : x.w);
      picked.push(e); st.count[e.t] = (st.count[e.t] || 0) + 1; st.last[e.t] = L.year; out.push(e);
    }
    return out;
  };

  // 一年的开头（7 月到 9 月）：退伍的人回校，刚毕业的人找工作，最后一年的安排，征兵
  async function startOfYear(L, ctx) {
    if (L.flags.careerWaitUntil === L.year) { L.flags.careerWaitUntil = null; L.flags.careerDue = true; }
    if (L.flags.demobilized) { L.flags.demobilized = false; log(L, ctx, '你退伍复学，回到了原来的班级。', '+', null, 9); }
    if (L.flags.gongfeiStart) { L.flags.gongfeiStart = false; log(L, ctx, '按协议，你回到本省的中小学当了老师，有编制，至少要教满 6 年。', '+', null, 8); }
    if (L.flags.careerDue) { L.flags.careerDue = false; await W.offerCareer(L, ctx); return; }
    if (L.phase !== 'bachelor' && L.phase !== 'college') return;
    const total = L.phase === 'bachelor' ? 4 : 3;
    // 最后一年开学（9 月）：决定推免、考研、考公，还是直接找工作
    if (L.edu.year === total - 1) {
      if (!L.flags.planAsked && !L.flags.gongfei) { L.flags.planAsked = true; await W.graduatePlan(L, ctx); }
      return;
    }
    // 大一读完的那个夏天征兵：在校生入伍保留学籍，9 月走，退伍后复学（在校大学生入伍是 2001 年以后才有的事）
    if (L.year >= 2001 && L.edu.year === 1 && L.age <= 22 && !L.flags.armyAsked && W.chance(L, L.cand.gender === 'm' ? 0.35 : 0.15)) {
      L.flags.armyAsked = true;
      const r = await ctx.ask({
        id: 'army', kicker: '重大抉择', title: '征兵开始了', meta: meta(L),
        text: [
          '学校贴出了征兵通知。在校生入伍可以保留学籍，退伍以后回来接着读；专科生退伍后可以免试专升本，考研、考公也有优待。',
          '一去就是两年。' + W.armyNote(L)
        ],
        options: [
          { id: 'yes', label: '报名入伍', hint: '保留学籍，两年后复学' },
          { id: 'no', label: '不去', hint: '接着读书' }
        ]
      });
      if (r === 'yes') {
        L.flags.armyFrom = L.phase; L.phase = 'army'; L.edu.armyLeft = 2;
        log(L, ctx, '体检、政审都过了。你办了保留学籍，去部队了。', '+', null, 9);
      }
    }
  }

  async function endOfYear(L, ctx) {
    const ph = L.phase;
    if (ph === 'bachelor' || ph === 'college') {
      L.edu.year++;
      const total = ph === 'bachelor' ? 4 : 3;
      // 转专业的窗口在一年级学年结束时（2000 年前后各校才陆续放开，统一分配的年代换了专业也没法分配）；强基计划、公费师范生不能转
      if (L.edu.year === 1 && !L.flags.soph && L.year >= 2000 && L.st.k >= 72 && !L.flags.qiangji && !L.flags.gongfei && W.chance(L, 0.35)) {
        L.flags.soph = true; L.flags.askedYear = L.year;
        const card = cardSophomore(L, true);
        card.apply(L, await ctx.ask(card));
      }
      if (L.flags.expandedLife && L.flags.askedYear !== L.year) await W.expandedSchoolChoices(L, ctx);
      // 兼职、恋爱：二年级学年结束时
      if (L.edu.year === 2 && !L.flags.soph2 && W.chance(L, 0.55)) {
        L.flags.soph2 = true; L.flags.askedYear = L.year;
        const card = cardSophomore(L, false);
        card.apply(L, await ctx.ask(card));
      }
      if (W.trajectorySchoolChoices && L.flags.askedYear !== L.year) await W.trajectorySchoolChoices(L, ctx);
      // 重修的课没过：这一年的毕业作废，再读一年
      if (L.flags.delayGrad && L.edu.year >= total) {
        L.flags.delayGrad = false; L.edu.year--;
        log(L, ctx, '因为这门课，你要再读一年才能毕业。', '-', null, 7);
        return;
      }
      if (L.edu.year >= total) { L.edu.gradYear = L.year; await W.afterGraduation(L, ctx); }
      return;
    }
    if (ph === 'army') {
      L.edu.armyLeft--;
      if (L.edu.armyLeft > 0) log(L, ctx, '新兵连三个月，你瘦了十斤，五公里也能跑下来了。', '+', null, 12);
      else {
        log(L, ctx, '第二年你当上了副班长。', '+', null, 3);
        L.flags.veteran = true; L.phase = L.flags.armyFrom || 'bachelor'; L.flags.demobilized = true;
      }
      return;
    }
    if (ph === 'master') {
      L.edu.year++;
      if (L.edu.year === 2 && !L.flags.sbldAsked) { L.flags.sbldAsked = true; await W.sbld(L, ctx); return; }
      if (W.trajectorySchoolChoices && L.flags.askedYear !== L.year) await W.trajectorySchoolChoices(L, ctx);
      // 硕士毕业（去工作、考公、接着读博都算毕业了）：记下毕业的年份，身份纪录的学历才不会一直写着「在读」
      if (L.edu.year >= 3) { L.edu.gradYear = L.year; await W.masterGraduate(L, ctx); }
      return;
    }
    if (ph === 'phd') {
      L.edu.year++;
      const n = L.edu.year, plan = (L.edu.phd && L.edu.phd.years) || 4;
      if (n === 1) log(L, ctx, '这一年开始博士课题，文献读到了眼睛发花。', '', null, 6);
      if (n === 2) log(L, ctx, W.chance(L, 0.6) ? '这一年第一篇投稿被拒了，审稿意见有十四条。' : '这一年你的第一篇论文录用了。', W.chance(L, 0.5) ? '-' : '+', null, 6);
      if (n === 3) log(L, ctx, '这一年你开始帮导师带本科生的毕业论文。', '', null, 6);
      if (W.trajectorySchoolChoices && L.flags.askedYear !== L.year) await W.trajectorySchoolChoices(L, ctx);
      if (n >= plan) {
        // 论文没赶上这一年的答辩，就再读一年
        if (n === plan && W.chance(L, 0.25)) { log(L, ctx, '论文还差一章，导师让你延期一年再答辩。', '-', null, 6); return; }
        L.edu.gradYear = L.year;
        log(L, ctx, '博士毕业了。' + (n > plan ? '延期了一年，答辩还是过了。' : '答辩用了四十分钟，没有一位老师刁难你。'), '+', null, 6);
        W.startCareer(L, ctx);
      }
      return;
    }
    if (ph === 'prep') return W.resolvePrep(L, ctx);
    if (ph === 'civil') return W.resolveCivil(L, ctx);
    if (ph === 'grass') {
      L.edu.grassYear = (L.edu.grassYear || 0) + 1;
      log(L, ctx, L.edu.grassYear === 1 ? '你在乡镇写材料、下村子，周末常常回不了城。' : '服务期快满了。上面说，期满的人考公有定向岗位。');
      if (L.edu.grassYear >= 2) {
        const r = await ctx.ask({
          id: 'grassEnd', kicker: '重大抉择', title: '服务期满了', meta: meta(L),
          text: ['两年到了。可以接着考公，有面向服务基层项目人员的定向岗位；也可以直接找工作。', '你今年 ' + W.ageNow(L) + ' 岁。'],
          options: [
            { id: 'civil', label: '考公（定向岗位）', hint: '机会比平时大得多' },
            { id: 'work', label: '找工作', hint: '带着两年的基层经历' }
          ]
        });
        if (r === 'civil') { L.flags.grass = true; L.flags.civilAttempts = 1; L.phase = 'civil'; return; }
        L.flags.grass = false; L.phase = 'work';
        return W.startCareer(L, ctx);
      }
      return;
    }
    if (ph === 'abroad') {
      L.edu.year++;
      if (W.trajectorySchoolChoices && L.flags.askedYear !== L.year) await W.trajectorySchoolChoices(L, ctx);
      if (L.edu.year >= (L.flags.abroadUg ? 4 : 2)) {
        if (L.flags.abroadUg) { L.edu.gradYear = L.year; L.edu.tier = upTier('public'); log(L, ctx, '你从国外的学校本科毕业，回国了。', '+', null, 6); }
        else { L.edu.level = 'master'; L.edu.gradYear = L.year; L.edu.tier = upTier(L.edu.tier); L.edu.masterFrom = '海外'; log(L, ctx, '你从国外的学校硕士毕业，回国了。', '+', null, 6); }
        W.startCareer(L, ctx);
      }
      return;
    }
    if (ph === 'gap') {
      L.phase = 'work';
      if (!L.job) W.startCareer(L, ctx);
      else {
        if (L.flags.afterRest) { L.flags.afterRest = false; L.job.salary = Math.round(L.job.salary * 0.9); L.job.level = 0; L.job.title = L.job.jobs[0]; }
        log(L, ctx, '你歇了一年，重新开始找活干。');
      }
      return;
    }
    if (ph === 'work') return W.workDecisions(L, ctx);
  }
  W.endOfYear = endOfYear;

  function upTier(t) { const i = W.TIERS.indexOf(t); return W.TIERS[Math.max(0, i - 1)]; }
  W.upTier = upTier;

  function cardSophomore(L, allowTransfer) {
    if (allowTransfer && L.st.k >= 72 && W.chance(L, 0.6)) {
      return {
        id: 'transfer', kicker: '抉择', title: '转专业的窗口开了', meta: meta(L), text: ['你的绩点排在前面，可以申请转到别的专业。'],
        options: [{ id: 'yes', label: '转', hint: '换一个专业，从头学起' }, { id: 'no', label: '不转', hint: '把现在的事做好' }],
        apply(L, r) { if (r === 'yes') { const alt = W.pick(L, W.majorsFor(L.cand.track).filter(m => m.name !== L.edu.major.name)); if (L.edu.level === 'bachelor' && !L.flags.gongfei) L.edu.major = alt; L.st.k -= 3; log(L, null, '你转到了' + (alt ? alt.name : '别的专业') + '。', '+', null, 7); } }
      };
    }
    if (L.cand.q <= 2) {
      return {
        id: 'parttime', kicker: '抉择', title: '要不要做兼职', meta: meta(L), text: ['家里的钱只够学费和吃饭。同学在说一份家教的活。'],
        options: [{ id: 'yes', label: '做', hint: '每个月多几百块，少一些读书的时间' }, { id: 'no', label: '先不做', hint: '把时间留给课业' }],
        apply(L, r) { if (r === 'yes') { L.money.savings += 6000; L.st.k -= 2; L.flags.exp = (L.flags.exp || 0) + 1; log(L, null, '你开始做家教，周末排得满满的。', '', null, 7); } }
      };
    }
    return {
      id: 'love', kicker: '抉择', title: '恋爱来了', meta: meta(L), text: ['你和一个人越走越近。'],
      options: [{ id: 'yes', label: '在一起', hint: '人际关系↑ 幸福↑' }, { id: 'no', label: '先不想', hint: '把心思放在别的事上' }],
      apply(L, r) { if (r === 'yes') { W.makePartner(L); L.st.h += 8; L.st.s += 4; log(L, null, '你恋爱了。', '+', null, 7); } }
    };
  }
})(window.D750);

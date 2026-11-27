window.D750 = window.D750 || {};
(function (W) {
  const nz = W.nz, clamp = W.clamp, pct1 = W.pct1;
  const log = W.log;
  const meta = L => W.ageNow(L) + '岁 · ' + W.yearNow(L) + '年';

  W.startPhd = function (L, years, via) {
    L.edu.level = 'phd'; L.edu.year = 0; L.edu.gradYear = null; L.edu.tuition = 0;
    L.edu.phd = { years, via };
    L.flags.loan = false; L.phase = 'phd'; L.focus = 'research';
  };
  // 跨考：读研换一个方向。热门方向和权重是模型估计（新东方等机构的整理）；临床医学只招临床医学的本科生
  W.CROSS_HOT = { law: 5, teach: 5, media: 4, biz: 4, econ: 3, lang: 3, cs: 2 };
  W.CROSS_FACTOR = 0.9;
  W.crossName = L => { const m = W.MAJORS.find(x => x.id === L.flags.crossTo); return m ? m.name : ''; };
  W.crossTargets = function (L, n) {
    const own = L.edu.major && L.edu.major.id;
    const pool = W.MAJORS.filter(m => m.id !== own && (own === 'med' || m.id !== 'med'));
    const out = [];
    while (out.length < Math.min(n, pool.length)) out.push(W.wpick(L, pool.filter(x => out.indexOf(x) < 0), x => W.CROSS_HOT[x.id] || 1));
    return out;
  };
  W.crossPlan = async function (L, ctx) {
    const own = L.edu.major, targets = W.crossTargets(L, 3);
    if (!own || !targets.length) return;
    const cm = L.cfg.prob.crossMajor || {};
    const share = cm.byMajor && cm.byMajor[own.id] != null ? cm.byMajor[own.id] : cm.shareOfPostgrad != null ? cm.shareOfPostgrad : 0.26;
    const tot = targets.reduce((a, m) => a + (W.CROSS_HOT[m.id] || 1), 0), w = { stay: 1 - share };
    for (const m of targets) w[m.id] = share * (W.CROSS_HOT[m.id] || 1) / tot;
    const r = await ctx.ask({
      id: 'cross', kicker: '抉择', title: '考本专业，还是跨考', meta: meta(L),
      text: ['你的本科专业是' + own.name + '。考研可以考本专业，也可以跨考别的方向：专业课要从头学，热门的方向报的人多。' + (own.id === 'med' ? '' : '临床医学只招临床医学的本科生，跨不进去。'),
        cm.shareOfPostgrad != null ? '麦可思的统计：2020 届读研的本科生里 ' + Math.round(cm.shareOfPostgrad * 100) + '% 跨了专业，近五年都在 26%～28%；管理学、经济学毕业的跨得最多，医学最少。' : ''],
      options: [{ id: 'stay', label: '考本专业', hint: own.name + ' · 专业课有底子' }].concat(targets.map(m => ({ id: m.id, label: '跨考' + m.name, hint: (W.CROSS_HOT[m.id] ? '跨考的热门方向 · ' : '') + String(m.desc || '').split('。')[0] + '。' }))),
      w
    });
    if (targets.some(m => m.id === r)) L.flags.crossTo = r;
  };
  W.startMaster = function (L) {
    const m = L.flags.crossTo ? W.MAJORS.find(x => x.id === L.flags.crossTo) : null;
    if (m) { L.edu.majorFrom = L.edu.major ? L.edu.major.name : ''; L.edu.major = m; }
    L.edu.level = 'master'; L.edu.year = 0; L.edu.gradYear = null; L.edu.tuition = L.cfg.tuition.master;
    L.flags.loan = L.cand.q <= 2; L.phase = 'master'; L.focus = 'research';
  };

  // hard：备考这一年是否把重心放在了备考或课业上
  W.masterProb = function (L, hard) {
    const tierMult = { top2: 1.6, '985': 1.55, '211': 1.3, public: 1.0, private: 0.8, college: 0.6 }[L.edu.tier] || 1;
    const prepBonus = 0.15 * Math.min(3, L.flags.prepYears || 0);
    const vet = L.flags.veteran ? 1.15 : 1;
    return clamp(nz(L.cfg.postgradRate, 0.32) * tierMult * (1 + prepBonus) * (hard ? 1.25 : 0.9) * vet * (0.7 + L.st.k / 100 * 0.6), 0.03, 0.9);
  };
  // 国考录取比 × 3（国考 + 省考 + 事业编，模型假设）；退役大学生士兵有定向招录，基层项目期满有定向岗位
  W.civilProb = function (L) {
    // 出借银行卡被处理过的，政审过不了
    if (L.flags.helpCrime) return 0.01;
    const tierMult = { top2: 1.5, '985': 1.4, '211': 1.25, public: 1.0, private: 0.8, college: 0.6 }[L.edu.tier] || 1;
    const majorMult = L.edu.major && L.edu.major.civil ? L.edu.major.civil : 1;
    const vet = L.flags.veteran ? 1.5 : 1, grass = L.flags.grass ? 2.5 : 1;
    // 基准：国考、省考各自「录用 ÷ 报名」之和；有真实数据就不用「国考 × 3」的估计
    const C = (L.cfg.prob && L.cfg.prob.civil) || {};
    const yrs = C.national && C.national.byYear ? Object.keys(C.national.byYear).filter(y => C.national.byYear[y] && C.national.byYear[y].applicants && C.national.byYear[y].hired).sort() : [];
    const parts = [];
    if (yrs.length) { const y = C.national.byYear[yrs[yrs.length - 1]]; parts.push(y.hired / y.applicants); }
    if (C.provincial && C.provincial.applicants && C.provincial.hired) parts.push(C.provincial.hired / C.provincial.applicants);
    const base = parts.length ? clamp(parts.reduce((a, b) => a + b, 0), 0.002, 0.3) : nz(L.cfg.civilRate, 0.0103) * 3;
    return clamp(base * tierMult * majorMult * vet * grass * (0.8 + L.st.k / 100 * 0.5), 0.004, 0.35);
  };
  W.teacherProb = function (L) {
    const tierMult = { top2: 1.5, '985': 1.4, '211': 1.25, public: 1.0, private: 0.8, college: 0.5 }[L.edu.tier] || 1;
    const T = (L.cfg.prob && L.cfg.prob.teacher) || {};
    const base = (T.recruited && T.certApplicants) ? clamp(T.recruited / T.certApplicants, 0.005, 0.2) : 0.06;
    return clamp(base * tierMult * (0.8 + L.st.k / 100 * 0.5) * (L.flags.veteran ? 1.2 : 1), 0.005, 0.3);
  };

  // 推免成功的概率：有分层次的统计就用，否则用全国推免占比按学校层次放大
  W.tuimianProb = function (L) {
    const P = (L.cfg.prob) || {};
    const tierKey = Object.keys(P.tuimianByTier || {}).find(k => /双一流|一流/.test(k));
    const tierShare = tierKey ? P.tuimianByTier[tierKey].share : null;
    const mult = { top2: 2.5, '985': 2.0, '211': 1.3 }[L.edu.tier] || 1;
    const by = W.schoolBaoyan ? W.schoolBaoyan(L) : null;
    if (by != null) {
      // 绩点折算成在班里排前多少：能排进保研名额以内才有机会
      const top = 1.1 - 1.25 * L.st.k / 100;
      return clamp((by - top) / 0.12 + 0.5, 0.04, 0.95);
    }
    const p = tierShare != null ? tierShare * ({ top2: 1.2, '985': 1.0, '211': 0.7 }[L.edu.tier] || 1) : (P.tuimianShare != null ? P.tuimianShare * mult : 0.65);
    return clamp(p, 0.1, 0.9);
  };
  // 最后一年开学时（9 月）决定怎么安排。统一分配的年代（1993 年及以前）毕业由国家分配；
  // 公务员考试 1994 年才有，统招专升本 2000 年前后才有，西部计划和三支一扶 2003、2006 年才有
  function planCard(L) {
    const bachelor = L.edu.level === 'bachelor', opts = [], y = L.year, assigned = W.isAssigned(L);
    const limit = W.civilAgeLimit(L), canCivil = L.age <= limit;
    let fact = null;
    try { fact = W.FACTS.graduates(L.cfg, y); } catch (e) { fact = null; }
    const by = L.year >= 1985 && W.schoolBaoyan ? W.schoolBaoyan(L) : null;
    if (bachelor && by != null && by >= 0.25 && L.st.k >= 80 && y >= 2000) opts.push({ id: 'zhibo', label: '直博（推免直接读博，五年）', hint: '9 月定名额，一般不超过学校博士招生计划的 10%' });
    if (bachelor && by != null && by >= 0.08 && L.st.k >= 72) opts.push({ id: 'tuimian', label: '争取推免（保研）', hint: '9 月定名额，不用统考。你的绩点排得比较靠前' });
    if (bachelor) opts.push({ id: 'master', label: '考研', hint: '12 月初试，明年春天出结果。上岸机会约 ' + pct1(W.masterProb(L, true) * 1.1) + '（按学校层次和这几年的准备估）' });
    else if (y >= 2000) opts.push({ id: 'upgrade', label: '专升本', hint: L.flags.veteran ? '退役大学生士兵可以免试专升本' : '明年春天考试，再读两年拿本科文凭' });
    if (bachelor && L.age <= 26 && y >= 2005) opts.push({ id: 'grass', label: '去基层项目（三支一扶 · 西部计划）', hint: '毕业后服务两年，期满后考公有定向岗位' });
    const teach = L.edu.major && L.edu.major.id === 'teach';
    if (teach && canCivil && y >= 1998) opts.push({ id: 'teacher', label: '考教师编', hint: '明年春天考试。上岸机会约 ' + pct1(W.teacherProb(L)) });
    // 选调生：面向应届毕业生里的党员（学校多是双一流和省属重点），先到基层锻炼
    const dual = L.edu.school && L.edu.school.tags && L.edu.school.tags.indexOf('双一流') >= 0;
    if (bachelor && y >= 2008 && L.flags.party && (['top2', '985', '211'].indexOf(L.edu.tier) >= 0 || dual)) opts.push({ id: 'xuandiao', label: '报选调生', hint: '党政机关定向招应届生，先到基层锻炼两年' });
    // 特岗教师（2006 年起）：中西部农村义务教育学校招教师，三年服务期满入编
    if (bachelor && y >= 2006) opts.push({ id: 'tegang', label: '报特岗教师', hint: '去中西部农村学校教三年，期满入编' });
    if (y >= 1994) opts.push({ id: 'civil', label: '考公务员', hint: canCivil ? '11 月国考，明年春天省考。每年的机会大约 ' + pct1(W.civilProb(L)) : '过了 ' + limit + ' 岁，不能报考了', disabled: !canCivil });
    if (bachelor && L.cand.q >= 4 && y >= 1985) opts.push({ id: 'abroad', label: '出国读研', hint: '两年大约要 ' + W.wan(W.ASSUME.abroadCost * 2) + '，家里出得起' });
    opts.push({ id: 'job', label: assigned ? '等国家分配' : '不特别准备，毕业就找工作', hint: assigned ? '把分配志愿表填好' : '该实习实习，明年春招投简历' });
    if (opts.length < 2) return null;
    return {
      id: 'graduate', kicker: '重大抉择', title: '最后一年，怎么安排', meta: meta(L),
      text: [assigned ? '9 月开学，你进入了最后一年。毕业的时候，国家统一给毕业生分配工作。' : '9 月开学，你进入了最后一年。推免 9 月定名额，考研 12 月初试，国考 11 月笔试，春招在明年三四月。', fact ? fact.text : ''],
      options: opts
    };
  }
  W.graduatePlan = async function (L, ctx) {
    const card = planCard(L);
    if (!card) return;
    // 提前批录取的公安院校、军校、免费医学生：最后一年怎么走是定好的
    if (L.flags.academy === 'police') { L.flags.plan = 'police'; log(L, ctx, '最后一年，你开始准备公安联考。', '', null, 9); return; }
    if (L.flags.academy === 'military') { L.flags.plan = 'officer'; log(L, ctx, '最后一年，你完成了学员的最后一轮考核。', '', null, 9); return; }
    if (L.flags.academy === 'med') { L.flags.plan = 'ruraldoc'; log(L, ctx, '最后一年，你在县医院实习。毕业以后按协议回老家的乡镇卫生院。', '', null, 9); return; }
    let r = await ctx.ask(card);
    if (r === 'zhibo') {
      if (W.chance(L, W.tuimianProb(L) * 0.5)) {
        L.st.h += 10;
        log(L, ctx, '你拿到了直博名额。五年以后，你会是一名博士。', '+', null, 9);
        L.flags.plan = 'zhibo';
        return;
      }
      log(L, ctx, '没有拿到直博名额，你转去争取推免。', '-', null, 9);
      r = 'tuimian';
    }
    let said = false;
    if (r === 'tuimian') {
      if (W.chance(L, W.tuimianProb(L))) {
        L.st.h += 10;
        log(L, ctx, '你拿到了推免名额，不用参加统考了。', '+', null, 9);
        L.flags.plan = 'tuimian';
        return;
      }
      L.flags.tuimianFailed = true;
      log(L, ctx, '差了一点，没拿到推免名额。开学不久你报了名，准备考研。', '-', null, 9);
      r = 'master'; said = true;
    }
    L.flags.plan = r;
    // 考研的人：考本专业，还是跨考别的方向
    if (r === 'master') await W.crossPlan(L, ctx);
    if (r === 'master' && L.flags.crossTo) {
      log(L, ctx, said ? '你决定跨考' + W.crossName(L) + '，专业课从零开始啃。' : '开学不久，你报了名，开始复习。你决定跨考' + W.crossName(L) + '，专业课从零开始啃。', '', null, 9);
      said = true;
    }
    const note = { master: '开学不久，你报了名，开始考研复习。', upgrade: '开学不久，你报了专升本考试。', civil: '开学不久，你报了国考，开始刷行测。', teacher: '开学不久，你报了教师编制的考试。', grass: '开学不久，你报了基层项目。', abroad: '开学不久，你开始准备语言考试和申请材料。', xuandiao: '开学不久，你报了选调生。', tegang: '开学不久，你报了特岗教师。', job: W.isAssigned(L) ? '你决定等毕业分配。' : '你决定毕业就找工作。' }[r];
    if (note && !said) log(L, ctx, note, '', null, 9);
  };

  // 毕业分流：春天先出考试结果，6 月毕业，然后各走各的路
  W.afterGraduation = async function (L, ctx) {
    const bachelor = L.edu.level === 'bachelor';
    // 散伙饭、毕业照在毕业以前（专科没有学士帽）
    const FAREWELL = ['散伙饭上，平时最沉默的那个室友哭得最凶。', '毕业照拍了一上午，学士帽扔上天，落下来砸在了你头上。', '毕业晚会上，辅导员把所有人的名字念了一遍。', '你把宿舍里的东西打成了两个编织袋，扛着去了车站。'];
    const graduate = () => {
      if (!L.flags.farewell) { L.flags.farewell = true; log(L, ctx, W.pick(L, FAREWELL.filter(t => bachelor || !/学士帽/.test(t))), '', null, 6); }
      log(L, ctx, bachelor ? '你本科毕业了。' : '你专科毕业了。', '+', null, 6);
    };
    const plan = L.flags.plan || 'job';
    const hard = L.focus === 'prep' || L.focus === 'study';
    // 公安院校公安专业的应届毕业生：毕业前参加公安联考，入警率九成以上；没过的和别的毕业生一样找工作
    if (plan === 'police') {
      if (W.chance(L, 0.92)) { graduate(); L.st.h += 6; log(L, ctx, '公安联考过了。授衔那天，你成了一名人民警察。', '+', null, 7); W.giveUniformJob(L, 'police'); L.phase = 'work'; return; }
      log(L, ctx, '公安联考差了几分，没能入警。', '-', null, 5); L.st.h -= 5;
    }
    // 军校学员：毕业授衔，至少服役八年
    if (plan === 'officer') { graduate(); L.st.h += 6; log(L, ctx, '授衔了。你成了一名军官，至少要服役八年。', '+', null, 7); W.giveUniformJob(L, 'officer'); L.phase = 'work'; return; }
    // 免费医学生：按协议回老家的乡镇卫生院，至少六年
    if (plan === 'ruraldoc') { graduate(); log(L, ctx, '你按协议回了老家的乡镇卫生院。', '', null, 8); W.giveUniformJob(L, 'ruraldoc'); L.phase = 'work'; return; }
    if (plan === 'xuandiao') {
      if (W.chance(L, 0.35)) { graduate(); L.st.h += 6; log(L, ctx, '选调生公示的名单里有你。报到以后先下到乡镇锻炼两年。', '+', null, 5); W.giveUniformJob(L, 'xuandiao'); L.phase = 'work'; return; }
      log(L, ctx, '选调生没被录用。', '-', null, 5);
    }
    if (plan === 'tegang') {
      if (W.chance(L, 0.45)) { graduate(); log(L, ctx, '你被聘为特岗教师，九月去乡镇中学报到。', '+', null, 7); W.giveUniformJob(L, 'tegang'); L.phase = 'work'; return; }
      log(L, ctx, '特岗教师没被录用。', '-', null, 6);
    }
    if (plan === 'master') {
      if (W.chance(L, W.masterProb(L, hard) * (L.flags.crossTo ? W.CROSS_FACTOR : 1))) { L.st.h += 10; log(L, ctx, L.flags.crossTo ? '跨考' + W.crossName(L) + '的成绩出来了：你考上了。' : '成绩出来了：你考上了。', '+', null, 3); graduate(); W.startMaster(L); return; }
      L.st.h -= 8;
      log(L, ctx, '成绩出来了：差一点。', '-', null, 3);
      const r = await ctx.ask({
        id: 'second', kicker: '重大抉择', title: '二战，还是先找工作', meta: meta(L),
        text: ['成绩出来了，差一点。身边有人签了三方，有人已经在图书馆占了座。'],
        options: [{ id: 'again', label: '二战', hint: '再准备一年，明年再考' }, { id: 'work', label: '先找工作', hint: '先挣到钱再说' }]
      });
      graduate();
      if (r === 'again') { L.flags.prepAttempts = 2; L.phase = 'prep'; return; }
      W.startCareer(L, ctx);
      return;
    }
    if (plan === 'upgrade') {
      const p = L.flags.veteran ? 0.95 : clamp(0.157 * (hard ? 1.7 : 1.0), 0.05, 0.6);
      if (W.chance(L, p)) {
        log(L, ctx, L.flags.veteran ? '凭着退役大学生士兵的政策，你免试升了本科。' : '专升本考上了。', '+', null, 4);
        graduate();
        L.edu.level = 'bachelor'; L.edu.tier = 'public'; L.edu.year = 2; L.edu.gradYear = null; L.flags.loan = L.cand.q <= 2; L.flags.zsb = true; L.flags.plan = null; L.flags.planAsked = false;
        L.phase = 'bachelor';
        return;
      }
      log(L, ctx, '专升本没考上。', '-', null, 4);
      graduate();
      W.startCareer(L, ctx);
      return;
    }
    if (plan === 'teacher') {
      if (W.chance(L, W.teacherProb(L))) {
        log(L, ctx, '你考上了教师编。', '+', null, 5);
        graduate();
        W.givePublicJob(L, 'teacher'); L.phase = 'work';
        return;
      }
      log(L, ctx, '教师编没考上。', '-', null, 5);
      const r = await ctx.ask({
        id: 'civilAgain', kicker: '重大抉择', title: '再考一年，还是先找工作', meta: meta(L),
        text: ['教师编没考上。可以全职再考一年，也可以先找一份工作，在职再考。'],
        options: [{ id: 'again', label: '全职再考一年', hint: '明年教师编、事业单位都再试一次' }, { id: 'work', label: '先找工作', hint: '边工作边考' }]
      });
      graduate();
      if (r === 'again') { L.flags.teacherExam = true; L.flags.civilAttempts = 1; L.phase = 'civil'; return; }
      W.startCareer(L, ctx);
      return;
    }
    if (plan === 'civil') {
      if (W.chance(L, W.civilProb(L))) {
        log(L, ctx, '你考上了。', '+', null, 5); L.st.h += 10; L.family.civilYear = L.year;
        graduate();
        W.givePublicJob(L, 'civil'); L.phase = 'work';
        return;
      }
      log(L, ctx, '成绩出来了：笔试差了几分，没进面。', '-', null, 4); L.st.h -= 5;
      const r = await ctx.ask({
        id: 'civilAgain', kicker: '重大抉择', title: '再考一年，还是先找工作', meta: meta(L),
        text: ['差一点。同龄人有的已经签了三方。'],
        options: [{ id: 'again', label: '全职再考一年', hint: '明年国考、省考都再试一次' }, { id: 'work', label: '先找工作', hint: '在职也可以再考' }]
      });
      graduate();
      if (r === 'again') { L.phase = 'civil'; L.flags.civilAttempts = 1; return; }
      W.startCareer(L, ctx);
      return;
    }
    graduate();
    if (L.flags.gongfei) { W.givePublicJob(L, 'teacher'); L.phase = 'work'; L.flags.gongfeiStart = true; return; }
    if (plan === 'zhibo') { W.startPhd(L, 5, '直博'); return; }
    if (plan === 'tuimian') { W.startMaster(L); return; }
    if (plan === 'grass') { L.phase = 'grass'; L.edu.grassYear = 0; return; }
    if (plan === 'abroad') { L.phase = 'abroad'; L.edu.year = 0; L.flags.abroadUg = false; L.flags.abroadLoan = L.cand.q < 5; return; }
    W.startCareer(L, ctx);
  };

  // 硕士第二年：导师问要不要硕博连读
  W.sbld = async function (L, ctx) {
    const tierMult = { top2: 1.3, '985': 1.3, '211': 1.15 }[L.edu.tier] || 1;
    const r = await ctx.ask({
      id: 'sbld', kicker: '重大抉择', title: '导师问你要不要硕博连读', meta: meta(L),
      text: ['连读的话，硕士读两年后直接进入博士阶段，前后一共五年，不用再参加申请考核。', '不连读，一年后硕士毕业去找工作，也来得及。'],
      options: [
        { id: 'yes', label: '愿意连读', hint: '一共五年；能不能通过看学校和你的论文' },
        { id: 'no', label: '不连读', hint: '硕士毕业就走' }
      ]
    });
    if (r !== 'yes') { log(L, ctx, '你想了想，还是决定硕士毕业就走。', '', null, 6); return; }
    if (W.chance(L, 0.65 * tierMult * (0.8 + L.st.k / 100 * 0.4))) {
      L.st.h += 8;
      log(L, ctx, '硕博连读的申请通过了。', '+', null, 6);
      W.startPhd(L, 3, '硕博连读');
    } else {
      L.st.h -= 5;
      log(L, ctx, '硕博连读没通过，你接着把硕士读完。', '-', null, 6);
    }
  };
  // 硕士毕业：就业、读博（申请考核，四年）、考公
  W.masterGraduate = async function (L, ctx) {
    const tierMult = { top2: 1.3, '985': 1.3, '211': 1.15 }[L.edu.tier] || 1;
    const pPhd = clamp(0.4 * tierMult * (0.8 + L.st.k / 100 * 0.4), 0.05, 0.9);
    const limit = W.civilAgeLimit(L), canCivil = L.age <= limit, recent = L.year >= 2020;
    const r = await ctx.ask({
      id: 'masterGrad', kicker: '重大抉择', title: '硕士毕业了，接下来', meta: meta(L),
      // 博士招生和去向的数是近几年的；考公务员是 1994 年以后才有的选项
      text: [recent ? '去年全国招收博士生 20.16 万人，毕业 11.29 万人；进高校和科研院所的约占四成，进企业研发的超过一半。' : ''].filter(Boolean),
      options: [
        { id: 'work', label: '就业', hint: '硕士的起薪比本科高出一截' },
        { id: 'phd', label: recent ? '读博（申请考核，四年）' : '读博（四年）', hint: (recent ? '申上的机会约 ' : '考上的机会约 ') + pct1(pPhd) + '；毕业时 ' + (L.age + 4) + ' 岁' },
        ...(L.year >= 1994 ? [{ id: 'civil', label: '考公务员', hint: canCivil ? '硕士、博士可以报到 40 岁' : '过了报考年龄', disabled: !canCivil }] : [])
      ]
    });
    // 申请考核的结果在春天就知道了，毕业在 6 月
    if (r === 'phd') {
      if (W.chance(L, pPhd)) { L.st.h += 8; log(L, ctx, recent ? '申请考核通过了。' : '考博通过了。', '+', null, 4); log(L, ctx, '你硕士毕业了。', '+', null, 6); W.startPhd(L, 4, '申请考核'); return; }
      L.st.h -= 6;
      log(L, ctx, recent ? '没有申上博。' : '没有考上博。', '-', null, 4);
    }
    log(L, ctx, '你硕士毕业了。', '+', null, 6);
    if (r === 'civil') { L.phase = 'civil'; L.flags.teacherExam = false; L.flags.civilAttempts = 1; return; }
    W.startCareer(L, ctx);
  };
  async function resolvePrep(L, ctx) {
    const up = L.flags.upgrade;
    const hard = L.focus === 'prep' || L.focus === 'study';
    const p = up ? (L.flags.veteran ? 0.95 : clamp(0.157 * (hard ? 1.7 : 1.0), 0.05, 0.6)) : W.masterProb(L, hard) * (L.flags.crossTo ? W.CROSS_FACTOR : 1);
    if (W.chance(L, p)) {
      L.st.h += 8;
      if (up) {
        log(L, ctx, L.flags.veteran ? '凭着退役大学生士兵的政策，你免试升了本科。' : '专升本考上了。', '+', null, 4);
        L.edu.level = 'bachelor'; L.edu.tier = 'public'; L.edu.year = 2; L.edu.gradYear = null; L.flags.loan = L.cand.q <= 2; L.flags.zsb = true; L.flags.plan = null; L.flags.planAsked = false;
        L.phase = 'bachelor';
        return;
      }
      log(L, ctx, L.flags.crossTo ? '跨考' + W.crossName(L) + '，第二年上岸了。' : '考研上岸了。', '+', null, 4);
      W.startMaster(L);
      return;
    }
    L.st.h -= 8;
    log(L, ctx, up ? '专升本没考上。' : '成绩出来了，没有过线。', '-', null, 3);
    if (up) { L.phase = 'work'; return W.startCareer(L, ctx); }
    if ((L.flags.prepAttempts || 1) < 2) {
      const r = await ctx.ask({
        id: 'second', kicker: '重大抉择', title: '二战，还是先找工作', meta: meta(L), text: ['身边有人签了三方，有人已经在图书馆占了座。'],
        options: [{ id: 'again', label: '再考一年', hint: '再来一次，机会和今年差不多' }, { id: 'work', label: '先找工作', hint: '先挣到钱再说' }]
      });
      if (r === 'again') { L.flags.prepAttempts = 2; return; }
    }
    L.phase = 'work';
    return W.startCareer(L, ctx);
  }
  W.resolvePrep = resolvePrep;

  async function resolveCivil(L, ctx) {
    const n = L.flags.civilAttempts || 1, teacher = !!L.flags.teacherExam;
    if (W.chance(L, teacher ? W.teacherProb(L) : W.civilProb(L))) {
      log(L, ctx, teacher ? '你考上了教师编。' : (L.flags.grass ? '你考上了定向招录的岗位。' : '考上了。'), '+', null, 5);
      L.st.h += 10; L.family.civilYear = L.year;
      W.givePublicJob(L, teacher ? 'teacher' : 'civil'); L.phase = 'work';
      L.flags.teacherExam = false; L.flags.grass = false;
      return;
    }
    log(L, ctx, n === 1 ? '笔试差了几分，没进面。' : '又差了几分。', '-', null, 4); L.st.h -= 3;
    // 公务员、事业编、教师编都卡在 35 岁（硕士、博士 40 岁）；到线就不能再报了
    if (L.age + 1 > W.civilAgeLimit(L)) {
      log(L, ctx, '过了报考年龄，这条路走不通了。', '-', null, 5);
      L.flags.teacherExam = false; L.flags.grass = false; L.phase = 'work';
      return W.startCareer(L, ctx);
    }
    const maxAttempts = teacher || L.flags.civilFromWork || L.flags.grass ? 2 : 3;
    if (n < 2) { L.flags.civilAttempts = n + 1; return; }
    if (n < maxAttempts) {
      const r = await ctx.ask({
        id: 'third', kicker: '重大抉择', title: '三战，还是先找工作', meta: meta(L), text: ['已经考了两年。同龄人有的已经工作快三年了。'],
        options: [{ id: 'again', label: '再考一年', hint: '机会和前两年差不多' }, { id: 'work', label: '先找工作', hint: '先上岸再说别的' }]
      });
      if (r === 'again') { L.flags.civilAttempts = n + 1; return; }
    }
    L.flags.teacherExam = false; L.flags.grass = false; L.phase = 'work';
    return W.startCareer(L, ctx);
  }
  W.resolveCivil = resolveCivil;
})(window.D750);

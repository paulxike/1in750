window.D750 = window.D750 || {};
(function (W) {
  const nz = W.nz, clamp = W.clamp;
  const meta = L => W.ageNow(L) + '岁 · ' + W.yearNow(L) + '年';
  const log = W.log;

  // 新人生才开启的扩展抉择；旧存档没有这个标记，会跳过，重放时不会多出卡片。
  W.expandedSchoolChoices = async function (L, ctx) {
    if (!L.flags.expandedLife || L.flags.askedYear === L.year) return false;
    const k = W.eraLevel ? W.eraLevel(L).inc : 1;
    if (L.edu.year === 2 && !L.flags.minorAsked) {
      L.flags.minorAsked = true; L.flags.askedYear = L.year;
      const r = await ctx.ask({
        id: 'minor', kicker: '大学抉择', title: '要不要再修一个学位', meta: meta(L),
        text: ['系里开了双学位和辅修班。多读一门课，意味着周末和晚上也要搭进去。'],
        options: [
          { id: 'double', label: '修双学位', hint: '知识↑ 开销↑ 休息时间少' },
          { id: 'audit', label: '只旁听', hint: '不加学分，但能多学一点' },
          { id: 'no', label: '不折腾', hint: '把本专业读好' }
        ],
        w: { double: 0.3, audit: 0.35, no: 0.35 }
      });
      if (r === 'double') { L.st.k += 5; L.st.he -= 2; const c = Math.min(L.money.savings, 6000 * k); L.money.savings -= c; W.ledgerAdd(L, 'study', c); L.flags.minor = 'double'; log(L, ctx, '你报了双学位，课表一下子排满了。', '', null, 7); }
      else if (r === 'audit') { L.st.k += 2; L.flags.minor = 'audit'; log(L, ctx, '你去旁听了另一门专业的课，没有考试压力，倒也没落下。', '', null, 7); }
      return true;
    }
    if (L.edu.year === 3 && !L.flags.exchangeAsked) {
      L.flags.exchangeAsked = true; L.flags.askedYear = L.year;
      const r = await ctx.ask({
        id: 'exchange', kicker: '大学抉择', title: '学校有一个交流名额', meta: meta(L),
        text: ['可以去外地高校交换一学期，也可以参加线上的国际课程。自费的话，学费加生活费大约三万。'],
        options: [
          { id: 'go', label: '去外地交流', hint: '视野↑ 人际↑ 花一笔钱' },
          { id: 'online', label: '参加线上课程', hint: '花钱少，也能接触新东西' },
          { id: 'no', label: '留在本校', hint: '把时间和钱留着' }
        ],
        w: { go: 0.3, online: 0.35, no: 0.35 }
      });
      if (r === 'go') {
        const c = Math.round(30000 * k); L.money.savings -= c; if (L.money.savings < 0) { L.money.debt -= L.money.savings; L.money.savings = 0; }
        W.ledgerAdd(L, 'study', c); L.st.k += 4; L.st.s += 5; L.st.h += 2; L.flags.exchange = true;
        log(L, ctx, '你去外地交换了一学期，认识了一群不同专业的朋友。', '+', null, 7);
      } else if (r === 'online') {
        const c = Math.min(L.money.savings, 3000 * k); L.money.savings -= c; W.ledgerAdd(L, 'study', c); L.st.k += 2; L.flags.exchange = 'online';
        log(L, ctx, '你报了线上国际课程，每周抽几个晚上听课。', '', null, 7);
      }
      return true;
    }
    return false;
  };

  W.expandedWorkChoices = async function (L, ask, ctx) {
    if (!L.flags.expandedLife || L.flags.askedYear === L.year) return false;
    const F = L.flags, job = L.job, age = L.age, k = W.eraLevel ? W.eraLevel(L).inc : 1;
    if (!job || job.gap || job.biz) return false;
    let card = null, apply = () => {};
    const kidAge = a => (L.family.childBorn || []).some(by => L.year - by === a);
    if (L.family.married && (kidAge(1) || kidAge(2) || kidAge(3)) && !F.parentingSplitAsked) {
      F.parentingSplitAsked = true;
      card = {
        id: 'parentingSplit', kicker: '家庭抉择', title: '孩子出生后，家里怎么分工', meta: meta(L),
        text: ['工作、托育和家务撞在一起。你们需要商量一个能长期坚持下去的办法。'],
        options: [
          { id: 'family', label: '一方把工作放缓', hint: '收入少一些，陪孩子的时间多' },
          { id: 'grand', label: '请老人帮忙', hint: '省下托育费，也要磨合生活习惯' },
          { id: 'nurse', label: '请育儿嫂', hint: '花一笔钱，工作尽量不断档' }
        ],
        w: { family: 0.35, grand: 0.4, nurse: 0.25 }
      };
      apply = r => {
        if (r === 'family') { job.salary = Math.round(job.salary * 0.85); L.st.s += 5; L.st.h += 3; log(L, ctx, '你把一部分工作让了出去，孩子的日常大多由家里照顾。', '', null, 8); }
        else if (r === 'grand') { L.st.s += 4; L.st.h += 1; log(L, ctx, '老人来帮忙带孩子，日子热闹起来，也有些习惯要互相迁就。', '', null, 8); }
        else { const c = Math.min(L.money.savings, 24000 * k); L.money.savings -= c; W.ledgerAdd(L, 'kids', c); L.st.h += 2; log(L, ctx, '你请了育儿嫂，工作保住了，每个月多一笔固定开销。', '', null, 8); }
      };
    } else if (kidAge(6) && !F.schoolChoiceAsked) {
      F.schoolChoiceAsked = true;
      card = {
        id: 'schoolChoice', kicker: '家庭抉择', title: '孩子上小学，怎么选', meta: meta(L),
        text: ['学区房、民办校和家门口的学校，各有各的代价。'],
        options: [
          { id: 'district', label: '挤一挤学区', hint: '住房和教育开销↑' },
          { id: 'private', label: '读民办', hint: '学费高一些' },
          { id: 'near', label: '就近入学', hint: '省钱，通勤和接送方便' }
        ],
        w: { district: 0.35, private: 0.2, near: 0.45 }
      };
      apply = r => {
        const kid = (L.family.kids || []).find(x => L.year - x.born === 6);
        if (kid) kid.school = r;
        if (r === 'district') { const c = Math.min(L.money.savings, 20000 * k); L.money.savings -= c; W.ledgerAdd(L, 'kids', c); L.st.h += 3; log(L, ctx, '你们为孩子的小学名额腾出了一笔钱。', '', null, 8); }
        else if (r === 'private') { const c = Math.min(L.money.savings, 30000 * k); L.money.savings -= c; W.ledgerAdd(L, 'kids', c); L.st.h += 2; log(L, ctx, '孩子进了民办小学，学费交出去的时候心疼了一下。', '', null, 8); }
        else { L.st.h += 4; log(L, ctx, '孩子就在家门口上学，早上不用赶。', '+', null, 8); }
      };
    } else if (!F.internalMoveAsked && age >= 26 && age <= 34 && job.sector !== 'flex' && !job.tenure) {
      F.internalMoveAsked = true;
      card = {
        id: 'internalMove', kicker: '职场抉择', title: '公司内部有一个新岗位', meta: meta(L),
        text: ['新业务缺人，老板问你要不要转过去。岗位和现在不同，但不用重新适应一家公司。'],
        options: [{ id: 'move', label: '转过去', hint: '职责变化，薪水略涨' }, { id: 'stay', label: '留在原岗', hint: '继续积累现在的经验' }],
        w: { move: 0.45, stay: 0.55 }
      };
      apply = r => {
        if (r === 'move') { job.level = Math.min(job.jobs.length - 1, job.level + 1); job.title = job.jobs[job.level] || job.title; job.salary = Math.round(job.salary * 1.08); job.stab = Math.min(0.95, job.stab + 0.03); L.st.k += 2; log(L, ctx, '你转了岗，开始做' + job.title + '。', '+'); }
        else log(L, ctx, '你留在原岗，把熟悉的事继续做深。');
      };
    } else if (!F.relocateAsked && age >= 28 && age <= 38 && job.sector !== 'flex' && L.cityTier !== '一线') {
      F.relocateAsked = true;
      const tiers = ['三四线', '二线', '新一线', '一线'], next = tiers[Math.min(tiers.length - 1, tiers.indexOf(L.cityTier) + 1)];
      card = {
        id: 'relocate', kicker: '职场抉择', title: '要不要去更大的城市', meta: meta(L),
        text: ['猎头推荐了' + next + '的机会，薪水更高，生活成本也更高。'],
        options: [{ id: 'move', label: '搬过去', hint: '薪水↑ 城市变大 稳定性稍降' }, { id: 'stay', label: '留在现在的城市', hint: '生活已经稳定下来' }],
        w: { move: 0.4, stay: 0.6 }
      };
      apply = r => {
        if (r === 'move') { L.cityTier = next; L.city = W.cityOfTier(L, next, L.cand.prov.name); L.workProv = W.CITY_PROV[L.city] || L.workProv; job.salary = Math.round(job.salary * 1.15); job.stab = Math.max(0.3, job.stab - 0.05); L.st.h -= 2; L.st.s -= 2; log(L, ctx, '你搬到了' + L.city + '，重新租了房子。', '+'); }
        else log(L, ctx, '你想了想，还是留在现在的城市。');
      };
    } else if (!F.overtimeAsked && age >= 27 && age <= 42 && job.sector === 'corporate') {
      F.overtimeAsked = true;
      card = {
        id: 'overtime', kicker: '职场抉择', title: '项目赶起来了，加班越来越多', meta: meta(L),
        text: ['连续几周晚下班，身体和家里都有意见。项目负责人说，再撑一阵就好。'],
        options: [
          { id: 'talk', label: '谈优先级和补休', hint: '薪水变化不大 健康↑' },
          { id: 'endure', label: '先扛下来', hint: '奖金和晋升机会↑ 健康↓' },
          { id: 'refuse', label: '到点下班', hint: '健康↑ 晋升可能慢一些' }
        ],
        w: { talk: 0.4, endure: 0.35, refuse: 0.25 }
      };
      apply = r => {
        if (r === 'talk') { job.salary = Math.round(job.salary * 1.03); L.st.he += 2; L.st.h += 2; log(L, ctx, '你和负责人重新排了优先级，周末补了一天假。', '+'); }
        else if (r === 'endure') { job.salary = Math.round(job.salary * 1.1); L.st.he -= 6; L.st.h -= 3; log(L, ctx, '你扛过了最忙的一段，奖金多了，身体也累坏了。', '-'); }
        else { job.salary = Math.round(job.salary * 0.98); L.st.he += 4; L.st.h += 3; log(L, ctx, '你开始按时下班，项目并没有因此垮掉。', '+'); }
      };
    } else if (!F.emergencyFundAsked && age >= 30 && age <= 42 && L.money.savings >= 100000) {
      F.emergencyFundAsked = true;
      card = {
        id: 'emergencyFund', kicker: '财务抉择', title: '第一笔像样的积蓄', meta: meta(L),
        text: ['存款到了 ' + W.wan(L.money.savings) + '。你开始想，这笔钱应该怎么放。'],
        options: [
          { id: 'reserve', label: '留作应急金', hint: '不动用，心里踏实' },
          { id: 'learn', label: '拿一小部分学习投资', hint: '花钱提升自己' },
          { id: 'enjoy', label: '好好消费一次', hint: '奖励这些年的辛苦' }
        ],
        w: { reserve: 0.5, learn: 0.3, enjoy: 0.2 }
      };
      apply = r => {
        if (r === 'reserve') { F.emergencyFund = Math.round(L.money.savings * 0.3); L.st.h += 2; log(L, ctx, '你留了一笔不动用的应急金，晚上睡得踏实了些。', '+'); }
        else if (r === 'learn') { const c = Math.min(L.money.savings, 10000 * k); L.money.savings -= c; W.ledgerAdd(L, 'study', c); L.st.k += 3; log(L, ctx, '你花了一笔钱上课、买书，重新当了一回学生。', '+'); }
        else { const c = Math.min(L.money.savings, 20000 * k); L.money.savings -= c; W.ledgerAdd(L, 'fun', c); L.st.h += 6; log(L, ctx, '你好好消费了一次，把攒钱的烦躁还给了生活。', '+'); }
      };
    } else if (L.money.house && L.money.house.balance > 50000 && !F.prepayAsked && age >= 38 && age <= 52 && L.money.savings > L.money.house.balance * 0.4) {
      F.prepayAsked = true;
      card = {
        id: 'prepayMortgage', kicker: '财务抉择', title: '房贷要不要提前还', meta: meta(L),
        text: ['手里有一笔余钱，银行也提醒可以预约提前还款。提前还省利息，但手里的现金会变少。'],
        options: [
          { id: 'prepay', label: '提前还一部分', hint: '月供不变，还款年限缩短' },
          { id: 'cash', label: '留着现金', hint: '应对失业、教育和医疗' },
          { id: 'refi', label: '问问能否转贷', hint: '看看能不能降低利率' }
        ],
        w: { prepay: 0.4, cash: 0.4, refi: 0.2 }
      };
      apply = r => {
        const h = L.money.house;
        if (r === 'prepay') { const c = Math.min(L.money.savings * 0.3, h.balance); L.money.savings -= c; h.balance -= c; W.ledgerAdd(L, 'housePrincipal', c); L.st.h += 3; log(L, ctx, '你提前还了一部分房贷，利息少了一些。', '+'); }
        else if (r === 'refi' && h.pay > 0) { h.pay = Math.round(h.pay * 0.95); L.st.h += 2; log(L, ctx, '你咨询了转贷，月供下来一点。', '+'); }
        else log(L, ctx, '你决定先留着现金，不急着提前还。');
      };
    } else if (!F.chronicPlanAsked && age >= 45 && L.st.he < 60) {
      F.chronicPlanAsked = true;
      card = {
        id: 'chronicPlan', kicker: '健康抉择', title: '身体开始频繁报警', meta: meta(L),
        text: ['体检指标连续几项不正常。医生说，规律复诊和改变生活习惯比临时吃药更重要。'],
        options: [
          { id: 'treat', label: '规范治疗', hint: '花一笔钱 健康↑' },
          { id: 'life', label: '调整作息和饮食', hint: '见效慢，但负担小' },
          { id: 'ignore', label: '忙完这阵再说', hint: '健康↓' }
        ],
        w: { treat: 0.45, life: 0.4, ignore: 0.15 }
      };
      apply = r => {
        if (r === 'treat') { const c = Math.min(L.money.savings, 12000 * k); L.money.savings -= c; W.ledgerAdd(L, 'medical', c); L.st.he += 8; L.st.h += 2; log(L, ctx, '你开始规范治疗，按时复诊。', '+'); }
        else if (r === 'life') { L.st.he += 4; L.st.h += 3; log(L, ctx, '你改了作息和饮食，身体慢慢轻松了一点。', '+'); }
        else { L.st.he -= 5; L.st.h -= 2; log(L, ctx, '你把体检报告收了起来，还是先忙工作。', '-'); }
      };
    } else if (F.careAsked && F.care !== 'home' && !F.parentsNearAsked && age >= 50 && age <= 65) {
      F.parentsNearAsked = true;
      card = {
        id: 'parentsNear', kicker: '家庭抉择', title: '父母离得远了', meta: meta(L),
        text: ['护工或养老院能照顾日常，但你还是觉得，见面次数太少了。'],
        options: [
          { id: 'move', label: '接到附近住', hint: '花一笔钱 亲情↑' },
          { id: 'visit', label: '固定多回去', hint: '来回跑，辛苦一点' },
          { id: 'money', label: '多寄些钱', hint: '请人把照顾做得细一些' }
        ],
        w: { move: 0.3, visit: 0.45, money: 0.25 }
      };
      apply = r => {
        if (r === 'move') { const c = Math.min(L.money.savings, 40000 * k); L.money.savings -= c; W.ledgerAdd(L, 'parents', c); L.st.s += 6; log(L, ctx, '你在附近给父母找了住处，见面方便多了。', '+'); }
        else if (r === 'visit') { L.st.s += 4; L.st.he -= 1; log(L, ctx, '你给自己定了固定回家的日子。', '', null, 8); }
        else { const c = Math.min(L.money.savings, 20000 * k); L.money.savings -= c; W.ledgerAdd(L, 'parents', c); L.st.s += 2; log(L, ctx, '你多寄了一笔钱，请护工把细节做得更好。', '', null, 8); }
      };
    }
    if (!card) return false;
    const r = await ask(card);
    apply(r);
    return true;
  };

  W.retireChoice = async function (L, ctx) {
    if (!L.flags.expandedLife || L.flags.retirePlan) return;
    const r = await ctx.ask({
      id: 'retireWork', kicker: '退休生活', title: '退休以后，怎么过', meta: W.ageNow(L) + '岁 · ' + W.yearNow(L) + '年',
      text: ['不用再按闹钟起床了。有人返聘，有人返岗，也有人终于可以去做一直想做的事。'],
      options: [
        { id: 'reemploy', label: '接受返聘', hint: '继续挣钱，生活节奏不变' },
        { id: 'teach', label: '教书或带徒', hint: '收入少一些，价值感强' },
        { id: 'biz', label: '做点小生意', hint: '时间自由，收入不稳定' },
        { id: 'kids', label: '多陪家人', hint: '把时间留给子女和孙辈' },
        { id: 'rest', label: '安享退休', hint: '休息、旅行、发展爱好' }
      ],
      w: { reemploy: 0.25, teach: 0.15, biz: 0.1, kids: 0.25, rest: 0.25 }
    });
    L.flags.retirePlan = r;
    const k = W.eraLevel ? W.eraLevel(L).inc : 1;
    if (r === 'reemploy') { const v = Math.round(36000 * k); L.money.savings += v; W.ledgerAdd(L, 'otherIn', v); L.st.he -= 2; L.st.h += 3; log(L, ctx, '你接受了返聘，又回到熟悉的工作节奏。', '+'); }
    else if (r === 'teach') { const v = Math.round(18000 * k); L.money.savings += v; W.ledgerAdd(L, 'otherIn', v); L.st.h += 5; log(L, ctx, '你开始教书、带徒，把经验传给年轻人。', '+'); }
    else if (r === 'biz') { const v = Math.round(24000 * k); L.money.savings += v; W.ledgerAdd(L, 'otherIn', v); L.st.he -= 3; L.st.h += 4; log(L, ctx, '你做起了小生意，赚得不多，日子自己安排。', '+'); }
    else if (r === 'kids') { L.st.s += 6; L.st.h += 6; log(L, ctx, '你把更多时间留给家人，家里又热闹起来。', '+'); }
    else { L.st.he += 4; L.st.h += 5; log(L, ctx, '你开始旅行、锻炼、发展爱好，日子慢了下来。', '+'); }
  };

  // 新存档才开启的轨迹事件；旧存档没有这个标记时跳过，避免重放时多出卡片。
  const trajectoryOn = L => !!(L.flags.trajectoryLife && !W.NO_TRAJECTORY);
  const tSpend = (L, amount, kind) => {
    const c = Math.max(0, Math.round(amount)), used = Math.min(L.money.savings, c);
    L.money.savings -= used;
    if (c > used) L.money.debt += c - used;
    if (c) W.ledgerAdd(L, kind || 'other', c);
    return c;
  };
  const tEarn = (L, amount, kind) => {
    const c = Math.max(0, Math.round(amount));
    L.money.savings += c;
    if (c) W.ledgerAdd(L, kind || 'otherIn', c);
    return c;
  };
  const tMove = (L, tier) => {
    const old = L.city;
    L.cityTier = tier;
    L.city = W.cityOfTier(L, tier, L.cand.prov.name);
    L.workProv = W.CITY_PROV[L.city] || L.workProv;
    return old;
  };
  const tTrack = (L, id, mult) => {
    const t = W.TRACK(id);
    if (!t || !L.job) return false;
    L.job.jobs = t.jobs; L.job.title = t.jobs[0]; L.job.track = t.id;
    L.job.sector = t.sector; L.job.stab = t.stab; L.job.level = 0; L.job.startYear = L.year;
    L.job.salary = Math.round(L.job.salary * (mult || 1));
    return true;
  };

  W.trajectorySchoolEvents = function (L) {
    const F = L.flags, edu = L.edu, y = L.year, k = W.eraLevel ? W.eraLevel(L).inc : 1, out = [];
    const add = (id, p, ok, card, apply) => { if (ok && !F[id + 'Asked']) out.push({ id, p, card, apply }); };
    add('jointTraining', 0.08,
      y >= 2005 && L.st.k >= 62 && ((L.phase === 'bachelor' && edu.year >= 3) || L.phase === 'master' || L.phase === 'phd'),
      () => ({
        id: 'jointTraining', kicker: '人生轨迹', title: '联合培养和交流，要不要换一条路', meta: meta(L),
        text: ['学校提供了一个去外地高校或海外合作项目学习的机会。时间不长，却可能改变你以后读书、就业甚至定居的方向。'],
        options: [
          { id: 'stay', label: '留下多学一学期', hint: '知识↑ 人际↑ 开销↑' },
          { id: 'return', label: '按时回来', hint: '稳妥完成原计划' },
          { id: 'local', label: '争取转成当地实习', hint: '接触当地工作机会' }
        ],
        w: { stay: 0.3, return: 0.5, local: 0.2 }
      }),
      r => {
        F.jointTraining = r;
        if (r === 'stay') { L.st.k += 4; L.st.s += 4; L.st.h += 2; tSpend(L, 30000 * k, 'study'); log(L, null, '你留在合作项目多学了一学期，认识了几位不同背景的朋友。', '+'); }
        else if (r === 'local') { L.st.k += 2; L.st.s += 3; tSpend(L, 12000 * k, 'study'); log(L, null, '你把交流转成了当地实习，第一次按另一种工作方式生活。', '+'); }
        else { L.st.k += 3; L.st.s += 2; log(L, null, '你按时回来，把这段经历收进了简历。', '+'); }
      });
    add('researchTransfer', 0.06,
      y >= 2000 && L.st.k >= 68 && (F.lab || L.phase === 'master' || L.phase === 'phd'),
      () => ({
        id: 'researchTransfer', kicker: '人生轨迹', title: '科研项目突然有企业接手', meta: meta(L),
        text: ['导师的课题被一家企业看中。对方希望把成果推到市场上，团队里有人准备跟进，也有人想继续做学术。'],
        options: [
          { id: 'academic', label: '留在学术路线', hint: '继续论文和课题，收入慢一些' },
          { id: 'commercial', label: '参与成果转化', hint: '接触产业，可能有额外收入' },
          { id: 'leave', label: '带着成果离开', hint: '风险更高，选择更自由' }
        ],
        w: { academic: 0.45, commercial: 0.4, leave: 0.15 }
      }),
      r => {
        F.researchTransfer = r;
        if (r === 'academic') { L.st.k += 5; log(L, null, '你选择留在学术路线，把课题继续做深。', '+'); }
        else if (r === 'commercial') { L.st.k += 3; tEarn(L, 8000 * k); log(L, null, '你参与了成果转化，开始和企业工程师一起推进项目。', '+'); }
        else { tEarn(L, 20000 * k); L.st.h -= 2; log(L, null, '你带着成果离开原团队，自己去寻找机会。', ''); }
      });
    return out;
  };

  W.trajectorySchoolChoices = async function (L, ctx) {
    if (!trajectoryOn(L) || L.flags.askedYear === L.year) return false;
    const events = W.trajectorySchoolEvents(L);
    if (!events.length || !W.chance(L, 0.16)) return false;
    const e = W.wpick(L, events, x => x.p);
    L.flags[e.id + 'Asked'] = true; L.flags.askedYear = L.year;
    e.apply(await ctx.ask(e.card()));
    return true;
  };

  W.trajectoryWorkEvents = function (L, ctx) {
    const F = L.flags, job = L.job, age = L.age, y = L.year, k = W.eraLevel ? W.eraLevel(L).inc : 1, out = [];
    const add = (id, p, ok, card, apply) => { if (ok && !F[id + 'Asked']) out.push({ id, p, card, apply }); };
    const kid = (L.family.kids || []).find(x => L.year - x.born >= 12 && L.year - x.born <= 15);

    add('degreeRequired', 0.05, !!job && !job.biz && age >= 25 && age <= 40 && job.level >= 1 && y >= 2000 && !F.ptMaster && !F.ptDone,
      () => ({
        id: 'degreeRequired', kicker: '人生轨迹', title: '单位把学历写成晋升条件', meta: meta(L),
        text: ['新来的管理办法把硕士学历写进了晋升条件。你可以补学历，也可以重新找一条不卡学历的路。'],
        options: [
          { id: 'study', label: '在职补学历', hint: '花钱花时间，三年后更有竞争力' },
          { id: 'switch', label: '换一个不卡学历的环境', hint: '稳定略降，机会重新来' },
          { id: 'decline', label: '先不读', hint: '眼前轻松，晋升可能慢一些' }
        ],
        w: { study: 0.45, switch: 0.3, decline: 0.25 }
      }),
      r => {
        F.degreeRequired = r;
        if (r === 'study') { F.ptMaster = { until: y + 3 }; tSpend(L, 6000 * k, 'study'); log(L, ctx, '你报了在职研究生，周末开始上课。', ''); }
        else if (r === 'switch') { job.stab = Math.max(0.3, job.stab - 0.05); log(L, ctx, '你开始留意那些不把学历卡死的岗位。', ''); }
        else { job.salary = Math.round(job.salary * 0.97); log(L, ctx, '你决定先不读，眼前的晋升只好慢一点。', '-'); }
      });

    add('industryOffer', 0.07, !!job && !job.biz && !job.tenure && age >= 24 && age <= 42 && y >= 1992 && (job.sector === 'corporate' || job.sector === 'soe'),
      () => {
        const target = W.TRACK(y >= 2010 ? 'tech' : 'finance') || W.TRACK('corporate');
        return {
          id: 'industryOffer', kicker: '人生轨迹', title: '风口行业递来一份 offer', meta: meta(L),
          text: ['一个正在扩张的行业向你发出邀请。薪水明显更高，但行业变化快，谁也不能保证几年后还在不在。'],
          options: [
            { id: 'join', label: '跳过去', hint: '收入↑ 稳定性↓ 职业标签改变' },
            { id: 'side', label: '先兼职了解', hint: '投一点钱，不马上辞职' },
            { id: 'stay', label: '留在现在的行业', hint: '稳定，但可能错过窗口' }
          ],
          w: { join: 0.35, side: 0.25, stay: 0.4 },
          _target: target
        };
      },
      (r, card) => {
        F.industryOffer = r;
        if (r === 'join' && card._target) { tTrack(L, card._target.id, 1.25); job.stab = Math.max(0.3, job.stab - 0.1); log(L, ctx, '你跳到了' + card._target.name + '，薪水涨了，节奏也快了。', '+'); }
        else if (r === 'side') { tSpend(L, 10000 * k, 'biz'); F.side = true; log(L, ctx, '你先投了一笔钱，下班后了解新行业。', ''); }
        else log(L, ctx, '你没有动，继续把熟悉的行业做深。', '');
      });

    add('companyRestructure', 0.06, !!job && age >= 28 && age <= 52 && y >= 1998 && (job.sector === 'corporate' || job.sector === 'soe'),
      () => ({
        id: 'companyRestructure', kicker: '人生轨迹', title: '公司被收购，团队要重组', meta: meta(L),
        text: ['并购之后，部门、考核和汇报线都可能变化。你可以留下来，也可以借这个机会重新选择。'],
        options: [
          { id: 'stay', label: '留下来观察', hint: '稳定稍降，先别急着动' },
          { id: 'leave', label: '换一家公司', hint: '薪水略涨，重新开始' },
          { id: 'transfer', label: '争取转去稳定单位', hint: '收入慢一些，稳定性↑' }
        ],
        w: { stay: 0.45, leave: 0.35, transfer: 0.2 }
      }),
      r => {
        F.companyRestructure = r;
        if (r === 'stay') { job.salary = Math.round(job.salary * 0.95); job.stab = Math.min(0.95, job.stab + 0.05); log(L, ctx, '你留在了重组后的公司，重新熟悉新的考核办法。', ''); }
        else if (r === 'leave') { job.level = 0; job.title = job.jobs[0]; job.salary = Math.round(job.salary * 1.08); job.startYear = y; F.jobChanges = (F.jobChanges || 0) + 1; log(L, ctx, '你换了公司，薪水比原来高了一点。', '+'); }
        else { job.sector = 'public'; job.stab = 0.95; job.salary = Math.round(job.salary * 0.9); job.track = 'public'; job.jobs = W.PUBLIC_JOBS; job.title = job.jobs[0]; log(L, ctx, '你转到了一家更稳定的单位，收入涨得慢，但心里踏实。', '+'); }
      });

    add('newVenture', 0.06, !!job && !job.biz && !job.tenure && age >= 26 && age <= 45 && y >= 2000 && job.sector === 'corporate',
      () => ({
        id: 'newVenture', kicker: '人生轨迹', title: '公司准备启动一项新业务', meta: meta(L),
        text: ['新业务缺人，机会和风险一起摆在这里。做成了，你的履历会完全不一样。'],
        options: [
          { id: 'lead', label: '主动带一摊事', hint: '压力大，晋升和收入空间也大' },
          { id: 'join', label: '加入但不当负责人', hint: '稳一点，也能学到新东西' },
          { id: 'stay', label: '留在原业务', hint: '继续熟悉的路' }
        ],
        w: { lead: 0.25, join: 0.45, stay: 0.3 }
      }),
      r => {
        F.newVenture = r;
        if (r === 'lead') { job.level = Math.min(job.jobs.length - 1, job.level + 1); job.title = job.jobs[job.level] || job.title; job.salary = Math.round(job.salary * 1.15); L.st.k += 2; log(L, ctx, '你接手了新业务，开始对一摊事负责。', '+'); }
        else if (r === 'join') { job.salary = Math.round(job.salary * 1.08); L.st.k += 1; log(L, ctx, '你加入了新业务，学了不少原来用不上的东西。', '+'); }
        else log(L, ctx, '你留在原业务，把熟悉的事继续做稳。', '');
      });

    add('policyShift', 0.05, !!job && !job.biz && age >= 25 && age <= 55 && ((job.track === 'edutrain' && y >= 2021) || (job.track === 'media' && y >= 2018) || (job.track === 'tech' && y >= 2022) || (job.track === 'finance' && y >= 2015)),
      () => ({
        id: 'policyShift', kicker: '人生轨迹', title: '行业政策突然转向', meta: meta(L),
        text: ['监管、技术或市场规则变了，原来的打法不再好用。转得早的人先疼一阵，后来往往站得更稳。'],
        options: [
          { id: 'transform', label: '主动转型', hint: '收入短暂下降，换一条赛道' },
          { id: 'endure', label: '先扛一扛', hint: '保留经验，收入承压' },
          { id: 'leave', label: '趁早离开', hint: '换公司或换行当' }
        ],
        w: { transform: 0.4, endure: 0.35, leave: 0.25 }
      }),
      r => {
        F.policyShift = r;
        if (r === 'transform') { const target = job.track === 'edutrain' ? 'media' : job.track === 'tech' ? 'rd' : 'freelance'; tTrack(L, target, 0.95); log(L, ctx, '你主动转了方向，前半年很难，后来慢慢接上了。', ''); }
        else if (r === 'endure') { job.salary = Math.round(job.salary * 0.9); log(L, ctx, '你选择先扛着，收入少了一些。', '-'); }
        else { job.level = 0; job.title = job.jobs[0]; job.salary = Math.round(job.salary * 1.05); job.startYear = y; log(L, ctx, '你离开了原来的行业，去别处重新开始。', ''); }
      });

    add('familyBusiness', 0.025, age >= 28 && age <= 48 && y >= 1984 && !!job && !job.biz,
      () => ({
        id: 'familyBusiness', kicker: '人生轨迹', title: '亲戚家的生意需要一个接手的人', meta: meta(L),
        text: ['家里的生意遇到交接：可以回去接手，也可以只投一点钱，或者继续做自己的事。'],
        options: [
          { id: 'takeover', label: '回去接手', hint: '城市和职业都会改变，风险也大' },
          { id: 'invest', label: '只投一笔钱', hint: '保留现在的工作' },
          { id: 'decline', label: '不参与', hint: '少一笔人情，也少一份风险' }
        ],
        w: { takeover: 0.2, invest: 0.35, decline: 0.45 }
      }),
      r => {
        F.familyBusiness = r;
        if (r === 'takeover') { W.startBusiness(L, ctx, 'full'); L.cityTier = '三四线'; L.city = L.cand.prov.name + '（家乡）'; L.workProv = L.cand.prov.name; log(L, ctx, '你回到家乡接手了家里的生意。', ''); }
        else if (r === 'invest') { tSpend(L, 30000 * k, 'biz'); log(L, ctx, '你投了一笔钱，没有把工作辞掉。', ''); }
        else log(L, ctx, '你没有参与，留在原来的生活里。', '');
      });

    add('workVisible', 0.05, !!job && age >= 24 && age <= 55 && y >= 2000 && L.st.k >= 65,
      () => ({
        id: 'workVisible', kicker: '人生轨迹', title: '你的作品或技术被行业看见了', meta: meta(L),
        text: ['一次分享、一个作品或一项技术让圈里人记住了你。接下来可以选择高调一点，也可以把它变成长期机会。'],
        options: [
          { id: 'showcase', label: '顺势做个人品牌', hint: '知名度和收入机会↑' },
          { id: 'license', label: '授权或合作', hint: '拿一笔钱，继续原路线' },
          { id: 'ignore', label: '低调处理', hint: '不被打扰' }
        ],
        w: { showcase: 0.3, license: 0.4, ignore: 0.3 }
      }),
      r => {
        F.workVisible = r;
        if (r === 'showcase') { job.salary = Math.round(job.salary * 1.1); L.st.s += 3; log(L, ctx, '你开始公开分享作品，慢慢有了自己的名字。', '+'); }
        else if (r === 'license') { tEarn(L, 15000 * k); log(L, ctx, '你把成果授权出去，收了一笔合作费。', '+'); }
        else log(L, ctx, '你谢绝了采访，继续安静地做事。', '');
      });

    add('megaProject', 0.05, !!job && !job.biz && age >= 25 && age <= 52 && y >= 1990 && L.st.k >= 60,
      () => ({
        id: 'megaProject', kicker: '人生轨迹', title: '一个重大工程向你发出邀请', meta: meta(L),
        text: ['项目周期长、要求高，参与过后履历会留下很重的一笔。家庭和生活也要跟着调整。'],
        options: [
          { id: 'join', label: '作为成员参加', hint: '收入↑ 离家时间长' },
          { id: 'lead', label: '争取负责一块', hint: '晋升快，压力也最大' },
          { id: 'decline', label: '不参加', hint: '留在现在的节奏里' }
        ],
        w: { join: 0.45, lead: 0.25, decline: 0.3 }
      }),
      r => {
        F.megaProject = r;
        if (r === 'join') { job.salary = Math.round(job.salary * 1.12); L.st.k += 2; log(L, ctx, '你参加了重大工程，在项目履历里写下重要的一笔。', '+'); }
        else if (r === 'lead') { job.level = Math.min(job.jobs.length - 1, job.level + 1); job.title = job.jobs[job.level] || job.title; job.salary = Math.round(job.salary * 1.2); L.st.k += 3; L.st.h -= 3; log(L, ctx, '你负责了项目的一块，能力和压力一起增长。', '+'); }
        else log(L, ctx, '你没有参加，留在原来的岗位上。', '');
      });

    add('partnerMove', 0.06, !!(L.family.married || L.family.partner) && age >= 28 && age <= 48 && y >= 1995,
      () => ({
        id: 'partnerMove', kicker: '人生轨迹', title: '伴侣拿到了外地的机会', meta: meta(L),
        text: ['对方的工作要换一座城市。你们可以一起搬，也可以异地，或者让对方先去。'],
        options: [
          { id: 'together', label: '一起搬过去', hint: '城市、工作、生活一起改变' },
          { id: 'distance', label: '先异地', hint: '保留现有工作，感情受考验' },
          { id: 'support', label: '支持对方先去', hint: '自己留下，后续再想办法' }
        ],
        w: { together: 0.4, distance: 0.3, support: 0.3 }
      }),
      r => {
        F.partnerMove = r;
        if (r === 'together') { const tiers = ['三四线', '二线', '新一线', '一线']; tMove(L, tiers[Math.min(tiers.length - 1, tiers.indexOf(L.cityTier) + 1)]); job.salary = Math.round(job.salary * 1.1); L.st.h -= 2; L.st.s += 3; log(L, ctx, '你们一起搬到了新的城市，从头布置生活。', ''); }
        else if (r === 'distance') { L.st.h -= 3; log(L, ctx, '你们决定先异地，每周视频，也各自加班。', '-'); }
        else { job.salary = Math.round(job.salary * 0.95); L.st.s += 2; log(L, ctx, '你留在原地支持对方，日子辛苦一点。', ''); }
      });

    add('buyHukou', 0.04, age >= 28 && age <= 50 && y >= 2000 && L.money.savings >= 100000 * k,
      () => ({
        id: 'buyHukou', kicker: '人生轨迹', title: '异地落户和买房的机会同时出现', meta: meta(L),
        text: ['一座新城市给出了落户和购房的窗口。首付不是小数目，但落下户以后，很多选择会不一样。'],
        options: [
          { id: 'buy', label: '落户并买房', hint: '现金↓ 住房↓ 长期留下' },
          { id: 'rent', label: '先落户租房', hint: '现金压力小，保留灵活性' },
          { id: 'decline', label: '放弃', hint: '留在现在的城市' }
        ],
        w: { buy: 0.35, rent: 0.4, decline: 0.25 }
      }),
      r => {
        F.buyHukou = r;
        if (r === 'buy') { tSpend(L, 120000 * k, 'houseDown'); const tiers = ['三四线', '二线', '新一线', '一线']; tMove(L, tiers[Math.min(tiers.length - 1, tiers.indexOf(L.cityTier) + 1)]); log(L, ctx, '你在新的城市落了户，也买下了自己的房子。', '+'); }
        else if (r === 'rent') { tSpend(L, 20000 * k, 'rent'); log(L, ctx, '你先落了户，租了房子，慢慢看清这座城。', ''); }
        else log(L, ctx, '你放弃了这次机会，继续在原来的城市生活。', '');
      });

    add('returnHome', 0.04, age >= 30 && age <= 50 && y >= 1992,
      () => ({
        id: 'returnHome', kicker: '人生轨迹', title: '家乡出现一个可以回去的机会', meta: meta(L),
        text: ['熟人介绍了一份工作，或者家里有资源可以一起做事。回去意味着收入结构、朋友圈和照顾父母都会改变。'],
        options: [
          { id: 'return', label: '回乡发展', hint: '收入可能下降，生活更近' },
          { id: 'remote', label: '远程参与', hint: '两边都占一点' },
          { id: 'stay', label: '留在现在的城市', hint: '继续现在的路线' }
        ],
        w: { return: 0.3, remote: 0.3, stay: 0.4 }
      }),
      r => {
        F.returnHome = r;
        if (r === 'return') { L.cityTier = '三四线'; L.city = L.cand.prov.name + '（家乡）'; L.workProv = L.cand.prov.name; job.salary = Math.round(job.salary * 0.9); L.st.s += 4; log(L, ctx, '你回到家乡，离父母近了许多。', '+'); }
        else if (r === 'remote') { job.salary = Math.round(job.salary * 1.03); log(L, ctx, '你远程参与家乡的机会，没有完全搬回去。', ''); }
        else log(L, ctx, '你留在现在的城市，把机会让给了别人。', '');
      });

    add('immigrate', 0.025, age >= 28 && age <= 50 && y >= 2000 && L.st.k >= 65 && (F.jointTraining || job.sector === 'corporate'),
      () => ({
        id: 'immigrate', kicker: '人生轨迹', title: '海外工作和移民的可能性', meta: meta(L),
        text: ['一份海外聘用摆在你面前。可以去工作几年，也可以认真考虑留下；无论选哪条，原来的生活都会受影响。'],
        options: [
          { id: 'immigrate', label: '认真考虑移民', hint: '收入↑ 生活成本↑ 离家人更远' },
          { id: 'workAbroad', label: '先去工作几年', hint: '攒经历和钱，保留退路' },
          { id: 'decline', label: '不去', hint: '留在熟悉的环境' }
        ],
        w: { immigrate: 0.15, workAbroad: 0.35, decline: 0.5 }
      }),
      r => {
        F.immigrate = r;
        if (r === 'immigrate') { F.immigrant = true; job.salary = Math.round(job.salary * 1.4); L.st.s -= 2; log(L, ctx, '你开始认真办理移民，生活重心转向海外。', ''); }
        else if (r === 'workAbroad') { job.salary = Math.round(job.salary * 1.25); L.st.k += 2; log(L, ctx, '你先去海外工作几年，给自己留一条退路。', '+'); }
        else log(L, ctx, '你没有去，留在熟悉的环境里。', '');
      });

    add('disasterMove', 0.02, age >= 30 && age <= 58 && y >= 1998,
      () => ({
        id: 'disasterMove', kicker: '人生轨迹', title: '一场灾害让原来的住待不下去了', meta: meta(L),
        text: ['房子、工作或熟悉的生活圈受到冲击。你可以搬走，也可以留下来重建。'],
        options: [
          { id: 'move', label: '搬到别的城市', hint: '生活重启，成本↑' },
          { id: 'rebuild', label: '留在原地重建', hint: '花钱，但保住关系网' },
          { id: 'wait', label: '暂时观望', hint: '先住下，之后再决定' }
        ],
        w: { move: 0.3, rebuild: 0.45, wait: 0.25 }
      }),
      r => {
        F.disasterMove = r;
        if (r === 'move') { tSpend(L, 30000 * k, 'loss'); const tiers = ['三四线', '二线', '新一线', '一线']; tMove(L, tiers[Math.min(tiers.length - 1, tiers.indexOf(L.cityTier) + 1)]); log(L, ctx, '你搬到了另一座城市，重新租房、找工作。', '-'); }
        else if (r === 'rebuild') { tSpend(L, 50000 * k, 'loss'); log(L, ctx, '你留在原地，一点一点把生活重建起来。', ''); }
        else { L.st.h -= 3; log(L, ctx, '你暂时没有搬，先看看情况怎么变化。', '-'); }
      });

    add('prenup', 0.05, !!L.family.partner && !L.family.married && age >= 24 && y >= 1995,
      () => ({
        id: 'prenup', kicker: '人生轨迹', title: '结婚前，房子和钱怎么算', meta: meta(L),
        text: ['双方家庭对房产、出资和以后的生活有不同想法。谈清楚不一定伤感情，谈不清楚才会。'],
        options: [
          { id: 'joint', label: '共同承担', hint: '财产绑定更深，关系更紧' },
          { id: 'one', label: '写在一方名下', hint: '产权清晰，心里可能留疙瘩' },
          { id: 'postpone', label: '先不结婚', hint: '把问题留到以后' }
        ],
        w: { joint: 0.4, one: 0.35, postpone: 0.25 }
      }),
      r => { F.prenup = r; log(L, ctx, r === 'postpone' ? '你们决定先把结婚的事放一放。' : r === 'joint' ? '你们约定共同承担，把房子和钱放在一起规划。' : '房子写在一方名下，你们把别的安排谈清楚了。', ''); });

    add('partnerBiz', 0.05, !!L.family.married && age >= 28 && age <= 52 && y >= 1995,
      () => ({
        id: 'partnerBiz', kicker: '人生轨迹', title: '伴侣想辞了工作去创业', meta: meta(L),
        text: ['对方有一个项目，但家里的积蓄和房贷都要重新安排。支持多少，成了现实问题。'],
        options: [
          { id: 'support', label: '全力支持', hint: '存款↓ 家庭风险↑' },
          { id: 'limit', label: '约好投入上限', hint: '给机会，也留退路' },
          { id: 'oppose', label: '不同意', hint: '稳定优先，可能有争执' }
        ],
        w: { support: 0.25, limit: 0.5, oppose: 0.25 }
      }),
      r => {
        F.partnerBiz = r;
        if (r === 'support') { tSpend(L, 50000 * k, 'biz'); if (L.family.spouse) L.family.spouse.biz = true; log(L, ctx, '你支持伴侣去创业，家里的积蓄拿出了一大块。', ''); }
        else if (r === 'limit') { tSpend(L, 20000 * k, 'biz'); if (L.family.spouse) L.family.spouse.biz = true; log(L, ctx, '你们约好投入上限，给项目一年时间。', ''); }
        else { L.st.h -= 2; log(L, ctx, '你没有同意，家里为这件事争论了几次。', '-'); }
      });

    add('careSpouse', 0.04, (!!L.family.married || !!F.careAsked) && age >= 38 && age <= 62 && y >= 2000,
      () => ({
        id: 'careSpouse', kicker: '人生轨迹', title: '家里需要长期照护', meta: meta(L),
        text: ['家人需要持续照顾，工作和生活没法两全。请人、分担或自己退下来，都要付出代价。'],
        options: [
          { id: 'quit', label: '自己退下来照顾', hint: '收入↓ 家庭照顾↑' },
          { id: 'hire', label: '请专业照护', hint: '花钱，工作尽量不断' },
          { id: 'split', label: '家人轮流分担', hint: '大家都辛苦一点' }
        ],
        w: { quit: 0.3, hire: 0.35, split: 0.35 }
      }),
      r => {
        F.careSpouse = { until: y + 2, mode: r };
        if (r === 'quit') { job.salary = Math.round(job.salary * 0.7); log(L, ctx, '你把工作放缓，开始长期照顾家人。', '-'); }
        else if (r === 'hire') { tSpend(L, 30000 * k, 'medical'); log(L, ctx, '你请了专业照护，工作没有完全停下来。', ''); }
        else { job.salary = Math.round(job.salary * 0.9); log(L, ctx, '家里人轮流分担照顾，日子比以前更忙。', ''); }
      });

    add('kidPath', 0.07, !!kid && y >= 2000,
      () => ({
        id: 'kidPath', kicker: '人生轨迹', title: '孩子到了选升学路的时候', meta: meta(L),
        text: ['成绩、兴趣和家庭条件摆在一起。普通升学、职业教育或艺体路线，会通向很不一样的几年。'],
        options: [
          { id: 'academic', label: '走普通升学', hint: '补习和升学压力↑' },
          { id: 'vocational', label: '走职业教育', hint: '更早接触技能，花费少一些' },
          { id: 'arts', label: '支持艺体路线', hint: '投入高，回报不确定' }
        ],
        w: { academic: 0.55, vocational: 0.3, arts: 0.15 }
      }),
      r => {
        kid.path = r; F.kidPath = r;
        if (r === 'academic') { tSpend(L, 20000 * k, 'kids'); log(L, ctx, '你给孩子选了普通升学路线，补习班排了起来。', ''); }
        else if (r === 'vocational') { tSpend(L, 5000 * k, 'kids'); log(L, ctx, '孩子选了职业教育，比同龄人更早接触一门手艺。', ''); }
        else { tSpend(L, 30000 * k, 'kids'); log(L, ctx, '你支持孩子走艺体路线，培训费不低。', ''); }
      });

    add('adopt', 0.02, !!L.family.married && !(L.family.childBorn || []).length && age >= 30 && age <= 43 && y >= 1992,
      () => ({
        id: 'adopt', kicker: '人生轨迹', title: '你们开始认真考虑领养', meta: meta(L),
        text: ['家庭结构可能因此改变。领养需要耐心、手续和长期准备。'],
        options: [
          { id: 'adopt', label: '开始申请', hint: '家庭责任↑ 幸福↑' },
          { id: 'later', label: '再过几年', hint: '先不决定' },
          { id: 'no', label: '不领养', hint: '保持现在的家庭结构' }
        ],
        w: { adopt: 0.35, later: 0.35, no: 0.3 }
      }),
      r => {
        F.adopt = r;
        if (r === 'adopt') { L.family.childBorn.push(y + 1); L.family.kids = L.family.kids || []; L.family.kids.push({ name: '小安', gender: L.rng() < 0.5 ? 'f' : 'm', born: y + 1, adopted: true }); L.family.children = L.family.childBorn.length; L.st.h += 6; L.st.s += 5; log(L, ctx, '你们开始办理领养，家里多了一份期待。', '+'); }
        else log(L, ctx, r === 'later' ? '你们决定再过几年看看。' : '你们决定不领养，生活照旧。', '');
      });

    add('legacy', 0.02, age >= 30 && age <= 65 && y >= 1985,
      () => ({
        id: 'legacy', kicker: '人生轨迹', title: '家里有一套老房子需要处理', meta: meta(L),
        text: ['祖屋、老宅或一处旧房产需要决定去向。卖了能缓解压力，留着则是一份关系和念想。'],
        options: [
          { id: 'sell', label: '卖掉', hint: '现金↑ 老家的关系变淡' },
          { id: 'keep', label: '留着', hint: '保住念想，也有维护成本' },
          { id: 'shared', label: '和家人共同处理', hint: '分一笔钱，继续商量' }
        ],
        w: { sell: 0.4, keep: 0.3, shared: 0.3 }
      }),
      r => {
        F.legacy = r;
        if (r === 'sell') { tEarn(L, 100000 * k, 'gift'); log(L, ctx, '你卖掉了老房子，手里多了一笔钱。', '+'); }
        else if (r === 'shared') { tEarn(L, 30000 * k, 'gift'); L.st.s += 2; log(L, ctx, '你和家人共同处理了老房子，也分到了一笔钱。', ''); }
        else log(L, ctx, '你把老房子留了下来，偶尔回去看看。', '');
      });

    add('legalDispute', 0.04, !!job && age >= 25 && age <= 58 && y >= 1995,
      () => ({
        id: 'legalDispute', kicker: '人生轨迹', title: '你卷入了一场合同或劳动纠纷', meta: meta(L),
        text: ['事情不大，却要花时间和精力。仲裁、和解或放弃，结果都不只是钱。'],
        options: [
          { id: 'arbitrate', label: '仲裁或诉讼', hint: '耗时，可能拿回更多' },
          { id: 'settle', label: '协商和解', hint: '快一点，少拿一点' },
          { id: 'drop', label: '不追究了', hint: '省心，但可能吃闷亏' }
        ],
        w: { arbitrate: 0.35, settle: 0.45, drop: 0.2 }
      }),
      r => {
        F.legalDispute = r;
        if (r === 'arbitrate') { tEarn(L, 20000 * k, 'gift'); L.st.h -= 3; log(L, ctx, '你走了仲裁，最后拿回了一部分钱，也搭进去不少时间。', ''); }
        else if (r === 'settle') { tEarn(L, 8000 * k, 'gift'); log(L, ctx, '你协商和解，事情很快结束。', ''); }
        else { L.st.h -= 2; log(L, ctx, '你没有继续追究，把时间留给了别的事。', '-'); }
      });

    add('patent', 0.03, (!!job || L.phase === 'master' || L.phase === 'phd') && y >= 2000 && L.st.k >= 70,
      () => ({
        id: 'patent', kicker: '人生轨迹', title: '你的一项成果可以申请专利或版权', meta: meta(L),
        text: ['成果属于谁、怎么转化，需要做选择。授权、卖断还是公开，收益和后续影响都不同。'],
        options: [
          { id: 'license', label: '授权使用', hint: '持续有一点收入' },
          { id: 'sell', label: '一次性卖断', hint: '拿一笔确定的钱' },
          { id: 'open', label: '公开出来', hint: '名声↑ 直接收入少' }
        ],
        w: { license: 0.45, sell: 0.3, open: 0.25 }
      }),
      r => {
        F.patent = r;
        if (r === 'license') { tEarn(L, 12000 * k, 'gain'); log(L, ctx, '你授权别人使用成果，每年多了一笔收入。', '+'); }
        else if (r === 'sell') { tEarn(L, 50000 * k, 'gain'); log(L, ctx, '你把成果卖断了，拿了一笔钱。', '+'); }
        else { L.st.s += 4; L.st.k += 2; log(L, ctx, '你把成果公开，圈里不少人记住了你的名字。', '+'); }
      });

    add('viral', 0.03, y >= 2010 && age >= 20 && age <= 55,
      () => ({
        id: 'viral', kicker: '人生轨迹', title: '你因为一件事突然被很多人看见', meta: meta(L),
        text: ['关注来得快，也可能去得快。你可以借势，可以请专业的人帮忙，也可以当作没发生。'],
        options: [
          { id: 'embrace', label: '顺势做下去', hint: '收入和名声↑ 隐私↓' },
          { id: 'professional', label: '找专业团队合作', hint: '更稳，但分出一部分收益' },
          { id: 'ignore', label: '不回应', hint: '生活恢复平静' }
        ],
        w: { embrace: 0.3, professional: 0.35, ignore: 0.35 }
      }),
      r => {
        F.viral = r;
        if (r === 'embrace') { tEarn(L, 30000 * k, 'gain'); L.st.s += 3; L.st.h += 2; log(L, ctx, '你顺势做了下去，短时间多了一笔钱，也少了些隐私。', ''); }
        else if (r === 'professional') { tEarn(L, 15000 * k, 'gain'); log(L, ctx, '你找了专业团队合作，把关注变成了更稳的机会。', '+'); }
        else log(L, ctx, '你没有回应，热度很快就过去了。', '');
      });

    add('volunteer', 0.04, age >= 22 && age <= 70,
      () => ({
        id: 'volunteer', kicker: '人生轨迹', title: '一次公益行动改变了你的想法', meta: meta(L),
        text: ['你原以为只是帮一次忙，却发现自己很在意这件事。要不要长期投入，会改变你的时间和价值观。'],
        options: [
          { id: 'long', label: '长期做志愿者', hint: '人际↑ 幸福↑ 时间↓' },
          { id: 'once', label: '只帮这一次', hint: '留个念想' },
          { id: 'decline', label: '不参与', hint: '保持原来的生活' }
        ],
        w: { long: 0.35, once: 0.4, decline: 0.25 }
      }),
      r => {
        F.volunteer = r;
        if (r === 'long') { L.st.s += 6; L.st.h += 4; log(L, ctx, '你开始长期做志愿者，生活里多了一件稳定在意的事。', '+'); }
        else if (r === 'once') { L.st.s += 3; L.st.h += 2; log(L, ctx, '你帮了这一次，记了很久。', '+'); }
        else log(L, ctx, '你没有参与，生活照常继续。', '');
      });

    add('communityLead', 0.035, !!L.money.house && age >= 35 && age <= 68,
      () => ({
        id: 'communityLead', kicker: '人生轨迹', title: '邻居们推你管一点小区的事', meta: meta(L),
        text: ['业委会或社区需要有人协调。管事会花时间，也会让你和这片生活圈贴得更近。'],
        options: [
          { id: 'lead', label: '接下来做', hint: '人际↑ 时间↓ 麻烦事多' },
          { id: 'help', label: '只帮几件事', hint: '有限参与' },
          { id: 'decline', label: '不接', hint: '清静' }
        ],
        w: { lead: 0.3, help: 0.45, decline: 0.25 }
      }),
      r => {
        F.communityLead = r;
        if (r === 'lead') { L.st.s += 6; L.st.h += 3; log(L, ctx, '你成了小区里管事的人，认识的人多了，琐事也多了。', ''); }
        else if (r === 'help') { L.st.s += 3; log(L, ctx, '你帮小区办了几件事，没有把担子全接过来。', ''); }
        else log(L, ctx, '你婉拒了，继续过自己的日子。', '');
      });

    return out;
  };

  W.trajectoryWorkChoices = async function (L, ask, ctx) {
    if (!trajectoryOn(L) || L.flags.askedYear === L.year || !L.job || L.job.gap || L.job.biz) return false;
    if (!W.chance(L, 0.14)) return false;
    const events = W.trajectoryWorkEvents(L, ctx);
    if (!events.length) return false;
    const e = W.wpick(L, events, x => x.p);
    L.flags[e.id + 'Asked'] = true; L.flags.askedYear = L.year;
    const card = e.card(), r = await ask(card);
    e.apply(r, card);
    return true;
  };

  W.trajectoryRetireChoices = async function (L, ctx) {
    if (!trajectoryOn(L) || L.flags.retireMoveAsked) return false;
    L.flags.retireMoveAsked = true;
    const k = W.eraLevel ? W.eraLevel(L).inc : 1;
    const r = await ctx.ask({
      id: 'retireMove', kicker: '人生轨迹', title: '退休后，要不要换一个地方生活', meta: W.ageNow(L) + '岁 · ' + W.yearNow(L) + '年',
      text: ['终于不用按工作地点生活了。可以换个城市，也可以回乡，或者留在熟悉的地方。'],
      options: [
        { id: 'move', label: '换一座城市', hint: '生活重启，医疗和朋友圈都要重建' },
        { id: 'home', label: '回乡养老', hint: '离亲人近，医疗资源少一些' },
        { id: 'stay', label: '留在现在的城市', hint: '熟悉、方便' }
      ],
      w: { move: 0.3, home: 0.3, stay: 0.4 }
    });
    L.flags.retireMove = r;
    if (r === 'move') { const tiers = ['三四线', '二线', '新一线', '一线']; tMove(L, tiers[Math.min(tiers.length - 1, tiers.indexOf(L.cityTier) + 1)]); tSpend(L, 50000 * k, 'fun'); L.st.h += 4; log(L, ctx, '你换了城市养老，重新熟悉周边的医院、公园和菜市场。', '+'); }
    else if (r === 'home') { L.cityTier = '三四线'; L.city = L.cand.prov.name + '（家乡）'; L.workProv = L.cand.prov.name; L.st.s += 5; log(L, ctx, '你回到家乡养老，亲戚朋友就在身边。', '+'); }
    else log(L, ctx, '你留在现在的城市，熟悉的一切都还在。', '+');
    return true;
  };

  // 工作阶段每一年结束时检查的抉择。一年里最多弹一张可选的卡片，免得一局里卡片太多、超过 20 分钟。
  W.workDecisions = async function (L, ctx) {
    const A = W.ASSUME, cfg = L.cfg, job = L.job;
    if (!job) {
      if (L.flags.careerWaitUntil > L.year) return;
      return W.startCareer(L, ctx);
    }
    if (L.flags.careerWaitUntil > L.year) return;
    let asked = false;
    const ask = async card => { asked = true; L.flags.askedYear = L.year; return ctx.ask(card); };
    const locked = L.year < (L.flags.lockUntil || 0);   // 公费师范生的 6 年服务期
    W.workEvents(L, ctx);
    // 平行人生没有界面，替他们随手花点钱，和真人一样
    if (!ctx.ui && W.chance(L, 0.12)) {
      const opts = W.SPEND.filter(it => W.canSpend(L, it));
      if (opts.length) W.spend(L, W.pick(L, opts), null);
    }
    // 定下的岗位到了最低服务年限：特岗教师入编；军官、定向的乡镇医生要选走还是留
    if (job.kind === 'tegang' && L.year >= (L.flags.lockUntil || 0)) {
      job.kind = 'teacher'; job.title = '新任教师'; job.jobs = W.TEACHER_JOBS; job.level = 0; job.tag = '教师编制';
      job.salary = Math.round(W.provSmiMonthly(L) * 12 * 0.95 / 100) * 100;
      log(L, ctx, '三年服务期满，你入了编，成了乡镇中学的在编教师。', '+');
    }
    if ((job.kind === 'officer' || job.kind === 'ruraldoc') && !asked && !L.flags.lockEndAsked && L.year >= (L.flags.lockUntil || 0)) {
      L.flags.lockEndAsked = true;
      if (job.kind === 'officer') {
        // 转业：多数由国家安置到党政机关、事业单位，少数自主择业（每月有退役金，另找事做）
        const r = await ask({
          id: 'demob', kicker: '重大抉择', title: '服役期满，转业还是留队', meta: meta(L),
          text: ['你当了 ' + (L.year - job.startYear + 1) + ' 年兵，到了走或留的时候。'],
          options: [{ id: 'place', label: '转业，由国家安置', hint: '到党政机关或事业单位去，仍是有编制的' }, { id: 'free', label: '自主择业', hint: '每月有退役金，自己再找点事做' }],
          w: { place: 0.7, free: 0.3 }
        });
        const last = job.salary;
        if (r === 'place') { W.givePublicJob(L, 'civil'); L.job.salary = Math.round(last * 0.95); L.job.tag = '转业安置'; L.st.h += 3; log(L, ctx, '你转业到了地方，进了机关。', '+'); }
        else {
          const t = W.TRACK('freelance');
          L.job = { title: t.jobs[0], jobs: t.jobs, salary: Math.round(last * 0.8), base: 0, sector: 'flex', stab: 0.5, level: 0, startYear: L.year, tag: '自主择业', major: L.edu.major, track: 'freelance' };
          log(L, ctx, '你选了自主择业。每月有一笔退役金，日子自己安排。', '+');
        }
        return;
      }
      const r = await ask({
        id: 'ruralStay', kicker: '重大抉择', title: '六年满了，留在乡镇还是出去', meta: meta(L),
        text: ['定向服务的六年满了。乡镇卫生院想留你，县医院、市医院也要人。'],
        options: [{ id: 'stay', label: '留在乡镇卫生院', hint: '有编制，守着熟人' }, { id: 'move', label: '去县医院或市医院', hint: '收入高一些，要重新熬资历' }],
        w: { stay: 0.5, move: 0.5 }
      });
      job.kind = undefined;
      if (r === 'stay') { job.tag = '乡镇卫生院'; L.st.s += 3; log(L, ctx, '你留在了乡镇卫生院。', '+'); }
      else {
        job.jobs = ['住院医师', '主治医师', '副主任医师', '主任医师']; job.title = '住院医师'; job.level = 0; job.salary = Math.round(job.salary * 1.3); job.stab = 0.85;
        L.cityTier = L.cityTier === '三四线' ? '二线' : L.cityTier; L.city = W.cityOfTier(L, L.cityTier, L.cand.prov.name); L.workProv = W.CITY_PROV[L.city] || L.workProv;
        log(L, ctx, '你进了' + L.city + '的医院，从住院医师重新熬起。', '+');
      }
      return;
    }

    // 跑单是过渡：第二年起每年有三成半的机会找到一份正式工作，薪水不如从前
    const odd = job.jobs === W.ODD_JOBS;
    if ((job.jobs === W.GIG_JOBS || odd) && L.year - job.startYear >= 1 && W.chance(L, 0.35)) {
      const jobs = L.edu.major && L.edu.major.jobs ? L.edu.major.jobs : ['专员', '主管', '经理'];
      job.jobs = jobs; job.title = jobs[0]; job.sector = 'corporate'; job.stab = 0.6; job.level = 0;
      // 行当跟着头衔换（出差、受伤、风口都按它算）：头衔的阶梯能对上哪个行当就是哪个，对不上的看专业
      const byMajor = { cs: 'tech', ee: 'rd', sci: 'rd', bio: 'rd', auto: 'mfg', econ: 'finance', biz: 'sales', lang: 'media' };
      const t = W.TRACKS.find(x => (x.jobs || []).join('/') === jobs.join('/')) || W.TRACK(byMajor[(L.edu.major && L.edu.major.id) || '']);
      job.track = t ? t.id : '';
      job.salary = Math.round(W.provSmiMonthly(L) * 12 * 0.95); job.startYear = L.year;
      L.st.h += 4;
      log(L, ctx, (odd ? '打了一年多零工' : '跑了一年多单子') + '以后，你找到了一份正式工作：' + jobs[0] + '。薪水不如从前，但日子稳定了。', '+');
    }

    // 生意：每年按真实的关闭率抽一次
    if (job.biz) {
      const age = L.year + 1 - job.biz.start;
      if (W.chance(L, W.closeRate(L, age))) {
        L.flags.bizClosed = L.year;
        const canRetry = L.money.savings >= 30000;
        const r = await ctx.ask({
          id: 'bizFail', kicker: '重大抉择', title: '生意做不下去了', meta: meta(L),
          text: ['撑了 ' + age + ' 年，账上的钱撑不住了。' + (age <= 3 ? '大多数生意都倒在头三年。' : ''), '你有存款 ' + W.wan(L.money.savings) + '。'],
          options: [
            { id: 'work', label: '找一份工作', hint: '回去上班' },
            { id: 'again', label: '再来一次', hint: '换个项目重新开始，要再投五万', disabled: !canRetry },
            { id: 'free', label: '干点自由的', hint: '自由职业，收入不稳定' }
          ]
        });
        job.biz = null;
        if (r === 'again') { W.startBusiness(L, ctx, 'full'); log(L, ctx, '你不甘心，又注册了一家公司。'); }
        else if (r === 'free') { const t = W.TRACK('freelance'); job.jobs = t.jobs; job.title = t.jobs[0]; job.track = 'freelance'; job.stab = 0.4; job.salary = Math.round(W.provSmiMonthly(L) * 12 * 0.8); job.startYear = L.year; }
        else { L.job = null; await W.startCareer(L, ctx); }
        return;
      }
    }

    // 高校教职：六年后的「非升即走」考核
    if (job.tenure && !job.tenured && L.year + 1 - job.startYear >= 6) {
      const p = clamp(0.45 + ({ top2: 0.15, '985': 0.15, '211': 0.08 }[L.edu.tier] || 0) + (L.st.k - 70) / 200, 0.2, 0.8);
      if (W.chance(L, p)) {
        job.tenured = true; job.stab = 0.95; job.level = 1; job.title = '副教授'; job.salary = Math.round(job.salary * 1.2);
        log(L, ctx, '你通过了「非升即走」的考核，评上了副教授。', '+'); L.st.h += 10;
      } else {
        const r = await ctx.ask({
          id: 'tenureFail', kicker: '重大抉择', title: '考核没过，学校不再续聘', meta: meta(L),
          text: ['六年了，论文和项目还差一点。学校给你一学期的时间找下家。', '你今年 ' + W.ageNow(L) + ' 岁。'],
          options: [
            { id: 'rd', label: '去企业做研发', hint: '薪水更高，不用再写本子' },
            { id: 'faculty2', label: '去别的学校再试一次', hint: '平台低一些，再走一轮考核' },
            { id: 'postdoc', label: '再做一期博士后', hint: '缓一缓，攒成果' }
          ]
        });
        job.tenure = false;
        if (r === 'rd') {
          const t = W.TRACK('rd');
          job.jobs = t.jobs; job.title = t.jobs[0]; job.track = 'rd'; job.sector = 'corporate'; job.stab = 0.7; job.salary = Math.round(job.salary * 1.3); job.startYear = L.year;
          L.cityTier = '一线'; L.city = W.cityOfTier(L, '一线', L.cand.prov.name); L.workProv = W.CITY_PROV[L.city] || L.workProv;
        } else if (r === 'faculty2') {
          job.tenure = true; job.tenured = false; job.startYear = L.year; job.salary = Math.round(job.salary * 0.9); job.level = 0; job.title = job.jobs[0];
        } else {
          job.jobs = W.TRACK('postdoc').jobs; job.title = '博士后'; job.track = 'postdoc'; job.tempYears = 2; job.startYear = L.year; job.salary = Math.round(job.salary * 0.9);
        }
      }
      return;
    }

    // 博士后出站
    if (job.tempYears && !job.tenure && L.year + 1 - job.startYear >= job.tempYears) {
      const r = await ctx.ask({
        id: 'postdocEnd', kicker: '重大抉择', title: '博士后出站了', meta: meta(L),
        text: ['两年到了。全国高校一年新增的教学科研岗位只有三万多个，一年的博士毕业生有十一万。'],
        options: [
          { id: 'faculty', label: '应聘高校教职', hint: '能不能留下看运气和成果' },
          { id: 'rd', label: '去企业研发', hint: '薪水更高' },
          { id: 'research', label: '去科研院所', hint: '稳定' }
        ]
      });
      job.tempYears = 0;
      if (r === 'faculty' && L.age <= 38 && W.chance(L, 0.5)) {
        job.tenure = true; job.tenured = false; job.jobs = W.TRACK('faculty').jobs; job.title = job.jobs[0]; job.track = 'faculty'; job.startYear = L.year;
        log(L, ctx, '你应聘上了一所高校的教职，又开始一轮「非升即走」。', '+');
      } else if (r === 'faculty') {
        log(L, ctx, '教职没应聘上，你去了企业研发。', '-');
        const t = W.TRACK('rd'); job.jobs = t.jobs; job.title = t.jobs[0]; job.track = 'rd'; job.sector = 'corporate'; job.stab = 0.7; job.salary = Math.round(job.salary * 1.3); job.startYear = L.year;
      } else if (r === 'rd') {
        const t = W.TRACK('rd'); job.jobs = t.jobs; job.title = t.jobs[0]; job.track = 'rd'; job.sector = 'corporate'; job.stab = 0.7; job.salary = Math.round(job.salary * 1.3); job.startYear = L.year;
      } else {
        const t = W.TRACK('research'); job.jobs = t.jobs; job.title = t.jobs[0]; job.track = 'research'; job.stab = 0.85; job.startYear = L.year;
      }
      return;
    }

    // 创业：有了一些积蓄以后，总有人动过这个念头（1984 年「公司热」以前，个人做生意还没有成气候）
    if (!asked && !locked && !L.flags.startupAsked && L.year >= 1984 && L.age >= 24 && L.age <= 45 && !job.biz && !job.tenure && job.sector !== 'public' && L.money.savings >= 50000 && W.chance(L, 0.03 * (W.startupEraMult ? W.startupEraMult(L) : 1))) {
      L.flags.startupAsked = true;
      const r = await ask({
        id: 'startup', kicker: '重大抉择', title: '要不要做点自己的生意', meta: meta(L),
        text: [
          '有人找你一起做点事。你手里有 ' + W.wan(L.money.savings) + '。',
          '生意不好做：原国家工商总局追踪的企业里，头三年的当期死亡率是 1.6%、6.3%、9.0%，五年下来大约三成关了门。'
        ],
        options: [
          { id: 'quit', label: '辞职创业', hint: '先投五万；做得大的不到百分之几，但做大了就不一样' },
          { id: 'side', label: '先做个副业', hint: '不辞职，投两万，每年多一成多的收入' },
          { id: 'no', label: '不折腾', hint: '把手头的事做好' }
        ]
      });
      if (r === 'quit') { W.startBusiness(L, ctx, 'full'); log(L, ctx, '你辞了职，注册了公司。'); }
      else if (r === 'side') { L.flags.side = true; const bc = Math.min(L.money.savings, 20000); L.money.savings -= bc; W.ledgerAdd(L, 'biz', bc); log(L, ctx, '你下班以后开始做副业。'); }
      else log(L, ctx, '你想了想，还是算了。');
      return;
    }

    // 转行
    if (!asked && !L.flags.switchAsked && L.age >= 28 && L.age <= 45 && !job.biz && !job.tenure && (job.sector === 'corporate' || job.sector === 'soe') && !job.gap && W.chance(L, 0.03)) {
      L.flags.switchAsked = true;
      const all = W.eligibleTracks(L).filter(t => t.id !== job.track);
      const alt = [];
      // 有的年头能换的行当只有一两样，有几个挑几个
      while (alt.length < Math.min(2, all.length)) { const t = W.pick(L, all.filter(x => alt.indexOf(x) < 0)); alt.push(t); }
      if (alt.length) {
      const r = await ask({
        id: 'switch', kicker: '抉择', title: '想不想换个行当', meta: meta(L),
        text: ['有个朋友说，' + alt[0].name + '那行缺人。' + (alt[1] ? '另一个朋友在做' + alt[1].name + '。' : '')],
        options: alt.map((t, i) => ({ id: 't' + i, label: '转去做' + t.name, hint: (W.trackMatch(L, t) >= 1 ? '和你学的对口' : '和你学的不对口，起薪会低一些') + ' · 稳定性 ' + (t.stab >= 0.8 ? '高' : t.stab >= 0.6 ? '中' : '低') })).concat([{ id: 'no', label: '不换', hint: '继续做现在的事' }])
      });
      if (r !== 'no') {
        const t = alt[Number(r.slice(1))];
        job.jobs = t.jobs; job.title = t.jobs[0]; job.track = t.id; job.sector = t.sector; job.stab = t.stab; job.level = 0; job.startYear = L.year;
        job.salary = Math.round(job.salary * (W.trackMatch(L, t) >= 1 ? 1.05 : 0.9));
        L.flags.jobChanges = (L.flags.jobChanges || 0) + 1;
        log(L, ctx, '你换了行当，开始做' + t.jobs[0] + '。', '+'); L.st.h += 3;
      } else log(L, ctx, '你觉得现在这行还能做下去。');
      return;
      }
    }

    if (job.sector !== 'flex' && job.level < 2 && L.year > job.startYear && W.chance(L, (L.focus === 'work' ? 0.2 : 0.1) * clamp(L.st.k / 70, 0.6, 1.4) * (job.sector === 'corporate' ? 1 : 1.3) * (L.flags.ptDone ? 1.5 : 1) * (job.fast ? 1.5 : 1))) {
      job.level++; job.title = job.jobs[job.level]; job.salary = Math.round(job.salary * 1.15);
      log(L, ctx, ['你升了一级，现在是', '你被提成了', '你又往上走了一步，成了'][(L.flags.promo || 0) % 3] + job.title + '。', '+');
      L.flags.promo = (L.flags.promo || 0) + 1;
    }

    // 35 岁前，在职的人也可能动考编的念头（公务员考试 1994 年才有；2012 年以前没有朋友圈）
    if (!asked && !locked && !L.flags.civilMidAsked && L.year >= 1994 && L.age <= 34 && (job.sector === 'corporate' || job.sector === 'soe') && !job.gap && W.chance(L, 0.045)) {
      L.flags.civilMidAsked = true;
      const r = await ask({
        id: 'civilMid', kicker: '重大抉择', title: '又有人考上编制了', meta: meta(L),
        text: [
          (L.year >= 2012 ? '朋友圈里，有人晒出了体制内的录用通知。' : '单位里有人辞了职，考进了机关。') + '你今年 ' + W.ageNow(L) + ' 岁，再过几年就过了 ' + W.civilAgeLimit(L) + ' 岁的报名线。',
          '辞职备考的话，这一年的收入就没了。'
        ],
        options: [
          { id: 'quit', label: '辞职备考', hint: '最多考两年；都没考上就得重新找工作' },
          { id: 'stay', label: '不折腾了', hint: '把手头的事做好' }
        ]
      });
      if (r === 'quit') {
        L.phase = 'civil'; L.flags.civilAttempts = 1; L.flags.civilFromWork = true; L.flags.teacherExam = false; L.flags.grass = false;
        L.job = null;
        log(L, ctx, '你辞了职，报了班，开始全职备考。');
        return;
      }
      log(L, ctx, '你想了想，没有动。');
    }

    if (!asked && !locked && !L.flags.jobChange && L.age <= 35 && job.sector === 'corporate' && !job.gap && W.chance(L, (nz(W.quitRate(L.cfg.prob, L.age), 0.22) * 0.5 + (L.focus === 'learn' ? 0.06 : 0)) * (job.sector === 'soe' ? 0.5 : 1))) {
      L.flags.jobChange = true;
      const up = 0.15 + L.rng() * 0.25;
      const canMove = L.year >= 2012 && (L.flags.jobChanges || 0) >= 1 && !!job.clusterId;
      const r = await ask({
        id: 'jobchange', kicker: '重大抉择', title: '一个跳槽的机会', meta: meta(L),
        text: ['别的公司开出了高 ' + Math.round(up * 100) + '% 的薪水。', '现在的公司你待了 ' + Math.max(1, L.year - job.startYear + 1) + ' 年。', canMove ? '你已经换过一次工作，这次也可以看看要不要换城市群。' : ''].filter(Boolean),
        options: [{ id: 'go', label: '跳', hint: '收入↑ 稳定性↓' }, { id: 'stay', label: '留下', hint: '继续累积资历' }].concat(canMove ? [{ id: 'move', label: '看看别的城市群', hint: '不急着搬家，先比较各处的工作机会' }] : [])
      });
      if (r === 'go') {
        job.salary = Math.round(job.salary * (1 + up)); job.stab = Math.max(0.3, job.stab - 0.15);
        job.level = 0; job.title = job.jobs[0]; job.startYear = L.year; L.flags.jobChanges = (L.flags.jobChanges || 0) + 1;
        log(L, ctx, '你换了工作，薪水涨了。', '+'); L.st.h += 4;
      } else if (r === 'move') {
        const o = await W.chooseMarketCareer(L, ctx, { clusterId: job.clusterId, considerMove: true, kicker: '跳槽择业' });
        W.applyMarketCareer(L, o);
        L.flags.jobChanges = (L.flags.jobChanges || 0) + 1;
        log(L, ctx, '你换了工作，来到' + o.cluster + '的' + o.city + '，进入' + o.industry + '，开始做' + o.title + '。', '+'); L.st.h += 4;
      } else log(L, ctx, '你想了想，还是留下了。');
    }

    if (!asked && !L.flags.ptMaster && !L.flags.ptDone && L.year >= 2003 && L.age >= 25 && L.age <= 32 && job.sector !== 'flex' && W.chance(L, 0.05)) {
      const r = await ask({
        id: 'parttimeMaster', kicker: '重大抉择', title: '要不要读个在职研究生', meta: meta(L),
        text: ['周末上课，读三年，学费加来回的路费大约六万。', '单位里评职称、往上升的时候，学历有时用得上。'],
        options: [{ id: 'yes', label: '读', hint: '花钱花时间；以后升职的机会多一些' }, { id: 'no', label: '不读', hint: '把周末留给自己' }]
      });
      if (r === 'yes') { L.flags.ptMaster = { until: L.year + 3 }; log(L, ctx, '你报了名。周末开始泡在教室里。'); }
    }

    if (!asked && await W.expandedWorkChoices(L, ask, ctx)) return;
    if (!asked && job && !job.gap && await W.extraDecisions(L, ask, ctx)) return;
    if (!asked && await W.trajectoryWorkChoices(L, ask, ctx)) return;
    const mh = W.marriageHazard(L.cfg.prob, L.age, L.cand.gender);
    const loveP = mh != null ? Math.min(0.5, mh * 2.2) : 0.16 * (0.6 + L.st.s / 100);
    if (!L.family.partner && !L.flags.noLove && L.age >= 23 && L.age <= 40 && W.chance(L, loveP)) {
      W.makePartner(L);
      L.st.h += 6; L.st.s += 3;
      log(L, ctx, '你恋爱了。', '+');
    }

    // 刚在一起的这一年不谈婚论嫁；双方到了法定年龄、对方毕了业才谈
    if (!asked && L.family.partner && !L.family.married && L.year > L.family.since && (!W.spouseReady || W.spouseReady(L)) && !(L.flags.marryLater && L.year - L.flags.marryLater < 3) && W.chance(L, 0.45)) {
      const p = L.family.partner;
      const r = await ask({
        id: 'marriage', kicker: '重大抉择', title: '谈起结婚', meta: meta(L),
        text: ['你和' + p + (L.year - L.family.since > 0 ? '在一起快 ' + (L.year - L.family.since + 1) + ' 年了。' : '在一起几个月了。') + p + '提起了结婚的事。', L.family.spouse ? W.spouseLine(L) + '你们' + (L.family.spouse.kind === 'same' ? '是同学历。' : '学历' + (L.family.spouse.kind === 'husbandHigher' ? '丈夫高出一层。' : '妻子高出一层。')) : '', L.year >= 2010 ? '你所在的省份，平均初婚年龄大约是 ' + cfg.life.firstMarriageAge.toFixed(1) + ' 岁。' : ''].filter(Boolean),
        options: [
          { id: 'yes', label: '结婚', hint: '人际关系↑ 幸福↑ 往后的开销按一个家算' },
          { id: 'later', label: '再等等', hint: '不急' },
          { id: 'no', label: '分手', hint: '做回朋友' }
        ]
      });
      if (r === 'yes') {
        // 彩礼、嫁妆按这个省的行情，农村高两成；酒席按城市；两家的钱合在一起花，自己掏七成
        const kk = W.eraLevel ? W.eraLevel(L).inc : 1, bride = W.bridePrice(L), banquet = (W.ASSUME.brideBanquet || {})[L.cityTier] || 70000;
        const need = Math.round((L.cand.gender === 'm' ? bride + banquet : bride * 0.5 + banquet * 0.5) * 0.7 * kk);
        const cost = Math.min(L.money.savings, need);
        L.money.savings -= cost; W.ledgerAdd(L, 'wedding', cost);
        L.family.married = true; L.family.marriedYear = L.year; L.st.h += 10 + (L.family.spouse && L.family.spouse.kind === 'same' ? 1 : 0); L.st.s += 8;
        log(L, ctx, '你们结了婚。' + (cost >= 20000 * kk ? (L.cand.gender === 'm' ? '彩礼 ' + W.wan(bride * kk) + '，' : '嫁妆 ' + W.wan(bride * 0.5 * kk) + '，') + '酒席 ' + W.wan(banquet * kk) + '，两家一起凑的。' : '领了证，简单办了一桌。'), '+');
      } else if (r === 'no') { L.family.partner = null; L.family.spouse = null; L.st.h -= 10; L.st.s -= 4; log(L, ctx, '你们分开了。', '-'); }
      else {
        L.flags.marryLater = L.year;
        L.flags.marryLaterCount = (L.flags.marryLaterCount || 0) + 1;
        if (L.flags.marryLaterCount >= 3) { L.family.partner = null; L.family.spouse = null; L.st.h -= 6; L.flags.marryLaterCount = 0; log(L, ctx, '拖着拖着，你们就散了。', '-'); }
        else log(L, ctx, '你们说再等等。');
      }
    }

    const n = L.family.childBorn.length;
    const childWaited = L.flags.childWait && L.year - L.flags.childWait < 2;
    const askChild = !asked && L.family.married && !L.flags.childNo && L.age <= 39 && L.year - L.family.marriedYear >= 1 && !childWaited &&
      (n === 0 || (n === 1 && L.year - L.family.childBorn[0] >= 3 && L.age <= 37 && W.chance(L, 0.45 * W.child2Factor(L))));
    if (askChild) {
      const r = await ask({
        id: n ? 'child2' : 'child', kicker: '重大抉择', title: n ? '要不要再要一个' : '要不要孩子', meta: meta(L),
        text: [n ? '大的已经 ' + (L.year - L.family.childBorn[0]) + ' 岁了。' : '两个人的日子，过得也还行。', '把一个孩子养到 17 岁，平均要花 ' + W.wan(nz(cfg.life.childTo17, A.childCostPerYear * 18)) + '。'],
        options: n
          ? [{ id: 'yes', label: '要', hint: '热闹，也更紧' }, { id: 'no', label: '不要了', hint: '把精力放在一个孩子身上' }]
          : [{ id: 'yes', label: '要孩子', hint: '幸福↑ 人际↑ 每年多一笔开销' }, { id: 'later', label: '再过两年', hint: '不急' }, { id: 'no', label: '不要', hint: '两个人过' }]
      });
      if (r === 'yes') { L.flags.newborn = L.year + 1; L.family.childBorn.push(L.year + 1); L.st.h += 4; }
      else if (r === 'later') L.flags.childWait = L.year;
      else L.flags.childNo = true;
    }

    // 福利分房（1998 年停止实物分配）：在国营单位、机关、银行干了几年的人，由单位分房，后来房改时按成本价买下
    if (!asked && !L.money.house && L.year >= 1980 && L.year <= 1997 && L.age >= 25 && (job.sector === 'soe' || job.sector === 'public' || job.track === 'finance') && L.year - job.startYear >= 3 && W.chance(L, 0.3)) {
      L.money.house = { base: 0, value: 0, balance: 0, rate: 0, pay: 0, paid: 0, year: L.year, allocated: true };
      L.st.h += 10;
      log(L, ctx, '单位分给你一套房子。', '+');
    }

    const houseWaited = L.flags.houseWait && L.year - L.flags.houseWait < 5;
    // 买房：从「首次置业平均年龄」往前五年开始问，让买下房子的年龄和真实的平均年龄对得上。商品房是 1990 年代才有的事
    const houseFrom = Math.max(26, Math.round(nz(cfg.prob.firstHomeAge, 31) - 5));
    if (!asked && L.year >= 1992 && !L.flags.divorceRecent && !L.money.house && !L.flags.houseNo && (L.flags.houseAsks || 0) < (L.family.childBorn.some(by => L.year - by >= 2 && L.year - by <= 11) ? 3 : 2) && L.age >= houseFrom && L.age <= 50 && (L.family.married || L.age >= houseFrom + 2) && !houseWaited && W.chance(L, 0.38)) {
      L.flags.houseAsks = (L.flags.houseAsks || 0) + 1;
      // 孩子到了上学的年纪，带学区的房子要贵两成（2021 年多校划片、教师轮岗以后溢价小了）
      const schoolAge = L.family.childBorn.some(by => L.year - by >= 2 && L.year - by <= 11), schoolPremium = schoolAge && L.year >= 2010 ? (L.year <= 2021 ? 0.2 : 0.05) : 0;
      const tier = L.cityTier, price = Math.round(nz(cfg.life.priceByTier[tier], A.city[tier].price) * 89 * (1 + schoolPremium));
      // 那一年实际的房价（按 2026 年物价）：1995 年只有今天的四成，2020 年比今天还略高（W.eraLevel）
      const cost = Math.round(price * (W.eraLevel ? W.eraLevel(L).house : 1)), down = Math.round(cost * Math.max(0.2, cfg.life.down));
      // 家里能帮多少：两家里条件好的那一方出手
      const famQ = L.family.married && L.family.spouse ? Math.max(L.cand.q, L.family.spouse.q) : L.cand.q;
      const help = Math.round(down * [0, 0.1, 0.35, 0.65, 1][famQ - 1]);
      // 公积金：账户里的钱可以拿出来付首付；缴过公积金的人，一部分贷款能用利率低的公积金贷款（额度各市不同）
      const HF = W.ASSUME.fund, cpi = W.eraLevel ? (W.eraLevel(L).cpi || 1) : 1, fundBal = L.fund ? L.fund.balance : 0;
      const need = Math.max(0, down - help), useFund = Math.min(fundBal, need), fromSavings = need - useFund, loan = cost - down;
      const gjjLoan = L.flags.fundEver ? Math.min(loan, Math.round((HF.loanCap[tier] || HF.loanCap['二线']) * cpi)) : 0, gjjRate = Math.max(0.015, cfg.life.lpr - HF.rateGap);
      const pay = gjjLoan > 0 ? W.mortgagePayment(gjjLoan, gjjRate, 30) + W.mortgagePayment(loan - gjjLoan, cfg.life.lpr, 30) : W.mortgagePayment(loan, cfg.life.lpr, 30);
      const ok = L.money.savings >= fromSavings * 0.95;
      const r = await ask({
        id: 'house', kicker: '重大抉择', title: '要买自己的房子吗', meta: meta(L),
        text: [
          tier + '的房子，89 平米大约 ' + (W.thenNow ? W.thenNow(L, cost) : W.wan(cost) + ' 元') + (schoolPremium >= 0.2 ? '。孩子要上学，带学区的贵两成' : '') + '。',
          '首付 ' + W.wan(down) + '，家里能帮 ' + W.wan(help) + '，' + (useFund > 0 ? '公积金里能拿出 ' + W.wan(useFund) + '，' : '') + '你自己要出 ' + W.wan(fromSavings) + '。你现在有存款 ' + W.wan(L.money.savings) + '。',
          '剩下的 ' + W.wan(loan) + ' 贷 30 年' + (gjjLoan > 0 ? '，其中 ' + W.wan(gjjLoan) + '用公积金贷款，利率低一些' : '') + '，月供约 ' + Math.round(pay) + ' 元。'
        ],
        options: [
          { id: 'buy', label: '付首付，办房贷', hint: '幸福↑ 每个月多一笔月供', disabled: !ok },
          { id: 'no', label: '先不买', hint: '继续租房，保住存款' }
        ]
      });
      if (r === 'buy') {
        { const dc = Math.min(L.money.savings, fromSavings); L.money.savings -= dc; W.ledgerAdd(L, 'houseDown', dc + useFund); W.ledgerAdd(L, 'fundUsed', useFund); W.ledgerAdd(L, 'gift', help); }
        if (useFund > 0 && L.fund) L.fund.balance -= useFund;
        L.money.house = { base: price, value: cost, balance: loan, rate: gjjLoan > 0 ? (gjjLoan * gjjRate + (loan - gjjLoan) * cfg.life.lpr) / loan : cfg.life.lpr, gjj: gjjLoan, pay, paid: 0, year: L.year };
        // 2021 年以后的期房：有的延期交付，有的停了工（2022 年的「停贷潮」）。两年以后见分晓（career.js 的 W.lifeEvents）
        if (L.year >= 2021 && W.chance(L, 0.3)) L.flags.presale = { year: L.year, bust: W.chance(L, 0.3) };
        L.st.h += 12; log(L, ctx, '你在' + L.city + '买了房。', '+');
      } else {
        L.flags.houseWait = L.year;
        if (L.age >= 45) L.flags.houseNo = true;
        log(L, ctx, ok ? '你想了想，决定先不买。' : '首付还差一截，先不买了。');
      }
    }

    // 私家车进入家庭是 1990 年代末以后的事
    if (!asked && !L.flags.carAsked && L.year >= 1998 && L.age >= 27 && L.age <= 48 && L.money.savings >= 80000 && job.sector !== 'flex' && W.chance(L, 0.12)) {
      L.flags.carAsked = true;
      const price = Math.round((((L.cityTier === '一线' || L.cityTier === '新一线') ? 150000 : 100000) + (L.flags.license ? 0 : 5000)) * (W.eraLevel ? W.eraLevel(L).inc : 1));
      const carNote = L.cfg.prob.car && L.cfg.prob.car.per100HouseholdsUrban ? '现在城镇居民每百户大约有 ' + L.cfg.prob.car.per100HouseholdsUrban + ' 辆家用汽车。' : '';
      const r = await ask({
        id: 'car', kicker: '抉择', title: '想买辆车', meta: meta(L),
        text: ['落地大约 ' + (W.thenNow ? W.thenNow(L, price) : W.wan(price) + ' 元') + (L.flags.license ? '' : '，里面含考驾照的五千（你还没有驾照）') + '，以后每年养车还要一万多。', '你现在有存款 ' + W.wan(L.money.savings) + '。', carNote],
        options: [{ id: 'buy', label: L.flags.license ? '买' : '考个驾照，买', hint: '幸福↑ 每年多一笔养车的钱' }, { id: 'no', label: '先不买', hint: '地铁和打车也够用' }]
      });
      if (r === 'buy') { const pc = Math.min(L.money.savings, price); L.money.savings -= pc; W.ledgerAdd(L, 'carBuy', pc); L.flags.car = true; L.flags.license = true; L.st.h += 8; log(L, ctx, '你提了一辆车，周末开始往郊外跑。', '+'); }
    }

    // 被裁的年概率：以同年龄段的调查失业率为基准（失业的人里大约六成是被动离开的），没有数据时用原来的估计；
    // 过去的年份里，国企在下岗潮那几年、企业在金融危机和疫情那几年更容易被裁（era.js 的年代乘数）
    const eraMult = W.layoffEraMult ? W.layoffEraMult(L, job.sector) : 1, eraCut = eraMult > 1;
    if (((job.sector === 'corporate' && L.age >= 32 && L.age <= 56) || (job.sector === 'soe' && eraCut && L.age <= 52)) && !(L.flags.laid && L.year - L.flags.laid < 6)) {
      const ur = W.unempRate(L.cfg.prob, L.age);
      const hz = (ur != null ? ur * 0.6 : A.layoff.find(x => L.age <= x[0])[1]) * (2 - job.stab) * eraMult * (job.sector === 'soe' && !eraCut ? 0.2 : 1);
      const soeCut = job.sector === 'soe', old = L.year < 2013;
      if (W.chance(L, hz)) {
        L.flags.laid = L.year;
        // 经济补偿（2008 年《劳动合同法》起的企业职工）：每满一年补一个月工资，最多 12 年；月工资超过当地平均工资 3 倍的按 3 倍算。
        // 九十年代国企的下岗没有这个（买断工龄是另一回事）
        const sv = W.severance(L, job, soeCut), sev = sv.amount, sevMonths = sv.months;
        if (sev > 0) { L.money.savings += sev; if (L.ledger) L.ledger.gain += sev; }
        // 失业保险金：企业职工缴过失业保险的，空窗期间能领；机关里的不算
        L.flags.doleOk = job.sector !== 'public';
        // 备考是在下一年进行的，所以要按下一年是否还没过线来判断
        const limit = W.civilAgeLimit(L), canCivil = L.age + 1 <= limit;
        const r = await ask({
          id: 'layoff', kicker: '重大抉择', title: soeCut ? '厂里减员增效，你下岗了' : (job.track === 'edutrain' && L.year >= 2021 ? '「双减」来了，校区关了' : '公司调整，你的岗位没了'), meta: meta(L),
          text: [soeCut ? '厂门口贴出了名单，你的名字在上面。' : (sev > 0 ? '公司按工龄赔了 ' + sevMonths + ' 个月的工资，一共 ' + W.wan(sev) + '。到账那天，你在楼下坐了很久。' : '赔偿金到账那天，你在楼下坐了很久。'), '你有存款 ' + W.wan(L.money.savings) + '。' + (W.dole && W.dole(L) > 0 ? '往后几个月能领失业保险金。' : '')],
          options: [
            { id: 'find', label: soeCut && old ? '自谋出路' : '找下家', hint: L.age >= 40 ? '过了 40 岁，空窗会更久，薪资也会降' : '可能空窗几个月，薪资会降一点' },
            ...(L.year >= 1993 ? [{ id: 'civil', label: '去考编', hint: canCivil ? '备考一年，机会不大' : limit + ' 岁以后就不能报考了', disabled: !canCivil }] : []),
            { id: 'flex', label: '自己干点小生意', hint: '收入不稳定，时间自由' },
            { id: 'gig', label: old ? '先打零工过渡' : '先送外卖、开网约车过渡', hint: old ? '蹬三轮、摆地摊、给人看摊，干一天有一天的钱' : '门槛低，干一天有一天的钱' },
            { id: 'rest', label: '先歇一年', hint: '存款撑一年' }
          ]
        });
        // 补偿金这件事留在纪事里（卡片上的字不进纪事）
        if (sev > 0) log(L, ctx, '公司按工龄赔了 ' + sevMonths + ' 个月的工资，一共 ' + W.wan(sev) + ' 元。', '+');
        if (r === 'find') {
          job.gap = 1; L.flags.gapFind = true; L.flags.gapSalary = (L.age >= 40 ? 0.82 : 0.9);
          log(L, ctx, '你开始投简历。' + (W.dole && W.dole(L) > 0 ? '办了失业登记，往后几个月每月能领失业保险金。' : ''), '-', null, 3); L.st.h -= 4;
        } else if (r === 'civil' && canCivil) {
          L.phase = 'civil'; L.flags.civilAttempts = 1; L.flags.civilFromWork = true; L.flags.teacherExam = false; L.job = null;
          log(L, ctx, '你决定去考编。');
        } else if (r === 'flex') {
          W.startBusiness(L, ctx, 'full');
          log(L, ctx, '你拿出积蓄，盘了个小门面，开始自己干。');
        } else if (r === 'gig') {
          const gigs = old ? W.ODD_JOBS : W.GIG_JOBS;
          job.sector = 'flex'; job.stab = 0.3; job.jobs = gigs; job.title = gigs[0]; job.level = 0; job.track = old ? 'odd' : 'gig';
          job.salary = Math.round(W.provSmiMonthly(L) * 12 * 0.8); job.startYear = L.year;
          L.st.h -= 6; log(L, ctx, old ? '你蹬起了三轮，给人看摊、搬货，干一天有一天的钱。' : '你在平台上注册了账号，开始跑单。', '-');
        } else { L.phase = 'gap'; L.flags.afterRest = true; log(L, ctx, '你决定先歇一年。' + (W.dole && W.dole(L) > 0 ? '办了失业登记，往后几个月每月能领失业保险金。' : '')); }
        return;
      }
    }

    const alive = [];
    if (!L.flags.lostFather) alive.push('父亲');
    if (!L.flags.lostMother) alive.push('母亲');
    if (!asked && !L.flags.parentIll && alive.length && L.age >= 44 && L.age <= 56 && W.chance(L, 0.22)) {
      L.flags.parentIll = L.year;
      const who = W.pick(L, alive);
      const r = await ask({
        id: 'parents', kicker: '重大抉择', title: who + '住院了', meta: meta(L),
        text: [who + '在老家的医院住了下来。医生说，要看后续的治疗。', '你有存款 ' + W.wan(L.money.savings) + '。'],
        options: [
          { id: 'full', label: '全力治疗', hint: '花一笔大的钱' },
          { id: 'money', label: '寄钱回去', hint: '出钱，人继续在外面' },
          { id: 'home', label: '回老家照顾一段时间', hint: '工作受影响' }
        ]
      });
      if (r === 'full') { const fc = Math.min(L.money.savings, 80000 * (W.eraLevel ? W.eraLevel(L).inc : 1)); L.money.savings -= fc; W.ledgerAdd(L, 'parents', fc); L.st.s += 6; L.st.h -= 6; log(L, ctx, '你把能用的办法都用上了。', '-'); }
      else if (r === 'money') { const fc = Math.min(L.money.savings, 30000 * (W.eraLevel ? W.eraLevel(L).inc : 1)); L.money.savings -= fc; W.ledgerAdd(L, 'parents', fc); L.st.s += 2; L.st.h -= 3; log(L, ctx, '钱寄回去了，人没能回去。'); }
      else { job.gap = 1; L.st.s += 8; L.st.h -= 4; L.st.he -= 2; log(L, ctx, '你请了长假回老家。', '-'); }
    }
    // 父母过了八十岁、走不动了：在家照顾、请护工，还是送养老院（一生问一回；以后每年都有照护的花销或收入的损失，见 W.careCost）
    const pa = [];
    if (!L.flags.lostFather && L.age + 28 >= W.ASSUME.elderCare.fromAge) pa.push('父亲');
    if (!L.flags.lostMother && L.age + 26 >= W.ASSUME.elderCare.fromAge) pa.push('母亲');
    if (!asked && !L.flags.careAsked && pa.length) {
      L.flags.careAsked = true;
      const who = pa.join('和'), E = W.ASSUME.elderCare;
      const r = await ask({
        id: 'care', kicker: '重大抉择', title: who + '走不动了', meta: meta(L),
        text: [who + '过了八十岁，吃饭、上厕所都要人帮。' + (L.cand.only ? '你是独生子女，这件事没人分担。' : '你和兄弟姐妹商量着来。'), '你有存款 ' + W.wan(L.money.savings) + '。'],
        options: [
          { id: 'home', label: '留在身边自己照顾', hint: '工作受影响，收入打八折' },
          { id: 'nurse', label: '请个护工', hint: '一年三四万' + (L.cand.only ? '' : '，和兄弟姐妹分摊') },
          { id: 'home-inst', label: '送养老院', hint: '一年六万上下，心里不好受' }
        ],
        w: { home: 0.35, nurse: 0.4, 'home-inst': 0.25 }
      });
      L.flags.care = r; L.st.h -= 5;
      log(L, ctx, r === 'home' ? '你把' + who + '接到了身边，两头跑。' : r === 'nurse' ? '你请了个住家护工，隔天回去看一趟。' : '你把' + who + '送进了养老院，周末去陪半天。', '-');
      return;
    }

    // 婚姻危机出现的频率：让「危机 × 离婚占比」约等于真实的年离婚概率（离婚登记 ÷ 已婚夫妻数）
    const DV = L.cfg.prob.divorce || {};
    const dYears = DV.registrations ? Object.keys(DV.registrations).filter(y => DV.registrations[y]).sort() : [];
    const divorceHazard = (dYears.length && DV.marriedCouples) ? DV.registrations[dYears[dYears.length - 1]] / DV.marriedCouples : null;
    const crisisP = divorceHazard != null ? divorceHazard / 0.3 : 0.03;
    if (!asked && L.family.married && L.age >= 28 && L.age <= 50 && W.chance(L, crisisP * ((L.st.h < 60 || L.focus === 'work') ? 1.6 : 1) * W.divorceRiskMult(L))) {
      const r = await ask({
        id: 'marriageCrisis', kicker: '重大抉择', title: '家里吵得厉害', meta: meta(L),
        text: ['为钱、为孩子、为一些说不清的旧账，你们已经冷战了一个月。'],
        options: [
          { id: 'fix', label: '多花时间陪家人', hint: '往后两年把重心放回家里' },
          { id: 'stay', label: '就这样过', hint: '谁也不先开口' },
          { id: 'divorce', label: '离婚', hint: '财产分一半，一个人过' }
        ]
      });
      if (r === 'fix') { L.flags.familyUntil = L.year + 2; L.st.s += 6; L.st.h += 3; log(L, ctx, '你推掉了几个饭局，周末开始在家做饭。', '+'); }
      else if (r === 'divorce') {
        let sold = '';
        // 单位分的房子还是单位的，离婚时不存在卖房分钱
        if (L.money.house && !(L.money.house.allocated && !L.money.house.bought)) {
          sold = '房子卖了，还完贷款的钱一人一半。';
          { const eq = Math.max(0, (W.houseValue ? W.houseValue(L) : L.money.house.value) - L.money.house.balance), half = Math.round(eq / 2);
          L.money.savings += half; if (L.ledger) W.ledgerAdd(L, 'loss', Math.max(0, eq - half)); W.houseSold(L, half); }
          L.money.house = null; L.flags.houseNo = true;
        }
        // 孩子八成跟母亲：不带孩子的一方每月给抚养费（收入的两成），到最小的孩子 18 岁；带孩子的收到对方给的
        const minors = L.family.childBorn.filter(by => L.year - by < 18);
        if (minors.length) {
          const withMother = W.chance(L, W.ASSUME.childSupport.motherCustody), withMe = (L.cand.gender === 'f') === withMother;
          L.flags.support = { n: minors.length, until: Math.max.apply(null, minors) + 18, pay: !withMe };
          log(L, ctx, withMe ? '孩子跟着你，对方每月给抚养费。' : '孩子跟了对方，你每月给抚养费。', '');
        }
        L.family.married = false; L.family.partner = null; L.family.spouse = null; L.flags.divorced = L.year; L.flags.divorceRecent = L.year;
        { const sv = L.money.savings; L.money.savings = Math.round(sv * 0.7); W.ledgerAdd(L, 'loss', sv - L.money.savings); }
        // 婚后缴的公积金是两个人的
        if (L.fund && L.fund.balance > 0) L.fund.balance = Math.round(L.fund.balance / 2);
        L.st.h -= 12; L.st.s -= 8;
        log(L, ctx, '你们把婚离了。' + (sold || '存款一人一半。'), '-');
      } else { L.st.h -= 5; L.st.s -= 4; log(L, ctx, '谁也没先开口。日子还是这样过。', '-'); }
    }

    if (!asked && !L.flags.healthScare && L.age >= 40 && L.st.he < 62 && W.chance(L, 0.3)) {
      L.flags.healthScare = L.year;
      const r = await ask({
        id: 'health', kicker: '重大抉择', title: '体检报告上有几个箭头', meta: meta(L),
        text: ['医生建议进一步检查。'],
        options: [
          { id: 'treat', label: '认真检查、治疗', hint: '花一笔钱，把身体当回事' },
          { id: 'wait', label: '先观察观察', hint: '忙过这阵再说' }
        ]
      });
      if (r === 'treat') {
        { const hc = Math.min(L.money.savings, 15000 * (W.eraLevel ? W.eraLevel(L).inc : 1)); L.money.savings -= hc; W.ledgerAdd(L, 'medical', hc); } L.st.he += 8; L.st.h += 2;
        // 抽了烟的约三成把烟停了，喝了酒的约五成把酒停了（模型设定）
        const qs = !!L.flags.smoke && W.chance(L, 0.3), qd = !!L.flags.drink && W.chance(L, 0.5);
        if (qs) { L.flags.quitSmoke = L.year; L.flags.smoke = 0; }
        if (qd) { L.flags.quitDrink = L.year; L.flags.drink = 0; }
        log(L, ctx, qs && qd ? '你把烟酒都停了，按时去复查。' : qs ? '你把烟戒了，按时去复查。' : qd ? '你把酒戒了，按时去复查。' : '你按时去复查，把医生叮嘱的都记了下来。', '+');
      }
      else { L.st.he -= 10; L.st.h -= 3; log(L, ctx, '报告被你塞进了抽屉。', '-'); }
    }

    // 弹性退休 2025 年才实施：在那以前到退休年龄的人不问。按主循环里记下的年龄问（临近退休换了工作性质的人，照原来的年龄退）。
    // 提前 3 年的人要在「还差 4 岁到退休年龄」的那一格末尾停下来才正好早 3 年，所以提前一年问
    const base = L.retireBase != null ? L.retireBase : W.retireAgeFor(L);
    if (!L.flags.elasticAsked && L.year + 3 >= 2025 && L.age >= base - 4) {
      L.flags.elasticAsked = true;
      const r = await ctx.ask({
        id: 'elastic', kicker: '重大抉择', title: '离退休年龄不远了', meta: meta(L),
        text: ['按规定，你可以弹性提前退休，最多 3 年，但不能低于原来的法定退休年龄；也可以和单位商量多干几年。'],
        options: [
          { id: 'on', label: '到点就退', hint: '按新的法定年龄退休' },
          { id: 'early', label: '弹性提前 3 年', hint: '养老金会少一些' },
          { id: 'late', label: '多干 3 年', hint: '多缴多得，养老金多一些' }
        ]
      });
      const orig = L.cand.gender === 'm' ? 60 : base === cfg.ret.retire.fWhite ? 55 : 50;
      // 提前的年数不能多过：规定的最多 3 年、延迟退休新加的那些年、还没走完的格子（在某一格的末尾选提前，最早也只能在这一格走完以后退，也就是从下一岁起算）
      if (r === 'early') L.elastic = -Math.min(nz(cfg.ret.elasticEarlier, 3), Math.max(0, base - orig), Math.max(0, base - L.age - 1));
      else if (r === 'late') L.elastic = Math.min(nz(cfg.ret.elasticLater, 3), 3);
      else L.elastic = 0;
      log(L, ctx, r === 'early' ? '你申请了弹性提前退休。' : r === 'late' ? '你和单位说好，把退休时间延后三年。' : '你打算到点就退。');
    }
  };

  // ---------- 工作上的几样事：考证、外派、远程办公、体制内的去留、买保险、超龄进不了工地 ----------
  // ask 是 workDecisions 里的那个（这一年问过就不再问）；返回 true 说明这一年问了卡片
  const CERTS = {
    bar: { name: '法律职业资格证书', pass: 0.14, gain: 1.25, why: '法考的通过率一成多。有了它才能做律师、当法官和检察官。' },
    cpa: { name: '注册会计师', pass: 0.2, gain: 1.2, why: '专业阶段六科，一年过几科就算顺利。会计师事务所和财务岗位认它。' },
    build: { name: '一级建造师', pass: 0.1, gain: 1.15, why: '通过率一成上下。工地上当项目负责人要有它。' },
    soft: { name: '软考（中级）', pass: 0.27, gain: 1.08, why: '软件设计师这些，评职称、落户有些地方用得上。' },
    teach: { name: '教师资格证', pass: 0.4, gain: 1.0, why: '笔试加面试，通过率四成上下。有了它才能考教师编。' }
  };
  // 这个人该考哪个证：看学的和干的
  W.CERT_FOR = function (L) {
    const m = L.edu.major && L.edu.major.id, t = L.job && L.job.track;
    if (m === 'law' || t === 'law') return CERTS.bar;
    if (m === 'econ' || m === 'biz' || t === 'finance') return CERTS.cpa;
    if (m === 'civil' || t === 'build') return CERTS.build;
    if (m === 'cs' || m === 'ee' || t === 'tech' || t === 'rd') return CERTS.soft;
    if (L.edu.level === 'bachelor' && m && m !== 'teach') return CERTS.teach;
    return null;
  };
  W.extraDecisions = async function (L, ask, ctx) {
    const job = L.job, F = L.flags, y = L.year;
    if (!job || job.gap || job.biz) return false;
    // 超龄进不了工地：2021 年起多地清退 60 岁以上男性、50 岁以上女性农民工
    const heavy = ['build', 'mfg', 'skilled', 'worker', 'plant'].indexOf(job.track) >= 0;
    if (y >= 2021 && heavy && L.edu.level === 'highschool' && L.age >= (L.cand.gender === 'm' ? 60 : 50) && !F.tooOld) {
      F.tooOld = true;
      job.jobs = ['保安', '保洁', '零工']; job.title = L.cand.gender === 'm' ? '保安' : '保洁'; job.track = 'odd'; job.sector = 'flex'; job.stab = 0.5; job.level = 0; job.startYear = y;
      job.salary = Math.round(job.salary * 0.55);
      log(L, ctx, '工地上开始清退超龄的农民工。你年纪到了，回不了工地，找了个' + job.title + '的活。', '-');
    }
    // 考证
    const cert = W.CERT_FOR(L);
    if (cert && !F.certAsked && L.age >= 23 && L.age <= 38 && job.sector !== 'public' && W.chance(L, 0.05)) {
      F.certAsked = true;
      const r = await ask({
        id: 'cert', kicker: '抉择', title: '要不要考个' + cert.name, meta: meta(L),
        text: [cert.why, '备考要花上大半年。'],
        options: [{ id: 'yes', label: '考', hint: '知识↑ 健康↓ 花两千块' }, { id: 'no', label: '先不考', hint: '把手头的事做好' }],
        w: { yes: 0.4, no: 0.6 }
      });
      if (r === 'yes') {
        L.st.k += 3; L.st.he -= 1; { const cc = Math.min(L.money.savings, 2000 * (W.eraLevel ? W.eraLevel(L).inc : 1)); L.money.savings -= cc; W.ledgerAdd(L, 'study', cc); }
        if (W.chance(L, cert.pass)) { F.cert = cert.name; job.salary = Math.round(job.salary * cert.gain); log(L, ctx, cert.name + '考过了。' + (cert.gain > 1 ? '跳槽、加薪都有了底气。' : ''), '+'); L.st.h += 4; }
        else log(L, ctx, cert.name + '没考过。', '-');
      }
      return true;
    }
    // 外派：「一带一路」上的工程和工厂，一去两三年，补贴是工资的一倍多
    if (y >= 2013 && !F.expatAsked && L.age >= 25 && L.age <= 45 && (job.sector === 'soe' || job.sector === 'corporate') && ['build', 'mfg', 'rd', 'tech'].indexOf(job.track) >= 0 && W.chance(L, 0.02)) {
      F.expatAsked = true;
      const r = await ask({
        id: 'expat', kicker: '重大抉择', title: '公司要派人去海外的项目', meta: meta(L),
        text: ['海外的工程、工厂缺人，一去两三年，补贴是工资的一倍多。', '家里的事只能靠另一半。'],
        options: [{ id: 'go', label: '去', hint: '收入 ×1.6 · 幸福↓ 人际↓' }, { id: 'no', label: '不去', hint: '守着家里' }],
        w: { go: 0.3, no: 0.7 }
      });
      if (r === 'go') { F.expat = { from: y, until: y + 3 }; L.st.h -= 3; L.st.s -= 3; log(L, ctx, '你被派去了海外的项目。', '+'); }
      else log(L, ctx, '你想了想，没有报名。');
      return true;
    }
    // 远程办公（2020 年起）
    if (y >= 2020 && !F.remoteAsked && L.age <= 45 && ['tech', 'rd', 'media', 'selfmedia', 'freelance'].indexOf(job.track) >= 0 && W.chance(L, 0.06)) {
      F.remoteAsked = true;
      const r = await ask({
        id: 'remote', kicker: '抉择', title: '公司允许远程办公了', meta: meta(L),
        text: ['疫情以后，公司说一周有几天可以在家办公。'],
        options: [{ id: 'yes', label: '多数时间在家办公', hint: '幸福↑ 人际↓' }, { id: 'no', label: '照常去公司', hint: '见着同事踏实' }],
        w: { yes: 0.45, no: 0.55 }
      });
      if (r === 'yes') { F.remote = true; log(L, ctx, '你把书桌收拾出来，多数时间在家办公了。', '+'); }
      else log(L, ctx, '你还是天天去公司。');
      return true;
    }
    if (job.sector === 'public' && !job.tenure) {
      // 体制内的辞职下海（1992 年、2015 年前后各有一阵）和遴选
      if (y >= 1992 && y <= 2015 && !F.govLeaveAsked && L.age <= 40 && W.chance(L, 0.01)) {
        F.govLeaveAsked = true;
        const r = await ask({
          id: 'leaveGov', kicker: '重大抉择', title: y < 2000 ? '有人辞了公职去南方' : '有人辞了公职「下海」', meta: meta(L),
          text: [y < 2000 ? '报纸上说南边的机关干部辞职「下海」，一两年就开了上公司。' : '朋友圈里，辞了公职去企业、自己做生意的人越来越多了。', '机关里的日子一眼看得到头。'],
          options: [{ id: 'go', label: '辞职下海', hint: '收入看运气，没了编制' }, { id: 'stay', label: '留在机关', hint: '稳当' }],
          w: { go: 0.15, stay: 0.85 }
        });
        if (r === 'go') { W.startBusiness(L, ctx, 'full'); L.flags.govLeft = y; log(L, ctx, '你辞了公职，下了海。', '+'); }
        else log(L, ctx, '你想了想，还是留在了机关。');
        return true;
      }
      if (y >= 2012 && !F.selectAsked && y - job.startYear >= 3 && job.level < 2 && L.age <= 35 && W.chance(L, 0.03)) {
        F.selectAsked = true;
        const r = await ask({
          id: 'select', kicker: '重大抉择', title: '上级机关公开遴选', meta: meta(L),
          text: ['省里、中央的机关面向基层公开遴选，考上了就上调。'],
          options: [{ id: 'yes', label: '报名', hint: '考上的不到两成' }, { id: 'no', label: '不报', hint: '留在现在的岗位' }],
          w: { yes: 0.3, no: 0.7 }
        });
        if (r === 'yes') {
          if (W.chance(L, 0.2)) { job.level++; job.title = job.jobs[job.level]; job.salary = Math.round(job.salary * 1.25); L.st.h += 6; log(L, ctx, '遴选考上了，你调到了上级机关。', '+'); }
          else log(L, ctx, '遴选没考上。', '-');
        } else log(L, ctx, '你没有报名。');
        return true;
      }
    }
    // 商业保险：重疾险加百万医疗险，一年六千上下
    if (!F.insureAsked && L.age >= 26 && L.age <= 45 && L.money.savings >= 30000 * (W.eraLevel ? W.eraLevel(L).inc : 1) && W.chance(L, 0.04)) {
      F.insureAsked = true;
      const r = await ask({
        id: 'insure', kicker: '抉择', title: '有人向你推荐保险', meta: meta(L),
        text: ['重疾险加百万医疗险，一年六千多，缴二十年；真得了大病，重疾险一次赔三十万，住院的医疗费扣掉一万以后都能报。'],
        options: [{ id: 'yes', label: '买', hint: '每年多一笔保费，大病时有底气' }, { id: 'no', label: '先不买', hint: '以后再说' }],
        w: { yes: 0.35, no: 0.65 }
      });
      if (r === 'yes') { F.insure = y; log(L, ctx, '你给自己配了一份重疾险和百万医疗险。', '+'); }
      else log(L, ctx, '你想了想，没有买。');
      return true;
    }
    return false;
  };
})(window.D750);

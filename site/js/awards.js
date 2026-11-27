window.D750 = window.D750 || {};
(function (W) {
  // ---------- 成就、称号、账单：都只看报告对象 r（刚走完的这一段，或者往届纪录里的那一份） ----------
  const tag = (r, t) => (r.tags || []).indexOf(t) >= 0;
  const said = (r, re) => (r.log || []).some(x => re.test(x.text));
  const times = (r, re) => (r.log || []).filter(x => re.test(x.text)).length;
  const yearsIn = (r, city) => (r.series || []).filter(x => x.city === city).length;
  const marriedAge = r => { const x = (r.log || []).find(e => /你们结了婚/.test(e.text)); return x ? x.age : null; };
  const lastProv = r => { const s = r.series || [], x = s[s.length - 1]; return x ? x.cityProv || '' : ''; };
  // 在外省工作过（只在老家省里上学的算不上闯过）
  const workedAway = r => (r.series || []).some(x => x.phase === 'work' && x.cityProv && x.cityProv !== r.prov);
  // 去过几个省（回家不算）
  const provincesSeen = r => { const s = {}; for (const t of r.trips || []) { if (t.kind === 'home' || t.kind === 'abroad') continue; const p = t.prov || (W.CITY_PROV && W.CITY_PROV[t.city]); if (p) s[p] = 1; } return Object.keys(s); };
  const LAID = /你开始投简历|开始跑单|蹬起了三轮|决定先歇一年|你决定去考编|盘了个小门面/;
  const WAVE = ['下过海', '闯过海南', '买过认购证', '赶上入世做外贸', '开过网店', '做过自媒体', '拍过短视频', '赶上新能源', '赶上人工智能', '用 AI 做过副业'];
  const waves = r => (r.tags || []).filter(t => WAVE.indexOf(t) >= 0).length;
  const EVER_HOUSE = /买了房|单位分给你一套房子|房改了/;

  // 成就：正经的和怪的都有。desc 是解锁条件
  W.ACHIEVEMENTS = [
    { id: 'ironbowl', name: '铁饭碗', desc: '在机关事业单位干满 25 年到退休', test: r => r.sector === 'public' && r.workYears >= 25 },
    { id: 'wave2', name: '时代弄潮儿', desc: '赶上过两次风口', test: r => waves(r) >= 2 },
    { id: 'wave1', name: '站在风口上', desc: '赶上过一次风口', test: r => waves(r) >= 1 },
    { id: 'hainan', name: '闯海人', desc: '1988 年渡过琼州海峡', test: r => said(r, /渡过琼州海峡/) },
    { id: 'shenzhen', name: '南下的人', desc: '辞了差事上了南下的火车', test: r => said(r, /上了南下的火车/) },
    { id: 'govsea', name: '辞官下海', desc: '辞了公职去做生意', test: r => said(r, /你辞了公职/) },
    { id: 'allin', name: '一分不剩', desc: '赌输光过积蓄', test: r => tag(r, '赌输光过积蓄') },
    { id: 'quitsmoke', name: '说戒就戒', desc: '把烟戒了', test: r => tag(r, '戒过烟') },
    { id: 'smoketill', name: '抽到退休', desc: '成了烟民，一直抽到退休', test: r => said(r, /开始自己买烟/) && !tag(r, '戒过烟') },
    { id: 'booze', name: '应酬之王', desc: '为喝酒的事家里吵了三回以上', test: r => times(r, /为喝酒的事，你们又吵了一架/) >= 3 },
    { id: 'triple', name: '烟酒赌全沾', desc: '抽烟、喝大酒、上赌桌一样没落下', test: r => said(r, /开始自己买烟/) && said(r, /又吵了一架/) && said(r, /把它赢回来/) },
    { id: 'htnbooze', name: '医嘱是什么', desc: '查出高血压，酒照喝', test: r => said(r, /查出高血压/) && said(r, /又吵了一架/) },
    { id: 'bp', name: '北漂十年', desc: '在北京干了十年以上', test: r => yearsIn(r, '北京') >= 10 },
    { id: 'hp', name: '沪漂十年', desc: '在上海干了十年以上', test: r => yearsIn(r, '上海') >= 10 },
    { id: 'sp', name: '深漂十年', desc: '在深圳干了十年以上', test: r => yearsIn(r, '深圳') >= 10 },
    { id: 'boomerang', name: '绕了一圈回到起点', desc: '在外面闯过，最后住回老家的省', test: r => !!lastProv(r) && lastProv(r) === r.prov && workedAway(r) },
    { id: 'hometown', name: '守家在地', desc: '一辈子没离开老家的省工作', test: r => r.workYears >= 20 && !workedAway(r) },
    { id: 'homebody', name: '一生没出过远门', desc: '没旅游、没出差、没出过境', test: r => !!r.travel && !r.travel.tour && !r.travel.biz && !(r.abroad || []).length },
    { id: 'china20', name: '走了大半个中国', desc: '去过 20 个省', test: r => provincesSeen(r).length >= 20 },
    { id: 'abroad3', name: '世界那么大', desc: '出境游三次以上', test: r => (r.abroad || []).reduce((a, x) => a + x.n, 0) >= 3 },
    { id: 'carhouse', name: '有车有房', desc: '买了房，也买了车', test: r => !!r.house && tag(r, '有车') },
    { id: 'nodebt', name: '无贷一身轻', desc: '一生没贷过款', test: r => !r.house && !(r.debt > 0) && !said(r, /助学贷款|买了房|房改了/) },
    { id: 'renttill', name: '无恒产者', desc: '干到退休，一直没买过房', test: r => r.workYears >= 25 && !said(r, EVER_HOUSE) },
    { id: 'dink', name: '丁克', desc: '结了婚，没要孩子', test: r => !!r.married && !r.children },
    { id: 'manykids', name: '儿女成群', desc: '三个以上的孩子', test: r => r.children >= 3 },
    { id: 'latewed', name: '不慌不忙', desc: '35 岁以后才结婚', test: r => { const a = marriedAge(r); return a != null && a >= 35; } },
    { id: 'phd', name: '读到头了', desc: '博士毕业', test: r => r.levelName === '博士' },
    { id: 'award', name: '拿过国赛的奖', desc: '大学里在国家级比赛里拿了奖', test: r => !!r.awardNat },
    { id: 'star', name: '社团骨干', desc: '在社团里出过一次风头', test: r => !!r.clubStar },
    { id: 'selfmade', name: '白手起家', desc: '家境后 40%，退休时净资产过 500 万', test: r => r.q <= 2 && r.netWorth >= 5000000 },
    { id: 'tenm', name: '千万身家', desc: '退休时净资产过 1000 万', test: r => r.netWorth >= 10000000 },
    { id: 'm2', name: '两百万存款', desc: '退休时存款过 200 万', test: r => r.savings >= 2000000 },
    { id: 'broke', name: '赤手空拳', desc: '退休时存款不到 1 万，也没有房', test: r => r.savings < 10000 && !r.house },
    { id: 'laid1', name: '被优化过', desc: '被裁或者下岗过', test: r => times(r, LAID) >= 1 },
    { id: 'laid3', name: '裁员幸存者', desc: '被裁、下岗三次以上', test: r => times(r, LAID) >= 3 },
    { id: 'hopper', name: '跳槽狂人', desc: '换了五次以上工作', test: r => r.jobChanges >= 5 },
    { id: 'onetrack', name: '一条道走到黑', desc: '三十年没换过工作', test: r => r.jobChanges === 0 && r.workYears >= 30 },
    { id: 'all40', name: '全勤四十年', desc: '缴了 42 年养老保险', test: r => r.pensionYears >= 42 },
    { id: 'silver', name: '银婚', desc: '一段婚姻走过 25 年', test: r => { const a = marriedAge(r); return a != null && r.retireAge - a >= 25 && !!r.married; } },
    { id: 'divorce', name: '离过婚', desc: '结过婚，后来离了', test: r => !!r.divorced },
    { id: 'gk3', name: '考了三次高考', desc: '复读过两年', test: r => times(r, /第二年出分/) >= 2 },
    { id: 'comeback', name: '逆袭', desc: '复读一年提了 100 分以上', test: r => r.firstScore != null && r.score - r.firstScore >= 100 },
    { id: 'full', name: '状元之才', desc: '考了满分', test: r => r.score != null && r.score === r.fullMark },
    { id: 'scam3', name: '骗子最爱', desc: '被骗三次以上', test: r => (r.mishaps || []).filter(x => x.kind === 'fraud').length >= 3 },
    { id: 'sickly', name: '医院常客', desc: '住过四次以上院', test: r => (r.mishaps || []).filter(x => x.kind === 'hospital').length >= 4 },
    { id: 'bankcard', name: '卡借出去了', desc: '出借银行卡被处理过', test: r => said(r, /帮助信息网络犯罪活动/) },
    { id: 'lasik', name: '重见光明', desc: '做了近视手术', test: r => said(r, /近视手术/) },
    { id: 'cancer', name: '带癌退休', desc: '查出癌症，照样干到退休', test: r => said(r, /是癌症|一查是肺癌/) },
    { id: 'early', name: '提前撤退', desc: '弹性提前退休', test: r => r.elastic < 0 },
    { id: 'late', name: '站好最后一班岗', desc: '多干了三年', test: r => r.elastic > 0 },
    { id: 'haigui', name: '海归', desc: '出国读过书', test: r => (r.series || []).some(x => x.phase === 'abroad') },
    { id: 'police', name: '穿上警服', desc: '警校出身，当了警察', test: r => tag(r, '警校出身') },
    { id: 'officer', name: '军官转业', desc: '军校出身，服役期满转业', test: r => said(r, /转业到了地方|自主择业/) },
    { id: 'xuandiao', name: '选调生', desc: '应届毕业考上了选调生', test: r => tag(r, '选调生') },
    { id: 'tegang', name: '特岗教师', desc: '去乡镇学校教了三年', test: r => tag(r, '特岗教师') },
    { id: 'veteran', name: '退伍老兵', desc: '大学期间去当过兵', test: r => tag(r, '退伍') },
    { id: 'gongfei', name: '公费师范生', desc: '读的是公费师范生', test: r => tag(r, '公费师范生') },
    { id: 'cross', name: '换了赛道', desc: '跨专业读了研', test: r => tag(r, '跨专业读研') },
    { id: 'wenti', name: '天选之子', desc: '买的期房停了工', test: r => said(r, /楼盘停工了/) },
    { id: 'lucky', name: '锦鲤', desc: '彩票中过奖', test: r => said(r, /中了个四等奖|中了个末等奖/) }
  ];
  W.achievementList = function (r) { return W.ACHIEVEMENTS.filter(a => { try { return !!r && a.test(r); } catch (e) { return false; } }); };
  W.mergeAchievementIds = function (known, unlocked) {
    const valid = new Set(W.ACHIEVEMENTS.map(a => a.id));
    const ids = Array.isArray(known) ? known.filter(id => valid.has(id)) : [];
    const merged = Array.from(new Set(ids)), added = [];
    for (const id of Array.isArray(unlocked) ? unlocked : []) {
      if (!valid.has(id) || merged.indexOf(id) >= 0) continue;
      merged.push(id);
      added.push(id);
    }
    return { ids: merged, added };
  };

  // 称号：按先后顺序，第一条对得上的
  const TITLES = [
    ['闯海人', r => said(r, /渡过琼州海峡/), '1988 年去闯了海南'],
    ['时代弄潮儿', r => waves(r) >= 2, '赶上过两次风口'],
    ['辞官下海的人', r => said(r, /你辞了公职/), '扔了铁饭碗去做生意'],
    ['南下的人', r => said(r, /上了南下的火车/), '当年去了深圳'],
    ['人民警察', r => tag(r, '警校出身'), '警校出身'],
    ['转业军官', r => said(r, /转业到了地方|自主择业/), '从部队回到了地方'],
    ['选调生', r => tag(r, '选调生'), '从基层干起的选调生'],
    ['特岗教师', r => tag(r, '特岗教师'), '在乡镇学校教过书'],
    ['千万身家', r => r.netWorth >= 10000000, '攒下了千万家产'],
    ['白手起家', r => r.q <= 2 && r.netWorth >= 5000000, '家里没帮上什么忙，自己攒出了一份家业'],
    ['逆袭的人', r => r.firstScore != null && r.score - r.firstScore >= 100, '复读一年提了上百分'],
    ['高校老师', r => /讲师|教授|副教授/.test(r.jobTitle || ''), '在大学里教书做研究'],
    ['白衣天使', r => /医生|医师|护士/.test(r.jobTitle || ''), '穿着白大褂'],
    ['教书匠', r => /教师|老师/.test(r.jobTitle || ''), '站在讲台上'],
    ['码农', r => /工程师|程序员|算法|技术/.test(r.jobTitle || ''), '写了半辈子代码'],
    ['老板', r => /企业主|创始人|校长/.test(r.jobTitle || ''), '自己做成了生意'],
    ['小老板', r => /小老板|个体户|店主/.test(r.jobTitle || ''), '守着自己的一摊生意'],
    ['飞人', r => r.travel && r.travel.biz >= 40, '一半的日子在出差'],
    ['北漂', r => yearsIn(r, '北京') >= 15, '在北京待了十五年以上'],
    ['沪漂', r => yearsIn(r, '上海') >= 15, '在上海待了十五年以上'],
    ['深漂', r => yearsIn(r, '深圳') >= 15, '在深圳待了十五年以上'],
    ['回了老家的人', r => !!lastProv(r) && lastProv(r) === r.prov && workedAway(r), '在外面闯过，最后回了老家'],
    ['丁克', r => !!r.married && !r.children, '两个人过完了一生'],
    ['儿女成群', r => r.children >= 3, '拉扯大了三个孩子'],
    ['读书人', r => r.levelName === '博士', '一路读到了博士'],
    ['没出过远门的人', r => r.travel && !r.travel.tour && !r.travel.biz && !(r.abroad || []).length, '一辈子守着一个地方'],
    ['被裁过的人', r => times(r, LAID) >= 2, '被裁过两回，又站了起来']
  ];
  W.lifeTitle = function (r) {
    for (const [name, test, why] of TITLES) { let ok = false; try { ok = !!r && test(r); } catch (e) { ok = false; } if (ok) return { name, why }; }
    const job = r && r.jobTitle ? '做' + r.workYears + ' 年' + r.jobTitle : (r && r.workYears ? '打了 ' + r.workYears + ' 年零工' : '没怎么上过班');
    return { name: '普通人', why: (r && r.city ? '在' + r.city : '在老家') + job + '，到了年纪退休' };
  };

  // ---------- 这一生的账单：钱从哪来、到哪去 ----------
  // 进账 − 扣掉的（税、社保、公积金）− 花掉的 = 最后的存款 + 压在房子里的本钱 + 房子涨的。记不全的零头单列一行，两边一定对得上。
  // 返回 null 表示这份报告是账本以前算的
  const OUT_NAME = { living: '吃穿用度', mortgageInt: '房贷的利息', rent: '房租', kids: '孩子', parents: '父母（赡养、看病、办丧事）', car: '买车和养车', insurance: '保险',
    support: '抚养费', study: '读书、考证', wedding: '结婚（彩礼、酒席）', fun: '旅游、下馆子、买东西', vice: '烟、酒、赌和彩票', medical: '看病',
    loss: '被骗、被偷、罚没、天灾和离婚分掉的', biz: '做生意的本钱', other: '别的零碎开销', houseDrop: '房子跌掉的钱', resid: '别的零碎' };
  const sum = list => list.reduce((a, x) => a + x[2], 0);
  W.ledgerRows = function (r) {
    const g = r && r.ledger;
    if (!g) return null;
    const z = k => g[k] || 0, house = r.house ? Math.max(0, r.house.value - r.house.balance) : 0;
    const locked = Math.min(house, z('houseDown') + z('housePrincipal')), houseGain = house - z('houseDown') - z('housePrincipal');
    const rows = ['living', 'mortgageInt', 'rent', 'kids', 'parents', 'car', 'insurance', 'support', 'study', 'wedding', 'fun', 'vice', 'medical', 'loss', 'biz', 'other']
      .map(k => [k, OUT_NAME[k], z(k) + (k === 'car' ? z('carBuy') : 0)]).filter(x => x[2] > 0);
    if (houseGain < 0) rows.push(['houseDrop', OUT_NAME.houseDrop, -houseGain]);
    const ins = [['earn', '本人的工资（税前）', z('earn')], ['spouse', '配偶带回的', z('spouse')], ['otherIn', '失业金、抚养费、读研当兵的补贴', z('otherIn')], ['gift', '家里帮着付首付的钱', z('gift')],
      ['interest', '存款的利息', z('interest')], ['gain', '投资和房子的收益', z('gain') + Math.max(0, houseGain)], ['fundOut', '退休时取出的公积金', z('fundOut')],
      ['fundUsed', '公积金里拿来付首付的钱', z('fundUsed')], ['fundIn', '单位缴的公积金', z('fundIn')],
      // 入不敷出的那些年：存款见底以后的亏空，模型里没有记是借来的还是家里贴的
      ['short', '入不敷出的那些年（借的、家里贴的）', z('short')]].filter(x => x[2] > 0);
    const deduct = [['tax', '个人所得税', z('tax')], ['social', '社保（自己缴的那份）', z('social')], ['fundSelf', '公积金（自己缴的那份）', z('fundSelf')]].filter(x => x[2] > 0);
    const left = r.savings + house, resid = left - (sum(ins) - sum(deduct) - sum(rows));
    if (resid > 0) ins.push(['resid', '别的零碎进账', resid]);
    else if (resid < 0) rows.push(['resid', OUT_NAME.resid, -resid]);
    rows.sort((a, b) => b[2] - a[2]);
    ins.sort((a, b) => b[2] - a[2]);
    return { ins, deduct, rows, inTotal: sum(ins), outTotal: sum(rows), left, savings: r.savings, house, locked, houseGain: Math.max(0, houseGain) };
  };
  W.LEDGER_NAMES = OUT_NAME;
})(window.D750);

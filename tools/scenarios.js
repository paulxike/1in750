// 分支场景测试：node tools/scenarios.js
// 固定随机种子，强制做出指定选择，逐条核对新增的分支和年龄门槛。不改任何数据。
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');

const sandbox = {
  console, setTimeout, clearTimeout, performance: { now: () => 0 },
  requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
  navigator: {}, location: { href: '' },
  document: { addEventListener() {}, getElementById() { return null; }, querySelectorAll() { return []; }, createElement() { return { style: {} }; } },
  localStorage: { getItem() { return null; }, setItem() {} }
};
sandbox.window = sandbox;
vm.createContext(sandbox);
for (const f of ['defaults', 'content', 'engine', 'story', 'paths', 'career', 'travel', 'school', 'decisions', 'mishaps', 'report', 'map', 'charts', 'policy', 'era', 'awards', 'network', 'resume', 'share']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'site', 'js', f + '.js'), 'utf8'), sandbox, { filename: f + '.js' });
}
const W = sandbox.window.D750;
W.esc = s => String(s == null ? '' : s);
// 自动抉择用的是 Math.random，换成带种子的，同样的种子每次结果一致
const CMath = vm.runInContext('Math', sandbox);
let seed = 1;
const reseed = n => { seed = (n * 2654435761) >>> 0 || 1; };
CMath.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

(async () => {
  const raw = {};
  for (const f of W.DATA_FILES) {
    const p = path.join(root, 'data', f);
    if (fs.existsSync(p)) raw[f] = JSON.parse(fs.readFileSync(p, 'utf8'));
  }
  const cfg = W.buildConfig(raw);
  W.cfgData = cfg;
  W.NO_TRAJECTORY = true;
  let failures = 0, checks = 0;
  const check = (name, ok, detail) => { checks++; if (!ok) failures++; console.log((ok ? '  ok  ' : '  FAIL') + ' ' + name + (detail ? '：' + detail : '')); };

  // 跑一段人生。force：卡片 id → 选项 id，或返回选项 id 的函数；opts：开局设置（过去的高考年份、生源地、分数）
  async function live(tag, force, opts) {
    reseed(Number(String(tag).replace(/\D/g, '')) || 7);
    const L = W.createLife(tag, cfg);
    L.flags.expandedLife = !!(opts && opts.expandedLife);
    L.flags.trajectoryLife = !!(opts && opts.trajectoryLife);
    const seen = [], bad = { civilOverAge: 0, armyOverAge: 0, grassOver: 0 };
    const ctx = {
      opts: opts || {},
      ask: async card => {
        seen.push({ id: card.id, age: L.age, year: L.year, title: card.title, options: card.options.map(o => o.id + (o.disabled ? '(禁用)' : '')), labels: card.options.map(o => o.label), hints: card.options.map(o => o.hint || ''), text: (card.text || []).join('') });
        let f = force[card.id];
        // 提前批和特殊类型：各组默认都不报（第 37 组另有专门的检查），要报的组自己写 early
        if (f == null && card.id === 'early') f = 'none';
        let r = typeof f === 'function' ? f(card, L) : f;
        // 被禁用的选项（比如过了年龄线的「去考编」）在游戏里点不了，测试里也不许强选
        const opt = r == null ? null : card.options.find(o => o.id === r);
        if (!opt || opt.disabled) r = W.autoChoice(card);
        return r;
      },
      waitYear: async () => {}, waitFor: async () => {}, view() {}, stage() {}, refresh() {}
    };
    const orig = W.phaseYear;
    W.phaseYear = function (l, ph, c) {
      if (ph === 'civil' && l.age > W.civilAgeLimit(l)) bad.civilOverAge++;
      if (ph === 'army' && l.age > 24) bad.armyOverAge++;
      if (ph === 'grass' && (l.edu.grassYear || 0) >= 2) bad.grassOver++;
      return orig(l, ph, c);
    };
    try { await W.runLife(L, ctx); } finally { W.phaseYear = orig; }
    return { L, seen, bad };
  }
  const q10 = a => { const x = a.slice().sort((u, v) => u - v); return x.length ? x[Math.floor(x.length * 0.1)] : NaN; };
  const q90 = a => { const x = a.slice().sort((u, v) => u - v); return x.length ? x[Math.min(x.length - 1, Math.floor(x.length * 0.9))] : NaN; };
  const timeline = (L, until) => L.years.filter(y => y.age <= until).map(y => y.age + ':' + y.phase).join(' ');
  const firstGrad = L => { const x = L.log.find(e => /^(你本科|你专科)毕业了/.test(e.text)); return x ? x.age : null; };

  // 各科类里师范类专业的选项序号
  const teachIdx = {};
  for (const p of cfg.provinces) for (const t of p.tracks || []) teachIdx[t.id] = W.majorsFor(t).findIndex(m => m.id === 'teach');

  console.log('\n【1】公费师范生：毕业直接当老师、有编制，6 年服务期内不能跳槽');
  {
    let n = 0;
    for (let i = 1; i <= 40 && n < 3; i++) {
      const r = await live('gf' + i, { major: (card, L) => 'm' + teachIdx[L.cand.track.id], strategy: 'steady', gongfei: 'yes', jobchange: 'stay' });
      if (!r.seen.some(s => s.id === 'gongfei')) continue;   // 分数没过本科线，不会出现这张卡片
      n++;
      const L = r.L;
      check('gf' + i + '：毕业后成为有编制的教师', L.flags.gongfei && L.log.some(x => x.age < 24 && /老师|教师/.test(x.text)), L.report.summary.slice(0, 64));
      check('  毕业当年直接上岗，没有再选毕业去向', !r.seen.some(s => s.id === 'graduate') && r.seen.some(s => s.id === 'firstJob') === false);
      check('  6 年服务期内没有跳槽', L.log.filter(x => /换了工作/.test(x.text)).length === 0);
    }
    check('  找到了 3 段公费师范生的人生', n === 3, '实际 ' + n + ' 段');
  }

  console.log('\n【2】大一入伍：当两年兵，退伍复学，毕业时比同届大两岁；专科生退伍后免试专升本');
  {
    let n = 0;
    for (let i = 1; i <= 80 && n < 4; i++) {
      const r = await live('army' + i, { army: 'yes', graduate: (card, L) => (L.edu.level === 'college' && L.flags.veteran ? 'upgrade' : null) });
      if (!r.seen.some(s => s.id === 'army')) continue;   // 征兵卡片是随机出现的
      n++;
      const L = r.L, g = firstGrad(L);
      check('army' + i + '：是退伍军人，服役两年', L.flags.veteran === true && L.years.filter(y => y.phase === 'army').length === 2 && r.bad.armyOverAge === 0, timeline(L, 24));
      check('  第一次毕业在 ' + g + ' 岁（同届是 ' + (g - 2) + ' 岁）', g === (L.years.some(y => y.age === 18 && y.phase === 'college') ? 22 : 23));
      if (L.log.some(x => /免试升了本科/.test(x.text))) check('  专科退伍后免试专升本', /免试升了本科/.test(L.log.map(x => x.text).join('|')));
    }
    check('  找到了 4 段当过兵的人生', n === 4, '实际 ' + n + ' 段');
  }

  console.log('\n【3】基层项目：服务两年，期满后考定向岗位');
  {
    let n = 0;
    for (let i = 1; i <= 40 && n < 3; i++) {
      const r = await live('grass' + i, { strategy: 'steady', graduate: (card, L) => (card.options.some(o => o.id === 'grass') ? 'grass' : null), grassEnd: 'civil' });
      if (!r.seen.some(s => s.id === 'graduate' && s.options.indexOf('grass') >= 0)) continue;
      n++;
      const L = r.L, g = L.years.filter(y => y.phase === 'grass').length;
      check('grass' + i + '：服务了两年，没多没少', g === 2 && r.bad.grassOver === 0, '服务 ' + g + ' 年');
      check('  期满后进了考公流程，带着定向岗位的加成', r.seen.some(s => s.id === 'grassEnd') && L.years.some(y => y.phase === 'civil'));
      check('  考编没有越过年龄线', r.bad.civilOverAge === 0);
    }
    check('  找到了 3 段去基层的人生', n === 3, '实际 ' + n + ' 段');
  }

  console.log('\n【4】教师编：师范生可以选，考上后是教师编制');
  {
    let offered = 0, passed = 0;
    for (let i = 1; i <= 150 && (passed < 1 || offered < 3); i++) {
      const r = await live('teacher' + i, { major: (card, L) => 'm' + teachIdx[L.cand.track.id], gongfei: 'no', strategy: 'safe', civilAgain: 'again', graduate: (card, L) => (card.options.some(o => o.id === 'teacher') ? 'teacher' : null) });
      const g = r.seen.find(s => s.id === 'graduate');
      if (!g || g.options.indexOf('teacher') < 0) continue;
      offered++;
      const L = r.L;
      if (L.log.some(x => /考上了教师编/.test(x.text))) { passed++; check('teacher' + i + '：考上了教师编，是教师编制', L.job && L.job.kind === 'teacher', L.report.summary.slice(0, 60)); }
      if (!L.log.some(x => /考上了教师编/.test(x.text)) && offered <= 2) check('teacher' + i + '：没考上，但确实走了备考教师编的流程', L.years.some(y => y.phase === 'civil') && r.bad.civilOverAge === 0);
    }
    check('  师范类毕业时确实出现了「考教师编」这个选项', offered > 0, '出现 ' + offered + ' 次');
    check('  至少有一段考上了', passed > 0, '考上 ' + passed + ' 段');
  }

  console.log('\n【5】考编不超过 35 岁（硕士、博士 40 岁）');
  {
    let laid = 0, late = 0, midCards = 0, over = 0;
    for (let i = 1; i <= 40; i++) {
      const r = await live('age' + i, { layoff: 'civil', jobchange: 'stay' });
      over += r.bad.civilOverAge;
      for (const s of r.seen) {
        if (s.id === 'layoff') { laid++; const dis = s.options.indexOf('civil(禁用)') >= 0; const lim = r.L.edu.level === 'master' || r.L.edu.level === 'phd' ? 40 : 35; if (s.age >= 35) { late++; check('', dis === (s.age + 1 > lim), s.age + ' 岁被裁（' + (lim === 40 ? '硕博，上限 40 岁' : '上限 35 岁') + '），考编' + (dis ? '禁用' : '可选')); } }
        if (s.id === 'civilMid') { midCards++; check('', s.age <= 34, ''); }
      }
    }
    check('  40 段人生里，没有一次在超过年龄线以后还在备考', over === 0, '越界 ' + over + ' 次');
    check('  被裁时的「去考编」：35 岁及以上一律禁用', late > 0, '35 岁以上被裁 ' + late + ' 次，共被裁 ' + laid + ' 次');
    check('  在职考编的卡片都出现在 34 岁及以前', midCards > 0, '出现 ' + midCards + ' 次');
  }

  console.log('\n【6】被裁后的选项：「跑网约车、送外卖」走得通，国企不会被裁');
  {
    let gig = 0, soe = 0;
    // 跑单：不替他们挑国企，否则国企几乎不会被裁
    for (let i = 1; i <= 60; i++) {
      const r = await live('gig' + i, { layoff: 'gig', jobchange: 'stay' });
      if (r.L.flags.laid && r.L.series.some(y => y.title === W.GIG_JOBS[0])) { gig++; if (gig === 1) check('gig' + i + '：被裁以后跑过单（后来' + (r.L.job && r.L.job.jobs !== W.GIG_JOBS ? '找到了正式工作' : '一直在跑单') + '）', r.L.series.some(y => y.title === W.GIG_JOBS[0]), '跑单的年数 ' + r.L.series.filter(y => y.title === W.GIG_JOBS[0]).length); }
    }
    for (let i = 1; i <= 40; i++) {
      const r = await live('soe' + i, { layoff: 'gig', jobchange: 'stay', firstJob: (card, L) => (card.options.some(o => /国企/.test(o.hint)) ? 'o' + card.options.findIndex(o => /国企/.test(o.hint)) : null) });
      if (r.L.job && r.L.job.sector === 'soe') soe++;
    }
    check('  有人被裁后去跑单', gig > 0, gig + ' 段');
    check('  有人进了国企', soe > 0, soe + ' 段');
  }

  console.log('\n【7】出国读本科（家境前 20%）、读研推免');
  {
    let n = 0;
    for (let i = 1; i <= 80 && n < 2; i++) {
      const r = await live('ugab' + i, { path: (card, L) => (card.options.some(o => o.id === 'abroad') ? 'abroad' : null) });
      if (!r.seen.some(s => s.id === 'path' && s.options.indexOf('abroad') >= 0)) continue;
      n++;
      const L = r.L;
      check('ugab' + i + '：在国外读了四年本科', L.years.filter(y => y.phase === 'abroad').length === 4 && L.edu.level === 'bachelor' && L.flags.abroadUg, L.report.summary.slice(0, 56));
    }
    check('  找到了 2 段出国读本科的人生', n === 2, '实际 ' + n + ' 段');
    let tui = 0;
    for (let i = 1; i <= 200 && tui < 2; i++) {
      const r = await live('tui' + i, { strategy: 'steady', graduate: (card, L) => (card.options.some(o => o.id === 'tuimian') ? 'tuimian' : null) });
      const g = r.seen.find(s => s.id === 'graduate');
      if (!g || g.options.indexOf('tuimian') < 0) continue;
      tui++;
      const ok = r.L.log.some(x => /拿到了推免名额/.test(x.text));
      check('tui' + i + '：成绩靠前的人拿到了推免选项，结果：' + (ok ? '保研成功' : '没拿到名额'), ok ? r.L.edu.level === 'master' || r.L.edu.level === 'phd' : (r.seen.filter(s => s.id === 'graduate').length === 1 && r.L.log.some(x => /没拿到推免名额/.test(x.text))));
    }
    check('  找到了 2 段有推免资格的人生', tui === 2, '实际 ' + tui + ' 段');
  }

  console.log('\n【8】自己定生源地和分数：位次按一分一段表反查，性别可选');
  {
    const henan = cfg.provinces.find(p => p.name === '河南');
    if (henan && henan.tracks.some(t => t.id === 'history')) {
      const L1 = W.createLife('custom-1', cfg);
      const c1 = W.drawCandidate(L1, { province: henan, trackId: 'history', score: 600, gender: 'f' });
      check('河南历史类 600 分 → 全省第 ' + c1.rank.toLocaleString('en-US') + ' 名（官方表是 4,922）', c1.rank === 4922 && c1.score === 600 && c1.track.id === 'history' && c1.gender === 'f' && c1.prov.name === '河南');
      const L2 = W.createLife('custom-2', cfg);
      const c2 = W.drawCandidate(L2, { province: henan, score: 999 });
      check('分数超过满分时被截到满分', c2.score === (henan.fullMark || 750));
    } else console.log('  （数据里没有河南历史类，未测）');
  }

  console.log('\n【9】直博、硕博连读、读博');
  {
    let zhi = 0;
    for (let i = 1; i <= 900 && zhi < 3; i++) {
      const r = await live('zhi' + i, { strategy: 'steady', graduate: (card, L) => (card.options.some(o => o.id === 'zhibo') ? 'zhibo' : null) });
      const g = r.seen.find(s => s.id === 'graduate');
      if (!g || g.options.indexOf('zhibo') < 0) continue;
      zhi++;
      const L = r.L, got = L.log.some(x => /拿到了直博名额/.test(x.text));
      const phdYears = L.years.filter(y => y.phase === 'phd').length;
      const late = phdYears === 6 && L.log.some(x => /延期一年/.test(x.text));
      check('zhi' + i + '：名校高分学生选了直博，结果：' + (got ? '直博' : '没拿到名额，转为推免读硕') + (got ? '，读了 ' + phdYears + ' 年' + (late ? '（延期了一年）' : '') : ''), got ? (L.edu.level === 'phd' && (phdYears === 5 || late) && L.edu.phd && L.edu.phd.via === '直博') : (L.log.some(x => /没有拿到直博名额/.test(x.text)) && (L.log.some(x => /拿到了推免名额/.test(x.text)) ? L.years.some(y => y.phase === 'master') : L.log.some(x => /没拿到推免名额/.test(x.text)))), timeline(L, 28));
      if (got) check('  直博毕业时的年龄', L.log.some(x => /博士毕业了/.test(x.text) && x.age === 26 + L.years.filter(y => y.phase === 'army').length + (late ? 1 : 0)), (L.years.some(y => y.phase === 'army') ? '中间当了两年兵，' : '') + (late ? '延期一年' : ''));
    }
    check('  找到了 3 段有直博资格的人生', zhi === 3, '实际 ' + zhi + ' 段');
    let sb = 0;
    for (let i = 1; i <= 200 && sb < 3; i++) {
      const r = await live('sb' + i, { strategy: 'steady', graduate: (card, L) => (card.options.some(o => o.id === 'master') ? 'master' : null), sbld: 'yes' });
      if (!r.seen.some(s => s.id === 'sbld')) continue;
      sb++;
      const L = r.L, ok = L.log.some(x => /硕博连读的申请通过了/.test(x.text));
      const phdYears = L.years.filter(y => y.phase === 'phd').length, ma = L.years.filter(y => y.phase === 'master').length;
      const late = L.log.some(x => /延期一年/.test(x.text));
      check('sb' + i + '：硕士第二年选了硕博连读，结果：' + (ok ? '通过' : '没通过'), ok ? (L.edu.level === 'phd' && ma === 2 && (phdYears === 3 || (phdYears === 4 && late))) : (L.edu.level === 'master' && ma === 3), '硕士 ' + ma + ' 年，博士 ' + phdYears + ' 年' + (late ? '（延期了一年）' : ''));
    }
    check('  找到了 3 段遇到硕博连读卡片的人生', sb === 3, '实际 ' + sb + ' 段');
    let mg = 0;
    for (let i = 1; i <= 300 && mg < 3; i++) {
      const r = await live('mg' + i, { strategy: 'steady', graduate: (card, L) => (card.options.some(o => o.id === 'master') ? 'master' : null), sbld: 'no', masterGrad: 'phd' });
      if (!r.seen.some(s => s.id === 'masterGrad')) continue;
      mg++;
      const L = r.L, ok = L.log.some(x => /申请考核通过了/.test(x.text));
      const phdYears = L.years.filter(y => y.phase === 'phd').length;
      const late = L.log.some(x => /延期一年/.test(x.text));
      check('mg' + i + '：硕士毕业选了读博，结果：' + (ok ? '申上了' : '没申上，先工作'), ok ? (L.edu.level === 'phd' && (phdYears === 4 || (phdYears === 5 && late))) : (L.edu.level === 'master' && phdYears === 0), timeline(L, 31));
      if (ok) {
        const tj = r.seen.find(s => s.id === 'firstJob' && s.age >= 26);
        check('  博士毕业后的 offer 里不出现骑手、门店这类路径', tj && !tj.options.some(o => /骑手|门店|技工/.test(o)), tj ? tj.options.join(' ') : '');
        check('  博士的考编上限是 40 岁', W.civilAgeLimit(L) === 40);
      }
    }
    check('  找到了 3 段硕士毕业的人生', mg === 3, '实际 ' + mg + ' 段');
  }

  console.log('\n【10】创业：关闭风险按真实的逐年死亡率，副业加收入');
  {
    let quit = 0, closed = 0, side = 0;
    for (let i = 1; i <= 400 && !(quit >= 6 && side >= 1); i++) {
      const r = await live('stu' + i, { startup: (card, L) => (L.money.savings >= 150000 ? 'quit' : 'side'), bizFail: 'work' });
      const s = r.seen.find(x => x.id === 'startup');
      if (!s) continue;
      const L = r.L;
      if (L.job && L.job.biz || L.flags.bizClosed) {
        quit++;
        if (L.flags.bizClosed) closed++;
        check('stu' + i + '：创业后' + (L.flags.bizClosed ? '生意关门，回去上班' : '一直做到退休') + (L.job && L.job.biz && L.job.biz.big ? '，还做大了' : ''), true, L.report.summary.slice(L.report.summary.indexOf('最后') >= 0 ? L.report.summary.indexOf('最后') : 0).slice(0, 50));
      } else if (L.flags.side) side++;
    }
    check('  有人辞了职去创业', quit > 0, quit + ' 段');
    check('  关门的生意确实会出现', closed > 0, closed + ' 段关门');
    check('  也有人只做副业', side > 0, side + ' 段');
    // 关闭率表
    const L0 = W.createLife('rate', cfg);
    check('  第 1～4 年的关闭率按工商总局的表', Math.abs(W.closeRate(L0, 1) - 0.016) < 1e-9 && Math.abs(W.closeRate(L0, 4) - 0.095) < 1e-9, W.closeRate(L0, 1) + ' / ' + W.closeRate(L0, 4));
  }

  console.log('\n【11】高校教职（非升即走）与博士后');
  {
    let fac = 0, post = 0;
    for (let i = 1; i <= 400 && (fac < 3 || post < 2); i++) {
      const r = await live('fac' + i, { strategy: 'steady', graduate: (card, L) => (card.options.some(o => o.id === 'master') ? 'master' : null), sbld: 'yes', masterGrad: 'phd', firstJob: (card, L) => (L.edu.level === 'phd' ? (fac < 3 && card.options.some(o => /教职/.test(o.label + o.hint)) ? 'o' + card.options.findIndex(o => /教职/.test(o.label + o.hint)) : (card.options.some(o => /博士后/.test(o.label)) ? 'o' + card.options.findIndex(o => /博士后/.test(o.label)) : null)) : null), tenureFail: 'rd', postdocEnd: 'rd' });
      const L = r.L;
      if (L.edu.level !== 'phd') continue;
      const phdYears = L.years.filter(y => y.phase === 'phd').length;
      if (L.log.some(x => /非升即走/.test(x.text) || /评上了副教授/.test(x.text)) && fac < 3) {
        fac++;
        const passed = L.log.some(x => /评上了副教授/.test(x.text)), failed = L.log.some(x => /不再续聘/.test(x.text));
        check('fac' + i + '：博士（' + (L.edu.phd && L.edu.phd.via) + '，' + phdYears + ' 年）进了高校，' + (passed ? '六年考核通过' : failed ? '六年考核没过，去了企业研发' : '还在考核期'), passed ? L.log.some(x => /评上了副教授/.test(x.text) && /副教授/.test(x.text)) : true, timeline(L, 40));
      } else if (r.seen.some(s => s.id === 'postdocEnd') && post < 2) {
        post++;
        check('fac' + i + '：博士后出站后去了' + (L.job && L.job.track === 'rd' ? '企业研发' : '别处'), true, timeline(L, 34));
      }
    }
    check('  找到了 3 段进高校的人生', fac === 3, '实际 ' + fac + ' 段');
    check('  找到了 2 段做博士后的人生', post === 2, '实际 ' + post + ' 段');
  }

  console.log('\n【12】更多就业方向：各学历都能碰到不同的路');
  {
    const seenBy = {};
    for (let i = 1; i <= 500; i++) {
      const L = W.createLife('trk' + i, cfg);
      const ctx = { opts: {}, ask: async c => W.autoChoice(c), waitYear: async () => {}, waitFor: async () => {}, view() {}, stage() {}, refresh() {} };
      await W.runLife(L, ctx);
      const tracks = L.years.filter(y => y.phase === 'work').map(y => y.title);
      const lv = L.edu.level;
      seenBy[lv] = seenBy[lv] || new Set();
      if (L.job) seenBy[lv].add(L.job.track || L.job.sector);
    }
    for (const k of Object.keys(seenBy)) console.log('   ' + k + ' 最后的工作路径：' + [...seenBy[k]].join('、'));
    const hsTracks = new Set();
    for (let i = 1; i <= 40; i++) {
      const r = await live('hsp' + i, { path: 'work' });
      if (r.L.job) hsTracks.add(r.L.job.track || r.L.job.sector);
    }
    console.log('   highschool 最后的工作路径：' + [...hsTracks].join('、'));
    check('  高中学历的人走到了三条以上的路', hsTracks.size >= 3, hsTracks.size + ' 条');
    check('  博士走到了高校、研发或科研院所' + (seenBy.phd ? '' : '（这批样本里没有博士，另见第 9 组）'), seenBy.phd ? [...seenBy.phd].some(t => ['faculty', 'rd', 'research', 'postdoc', 'soe', 'public', 'teacher'].indexOf(t) >= 0) : true);
  }

  console.log('\n【13】时间衔接：每件事发生在它该发生的时候');
  {
    let checked = 0, fails = [];
    const note = (name, ok, detail) => { if (!ok) fails.push(name + '：' + detail); };
    const FRAME = [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6];
    // 一条纪事在它那一年里的先后：学生按 9 月到次年 6 月数，其余按真实发生的年月数（每一句记着是哪一年的：cy）；查分、录取这些在入学以前，也按真实年月
    const order = x => /^(大|研|博|专)/.test(String(x.tag)) ? (x.m >= 9 ? x.m - 9 : x.m + 3) : (x.cy != null ? x.cy * 12 + x.m : x.m);
    const byLabel = {};
    for (let i = 1; i <= 400; i++) {
      const r = await live('tm' + i, { strategy: 'steady', graduate: (card, L) => (card.options.some(o => o.id === 'master') && i % 3 === 0 ? 'master' : null), second: 'again', sbld: 'no', masterGrad: 'phd', path: (card, L) => (i % 50 === 0 ? 'work' : null) });
      const L = r.L;
      checked++;
      const uni = L.log.filter(x => ['大一', '大二', '大三', '大四'].some(t => String(x.tag).indexOf(t) === 0));
      // 同一个学年（或者同岁的一年）里，月份只往前走
      let prev = null;
      for (const x of L.log) {
        const key = String(x.tag).split(' ')[0];
        if (prev && prev.key === key && order(x) < order(prev.x)) note(key + ' 内月份先后', false, prev.x.tag + ' ' + prev.x.text.slice(0, 14) + ' → ' + x.tag + ' ' + x.text.slice(0, 14));
        prev = { key, x };
      }
      // 补考只能出现在某个学年的 9 月，而且晚于挂科
      const flunk = uni.find(x => /挂了一门课/.test(x.text)), makeup = uni.find(x => /补考/.test(x.text));
      if (flunk) note('挂科在期末（1 月或 6 月）', flunk.m === 1 || flunk.m === 6, flunk.tag);
      if (makeup) note('补考在开学（3 月或 9 月）', makeup.m === 3 || makeup.m === 9, makeup.tag);
      if (flunk && makeup) note('补考晚于挂科', L.log.indexOf(makeup) > L.log.indexOf(flunk), flunk.tag + ' → ' + makeup.tag);
      // 录取在 9 月，大学阶段的第一条纪事不早于录取
      const admit = L.log.find(x => /你去了??.*读了/.test(x.text));
      if (admit && uni.length) note('录取在 9 月', admit.m === 9, admit.tag);
      if (admit && uni.length) note('大学纪事都在录取之后', L.log.indexOf(uni[0]) > L.log.indexOf(admit), uni[0].tag);
      // 毕业在 6 月
      const grad = L.log.find(x => /你本科毕业了|你专科毕业了/.test(x.text));
      if (grad) note('毕业在 6 月', grad.m === 6, grad.tag);
      // 最后一年怎么安排，是在最后一年的 9 月到 10 月定的
      for (const x of L.log.filter(x => /你报了名，开始考研复习|你决定毕业就找工作|你拿到了推免名额|没有拿到直博名额|你开始准备语言考试|你报了基层项目|你报了国考|你报了教师编制|你报了专升本/.test(x.text))) {
        if (!/^(大四|大三|专升本二年级) (9|10)月$/.test(String(x.tag))) note('毕业去向定在最后一年开学时', false, x.tag + ' ' + x.text.slice(0, 12));
      }
      // 考研第一次没有空档：毕业的下一年就是研一
      if ((L.edu.level === 'master' && L.edu.masterFrom !== '海外') || L.edu.level === 'phd') {
        const gAge = grad ? grad.age : null;
        const ma = L.years.find(y => y.phase === 'master') || L.years.find(y => y.phase === 'phd');
        const extra = (L.flags.prepAttempts >= 2 ? 1 : 0) + (L.log.some(y => /再读一年/.test(y.text)) ? 1 : 0) + (grad && /专科毕业了/.test(grad.text) ? 2 : 0);
        note('读研的年龄衔接', ma && gAge != null && ma.age === gAge + 1 + extra, '毕业 ' + gAge + ' 岁，研一 ' + (ma && ma.age) + ' 岁');
      }
      // 第一份工作写在毕业（或者考试出分）以后的那个夏天，年龄是下一岁
      const first = L.log.find(x => /^你开始做/.test(x.text));
      if (first) {
        const before = L.log[L.log.indexOf(first) - 1];
        note('第一份工作在 7 到 9 月', first.m >= 7 && first.m <= 9, first.tag);
        if (before && /毕业了/.test(before.text)) note('第一份工作在毕业后的那个夏天（长一岁，7 到 9 月）', first.age === before.age + 1 && first.m >= 7 && first.m <= 9, before.tag + ' → ' + first.tag);
      }
      // 入职第一年不升职；被裁的空窗期在结束时才写结果
      const promo = L.log.find(x => /升了一级|被提成了|往上走了一步/.test(x.text));
      if (promo && L.job) {
        const firstWork = L.years.find(y => y.phase === 'work');
        note('升职不在入职第一年', promo.age > firstWork.age, '入职 ' + firstWork.age + ' 岁，升职 ' + promo.age + ' 岁');
      }
      const startSearch = L.log.findIndex(x => /你开始投简历/.test(x.text)), found = L.log.findIndex(x => /大半年以后，你找到了新工作/.test(x.text));
      if (startSearch >= 0 && found >= 0) note('找到工作写在投简历之后', found > startSearch, '');
      // 恋爱刚发生时不说「在一起快 1 年」
      const marry = L.log.find(x => /提起结婚|你们结了婚|说再等等/.test(x.text));
      const love = L.log.findIndex(x => /你恋爱了/.test(x.text));
      if (marry && love >= 0) note('谈婚论嫁不早于恋爱', L.log.indexOf(marry) > love, '');
      // 当兵：9 月走，两年后的 9 月回校
      const enlist = L.log.findIndex(x => /去部队了/.test(x.text)), back = L.log.findIndex(x => /退伍复学/.test(x.text));
      if (enlist >= 0 && back >= 0) {
        note('入伍在 9 月', L.log[enlist].m === 9, L.log[enlist].tag);
        note('复学在两年后的 9 月', L.log[back].m === 9 && L.years.filter(y => y.phase === 'army').length === 2 && /^(大二|大三) 9月$/.test(String(L.log[back].tag)), L.log[enlist].tag + ' → ' + L.log[back].tag);
      }
      note('纪事都带标签', L.log.every(x => x.tag), '');
      // 文字里带着季节的事，月份要对得上
      for (const x of L.log) {
        const bad = (re, ok) => re.test(x.text) && !ok;
        if (bad(/年终奖/, x.m === 12 || x.m <= 2)) note('年终奖不在年底、年初', false, x.tag + ' ' + x.text.slice(0, 12));
        if (bad(/春节|过年/, x.m <= 2)) note('过年不在 1、2 月', false, x.tag + ' ' + x.text.slice(0, 12));
        if (bad(/开学返校|开学第一周是军训/, x.m === 9 || x.m === 3 || x.m === 2)) note('开学不在学期初', false, x.tag + ' ' + x.text.slice(0, 12));
        if (bad(/中考了|也走进了考场/, x.m === 6)) note('中高考不在 6 月', false, x.tag + ' ' + x.text.slice(0, 12));
        if (bad(/下暴雨/, x.m >= 6 && x.m <= 8)) note('暴雨不在夏天', false, x.tag + ' ' + x.text.slice(0, 12));
      }
      const wed = L.log.find(x => /你们结了婚/.test(x.text));
      if (wed && love >= 0 && wed.year <= L.log[love].year) note('恋爱当年就结婚', false, L.log[love].tag + ' → ' + wed.tag);
      if (L.log.filter(x => /你本科毕业了/.test(x.text)).length > 1) note('本科毕业不止一次', false, '');
    }
    for (const f of fails.slice(0, 8)) check('  ' + f, false);
    check('  ' + checked + ' 段人生的时间衔接没有问题', fails.length === 0, fails.length ? fails.length + ' 处' + (fails.length > 8 ? '（只列前 8 处）' : '') : '');
    // 具体看几段纪事
    const show = async (tag, force, pick) => {
      const r = await live(tag, force);
      console.log('   ' + pick(r.L).map(x => x.tag + ' ' + x.text.slice(0, 26)).join(' ｜ '));
    };
    await show('tm-show1', { strategy: 'steady' }, L => L.log.filter(x => /^大一/.test(String(x.tag))).slice(0, 6));
    await show('tm-show2', { strategy: 'steady', graduate: 'job' }, L => L.log.filter(x => /^(大四|21岁|22岁)/.test(String(x.tag))).slice(0, 10));
  }

  console.log('\n【14】配偶：学历、年龄差、收入按真实的婚配模式来；同年龄段排名');
  {
    const auto = { opts: {}, ask: async c => W.autoChoice(c), waitYear: async () => {}, waitFor: async () => {}, view() {}, stage() {}, refresh() {} };
    const lv = ['highschool', 'college', 'bachelor', 'master', 'phd'];
    let married = 0, withSpouse = 0, working = 0, workingPaid = 0, idleUnpaid = 0, joblessN = 0, rankBad = 0, schoolMode = 0, workMode = 0, rankWork = 0, marriedIncome = [], rankIssues = [];
    for (let i = 1; i <= 300; i++) {
      reseed(i * 3 + 11); const L = W.createLife('spouse' + i, cfg);
      await W.runLife(L, auto);
      if (L.family.married) { married++; if (L.family.spouse) withSpouse++; }
      const r = W.cohortRank(L);
      if (!(r && r.pct > 0 && r.pct < 1)) { rankBad++; if (rankIssues.length < 3) rankIssues.push('spouse' + i + ':' + JSON.stringify(r)); }
      // 工作的人：排前百分之几 = 1 −（年收入超过的成数 + 净资产超过的成数）÷ 2，方向不能反
      if (r && r.mode === 'work' && r.incomePct != null && r.assetPct != null) { rankWork++; if (Math.abs(r.pct - W.clamp(1 - (r.incomePct + r.assetPct) / 2, 0.001, 0.95)) > 1e-9) { rankBad++; if (rankIssues.length < 3) rankIssues.push('spouse' + i + ':formula:' + JSON.stringify(r)); } }
      const s = L.family.spouse;
      if (s && L.family.married) {
        const inc = W.spouseIncome(L);
        // 爱人失业的那一两年没有收入，不算在上班的人里
        if (s.working && s.jobless && L.year >= s.jobless.from && L.year <= s.jobless.until) joblessN++;
        else if (s.working) { working++; if (inc > 0) workingPaid++; marriedIncome.push(inc / Math.max(1, L.money.income || 1)); }
        else if (inc === 0) idleUnpaid++;
      }
      workMode++;
    }
    // 在校的人：按成绩算
    for (let i = 1; i <= 40 && schoolMode < 3; i++) {
      reseed(i * 5 + 1); const L = W.createLife('rank-school' + i, cfg);
      const ctx = Object.assign({}, auto, { waitYear: async () => { if (L.age >= 20) throw new Error('stop'); } });
      try { await W.runLife(L, ctx); } catch (e) { if (e.message !== 'stop') throw e; }
      if (W.isUndergrad(L)) { const r = W.cohortRank(L); if (r.mode === 'school' && r.pct > 0 && r.pct < 1 && r.pct <= r.intake + 1e-9) schoolMode++; else rankBad++; }
    }
    // 同学历比例和年龄差按第一次恋爱时抽到的配偶统计
    let firstN = 0, firstSame = 0, firstDiff = 0;
    for (let i = 1; i <= 300; i++) {
      reseed(i * 3 + 11); const L = W.createLife('spouseFirst' + i, cfg);
      const orig = W.makeSpouse; let got = null;
      W.makeSpouse = function (l, name) { const s = orig(l, name); if (!got) got = { s, own: l.edu.level }; return s; };
      try { await W.runLife(L, auto); } finally { W.makeSpouse = orig; }
      if (got) { firstN++; if (got.s.kind === 'same') firstSame++; firstDiff += -got.s.ageDiff * (got.s.gender === 'f' ? 1 : -1); }
    }
    check('  ' + married + ' 段婚姻里都有配偶的画像（缺 ' + (married - withSpouse) + ' 段）', married - withSpouse === 0 && married > 50);
    check('  同学历的比例约一半：' + (firstSame / Math.max(1, firstN) * 100).toFixed(1) + '%（真实 48%～53%）', firstN > 100 && firstSame / firstN > 0.38 && firstSame / firstN < 0.62);
    check('  夫妻年龄差（丈夫减妻子）平均约 2 岁：' + (firstDiff / Math.max(1, firstN)).toFixed(2), firstN > 100 && firstDiff / firstN > 1.2 && firstDiff / firstN < 3.2);
    check('  在上班的配偶有收入、全职在家的没有（上班 ' + working + '，在家 ' + idleUnpaid + '，爱人正失业的 ' + joblessN + '）', working > 20 && workingPaid === working && idleUnpaid > 0);
    marriedIncome.sort((a, b) => a - b);
    const mid = marriedIncome[Math.floor(marriedIncome.length / 2)] || 0;
    check('  配偶收入和本人收入在同一量级（比值中位数 ' + mid.toFixed(2) + '）', marriedIncome.length > 20 && mid > 0.3 && mid < 2.5);
    check('  同年龄段排名每段人生都算得出来（在校 ' + schoolMode + ' 段按成绩、工作 ' + workMode + ' 段按薪资和资产，异常 ' + rankBad + '）', rankBad === 0 && schoolMode >= 3 && workMode > 0, rankIssues.join('；'));
    const sample = (await live('rank-show', {})).L;
    const r1 = W.cohortRank(sample);
    console.log('   示例：' + sample.cand.name + '，' + sample.edu.school.name + '，' + sample.age + ' 岁 → 同年龄段排前 ' + (r1.pct * 100).toFixed(1) + '%（薪资超过 ' + Math.round(r1.incomePct * 100) + '%，资产超过 ' + Math.round(r1.assetPct * 100) + '%）');
    // 「排前百分之几」的方向：收入越高越靠前；两项都超过九成同龄人的人，标题必须是排前一成左右（原来标题直接写 90%，标记落在靠后那头）
    const rankAt = (inc, sav) => { const L = W.createLife('rank-dir', cfg); Object.assign(L, { baseYear: 2026, year: 2026, age: 35, phase: 'work', cand: Object.assign({}, L.cand, { gender: 'm' }), st: { k: 60, h: 60, s: 60, he: 80 }, family: {}, job: { title: '职员', jobs: ['职员'], salary: inc, sector: 'corporate', stab: 0.7, level: 0, startYear: 2020, track: 'sales' }, edu: { level: 'bachelor', tier: 'public' }, money: { savings: sav, income: inc, debt: 0, house: null } }); return W.cohortRank(L); };
    const lo = rankAt(40000, 30000), mid2 = rankAt(100000, 300000), hi = rankAt(400000, 3000000);
    const dirOk = lo.pct > mid2.pct && mid2.pct > hi.pct && hi.incomePct > 0.9 && hi.assetPct > 0.9 && hi.pct < 0.15 && lo.pct > 0.5;
    check('  「同年龄段 · 你排前」的方向对：年收入 4 万、存款 3 万 → 排前 ' + (lo.pct * 100).toFixed(1) + '%；年收入 10 万、净资产 30 万 → 排前 ' + (mid2.pct * 100).toFixed(1) + '%；年收入 40 万、净资产 300 万 → 超过 ' + Math.round(hi.incomePct * 100) + '% / ' + Math.round(hi.assetPct * 100) + '% 的同龄人，排前 ' + (hi.pct * 100).toFixed(1) + '%', dirOk && rankWork > 0, '');
  }

  console.log('\n【15】同省同分的人：同分不同校，以后的发展分开');
  {
    const plans = [['school', 'rush'], ['major', 'steady'], ['city', 'rushNoAdj'], ['major', 'safe'], ['school', 'steady']];
    let groups = 0, distinct = 0, sameScore = true, total = 0;
    for (let g = 1; g <= 12; g++) {
      reseed(g * 17 + 5);
      const base = W.createLife('same-base' + g, cfg);
      const c0 = W.drawCandidate(base, {});
      const schools = new Set();
      for (let i = 0; i < plans.length; i++) {
        reseed(g * 31 + i); const L = W.createLife('same' + g + '_' + i, cfg);
        const ctx = { opts: { province: c0.prov, trackId: c0.track.id, score: c0.score }, ask: async card => {
          if (card.id === 'path') return card.options.some(o => o.id === 'fill') ? 'fill' : W.autoChoice(card);
          // 同分的人是被录取了就去读的（界面上也是这样），不然复读了就不再同分
          if (card.id === 'admit') return 'ok';
          if (card.id === 'priority') return plans[i][0];
          if (card.id === 'strategy') return plans[i][1];
          if (card.id === 'gongfei') return 'no';
          if (card.id === 'major') return card.options[i % card.options.length].id;
          return W.autoChoice(card);
        }, waitYear: async () => {}, waitFor: async () => {}, view() {}, stage() {}, refresh() {} };
        await W.runLife(L, ctx);
        total++;
        if (L.cand.score !== c0.score || L.cand.prov.name !== c0.prov.name) sameScore = false;
        if (L.edu.school) schools.add(L.edu.school.name);
      }
      groups++; distinct += schools.size;
    }
    check('  同省同分的 ' + total + ' 段人生，分数和生源地都和本人一致', sameScore);
    check('  志愿填法不同，去的学校也不同：' + groups + ' 组里平均 ' + (distinct / groups).toFixed(1) + ' 所不同的学校', distinct / groups >= 3);
  }

  // 第 16 组：中途退出后接着走。带存档跑一段人生，在第 T 格或第 n 张卡片处「离开」，再按存档重放、接着走到退休；
  // 最后的状态、每一张卡片的选择、人生纪录都要和不中断的那一次完全一样。离开前在等待时做的事（花钱、换重心、写想法）也要补上。
  console.log('\n【16】中途退出后接着走');
  {
    const STOP = new Error('STOP');
    // 带存档的 ctx。J 是存档；cut 是离开的位置；events 是每一格里玩家做的事；ref 是不中断那一次的选择（接着走时照着选）
    const mkRun = (tag, J, resume, cut, events, ref) => {
      reseed(Number(String(tag).replace(/\D/g, '')) || 11);
      const L = W.createLife(J.seed, cfg);          // 接着走时用的是存档里的种子
      const ui = {
        noteText: '', handed: 0, stopped: false,
        opts: () => ({}), waitFor: async () => {}, view() {}, stage() {}, refresh() {},
        note: () => ui.noteText, setNote: t => { ui.noteText = t; }, classmates: () => [], peersLine: () => '', save: () => {},
        onHandover: () => { ui.handed++; },
        ask: async card => {
          // 这张卡片出现时已经走了多少格（核对「离开时等着一张卡片」的存档用）
          J.waitsAt = J.waitsAt || []; J.waitsAt[J.choices.length] = ctx.rt.waitNo;
          if (cut && cut.kind === 'card' && J.choices.length === cut.at && !ui.stopped) { ui.stopped = true; throw STOP; }
          ui.noteText = ref ? (ref[J.choices.length].n || '') : '';
          return ref ? ref[J.choices.length].c : W.autoChoice(card);
        },
        waitYear: async () => {
          if (cut && cut.kind === 'wait' && ctx.rt.waitNo === cut.at && !ui.stopped) { ui.stopped = true; throw STOP; }
          const w = ctx.rt.waitNo;
          // 玩家在等待时做的事。离开前的记进存档；接着走时重放的那几格由存档补做，这里只管离开以后实际在等的那些格
          if (events && events[w]) {
            for (const a of events[w]) {
              if (a === 'spend') {
                const it = W.SPEND.find(x => W.canSpend(L, x));
                if (it) { W.spend(L, it, { refresh() {} }); J.ev.push({ w, k: 'spend', id: it.id }); }
              } else if (a === 'focus') {
                const id = ['bachelor', 'college', 'master', 'phd', 'prep', 'civil'].indexOf(L.phase) >= 0 ? 'study' : 'family';
                L.focus = id; J.ev.push({ w, k: 'focus', id });
              } else if (a === 'note') {
                const t = '第 ' + w + ' 格时写下的';
                (L.notes = L.notes || []).push({ age: L.age, year: L.year, q: '', text: t });
                W.log(L, null, '你写下：「' + t + '」', '+');
                J.ev.push({ w, k: 'note', t });
              }
            }
          }
        }
      };
      const ctx = W.makeLifeCtx(L, J, resume, ui);
      ctx.run = { L, J, ui };
      return ctx;
    };
    // 不中断的那一次
    const reference = async (tag, events) => {
      const J = W.newJournal(W.createLife(tag, cfg), { mode: 'random', custom: null, yearMs: 7000 });
      const ctx = mkRun(tag, J, false, null, events, null);
      await W.runLife(ctx.run.L, ctx);
      return ctx.run;
    };
    const eventsFor = () => { const e = {}; for (let w = 1; w <= 400; w++) { e[w] = []; if (w % 5 === 0) e[w].push('spend'); if (w % 7 === 0) e[w].push('focus'); if (w % 11 === 0) e[w].push('note'); } return e; };
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    let ok = 0, total = 0, brokenOk = 0;
    const detail = [];
    for (const tag of ['resume17', 'resume23', 'resume42']) {
      const ev = eventsFor();
      const ref = await reference(tag, ev);
      const fpRef = W.lifeFingerprint(ref.L), nW = ref.J.waits, nC = ref.J.choices.length;
      const cuts = [];
      for (const f of [0.01, 0.08, 0.25, 0.5, 0.75, 0.99]) cuts.push({ kind: 'wait', at: Math.max(1, Math.round(nW * f)) });
      for (const f of [0, 0.2, 0.5, 0.9]) cuts.push({ kind: 'card', at: Math.min(nC - 1, Math.round(nC * f)) });
      for (const cut of cuts) {
        total++;
        // 走到离开的地方
        const J0 = W.newJournal(W.createLife(tag, cfg), { mode: 'random', custom: null, yearMs: 7000 });
        const first = mkRun(tag, J0, false, cut, ev, null);
        try { await W.runLife(first.run.L, first); } catch (e) { if (e !== STOP) throw e; }
        // 离开那一刻存下来的样子（接着走以后存档还会继续更新，所以要留一份快照）
        const snap = JSON.parse(JSON.stringify(J0));
        const saved = JSON.parse(JSON.stringify(J0));
        // 回来接着走
        const again = mkRun(tag + 'b', saved, true, null, ev, ref.J.choices);
        await W.runLife(again.run.L, again);
        const good = !again.rt.broken && again.run.ui.handed === 1 && W.lifeFingerprint(again.run.L) === fpRef && saved.choices.length === nC && saved.choices.every((c, i) => c.c === ref.J.choices[i].c && c.id === ref.J.choices[i].id) &&
          saved.waits === nW && same(again.run.L.log.map(x => x.text), ref.L.log.map(x => x.text)) && same(again.run.L.notes, ref.L.notes) &&
          (cut.kind === 'card' ? snap.pending === ref.J.choices[cut.at].id && snap.waits === ref.J.waitsAt[cut.at] : snap.pending === null && snap.waits === cut.at);
        if (good) ok++; else detail.push(tag + ' ' + cut.kind + cut.at + (again.rt.broken ? '：' + again.rt.broken : '：结果不一样'));
      }
      // 存档被动过（种子换了、某一次选择换成别的选项）：要发现对不上，不能将错就错地接着走
      for (const tamper of [j => { j.seed = j.seed + 'x'; }, j => { const c = j.choices[0]; c.c = c.c === 'work' ? 'fill' : 'work'; }]) {
        const J0 = W.newJournal(W.createLife(tag, cfg), { mode: 'random', custom: null, yearMs: 7000 });
        const first = mkRun(tag, J0, false, { kind: 'wait', at: Math.max(1, Math.round(nW * 0.5)) }, ev, null);
        try { await W.runLife(first.run.L, first); } catch (e) { if (e !== STOP) throw e; }
        const saved = JSON.parse(JSON.stringify(J0));
        tamper(saved);
        const again = mkRun(tag + 't', saved, true, null, ev, ref.J.choices);
        let threw = false;
        try { await W.runLife(again.run.L, again); } catch (e) { threw = !!(e && e.resumeBroken); }
        if (threw && again.rt.broken) brokenOk++;
      }
    }
    check('  ' + tag0(total) + ' 个不同的离开位置（' + ok + ' 个）接着走到退休，结果和不中断的那一次完全一样', ok === total, detail.slice(0, 3).join('；'));
    check('  存档被改动过（换了种子、改了一次选择）时能发现对不上：' + brokenOk + ' 次', brokenOk === 6);
    function tag0(n) { return n; }
  }

  console.log('\n【17】过去的世界：在柱状图上选了过去的高考年份');
  {
    const HEN = cfg.provinces.find(p => p.name === '河南');
    const oo = (year, score) => ({ year, province: HEN, trackId: 'physics', score });
    const calYear = x => x.year + (x.m >= 7 ? 0 : 1);
    const STEADY = { path: 'fill', strategy: 'steady', priority: 'school' };
    const failOr = work => (card, L) => (card.options.some(o => o.id === 'repeat') ? (work ? 'work' : 'repeat') : 'work');

    // 录取：按当年全国的报名和录取数
    {
      let ok = 0, n = 0, info = '';
      for (const year of [1977, 1985, 1998, 2003, 2020]) {
        for (const score of [730, 660, 600, 540, 480, 300]) {
          reseed(year + score);
          const L = W.createLife('hist' + year + score, cfg);
          L.baseYear = year;
          const c = W.drawCandidate(L, oo(year, score));
          const H = cfg.history.years[year];
          n++;
          const res = W.admit(L, { priority: 'school', strategy: 'steady', major: 'cs' });
          const expect = c.pct > c.rates.u ? 'none' : c.pct <= c.rates.pub ? 'ug' : 'college';
          const got = res.tier === 'none' ? 'none' : W.TIERS.indexOf(res.tier) <= 3 ? 'ug' : res.tier === 'college' ? 'college' : 'private';
          // 该上哪一档是确定的（merited）；求稳的人另有 5%（信息少的 12%）会「分数线涨了」降一档，那是模型里的随机，不算错
          const merit = res.merited === 'none' ? 'none' : W.TIERS.indexOf(res.merited) <= 3 ? 'ug' : 'college';
          const good = c.rates.byYear === true && Math.abs(c.rates.u - H[1] / H[0]) < 1e-9 && Math.abs(c.rates.pub - Math.min(H[1], H[2]) / H[0] * (year < 2000 ? 0.97 : W.ASSUME.admission.publicShare)) < 1e-9 && expect === merit && (expect === got || res.note === '分数线涨了' || res.note === '志愿没填好，浪费了一些分' || res.note === '为了专业，学校降了一档');
          if (good) ok++; else info = year + '/' + score + ' 前 ' + c.pct.toFixed(3) + '，本专科 ' + c.rates.u.toFixed(3) + '，应 ' + expect + '，得 ' + res.tier;
        }
      }
      check('  30 个（年份 × 分数）组合：录取率是当年全国的数（本专科 = 录取 ÷ 报名，公办本科按本科录取数），线外的没被录取', ok === n, ok === n ? '' : info);
      // 1977 年只有前 4.8% 能被录取，2020 年是前 90%
      const u = y => W.yearRates(y, cfg).u;
      check('  本专科录取率：1977 年 4.8%、1998 年 33.9%、2020 年 90.3%', (u(1977) * 100).toFixed(1) === '4.8' && (u(1998) * 100).toFixed(1) === '33.9' && (u(2020) * 100).toFixed(1) === '90.3', [u(1977), u(1998), u(2020)].map(x => (x * 100).toFixed(1) + '%').join(' '));
    }
    // 没考上的人：出现「没有等到录取通知书」，可以再考一年或去工作
    {
      let failSeen = 0, okWork = 0, okRepeat = 0, nWork = 0, nRep = 0, bad = '';
      for (let i = 1; i <= 36; i++) {
        const year = [1977, 1998, 2010][i % 3], work = i % 2 === 0;
        const r = await live('pastfail' + i, Object.assign({}, STEADY, { fail: failOr(work) }), oo(year, 380));
        const f = r.seen.find(s => s.id === 'fail');
        if (!f) { bad = year + ' 年 380 分（前 ' + (r.L.cand.pct * 100).toFixed(0) + '%）没出现落榜卡片'; continue; }
        failSeen++;
        if (!new RegExp('^' + year + ' 年全国 ' + cfg.history.years[year][0] + ' 万人报名高考，录取 ' + cfg.history.years[year][1] + ' 万人').test(f.text)) bad = year + ' 卡片上的数字不对：' + f.text.slice(0, 40);
        if (work) { nWork++; if (r.L.edu.level === 'highschool' && r.L.edu.tier === 'none' && r.seen.some(s => s.id === 'firstJob')) okWork++; }
        else { nRep++; const times = r.seen.filter(s => s.id === 'path').length - 1; if (times >= 1 && r.L.baseYear === year + times && Math.abs(r.L.cand.rates.u - W.yearRates(r.L.baseYear, cfg).u) < 1e-9) okRepeat++; }
      }
      check('  分数在线外的人都没有录取通知书：' + failSeen + ' 段里出现了这张卡片，写的是当年的报名和录取人数', failSeen > 0 && !bad, bad);
      check('  选择「不读了，去工作」的 ' + nWork + ' 段：高中学历，直接去找工作', nWork > 0 && okWork === nWork, okWork + '/' + nWork);
      check('  选择「再考一年」的 ' + nRep + ' 段：高考往后推，录取率换成那一年的数', nRep > 0 && okRepeat === nRep, okRepeat + '/' + nRep);
    }
    // 时代事件写在真实的年月
    {
      const want = [[1977, 650, /十一届三中全会/, 1978, 12], [1985, 650, /南方谈话/, 1992, 1], [1992, 650, /香港回归/, 1997, 7], [2003, 650, /神舟五号/, 2003, 10], [2008, 650, /北京奥运会/, 2008, 8], [2020, 650, /北京冬奥会/, 2022, 2]];
      let ok = 0, miss = '';
      for (const [year, score, re, ey, em] of want) {
        const r = await live('pastev' + year, STEADY, oo(year, score));
        const row = r.L.log.find(x => re.test(x.text));
        if (row && calYear(row) === ey && row.m === em && row.text.indexOf(ey + ' 年 ' + em + ' 月，') === 0) ok++; else miss += ' ' + year + ':' + re.source;
      }
      check('  6 件事写在它们真实发生的年月（三中全会 1978.12、南方谈话 1992.1、香港回归 1997.7、神五 2003.10、北京奥运 2008.8、北京冬奥 2022.2）', ok === want.length, ok + '/' + want.length + miss);
      let rows = 0, bad = '', dup = 0;
      for (const year of [1977, 1990, 2008]) {
        const r = await live('pastevall' + year, STEADY, oo(year, 640));
        const seen = {};
        for (const x of r.L.log.slice(1)) {
          // 赶上了时代机会的人的后话也带着年月，但不是时代事件表里的那一条
          if (x.follow) continue;
          const m = /^(\d{4}) 年 (\d{1,2}) 月，/.exec(x.text);
          if (!m) continue;
          rows++;
          const e = cfg.era.events.filter(e => e.y === Number(m[1]) && e.m === Number(m[2]))[0];
          if (!e || Number(m[1]) < year || Number(m[1]) > r.L.year + 1 || calYear(x) !== Number(m[1]) || x.m !== Number(m[2])) bad = year + '：' + x.text.slice(0, 30);
          if (seen[x.text] && !e.t2) dup++;
          seen[x.text] = true;
        }
      }
      check('  3 段人生（1977、1990、2008 年高考）里带年月的纪事共 ' + rows + ' 条，都对得上数据里的那一条，年月和它所在的格子一致', rows > 20 && !bad && dup === 0, bad || ('重复 ' + dup + ' 条'));
      // 南下深圳：1987、1992 年各问一次 38 岁以下的人
      let asked = 0, shenzhen = 0, badSouth = '';
      for (let i = 1; i <= 40; i++) {
        const r = await live('pastsouth' + i, Object.assign({}, STEADY, { fail: failOr(true), south: 'go' }), oo(1977, 700));
        const s = r.seen.find(x => x.id === 'south');
        if (!s) continue;
        asked++;
        if ([1987, 1992].indexOf(s.year) < 0 || s.age > 38 || !r.L.log.some(x => /上了南下的火车/.test(x.text) && x.year === s.year)) badSouth = s.year + ' 年 ' + s.age + ' 岁；'
        if (r.L.flags.shenzhen === s.year) shenzhen++;
      }
      check('  「要不要南下深圳」只在 1987、1992 年问 38 岁以下的人（' + asked + ' 段里出现），选去的到了深圳', asked > 0 && shenzhen === asked && !badSouth, badSouth);
    }
    // 经济、生育、下岗
    {
      const at = (year, extra) => Object.assign({ cfg, baseYear: year, year, cand: { urban: true } }, extra || {});
      const g = y => W.macroGrowth(at(y));
      const f = y => W.childPolicyFactor(at(y));
      const soe = y => W.layoffEraMult(at(y), 'soe'), corp = y => W.layoffEraMult(at(y), 'corporate');
      const lv = y => W.eraLevel(at(y), y).inc, expectG = y => lv(y + 1) / lv(y) - 1;
      const years17 = []; for (let y = 1978; y < Number(cfg.dataYear); y++) years17.push(y);
      check('  工资随大环境：全国的实际工资（平均工资 ÷ 物价）1989 年物价闯关时跌了 6.1%，1998 年涨得最多（16.4%）；W.macroGrowth 和数据逐年对得上', years17.every(y => g(y) >= -0.07 && g(y) <= 0.17 && Math.abs(g(y) - expectG(y)) < 1e-12) && Math.abs(g(1988) + 0.0613) < 0.0005 && Math.abs(g(1997) - 0.1644) < 0.0005, [1988, 1997, 2020, 2023].map(y => y + '→' + (y + 1) + ' ' + (g(y) * 100).toFixed(1) + '%').join(' '));
      check('  今年及以后没有数，不调', g(cfg.dataYear) === 0 && g(2030) === 0 && W.macroGrowth(at(1977, { baseYear: cfg.dataYear })) === 0);
      check('  第二个孩子的概率按当年的政策：1990 年城镇 0.15、乡村 0.6；2017 年 1.4；今年 1', f(1990) === 0.15 && W.childPolicyFactor(at(1990, { cand: { urban: false } })) === 0.6 && f(2017) === 1.4 && f(cfg.dataYear) === 1);
      check('  下岗潮：国企 1998～2000 年被裁的风险 ×5，企业 2009 年 ×1.4，其余年份不调', soe(1998) === 5 && soe(2001) === 1 && corp(2009) === 1.4 && corp(2010) === 1);
      check('  1995 年国企职工没有被裁的年代加成（下岗潮 1996 年才开始）', soe(1995) === 1);
    }
    // 1993 年及以前统一分配；之后的出路按出现的年份
    {
      const tracksAt = (year, level, major) => { reseed(3); const L = W.createLife('trk' + year + level, cfg); L.cfg = cfg; L.year = year; L.edu = { level, tier: 'public', major: { id: major || 'cs' }, school: null }; return W.eligibleTracks(L).map(t => t.id).sort(); };
      const old = tracksAt(1985, 'bachelor'), now = tracksAt(2026, 'bachelor');
      const MODERN = ['tech', 'gig', 'selfmedia', 'freelance', 'ngo', 'farm', 'sales', 'mfg', 'build', 'law', 'media', 'teacher', 'soe'];
      check('  1985 年本科毕业能走的路：' + old.join('、') + '（学医的另有医生、护士）', old.join() === 'finance,office,plant,school' && old.every(t => MODERN.indexOf(t) < 0) && tracksAt(1985, 'bachelor', 'med').filter(t => /^(doctor|nurse)$/.test(t)).length === 2);
      check('  2026 年的路里没有统一分配的去处和个体户', now.every(t => ['plant', 'office', 'school', 'worker', 'stall'].indexOf(t) < 0) && now.indexOf('tech') >= 0 && now.indexOf('gig') >= 0);
      check('  1995 年本科毕业还没有互联网这条路，1998 年有了；2000 年高中毕业还没有骑手、自媒体', tracksAt(1995, 'bachelor').indexOf('tech') < 0 && tracksAt(1998, 'bachelor').indexOf('tech') >= 0 && tracksAt(2000, 'hs').every(t => ['gig', 'selfmedia', 'farm'].indexOf(t) < 0));
      let cards = 0, ok = 0, bad = '';
      for (let i = 1; i <= 30; i++) {
        const r = await live('pastassign' + i, Object.assign({}, STEADY, { fail: failOr(true) }), oo([1977, 1985][i % 2], i % 4 < 2 ? 700 : 520));
        const f = r.seen.find(s => s.id === 'firstJob');
        if (!f || f.year > 1993) continue;
        cards++;
        const allState = f.hints.every(h => /国家分配/.test(h) || /个体户/.test(h));
        const titled = r.L.edu.level === 'highschool' ? f.title === '参加工作' : f.title === '毕业分配';
        if (allState && titled && r.L.log.some(x => /分配通知下来了|当上了个体户/.test(x.text))) ok++; else bad = f.title + ' ' + f.labels.join('/') + ' ' + f.hints.join('/');
      }
      check('  1993 年及以前参加工作：卡片是「毕业分配」或「参加工作」，去处是国家分配的（' + ok + '/' + cards + ' 段）', cards > 0 && ok === cards, bad);
      let planBad = '';
      for (const [year, score, has, hasNot] of [[1977, 700, ['master'], ['civil', 'grass', 'teacher', 'abroad']], [1998, 700, ['master', 'civil'], ['grass', 'upgrade']], [2026, 700, ['civil', 'grass'], []]]) {
        const r = await live('pastplan' + year, { strategy: 'steady' }, oo(year, score));
        const g = r.seen.find(s => s.id === 'graduate');
        const ids = g ? g.options : [];
        for (const id of has) if (ids.indexOf(id) < 0) planBad = year + ' 缺 ' + id;
        for (const id of hasNot) if (ids.indexOf(id) >= 0) planBad = year + ' 多 ' + id;
        if (!g) planBad = year + ' 没有毕业去向卡片';
      }
      check('  最后一年怎么安排：1977 年没有考公、基层项目、考编、出国；1998 年有考公，没有基层项目和专升本；今天都有', !planBad, planBad);
    }
    // 福利分房、房改、退休年龄
    {
      let got = 0, total = 0, bad = '';
      for (let i = 1; i <= 24; i++) {
        const r = await live('pasthouse' + i, STEADY, oo(1985, 700));
        const h = r.L.money.house;
        const alloc = r.L.log.findIndex(x => x.text === '单位分给你一套房子。');
        const before1998 = r.L.log.some(x => x.text === '单位分给你一套房子。' && calYear(x) <= 1998);
        if (alloc < 0) continue;
        total++;
        if (!before1998 || (h && h.allocated && !h.bought)) bad = '分房在 1998 年以后，或者到退休还没房改';
        const reformed = r.L.log.some(x => /^房改了/.test(x.text));
        if (reformed && (h ? h.allocated && h.bought : true) && !r.L.log.some(x => x.text === '房贷还清了。' || /房贷利率降了/.test(x.text))) got++; else bad = bad || '分了房的人没有房改，或者出现了房贷的纪事';
      }
      check('  1985 年考上大学、由国家分配的人：单位分房在 1998 年以前，之后房改，分的房子不出现房贷的纪事（' + got + '/' + total + ' 段分到房）', total > 0 && got === total, bad);
      const ages = {};
      let ok1977 = false;
      for (const year of [1977, 1985, 1998]) {
        const r = await live('pastret' + year, STEADY, oo(year, 650));
        const a = r.L.report.retireAge;
        ages[year] = a + (r.L.cand.gender === 'm' ? '男' : '女');
        // 2025 年以前到点的人按原来的规定（男 60、女干部 55、女工人 50），不问弹性退休
        if (year === 1977 && [50, 55, 60].indexOf(a) >= 0 && r.L.report.elastic === 0 && !r.seen.some(s => s.id === 'elastic')) ok1977 = true;
      }
      check('  1977 年高考的人在 2025 年以前退休：按原来的规定（50、55、60 岁），不问弹性退休', ok1977, ages[1977]);
      const all = Object.keys(ages).length;
      check('  退休年龄随年份：' + [1977, 1985, 1998].map(y => y + ' 年 ' + ages[y]).join('，'), all === 3 && Number(ages[1998].replace(/[^0-9]/g, '')) >= 50);
      const r26 = await live('nowret', STEADY, { province: HEN, trackId: 'physics', score: 650 });
      const base26 = W.retireAgeFor(r26.L);
      check('  今天参加高考的人还是按新的法定年龄（男 63、女干部 58、女工人 55），弹性退休按选的加减', [55, 58, 63].indexOf(base26) >= 0 && r26.L.report.retireAge === base26 + (r26.L.elastic || 0) && r26.L.baseYear === Number(cfg.dataYear), base26 + ' 岁' + (r26.L.elastic ? '，弹性 ' + r26.L.elastic : '') + ' → ' + r26.L.report.retireAge + ' 岁');
    }
    // 时间：1977 年冬天考试、第二年春天入学；退休报告记着高考年份
    {
      const r = await live('past1977', STEADY, oo(1977, 700));
      const L = r.L, log = L.log;
      const open = log[0], admit = log[1];
      const first = log.find(x => /春天入学以后/.test(x.text));
      const ok = open.m === 12 && open.year === 1977 && /1977 年 12 月，恢复高考后的第一次考试/.test(open.text) && admit.m === 3 && calYear(admit) === 1978 && first && first.year === 1978 && first.m === 9 && first.tag === '大一 9月' && !log.some(x => /开学第一周是军训|开学典礼上|迎新晚会|社团招新|你加入了/.test(x.text)) && L.report.examYear === 1977 && L.report.pastYear === true && L.report.yearStart === 1977 && log.some(x => /十一届三中全会/.test(x.text) && x.tag === '大一 12月');
      check('  1977 年：12 月考试，1978 年春天入学，1978 年 9 月是大一的第二个学期（没有军训和迎新），三中全会在大一 12 月；报告里记着 1977 年高考', !!ok, [open.tag, admit.tag, first && first.tag].join(' | '));
      const r2 = await live('past2003', STEADY, oo(2003, 700));
      const open2 = r2.L.log[0];
      // 录取和去报到之间是这个暑假里真实发生的事（第 31 组），所以找「去报到」那一句
      check('  其余年份：6 月考试、9 月入学；分数页的说明写明当年的录取人数', open2.m === 6 && /2003 年 6 月/.test(open2.text) && (r2.L.log.find(x => /^你去.+读了/.test(x.text)) || {}).m === 9 && r2.L.report.examYear === 2003, open2.tag + ' | ' + r2.L.log[1].tag + ' | ' + (r2.L.log.find(x => /^你去.+读了/.test(x.text)) || {}).tag);
      const r3 = await live('nowyear', STEADY, { province: HEN, trackId: 'physics', score: 650 });
      check('  没选年份（或选了今年）：一切照旧，不算过去的世界', r3.L.baseYear === Number(cfg.dataYear) && r3.L.report.pastYear === false && r3.L.cand.rates.byYear !== true && !r3.L.log.slice(1).some(x => /^\d{4} 年 \d{1,2} 月，/.test(x.text)));
    }
    // 中途退出后接着走：高考年份跟着存档走
    {
      const STOP = new Error('STOP');
      const o = oo(1985, 640);
      const mk = (tag, J, resume, cut, refChoices) => {
        reseed(Number(String(tag).replace(/\D/g, '')) || 11);
        const L = W.createLife(J.seed, cfg);
        const ui = { noteText: '', stopped: false, ref: [],
          opts: () => o, waitFor: async () => {}, view() {}, stage() {}, refresh() {}, note: () => '', setNote() {}, classmates: () => [], peersLine: () => '', save() {}, onHandover() {},
          ask: async card => {
            if (cut && cut.kind === 'card' && J.choices.length === cut.at && !ui.stopped) { ui.stopped = true; throw STOP; }
            const c = refChoices ? refChoices[J.choices.length] : W.autoChoice(card);
            ui.ref.push(c);
            return c;
          },
          waitYear: async () => { if (cut && cut.kind === 'wait' && ctx.rt.waitNo === cut.at && !ui.stopped) { ui.stopped = true; throw STOP; } } };
        const ctx = W.makeLifeCtx(L, J, resume, ui);
        ctx.run = { L, J, ui };
        return ctx;
      };
      const J0 = W.newJournal(W.createLife('resume85', cfg), { mode: 'custom', custom: null, yearMs: 7000, year: 1985 });
      const ref = mk('resume85', J0, false, null, null);
      await W.runLife(ref.run.L, ref);
      const fp = W.lifeFingerprint(ref.run.L), texts = JSON.stringify(ref.run.L.log.map(x => x.text));
      const nW = ref.run.J.waits, nC = ref.run.J.choices.length;
      let ok = 0;
      const cuts = [{ kind: 'wait', at: Math.max(1, Math.round(nW * 0.4)) }, { kind: 'wait', at: Math.max(1, Math.round(nW * 0.9)) }, { kind: 'card', at: Math.min(nC - 2, 6) }];
      for (const cut of cuts) {
        const J1 = W.newJournal(W.createLife('resume85', cfg), { mode: 'custom', custom: null, yearMs: 7000, year: 1985 });
        const first = mk('resume85', J1, false, cut, null);
        try { await W.runLife(first.run.L, first); } catch (e) { if (e !== STOP) throw e; }
        const saved = JSON.parse(JSON.stringify(J1));
        const again = mk('resume85b', saved, true, null, ref.run.ui.ref);
        await W.runLife(again.run.L, again);
        if (saved.year === 1985 && !again.rt.broken && again.run.L.baseYear === 1985 && W.lifeFingerprint(again.run.L) === fp && JSON.stringify(again.run.L.log.map(x => x.text)) === texts) ok++;
      }
      check('  1985 年高考的人生中途退出，存档里带着高考年份；' + cuts.length + ' 个位置接着走到退休，结果和不中断的那一次完全一样', ok === cuts.length && ref.run.J.year === 1985, ok + '/' + cuts.length);
    }
  }

  console.log('\n【18】分享图片最下面的二维码');
  {
    const QR = W.QR;
    const TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346], DATA = [16, 28, 44, 64, 86, 108, 124, 154, 182, 216], BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5], REM = [0, 7, 7, 7, 7, 7, 0, 0, 0, 0];
    // 伽罗瓦域的乘法（查表，和站点里的写法不同）
    const EXP = [], LOG = [];
    for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11D; }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
    const g = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
    const utf8 = bs => { let s = ''; for (let i = 0; i < bs.length;) { const b = bs[i]; let cp = b & (b < 0x80 ? 127 : b < 0xE0 ? 31 : b < 0xF0 ? 15 : 7), k = b < 0x80 ? 1 : b < 0xE0 ? 2 : b < 0xF0 ? 3 : 4; for (let j = 1; j < k; j++) cp = cp << 6 | bs[i + j] & 63; i += k; s += String.fromCodePoint(cp); } return s; };
    // 独立写的一个读法：从图案里读格式信息和版本信息（不靠编码器自报的掩码编号），去掩码，蛇形读出码字，拆块，解出文字
    const read = mat => {
      const n = mat.length, ver = (n - 17) / 4, v = ver - 1, bit = (x, y) => mat[y][x] ? 1 : 0;
      let f = 0;
      for (let i = 0; i < 6; i++) f |= bit(8, i) << i;
      f |= bit(8, 7) << 6; f |= bit(8, 8) << 7; f |= bit(7, 8) << 8;
      for (let i = 9; i < 15; i++) f |= bit(14 - i, 8) << i;
      const fmt = f ^ 0x5412;
      let rem = fmt >> 10;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
      const mask = fmt >> 10 & 7, fn = [];
      for (let y = 0; y < n; y++) fn.push(new Array(n).fill(false));
      const mark = (x, y) => { if (x >= 0 && x < n && y >= 0 && y < n) fn[y][x] = true; };
      for (const c of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) mark(c[0] + dx, c[1] + dy);
      for (let i = 0; i < n; i++) { mark(6, i); mark(i, 6); }
      if (ver >= 2) {
        const count = Math.floor(ver / 7) + 2, step = Math.ceil((ver * 4 + 4) / (count * 2 - 2)) * 2, pos = [6];
        for (let p = n - 7; pos.length < count; p -= step) pos.splice(1, 0, p);
        const lastP = pos[pos.length - 1];
        for (const a of pos) for (const b of pos) if (!((a === 6 && b === 6) || (a === 6 && b === lastP) || (a === lastP && b === 6))) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) mark(a + dx, b + dy);
      }
      for (let i = 0; i < 9; i++) { mark(8, i); mark(i, 8); }
      for (let i = 0; i < 8; i++) { mark(8, n - 1 - i); mark(n - 1 - i, 8); }
      mark(8, n - 8);
      if (ver >= 7) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { mark(n - 11 + j, i); mark(i, n - 11 + j); }
      let vb = 0, vOk = true;
      if (ver >= 7) {
        for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) vb |= bit(n - 11 + j, i) << i * 3 + j;
        let r = vb >> 12;
        for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >> 11) * 0x1F25);
        vOk = ((vb >> 12) << 12 | r) === vb && (vb >> 12) === ver;
      }
      const MASK = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0, (x, y) => (x * y % 2) + (x * y % 3) === 0, (x, y) => ((x * y % 2) + (x * y % 3)) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
      const bits = []; let pair = 0;
      for (let right = n - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        const up = pair++ % 2 === 0;
        for (let i = 0; i < n; i++) for (let d = 0; d < 2; d++) { const x = right - d, y = up ? n - 1 - i : i; if (!fn[y][x]) bits.push(bit(x, y) ^ (MASK[mask](x, y) ? 1 : 0)); }
      }
      const cw = [];
      for (let i = 0; i + 8 <= bits.length; i += 8) { let b = 0; for (let j = 0; j < 8; j++) b = b << 1 | bits[i + j]; cw.push(b); }
      const nb = BLOCKS[v], ecLen = (TOTAL[v] - DATA[v]) / nb, short = Math.floor(DATA[v] / nb), numShort = nb - DATA[v] % nb, data = [], ecs = [];
      for (let b = 0; b < nb; b++) { data.push([]); ecs.push([]); }
      let k = 0;
      for (let i = 0; i < short + 1; i++) for (let b = 0; b < nb; b++) if (i < short + (b < numShort ? 0 : 1)) data[b].push(cw[k++]);
      for (let i = 0; i < ecLen; i++) for (let b = 0; b < nb; b++) ecs[b].push(cw[k++]);
      // 每一块码字多项式在 α^0…α^(n-1) 上的值都应该是 0
      let syn = 0;
      for (let b = 0; b < nb; b++) for (let i = 0; i < ecLen; i++) { let t = 0; for (const c of data[b].concat(ecs[b])) t = g(t, EXP[i]) ^ c; syn += t; }
      const flat = [].concat.apply([], data); let p = 0;
      const take = len => { let b = 0; for (let i = 0; i < len; i++) { b = b << 1 | (flat[p >> 3] >> (7 - (p & 7)) & 1); p++; } return b; };
      const mode = take(4), len = take(ver <= 9 ? 8 : 16), bytes = [];
      for (let i = 0; i < len; i++) bytes.push(take(8));
      return { text: utf8(bytes), bchOk: ((fmt >> 10) << 10 | rem) === fmt, level: fmt >> 13, mask, vOk, syn, mode, used: k, total: cw.length };
    };
    const toMat = q => { const m = []; for (let y = 0; y < q.size; y++) { const row = []; for (let x = 0; x < q.size; x++) row.push(q.get(x, y) ? 1 : 0); m.push(row); } return m; };
    check('  容量：纠错等级 M、1～10 号、字节模式，每号能放 14、26、42…213 个字节', QR.capacity.join() === '14,26,42,62,84,106,122,152,180,213', QR.capacity.join());
    let n = 0, bad = ''; const vers = {};
    for (let len = 1; len <= 213; len++) {
      const t = 'https://example.com/' + 'a'.repeat(Math.max(0, len - 20)), q = QR.encode(t);
      if (!q) { bad = len + ' 个字节放不下'; break; }
      const r = read(toMat(q)); vers[q.version] = 1; n++;
      if (r.text !== t) { bad = len + ' 个字节读回来不一样'; break; }
      if (!(r.bchOk && r.level === 0 && r.mask === q.mask && r.vOk && r.syn === 0 && r.mode === 4 && r.used === r.total && q.free === TOTAL[q.version - 1] * 8 + REM[q.version - 1])) { bad = len + ' 个字节：' + JSON.stringify(r) + ' free ' + q.free; break; }
    }
    check('  1～213 个字节的 213 条网址：每条都能从图案里读回原文，格式信息和版本信息的校验通过，每块纠错码的综合值都是 0，数据的格数正好', n === 213 && !bad, bad);
    { const q1 = QR.encode('https://e.co'), r1 = read(toMat(q1)); if (!(q1.version === 1 && r1.text === 'https://e.co' && r1.syn === 0 && r1.bchOk && q1.free === 208)) bad = '1 号（21×21）：' + JSON.stringify(r1); vers[1] = 1; }
    check('  1～10 号都试到了（1 号单独用一条短网址试）', Object.keys(vers).length === 10 && !bad, Object.keys(vers).sort().join(',') + ' ' + bad);
    check('  超过 213 个字节放不下（这时图片下面只写网站名称和网址）', QR.encode('x'.repeat(214)) === null);
    let m = 0;
    for (let k = 0; k < 8; k++) { const t = 'https://example.com/750?mask=' + k, q = QR.encode(t, k); if (q.mask === k && read(toMat(q)).text === t) m++; }
    let etc = 0;
    for (const t of ['https://例子.中国/高考', 'http://192.168.1.10:750/', '', '750分之1', 'https://750.example.com/path?x=1&y=2#top']) if (read(toMat(QR.encode(t))).text === t) etc++;
    check('  八种掩码各自都能读回；中文、空串、带参数和锚点的网址也读得回来', m === 8 && etc === 5, m + '/8，' + etc + '/5');
    const scores = [0, 1, 2, 3, 4, 5, 6, 7].map(k => QR.encode('https://example.com/', k).score), auto = QR.encode('https://example.com/');
    check('  八种掩码各试一遍，自动选扣分最少的那种', auto.score === Math.min.apply(null, scores) && auto.mask === scores.indexOf(Math.min.apply(null, scores)), '掩码 ' + auto.mask + '，扣分 ' + scores.join('/'));
    { const q = QR.encode('abc', 0), b = (x, y) => q.get(x, y) ? 1 : 0; let f = 0; for (let i = 0; i < 6; i++) f |= b(8, i) << i; f |= b(8, 7) << 6; f |= b(8, 8) << 7; f |= b(7, 8) << 8; for (let i = 9; i < 15; i++) f |= b(14 - i, 8) << i; check('  格式信息：等级 M、掩码 0 的 15 位是 0x5412（标准里的固定值）', f === 0x5412, f.toString(16)); }
  }

  console.log('\n【19】钱的模型：过去的年代按当年的实际水平，开销随收入走');
  {
    const E = cfg.era.levels, A = W.ASSUME, HEN = cfg.provinces.find(p => p.name === '河南');
    const r4 = v => Math.round(v * 1e4) / 1e4;
    const at = (year, extra) => Object.assign({ cfg, baseYear: 1977, year, cand: { urban: true } }, extra || {});
    const oo = (year, score) => ({ year, province: HEN, trackId: 'physics', score });
    const flat = (year, extra) => Object.assign({ cfg, baseYear: Number(cfg.dataYear), year, cand: { urban: true } }, extra || {});
    check('  实际工资水平（相对 2025 年）：1978 年 3.4%，1985 年 4.8%，2000 年 11.8%，2010 年 37.9%，2020 年 77.7%；2025 年和以后是 1', r4(E.wage[1978]) === 0.0337 && r4(E.wage[1985]) === 0.048 && Math.abs(E.wage[2000] - 0.118) < 0.002 && Math.abs(E.wage[2010] - 0.379) < 0.002 && Math.abs(E.wage[2020] - 0.777) < 0.002 && E.wage[2025] === 1 && Object.keys(E.wage).length === 48, [1978, 1985, 2000, 2010, 2020].map(y => E.wage[y]).join(' '));
    check('  实际房价水平（相对 2025 年）：1995 年 30%，2005 年 51%，2020 年 107%', Math.abs(E.house[1995] - 0.2986) < 0.002 && Math.abs(E.house[2005] - 0.5085) < 0.002 && Math.abs(E.house[2020] - 1.0694) < 0.002, [1995, 2005, 2020].map(y => E.house[y]).join(' '));
    check('  今天参加高考的人什么都不折算；过去的年代 2025 年以后也不折算', W.eraLevel(flat(2030)).inc === 1 && W.eraLevel(flat(2030)).house === 1 && W.eraLevel(at(1977, { baseYear: 1977, year: 2030 })).inc === 1);
    check('  当年的钱：1978 年的 100 元按 2026 年物价是 710 元；纪事里写成「14 元（按 2026 年物价约 100 元）」', Math.abs(E.cpi[1978] - 0.1409) < 0.002 && W.thenNow(at(1977, { baseYear: 1977 }), 100) === '14 元（按 ' + cfg.dataYear + ' 年物价约 100 元）' && W.thenNow(flat(2030), 100) === '100 元', W.thenNow(at(1977, { baseYear: 1977 }), 100));
    check('  消费倾向：人均可支配收入 4.3 万时花 68%，8.9 万（北京）时 54%，再高最低 50%，很低时最高 90%', Math.abs(W.consumeShare(cfg, 43377) - 0.68) < 1e-12 && Math.abs(W.consumeShare(cfg, 89090) - 0.5364) < 0.002 && W.consumeShare(cfg, 1e6) === 0.5 && W.consumeShare(cfg, 5000) === 0.9, [43377, 89090, 1e6, 5000].map(x => W.consumeShare(cfg, x).toFixed(3)).join(' '));
    // 造一个在工作的人，直接调一年的收支
    const worker = (year, salary, extra) => {
      const L = W.createLife('m19', cfg);
      Object.assign(L, { baseYear: 1977, year, age: 40, phase: 'work', cityTier: '二线', city: '郑州', workProv: '河南', cfg, cand: { q: 3, urban: true, prov: HEN, rates: {} }, job: { title: '职员', jobs: ['职员', '主管', '经理'], salary, sector: 'corporate', stab: 0.8, level: 0, startYear: year - 5 } }, extra || {});
      W.workEconomics(L, null);
      return L;
    };
    const hi = worker(2030, 1e6), lo = worker(2030, 30000);
    check('  开销随收入走：年入 100 万的单身，一年至少花掉到手的一半；年入 3 万的，按基本开销（生活费、房租、给父母）来，不被抬高', hi.flags.flow.out >= hi.flags.flow.net * 0.5 - 1 && lo.flags.flow.out > lo.flags.flow.net && lo.flags.flow.out === lo.flags.flow.need, [hi.flags.flow, lo.flags.flow].map(f => '到手 ' + Math.round(f.net / 1e4) + ' 万 · 开销 ' + Math.round(f.out / 1e4) + ' 万').join(' / '));
    const capped = worker(1980, 1e6, { job: { title: '科员', jobs: ['科员', '主任科员', '处长'], salary: 1e6, sector: 'public', stab: 1, level: 0, startYear: 1979 } }), floor = worker(1980, 100, { job: { title: '工人', jobs: ['工人', '班组长', '车间主任'], salary: 100, sector: 'soe', stab: 0.9, level: 0, startYear: 1979 } });
    const smi80 = W.provSmiMonthly(capped) * 12 * W.eraLevel(capped).inc;
    check('  统一分配的年代工资压得很平：机关里挣得再高，也只有当年当地平均工资的 2 倍；国营厂里再低也有 55%', Math.abs(capped.money.income - smi80 * 2) <= 2 && Math.abs(floor.money.income - smi80 * 0.55) <= 2, (capped.money.income / 12).toFixed(0) + ' 元/月、' + (floor.money.income / 12).toFixed(0) + ' 元/月（按 2026 年物价，平均工资 ' + (smi80 / 12).toFixed(0) + '）');
    const both = worker(2030, 200000, { family: Object.assign({}, W.createLife('m19', cfg).family, { married: true, spouse: { working: true, monthly: 5000, ageDiff: 0, since: 2028, eduLevel: 'bachelor', k: 60, job: { title: '职员', jobs: ['职员', '主管', '经理'], sector: 'corporate', track: 'sales', stab: 0.7, startYear: 2028 } } }) });
    check('  「每月到手」分成本人和配偶：两个人的到手加起来是家里的（另有副业时再加上副业）；界面取的 flow.own、flow.spouse 都在', Math.abs(both.flags.flow.own + both.flags.flow.spouse - both.flags.flow.net) < 1 && both.flags.flow.spouse > 0 && both.flags.flow.own < 200000 * (1 - A.socialInsurance) && Math.round(both.flags.flow.spouse) === Math.round(W.spouseIncome(both) * 0.84), '本人 ' + Math.round(both.flags.flow.own) + ' · 配偶 ' + Math.round(both.flags.flow.spouse));
    // 2026 年高考的 200 段：养老金不超过退休前年收入的 70%（机关事业单位）和 80%（其余）；家里一年存下的不超过到手的一半
    let over = 0, overSave = 0, n = 0, pubN = 0, bad = '';
    for (let i = 1; i <= 200; i++) {
      const r = await live('money' + i, {}, {});
      const pen = r.L.report.pension, cap = r.L.job && r.L.job.sector === 'public' ? 0.7 : 0.8;
      n++; if (r.L.job && r.L.job.sector === 'public') pubN++;
      if (pen.replacement > cap + 1e-9) { over++; bad = r.L.job && r.L.job.title + ' ' + (pen.replacement * 100).toFixed(0) + '%'; }
      for (const y of r.L.years) if (y.phase === 'work' && r.L.flags.flow && r.L.flags.flow.net > 0 && r.L.flags.flow.net - r.L.flags.flow.out > r.L.flags.flow.net * 0.5 + 1) overSave++;
    }
    check('  今年高考的 200 段人生：养老金没有超过退休前年收入的 70%（机关事业单位 ' + pubN + ' 段）或 80%', n === 200 && pubN > 0 && over === 0, bad);
    const f1977 = { path: 'fill', strategy: 'steady', priority: 'school', firstJob: card => (card.options.some(o => /机关/.test(o.hint)) ? 'o' + card.options.findIndex(o => /机关/.test(o.hint)) : null) };
    const pays = [], pens = [], nets = [], tots = [];
    for (let i = 1; i <= 40 && pens.length < 8; i++) {
      const r = await live('pastrob' + i, f1977, oo(1977, 700));
      const fj = r.seen.find(s => s.id === 'firstJob');
      if (!fj || !fj.hints.some(h => /机关/.test(h))) continue;
      const m = /月薪约 ([\d,]+) 元/.exec(fj.hints.find(h => /机关/.test(h)));
      if (m) pays.push(Number(m[1].replace(/,/g, '')));
      pens.push(r.L.report.pension.monthly); nets.push(r.L.report.netWorth); tots.push(r.L.report.totalIncome);
    }
    const mid = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
    check('  1977 年高考进了机关的 ' + pens.length + ' 段：第一份工作的月薪是当年的 40～130 元；退休后月养老金中位数 ' + Math.round(mid(pens)) + ' 元、最高 ' + Math.max.apply(null, pens) + ' 元（处长、主任科员 2017～2022 年退休，按 2026 年物价）；累计税前收入中位数 ' + Math.round(mid(tots) / 1e4) + ' 万、家庭净资产中位数 ' + Math.round(mid(nets) / 1e4) + ' 万', pays.length >= 6 && Math.min.apply(null, pays) >= 40 && Math.max.apply(null, pays) <= 140 && Math.max.apply(null, pens) < 12000 && Math.max.apply(null, nets) < 6e6 && mid(tots) > 8e5 && mid(tots) < 35e5, '月薪 ' + pays.join('/') + '；养老金 ' + pens.map(Math.round).join('/'));
  }

  console.log('\n【20】配偶的时间线：在读的时候写读到哪一层，毕业才有收入，结婚要双方到年龄');
  {
    const st = (lv, age) => W.spouseStage({ eduLevel: lv }, age);
    check('  硕士：18～21 岁在读本科，22～24 岁在读硕士，25 岁毕业；博士 25 岁起在读博士、28 岁毕业；本科 22 岁、专科 21 岁毕业；17 岁还在读高中', st('master', 21) === '在读本科' && st('master', 22) === '在读硕士' && st('master', 24) === '在读硕士' && st('master', 25) === '' && st('phd', 25) === '在读博士' && st('phd', 27) === '在读博士' && st('phd', 28) === '' && st('bachelor', 21) === '在读本科' && st('bachelor', 22) === '' && st('college', 20) === '在读专科' && st('college', 21) === '' && st('highschool', 18) === '' && st('master', 17) === '还在读高中', [st('master', 21), st('master', 22), st('phd', 25), st('college', 20)].join(' / '));
    // 对方的介绍和收入：300 段人生里每一段都造一个对象，看 18 岁和毕业那年
    let badText = 0, badIncome = 0, n = 0, worked = 0; const sample = [];
    for (let i = 1; i <= 300; i++) {
      const L = W.createLife('spouse' + i, cfg);
      W.drawCandidate(L, { province: cfg.provinces.find(p => p.name === '河南'), trackId: 'physics', score: 600 });
      L.baseYear = L.year = 2026; L.phase = 'bachelor'; L.edu = { level: 'bachelor', tier: '211', major: { id: 'cs' }, year: 0 };
      W.makePartner(L);
      const s = L.family.spouse, grad = { highschool: 18, college: 21, bachelor: 22, master: 25, phd: 28 }[s.eduLevel];
      n++;
      L.age = 18 - s.ageDiff;
      const line = W.spouseLine(L);
      const stage = W.spouseStage(s, 18);
      if (stage && line.indexOf(stage) < 0) badText++;
      if (stage && line.indexOf('，' + W.EDU_NAME[s.eduLevel] + '，') >= 0) badText++;
      // 对方到毕业那一年才有第一份工作（W.spouseJob）：先把它定下来，再看上不上班
      const sj = W.spouseJob(Object.assign({}, L, { age: 40, st: { k: 70 } }), s);
      if (s.working) {
        worked++;
        L.age = grad - 1 - s.ageDiff; if (W.spouseIncomeOf(L, s) !== 0) badIncome++;
        L.age = grad + 1 - s.ageDiff; if (!(W.spouseIncomeOf(L, s) > 0)) badIncome++;
      }
      if (sample.length < 2 && s.eduLevel === 'master') { L.age = 18 - s.ageDiff; sample.push(W.spouseLine(L)); }
    }
    check('  300 个恋爱对象：18 岁还在读书的，介绍里写的是「在读本科」这类，不写还没拿到的学历', badText === 0 && sample.length >= 1, sample.join(' | '));
    check('  上班的 ' + worked + ' 个对象：毕业前一年收入是 0，毕业后一年有收入', worked > 100 && badIncome === 0, '不对 ' + badIncome + ' 个');
    let cards = 0, notReady = 0, under = 0, maleUnder22 = 0;
    for (let i = 1; i <= 200; i++) {
      const r = await live('spousewed' + i, { marriage: (card, L) => { cards++; if (!W.spouseReady(L)) notReady++; if (L.age < 20) under++; if (L.cand.gender === 'm' && L.age < 22) maleUnder22++; } }, {});
      if (r.L.family.married && !W.spouseReady(Object.assign({}, r.L, { age: r.L.family.marriedYear - r.L.baseYear + 18 }))) notReady++;
    }
    check('  200 段人生里「谈起结婚」出现 ' + cards + ' 次：每一次双方都到了法定年龄（男 22、女 20）、对方也毕了业', cards > 20 && notReady === 0 && under === 0 && maleUnder22 === 0, '不满足 ' + notReady + ' 次，不到 20 岁 ' + under + ' 次');
  }


  console.log('\n【21】校园生活：校历按月触发，学校的特点各有各的事，进了社团有社团的事');
  {
    const S = raw['universities/schools.json'];
    const cy = x => x.year + (x.m >= 7 ? 0 : 1);
    const uni = x => /^(大[一二三四]|专升本)/.test(String(x.tag));
    const first = e => [].concat(e.t)[0];
    // 表本身：月份、学年、条件、学校类型、城市、招牌都要对得上，句子不重复
    const COND = ['type', 'sig', 'tag', 'nature', 'city', 'coastal', 'meiyu', 'tier', 'north', 'prov', 'rkMax', 'byMin'];
    const types = new Set(S.schools.map(s => s.type)), cities = new Set(S.schools.map(s => s.city)), natures = new Set(S.schools.map(s => s.nature)), sigs = new Set(Object.keys(S.tagDefs));
    const probs = [], seenText = new Set();
    for (const e of W.MONTH_EVENTS.concat(W.CAMPUS_EVENTS)) {
      const ms = [].concat(e.m), ys = e.y || [1, 9], c = e.c || {};
      if (!ms.length || ms.some(m => W.MONTHS.indexOf(m) < 0)) probs.push('月份不在学年里：' + first(e).slice(0, 12));
      if (!(ys[0] >= 1 && ys[0] <= ys[1])) probs.push('学年区间不对：' + first(e).slice(0, 12));
      if (e.fresh && ys[0] !== 1) probs.push('只给大一的事标在了别的学年：' + first(e).slice(0, 12));
      for (const t of [].concat(e.t)) {
        if (/[{}]/.test(String(t).split(/\{\w+\}/).join(''))) probs.push('占位符写错了：' + t.slice(0, 14));
        const key = t + '|' + ms.join(',') + JSON.stringify(c);
        if (seenText.has(key)) probs.push('重复的句子：' + t.slice(0, 16));
        seenText.add(key);
      }
      for (const k of Object.keys(c)) if (COND.indexOf(k) < 0) probs.push('不认识的条件 ' + k);
      for (const v of [].concat(c.type || [])) if (!types.has(v)) probs.push('没有这种类型的学校：' + v);
      for (const v of [].concat(c.sig || [])) if (!sigs.has(v)) probs.push('没有这种招牌：' + v);
      for (const v of [].concat(c.city || [])) if (!cities.has(v)) probs.push('档案里没有这个城市的学校：' + v);
      for (const v of [].concat(c.nature || [])) if (!natures.has(v)) probs.push('没有这种性质的学校：' + v);
    }
    const nClub = Object.values(W.CLUBS).reduce((a, c) => a + c.events.length + c.star.length, 0);
    for (const k of Object.keys(W.CLUBS)) if (!(W.CLUBS[k].name && W.CLUBS[k].events.length >= 5 && W.CLUBS[k].star.length >= 1)) probs.push('社团的信息不全：' + k);
    check('  校历 ' + W.MONTH_EVENTS.length + ' 条、学校的特点 ' + W.CAMPUS_EVENTS.length + ' 条、社团 ' + nClub + ' 条：月份都在学年里，类型、城市、招牌都对得上，没有重复的句子', !probs.length, probs.slice(0, 5).join('；'));
    // 每所有档案的学校都有适合自己的事；没有一条是哪所学校都碰不到的
    const mk = s => ({ cfg, phase: 'bachelor', year: 2026, baseYear: 2026, city: s.city, cityTier: W.cityTierOf(s.city), flags: { plan: 'job' }, st: { k: 60 }, edu: { school: { name: s.name, rk: s.rk, prov: s.prov, city: s.city, type: s.type, tags: s.tags, sig: s.sig, teams: s.teams, nature: s.nature, by: s.by, clubs: s.clubs } } });
    const reach = new Set();
    const counts = S.schools.map(s => { let n = 0; W.CAMPUS_EVENTS.forEach((e, i) => { if (W.campusFit(mk(s), e.c) && (!e.if || e.if(mk(s), 4))) { n++; reach.add(i); } }); return n; });
    counts.sort((a, b) => a - b);
    check('  ' + S.schools.length + ' 所有档案的学校，每一所都有适合自己的事（最少 ' + counts[0] + ' 条，中位 ' + counts[counts.length >> 1] + ' 条，最多 ' + counts[counts.length - 1] + ' 条）；没有一条是哪所学校都碰不到的', counts[0] >= 4 && reach.size === W.CAMPUS_EVENTS.length, '碰不到的 ' + (W.CAMPUS_EVENTS.length - reach.size) + ' 条');
    const has = (name, re) => { const s = S.schools.find(x => x.name === name); return !!s && W.CAMPUS_EVENTS.some(e => re.test(first(e)) && W.campusFit(mk(s), e.c)); };
    const cases = [
      [has('清华大学', /^\{RM\}把今年的新车/), '清华：机器人战队把新车推到广场上'],
      [has('清华大学', /诺贝尔奖得主/), '清华：诺贝尔奖得主的演讲'],
      [has('清华大学', /天安门广场看了一次升旗/), '清华：去天安门看升旗'],
      [!has('清华大学', /桂花开了/), '清华：没有桂花'],
      [has('中国政法大学', /模拟法庭/), '政法大学：模拟法庭'],
      [!has('中国政法大学', /金工实习/), '政法大学：没有金工实习'],
      [has('哈尔滨工业大学', /金工实习/), '哈工大：金工实习'],
      [has('哈尔滨工业大学', /冰雪大世界/), '哈工大：冰雪大世界'],
      [!has('哈尔滨工业大学', /桂花开了/), '哈工大：没有桂花'],
      [has('北京师范大学', /普通话水平测试/), '北师大：普通话水平测试'],
      [has('华南理工大学', /喝了早茶/), '华工：喝早茶'],
      [has('上海交通大学', /外滩/), '上交：外滩'],
      [has('厦门大学', /鼓浪屿/), '厦大：鼓浪屿'],
      [has('华中农业大学', /下试验田/), '华农：下试验田'],
      [!has('华中农业大学', /金工实习|冰雪大世界|外滩|鼓浪屿/), '华农：理工科的事、海边的事、别处城市的事都不碰']
    ];
    check('  同样是上大学，不同的学校碰到的不是同一批事：' + cases.filter(c => c[0]).length + '/' + cases.length + ' 条核对得上', cases.every(c => c[0]), cases.filter(c => !c[0]).map(c => c[1]).join('；'));
    check('  哈工大在北方、有暖气，中山大学在南方', W.isNorthSchool(mk(S.schools.find(s => s.name === '哈尔滨工业大学'))) && !W.isNorthSchool(mk(S.schools.find(s => s.name === '中山大学'))), '');
    // 跑 240 段人生：今天的、过去年代的都有，看每个月发生了什么
    const cps = [];
    const build = (list, kind) => list.forEach(e => [].concat(e.t).forEach(t => cps.push({ parts: String(t).split(/\{\w+\}/), kind, src: e })));
    build(W.CAMPUS_EVENTS, 'campus'); build(W.MONTH_EVENTS, 'cal');
    for (const c of Object.values(W.CLUBS)) build(c.events.concat(c.star).map(x => ({ t: typeof x === 'string' ? x : x.t })), 'club');
    const kindOf = text => cps.find(p => p.parts.length === 1 ? text === p.parts[0] : text.slice(0, p.parts[0].length) === p.parts[0] && text.slice(-p.parts[1].length) === p.parts[1] && text.length > p.parts[0].length + p.parts[1].length);
    // 带着季节和年份的事：月份、日历年份、南北、年级都要对
    const finalTag = /^(大四|大三) /, mIn = (x, ms) => ms.indexOf(x.m) >= 0;
    const RULES = [
      [/开学第一周是军训|开学典礼上|迎新晚会|第一次班会，每个人|英语分级考试|办了校园卡|迎新会，每个新生/, x => x.tag === '大一 9月'],
      [/社团招新摆满|你加入了|哪个社团你都没报/, x => /^大一 1[01]月$/.test(x.tag)],
      [/国庆/, x => x.m === 10], [/五一/, x => x.m === 5], [/中秋/, x => x.m === 9],
      [/秋招|双选会|给你回音的公司/, x => finalTag.test(x.tag) && mIn(x, [9, 10, 11]) && x.year >= 1995],
      [/春招/, x => finalTag.test(x.tag) && x.m === 3 && x.year >= 1995],
      [/考研报名/, x => finalTag.test(x.tag) && x.m === 10],
      [/考研初试/, x => finalTag.test(x.tag) && (x.m === 12 ? x.year >= 2014 : x.m === 1 && x.year <= 2014)],
      [/国考开考/, x => x.m === 11 && x.year >= 1994], [/省考也开考/, x => x.m === 3 && x.year >= 1995], [/教师编制的笔试/, x => x.m === 3 && x.year >= 1998],
      [/毕业论文的题目/, x => finalTag.test(x.tag) && x.m === 12], [/开题报告/, x => finalTag.test(x.tag) && x.m === 1], [/中期检查/, x => finalTag.test(x.tag) && x.m === 4],
      [/毕业答辩/, x => finalTag.test(x.tag) && x.m === 5], [/保研夏令营|拿到推免，提前/, x => /^大三 (5|6|10|11)月$/.test(x.tag)],
      [/期末成绩出来了/, x => x.m === 1], [/四六级|^六级/, x => (x.m === 12 || x.m === 6) && x.year >= 1987 && !/^大一 /.test(x.tag)],
      [/平安夜|冬至|元旦|跨年/, x => x.m === 12], [/暖气|初雪|雪仗/, x => mIn(x, [11, 12])], [/银杏/, x => mIn(x, [10, 11])], [/桂花/, x => (x.m === 9 || x.m === 10) && !(/九月/.test(x.text) && x.m !== 9)],
      [/樱花/, x => (x.m === 3 || x.m === 4) && !(/三月/.test(x.text) && x.m !== 3) && !(/四月/.test(x.text) && x.m !== 4)], [/冰雪大世界|马迭尔|净月潭/, x => mIn(x, [12, 1])], [/红嘴鸥/, x => mIn(x, [11, 12, 1, 3])], [/梅雨/, x => x.m === 6], [/回南天/, x => x.m === 3],
      [/跳蚤市场/, x => x.m === 6 && /^大[一二三] /.test(x.tag)], [/清明/, x => x.m === 4 && x.year >= 2008], [/双十一/, x => x.m === 11 && x.year >= 2010], [/荧光夜跑/, x => x.year >= 2013],
      [/定了三个闹钟|抢票软件/, x => x.m === 1 && x.year >= 2013], [/朋友圈刷了一波加油/, x => x.m === 6 && x.year >= 2012], [/世界读书日|读书节/, x => x.m === 4 && x.year >= 1995],
      [/女生节/, x => x.m === 3 && x.year >= 1995], [/露天电影/, x => x.year <= 1995], [/舞会/, x => x.year >= 1985 && x.year <= 1999], [/广播站/, x => x.year <= 2000],
      [/黑板报/, x => x.year <= 1998], [/开水房/, x => x.year <= 2000], [/校办农场/, x => x.year <= 1992], [/录像厅/, x => x.year >= 1988 && x.year <= 2000],
      [/饭票/, x => x.year <= 1995], [/收到家里的信/, x => x.year <= 1998], [/上学期/, x => !/^大一 (9|10|11|12)月$/.test(x.tag)],
      [/暖气|初雪|雪仗|银杏|冬至那天食堂排起了长队/, (x, L) => W.isNorthSchool(L)], [/桂花|汤圆/, (x, L) => !W.isNorthSchool(L)]
    ];
    const HEN21 = cfg.provinces.find(p => p.name === '河南');
    const errs = [];
    let nLife = 0, nProf = 0, campusSum = 0, twoPlus = 0, sigLives = 0, sigHit = 0, frames = 0, lines = 0, brace = 0, clubLives = 0, clubEvt = 0, both = 0, fareBad = 0, gqBad = 0, teamName = 0, teamSchools = 0;
    const kinds = { campus: 0, cal: 0, club: 0 };
    const sample = []; let braceText = '';
    for (let i = 1; i <= 240; i++) {
      const past = i % 6 === 0, year = past ? [1977, 1985, 1994, 2001, 2008][i % 5] : 2026;
      const score = [700, 665, 640, 610, 585, 560][i % 6];
      const force = { path: 'fill', priority: ['school', 'major', 'city'][i % 3], strategy: ['steady', 'rush', 'safe'][i % 3], club: card => card.options[i % card.options.length].id };
      const r = await live('campus' + i, force, { year, province: HEN21, trackId: 'physics', score });
      const L = r.L;
      const nFrame = L.years.filter(y => y.phase === 'bachelor' || y.phase === 'college').length;
      if (!nFrame) continue;
      nLife++; frames += nFrame;
      const rows = L.log.filter(x => uni(x) && !x.era);
      lines += rows.length;
      const prof = L.edu.school && L.edu.school.type;
      const sigs = (L.edu.school && L.edu.school.sig) || [];
      let nc = 0, ns = 0, team = 0;
      const joined = {};
      const gq = {};
      for (const x of rows) {
        if (/[{}]/.test(x.text)) { brace++; if (!braceText) braceText = x.tag + ' ' + x.text.slice(0, 30); }
        const k = kindOf(x.text);
        if (k) kinds[k.kind]++;
        if (k && k.kind === 'campus') { nc++; if (k.src.c && k.src.c.sig) ns++; }
        if (/^你加入了/.test(x.text)) joined[x.tag] = 1;
        if (/你报了名，进了/.test(x.text) && joined[x.tag]) team++;
        if (/^国庆/.test(x.text)) gq[x.tag] = (gq[x.tag] || 0) + 1;
        for (const [re, ok] of RULES) if (re.test(x.text) && !ok(x, L)) { errs.push(x.tag + '（' + cy(x) + ' 年）' + x.text.slice(0, 18)); break; }
      }
      if (Object.values(gq).some(n => n > 1)) gqBad++;
      if (joined && team) both++;
      if (L.flags.team && L.edu.school && L.edu.school.teams && L.edu.school.teams[L.flags.team]) { teamSchools++; if (rows.some(x => x.text.indexOf(L.edu.school.teams[L.flags.team]) >= 0 && !/你报了名|招牌/.test(x.text))) teamName++; }
      // 散伙饭、毕业照在毕业那一行前面
      const log = L.log;
      log.forEach((x, j) => { if (/散伙饭|毕业照拍了一上午|毕业晚会上|两个编织袋/.test(x.text) && !(x.m === 6 && log[j + 1] && /毕业了。/.test(log[j + 1].text))) fareBad++; });
      if (prof) {
        nProf++; campusSum += nc; if (nc >= 2) twoPlus++;
        if (sigs.length) { sigLives++; if (ns) sigHit++; }
        if (nc >= 3 && sample.length < 2) sample.push(L.edu.school.name + '：' + rows.filter(x => kindOf(x.text) && kindOf(x.text).kind === 'campus').map(x => x.text.slice(0, 15)).join('｜'));
      }
      if (L.flags.club) { clubLives++; if (rows.some(x => kindOf(x.text) && kindOf(x.text).kind === 'club')) clubEvt++; }
    }
    check('  ' + nLife + ' 段人生：在校的纪事平均每个学年 ' + (lines / frames).toFixed(1) + ' 条，其中校历 ' + kinds.cal + ' 条、学校的特点 ' + kinds.campus + ' 条、社团 ' + kinds.club + ' 条', lines / frames >= 20 && kinds.campus > 300 && kinds.club > 100, '');
    check('  有档案的 ' + nProf + ' 段里，平均每段碰到 ' + (campusSum / Math.max(1, nProf)).toFixed(1) + ' 条自己学校的事，' + ((twoPlus / Math.max(1, nProf)) * 100).toFixed(0) + '% 至少两条；有招牌战队的 ' + sigLives + ' 段里 ' + ((sigHit / Math.max(1, sigLives)) * 100).toFixed(0) + '% 碰到了战队的事', nProf > 40 && twoPlus / nProf >= 0.8 && sigLives > 20 && sigHit / sigLives >= 0.8, sample.join('  ‖  '));
    check('  进了战队的 ' + teamSchools + ' 段里，纪事里用的是这所学校自己的队名', teamSchools === 0 || teamName / teamSchools >= 0.8, teamName + '/' + teamSchools);
    check('  社团：卡片只在大一的 10、11 月出现，不会和战队同时进；进了社团的 ' + clubLives + ' 段里 ' + clubEvt + ' 段往后有社团的事；没有留下占位符', both === 0 && brace === 0 && clubLives > 30 && clubEvt / clubLives >= 0.6, (both ? '同一个月既进社团又进战队 ' + both : '') + braceText);
    check('  散伙饭、毕业照、毕业晚会写在毕业那一行前面；国庆一个假期只过一次', fareBad === 0 && gqBad === 0, fareBad + ' / ' + gqBad);
    for (const e of errs.slice(0, 6)) check('  时间不对：' + e, false);
    check('  ' + nLife + ' 段人生的校园纪事，带季节、年份、南北、年级的事都发生在对的时候', !errs.length, errs.length ? errs.length + ' 处' : '');
  }


  console.log('\n【22】意外与诱惑：赌、酒、烟会越陷越深，事故和骗局按真实的频率落到头上');
  {
    const IDS = ['smoke', 'drink', 'drinkMore', 'dui', 'gamble', 'gambleMore', 'gambleBroke', 'invest', 'lend', 'pyramid', 'lottery'];
    const first = card => card.options[0].id;
    const ALL = { path: 'fill', smoke: 'yes', drink: 'yes', drinkMore: 'same', dui: 'drive', gamble: 'play', gambleMore: 'go', pyramid: 'go', lottery: 'buy', invest: 'put', lend: first, car: 'buy', army: 'no' };
    const NONE = { path: 'fill', smoke: 'no', drink: 'no', dui: 'cab', gamble: 'no', gambleMore: 'stop', pyramid: 'no', lottery: 'no', invest: 'no', lend: 'no', army: 'no' };
    const KIND = Object.assign({}, ...IDS.map(id => ({ [id]: 1 })));
    const misc = (L, kind) => (L.mishaps || []).filter(x => x.kind === kind);
    const HEN = cfg.provinces.find(p => p.name === '河南');
    const heAt = (L, age) => { const x = (L.series || []).find(y => y.age === age); return x ? x.he : null; };
    const actions = W.SPEND.filter(it => it.voluntary);
    check('  主动行动只有红色标注的戒烟、戒酒，没有戒赌；没有相应依赖时不能点', actions.length === 2 && actions.every(it => it.danger !== false && it.cost === 0) && !W.SPEND.some(it => /戒赌/.test(it.name)) && W.SPEND.filter(it => it.voluntary).every(it => !it.available(W.createLife('no-vice', cfg))), '');
    const outcomes = {};
    for (const kind of ['smoke', 'drink']) {
      const counts = { success: 0, relapse: 0, failed: 0, reaction: 0 };
      for (let i = 1; i <= 180; i++) {
        const L = W.createLife('quit-' + kind + '-' + i, cfg), it = W.SPEND.find(x => x.id === (kind === 'smoke' ? 'quitSmoke' : 'quitDrink'));
        Object.assign(L, { phase: 'work', age: 35, year: 2026, baseYear: 2026, st: { he: 70, h: 60, k: 60, s: 60 }, flags: { [kind]: 2 }, family: {}, money: { savings: 0, debt: 0, income: 0 }, log: [] });
        L.rng = W.mulberry32(i * 97 + (kind === 'smoke' ? 1 : 2));
        if (!W.canSpend(L, it) || !W.spend(L, it, null)) { outcomes.badAction = true; continue; }
        const text = L.log.map(x => x.text).join('');
        if (/手抖|心慌|烦躁|咳|摸口袋|坐立不安/.test(text)) counts.reaction++;
        if (L.flags[kind] === 0) counts.success++;
        else if (/又接|又喝开|又开|还是没戒掉|戒不掉/.test(text)) counts.failed++;
        else counts.relapse++;
        if (L.money.savings !== 0 || W.spend(L, it, null)) outcomes.badRepeat = true;
      }
      outcomes[kind] = counts;
    }
    check('  180 次主动戒烟：成功、复发、戒不掉都出现过，每次都先写戒断反应', outcomes.smoke.success > 40 && outcomes.smoke.relapse > 20 && outcomes.smoke.failed > 20 && outcomes.smoke.reaction === 180, JSON.stringify(outcomes.smoke));
    check('  180 次主动戒酒：成功、复发、戒不掉都出现过，每次都先写身体反应', outcomes.drink.success > 30 && outcomes.drink.relapse > 20 && outcomes.drink.failed > 20 && outcomes.drink.reaction === 180, JSON.stringify(outcomes.drink));
    check('  主动戒断不花钱，同一年不能重复执行，旧存档能按原样重放', !outcomes.badAction && !outcomes.badRepeat, JSON.stringify(outcomes));
    const replayLives = [W.createLife('quit-replay', cfg), W.createLife('quit-replay', cfg)];
    for (const L of replayLives) Object.assign(L, { phase: 'work', age: 35, year: 2026, baseYear: 2026, flags: { smoke: 2, drink: 2 }, family: {}, money: { savings: 0, debt: 0, income: 0 }, log: [] });
    for (const L of replayLives) for (const id of ['quitSmoke', 'quitDrink']) W.applyResumeEvent(L, { k: 'spend', id });
    check('  存档重放主动戒烟戒酒时，随机结果、纪事和状态与当场一致', JSON.stringify(replayLives[0].log) === JSON.stringify(replayLives[1].log) && replayLives[0].flags.quitSmoke === replayLives[1].flags.quitSmoke && replayLives[0].flags.quitDrink === replayLives[1].flags.quitDrink, JSON.stringify({ a: replayLives[0].log.map(x => x.text), b: replayLives[1].log.map(x => x.text) }));
    let forcedQuits = 0;
    // 一直赌的人
    let played = 0, deep = 0, broke = 0, badBroke = 0, brokeAge = [], debtLeft = 0;
    for (let i = 1; i <= 80; i++) {
      const r = await live('ms-g' + i, ALL, {});
      const L = r.L;
      if (L.flags.gamblePlayed) played++;
      if (L.flags.everGamble || L.flags.gambleBroke) deep++;
      if (L.flags.gambleBroke) {
        broke++; brokeAge.push(L.flags.gambleBroke - L.baseYear + 18);
        const m = misc(L, 'gambleBroke');
        if (!m.length || !(m[0].loss > 0) || !L.log.some(x => /输得一分不剩/.test(x.text)) || !(L.report.tags || []).some(t => /赌输光/.test(t))) badBroke++;
        if (L.money.debt > 0) debtLeft++;
      }
    }
    check('  80 段里每次都上桌的：' + played + ' 段玩过，' + deep + ' 段到过收不住，' + broke + ' 段输光了积蓄（' + brokeAge.slice(0, 8).join('、') + ' 岁）', played >= 45 && deep > played * 0.5 && broke >= 14, '');
    check('  输光的那些：纪事里有「输得一分不剩」，留了欠债的数，报告的标记里有「赌输光过积蓄」' + (debtLeft ? '，退休时还有 ' + debtLeft + ' 段在还债' : ''), broke > 0 && badBroke === 0, '不对 ' + badBroke + ' 段');
    // 从来不赌的人
    let clean = 0, leak = 0;
    for (let i = 1; i <= 40; i++) {
      const r = await live('ms-n' + i, NONE, {});
      if (!(r.seen.some(s => s.id === 'gamble') && r.L.flags.gamblePlayed) && !misc(r.L, 'gamble').length && !r.L.flags.gambleBroke) clean++; else leak++;
    }
    check('  40 段里一次都不上桌的：没有一段赌过、输过钱', leak === 0, leak + ' 段不对');
    // 酒和酒驾
    let drank = 0, depend = 0, duiCards = 0, duiCrim = 0, duiFine = 0, lowerHe = 0, nHe = 0;
    for (let i = 1; i <= 120; i++) {
      const r = await live('ms-d' + i, ALL, {}), L = r.L;
      if (L.flags.drinkTried) drank++;
      if (L.flags.everDrink) depend++;
      duiCards += r.seen.filter(s => s.id === 'dui').length;
      if (L.flags.duiCriminal) duiCrim++;
      if (L.log.some(x => /酒驾被交警拦下|酒后开车被交警拦下/.test(x.text))) duiFine++;
    }
    let soberHe = 0, soberN = 0;
    for (let i = 1; i <= 60; i++) {
      const L = (await live('ms-s' + i, NONE, {})).L, he = heAt(L, 55);
      if (he != null) { soberHe += he; soberN++; }
    }
    check('  120 段里回回都喝、越喝越勤的：' + drank + ' 段喝过，' + depend + ' 段到了离不开酒；酒驾的卡片出现 ' + duiCards + ' 次，' + duiCrim + ' 段醉驾获刑，' + duiFine + ' 段被罚款暂扣驾照', drank > 90 && depend >= 45 && duiCards >= 30 && duiCrim >= 2 && duiFine >= 2, '');
    // 烟
    let maleYes = 0, maleNo = 0, smokeYes = 0, smokeNo = 0, quit = 0, heYes = 0, heNo = 0;
    for (let i = 1; i <= 100; i++) {
      const a = (await live('ms-k' + i, ALL, {})).L, b = (await live('ms-j' + i, NONE, {})).L;
      if (a.cand.gender === 'm') { maleYes++; if (a.flags.everSmoke) smokeYes++; const he = heAt(a, 50); if (he != null) heYes += he; }
      if (b.cand.gender === 'm') { maleNo++; if (b.flags.everSmoke) smokeNo++; const he = heAt(b, 50); if (he != null) heNo += he; }
      if (a.flags.quitSmoke) quit++;
    }
    check('  100 段里递烟就接的：男的 ' + maleYes + ' 段里 ' + smokeYes + ' 段成了烟民（不再替玩家决定戒断）；不接的 ' + maleNo + ' 段里 ' + smokeNo + ' 段成了烟民', maleYes > 30 && smokeYes >= maleYes * 0.45 && quit === 0 && smokeNo === 0, '');
    check('  50 岁时的健康：抽烟的平均 ' + (heYes / Math.max(1, maleYes)).toFixed(1) + '，不抽的平均 ' + (heNo / Math.max(1, maleNo)).toFixed(1), heYes / Math.max(1, maleYes) < heNo / Math.max(1, maleNo) - 2, '');
    // 自动抉择下和统计对照（600 段）
    const G = { m: 0, f: 0 }, inc = (L, k) => { G[L.cand.gender][k] = (G[L.cand.gender][k] || 0) + 1; };
    G.m = { n: 0 }; G.f = { n: 0 };
    let unsettled = 0, nAll = 0, scammed = 0, crim = 0, anyBroke = 0, deep2 = 0, hospital = 0, maxPerYear = 0, maxPerYearWhere = '', investBad = 0, early = 0, late = 0, studentMonth = 0, negSavings = 0;
    // 输光是落到头上的事（和被裁一样不算可选的卡片）
    const OPTIONAL = ['startup', 'switch', 'civilMid', 'jobchange', 'parttimeMaster', 'marriage', 'child', 'child2', 'house', 'car', 'parents', 'marriageCrisis', 'health'].concat(IDS.filter(id => id !== 'gambleBroke'));
    const samples = [];
    for (let i = 1; i <= 1000; i++) {
      const past = i % 5 === 0, year = past ? [1985, 1997, 2007, 2013, 2018][Math.floor(i / 5) % 5] : 2026;
      const r = await live('ms-a' + i, { path: 'fill', army: 'no' }, { year, province: HEN, trackId: 'physics', score: 620 });
      const L = r.L, F = L.flags;
      forcedQuits += r.seen.filter(s => /^(smokeQuit|drinkQuit|gambleQuit)$/.test(s.id)).length;
      G[L.cand.gender].n++; nAll++;
      for (const k of ['everSmoke', 'everDrink', 'scammed', 'duiCriminal', 'gambleBroke', 'everGamble']) if (F[k]) inc(L, k);
      if (F.gambleBroke) anyBroke++; if (F.everGamble) deep2++;
      if (F.scammed) scammed++; if (F.duiCriminal) crim++;
      hospital += misc(L, 'hospital').length;
      if (L.money.savings < -0.5) negSavings++;
      // 一年最多一张可选的卡片
      const per = {};
      for (const s of r.seen) if (OPTIONAL.indexOf(s.id) >= 0) { const y = L.baseYear + (s.age - 18); per[y] = (per[y] || 0) + 1; if (per[y] > maxPerYear) { maxPerYear = per[y]; maxPerYearWhere = s.id; } }
      // 年代：平台理财只出现在 2014～2019，双色球 2003 年起，传销 1995 年起，醉驾获刑 2011 年起
      for (const s of r.seen) {
        if (s.id === 'invest' && /年化 12%/.test(String(s.text)) && !(L.baseYear + (s.age - 18) >= 2014 && L.baseYear + (s.age - 18) <= 2019)) investBad++;
        if (s.id === 'lottery' && /双色球/.test(String(s.text)) && L.baseYear + (s.age - 18) < 2003) early++;
        if (s.id === 'lottery' && L.baseYear + (s.age - 18) < 1987) early++;
        if (s.id === 'pyramid' && L.baseYear + (s.age - 18) < 1995) early++;
        if (s.id === 'dui' && L.baseYear + (s.age - 18) < 2004) early++;
      }
      for (const x of L.mishaps || []) {
        const cy = x.year;
        if (x.kind === 'fraud' && cy < 2011 && /客服|刷单|微信|平台/.test(x.text)) late++;
        if (x.kind === 'theft' && cy < 2015 && /电瓶/.test(x.text)) late++;
        if (x.kind === 'dui' && /醉驾/.test(x.text) && cy < 2011) late++;
      }
      if (F.duiCriminal && F.duiCriminal < 2011) late++;
      // 先后：投资的结果在投出去至少一年以后，输光在「收不住」以后；学生的意外写在暑假
      const inv = L.log.findIndex(x => /你开了户，转进去|你在平台上充了/.test(x.text));
      if (inv >= 0) { const res = L.log.findIndex((x, j) => j > inv && /两年下来|到期连本带息|平台突然提不出钱|退休前，你把投在股票里的钱取了出来/.test(x.text)); if (res >= 0 && L.log[res].age - L.log[inv].age < 1) late++; if (res < 0) unsettled++; }
      const deepAt = L.log.findIndex(x => /把它赢回来/.test(x.text));
      if (F.gambleBroke && (deepAt < 0 || L.log.findIndex(x => /输得一分不剩/.test(x.text)) < deepAt)) late++;
      const mts = new Set((L.mishaps || []).map(x => x.text));
      for (const x of L.log) if (mts.has(x.text) && /^(大[一二三四])/.test(String(x.tag)) && x.m !== 7 && x.m !== 8) studentMonth++;
      if (misc(L, 'gambleBroke').length && misc(L, 'gambleBroke')[0].age !== F.gambleBroke - L.baseYear + 18) late++;
      if (samples.length < 3 && misc(L, 'gambleBroke').length) samples.push(L.log.filter(x => /赢回来|输掉|输得一分不剩|替你还了|谁也没告诉/.test(x.text)).slice(0, 5).map(x => x.tag + ' ' + x.text.slice(0, 22)).join(' ｜ '));
    }
    const pc = (sex, k) => ((G[sex][k] || 0) / G[sex].n * 100).toFixed(1) + '%';
    const pa = k => (((G.m[k] || 0) + (G.f[k] || 0)) / (G.m.n + G.f.n) * 100).toFixed(1) + '%';
    const num = (sex, k) => (G[sex][k] || 0) / G[sex].n * 100, numA = k => (num('m', k) * G.m.n + num('f', k) * G.f.n) / (G.m.n + G.f.n);
    check('  1000 段里不再随机弹出戒烟、戒酒、戒赌卡', forcedQuits === 0, forcedQuits + ' 张');
    check('  1000 段（自动抉择）：男 ' + pc('m', 'everSmoke') + '、女 ' + pc('f', 'everSmoke') + ' 成为烟民（统计 50.5%、2.1%）；酒精依赖 ' + pa('everDrink') + '（统计 4.4%）；赌博收不住 ' + pa('everGamble') + '、输光 ' + pa('gambleBroke') + '（统计：赌博障碍 0.6%～1.2%）；被骗 ' + pa('scammed') + '；醉驾获刑 ' + pa('duiCriminal'),
      num('m', 'everSmoke') >= 40 && num('m', 'everSmoke') <= 62 && num('f', 'everSmoke') >= 0.5 && num('f', 'everSmoke') <= 4.5 && numA('everDrink') >= 1.8 && numA('everDrink') <= 7 && numA('everGamble') <= 2.2 && numA('gambleBroke') <= 0.9 && numA('scammed') >= 2 && numA('duiCriminal') <= 1.2, '');
    check('  住院每段平均 ' + (hospital / nAll).toFixed(2) + ' 次；一年最多一张可选的卡片（最多的一年 ' + maxPerYear + ' 张' + (maxPerYearWhere ? '，' + maxPerYearWhere : '') + '）；存款没有成过负数', hospital / nAll >= 2 && hospital / nAll <= 8 && maxPerYear <= 1 && negSavings === 0, '');
    check('  年代：理财平台只出现在 2014～2019 年、双色球 2003 年起、传销 1995 年起、酒驾卡片 2004 年起、醉驾获刑 2011 年起、刷单和客服的话术 2011 年以后才有；投资的结果在投出去一年以后，输光在收不住以后，学生的意外写在暑假', investBad === 0 && early === 0 && late === 0 && studentMonth === 0, '不对：平台 ' + investBad + '、太早 ' + early + '、太晚或先后 ' + late + '、学生的月份 ' + studentMonth + '、没等到结果的 ' + unsettled);
    if (unsettled) check('  投出去、借出去的钱都等到了结果', false, unsettled + ' 段到退休还没结果');
    for (const s of samples) console.log('     ' + s);
  }


  console.log('\n【23】特长和社团：每人有一个特长，招新时对口的社团排在前面，进了社团事更多');
  {
    const T = W.TALENTS, C = W.CLUBS, probs = [];
    const HEN = cfg.provinces.find(p => p.name === '河南');
    const ids = T.map(t => t.id);
    if (new Set(ids).size !== ids.length) probs.push('特长有重名');
    let sum = 0;
    for (const t of T) { sum += t.w; for (const id of t.clubs) if (!C[id]) probs.push(t.name + '对口的社团不存在：' + id); }
    if (Math.abs(sum - 100) > 0.01) probs.push('特长的占比合起来不是 100：' + sum);
    for (const id of Object.keys(C)) {
      const c = C[id];
      if (!(c.name && c.hint && c.fx)) probs.push('社团 ' + id + ' 的信息不全');
      for (const x of c.events.concat(c.star)) if (typeof x !== 'string' && !(x.t && (x.from == null || x.to == null || x.from <= x.to))) probs.push('社团 ' + id + ' 的事件年份不对');
    }
    const used = new Set(T.reduce((a, t) => a.concat(t.clubs), []).concat(['student', 'volunteer', 'arts', 'sports']));
    for (const id of Object.keys(C)) if (!used.has(id)) probs.push('没有哪种特长会碰到这个社团：' + id);
    check('  ' + T.length + ' 种特长（占比合起来 ' + sum + '），' + Object.keys(C).length + ' 个社团，每个社团有名字、提示、加入时的效果，至少 5 件日常、1 件拿得出手的事', !probs.length, probs.slice(0, 4).join('；'));
    // 抽 2000 个人：各种特长占到的比例和设定的差不多
    const cnt = {};
    for (let i = 1; i <= 2000; i++) { const L = W.createLife('tal' + i, cfg); W.drawCandidate(L, { province: HEN, trackId: 'physics', score: 600 }); cnt[L.cand.talent] = (cnt[L.cand.talent] || 0) + 1; }
    const off = T.filter(t => Math.abs((cnt[t.id] || 0) / 20 - t.w) > 3).map(t => t.name + ' ' + ((cnt[t.id] || 0) / 20).toFixed(1) + '%（设 ' + t.w + '%）');
    check('  抽 2000 个人的特长：每种占到的比例和设定的相差不到 3 个百分点，说不上有特长的最多', !off.length && cnt.none === Math.max.apply(null, Object.values(cnt)), off.join('、'));
    {
      const L = W.createLife('tal-x', cfg); W.drawCandidate(L, { province: HEN, trackId: 'physics', score: 600, talent: 'chess' });
      const L2 = W.createLife('tal-x', cfg); W.drawCandidate(L2, { province: HEN, trackId: 'physics', score: 600, talent: 'nope' });
      const J = W.newJournal(L, { talent: 'chess' });
      check('  成绩登记页上换了特长：用换的那个；写了一个没有的就按占比抽；存档里记着特长', L.cand.talent === 'chess' && !!W.TALENT_BY[L2.cand.talent] && J.talent === 'chess', L.cand.talent + ' / ' + L2.cand.talent + ' / ' + J.talent);
    }
    // 每种特长各 40 段：招新的卡片上，对口的社团带着「和你的特长对口」
    const seenFit = {}; let cardsN = 0, badCard = 0;
    for (const t of T.filter(x => x.id !== 'none')) {
      const valid = t.clubs.filter(id => C[id] && 2026 >= (C[id].from || 0));
      for (let i = 1; i <= 40; i++) {
        const r = await live('tc-' + t.id + i, { path: 'fill', army: 'no', team: 'no' }, { province: HEN, trackId: 'physics', score: 600, talent: t.id });
        const f = r.seen.find(s => s.id === 'club');
        if (!f) continue;
        cardsN++;
        const hit = valid.some(id => f.options.some((o, j) => o === id && f.hints[j].indexOf('和你的特长对口') >= 0));
        if (hit) seenFit[t.id] = (seenFit[t.id] || 0) + 1; else if (valid.length) badCard++;
        if (f.options.length > 5 || f.options[f.options.length - 1] !== 'none') badCard++;
      }
    }
    check('  9 种有特长的人各 40 段：招新的卡片出了 ' + cardsN + ' 张，对口的社团都带着「和你的特长对口」（' + Object.keys(seenFit).length + ' 种特长都碰到了），最后一个选项是「先不参加」，一张卡片不超过 5 个选项', cardsN > 250 && badCard === 0 && Object.keys(seenFit).length === 9, '不对 ' + badCard + ' 张');
    // 过去的年代：每个社团按它出现的年份（W.CLUBS 的 from）才出现在招新卡片上（复读过的按实际入学那一年算）
    let earlyClub = 0, oldCards = 0, earlyInfo = [];
    for (const [year, talent] of [[1985, 'stem'], [1985, 'speech'], [2001, 'speech'], [2003, 'stem'], [2004, 'stem']]) {
      for (let i = 1; i <= 12; i++) {
        const r = await live('te-' + year + talent + i, { path: 'fill', army: 'no', team: 'no' }, { year, province: HEN, trackId: 'physics', score: 650, talent });
        const f = r.seen.find(s => s.id === 'club');
        if (!f) continue;
        oldCards++;
        for (const l of f.labels) { const c = Object.values(W.CLUBS).find(x => x.name === l); if (c && c.from && f.year < c.from) { earlyClub++; if (earlyInfo.length < 3) earlyInfo.push(f.year + ' 年的卡片上有「' + l + '」（' + c.from + ' 年起）'); } }
      }
    }
    check('  过去的年代：' + oldCards + ' 张招新卡片里，每个社团都到了它出现的那一年才有（模拟联合国 2002 年、程序设计竞赛社 2000 年、机器人社 2005 年、数学建模 1995 年）', oldCards > 20 && earlyClub === 0, '不对 ' + earlyClub + ' 张：' + earlyInfo.join(' ‖ '));
    // 进了社团的人事更多
    const clubTexts = new Set(), starTexts = new Set(), campusParts = [];
    for (const c of Object.values(C)) for (const x of c.events) clubTexts.add(typeof x === 'string' ? x : x.t);
    for (const c of Object.values(C)) for (const x of c.star) starTexts.add(x.t);
    for (const e of W.CAMPUS_EVENTS) for (const t of [].concat(e.t)) { const p = String(t).split(/\{\w+\}/); campusParts.push(p); }
    const isCampus = text => campusParts.some(p => p.length === 1 ? text === p[0] : text.slice(0, p[0].length) === p[0] && text.slice(-p[1].length) === p[1] && text.length > p[0].length + p[1].length);
    // 带着特长的工作日常：每一条只属于一种特长
    const spec = {};
    for (const e of W.WORK_EVENTS) {
      if (!e.if) continue;
      const tid = ids.find(id => { try { return e.if({ cand: { talent: id }, focus: '', job: null, money: {} }); } catch (err) { return false; } });
      if (tid) (spec[tid] = spec[tid] || []).push(e.t);
    }
    let joinN = 0, noN = 0, joinClub = 0, noClub = 0, joinCampus = 0, noCampus = 0, star = 0, noStar = 0, matchedN = 0, matchedStar = 0, badTag = 0, leak = 0, workSeen = 0;
    for (let i = 1; i <= 200; i++) {
      for (const join of [true, false]) {
        const r = await live('tj-' + i + (join ? 'a' : 'b'), { path: 'fill', army: 'no', team: 'no', club: card => (join ? card.options[0].id : 'none') }, { province: HEN, trackId: 'physics', score: 620 });
        const L = r.L, rows = L.log.filter(x => /^(大[一二三四])/.test(String(x.tag)));
        const nc = rows.filter(x => clubTexts.has(x.text)).length, st = rows.some(x => starTexts.has(x.text)), cp = rows.filter(x => isCampus(x.text)).length;
        if (join) {
          joinN++; joinClub += nc; joinCampus += cp;
          if (L.flags.clubMatched) matchedN++;
          if (st) { star++; if (L.flags.clubMatched) matchedStar++; }
          if (L.flags.clubStar && (L.report.tags || []).indexOf(L.flags.clubStar) < 0) badTag++;
          if (L.flags.club && L.report.club !== C[L.flags.club].name) badTag++;
        } else { noN++; noClub += nc; noCampus += cp; if (st) noStar++; if (L.flags.club) badTag++; }
        if (!L.report.talent) badTag++;
        for (const x of L.log) for (const tid of Object.keys(spec)) if (spec[tid].indexOf(x.text) >= 0) { workSeen++; if (L.cand.talent !== tid) leak++; }
      }
    }
    check('  200 段进社团的对 200 段不进的：社团的日常每段 ' + (joinClub / joinN).toFixed(1) + ' 条对 ' + (noClub / noN).toFixed(1) + ' 条；五月里拿得出手的事 ' + star + ' 段对 ' + noStar + ' 段（对口的 ' + matchedN + ' 段里有 ' + matchedStar + ' 段）；学校的特点每段 ' + (joinCampus / joinN).toFixed(1) + ' 条对 ' + (noCampus / noN).toFixed(1) + ' 条',
      joinClub / joinN >= 3 && noClub === 0 && star >= 60 && noStar === 0 && matchedN > 100 && matchedStar >= matchedN * 0.4 && joinCampus > noCampus * 1.03, '');
    check('  报告里写着特长和进过的社团，拿得出手的事在标记里；带着特长的工作日常出现了 ' + workSeen + ' 次，都只落在有这种特长的人身上', badTag === 0 && workSeen >= 30 && leak === 0, '标记不对 ' + badTag + ' 处，串了 ' + leak + ' 次');
  }


  console.log('\n【24】录取以后也可以复读：对结果不满意的，放弃这份录取，第二年再考');
  {
    const HEN = cfg.provinces.find(p => p.name === '河南');
    const oo = (year, score) => ({ year, province: HEN, trackId: 'physics', score });
    const STEADY = { path: 'fill', strategy: 'steady', priority: 'school' };
    const firstSchool = L => L.years.find(y => y.phase === 'bachelor' || y.phase === 'college');
    let cards = 0, firstN = 0, firstOk = 0, thirdBad = 0;
    for (let i = 1; i <= 30; i++) {
      const r = await live('rep-c' + i, STEADY, oo(2026, 600));
      r.seen.filter(x => x.id === 'admit').forEach((s, j) => { cards++; const both = s.options.join() === 'ok,repeat' && /放弃这份录取/.test(s.hints.join()); if (j === 0) { firstN++; if (both) firstOk++; } else if (j < 2 && !both) thirdBad++; });
    }
    check('  30 段里的 ' + cards + ' 张录取通知书：每一段的第一张都是「收拾行李去报到」和「不去报到，复读一年」两个选项，没有第三张以前就少了这个选项的', cards > 20 && firstOk === firstN && thirdBad === 0, firstOk + '/' + firstN);
    // 每次都放弃：复读两年、考三次，第三张录取通知书上不再有这个选项
    let okA = 0; const sample = [];
    for (let i = 1; i <= 60; i++) {
      const r = await live('rep-a' + i, Object.assign({}, STEADY, { admit: 'repeat' }), oo(2026, 600));
      const L = r.L, admits = r.seen.filter(s => s.id === 'admit');
      const giveUp = L.log.filter(x => /录取通知书放进了抽屉/.test(x.text)).length, again = L.log.filter(x => /复读班/.test(x.text)).length, scores = L.log.filter(x => /第二年出分/.test(x.text)).length;
      const fs2 = firstSchool(L);
      const good = L.flags.repeats === 2 && admits.length === 3 && admits[0].options.indexOf('repeat') >= 0 && admits[1].options.indexOf('repeat') >= 0 && admits[2].options.join() === 'ok' && /最后一次/.test(admits[1].hints.join()) &&
        giveUp === 2 && again === 2 && scores === 2 && L.baseYear === 2028 && fs2 && fs2.age === 20 && (L.report.tags || []).indexOf('复读过 2 年') >= 0 && L.report.examYear === 2028;
      if (good) okA++; else if (sample.length < 2) sample.push([L.flags.repeats, admits.length, admits.map(s => s.options.join()).join(' '), giveUp, again, scores, L.baseYear, fs2 && fs2.age, (L.report.tags || []).join('/')].join('，'));
    }
    check('  60 段里每次都放弃录取的：都复读两年、考了三次，第二张卡片上写着「这是最后一次机会」，第三张上没有这个选项，20 岁才上大学，报告里记着 2028 年高考和「复读过 2 年」', okA >= 58, sample.join(' ｜ '));
    let okB = 0;
    for (let i = 1; i <= 40; i++) {
      const r = await live('rep-b' + i, Object.assign({}, STEADY, { admit: (card, L) => (L.flags.repeats ? 'ok' : 'repeat') }), oo(2026, 600));
      const L = r.L, admits = r.seen.filter(s => s.id === 'admit'), fs2 = firstSchool(L);
      if (L.flags.repeats === 1 && admits.length === 2 && admits[1].options.indexOf('repeat') >= 0 && L.baseYear === 2027 && fs2 && fs2.age === 19 && (L.report.tags || []).indexOf('复读过一年') >= 0 && L.log.some(x => /第二年出分/.test(x.text))) okB++;
    }
    check('  40 段里只放弃一次的：第二年再考，被录取以后去报到，19 岁上大学，报告的标记是「复读过一年」', okB >= 38, okB + '/40');
    let okC = 0;
    for (let i = 1; i <= 20; i++) {
      const r = await live('rep-p' + i, Object.assign({}, STEADY, { fail: 'work', admit: (card, L) => (L.flags.repeats ? 'ok' : 'repeat') }), oo(1985, 650));
      const L = r.L;
      if (L.baseYear === 1986 && L.cand.rates && L.cand.rates.byYear === true && Math.abs(L.cand.rates.u - W.yearRates(1986, cfg).u) < 1e-9 && (L.report.tags || []).indexOf('复读过一年') >= 0) okC++;
    }
    check('  1985 年被录取后放弃、1986 年再考的：录取率换成 1986 年的数，报告里记着 1986 年高考', okC >= 18, okC + '/20');
    // 自动抉择：结果比该上的差的人放弃得多，其余很少；卡片上的权重和结果对得上
    let nCard = 0, badW = 0, gave = 0, unhappyN = 0, unhappyGave = 0;
    const text = card => card.text.join('');
    // 卡片上的注记和该有的权重：滑档、走了专科、没过本科线的 8% 或 15%；被调剂、退一步的 4%～15%；没有注记的 1.5%，也可能是录取到民办本科（8%）
    const weightOk = card => {
      const t = text(card), w = (card.w || { repeat: 0 }).repeat;
      return /走了专科|没过本科线|滑档了/.test(t) ? [0.08, 0.15].indexOf(w) >= 0 : /被调剂|分数线涨了|浪费了一些分|学校降了一档|走了保底/.test(t) ? [0.04, 0.08, 0.15].indexOf(w) >= 0 : [0.015, 0.08].indexOf(w) >= 0;
    };
    const unhappyRe = /滑档了|浪费了一些分|分数线涨了|学校降了一档|走了保底|走了专科|没过本科线/;
    for (let i = 1; i <= 300; i++) {
      await live('rep-w' + i, Object.assign({}, STEADY, { admit: card => {
        nCard++;
        const unhappy = unhappyRe.test(card.text.join(''));
        const r = W.autoChoice(card);
        const w = card.w || { repeat: 0 };
        // 卡片上的注记：滑档、退一步的只能掉到专科（15%）或民办本科（8%）；只被调剂的 4%；没有注记的 1.5%，也可能是录取到民办本科（8%）
        const ok = weightOk(card);
        if (unhappy) unhappyN++;
        if (!ok) badW++;
        if (r === 'repeat') { gave++; if (unhappy) unhappyGave++; }
        return r;
      } }), oo(2026, 560));
    }
    check('  300 段（自动抉择）：' + nCard + ' 张录取通知书里 ' + gave + ' 次放弃；卡片上放弃的权重：滑档、退一步、走了专科的 8%～15%（只被调剂的 4%），其余 1.5%（录取到民办本科的 8%）', badW === 0 && gave >= 1 && gave / nCard <= 0.06, '权重不对 ' + badW + ' 张');
  }


  console.log('\n【25】考研时可以跨考：换一个方向读研');
  {
    const HEN = cfg.provinces.find(p => p.name === '河南');
    const oo = (year, score) => ({ year, province: HEN, trackId: 'physics', score });
    const STEADY = { path: 'fill', strategy: 'steady', priority: 'school' };
    const ownOf = L => W.MAJORS.find(m => m.name === (L.edu.majorFrom || (L.edu.major && L.edu.major.name)));
    // 选了考研的人都会被问一句
    let n = 0, asked = 0, bad = 0, medBad = 0, ownLaw = 0, lawBad = 0, orderBad = 0;
    for (let i = 1; i <= 120; i++) {
      const r = await live('cr-a' + i, Object.assign({}, STEADY, { graduate: 'master', cross: 'stay' }), oo(2026, 620));
      const L = r.L;
      if (L.edu.level !== 'bachelor' && L.edu.level !== 'master' && L.edu.level !== 'phd') continue;
      const c = r.seen.find(s => s.id === 'cross');
      if (!c) continue;
      n++; asked++;
      const own = ownOf(L), g = r.seen.findIndex(s => s.id === 'graduate'), ci = r.seen.indexOf(c);
      if (c.options[0] !== 'stay' || c.options.length !== 4 || c.labels[0] !== '考本专业' || !/麦可思/.test(c.text)) bad++;
      if (own && c.options.indexOf(own.id) >= 0) bad++;
      if (own && own.id !== 'med' && c.options.indexOf('med') >= 0) medBad++;
      if (own && own.id === 'law') { ownLaw++; if (c.options.indexOf('law') >= 0) lawBad++; }
      if (ci !== g + 1 || c.age !== r.seen[g].age || c.age !== 21 + (L.flags.repeats || 0) + (L.flags.veteran ? 2 : 0)) orderBad++;
      if (L.flags.crossTo) bad++;
    }
    check('  ' + n + ' 段选了考研的：紧接着问了一句「考本专业，还是跨考」（大四 9 月），选项是「考本专业」加三个别的方向，卡片上写着麦可思的统计；没有本专业，学医的以外没有临床医学，学法的没有法学（法硕只收本科不是法律的）', n > 80 && asked === n && bad === 0 && medBad === 0 && lawBad === 0 && orderBad === 0, '选项不对 ' + bad + '，临床 ' + medBad + '，法学 ' + lawBad + '，先后 ' + orderBad);
    // 决定跨考、考上的：研究生读的是新的方向，报告里写着
    let nx = 0, okX = 0; const sample = [];
    for (let i = 1; i <= 120; i++) {
      const r = await live('cr-b' + i, Object.assign({}, STEADY, { graduate: 'master', cross: card => card.options[1].id, second: 'work' }), oo(2026, 620));
      const L = r.L;
      if (!L.flags.crossTo || (L.edu.level !== 'master' && L.edu.level !== 'phd')) continue;
      nx++;
      const m = W.MAJORS.find(x => x.id === L.flags.crossTo);
      const ok = L.edu.major === m && !!L.edu.majorFrom && L.edu.majorFrom !== m.name && (L.report.tags || []).indexOf('跨专业读研') >= 0 && /跨考/.test(L.report.summary) &&
        L.log.some(x => /决定跨考/.test(x.text)) && L.log.some(x => /跨考.*考上了|跨考.*上岸/.test(x.text));
      if (ok) okX++; else if (sample.length < 2) sample.push([L.edu.level, L.edu.major && L.edu.major.name, m && m.name, L.edu.majorFrom, (L.report.tags || []).join('/'), L.report.summary.slice(0, 60)].join('，'));
    }
    check('  120 段里决定跨考、考上的 ' + nx + ' 段：研究生读的是跨考的那个方向，身份和报告里写着本科的专业和「跨考」，纪事里有「决定跨考」和「跨考…考上了」', nx > 15 && okX === nx, sample.join(' ｜ '));
    // 自动抉择下跨的比例：卡片上的权重按本科专业定（管理学 44%、经济学 40%、医学 12%，其余 25%）
    const CM = cfg.prob.crossMajor || {}, by = CM.byMajor || {};
    // 只跑到这张卡片就停（抛一个记号出来），可以多跑一些
    const STOP = {};
    let cards = 0, crossed = 0, badW = 0; const byName = {};
    for (let i = 1; i <= 2500; i++) {
      reseed(i * 7 + 3);
      const L = W.createLife('cr-p' + i, cfg);
      const ctx = { opts: oo(2026, 600), ask: async card => {
        if (card.id !== 'cross') return W.autoChoice(card);
        cards++;
        const own = W.MAJORS.find(m => m.id === (L.edu.major && L.edu.major.id)), share = own && by[own.id] != null ? by[own.id] : CM.shareOfPostgrad;
        if (!(Math.abs(card.w.stay - (1 - share)) < 1e-9) || Math.abs(card.options.slice(1).reduce((a, id) => a + card.w[id], 0) - share) > 1e-9) badW++;
        const r = W.autoChoice(card);
        if (r !== 'stay') { crossed++; const k = own ? own.name : '(无)'; byName[k] = (byName[k] || 0) + 1; }
        throw STOP;
      }, waitYear: async () => {}, waitFor: async () => {}, view() {}, stage() {}, refresh() {} };
      try { await W.runLife(L, ctx); } catch (e) { if (e !== STOP) throw e; }
    }
    const share = crossed / Math.max(1, cards);
    check('  自动抉择：' + cards + ' 张卡片里 ' + (share * 100).toFixed(1) + '% 跨考（统计 26%）；卡片上的权重按本科专业定，管理学、经济学 40% 以上，医学 12%，其余 25%；考上的机会是本专业的九成', cards > 200 && share >= 0.17 && share <= 0.36 && badW === 0 && W.CROSS_FACTOR === 0.9 && by.biz === 0.44 && by.econ === 0.40 && by.med === 0.12, '权重不对 ' + badW + ' 张；跨得最多的三个：' + Object.keys(byName).sort((a, b) => byName[b] - byName[a]).slice(0, 3).map(k => k + ' ' + byName[k]).join('、'));
    // 二战考上研究生的，读的也是跨考的方向
    let againOk = 0, againN = 0;
    for (let i = 1; i <= 80; i++) {
      const r = await live('cr-c' + i, Object.assign({}, STEADY, { graduate: 'master', cross: card => card.options[1].id, second: 'again', third: 'work' }), oo(2026, 620));
      const L = r.L;
      if (!L.flags.crossTo || (L.edu.level !== 'master' && L.edu.level !== 'phd') || !r.seen.some(s => s.id === 'second')) continue;
      againN++;
      if (W.MAJORS.find(x => x.id === L.flags.crossTo) === L.edu.major && L.log.some(x => /跨考.*第二年上岸了/.test(x.text))) againOk++;
    }
    check('  二战考上研究生的 ' + againN + ' 段：读的也是跨考的方向，纪事里是「跨考…，第二年上岸了」', againN > 5 && againOk === againN, againOk + '/' + againN);
  }


  console.log('\n【26】时代的机会：下海、海南、认购证、入世做外贸、开网店、公众号、短视频、新能源、人工智能；行业的年代');
  {
    const HEN = cfg.provinces.find(p => p.name === '河南');
    const CH = W.ERA_CHANCES, probs = [];
    const ids = CH.map(c => c.id);
    if (new Set(ids).size !== ids.length) probs.push('机会有重名');
    for (const c of CH) {
      if (!(c.y >= 1978 && c.y <= 2026 && c.m >= 1 && c.m <= 12 && c.title && c.text.length && c.options.length >= 2 && c.who && c.apply)) probs.push(c.id + ' 的信息不全');
      if (c.options[c.options.length - 1].id !== 'no') probs.push(c.id + ' 的「不去」应该排在最后');
      for (const k of Object.keys(c.w)) if (!c.options.some(o => o.id === k)) probs.push(c.id + ' 的权重对不上选项');
      const tot = Object.values(c.w).reduce((a, b) => a + b, 0);
      if (!(tot > 0 && tot < 1) || Object.values(c.w).some(x => !(x > 0))) probs.push(c.id + ' 的权重不对');
      for (const f of c.follow || []) {
        if (!(f.y >= c.y && f.m >= 1 && f.m <= 12 && f.when.length && (f.t || f.outs))) probs.push(c.id + ' 的后话不对');
        if (f.outs) { let last = 0; for (const o of f.outs) { if (!(o.p > last && o.t)) probs.push(c.id + ' 的后话概率不对'); last = o.p; } if (last !== 1) probs.push(c.id + ' 的后话概率合起来不是 1'); }
      }
    }
    const E = cfg.era.events;
    check('  ' + CH.length + ' 次时代的机会（1984～2023 年）：年份、月份、选项、权重、后话都对得上；时代事件 ' + E.length + ' 条，月份都在 1～12 月', !probs.length && E.length >= 100 && E.every(e => e.m >= 1 && e.m <= 12), probs.slice(0, 4).join('；'));
    // 每一次都走到那张卡片：选了以后，当年记下的那句和后面的后话都在纪事里
    const plan = [
      ['xiahai84', 1981, 'work', 'sea', /你交了辞职报告/, /抢购风那几天/],
      ['hainan', 1985, 'work', 'go', /渡过琼州海峡/, /海南的房地产泡沫破了/],
      ['stock92', 1989, 'work', 'buy', /买了一批认购证/, /中签|翻了|换了一辆车/],
      ['wto', 1998, 'work', 'go', /跳去了一家外贸公司/, /订单少了一半/],
      ['taobao', 2000, 'work', 'open', /注册了店铺/, /双十一.*包快递包到了天亮|大不如前/],
      ['weibo', 2008, 'work', 'do', /深夜写了第一篇文章/, /百万|打开率/],
      ['video', 2013, 'work', 'do', /拍了第一条视频/, /直播带货|全职主播/],
      ['ev', 2015, 'fill', 'go', /跳去了一家电池厂/, /年终奖发了四个月/, { major: 'm1', graduate: 'job' }],
      ['ai', 2017, 'fill', 'pro', /转去了做 AI 应用的组/, /DeepSeek 刷屏/, { major: 'm0', graduate: 'job' }]
    ];
    const rows = [];
    let bad = 0, minSeen = 1e9;
    for (const [id, year, pth, pick, said, after, more] of plan) {
      const ch = CH.find(c => c.id === id);
      let seen = 0, ok = 0;
      for (let i = 1; i <= 24; i++) {
        const force = Object.assign({ path: pth, strategy: 'steady', priority: 'school', army: 'no', graduate: 'job' }, more || {});
        force[id] = pick;
        const r = await live('wave-' + id + i, force, { year, province: HEN, trackId: 'physics', score: 600 });
        const L = r.L, c = r.seen.find(s => s.id === id);
        if (!c) continue;
        seen++;
        // 卡片在那一年的那一个月出现（工作的人是那一格；在校生是那一个月）
        const frame = ch.m >= 7 ? ch.y : ch.y - 1;
        const good = L.year >= ch.y && (L.log.some(x => said.test(x.text)) || pick === 'no') && L.log.some(x => after.test(x.text)) && ch.w[pick] != null &&
          r.seen.filter(s => s.id === id).length === 1 && L.flags['ch_' + id] === frame;
        if (good) ok++;
      }
      minSeen = Math.min(minSeen, seen);
      rows.push(id + ' ' + seen + '/24');
      if (seen < 6 || ok !== seen) bad++;
    }
    check('  九次机会各跑 24 段（都在那一年前后工作或读书）：' + rows.join('，') + '；出现了卡片的，纪事里都有当年那句和后面的后话', bad === 0, bad ? '有 ' + bad + ' 次不对' : '');
    // 赶上风口的那几年多一份收入；行业的年代
    const mk = (year, extra, seed) => { const L = W.createLife('wb' + (seed || year), cfg); Object.assign(L, { year, age: 40, phase: 'work', cityTier: '二线', city: '郑州', workProv: '河南', job: { title: '职员', jobs: ['职员', '主管', '经理'], salary: 120000, base: 120000, sector: 'corporate', stab: 0.8, level: 0, startYear: year - 5, track: 'office' }, st: { k: 60, h: 60, he: 70, s: 60 }, flags: Object.assign({}, extra || {}) }, { cand: { q: 3, urban: true, prov: HEN, rates: {} } }); return L; };
    const income = L => { L.pen = { years: 0, sumIdx: 0, n: 0, account: 0 }; W.workEconomics(L, null); return L.money.income; };
    const w = { id: 'taobao', from: 2004, until: 2015, share: [[2008, 0.5], [2012, 0.3], [9999, 0.06]] };
    const base = income(mk(2005, null, 'same')), withWave = income(mk(2005, { wave: w }, 'same'));
    const civil = L => { L.edu = { level: 'bachelor', tier: 'public', major: { id: 'civil', name: '土木·建筑类' }, year: 0 }; return L; };
    const track = (L, t) => { L.job.track = t; return L; };
    check('  赶上风口：2005 年开网店的人，年收入多五成（' + Math.round(withWave / base * 100) / 100 + ' 倍）；往后的比例 2009 年 30%、2013 年起 6%',
      Math.abs(withWave / base - 1.5) < 1e-6 && W.waveShare(w, 2008) === 0.5 && W.waveShare(w, 2009) === 0.3 && W.waveShare(w, 2012) === 0.3 && W.waveShare(w, 2013) === 0.06 && W.waveShare(w, 2016) === 0.06, '');
    check('  行业的年代：土木建筑 2010 年 ×1.2、2022 年 ×0.92；互联网 2018 年 ×1.1；制造业 2005 年 ×1.08、2010 年 ×1；1990 年的工人 ×1', W.eraBonus(civil(mk(2010))) === 1.2 && W.eraBonus(civil(mk(2022))) === 0.92 && W.eraBonus(track(mk(2018), 'tech')) === 1.1 && Math.abs(W.eraBonus(track(mk(2005), 'mfg')) - 1.08) < 1e-9 && W.eraBonus(track(mk(2005), 'office')) === 1 && W.eraBonus(track(mk(2010), 'mfg')) === 1 && W.eraBonus(mk(1990)) === 1, '');
    check('  创业的念头：2015、2016 年是平时的三倍，1984、1992 年两倍，2001 年不加分', W.startupEraMult({ year: 2015 }) === 3 && W.startupEraMult({ year: 2016 }) === 3 && W.startupEraMult({ year: 1984 }) === 2 && W.startupEraMult({ year: 1992 }) === 2 && W.startupEraMult({ year: 2001 }) === 1, '');
    // 新加的时代事件写进了纪事
    const a = (await live('wave-ev1', { path: 'fill', strategy: 'steady', army: 'no', graduate: 'job' }, { year: 2003, province: HEN, trackId: 'physics', score: 600 })).L;
    const b = (await live('wave-ev2', { path: 'fill', strategy: 'steady', army: 'no' }, { year: 1980, province: HEN, trackId: 'physics', score: 600 })).L;
    const has = (L, re) => L.log.some(x => x.era && re.test(x.text));
    check('  新加的时代事件在纪事里：2003 年高考的人看到「四万亿」「双十一」「复兴号」；1980 年的人看到「公司元年」「海南建省」「上海证券交易所」', has(a, /2008 年 11 月，国家推出四万亿/) && has(a, /2009 年 11 月，第一个「双十一」/) && has(a, /2017 年 6 月，复兴号/) && has(b, /1984 年 11 月，后来人们把这一年叫作「公司元年」/) && has(b, /1988 年 4 月，海南建省/) && has(b, /1990 年 12 月，上海证券交易所/), '');
  }

  console.log('\n【27】逻辑体检：学校里的事对得上年代，过去的年份录取到那年有的学校、叫那年的名字，专业有冷热，起薪和配偶的退休说得通');
  {
    const HEN27 = cfg.provinces.find(p => p.name === '河南');
    const uniRow = x => /^(大[一二三四])/.test(String(x.tag)) && !x.era;
    const calOf = x => (x.m >= 7 ? x.year : x.year + 1);
    const mid = a => { const x = a.slice().sort((u, v) => u - v); return x.length ? x[Math.floor(x.length / 2)] : NaN; };
    // 1. 学校里的事：每一样东西都有自己的年份
    const RULES27 = [
      [/军训/, 1990, '军训'], [/校园卡/, 2000, '校园卡'], [/英语分级/, 1995, '英语分级'], [/绩点/, 1995, '绩点'], [/双十一/, 2015, '双十一'],
      [/国庆假期/, 2000, '国庆假期'], [/五一假期/, 2000, '五一假期'], [/清明假期/, 2008, '清明假期'], [/街舞/, 1998, '街舞社'],
      [/RoboMaster/, 2015, 'RoboMaster'], [/方程式|赛车/, 2010, '方程式赛车'], [/篮球联赛/, 1998, 'CUBA'], [/模拟联合国/, 2002, '模拟联合国'],
      [/炒股/, 2000, '模拟炒股'], [/微格/, 2000, '微格教室'], [/普通话水平测试/, 1995, '普通话水平测试'], [/夏令营/, 2010, '保研夏令营'],
      [/推免|保研/, 1985, '推免'], [/师范生誓言/, 2007, '师范生誓言'], [/转到了/, 2000, '转专业'], [/赛艇队|帆船队/, 1999, '赛艇队'],
      [/手机/, 2004, '手机'], [/空调/, 2003, '空调'], [/洪崖洞/, 2018, '洪崖洞'], [/冰雪大世界/, 2000, '冰雪大世界'], [/方特/, 2008, '方特'], [/国家博物馆/, 2003, '国家博物馆']
    ];
    const early = {}, seen27 = {};
    let nRows = 0, nLife27 = 0, admitBad = [], named = 0, renamedLives = 0, fitBad = 0, fitN = 0, colTitle = 0;
    const samples = [];
    const years27 = [1978, 1985, 1994, 2001, 2008, 2014, 2020];
    for (const y of years27) for (let i = 1; i <= 10; i++) {
      const score = [665, 610, 560, 500, 450][i % 5];
      const r = await live('logic' + y + '_' + i, { path: 'fill', strategy: ['steady', 'rush', 'safe'][i % 3], priority: 'school', admit: 'ok' }, { year: y, province: HEN27, trackId: 'physics', score });
      const L = r.L;
      const rows = L.log.filter(uniRow);
      if (!rows.length) continue;
      nLife27++;
      for (const x of rows) {
        nRows++;
        const cy = calOf(x);
        for (const [re, from, label] of RULES27) if (re.test(x.text)) {
          (seen27[label] = seen27[label] || { n: 0, late: 0 });
          if (cy < from) { early[label] = (early[label] || 0) + 1; if (samples.length < 4) samples.push(label + '：' + cy + ' 年「' + x.text.slice(0, 24) + '」'); }
          else seen27[label].late++;
        }
      }
      // 录取通知书：过去的年份写那年的校名，不写今天的排名、保研率和「985」这些说法
      const ad = r.seen.find(s => s.id === 'admit'), s = L.edu.school, past = !!(W.isPastYear && W.isPastYear(L));
      if (ad && past) {
        if (s) {
          named++;
          if (ad.title !== s.name) admitBad.push('标题不是校名：' + ad.title);
          const txt = String(ad.text || '');
          const mw = txt.match(/(^|[^0-9])985|(^|[^0-9])211|软科|保研率|世界排名|双一流|投档线/);
          if (mw) admitBad.push('写了今天才有的说法：' + ad.title + '「' + mw[0] + '」' + txt.slice(Math.max(0, mw.index - 12), mw.index + 12));
          if (s.name !== s.today) { renamedLives++; if (txt.indexOf('这所学校今天叫' + s.today) < 0) admitBad.push('没注今天的校名：' + s.name); }
          else if (txt.indexOf('这所学校今天叫') >= 0) admitBad.push('多注了今天的校名：' + s.name);
          if (s.line) admitBad.push('过去的日子还留着投档线：' + s.name);
          if (L.report.school.indexOf(s.name) !== 0 || L.report.rankLine) admitBad.push('报告里的学校不对：' + L.report.school);
          if (W.schoolLabel(s).indexOf(s.name) !== 0) admitBad.push('身份页的学校不对：' + W.schoolLabel(s));
          if (!L.log.some(x => x.text.indexOf('的' + s.name + '读了') >= 0)) admitBad.push('纪事里没有用那年的校名：' + s.name);
          if (/被调剂了/.test(txt) && s.type && L.edu.major) { fitN++; if (W.typeFit(s.type, L.edu.major.id) < 0.6) fitBad++; }
        }
        else if (L.edu.tier === 'college' && ad.title === '专科') colTitle++;
      }
    }
    const earlyList = Object.keys(early);
    check('  ' + nLife27 + ' 段（1978～2020 年高考）在校的纪事 ' + nRows + ' 行：' + RULES27.length + ' 样东西都只出现在它已有的年份以后（军训 1990、校园卡 2000、双十一 2015、CUBA 1998、RoboMaster 2015、赛艇队 1999、手机 2004…）', nLife27 >= 40 && nRows > 2000 && earlyList.length === 0, earlyList.map(k => k + ' ' + early[k]).join('、') + ' ' + samples.join(' ‖ '));
    check('  这些东西后来的年份里都出现了（没被门槛挡没了）：' + ['军训', '校园卡', '绩点', '双十一', '推免'].map(k => k + ' ' + ((seen27[k] || {}).late || 0) + ' 行').join('、'), ['军训', '绩点', '双十一', '推免'].every(k => (seen27[k] || {}).late >= 5) && (seen27['校园卡'] || {}).late >= 2, '');
    check('  过去的年份的录取通知书：' + named + ' 段写的是那年的校名（' + renamedLives + ' 段和今天不一样，注了「这所学校今天叫…」），不写今天的排名、保研率、投档线；报告和身份页用的是那年的校名；被调剂到的 ' + fitN + ' 个专业都是这类学校开得出来的；专科就叫「专科」（' + colTitle + ' 段）', named >= 20 && renamedLives >= 5 && colTitle >= 3 && admitBad.length === 0 && fitBad === 0, admitBad.slice(0, 3).join('；'));
    // 2. 每一档每一年的学校：那年要已经招收本科生，校名是那年的，多半在本省，成绩靠前的进这一档里靠前的学校
    let bad = [], n = 0, home = 0, other = 0, toCollege = 0, homePub = 0, nPub = 0; const rk = {};
    for (const year of [1977, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020, 2024]) for (const tier of ['985', '211', 'public']) for (const pos of [0.1, 0.5, 0.9]) for (let i = 0; i < 6; i++) {
      const L = W.createLife('pick' + year + tier + Math.round(pos * 10) + i, cfg);
      W.drawCandidate(L, { year, province: HEN27, trackId: 'physics', score: 500 });
      L.baseYear = year; L.year = year;
      const rt = L.cand.rates, lo = { '985': rt.top2, '211': rt.c985, public: rt.c211 }[tier], hi = { '985': rt.c985, '211': rt.c211, public: rt.pub }[tier];
      L.cand.pct = lo + (hi - lo) * pos;
      const res = W.admit(L, { priority: 'school', strategy: 'steady', major: 'cs' });
      if (!res.profile) { if (res.tier === 'college') toCollege++; else bad.push(year + ' ' + tier + ' 没挑到学校'); continue; }
      n++;
      if (!W.schoolExisted(cfg, res.profile.name, year)) bad.push('那年还没有：' + res.name);
      if (W.schoolNameAt(cfg, res.profile.name, year) !== res.name) bad.push('校名不对：' + res.name);
      if (res.profile.nature === '民办') bad.push('过去的日子挑到民办：' + res.name);
      if (res.profile.prov === '河南') { home++; if (tier === 'public') homePub++; }
      if (tier === 'public') nPub++;
      (rk[tier + pos] = rk[tier + pos] || []).push(res.profile.rk || 9999);
    }
    const mean = a => a.reduce((u, v) => u + v, 0) / Math.max(1, a.length);
    const orderOk = ['985', '211', 'public'].every(t => mean(rk[t + 0.1]) < mean(rk[t + 0.5]) && mean(rk[t + 0.5]) < mean(rk[t + 0.9]) && mean(rk[t + 0.9]) - mean(rk[t + 0.1]) >= (t === '985' ? 20 : 60));
    check('  1977～2024 年、三档、成绩在档次的前中后：' + (n + toCollege) + ' 次录取里 ' + n + ' 次挑到了那年已经有的学校（其余 ' + toCollege + ' 次退到了专科；公办本科里 ' + (homePub / Math.max(1, nPub) * 100).toFixed(0) + '% 在本省，211 以上本省只有郑州大学），档内名次 985 ' + mean(rk['9850.1']).toFixed(0) + ' / ' + mean(rk['9850.5']).toFixed(0) + ' / ' + mean(rk['9850.9']).toFixed(0) + '，211 ' + mean(rk['2110.1']).toFixed(0) + ' / ' + mean(rk['2110.5']).toFixed(0) + ' / ' + mean(rk['2110.9']).toFixed(0) + '，公办本科 ' + mean(rk['public0.1']).toFixed(0) + ' / ' + mean(rk['public0.5']).toFixed(0) + ' / ' + mean(rk['public0.9']).toFixed(0), n + toCollege === 594 && n >= 560 && bad.length === 0 && homePub / Math.max(1, nPub) >= 0.2 && orderOk, bad.slice(0, 3).join('；'));
    // 3. 校名和建校年份
    const H = cfg.schoolHistory, nm = (name, y) => W.schoolNameAt(cfg, name, y), ex = (name, y) => W.schoolExisted(cfg, name, y);
    let tblBad = 0;
    for (const name of Object.keys(H.schools)) {
      const e = H.schools[name];
      if (!(e.f >= 1890 && e.f <= 2024) || !cfg.schoolByName[name]) tblBad++;
      let last = e.f - 1;
      for (const rg of e.n) { if (!(rg[0] > last && rg[1] >= rg[0] && rg[1] <= 2024)) tblBad++; last = rg[1]; }
    }
    check('  校名按年份：华中工学院（1985）→ 华中理工大学（1995）→ 华中科技大学（2001）；成都电讯工程学院、北京广播学院、北京钢铁学院、开封师范学院、四川联合大学；深圳大学 1983 年、南方科技大学 2011 年才有', nm('华中科技大学', 1985) === '华中工学院' && nm('华中科技大学', 1995) === '华中理工大学' && nm('华中科技大学', 2001) === '华中科技大学' && nm('电子科技大学', 1980) === '成都电讯工程学院' && nm('中国传媒大学', 2000) === '北京广播学院' && nm('北京科技大学', 1978) === '北京钢铁学院' && nm('河南大学', 1978) === '开封师范学院' && nm('四川大学', 1995) === '四川联合大学' && nm('清华大学', 1985) === '清华大学' && !ex('深圳大学', 1982) && ex('深圳大学', 1983) && !ex('南方科技大学', 2010) && ex('南方科技大学', 2011) && !ex('宁波诺丁汉大学', 2003), '');
    check('  沿革表：' + Object.keys(H.schools).length + ' 所学校的起始年和曾用名都对得上（档案里有的学校、起始年 1890～2024、曾用名不重叠、表里没有的从 ' + H.defaultFrom + ' 年起才用）', tblBad === 0 && Object.keys(H.schools).length >= 400 && !ex('北京电子科技学院', 2011) && ex('北京电子科技学院', 2012), '不对 ' + tblBad + ' 所');
    // 4. 对方：第一份工作到毕业那年才定；哪一年退休；退休后是养老金
    let badJob = 0, badRa = 0, badPen = 0, badStatus = 0, pastJob = 0, pastN = 0, working = 0; const rep = [], raList = [];
    for (let i = 1; i <= 300; i++) {
      const L = W.createLife('sp27_' + i, cfg);
      W.drawCandidate(L, { province: HEN27, trackId: 'physics', score: 600 });
      const year = i % 2 ? 2026 : 1985;
      L.baseYear = L.year = year; L.phase = 'bachelor'; L.edu = { level: 'bachelor', tier: '211', major: { id: 'cs' }, year: 0 };
      W.makePartner(L);
      const s = L.family.spouse, grad = { highschool: 18, college: 21, bachelor: 22, master: 25, phd: 28 }[s.eduLevel];
      if (L.age + s.ageDiff < grad && s.job) badJob++;
      const born = L.year - (L.age + s.ageDiff), gy = born + grad;
      const job = W.spouseJob(Object.assign({}, L, { age: grad - s.ageDiff, year: gy, st: { k: 70 } }), s);
      if (job.startYear !== gy) badJob++;
      if (gy <= 1993) { pastN++; const t = W.TRACK(job.track); if (!(t && (t.assigned || t.both))) pastJob++; }
      if (!s.working) continue;
      working++;
      const L40 = Object.assign({}, L, { age: 40 - s.ageDiff, year: born + 40 });
      const ra = W.spouseRetireAge(L40, s); raList.push(s.gender + s.eduLevel + ':' + ra);
      if (s.gender === 'm' ? !(ra >= 60 && ra <= 63) : s.eduLevel !== 'highschool' ? !(ra >= 55 && ra <= 58) : !(ra >= 50 && ra <= 55)) badRa++;
      const at = age => W.spouseIncomeOf(Object.assign({}, L, { age: age - s.ageDiff, year: born + age }), s);
      const last = at(ra - 1), pen = at(ra);
      if (!(last > 0) || !(pen > 0) || !(pen < last)) badPen++;
      else rep.push(pen / last);
      const st = W.spouseStatus(Object.assign({}, L, { age: ra - s.ageDiff, year: born + ra })), st0 = W.spouseStatus(Object.assign({}, L, { age: ra - 1 - s.ageDiff, year: born + ra - 1 }));
      if (!/^已退休，月养老金约 \d+ 元$/.test(st) || !/做|全职|没在上班/.test(st0) || /已退休/.test(st0)) badStatus++;
    }
    check('  300 个恋爱对象：第一份工作在毕业那一年才定（' + (pastN ? '过去的日子里是国家分配的那些去处 ' + (pastN - pastJob) + '/' + pastN : '') + '）', badJob === 0 && pastJob === 0, '不对 ' + badJob + ' 个，分配年代不对 ' + pastJob + ' 个');
    check('  上班的 ' + working + ' 个对象：男 60～63 岁、女干部和灵活就业的 55～58 岁、女工人 50～55 岁退休（' + Array.from(new Set(raList)).sort().join(' ').slice(0, 90) + '）；退休前一年还在上班，退休那一年起是养老金，家人页写「已退休，月养老金约 X 元」', working > 100 && badRa === 0 && badStatus === 0 && badPen === 0, '退休年龄不对 ' + badRa + '，收入不对 ' + badPen + '，文字不对 ' + badStatus);
    check('  养老金不到退休前的工资：中位 ' + mid(rep).toFixed(2) + ' 倍（最低 ' + Math.min.apply(null, rep).toFixed(2) + '，最高 ' + Math.max.apply(null, rep).toFixed(2) + '）', rep.length > 100 && mid(rep) >= 0.4 && mid(rep) <= 0.8 && Math.max.apply(null, rep) <= 0.8 + 1e-9 && Math.min.apply(null, rep) >= 0.1, '');
    // 5. 专业的冷热、应届起薪的年代
    const mkL = (year, major) => { const L = W.createLife('offer27', cfg); Object.assign(L, { baseYear: year, year, age: 22, phase: 'work', cityTier: '新一线', cand: { q: 3, urban: true, prov: HEN27, rates: {} }, st: { k: 70, h: 60, s: 60, he: 80 }, edu: { level: 'bachelor', tier: '211', major: { id: major, name: major }, year: 4 } }); return L; };
    const sal = (year, major, track) => W.makeOffer(mkL(year, major), W.TRACK(track), '新一线', '').salary;
    const ee16 = sal(2016, 'cs', 'tech') / sal(2016, 'ee', 'tech'), ee05 = sal(2005, 'cs', 'tech') / sal(2005, 'ee', 'tech'), notMatch = sal(2016, 'law', 'mfg') / sal(2005, 'law', 'mfg');
    check('  专业有冷热：计算机 2016 年 ×1.12、2012 年 ×0.92，土木 2010 年 ×1.35、今天 ×1，法学 2000 年以后走低，今天各专业都是 ×1，临床医学各年一样；同一份互联网的工作，2016 年学计算机的比学电子的多 ' + ((ee16 - 1) * 100).toFixed(0) + '%（2005 年 ' + ((ee05 - 1) * 100).toFixed(0) + '%），学法的去做不对口，不吃这一套', W.majorProspect('cs', 2016) === 1.12 && W.majorProspect('cs', 2012) === 0.92 && W.majorProspect('civil', 2010) === 1.35 && W.majorProspect('civil', 2022) === 1 && W.majorProspect('cs', 2026) === 1 && W.majorProspect('art', 2026) === 1 && W.majorProspect('law', 2000) > W.majorProspect('law', 2015) && W.majorProspect('med', 1990) === 1 && W.majorProspect('med', 2022) === 1 && W.majorProspect('xx', 2020) === 1 && Math.abs(ee16 - 1.12) < 0.06 && Math.abs(ee05 - 1 / 0.95) < 0.06 && Math.abs(notMatch / (W.startRatio(cfg, 'ba', 2016) / W.startRatio(cfg, 'ba', 2005)) - 1) < 0.06, '');
    check('  应届起薪相当于平均工资的倍数：本科 1993 年 1.25、2005 年 1.0、2012 年 0.78、2020 年 0.61，专科 2012 年 0.64、2020 年 0.52；高中毕业的 1993 年 0.5、2005 年 0.37；2024 年起都是 1', W.startRatio(cfg, 'ba', 1995) > W.startRatio(cfg, 'ba', 2020) && W.startRatio(cfg, 'ba', 1995) > 1.8 && Math.abs(W.startRatio(cfg, 'ba', 2020) - 1.02) < 0.03 && W.startRatio(cfg, 'hs', 1985) > W.startRatio(cfg, 'hs', 2010) && ['hs', 'co', 'ba', 'ma', 'ph'].every(k => W.startRatio(cfg, k, 2024) === 1 && W.startRatio(cfg, k, 2033) === 1), ['ba', 'co', 'hs'].map(k => [1985, 1995, 2005, 2012, 2020].map(y => W.startRatio(cfg, k, y).toFixed(2)).join('/')).join(' '));
    const firstPay = {};
    for (const y of [1985, 1998, 2026]) for (let i = 1; i <= 40; i++) {
      const r = await live('pay' + y + '_' + i, { careerStart: 'accept' }, { year: y, province: HEN27, trackId: 'physics', score: [665, 610, 560, 500, 450][i % 5] });
      const L = r.L;
      if (!L.job) continue;
      const s23 = L.series.find(x => x.year === L.job.startYear + 1 && x.income > 0);
      if (!s23) continue;
      const cy = L.baseYear + s23.age - 18, inc = W.eraLevel({ cfg, baseYear: L.baseYear, year: cy, cand: { urban: true } }).inc, avg = cfg.wages.nonPrivate / 12 * inc;
      const k = ['bachelor', 'master', 'phd'].indexOf(L.edu.level) >= 0 ? 'ba' : L.edu.level === 'college' ? 'co' : 'hs';
      (firstPay[y + k] = firstPay[y + k] || []).push(s23.income / 12 / avg);
    }
    for (const y of [1985, 1998, 2026]) for (let i = 1; i <= 40; i++) {
      const r = await live('payhs' + y + '_' + i, { path: 'work' }, { year: y, province: HEN27, trackId: 'physics', score: [665, 610, 560, 500, 450][i % 5] });
      const L = r.L;
      if (!L.job) continue;
      const s23 = L.series.find(x => x.year === L.job.startYear + 1 && x.income > 0);
      if (!s23) continue;
      const cy = L.baseYear + s23.age - 18, inc = W.eraLevel({ cfg, baseYear: L.baseYear, year: cy, cand: { urban: true } }).inc, avg = cfg.wages.nonPrivate / 12 * inc;
      (firstPay[y + 'hs'] = firstPay[y + 'hs'] || []).push(s23.income / 12 / avg);
    }
    const med = k => mid(firstPay[k] || []);
    check('  工作第二年的收入相当于当年平均工资的倍数（中位）：1985 年高考的 本科 ' + med('1985ba').toFixed(2) + '、专科 ' + med('1985co').toFixed(2) + '、高中 ' + med('1985hs').toFixed(2) + '；1998 年 ' + med('1998ba').toFixed(2) + '、' + med('1998co').toFixed(2) + '、' + med('1998hs').toFixed(2) + '；今年的 ' + med('2026ba').toFixed(2) + '、' + med('2026co').toFixed(2) + '、' + med('2026hs').toFixed(2), med('1985ba') >= 0.7 && med('1985ba') <= 1.5 && med('1985hs') >= 0.35 && med('1985hs') <= 0.8 && med('1998ba') >= 1.0 && med('1998ba') <= 2.4 && med('2026ba') >= 0.4 && med('2026ba') <= 0.85 && med('2026co') >= 0.3 && med('2026co') <= 0.8 && med('1998hs') >= 0.35 && med('1998hs') <= 0.9, '');
    // 6. 退休的时候，投在外面、借在外面的钱都见分晓
    const Lm = W.createLife('settle27', cfg);
    Object.assign(Lm, { baseYear: 2026, year: 2066, age: 58, phase: 'work', cityTier: '二线', city: '郑州', workProv: '河南', st: { k: 70, h: 60, s: 60, he: 80 }, flags: { invest: { year: 2065, amount: 30000, kind: 'stock' }, lent: { year: 2062, amount: 20000, after: 3, who: '表弟' } }, money: { savings: 100000, debt: 0 }, log: [], mishaps: [] });
    Lm.cand = Object.assign({}, Lm.cand, { q: 3, urban: true, prov: HEN27 });
    await W.mishapsSettle(Lm, { refresh() {} });
    const t1 = Lm.log.map(x => x.text).join('|'), sav1 = Lm.money.savings;
    Object.assign(Lm, { flags: { invest: { year: 2063, amount: 30000, kind: 'stock' } }, money: { savings: 100000, debt: 0 }, log: [], mishaps: [] });
    await W.mishapsSettle(Lm, { refresh() {} });
    const t2 = Lm.log.map(x => x.text).join('|');
    check('  退休的时候：没到期的股票把本钱取回来（存款 ' + sav1 + ' 元），到了期的见分晓；借出去的钱有了下文', /退休前，你把投在股票里的钱取了出来/.test(t1) && /表弟/.test(t1) && sav1 >= 130000 && /两年下来/.test(t2) && Lm.flags.invest === null, t1.slice(0, 60) + ' ‖ ' + t2.slice(0, 40));
  }

  console.log('\n【28】分享图片：高考结果打头，后面是重大抉择（每张卡片上选了什么、接着发生了什么）');
  {
    const HEN28 = cfg.provinces.find(p => p.name === '河南');
    const url = 'https://example.com/750/';
    // 画布的替身：只量字的宽度（汉字一个字宽，数字和字母半个多）
    const mkCtx = () => {
      const st = { font: '10px sans-serif' };
      const size = () => { const m = /(\d+(?:\.\d+)?)px/.exec(st.font); return m ? Number(m[1]) : 10; };
      st.measureText = t => { const z = size(); let w = 0; for (const ch of String(t)) { const cp = ch.codePointAt(0); w += cp > 0x2E7F ? z : cp === 32 ? z * 0.3 : cp >= 0x30 && cp <= 0x39 ? z * 0.56 : /[A-Za-z]/.test(ch) ? z * 0.56 : z * 0.4; } return { width: w }; };
      for (const k of ['fillRect', 'beginPath', 'moveTo', 'arcTo', 'closePath', 'fill', 'stroke', 'fillText', 'arc', 'lineTo']) st[k] = () => {};
      return st;
    };
    const mkCanvas = () => { const c = { width: 0, height: 0, style: {}, _ctx: mkCtx() }; c.getContext = () => c._ctx; return c; };
    const savedCreate = sandbox.document.createElement;
    const drawn = (r, u) => { sandbox.document.createElement = () => mkCanvas(); try { return { H: W.shareCanvas(r, u).height, boxes: W.shareLayout(r, u) }; } finally { sandbox.document.createElement = savedCreate; } };
    const problems = boxes => {
      const texts = boxes.filter(b => b.text), bad = [];
      for (const b of boxes) { if (b.x < 36 || b.x + b.w > 1044) bad.push('写出界 ' + b.name + '「' + (b.text || '') + '」'); if (b.y + b.h < b.y || b.h <= 0) bad.push('高度不对 ' + b.name); }
      const cross = (p, q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
      for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) { const a = texts[i], b = texts[j]; if (cross(a, b) && Math.abs(a.y - b.y) > 2 && a.name !== 'gkChip' && b.name !== 'gkChip') bad.push('叠在一起 ' + a.name + '「' + a.text + '」× ' + b.name + '「' + b.text + '」'); }
      const chips = boxes.filter(b => b.name === 'gkChip'), frames = boxes.filter(b => b.name === 'gkChipBox');
      chips.forEach((b, i) => { const f = frames[i]; if (!f || b.x < f.x || b.x + b.w > f.x + f.w - 10 || b.y < f.y || b.y + b.h > f.y + f.h) bad.push('标签放不下 ' + b.text); });
      return bad;
    };
    // 1. 每张卡片选了什么都记下来了，报告里带着清单
    const a = await live('share28a', { path: 'fill', strategy: 'steady', priority: 'school', major: 'm0', admit: 'ok', army: 'no', marriage: 'yes' }, { year: 2026, province: HEN28, trackId: 'physics', score: 640 });
    const ra = a.L.report, da = ra.decisions || [];
    check('  2026 年 640 分、填志愿（学校优先、求稳、学计算机类）：记下了 ' + (a.L.decisions || []).length + ' 张卡片的选择，清单第一条是「填志愿」，第二条是录取通知书，后面按时间排；暂停片刻不记', da.length >= 2 && da[0].gk && da[0].what === '填志愿' && /学校优先/.test(da[0].choice) && /求稳/.test(da[0].choice) && /学 计算机类/.test(da[0].choice) && da[0].result === '' && da[1].id === 'admit' && /收拾行李，去.+报到/.test(da[1].choice) && /读了/.test(da[1].result) && da.slice(1).every((d, i) => i === 0 || d.year > da[i].year || (d.year === da[i].year && d.age >= da[i].age)) && !(a.L.decisions || []).some(d => d.id === 'pause' || d.id === 'writenote'), da.slice(0, 3).map(d => d.what + '：' + d.choice + ' → ' + d.result).join(' ‖ '));
    check('  报告里有本科读的哪儿（' + ra.ug.school + ' · ' + ra.ug.major + '）、录取通知书上的注记（' + (ra.ug.note || '无') + '）', ra.ug.school.indexOf(a.L.edu.school.name) === 0 && ra.ug.major === a.L.edu.major.name && ra.ug.note === (a.L.edu.admitNote || '') && (!ra.ug.note || a.L.log.some(x => /读了/.test(x.text) && x.text.indexOf('（' + ra.ug.note + '）') >= 0)), '');
    // 2. 复读：出分后复读、录取后放弃，每一轮都在
    const b = await live('share28b', { path: 'repeat', fail: 'repeat', admit: 'ok' }, { year: 1994, province: HEN28, trackId: 'physics', score: 560 });
    const db = (b.L.report.decisions || []).filter(d => d.gk), paths = db.filter(d => d.id === 'path'), first = b.L.cand.firstScore;
    check('  1994 年 560 分，出分后复读：清单里有「出分以后：复读一年」（结果那一句是回复读班），复读以后重新填志愿，第一年的分数 ' + first + ' 记在报告里（后来 ' + b.L.cand.score + ' 分）', paths.length >= 2 && paths[0].what === '出分以后' && paths[0].choice === '复读一年' && paths.every((d, i) => i === paths.length - 1 ? d.what === '填志愿' : d.what === '出分以后' && d.choice === '复读一年') && first != null && first !== b.L.cand.score && b.L.report.firstScore === first && db.length + (b.L.report.decisions.length - db.length) <= 9, db.map(d => d.age + '岁 ' + d.what + '：' + d.choice).join(' ‖ '));
    const c = await live('share28c', { path: 'fill', admit: card => (card.options.length > 1 ? 'repeat' : 'ok') }, { year: 2001, province: HEN28, trackId: 'physics', score: 620 });
    const dc = c.L.report.decisions || [], give = dc.find(d => d.id === 'admit' && d.choice === '不去报到，复读一年');
    check('  2001 年 620 分，被录取后放弃：清单里有「录取通知书：不去报到，复读一年」（结果是把通知书放进抽屉），第二年又填了一次志愿；一共 ' + dc.length + ' 条，不超过九条', !!give && /放进了抽屉/.test(give.result) && dc.filter(d => d.id === 'path').length >= 2 && dc.filter(d => d.id === 'admit').length === dc.filter(d => d.id === 'path').length && dc.length <= 9, dc.slice(0, 4).map(d => d.what + '：' + d.choice).join(' ‖ '));
    const d4 = await live('share28d', { path: 'fill', fail: 'work' }, { year: 1985, province: HEN28, trackId: 'physics', score: 400 });
    const dd = d4.L.report.decisions || [], fl = dd.find(x => x.id === 'fail');
    check('  1985 年 400 分，落榜后去工作：清单里有「没有等到录取通知书：不读了，去工作」，报告的本科那一栏是空的', !!fl && fl.choice === '不读了，去工作' && /找活干/.test(fl.result) && d4.L.report.ug.school === '', dd.map(x => x.what + '：' + x.choice).join(' ‖ '));
    // 3. 一百多段：清单不超过九条、按时间排、高考那几条在最前面、没有「没做」的选项
    let n = 0, bad = 0, maxN = 0, chanceN = 0, chanceBad = 0, noRes = 0; const detail = [], noResIds = {};
    const samples = [];
    for (let i = 1; i <= 120; i++) {
      const year = [2026, 2023, 2016, 2012, 2008, 2001, 1998, 1994, 1990, 1985, 1980, 1977][i % 12], score = [700, 665, 640, 610, 585, 560, 520, 480, 430][i % 9];
      const r = await live('s28_' + i, {}, { year, province: HEN28, trackId: 'physics', score });
      const list = r.L.report.decisions;
      if (!list || !list.length) { bad++; detail.push(year + ' 没有清单'); continue; }
      n++; maxN = Math.max(maxN, list.length);
      let gkEnd = list.filter(d => d.gk).length, k = 0;
      while (k < list.length && list[k].gk) k++;
      if (k !== gkEnd || list.slice(0, k).concat(list.slice(k)).some((d, j, arr) => j && (d.year < arr[j - 1].year || (d.year === arr[j - 1].year && d.age < arr[j - 1].age)) && (d.gk === arr[j - 1].gk))) { bad++; detail.push(year + ' 顺序不对'); }
      if (list.length > 9) { bad++; detail.push(year + ' 超过九条 ' + list.length); }
      for (const d of list) {
        if (!d.what || !d.choice || !/^\d+$/.test(String(d.age)) || !/^\d{4}$/.test(String(d.year))) { bad++; detail.push('缺字段 ' + JSON.stringify(d).slice(0, 60)); }
        if (/^(不抽|先不参加|先不去|再等等|不换|不折腾|留下|不读)$/.test(d.choice)) { bad++; detail.push('「没做」的选项进了清单：' + d.choice); }
        if (d.id !== 'path' && d.id !== 'child' && d.id !== 'child2' && !d.result) { noRes++; noResIds[d.id + '「' + d.choice + '」'] = 1; }
        if (/^(xiahai84|hainan|stock92|wto|taobao|weibo|video|ev|ai)$/.test(d.id)) { chanceN++; if (!/公司的牌子|停薪留职|守着单位|琼州海峡|海南，没动|认购证|不靠谱|外贸公司|听了听|注册了店铺|不太相信|注册了公众号|没动写公众号|拍了第一条视频|把手机放下了|电池厂|没投|AI|人工智能的事，你先看着/.test(d.result)) { chanceBad++; if (detail.length < 5) detail.push(d.id + ' 的结果不对：' + d.result); } }
      }
      if (samples.length < 2 && list.length >= 7 && i % 3 === 0) samples.push(year + ' 年 ' + r.L.cand.score + ' 分：' + list.map(d => d.age + '岁 ' + d.what + '：' + d.choice).join(' ‖ '));
    }
    check('  ' + n + ' 段（1977～2026 年高考）：重大抉择最多 ' + maxN + ' 条、不超过九条，高考那几条在最前面，其余按时间排，没有「没做」的选项进清单；时代的机会 ' + chanceN + ' 次都有紧接着的那一句（不对 ' + chanceBad + ' 次）；除了「不要孩子」，都有结果那一句（缺 ' + noRes + ' ' + Object.keys(noResIds).join('、') + '）', n >= 110 && bad === 0 && chanceN >= 20 && chanceBad === 0 && noRes === 0 && maxN <= 9, detail.slice(0, 4).join('；') + (samples.length ? '  例：' + samples.join('  ‖  ') : ''));
    // 4. 版面：高考结果在最上面（分数、满分、哪一年哪儿、全省第几、录取到哪儿、小标签），后面是重大抉择；文字不出界、不重叠
    let layN = 0, layBad = 0, maxH = 0; const layDetail = [];
    for (let i = 1; i <= 40; i++) {
      const year = [2026, 2015, 2008, 1998, 1988][i % 5], score = [665, 610, 560, 500, 450][i % 5];
      const r = await live('s28lay' + i, {}, { year, province: HEN28, trackId: 'physics', score });
      const rep = r.L.report, { H, boxes } = drawn(rep, url), texts = boxes.filter(b => b.text).map(b => b.text), all = texts.join('｜');
      layN++; maxH = Math.max(maxH, H);
      const bad2 = problems(boxes).filter(x => !/太低/.test(x));
      for (const b of boxes) if (b.y + b.h > H - 36) bad2.push('太低 ' + b.name);
      const order = ['高考结果', '重大抉择', '最后的工作', '年收入（元）· 按年龄'].map(t => texts.indexOf(t));
      if (order.some(x => x < 0) || order.some((x, j) => j && x < order[j - 1])) bad2.push('先后不对 ' + order.join(','));
      if (!texts.some(t => t === String(rep.score)) || !texts.some(t => t === '满分 ' + rep.fullMark + ' 分') || !texts.some(t => /^全省第 [\d,]+ 名 · 前 [\d.]+%$/.test(t) || /^全省第 [\d,]+ 名 · 前 [\d.]+%（第一年 \d+ 分）$/.test(t))) bad2.push('高考结果缺分数或名次');
      if (!texts.some(t => t.indexOf(rep.ug.school) === 0) && rep.ug.school) bad2.push('没写录取到哪儿 ' + rep.ug.school);
      if (!texts.some(t => t.indexOf(rep.examYear + ' 年 · ' + rep.prov + ' · ' + rep.track + ' · ') === 0)) bad2.push('没写哪一年哪儿考的');
      if (boxes.filter(b => b.name === 'decTitle').length !== 1) bad2.push('重大抉择的标题不对');
      if (H > 3600) bad2.push('太高 ' + H);
      if (bad2.length) { layBad++; if (layDetail.length < 4) layDetail.push(year + ' ' + score + ' 分：' + bad2.slice(0, 3).join('；')); }
    }
    check('  ' + layN + ' 段的图片：高考结果（分数、满分、哪一年哪儿、全省第几、录取到哪儿、小标签）在最上面，重大抉择在它后面，再是这一生概述、六个数、年收入曲线；文字不出卡片、不叠在一起，最高 ' + maxH + ' 像素', layN === 40 && layBad === 0, layDetail.join('  ‖  '));
    // 5. 以前的报告没有这份清单：退回「人生的几个节点」；没有网址时不画二维码
    const old = JSON.parse(JSON.stringify(a.L.report));
    delete old.decisions; delete old.ug; delete old.firstScore;
    let oldOk = false, oldH = 0;
    try { const o = drawn(old, ''); oldH = o.H; oldOk = o.boxes.some(b => b.text === '人生的几个节点') && !o.boxes.some(b => b.name === 'qr' || b.name === 'qrCaption') && problems(o.boxes).length === 0; } catch (e) { oldOk = false; }
    check('  没有清单的旧报告：图片退回「人生的几个节点」，照样画得出来（高 ' + oldH + ' 像素）；没有网址时不画二维码', oldOk && oldH > 1000, '');
  }

  console.log('\n【29】出远门和一生的轨迹：旅游、出差、回家的纪事，退休报告里的地图');
  {
    const HEN29 = cfg.provinces.find(p => p.name === '河南');
    const T = cfg.travel, G = cfg.geoChina, C = cfg.geoCities && cfg.geoCities.cities;
    const d = T ? T.domesticTrips : {};
    check('  出游的数据：1977 年以来都有（2020～2022 年疫情期间掉下来，2025 年 65.22 亿人次）；2023 年算出来人均出游 ' + (W.tourPerCapita(cfg, 2023) || 0).toFixed(2) + ' 次（文旅部公布的是 3.47）；1977 年用 1980 年的数，2026 年以后用 2025 年的', !!T && Object.keys(d).length >= 40 && d[2019] > d[2000] && d[2000] > d[1990] && d[1990] > d[1980] && d[2020] < d[2019] && d[2022] < d[2019] && d[2023] > d[2022] && d[2025] === 65.22 && Math.abs(W.tourPerCapita(cfg, 2023) - 3.47) < 0.02 && W.tourPerCapita(cfg, 1977) === W.tourPerCapita(cfg, 1980) && W.tourPerCapita(cfg, 2040) === W.tourPerCapita(cfg, 2025), '');
    check('  出门旅游的概率跟着人均出游次数走：' + [1980, 1990, 2000, 2010, 2019, 2022, 2025].map(y => y + ' 年 ' + W.tourYearProb(cfg, y, 1).toFixed(2)).join('，') + '（收入低的打五五折，收入高的乘 1.25）', !!T && W.tourYearProb(cfg, 1980) < W.tourYearProb(cfg, 1990) && W.tourYearProb(cfg, 1990) < W.tourYearProb(cfg, 2000) && W.tourYearProb(cfg, 2000) < W.tourYearProb(cfg, 2010) && W.tourYearProb(cfg, 2010) < W.tourYearProb(cfg, 2019) && W.tourYearProb(cfg, 2022) < W.tourYearProb(cfg, 2019) && W.tourYearProb(cfg, 2020, 0.5) < W.tourYearProb(cfg, 2020, 1) && W.tourYearProb(cfg, 2020, 2) > W.tourYearProb(cfg, 2020, 1), '');
    // 地图的数据
    const bad = [], names = G ? G.provinces.map(p => p.name) : [];
    for (const n of ['河南', '广东', '新疆', '西藏', '台湾', '海南']) if (names.indexOf(n) < 0) bad.push('缺 ' + n);
    let nPts = 0;
    if (G) for (const p of G.provinces) {
      for (const ring of p.polys) for (const q of ring) { nPts++; if (!(q[0] >= 0 && q[0] <= G.w && q[1] >= 0 && q[1] <= G.h)) { bad.push(p.name + ' 有点在图外'); break; } }
      if (!(p.c[0] >= 0 && p.c[0] <= G.w && p.c[1] >= 0 && p.c[1] <= G.h)) bad.push(p.name + ' 的中心不对');
    }
    if (C) for (const c of Object.keys(C)) { const v = C[c]; if (!(v[0] >= 0 && v[0] <= G.w && v[1] >= 0 && v[1] <= G.h)) bad.push(c + ' 在图外'); }
    const need = Object.keys(W.CITIES).reduce((a, k) => a.concat(W.CITIES[k]), []).filter(c => c.indexOf('老家') < 0).concat(Object.keys(W.EXTRA_CITY_TIER), Object.keys(W.PROV_CAPITAL), cfg.provinces.map(p => p.name), ['北京', '上海', '深圳', '桂林', '丽江', '三亚', '敦煌', '拉萨']);
    for (const c of need) if (C && !C[c] && !names.some(n => n === c)) bad.push('没有坐标：' + c);
    check('  地图：' + (G ? G.provinces.length : 0) + ' 个省级单位、' + nPts + ' 个点都在图上，' + (C ? Object.keys(C).length : 0) + ' 个地方的坐标都在图上；游戏里会住到的城市、省会、31 个生源地的省、旅游的目的地都在里面', !!G && !!C && bad.length === 0 && G.provinces.length >= 33 && nPts > 3000, bad.slice(0, 6).join('；'));
    const gz = W.geoOf(cfg, '深圳', ''), gn = W.geoOf(cfg, '省内地级市', '河南'), gx = W.geoOf(cfg, '河南（县城）', ''), gq = W.geoOf(cfg, '', '青海'), gh = W.geoOf(cfg, '哈尔滨', ''), gb = W.geoOf(cfg, '北京', ''), gs = W.geoOf(cfg, '上海', '');
    check('  一个地方在地图上的位置：深圳用城市的坐标；「省内地级市」「河南（县城）」和只知道省的，点在省的中心（河南和青海的中心不一样）；海外不点；深圳到哈尔滨 ' + (gz && gh ? W.geoKm(cfg, [gz.x, gz.y], [gh.x, gh.y]) : '?') + ' 公里、北京到上海 ' + (gb && gs ? W.geoKm(cfg, [gb.x, gb.y], [gs.x, gs.y]) : '?') + ' 公里', !!(gz && gz.exact && gn && !gn.exact && gn.sub === '地级市' && gx && gx.sub === '县城' && gq && gq.x !== gn.x && W.geoOf(cfg, '海外', '') === null && W.geoKm(cfg, [gz.x, gz.y], [gh.x, gh.y]) > 2400 && W.geoKm(cfg, [gz.x, gz.y], [gh.x, gh.y]) < 3200 && W.geoKm(cfg, [gb.x, gb.y], [gs.x, gs.y]) > 1000 && W.geoKm(cfg, [gb.x, gb.y], [gs.x, gs.y]) < 1150), JSON.stringify([gz, gn, gx, gq]));
    // 模拟 210 段
    const byCohort = {}, bizBy = {}, byYear = {};
    let monthBad = 0, eraBad = 0, textBad = 0, geoBad = 0, homeBad = 0, flyBad = 0, pathBad = 0, mapBad = 0, n = 0, maxShare = 0;
    const detail = [], samples = [];
    const years29 = [1977, 1980, 1985, 1990, 1994, 1998, 2001, 2005, 2008, 2012, 2016, 2020, 2023, 2026];
    let lives29 = [];
    for (let i = 1; i <= 210; i++) {
      const year = years29[i % years29.length], score = [665, 610, 560, 500, 450, 400][i % 6];
      const r = await live('tv' + i, {}, { year, province: HEN29, trackId: 'physics', score });
      const L = r.L, rep = L.report, grp = year <= 1988 ? 'a' : year <= 2005 ? 'b' : 'c';
      (lives29 = lives29 || []).push(L);
      const b = byCohort[grp] = byCohort[grp] || { n: 0, tour: 0, biz: 0, home: 0, dated: 0, log: 0 };
      n++; b.n++; b.tour += L.travel ? L.travel.tour : 0; b.biz += L.travel ? L.travel.biz : 0; b.home += L.travel ? L.travel.home : 0;
      const dated = L.log.filter(x => x.dated);
      b.dated += dated.length; b.log += L.log.length; maxShare = Math.max(maxShare, dated.length / Math.max(1, L.log.length));
      const fam = W.travelFamily(L);
      (bizBy[fam] = bizBy[fam] || { n: 0, biz: 0 }).n++; bizBy[fam].biz += L.travel ? L.travel.biz : 0;
      for (const x of dated) {
        if ([7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6].indexOf(x.m) < 0 || String(x.tag || '').indexOf(x.m + '月') < 0) monthBad++;
        if (/undefined|NaN/.test(x.text)) textBad++;
        const cy = x.m >= 7 ? x.year : x.year + 1;
        if (/高铁/.test(x.text) && cy < 2012) { eraBad++; if (detail.length < 4) detail.push(cy + '「' + x.text.slice(0, 24) + '」'); }
        if (/十一假期|黄金周/.test(x.text) && cy < 1999) { eraBad++; if (detail.length < 4) detail.push(cy + '「' + x.text.slice(0, 24) + '」'); }
        if (/五一假期/.test(x.text) && cy < 2000) { eraBad++; if (detail.length < 4) detail.push(cy + '「' + x.text.slice(0, 24) + '」'); }
        if (/飞机/.test(x.text) && cy < 1995) { eraBad++; if (detail.length < 4) detail.push(cy + '「' + x.text.slice(0, 24) + '」'); }
        // 醉驾被吊销驾照（duiCriminal 记的是那一格的年份）以后没有车了；那一格和以前的「开着车」不算
        if (/开着车/.test(x.text) && !L.flags.car && !(L.flags.duiCriminal && x.year <= L.flags.duiCriminal)) { eraBad++; if (detail.length < 6) detail.push(cy + '「' + x.text.slice(0, 24) + '」没买过车'); }
        if (/泰国|新马泰/.test(x.text) && cy < 1993) { eraBad++; if (detail.length < 6) detail.push(cy + '「' + x.text.slice(0, 24) + '」'); }
        if (/年假/.test(x.text) && cy < 2008) { eraBad++; if (detail.length < 6) detail.push(cy + '「' + x.text.slice(0, 24) + '」'); }
      }
      if (L.log.filter(x => /第一次坐了飞机/.test(x.text)).length > 1) { flyBad++; if (detail.length < 6) detail.push(year + ' 年「第一次坐飞机」不止一次'); }
      for (const t of L.trips || []) {
        if (t.kind === 'home') { if (t.wp && t.wp === L.cand.prov.name) { homeBad++; if (detail.length < 6) detail.push(year + ' 年在老家本省却记了回家'); } continue; }
        if (t.kind === 'abroad') { if (t.year < 1985) { eraBad++; if (detail.length < 6) detail.push(t.year + ' 年就出了境'); } continue; }
        if (!W.geoOf(cfg, t.city, t.prov)) { geoBad++; if (detail.length < 6) detail.push('地图上没有 ' + t.city); }
      }
      const path = rep.path, pathLine = year + ' 年 ' + rep.score + ' 分：' + (path || []).map(p => p.span + p.kind + '在' + p.place).join(' → ');
      if (!path || path[0].kind !== 'home' || path.length < 2 || path[0].to !== path[1].from || path[0].to < 18 || path[0].to > 20) { pathBad++; if (detail.length < 8) detail.push('轨迹开头不对：' + pathLine); }
      else {
        for (let k = 1; k < path.length; k++) {
          if (path[k].from !== path[k - 1].to + (k === 1 ? 0 : 1)) { pathBad++; if (detail.length < 8) detail.push('轨迹接不上：' + pathLine); }
          if (!path[k].why || /undefined|NaN/.test(path[k].why) || !path[k].place) { pathBad++; if (detail.length < 8) detail.push('轨迹缺字：' + pathLine); }
          if (path[k].city && C[path[k]] && !path[k].exact) { pathBad++; if (detail.length < 8) detail.push('城市没用自己的坐标：' + pathLine); }
          if (path[k].city && !path[k].pos && !/海外/.test(path[k].city)) { pathBad++; if (detail.length < 8) detail.push('城市不在图上：' + pathLine); }
        }
        if (path[path.length - 1].to !== L.retireAge) { pathBad++; if (detail.length < 8) detail.push('轨迹没接到退休年龄：' + pathLine + '（' + L.retireAge + ' 岁退休）'); }
        if (path.slice(1).every(p => p.kind === 'home')) { pathBad++; if (detail.length < 8) detail.push('轨迹只有老家：' + pathLine); }
      }
      const map = W.lifeMapSVG(rep, 't' + i, cfg), pts = W.pathPoints(path || []), stops29 = pts.filter(p => p.kind !== 'home');
      if (!map.svg || /NaN|undefined/.test(map.svg) || (map.svg.match(/class="lm-name"/g) || []).length !== pts.length || (map.svg.match(/<path class="prov"/g) || []).length < 30 || (map.svg.match(/class="live/g) || []).length !== pts.filter(p => p.kind !== 'home').length || (map.svg.match(/class="home"/g) || []).length !== 1 || (rep.trips || []).some(t => !(stops29.some(q => t.pos && q.x === t.pos.x && q.y === t.pos.y)) && map.svg.indexOf(t.city + '：去过 ' + t.n + ' 次') < 0)) mapBad++;
      if (samples.length < 3 && i % 7 === 0 && pts.length >= 3) samples.push(year + ' 年 ' + rep.score + ' 分：' + path.map(p => p.span + p.why).join(' → ') + ' ｜ 出差 ' + ((L.travel || {}).biz || 0) + '、旅游 ' + ((L.travel || {}).tour || 0) + '、回家 ' + ((L.travel || {}).home || 0) + (L.log.filter(x => x.dated).length ? ' ｜ ' + L.log.filter(x => x.dated).slice(-3).map(x => x.tag + ' ' + x.text).join(' ／ ') : ''));
    }
    const pc = (k, f) => (byCohort[k] ? (byCohort[k][f] / byCohort[k].n) : 0);
    // 按日历年份算：每个人每一年平均出几趟远门（人年 = 这一年在工作或读研的人数）
    for (const L of lives29) {
      for (const t of L.trips || []) { if (t.kind !== 'tour') continue; const k = t.year <= 1994 ? 'y1' : t.year <= 2009 ? 'y2' : t.year <= 2014 ? 'y3' : t.year <= 2019 ? 'y4' : t.year <= 2022 ? 'y5' : 'y6'; const bb = byYear[k] = byYear[k] || { py: 0, tour: 0 }; bb.tour++; }
      for (const x of L.series) { if (x.phase === 'score') continue; const k = x.year <= 1994 ? 'y1' : x.year <= 2009 ? 'y2' : x.year <= 2014 ? 'y3' : x.year <= 2019 ? 'y4' : x.year <= 2022 ? 'y5' : 'y6'; const b2 = byYear[k] = byYear[k] || { py: 0, tour: 0 }; b2.py++; } }
    const yr = k => byYear[k] ? byYear[k].tour / byYear[k].py : 0;
    const yrShow = k => yr(k).toFixed(3);
    check('  ' + n + ' 段里，每个人每一年平均出门旅游：1994 年以前 ' + yrShow('y1') + ' 趟，2000～2009 年 ' + yrShow('y2') + '，2010～2014 年 ' + yrShow('y3') + '，2015～2019 年 ' + yrShow('y4') + '，2020～2022 年（疫情）' + yrShow('y5') + '，2023 年以后 ' + yrShow('y6') + '；每段一生平均：1977～1988 年高考的出差 ' + pc('a', 'biz').toFixed(0) + ' 次，2008～2026 年的旅游 ' + pc('c', 'tour').toFixed(0) + ' 次、回老家 ' + pc('c', 'home').toFixed(0) + ' 次', n === 210 && yr('y1') < 0.08 && yr('y2') > yr('y1') + 0.06 && yr('y2') < 0.8 && yr('y3') > yr('y2') + 0.2 && yr('y4') > yr('y3') + 0.2 && yr('y4') < 2.2 && yr('y5') < yr('y4') - 0.2 && yr('y6') > yr('y5') + 0.2 && pc('c', 'tour') < 75, '');
    const avg = fam => bizBy[fam] ? bizBy[fam].biz / bizBy[fam].n : 0, hi = ['sales', 'tech', 'build', 'media', 'academia', 'boss', 'stall'], lo = ['worker', 'gig', 'farm'];
    const hiAvg = hi.reduce((s2, f) => s2 + avg(f) * ((bizBy[f] || {}).n || 0), 0) / Math.max(1, hi.reduce((s2, f) => s2 + ((bizBy[f] || {}).n || 0), 0)), loAvg = lo.reduce((s2, f) => s2 + avg(f) * ((bizBy[f] || {}).n || 0), 0) / Math.max(1, lo.reduce((s2, f) => s2 + ((bizBy[f] || {}).n || 0), 0));
    check('  出差看行当：最后做销售、技术、建筑、媒体、科研、个体户的人一生出差 ' + hiAvg.toFixed(1) + ' 次，做工人、骑手、新农人的 ' + loAvg.toFixed(1) + ' 次；各行平均：' + ['sales', 'tech', 'build', 'office', 'teacher', 'worker', 'gig'].map(f => (W.TRAVEL.BIZ[f] || 0) + '(' + ((bizBy[f] || {}).n || 0) + ' 段 ' + avg(f).toFixed(0) + ')').join('，'), hiAvg > loAvg * 1.8 && avg('sales') > avg('worker') && (bizBy.worker || bizBy.gig || bizBy.farm), '');
    check('  纪事里的那几句：月份都在 7 月到次年 6 月里、标签和月份对得上；年代对得上（高铁 2012 年起、十一假期 1999 年起、五一假期 2000 年起、坐飞机 1995 年起、新马泰 1993 年起、年假 2008 年起、没买过车的不开车）；「第一次坐飞机」最多一次；去过的每个地方在地图上都有位置；在老家本省工作的人不记回家', monthBad === 0 && eraBad === 0 && textBad === 0 && geoBad === 0 && homeBad === 0 && flyBad === 0, '月份 ' + monthBad + '、年代 ' + eraBad + '、文字 ' + textBad + '、地图 ' + geoBad + '、回家 ' + homeBad + '、飞机 ' + flyBad + '：' + detail.join('；'));
    check('  一生的轨迹：每一段从老家（18 岁前）开始、首尾相接到最后一段的退休年龄，城市在表里的用的是城市自己的坐标；地图（' + (G ? G.provinces.length : 0) + ' 个省级单位）画得出来，地名和点一样多；这些纪事占一生的 ' + (maxShare * 100).toFixed(0) + '% 以内', pathBad === 0 && mapBad === 0 && maxShare < 0.3, '轨迹 ' + pathBad + '、地图 ' + mapBad + '：' + detail.filter(x => /轨迹/.test(x)).slice(0, 3).join('；'));
    const old = Object.assign({}, (await live('tvold', {}, { year: 2026, province: HEN29, trackId: 'physics', score: 600 })).L.report);
    delete old.path; delete old.trips;
    check('  以前的报告没有轨迹：不画地图', W.lifeMapSVG(old, 'o').svg === '' && W.lifePath({ series: [], cfg }) === null, '');
    const traceLife = parts => {
      const series = [];
      for (const [a, b, phase, city, prov] of parts) for (let age = a; age <= b; age++) series.push({ age, year: 2026 + age - 18, phase, mid: phase, city, cityProv: prov });
      return { cand: { prov: { name: '河南' }, urban: false }, retireAge: 60, cfg, series };
    };
    const samePath = W.lifePath(traceLife([[18, 22, 'college', '郑州', '河南'], [23, 36, 'work', '天津', '天津'], [37, 37, 'gap', '天津', '天津'], [38, 60, 'work', '天津', '天津']]));
    const sameWork = samePath.filter(p => p.kind === 'work' && p.place === '天津');
    const movePath = W.lifePath(traceLife([[18, 22, 'college', '郑州', '河南'], [23, 36, 'work', '天津', '天津'], [37, 60, 'work', '北京', '北京']]));
    const moveWork = movePath.filter(p => p.kind === 'work' && p.place === '北京');
    check('  同城待业后重新工作不写成搬家，真正换城市仍写搬家', sameWork.length === 2 && sameWork[0].why === '到天津工作' && sameWork[1].why === '留在天津，重新工作' && moveWork.length === 1 && moveWork[0].why === '搬到北京', samePath.map(p => p.span + p.why).join(' → ') + ' ｜ ' + movePath.map(p => p.span + p.why).join(' → '));
    for (const x of samples) console.log('     ' + x);
  }

  console.log('\n【30】养老金：按现行的计发办法逐项核对，和官方的人均数对量级');
  {
    const HEN30 = cfg.provinces.find(p => p.name === '河南');
    // 1. 算式：造一个人，手算每一步
    const mk = over => Object.assign(W.createLife('pen30', cfg), { baseYear: 2026, year: 2066, age: 63, retireAge: 63, phase: 'work', cityTier: '二线', city: '郑州', workProv: '河南', st: { k: 70, h: 60, s: 60, he: 80 }, elastic: 0,
      job: { title: '职员', jobs: ['职员', '主管', '经理'], salary: 0, sector: 'corporate', stab: 0.8, level: 0, startYear: 2028 }, series: [{ age: 62, income: 180000 }],
      pen: { years: 38, n: 38, sumIdx: 38 * 1.2, account: 300000, trans: 0, annuity: 0 } }, over || {});
    const near = (a, b, tol) => Math.abs(a - b) <= (tol || 1);
    const p1 = W.computePension(mk()), B = p1.smi;
    const basic1 = B * (1 + 1.2) / 2 * 38 * 0.01, pers1 = 300000 / W.annuityFor(mk(), 63);
    const p2 = W.computePension(mk({ job: { title: '处长', jobs: ['科员', '主任科员', '处长'], salary: 0, sector: 'public', stab: 1, level: 3, startYear: 2028 }, pen: { years: 38, n: 38, sumIdx: 38 * 1.2, account: 300000, annuity: 450000, trans: 12 } }));
    const trans2 = B * Math.max(1, Math.min(1.5, 1.2)) * 12 * 0.012, ann2 = 450000 / W.annuityFor(mk(), 63);
    const pE = W.computePension(mk({ elastic: -3, retireAge: 60, pen: { years: 35, n: 35, sumIdx: 35 * 1.2, account: 270000, trans: 0, annuity: 0 } }));
    const early = B * (1 + 1.2) / 2 * 35 * 0.01 + 270000 / W.annuityFor(mk(), 60);
    const big = { years: 40, n: 40, sumIdx: 40 * 2.8, account: 900000, annuity: 600000, trans: 12 };
    const pCap = W.computePension(mk({ pen: big, series: [{ age: 62, income: 120000 }] })), pCapPub = W.computePension(mk({ job: { title: '处长', jobs: ['处长'], salary: 0, sector: 'public', stab: 1, level: 3, startYear: 2028 }, pen: big, series: [{ age: 62, income: 200000 }] }));
    check('  算式：缴了 38 年、平均缴费指数 1.2、63 岁退休 → 基础养老金 = 计发基数 ×（1 + 1.2）÷ 2 × 38% = ' + Math.round(basic1) + ' 元，个人账户养老金 = 储存额 ÷ 117 = ' + Math.round(pers1) + ' 元，合计 ' + p1.monthly + ' 元（退休前年收入 18 万的 ' + W.pct1(p1.replacement) + '）',
      near(p1.basic, basic1) && near(p1.personal, pers1) && near(p1.monthly, basic1 + pers1) && p1.trans === 0 && p1.annuity === 0 && near(p1.replacement, (basic1 + pers1) * 12 / 180000, 0.002) && W.annuityFor(mk(), 63) === 117 && W.annuityFor(mk(), 60) === 139, JSON.stringify(p1));
    check('  机关事业单位：另算过渡性养老金（视同缴费 12 年 × 1.2 × 1.2% = ' + Math.round(trans2) + ' 元）和职业年金（' + Math.round(ann2) + ' 元），不再乘「机关是企业 1.93 倍」；合计 ' + p2.monthly + ' 元', near(p2.trans, trans2) && near(p2.annuity, ann2) && near(p2.monthly, basic1 + pers1 + trans2 + ann2) && p2.transYears === 12 && !(cfg.ret.publicMult > 1), JSON.stringify(p2));
    check('  弹性提前 3 年：只少了 3 年缴费、计发月数从 117 变成 139，没有另外扣钱（' + pE.monthly + ' 元）；延迟退休同理', near(pE.monthly, early) && near(W.ASSUME.pension.earlierPenalty || 0, 0) && near(W.ASSUME.pension.laterBonus || 0, 0), pE.monthly + ' 对 ' + Math.round(early));
    check('  封顶：企业不超过退休前年收入的 80%（' + pCap.monthly + '），机关事业单位不超过 70%（' + pCapPub.monthly + '）', near(pCap.monthly, 120000 / 12 * 0.8) && near(pCapPub.monthly, 200000 / 12 * 0.7), '');
    // 2. 缴费基数：各单位按什么基数申报
    const seen = {};
    const orig = W.contributionBase;
    W.contributionBase = function (L, job, gross, smi) { const r = orig(L, job, gross, smi); if (!job._rec) { job._rec = true; const k = job.sector + ':' + job.declare; seen[k] = (seen[k] || 0) + 1; } return r; };
    const pens = { ent: [], pub: [], recent: [], rep26: { ent: [], pub: [] }, flex: [] };
    for (let i = 1; i <= 60; i++) {
      for (const year of [1980, 1985, 2026]) {
        const score = [665, 610, 560, 500, 450, 400][i % 6];
        const r = await live('pn30_' + i + '_' + year, {}, { year, province: HEN30, trackId: 'physics', score });
        const L = r.L, p = L.report.pension, sec = L.job && L.job.sector;
        if (year === 2026) { if (sec === 'corporate') pens.rep26.ent.push(p.replacement); if (sec === 'public') pens.rep26.pub.push(p.replacement); }
        else if (L.year <= 2027) { if (sec === 'corporate' || sec === 'soe') pens.ent.push(p.monthly); if (sec === 'public') pens.pub.push(p.monthly); if (sec === 'flex') pens.flex.push(p.monthly); }
      }
    }
    W.contributionBase = orig;
    const share = (sec, d) => { let n = 0, k = 0; for (const key of Object.keys(seen)) { const [s2, v] = key.split(':'); if (s2 !== sec) continue; n += seen[key]; if (Number(v) === d) k += seen[key]; } return n ? k / n : 0; };
    const corpFloor = share('corporate', 0), corpFull = share('corporate', 1), flexFloor = share('flex', 0), soeFull = share('soe', 1);
    check('  缴费基数：企业的 ' + (corpFloor * 100).toFixed(0) + '% 按最低基数、' + (corpFull * 100).toFixed(0) + '% 按实际工资；国企 ' + (soeFull * 100).toFixed(0) + '% 按实际工资；灵活就业 ' + (flexFloor * 100).toFixed(0) + '% 按最低档（《中国企业社保白皮书 2025》：企业完全合规 34.1%、按下限 22.7%；灵活就业的八成是估计）', corpFloor > 0.28 && corpFloor < 0.5 && corpFull > 0.26 && corpFull < 0.56 && soeFull > 0.6 && soeFull < 0.8 && flexFloor > 0.66 && flexFloor < 0.9, JSON.stringify(seen));
    const mid = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
    check('  1980、1985 年高考、2027 年以前退休的企业职工 ' + pens.ent.length + ' 段：月养老金中位 ' + Math.round(mid(pens.ent)) + ' 元（2026 年物价；官方公布 2023 年企业退休人员月人均 3,162 元），p10～p90 ' + Math.round(q10(pens.ent)) + '～' + Math.round(q90(pens.ent)) + '；灵活就业 ' + pens.flex.length + ' 段中位 ' + Math.round(mid(pens.flex)) + ' 元', pens.ent.length >= 20 && mid(pens.ent) > 2600 && mid(pens.ent) < 4500 && q90(pens.ent) < 11000 && (pens.flex.length < 3 || mid(pens.flex) < mid(pens.ent) * 1.1), '');
    check('  同期退休的机关事业单位 ' + pens.pub.length + ' 段：月养老金中位 ' + Math.round(mid(pens.pub)) + ' 元（官方没有公布分群体的人均数，按基金支出 ÷ 人数算 2024 年是 7,735 元、偏高），比企业职工高、不到企业的三倍', pens.pub.length >= 4 && mid(pens.pub) > mid(pens.ent) && mid(pens.pub) < mid(pens.ent) * 3 && mid(pens.pub) < 15000, '');
    check('  今年高考的人：企业职工的养老金是退休前年收入的 ' + W.pct1(mid(pens.rep26.ent)) + '（中位，' + pens.rep26.ent.length + ' 段），机关事业单位 ' + W.pct1(mid(pens.rep26.pub)) + '（' + pens.rep26.pub.length + ' 段）', pens.rep26.ent.length >= 12 && mid(pens.rep26.ent) > 0.3 && mid(pens.rep26.ent) < 0.56 && (pens.rep26.pub.length < 2 || (mid(pens.rep26.pub) > 0.55 && mid(pens.rep26.pub) <= 0.705)), '');
    // 3. 配偶
    const sp = (sec) => { const L = W.createLife('pen30s', cfg); Object.assign(L, { baseYear: 2026, year: 2066, age: 60, cand: Object.assign({}, L.cand, { gender: 'm', prov: HEN30, q: 3, urban: true }), st: { k: 70, h: 60, s: 60, he: 80 } }); const s = { name: 'x', gender: 'f', ageDiff: 0, eduLevel: 'bachelor', kind: 'same', q: 3, urban: true, k: 60, since: 2030, working: true, monthly: 8000, job: { title: '职员', jobs: ['职员'], sector: sec, track: 'sales', stab: 0.7, startYear: 2030 } }; return W.spousePension(L, s, 120000); };
    check('  配偶的养老金走同一个办法：同样的退休前工资，机关事业单位（含职业年金）' + sp('public') + ' 元 > 企业 ' + sp('corporate') + ' 元 > 灵活就业 ' + sp('flex') + ' 元，都不超过退休前工资的 70% / 80%', sp('public') > sp('corporate') && sp('corporate') > sp('flex') && sp('public') <= 120000 * 0.7 && sp('corporate') <= 120000 * 0.8 && sp('flex') <= 120000 * 0.8, '');
  }

  console.log('\n【31】暑假里的事按时间写：录取通知书 → 暑假 → 去报到 → 开学；每个学年 → 暑假 → 下学年 9 月');
  {
    const HEN31 = cfg.provinces.find(p => p.name === '河南');
    let n = 0, bad = 0, dup = 0, order = 0, chrono = 0, mislabeled = 0; const detail = [];
    // 直博、推免、考研三条路各走一段：读研、读博的学年也要按时间排
    const runs = [];
    for (const year of [1978, 1980, 1985, 1994, 2001, 2008, 2015, 2019, 2021, 2023, 2026, 2026, 2026]) for (let i = 1; i <= (year === 2026 ? 4 : 6); i++) runs.push([year, i, {}]);
    for (const f of [[2021, 2, { graduate: 'zhibo' }], [2021, 3, { graduate: 'master' }], [2008, 2, { graduate: 'tuimian' }], [2019, 1, { graduate: 'master' }], [2015, 5, { graduate: 'zhibo' }], [1999, 1, { graduate: 'tuimian' }]]) runs.push(f);
    let gradLives = 0, phdLives = 0;
    for (const [year, i, force] of runs) {
      const score = [665, 610, 560, 500][i % 4];
      const r = await live('od' + year + '_' + i, force, { year, province: HEN31, trackId: 'physics', score });
      const L = r.L, log = L.log;
      if (log.some(x => /^研一 /.test(String(x.tag || '')))) gradLives++;
      if (log.some(x => /^博一 /.test(String(x.tag || '')))) phdLives++;
      const went = log.findIndex(x => /^你去.+读了/.test(x.text));
      const is1977 = L.baseYear === 1977;
      let mis = false;
      // 整份纪事里，带年月的时代事件在写入顺序上（页面上就是从新到旧）只能越来越晚；
      // 标成某个学年 7、8 月的事件，不能和同一个学年 9 到 12 月的事件在同一年（那样是把学年过完的暑假记到了下一学年头上。1977 级春天入学，大一本来就跨着那个暑假，不算）
      let last = null; const autumnOf = {};
      for (const x of log) { const mm = /^(\d{4}) 年 (\d{1,2}) 月/.exec(x.text); if (x.era && mm && Number(mm[2]) >= 9) autumnOf[x.tag + '|' + mm[1]] = true; }
      for (const x of log) {
        const mm = /^(\d{4}) 年 (\d{1,2}) 月/.exec(x.text);
        if (!x.era || !mm) continue;
        if (!is1977 && !mis && /^[大研博][一二三四五六] [78]月$/.test(String(x.tag || '')) && autumnOf[x.tag + '|' + mm[1]]) { mis = true; if (detail.length < 8) detail.push(year + '：「' + x.text.slice(0, 16) + '」记成了' + x.tag); }
        const key = Number(mm[1]) * 12 + Number(mm[2]);
        if (last != null && key < last) { chrono++; if (detail.length < 8) detail.push(year + '：「' + x.text.slice(0, 18) + '」比前面一句时代事件早'); break; }
        last = key;
      }
      if (mis) mislabeled++;
      if (went < 0) continue;
      n++;
      // 录取那一年 7、8 月的时代事件：1977 年那一级以外，都写在「去报到」以前
      const summer = log.map((x, k) => ({ x, k })).filter(o => o.x.era && new RegExp('^' + L.baseYear + ' 年 [78] 月').test(o.x.text));
      if (!is1977) {
        const late = summer.filter(o => o.k > went);
        if (late.length) { bad++; if (detail.length < 8) detail.push(year + '：「' + late[0].x.text.slice(0, 20) + '」写在了去报到以后'); }
        // 复读过的人这时 19、20 岁
        const tagged = summer.filter(o => !/^\d+岁 [78]月$/.test(String(o.x.tag)));
        if (summer.length && tagged.length) { bad++; if (detail.length < 8) detail.push(year + '：暑假的事件标签是「' + tagged[0].x.tag + '」'); }
      }
      // 每一个学年（最后一个学年毕业后的暑假不算）：7 月的事件在 8 月的句子以前，8 月的句子（意外、时代事件）都在下学年 9 月的第一句以前
      const tagOf = o => String(o.x.tag || '');
      const rows = log.map((x, k) => ({ x, k }));
      for (const seq of [['大一', '大二', '大三', '大四'], ['研一', '研二', '研三'], ['博一', '博二', '博三', '博四', '博五', '博六']]) for (let a = 0; a < seq.length - 1; a++) {
        const lb = seq[a];
        const jul = rows.filter(o => tagOf(o) === lb + ' 7月' && o.x.era), aug = rows.filter(o => tagOf(o) === lb + ' 8月');
        const k9 = (rows.find(o => tagOf(o) === seq[a + 1] + ' 9月') || {}).k;
        if (!jul.length && !aug.length) continue;
        if (k9 == null) continue;
        const firstAug = aug.length ? aug[0].k : k9;
        const lateJul = jul.filter(o => o.k > firstAug), lateAug = aug.filter(o => o.k > k9);
        if (lateJul.length) { order++; if (detail.length < 8) detail.push(year + ' ' + lb + '：「' + lateJul[0].x.text.slice(0, 18) + '」排在 8 月的句子后面'); }
        if (lateAug.length) { order++; if (detail.length < 8) detail.push(year + ' ' + lb + '：「' + lateAug[0].x.text.slice(0, 18) + '」排在' + seq[a + 1] + ' 9 月的句子后面'); }
      }
      // 同一句时代事件只写一次
      const seen = {};
      for (const x of log) if (x.era) { if (seen[x.text]) dup++; seen[x.text] = 1; }
    }
    check('  ' + n + ' 段人生（过去的高考年份和 2026 年，其中读过研的 ' + gradLives + ' 段、读过博的 ' + phdLives + ' 段）：带年月的时代事件从头到尾越来越晚（倒序 ' + chrono + ' 处），没有把学年过完的暑假记到下一学年头上（记错 ' + mislabeled + ' 处）；录取那一年的 7、8 月发生的事写在「去报到」以前（标签是 18 岁 7、8 月）；每个学年（本科、研究生）过完的暑假里，7 月的句子在 8 月以前、8 月的句子在下学年 9 月的第一句以前（顺序不对 ' + order + ' 段）；去报到以后还写了一遍的 ' + bad + ' 处；同一句时代事件没有写两遍（重复 ' + dup + ' 句）', n >= 40 && gradLives >= 4 && phdLives >= 1 && bad === 0 && order === 0 && chrono === 0 && mislabeled === 0 && dup === 0, detail.join('；'));
  }

  console.log('\n【32】身份纪录里的「当前职位」');
  {
    const HEN32 = cfg.provinces.find(p => p.name === '河南');
    const mk = over => { const L = W.createLife('job32', cfg); Object.assign(L, { baseYear: 2021, year: 2021, age: 18, cand: Object.assign({}, L.cand, { gender: 'm' }), st: { k: 70, h: 60, s: 60, he: 80 }, money: { savings: 0, income: 0, debt: 0 }, family: {}, flags: {}, edu: { level: 'bachelor', year: 0 }, log: [] }); Object.assign(L, over); return L; };
    const job = (track, title, extra) => Object.assign({ title: title || (W.TRACK(track) || {}).jobs[0], jobs: [], salary: 120000, sector: 'corporate', stab: 0.7, level: 0, startYear: 2021, track }, extra || {});
    const cases = [
      ['soe', '国企主管', '国企主管'], ['worker', '工人', '工人'], ['rd', '', '研发工程师 · 企业研发'], ['finance', '支行行长', '支行行长 · 银行 / 金融'], ['build', '', '施工员 · 土木 / 建筑'],
      ['stall', '', '个体户'], ['gig', '', '网约车司机 · 外卖骑手'], ['freelance', '', '自由职业者'], ['startup', '创始人', '创始人 · 自己创业'], ['office', '处长', '处长 · 机关'], ['school', '', '新任教师 · 学校'],
      ['teacher', '', '新任教师 · 学校 · 合同制'], ['faculty', '副教授', '副教授 · 高校'], ['plant', '', '技术员 · 国营企事业单位'], ['research', '', '助理研究员 · 科研院所'], ['postdoc', '', '博士后'], ['farm', '', '新农人']
    ];
    const bad = cases.filter(c => W.jobLabel(mk({ phase: 'work', job: job(c[0], c[1]) })) !== c[2]).map(c => c[0] + ' → 「' + W.jobLabel(mk({ phase: 'work', job: job(c[0], c[1]) })) + '」');
    const pub = [[{ title: '科员', track: 'public', kind: 'civil' }, '科员 · 机关'], [{ title: '新任教师', track: 'public', kind: 'teacher' }, '新任教师 · 学校 · 有编制']];
    pub.forEach(c => { const s = W.jobLabel(mk({ phase: 'work', job: Object.assign(job('office', '', {}), c[0]) })); if (s !== c[1]) bad.push(JSON.stringify(c[0]) + ' → 「' + s + '」'); });
    if (W.jobLabel(mk({ phase: 'work', job: null })) !== '找工作中') bad.push('没有工作 → 「' + W.jobLabel(mk({ phase: 'work', job: null })) + '」');
    if (W.jobLabel(mk({ phase: 'work', job: job('soe', '国企职员', { gap: 1 }) })) !== '暂时没工作') bad.push('空窗 → 「' + W.jobLabel(mk({ phase: 'work', job: job('soe', '国企职员', { gap: 1 }) })) + '」');
    const stu = [[{ phase: 'bachelor', acy: 0, edu: { level: 'bachelor', year: 0 } }, '学生 · 大一'], [{ phase: 'college', acy: 2, edu: { level: 'college', year: 2 } }, '学生 · 大三'], [{ phase: 'bachelor', acy: 2, edu: { level: 'bachelor', year: 2 }, flags: { zsb: true } }, '学生 · 专升本一年级'],
      [{ phase: 'master', acy: 1, edu: { level: 'master', year: 1 } }, '研究生 · 研二'], [{ phase: 'phd', acy: 0, edu: { level: 'phd', year: 0 } }, '博士生 · 博一'],
      [{ phase: 'prep' }, '备考中'], [{ phase: 'civil' }, '备考中'], [{ phase: 'army' }, '服兵役'], [{ phase: 'abroad' }, '在国外读书'], [{ phase: 'grass' }, '基层服务'], [{ phase: 'gap' }, '待业'], [{ phase: 'score' }, '高中毕业']];
    stu.forEach(c => { const s = W.jobLabel(mk(Object.assign({ edu: { level: 'bachelor', year: 0 }, acy: 0 }, c[0]))); if (s !== c[1]) bad.push(c[0].phase + ' → 「' + s + '」'); });
    // 跑两段真的：每一格（在校走 schoolYear、读研走 gradYear、其余走 phaseYear）开始时，这一格的当前职位都有字、没有 undefined / null
    const runJob = async (tag, opts) => {
      reseed(Number(String(tag).replace(/\D/g, '')) || 7);
      const L = W.createLife(tag, cfg), got = [];
      const ctx = { opts, ask: async c => W.autoChoice(c), waitYear: async () => {}, waitFor: async () => {}, view() {}, stage() {}, refresh() {} };
      const orig = { schoolYear: W.schoolYear, gradYear: W.gradYear, phaseYear: W.phaseYear };
      const tap = fn => async function (l) { got.push(l.phase + ':' + W.jobLabel(l)); const bad = trackBad(l); if (bad && bads.indexOf(bad) < 0) bads.push(bad); const eb = eduBad(l); if (eb && eduBads.indexOf(eb) < 0) eduBads.push(eb); if (l.edu && l.edu.level === 'master' && l.edu.gradYear && l.phase === 'work') masterDone++; return fn.apply(W, arguments); };
      Object.keys(orig).forEach(k => { W[k] = tap(orig[k]); });
      try { await W.runLife(L, ctx); } finally { Object.keys(orig).forEach(k => { W[k] = orig[k]; }); }
      return got;
    };
    // 行当要跟着头衔走：跑单的、打零工的不能还挂着原来的行当；不在机关里的人不能还算「机关」。
    // 硕士毕业去工作的人要记下毕业的年份（身份纪录的学历靠它写「已毕业」，原来硕士毕业不记，一直显示「在读」）
    const bads = [], eduBads = [];
    let masterDone = 0;
    const eduBad = l => (l.edu && l.edu.level === 'master' && !l.edu.gradYear && l.phase !== 'master' && l.phase !== 'phd' && l.phase !== 'abroad') ? '硕士毕业以后（' + l.phase + '）学历还记着在读' : '';
    const trackBad = l => {
      const j = l.job;
      if (!j || l.phase !== 'work') return '';
      if (j.jobs === W.GIG_JOBS && j.track !== 'gig') return '跑单的人行当是「' + j.track + '」';
      if (j.jobs === W.ODD_JOBS && j.track !== 'odd') return '打零工的人行当是「' + j.track + '」';
      if (j.sector !== 'public' && j.track === 'public') return '不在机关里的人行当还是「机关」';
      return '';
    };
    const got = (await runJob('job32a', { province: HEN32, trackId: 'physics', score: 620 })).concat(await runJob('job32b', { year: 1990, province: HEN32, trackId: 'physics', score: 560 }));
    // 再多跑 40 段（今年的和过去的高考年份，分数从高到低），把跑单过渡、下岗去跑单、丢编制这几条路都走到
    let gigRows = 0;
    for (let i = 1; i <= 40; i++) {
      const r = await runJob('job32c' + i, { year: [2026, 2026, 2021, 1998, 2008][i % 5], province: HEN32, trackId: 'physics', score: [640, 560, 480, 400][i % 4] });
      gigRows += r.filter(s => /^work:(网约车司机 · 外卖骑手|老骑手|站点站长|零工)$/.test(s)).length;
    }
    const empty = got.filter(s => /:$|undefined|null|NaN/.test(s));
    const workLabels = []; got.forEach(s => { if (s.indexOf('work:') === 0 && workLabels.indexOf(s.slice(5)) < 0) workLabels.push(s.slice(5)); });
    check('  头衔后面带上行当，头衔里已经带着行当的不再写（国企主管、工人、个体户、骑手、自由职业者、新农人、博士后）：' + cases.map(c => c[2]).join('、') + '；公务员「科员 · 机关」、有编制的老师「新任教师 · 学校 · 有编制」；没有工作「找工作中」、空窗「暂时没工作」；在读「学生 · 大三」「研究生 · 研二」、专升本「学生 · 专升本一年级」，备考、当兵、在国外读书、基层服务、待业各有一句', bad.length === 0, bad.join('；'));
    check('  两段真的（2026 年和 1990 年高考）里每一格的当前职位都有字：' + got.length + ' 格，工作以后的写法 ' + workLabels.slice(0, 8).join('、'), got.length > 60 && empty.length === 0, empty.slice(0, 5).join('；'));
    check('  再跑 40 段：行当跟着头衔走——跑单、打零工的人不再挂着原来的行当（原来会按互联网、土木的出差和受伤算，职位写成「网约车司机 · 互联网 / 软件」），不在机关里的人不再算机关；其中在跑单、打零工的有 ' + gigRows + ' 格，职位只写头衔', gigRows > 0 && bads.length === 0, bads.slice(0, 5).join('；'));
    check('  同一批里硕士毕业去工作的有 ' + masterDone + ' 格，学历都记着毕业的年份（不再是「在读」）', masterDone > 0 && eduBads.length === 0, eduBads.slice(0, 5).join('；'));
  }

  console.log('\n【33】时代的机会在自动抉择下按设定的比例选；海南泡沫破了回原处；养老金说明里的各项加起来等于月养老金');
  {
    const HEN33 = cfg.provinces.find(p => p.name === '河南');
    const sh = x => (x * 100).toFixed(1) + '%', within = (x, lo, hi) => x >= lo && x <= hi;
    // 1. 自动抉择：卡片只写了「去」的权重时，「不去」占剩下的
    const N33 = 20000, draw = card => { const o = {}; for (let i = 0; i < N33; i++) { const r = W.autoChoice(card); o[r] = (o[r] || 0) + 1; } return o; };
    const pc = (o, k) => (o[k] || 0) / N33;
    const hn = draw({ id: 'hainan', options: [{ id: 'go' }, { id: 'no' }], w: { go: 0.04 } });
    const xh = draw({ id: 'xiahai84', options: [{ id: 'sea' }, { id: 'side' }, { id: 'no' }], w: { sea: 0.03, side: 0.08 } });
    const ai = draw({ id: 'ai', options: [{ id: 'pro' }, { id: 'user' }, { id: 'no' }], w: { pro: 0.07, user: 0.1 } });
    const full = draw({ id: 't', options: [{ id: 'yes' }, { id: 'no' }], w: { yes: 0.3, no: 0.7 } });
    const rel = draw({ id: 't', options: [{ id: 'a' }, { id: 'b' }], w: { a: 3, b: 1 } });
    const dis = draw({ id: 't', options: [{ id: 'a' }, { id: 'b', disabled: true }], w: { a: 0.3, b: 0.7 } });
    check('  自动抉择：只写了「去」的权重的卡片，「不去」占剩下的——去海南 ' + sh(pc(hn, 'go')) + '（设 4%），下海：辞职 ' + sh(pc(xh, 'sea')) + '、停薪留职 ' + sh(pc(xh, 'side')) + '、守着单位 ' + sh(pc(xh, 'no')) + '（设 3% / 8% / 89%），人工智能：转算法 ' + sh(pc(ai, 'pro')) + '、做副业 ' + sh(pc(ai, 'user')) + '、观望 ' + sh(pc(ai, 'no')) + '（设 7% / 10% / 83%）；两项都写了权重的照旧 ' + sh(pc(full, 'yes')) + '（设 30%），权重只表示相对轻重的 ' + sh(pc(rel, 'a')) + '（3 : 1），一项点不了的只在剩下的里选 ' + sh(pc(dis, 'a')),
      Math.abs(pc(hn, 'go') - 0.04) < 0.006 && Math.abs(pc(xh, 'sea') - 0.03) < 0.005 && Math.abs(pc(xh, 'side') - 0.08) < 0.008 && Math.abs(pc(xh, 'no') - 0.89) < 0.012 && Math.abs(pc(ai, 'pro') - 0.07) < 0.008 && Math.abs(pc(ai, 'user') - 0.1) < 0.009 && Math.abs(pc(ai, 'no') - 0.83) < 0.012 && Math.abs(pc(full, 'yes') - 0.3) < 0.015 && Math.abs(pc(rel, 'a') - 0.75) < 0.02 && pc(dis, 'a') === 1, '');
    // 2. 1977～1985 年高考的 180 段：被问到卡片的人里选「去」的比例就是设定的那几个；最后住在海口的只是少数；住的地方和 workProv 对得上
    const st = { hainan: [0, 0], xiahai: [0, 0], sz: [0, 0], szHn: [0, 0], haikou: 0, stale: 0, szProv: 0, szBad: 0 };
    for (let i = 0; i < 180; i++) {
      const r = await live('ch33_' + i, {}, { year: 1977 + i % 9, province: HEN33, trackId: 'physics', score: [600, 520, 450][i % 3] });
      const L = r.L, asked = id => L.flags['ch_' + id] != null;
      if (asked('hainan')) { st.hainan[0]++; if (L.flags['ch_hainan:go']) st.hainan[1]++; }
      if (asked('xiahai84')) { st.xiahai[0]++; if (L.flags['ch_xiahai84:sea'] || L.flags['ch_xiahai84:side']) st.xiahai[1]++; }
      if (L.flags.southAsked) { st.sz[0]++; if (L.flags.shenzhen) st.sz[1]++; }
      if (L.city === '海口') st.haikou++;
      const cp = L.city && W.CITY_PROV[L.city];
      if (L.city && cp && L.workProv && cp !== L.workProv) st.stale++;
      // 南下以后又去了海南的（同一年里的两张卡片），最后住在海口，不算在内
      if (L.city === '深圳') { st.szProv++; if (L.workProv !== '广东') st.szBad++; }
      if (L.flags.shenzhen && asked('hainan')) { st.szHn[0]++; if (L.flags['ch_hainan:go']) st.szHn[1]++; }
    }
    check('  1977～1985 年高考的 180 段：被问到「去海南闯一闯」的 ' + st.hainan[0] + ' 段里去了 ' + st.hainan[1] + ' 段（' + sh(st.hainan[1] / Math.max(1, st.hainan[0])) + '，设 1%；原来人人都去），最后住在海口的 ' + st.haikou + ' 段；被问到「下海」的 ' + st.xiahai[0] + ' 段里辞了职或停薪留职的 ' + sh(st.xiahai[1] / Math.max(1, st.xiahai[0])) + '（设 4%）',
      st.hainan[0] >= 60 && st.hainan[1] <= st.hainan[0] * 0.05 && st.haikou <= 6 && st.xiahai[0] >= 60 && within(st.xiahai[1] / st.xiahai[0], 0.01, 0.1), JSON.stringify(st));
    check('  同一批里被问到「南下深圳」的 ' + st.sz[0] + ' 段去了 ' + sh(st.sz[1] / Math.max(1, st.sz[0])) + '（设 5%，原来 35%）；最后住在深圳的 ' + st.szProv + ' 段 workProv 都是广东（原来还留着老家的省，养老金按老家的计发基数算）；180 段最后住的地方和 workProv 对不上的 ' + st.stale + ' 段；南下那一年又被问到海南的 ' + st.szHn[0] + ' 段里接着去了海南的 ' + st.szHn[1] + ' 段',
      st.sz[0] >= 100 && within(st.sz[1] / st.sz[0], 0.02, 0.09) && st.szProv >= 3 && st.szBad === 0 && st.stale === 0, JSON.stringify(st));
    // 2b. 「南下深圳」写下的那句记在它自己的月份（1987 年 12 月土地拍卖以后、1992 年 11 月十四大以后），排在那以前的事后面、次年的事前面
    //（原来没有月份，记在那一格游标停下的地方：1992 年那格挤到次年 6 月「宏观调控」后面，1987 年那格挤到次年「海南建省」后面）
    const SZ33 = cfg.era.shenzhen, FR33 = [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6], szBad = [], szOk = { 1987: 0, 1992: 0 }, szShown = [];
    const dateOf33 = t => { const mm = /^(\d{4}) 年 (\d{1,2}) 月/.exec(t || ''); return mm ? Number(mm[1]) * 12 + Number(mm[2]) : null; };
    for (const year of [1985, 1992]) for (let i = 1; i <= 14; i++) {
      const r = await live('sz33_' + year + '_' + i, { path: 'work', south: i % 2 ? 'go' : 'stay' }, { year, province: HEN33, trackId: 'physics', score: 600 });
      const log = r.L.log, k = log.findIndex(x => /上了南下的火车|留在了原地/.test(x.text));
      if (k < 0) { szBad.push(year + ' 年高考的这一段没问到'); continue; }
      const x = log[k], fy = x.year, want = SZ33.months && SZ33.months[fy], mine = fy * 12 + want;
      let a = log.findIndex(e => e.year === fy && e.m >= 7); if (a < 0) a = log.findIndex(e => e.year === fy);
      const b = log.map(e => e.year).lastIndexOf(fy);
      const bad = [];
      if (SZ33.years.indexOf(fy) < 0 || x.m !== want || !x.era || String(x.tag) !== (String(x.tag).replace(/ \d+月$/, '') + ' ' + want + '月')) bad.push('记在 ' + fy + ' 年 ' + x.m + ' 月（应 ' + want + ' 月）');
      for (let j = a + 1; j <= b; j++) if (FR33.indexOf(log[j].m) < FR33.indexOf(log[j - 1].m)) bad.push('这一格的月份倒退：' + log[j - 1].m + '月 → ' + log[j].m + '月');
      for (let j = a; j <= b; j++) { const d = dateOf33(log[j].text); if (d != null && ((j < k && d > mine) || (j > k && d < mine))) bad.push('和「' + log[j].text.slice(0, 14) + '」的先后不对'); }
      if (bad.length) szBad.push(fy + ' 年：' + bad.slice(0, 3).join('；')); else { szOk[fy]++; if (szOk[fy] === 1) szShown.push(log.slice(Math.max(a, k - 3), k + 3).map(e => e.tag + ' ' + e.text.slice(0, 12)).join(' ‖ ')); }
    }
    check('  「南下深圳」那一句记在自己的月份：1987 年 12 月、1992 年 11 月（' + szOk[1987] + ' 段、' + szOk[1992] + ' 段），排在同一格更早的事后面、次年（1～6 月）的事前面，这一格的月份不倒退：' + szShown.join(' ｜ '), szOk[1987] >= 6 && szOk[1992] >= 10 && szBad.length === 0, szBad.slice(0, 4).join('；'));
    // 3. 去了海南的人：泡沫破了的那六成买船票回到原来的地方，赶在前头把房子卖掉的留在海口
    let went = 0, bust = 0, good = 0, badBack = 0;
    const backDetail = [];
    for (let i = 1; i <= 60; i++) {
      const r = await live('hn33_' + i, { path: 'work', south: 'stay', hainan: 'go' }, { year: 1985, province: HEN33, trackId: 'physics', score: 600 });
      const L = r.L;
      if (!L.flags['ch_hainan:go']) continue;
      const s = L.series, first = s.findIndex(x => x.phase !== 'score');
      // 搬进海口的那一格（一开始就在海口工作的看不出搬家，跳过）
      const k = s.findIndex((x, j) => j > first && x.city === '海口' && s[j - 1].city !== '海口');
      if (k < 0) continue;
      went++;
      const before = s[k - 1], after = s.find(x => x.year === 1992), busted = L.log.some(x => /买了张回内地的船票/.test(x.text)), sold = L.log.some(x => /赶在前头把手里倒腾的房子卖了/.test(x.text));
      // 泡沫是 1993 年 6 月破的，属于 1992 年 7 月～1993 年 6 月那一格：那一格的年末，买船票的回到了原来的城市，卖掉房子的还在海口
      if (busted) { bust++; if (!after || after.city !== before.city || after.cityProv !== before.cityProv) { badBack++; backDetail.push('船票 ' + [before.city, before.cityProv].join('/') + ' → ' + (after && [after.city, after.cityProv].join('/'))); } }
      if (sold) { good++; if (!after || after.city !== '海口') { badBack++; backDetail.push('卖掉了房子，1993 年却在 ' + (after && after.city)); } }
    }
    check('  强制去海南的 ' + went + ' 段：泡沫破了、买了张回内地的船票的 ' + bust + ' 段都回到了原来的城市（原来纪事里说回内地了，人还在海口住到退休），赶在前头卖掉房子的 ' + good + ' 段留在海口', went >= 10 && bust >= 3 && good >= 3 && badBack === 0, backDetail.slice(0, 5).join('；'));
    // 4. 养老金：说明里的各项加起来正好是月养老金；封了顶的另记一笔
    const mkP = over => Object.assign(W.createLife('pen33', cfg), { baseYear: 2026, year: 2066, age: 63, retireAge: 63, phase: 'work', cityTier: '二线', city: '郑州', workProv: '河南', st: { k: 70, h: 60, s: 60, he: 80 }, elastic: 0,
      job: { title: '职员', jobs: ['职员', '主管', '经理'], salary: 0, sector: 'corporate', stab: 0.8, level: 0, startYear: 2028 }, series: [{ age: 62, income: 180000 }],
      pen: { years: 38, n: 38, sumIdx: 38 * 1.2, account: 300000, trans: 0, annuity: 0 } }, over || {});
    const num = v => v.toLocaleString('zh-CN');
    const okParts = p => p.basic + p.personal + p.trans + p.annuity === p.uncapped && (p.cap > 0 ? p.monthly === p.cap && p.uncapped > p.cap : p.monthly === p.uncapped);
    const big = { years: 40, n: 40, sumIdx: 40 * 2.8, account: 900000, annuity: 600000, trans: 12 };
    const c1 = W.computePension(mkP({ pen: big, series: [{ age: 62, income: 120000 }] })), c2 = W.computePension(mkP({ pen: big, series: [{ age: 62, income: 1200000 }] }));
    const raw1 = { basic: c1.smi * 1.9 * 0.4, personal: 900000 / 117, trans: c1.smi * 1.2 * 12 * 0.012, annuity: 600000 / 117 };
    const nearP = ['basic', 'personal', 'trans', 'annuity'].every(k => Math.abs(c1[k] - raw1[k]) <= 1.5);
    const t1 = W.pensionHow(c1, { elastic: 0 }), t2 = W.pensionHow(c2, { elastic: -3 });
    const old = Object.assign({}, c1, { cap: undefined, uncapped: undefined, capRate: undefined }), old2 = Object.assign({}, c2, { cap: undefined, uncapped: undefined, capRate: undefined });
    const none = W.computePension(mkP({ pen: { years: 0, n: 0, sumIdx: 0, account: 0, trans: 0, annuity: 0 } })), t0 = W.pensionHow(none, { elastic: 0 });
    check('  缴了 40 年、指数 2.8 的人：基础 ' + c1.basic + ' + 个人账户 ' + c1.personal + ' + 过渡性 ' + c1.trans + ' + 职业年金 ' + c1.annuity + ' = ' + c1.uncapped + ' 元，不超过退休前年收入（12 万）的 80%，按 ' + c1.monthly + ' 元发（每一项和没取整的数相差不超过 1 元）；收入 120 万的不封顶，合计就是 ' + c2.monthly + ' 元',
      okParts(c1) && okParts(c2) && nearP && c1.monthly === 8000 && c1.capRate === 0.8 && c2.cap === 0 && c2.uncapped === c1.uncapped, JSON.stringify([c1, c2]));
    check('  报告里的说明：封顶的写「合计 … 元。养老金不超过退休前年收入的 80%，按 8,000 元发」，没封顶的合计就是月养老金；以前的往届纪录（没存封顶）也认得出来；没缴过的不再写出 undefined',
      t1.indexOf('合计 ' + num(c1.uncapped) + ' 元。养老金（含职业年金）不超过退休前年收入的 80%，按 8,000 元发。') > 0 && t2.indexOf('，合计 ' + num(c2.monthly) + ' 元。养老保险缴了') > 0 && t2.indexOf('不超过退休前年收入') < 0 && t2.indexOf('弹性提前了 3 年') > 0 &&
      W.penCap(old).cap === c1.monthly && W.penCap(old).capRate === 80 && W.penCap(old).uncapped === c1.uncapped && W.penCap(old2).cap === 0 && t0.indexOf('城乡居民基本养老保险') > 0 && t0.indexOf('undefined') < 0, [t1, t2, t0].join(' ‖ '));
    // 5. 早先的往届纪录（按当时的算法定格）：弹性提前每年另少 4%、各自取整差一两元、别的算法
    const leg1 = W.pensionHow({ basic: 2858, personal: 1627, years: 35, required: 20, idx: 1.04, smi: 7999, monthly: 3947, replacement: 0.398 }, { elastic: -3 });
    const leg2 = W.pensionHow({ basic: 3567, personal: 2844, years: 37, required: 20, idx: 0.6, smi: 12049, monthly: 6410, replacement: 0.159 }, { elastic: 0 });
    const leg3 = W.pensionHow({ basic: 3000, personal: 2000, years: 35, required: 20, idx: 1, smi: 8000, monthly: 5750, replacement: 0.5 }, { elastic: 3 });
    const leg4 = W.pensionHow({ basic: 3000, personal: 2000, years: 35, required: 20, idx: 1, smi: 8000, monthly: 4600, replacement: 0.5 }, { elastic: 0 });
    const leg5 = W.pensionHow({ basic: 4000, personal: 2000, years: 35, required: 20, idx: 1, smi: 8000, monthly: 3900, replacement: 0.65 }, { elastic: 0 });
    check('  早先的往届纪录也对得上：弹性提前 3 年的那时每年另少 4%（2,858 + 1,627 = 4,485 → 按 3,947 元发）；各项各自取整差 1 元的合计写成月养老金（2,843 + 3,567 = 6,410）；多干 3 年的那时每年另多 5%；机关事业单位那时封在 65%；别的算法只说明是早先算的',
      leg1.indexOf('合计 4,485 元。按那时的算法，弹性提前 3 年，每年少 4%，按 3,947 元发。') > 0 && leg2.indexOf('个人账户养老金 2,843 元，合计 6,410 元。养老保险缴了') > 0 && leg3.indexOf('合计 5,000 元。按那时的算法，多干 3 年，每年多 5%，按 5,750 元发。') > 0 &&
      leg4.indexOf('合计 5,000 元。这段人生算出来的时候用的是早先的算法，按 4,600 元发。') > 0 && leg5.indexOf('合计 6,000 元。养老金不超过退休前年收入的 65%，按 3,900 元发。') > 0, [leg1, leg2, leg3, leg4, leg5].join(' ‖ '));
    let lives = 0, capped = 0, badP = [], retireOk = 0;
    for (let i = 1; i <= 150; i++) {
      const r = await live('pn33_' + i, {}, { year: [1985, 2000, 2026][i % 3], province: HEN33, trackId: 'physics', score: [665, 560, 450][Math.floor(i / 3) % 3] });
      const p = r.L.report.pension;
      lives++; if (p.cap > 0) capped++;
      if (!okParts(p) || /undefined|NaN/.test(W.pensionHow(p, r.L.report))) badP.push(r.L.seed);
      if (r.L.report.retireAge >= r.L.series[r.L.series.length - 1].age) retireOk++;
    }
    check('  再跑 ' + lives + ' 段（1985、2000、2026 年高考）：每一段说明里的各项都加得起月养老金' + (capped ? '，其中封了顶的 ' + capped + ' 段写着按多少发' : '') + '；退休年龄不早于走过的最后一格的 ' + retireOk + ' 段', lives === 150 && capped >= 3 && badP.length === 0 && retireOk === lives, badP.slice(0, 5).join('、'));
    // 6. 临近退休换了工作性质：女工人 50 岁、灵活就业 55 岁。让一个高中毕业的女工人 52 岁以前按 55 算、以后按 50 算，她应该照 55 岁退（原来会写成 50 岁退休，人却干到了 51 岁以后）
    const origRA = W.retireAgeFor;
    W.retireAgeFor = function (l) { const b = origRA.call(W, l); return l.cand.gender === 'f' && l.edu.level === 'highschool' ? (l.age < 52 ? 55 : 50) : b; };
    const flip = [];
    try {
      for (let i = 1; i <= 4; i++) {
        const r = await live('ra33_' + i, { path: 'work', elastic: 'on' }, { year: 1990, province: HEN33, trackId: 'physics', score: 400, gender: 'f' });
        flip.push(r.L.report.retireAge + '/' + r.L.series[r.L.series.length - 1].age);
      }
    } finally { W.retireAgeFor = origRA; }
    check('  临近退休换了工作性质（女工人 50 岁、灵活就业 55 岁）：52 岁以前按 55 算、以后按 50 算的人，照原来的 55 岁退休，最后一格是 54 岁（退休年龄 / 最后一格的岁数：' + flip.join('、') + '）', flip.length === 4 && flip.every(x => x === '55/54'), flip.join('、'));
  }

  console.log('\n【34】钱的模型：灵活就业的社保、住房公积金、个税专项附加扣除、被裁的补偿金和失业保险金、职工养老的参保率');
  {
    const HEN34 = cfg.provinces.find(p => p.name === '河南');
    // 造一个 2030 年在郑州工作的人，直接调一年的收支
    const mk34 = (job, over) => {
      const L = W.createLife('m34', cfg);
      Object.assign(L, { baseYear: 2026, year: 2030, age: 30, phase: 'work', cityTier: '二线', city: '郑州', workProv: '河南', st: { k: 60, h: 60, s: 60, he: 80 }, focus: 'balance',
        money: { savings: 100000, debt: 0, income: 0, house: null }, fund: { balance: 0, rate: 0 }, pen: { years: 0, sumIdx: 0, n: 0, account: 0, res: 0 }, flags: {}, family: { partner: null, married: false, marriedYear: null, children: 0, childBorn: [], kids: [] }, job }, over || {});
      L.cand = Object.assign({}, L.cand, { prov: HEN34, urban: true, q: 3, rates: {}, only: false });
      return L;
    };
    const JOB = (sector, salary, social) => ({ title: '职员', jobs: ['职员', '主管', '经理'], salary, base: salary, sector, stab: 0.8, level: 0, startYear: 2030, track: 'office', social: social || null });
    const SOC = (sector, declare, ins, fund, year) => ({ key: sector + '|' + (year || 2030), declare, ins, fund });
    const near34 = (a, b, tol) => Math.abs(a - b) <= (tol || 1);
    const L1 = mk34(JOB('corporate', 120000, SOC('corporate', 1, true, 0.08)));
    W.workEconomics(L1, null);
    const f1 = L1.flags.flow, smi1 = W.provSmiMonthly(L1) * 12;
    const Lp = mk34(JOB('public', 120000, SOC('public', 1, true, 0.12)));
    W.workEconomics(Lp, null);
    const Li = mk34(JOB('flex', 120000, SOC('flex', 0, true, 0)));
    W.workEconomics(Li, null);
    const Ln = mk34(JOB('flex', 60000, SOC('flex', 0, false, 0)));
    W.workEconomics(Ln, null);
    const Ln02 = mk34(JOB('flex', 60000, SOC('flex', 0, false, 0, 2002)), { baseYear: 1998, year: 2002 });
    W.workEconomics(Ln02, null);
    check('  自己掏的社保：企业的个人缴 10.5%（12 万里 ' + Math.round(f1.social) + ' 元）；灵活就业参加了职工养老的按最低基数缴 20% 加医保 6%（' + Math.round(Li.flags.flow.social) + ' 元 = 26% × 60% 的社平工资 ' + Math.round(smi1) + '），没参加的缴居民两险 700 元（2003 年以前不缴：' + Math.round(Ln02.flags.flow.social) + ' 元）',
      near34(f1.social, 12600) && near34(Li.flags.flow.social, 0.26 * 0.6 * smi1) && near34(Ln.flags.flow.social, 700) && Ln02.flags.flow.social === 0 && Li.pen.years === 1 && Ln.pen.years === 0 && Ln.pen.res === 1, JSON.stringify([f1.social, Li.flags.flow.social, Ln.flags.flow.social, smi1]));
    // 这个人 30 岁、租房：个税只有住房租金一项扣除（二线 1100 元/月），(107400 − 60000 − 13200) × 3% = 1026
    check('  住房公积金：企业的单位和个人各缴 8%（一年 ' + f1.fund + ' 元，账户里 ' + L1.fund.balance + ' 元），机关事业单位各 12%（' + Lp.fund.balance + ' 元，另有职业年金 ' + Math.round(Lp.pen.annuity) + ' 元），灵活就业的没有；到手扣掉自己那份（12 万 − 社保 12,600 − 个税 ' + Math.round(f1.tax) + ' − 公积金 = ' + Math.round(f1.own) + '）',
      f1.fund === 9600 && L1.fund.balance === 19200 && Lp.fund.balance === 28800 && near34(Lp.pen.annuity, 14400) && Li.fund.balance === 0 && near34(f1.tax, 1026) && near34(f1.own, 120000 - 12600 - 1026 - 9600), JSON.stringify([f1, Lp.fund]));
    const yr34 = (sector, fund, year) => { const L = mk34(Object.assign(JOB(sector, 120000, SOC(sector, 1, true, fund, year)), { startYear: year }), { baseYear: 1990, year }); return W.fundRate(L, L.job); };
    check('  公积金哪一年起有：机关和国企 1994 年起（1993 年 ' + yr34('public', 0.12, 1993) + '、1994 年 ' + yr34('public', 0.12, 1994) + '），企业 1999 年起（1998 年 ' + yr34('corporate', 0.1, 1998) + '、1999 年 ' + yr34('corporate', 0.1, 1999) + '），灵活就业的没有（' + yr34('flex', 0.1, 2030).toFixed(1) + '）',
      yr34('public', 0.12, 1993) === 0 && yr34('public', 0.12, 1994) === 0.12 && yr34('soe', 0.12, 1994) === 0.12 && yr34('corporate', 0.1, 1998) === 0 && yr34('corporate', 0.1, 1999) === 0.1 && yr34('flex', 0.1, 2030) === 0, '');
    // 个税专项附加扣除：2019 年起
    const L2 = mk34(JOB('corporate', 200000, SOC('corporate', 1, true, 0)));
    const d18 = (L2.year = 2018, W.taxDeduction(L2));
    L2.year = 2030; L2.age = 34; L2.family.childBorn = [2028]; L2.money.house = { balance: 500000, rate: 0.035, pay: 2000, allocated: false }; L2.cand.only = true;
    const dA = W.taxDeduction(L2);
    L2.cand.only = false; const dB = W.taxDeduction(L2);
    L2.cand.only = true; L2.year = 2021; const dC = W.taxDeduction(L2);
    L2.cand.only = false; L2.year = 2030; L2.money.house = null; L2.family.childBorn = []; L2.flags.ptMaster = { until: 2032 }; const dD = W.taxDeduction(L2);
    check('  个税专项附加扣除（2018 年 ' + d18 + ' 元）：2030 年有 2 岁的孩子（2000）、背着房贷（1000）、父亲过了 60 岁且是独生子女（3000）→ 一年 ' + dA + ' 元；不是独生子女的赡养老人和兄弟姐妹分摊（1500）→ ' + dB + ' 元；2021 年那时是旧标准（1000 + 1000 + 2000）→ ' + dC + ' 元；租房的人扣租金、读在职研究生扣继续教育、赡养老人和姐妹分摊（二线 1100 + 400 + 1500）→ ' + dD + ' 元',
      d18 === 0 && dA === 72000 && dB === 54000 && dC === 48000 && dD === 36000, [d18, dA, dB, dC, dD].join('/'));
    // 被裁的补偿金和空窗期间的失业保险金
    const L3 = mk34(JOB('corporate', 120000)), cap3 = W.provSmiMonthly(L3) * 3;
    L3.year = 2010; L3.job.startYear = 2006; const s1 = W.severance(L3, L3.job, false);
    L3.job.salary = 300000; const s2 = W.severance(L3, L3.job, false);
    L3.year = 2007; L3.job.salary = 120000; const s3 = W.severance(L3, L3.job, false);
    L3.year = 2010; const s4 = W.severance(L3, L3.job, true);
    L3.job.startYear = 1990; L3.job.salary = 120000; const s5 = W.severance(L3, L3.job, false);
    check('  经济补偿：2010 年被裁、干了 5 年、月薪 1 万 → 5 个月 ' + s1.amount + ' 元；月薪 2.5 万超过当地平均工资的 3 倍（' + Math.round(cap3) + '）按 3 倍算 → ' + s2.amount + ' 元；2007 年还没有《劳动合同法》→ ' + s3.amount + ' 元；九十年代国企下岗 → ' + s4.amount + ' 元；干了 20 年最多算 12 个月 → ' + s5.amount + ' 元',
      s1.months === 5 && s1.amount === 50000 && s2.amount === Math.round(5 * cap3) && s3.amount === 0 && s4.amount === 0 && s5.months === 12 && s5.amount === 120000, JSON.stringify([s1, s2, s3, s4, s5, cap3]));
    const L4 = mk34(JOB('corporate', 120000, SOC('corporate', 1, true, 0)));
    L4.flags.doleOk = true; L4.pen.years = 3; const dole1 = W.dole(L4);
    L4.flags.doleOk = false; const dole2 = W.dole(L4);
    L4.flags.doleOk = true; L4.year = 1998; const dole3 = W.dole(L4);
    L4.baseYear = 1990; L4.year = 2005; const dole4 = W.dole(L4), cpi05 = W.eraLevel(L4).cpi;
    L4.baseYear = 2026; L4.year = 2030; L4.job.gap = 1; L4.flags.gapFind = true; L4.flags.gapSalary = 0.9;
    W.workEconomics(L4, null);
    check('  失业保险金：缴过 3 年、被裁后空窗的那一年，二线城市每月是最低工资 1900 的九成、领 8 个月 → ' + dole1 + ' 元（这一年的收入就是它：' + Math.round(L4.money.income) + '，空窗的年头不缴养老保险：' + L4.pen.years + ' 年）；机关里被开除的不算 → ' + dole2 + ' 元；1999 年以前没有 → ' + dole3 + ' 元；2005 年按当年的最低工资 → ' + dole4 + ' 元',
      dole1 === 13680 && Math.round(L4.money.income) === 13680 && L4.flags.flow.dole === 13680 && L4.pen.years === 3 && dole2 === 0 && dole3 === 0 && near34(dole4, 13680 * cpi05), [dole1, dole2, dole3, dole4, cpi05].join('/'));
    // 养老金：没缴过职工养老的是城乡居民基本养老保险；个人账户建立以前的年头算视同缴费，不往个人账户里放钱
    const L6 = mk34(JOB('flex', 60000, SOC('flex', 0, false, 0)), { year: 2066, age: 63, retireAge: 63, series: [{ age: 62, income: 0 }], pen: { years: 0, n: 0, sumIdx: 0, account: 0, res: 12 } });
    const p6 = W.computePension(L6);
    const L7 = mk34(JOB('corporate', 120000, SOC('corporate', 1, true, 0, 1992)), { baseYear: 1990, year: 1992, age: 20 });
    W.workEconomics(L7, null);
    const a92 = { years: L7.pen.years, trans: L7.pen.trans, account: L7.pen.account };
    L7.year = 1993; L7.job.social.key = 'corporate|1993'; W.workEconomics(L7, null);
    const a93 = { years: L7.pen.years, trans: L7.pen.trans, account: L7.pen.account };
    L7.year = 1997; L7.job.social.key = 'corporate|1997'; W.workEconomics(L7, null);
    const a97 = { years: L7.pen.years, trans: L7.pen.trans, account: L7.pen.account };
    check('  没缴过职工养老、缴了 12 年居民养老的 → ' + p6.type + '，每月 ' + p6.monthly + ' 元；1992、1993 年干活算视同缴费（缴费年限 ' + a92.years + '、' + a93.years + ' 年，过渡性 ' + a92.trans + '、' + a93.trans + ' 年），个人账户里是 ' + a92.account + '、' + a93.account + ' 元；1997 年起个人账户才有钱（' + Math.round(a97.account) + ' 元），过渡性还是 ' + a97.trans + ' 年',
      p6.type === '城乡居民基本养老保险' && a92.years === 1 && a92.trans === 1 && a92.account === 0 && a93.years === 2 && a93.trans === 2 && a93.account === 0 && a97.years === 3 && a97.trans === 2 && a97.account > 0, JSON.stringify([p6, a92, a93, a97]));
    // 参保率和缴存面：各抽 3000 次
    const Lr = W.createLife('share34', cfg);
    Lr.cand = { urban: true };
    let insU = 0, insR = 0, fundC = 0, fundLo = 1, fundHi = 0, fundS12 = 0;
    for (let i = 0; i < 3000; i++) {
      Lr.cand.urban = true; if (W.jobSocial(Lr, { sector: 'flex', startYear: 2030 }).ins) insU++;
      Lr.cand.urban = false; if (W.jobSocial(Lr, { sector: 'flex', startYear: 2030 }).ins) insR++;
      const fc = W.jobSocial(Lr, { sector: 'corporate', startYear: 2030 }).fund; if (fc > 0) { fundC++; fundLo = Math.min(fundLo, fc); fundHi = Math.max(fundHi, fc); }
      if (W.jobSocial(Lr, { sector: 'soe', startYear: 2030 }).fund === 0.12) fundS12++;
    }
    const sh34 = x => x / 3000;
    check('  参保率和缴存面（各抽 3000 次）：灵活就业里城镇户口的 ' + W.pct1(sh34(insU)) + '、农村户口的 ' + W.pct1(sh34(insR)) + ' 参加了职工养老（设 35%、15%）；企业职工里 ' + W.pct1(sh34(fundC)) + ' 的人有公积金，比例在 ' + fundLo.toFixed(3) + '～' + fundHi.toFixed(2) + ' 之间（设 35%，5%～12%）；国企七成按 12%（' + W.pct1(sh34(fundS12)) + '）',
      Math.abs(sh34(insU) - 0.35) < 0.025 && Math.abs(sh34(insR) - 0.15) < 0.02 && Math.abs(sh34(fundC) - 0.35) < 0.025 && fundLo >= 0.05 && fundHi <= 0.12 && Math.abs(sh34(fundS12) - 0.7) < 0.025, '');
    // 申报的缴费基数：企业职工 35% 全额、25% 不含奖金、40% 按下限；换了单位（开始年份变了）重抽
    const dc = { 1: 0, 0.85: 0, 0: 0 };
    for (let i = 0; i < 3000; i++) dc[W.jobSocial(Lr, { sector: 'corporate', startYear: 2030 }).declare]++;
    const j1 = W.jobSocial(Lr, { sector: 'corporate', startYear: 2030 }), j2 = W.jobSocial(Lr, { sector: 'corporate', startYear: 2031 });
    check('  企业职工申报的缴费基数（抽 3000 次）：全额 ' + W.pct1(dc[1] / 3000) + '、不含奖金 ' + W.pct1(dc[0.85] / 3000) + '、按下限 ' + W.pct1(dc[0] / 3000) + '（设 35% / 25% / 40%）；换了单位重抽：同一个对象上开始年份一变就重新抽',
      Math.abs(dc[1] / 3000 - 0.35) < 0.03 && Math.abs(dc[0.85] / 3000 - 0.25) < 0.03 && Math.abs(dc[0] / 3000 - 0.4) < 0.03 && j1.key === 'corporate|2030' && j2.key === 'corporate|2031', JSON.stringify(dc));
    // 真的人生：150 段
    let flexN = 0, flexRes = 0, pubN = 0, pubFund = [], gjjN = 0, sevN = 0, doleN = 0, insured = 0, flexBad = 0;
    for (let i = 1; i <= 150; i++) {
      const r = await live('m34_' + i, {}, { year: 2026, province: HEN34, trackId: 'physics', score: [665, 560, 450][i % 3] });
      const rep = r.L.report, sec = r.L.job && r.L.job.sector;
      if (sec === 'flex') {
        flexN++;
        if (!r.L.pen.years) flexRes++;
        else insured++;
        if (r.L.pen.years ? rep.pension.type === '城乡居民基本养老保险' : rep.pension.type !== '城乡居民基本养老保险') flexBad++;
      }
      if (sec === 'public') { pubN++; pubFund.push(rep.fundWithdrawn); }
      if (r.L.money.house && r.L.money.house.gjj > 0) gjjN++;
      if (r.L.log.some(x => /公司按工龄赔了/.test(x.text))) sevN++;
      if (r.L.log.some(x => /领失业保险金/.test(x.text))) doleN++;
    }
    pubFund.sort((a, b) => a - b);
    check('  再跑 150 段（今年高考）：最后在做个体户、自由职业、跑单的 ' + flexN + ' 段里，没缴过职工养老的 ' + flexRes + ' 段按居民养老、缴过的 ' + insured + ' 段继续按职工养老（不一致 ' + flexBad + ' 段）；最后在机关事业单位的 ' + pubN + ' 段退休时取出的公积金中位 ' + (pubFund.length ? Math.round(pubFund[Math.floor(pubFund.length / 2)] / 10000) : '—') + ' 万；用公积金贷款买房的 ' + gjjN + ' 段；被裁时拿到经济补偿的 ' + sevN + ' 段；领过失业保险金的 ' + doleN + ' 段',
      flexN > 10 && flexBad === 0 && insured > 0 && (pubN === 0 || pubFund[Math.floor(pubFund.length / 2)] > 150000) && gjjN > 10 && sevN > 0 && doleN > 0, [flexN, flexRes, insured, flexBad, pubN, gjjN, sevN, doleN].join('/'));
  }

  console.log('\n【35】比例和分布的校准：南下深圳和时代机会的比例、退休时的健康、封顶用哪一年的收入、分年龄生育率和慢性病数据');
  {
    const HEN35 = cfg.provinces.find(p => p.name === '河南');
    const near35 = (a, b, tol) => Math.abs(a - b) <= (tol || 1);
    // 1. 各张卡片的权重（自动抉择下选「去」的比例）
    const draw35 = (card, n) => { const o = {}; for (let i = 0; i < n; i++) { const r = W.autoChoice(card); o[r] = (o[r] || 0) + 1; } return o; };
    const N35 = 20000, so = draw35({ id: 'south', options: [{ id: 'go' }, { id: 'stay' }] }, N35);
    const CH35 = W.ERA_CHANCES.map(c => c.id + ' ' + Object.keys(c.w).map(k => k + ' ' + c.w[k]).join('/'));
    const sums35 = W.ERA_CHANCES.map(c => Object.values(c.w).reduce((a, b) => a + b, 0));
    check('  「南下深圳」自动抉择下去的占 ' + ((so.go || 0) / N35 * 100).toFixed(1) + '%（设 5%，原来 35%）；九次时代机会选「去」的合计都在 1%～9% 之间：' + CH35.join('；'),
      Math.abs((so.go || 0) / N35 - 0.05) < 0.006 && sums35.every(x => x >= 0.01 && x <= 0.09), JSON.stringify(sums35));
    // 2. 退休时的健康：200 段
    const he = []; let zero = 0;
    for (let i = 1; i <= 200; i++) { const r = await live('cal35_' + i, {}, { year: 2026, province: HEN35, trackId: 'physics', score: [665, 560, 450][i % 3] }); const h = r.L.report.st.he; he.push(h); if (h <= 0) zero++; }
    he.sort((a, b) => a - b);
    const q35 = p => he[Math.min(he.length - 1, Math.floor(he.length * p))];
    check('  200 段退休时的健康：p10 / p50 / p90 = ' + [0.1, 0.5, 0.9].map(q35).join(' / ') + '（原来 0 / 36 / 60），健康为 0 的 ' + zero + ' 段',
      q35(0.5) >= 38 && q35(0.5) <= 56 && q35(0.1) >= 2 && q35(0.9) >= 62 && zero <= 25, [q35(0.1), q35(0.5), q35(0.9), zero].join('/'));
    // 3. 封顶用「最后一个有工资的年份」：退休前两三年在领失业保险金的，不能按失业保险金封顶
    const mk35 = series => Object.assign(W.createLife('pen35', cfg), { baseYear: 2026, year: 2066, age: 63, retireAge: 63, phase: 'work', cityTier: '二线', city: '郑州', workProv: '河南', st: { k: 70, h: 60, s: 60, he: 80 }, elastic: 0,
      job: { title: '职员', jobs: ['职员', '主管', '经理'], salary: 0, sector: 'corporate', stab: 0.8, level: 0, startYear: 2028 }, series,
      pen: { years: 40, n: 40, sumIdx: 40 * 2.8, account: 900000, annuity: 600000, trans: 12 } });
    const gapEnd = W.computePension(mk35([{ age: 59, year: 2062, income: 120000, wage: 120000 }, { age: 60, year: 2063, income: 13680, wage: 0 }, { age: 61, year: 2064, income: 13680, wage: 0 }, { age: 62, year: 2065, income: 13680, wage: 0 }]));
    const oldShape = W.computePension(mk35([{ age: 62, year: 2065, income: 120000 }]));
    check('  退休前三年都在领失业保险金（每年 13,680 元）、之前年薪 12 万、缴了 40 年指数 2.8 的人：封顶按 12 万算 → 每月 ' + gapEnd.monthly + ' 元（按失业保险金算会只有 ' + Math.round(13680 / 12 * 0.8) + ' 元）；以前的纪录（每一行没有工资那一项）照样按收入算 → ' + oldShape.monthly + ' 元',
      gapEnd.monthly === 8000 && gapEnd.cap === 8000 && near35(gapEnd.replacement, 0.8, 0.001) && oldShape.monthly === 8000, JSON.stringify([gapEnd.monthly, gapEnd.cap, gapEnd.replacement, oldShape.monthly]));
    // 4. 数据：分年龄生育率、分年龄的高血压和糖尿病患病率
    const F35 = cfg.raw['life/family_health_probabilities.json'];
    check('  分年龄生育率（2022 年抽样调查）7 个年龄组，25～29 岁最高 81.2‰；分年龄的高血压患病率 6 组（' + ((cfg.prob.hypertension[0] || {}).prevalencePercent) + '% → ' + ((cfg.prob.hypertension[cfg.prob.hypertension.length - 1] || {}).prevalencePercent) + '%）；糖尿病 6 组；每一项都带出处',
      F35.fertility.asfr.length === 7 && F35.fertility.asfr[2].ratePerThousand === 81.2 && cfg.prob.hypertension.length === 6 && F35.chronic.diabetesByAge.length === 6 && ['fertility.asfr', 'chronic.hypertensionByAge', 'chronic.diabetesByAge'].every(k => F35.sources.some(s => s.field === k)), JSON.stringify([F35.fertility.asfr.length, cfg.prob.hypertension.length]));
  }

  console.log('\n【36】纪事的标签和年份：工作的人次年 1～6 月长了一岁，卡片上的「你今年 N 岁」也跟着对');
  {
    const HEN36 = cfg.provinces.find(p => p.name === '河南');
    let rows = 0, bad = [], cards = 0, cardBad = [], retire = 0, retireBad = [];
    for (let i = 1; i <= 120; i++) {
      const r = await live('lab36_' + i, {}, { year: [1977, 1992, 2026][i % 3], province: HEN36, trackId: 'physics', score: [665, 560, 450, 400][i % 4] });
      const L = r.L, base = L.log.findIndex(x => L.frameOn !== undefined && false);
      for (const x of L.log) {
        if (/^(大|研|博|专)/.test(String(x.tag))) continue;
        const m = /^(\d+)岁(?: (\d+)月)?$/.exec(String(x.tag));
        if (!m) { bad.push('标签不是「N岁 M月」：' + x.tag); continue; }
        // 出分、填志愿那一段（进格子以前）：就是 18 岁；走格子的时候 1～6 月属于下一年的上半年，标签上的岁数加 1
        const inFrame = x.cy != null && x.cy !== x.year && Number(m[2]) < 7;
        rows++;
        if (x.cy == null ? false : Number(m[1]) !== x.age + (inFrame ? 1 : 0)) { if (bad.length < 4) bad.push(x.tag + '（纪事上记的 ' + x.age + ' 岁、' + x.year + ' 年 ' + x.m + ' 月）' + x.text.slice(0, 14)); }
        if (x.cy != null && x.cy !== x.year + (Number(m[2]) < 7 ? 1 : 0) && x.cy !== x.year) { if (bad.length < 4) bad.push('哪一年对不上：' + x.tag + ' cy ' + x.cy + ' year ' + x.year); }
      }
      const ret = L.log.find(x => /你退休了/.test(x.text));
      if (ret) { retire++; if (ret.m !== 7 || String(ret.tag) !== L.retireAge + '岁 7月' || ret.cy !== L.year) { if (retireBad.length < 4) retireBad.push(ret.tag + ' cy ' + ret.cy + ' year ' + ret.year + '（' + L.retireAge + ' 岁退休）'); } }
    }
    // 卡片上的岁数和年份（W.ageNow / W.yearNow）：走格子的时候，游标到了 1 月以后就长了一岁、到了下一年
    const Lc = W.createLife('age36', cfg);
    Object.assign(Lc, { age: 30, year: 2038, frameOn: true, tm: 0 });
    const a0 = W.ageNow(Lc) + '/' + W.yearNow(Lc);
    Lc.tm = 6; const a1 = W.ageNow(Lc) + '/' + W.yearNow(Lc);
    Lc.tm = 11; const a2 = W.ageNow(Lc) + '/' + W.yearNow(Lc);
    Lc.frameOn = false; Lc.tm = 6; const a3 = W.ageNow(Lc) + '/' + W.yearNow(Lc);
    check('  120 段里工作的人的 ' + rows + ' 句纪事：走格子的那一段，1～6 月的标签比这格开头的岁数大一岁，7～12 月的一样；出分和填志愿那一段都是 18 岁；每句记的年份和月份对得上' + (bad.length ? '：' + bad.join('；') : ''),
      rows > 2000 && bad.length === 0, bad.join('；'));
    check('  「N 岁这一年，你退休了」记在退休那一年的 7 月，标签是退休的岁数（' + retire + ' 段里不对的 ' + retireBad.length + ' 段' + (retireBad.length ? '：' + retireBad.join('；') : '') + '）；卡片上的岁数和年份：7～12 月是 30 岁、2038 年，1～6 月是 31 岁、2039 年（' + a0 + '、' + a1 + '、' + a2 + '），进格子以前（出分那一段）不这样算（' + a3 + '）',
      retire >= 100 && retireBad.length === 0 && a0 === '30/2038' && a1 === '31/2039' && a2 === '31/2039' && a3 === '30/2038', [a0, a1, a2, a3].join(' '));
    // 往届纪录的重走（W.replayLife）：照着种子、开局、每张卡片的选择和等待时做的事再走一遍，报告的关键数和原来一样；选择少了一张也能走完
    const HUN36 = cfg.provinces.find(p => p.name === '湖南'), opts36 = { year: 1992, province: HUN36, trackId: 'history', score: 369, gender: 'f' };
    const J36 = W.newJournal(W.createLife('rp36', cfg), { year: 1992, mode: 'custom', custom: { prov: '湖南', track: 'history', score: 369, gender: 'f' }, talent: null });
    const B36 = W.createLife('rp36', cfg);
    let waits36 = 0;
    const ui36 = { opts: () => opts36, ask: async card => W.autoChoice(card), waitYear: async () => { if (++waits36 === 3) { J36.ev.push({ w: J36.waits, k: 'focus', id: 'family' }); B36.focus = 'family'; } }, waitFor: async () => {}, setNote: () => {}, note: () => '', classmates: () => [], peersLine: () => '', save: () => {}, onHandover: () => {}, stage: () => {}, refresh: () => {}, view: () => {} };
    await W.runLife(B36, W.makeLifeCtx(B36, J36, false, ui36));
    const rp36 = { seed: B36.seed, year: J36.year, mode: J36.mode, custom: J36.custom, talent: J36.talent, choices: J36.choices.map(c => ({ id: c.id, c: c.c })), ev: J36.ev.slice(0) };
    const R36 = await W.replayLife(rp36, cfg, opts36), C36 = await W.replayLife(Object.assign({}, rp36, { choices: rp36.choices.slice(1) }), cfg, opts36);
    const same36 = R36 && R36.L.report && R36.L.report.summary === B36.report.summary && R36.L.report.pension.monthly === B36.report.pension.monthly && R36.L.report.netWorth === B36.report.netWorth && R36.L.log.length === B36.log.length;
    check('  照着一段走完的人生重走一遍（1992 年湖南历史类 369 分，' + rp36.choices.length + ' 张卡片的选择、' + rp36.ev.length + ' 件等待时做的事）：' + (same36 ? '概述、养老金、净资产、纪事的条数都和原来一样' : '对不上：' + (R36 && R36.L.report ? R36.L.report.pension.monthly + '/' + B36.report.pension.monthly + ' ' + R36.L.report.netWorth + '/' + B36.report.netWorth + ' ' + R36.L.log.length + '/' + B36.log.length : '没走完')) + '；少了第一张卡片的选择 → 对不上的 ' + (C36 ? C36.mismatch : '—') + ' 张，照样走到退休' + (C36 && C36.L.report ? '（' + C36.L.report.retireAge + ' 岁退休）' : ''),
      same36 && R36.mismatch === 0 && rp36.choices.length > 10 && C36 && C36.mismatch >= 1 && !!C36.L.report, JSON.stringify([R36 && R36.mismatch, C36 && C36.mismatch]));
  }

  console.log('\n【37】提前批和特殊类型（军校、公安院校、免费医学生、专项计划、强基计划、中外合作办学）、入党、选调生、特岗教师、四六级、校园贷、出借银行卡、心理健康、驾照');
  {
    const HEN37 = cfg.provinces.find(p => p.name === '河南');
    const oo37 = (year, score) => ({ year, province: HEN37, trackId: 'physics', score });
    const base37 = { strategy: 'steady', army: 'no', graduate: 'job', house: 'no', car: 'no' };
    // 这一组要指定农村户口、家境：抽考生的时候按 opts 里的 urban、q 改一下（测完还原）
    const draw0 = W.drawCandidate;
    W.drawCandidate = function (L, o) { const c = draw0(L, o); if (o && o.urban != null) c.urban = o.urban; if (o && o.q != null) c.q = o.q; return c; };
    try {
    // 1. 卡片上的选项按条件出现：不够条件的不出现
    const seen37 = {};
    for (const [tag, opts] of [['early-a', oo37(2026, 640)], ['early-b', oo37(2026, 430)], ['early-c', oo37(2005, 640)], ['early-d', oo37(1990, 640)]]) {
      const r = await live(tag, Object.assign({}, base37, { early: 'none' }), Object.assign({ urban: false, gender: 'm', q: tag === 'early-a' || tag === 'early-c' ? 5 : 2 }, opts));
      const c = r.seen.find(s => s.id === 'early');
      seen37[tag] = c ? c.options.filter(o => o !== 'none') : [];
    }
    check('  「提前批和特殊类型」的选项按条件出现：2026 年 640 分的农村男生有公安院校、军校、免费医学生、强基计划、中外合作办学（' + seen37['early-a'].join('、') + '）；430 分只有公安院校和免费医学生（' + seen37['early-b'].join('、') + '）；2005 年没有军校、强基计划（' + seen37['early-c'].join('、') + '）；1990 年不问（' + (seen37['early-d'].length ? '问了' : '不问') + '）',
      ['police', 'military', 'med', 'qiangji', 'coop'].every(x => seen37['early-a'].indexOf(x) >= 0) && seen37['early-b'].join() === 'police,med' && seen37['early-c'].indexOf('military') < 0 && seen37['early-c'].indexOf('qiangji') < 0 && seen37['early-d'].length === 0, JSON.stringify(seen37));
    // 2. 各走一条：公安院校（联考入警）、军校（军官，八年后转业）、免费医学生（乡镇卫生院，六年后留或走）、强基计划、中外合作办学
    const run37 = async (tag, pick, opts, force) => { const r = await live(tag, Object.assign({}, base37, { early: pick }, force || {}), opts); return r; };
    let police = null, military = null, med = null, qiangji = null, coop = null, special = null;
    for (let i = 1; i <= 40 && !(police && police.L.job && police.L.job.track === 'police'); i++) { const r = await run37('pl37_' + i, 'police', oo37(2026, 600)); if (r.L.flags.academy === 'police' && r.L.job && r.L.job.track === 'police') police = r; }
    for (let i = 1; i <= 12 && !(military && military.L.job); i++) { const r = await run37('mi37_' + i, 'military', oo37(2026, 660)); if (r.L.flags.academy === 'military' && r.L.job) military = r; }
    for (let i = 1; i <= 12 && !(med && med.L.job); i++) { const r = await run37('md37_' + i, 'med', Object.assign({ urban: false }, oo37(2026, 600))); if (r.L.flags.academy === 'med' && r.L.job) med = r; }
    for (let i = 1; i <= 40 && !qiangji; i++) { const r = await run37('qj37_' + i, 'qiangji', oo37(2026, 690)); if (r.L.flags.qiangji) qiangji = r; }
    for (let i = 1; i <= 12 && !coop; i++) { const r = await run37('cp37_' + i, 'coop', Object.assign({ urban: true, q: 5 }, oo37(2026, 600))); if (r.L.flags.coop) coop = r; }
    let spN = 0, spHit = 0;
    for (let i = 1; i <= 60; i++) { const r = await run37('sp37_' + i, 'none', Object.assign({ urban: false }, oo37(2026, 600))); spN++; if (r.L.flags.rankNote && /专项计划/.test(r.L.flags.rankNote)) { spHit++; special = special || r; } }
    const has = (r, re) => !!(r && r.L.log.some(x => re.test(x.text)));
    const policeOk = police && has(police, /公安联考过了/) && police.L.job && police.L.job.track === 'police' && police.L.job.sector === 'public';
    const milOk = military && military.L.job && military.L.log.some(x => /授衔了/.test(x.text)) && military.L.flags.lockEndAsked && /转业到了地方|自主择业/.test(military.L.log.map(x => x.text).join('|')) && (military.L.flags.uniform === 'officer');
    const medOk = med && med.L.job && /乡镇卫生院/.test(med.L.log.map(x => x.text).join('|')) && (med.L.flags.lockEndAsked ? /留在了乡镇卫生院|进了.*的医院/.test(med.L.log.map(x => x.text).join('|')) : true);
    check('  公安院校 → 毕业前公安联考 → 人民警察（机关事业单位，' + (police && police.L.job ? police.L.job.title : '—') + '，标签「' + (police && police.L.report.tags.join('/')) + '」）；军校 → 授衔当军官，服役满八年后转业（' + (military ? (military.L.flags.lockEndAsked ? '已转业' : '还没转业') : '没走到') + '）；免费医学生 → 回乡镇卫生院六年，期满留或走（' + (med ? (med.L.flags.lockEndAsked ? '已选' : '还没到') : '没走到') + '）',
      !!policeOk && !!milOk && !!medOk && /警校出身/.test(police.L.report.tags.join('/')) && /军校出身/.test(military.L.report.tags.join('/')) && /免费医学生/.test(med.L.report.tags.join('/')), JSON.stringify([police && police.L.job, military && military.L.flags.uniform, med && med.L.flags.uniform]));
    check('  强基计划：校测过了的学基础学科、不能转专业，标签「强基计划」（' + (qiangji ? qiangji.L.edu.major.name : '40 段都没过校测') + '）；中外合作办学：学费六万上下，标签「中外合作办学」（' + (coop ? coop.L.edu.tuition : '—') + ' 元）；农村户口过本科线的 60 段里 ' + spHit + ' 段走了专项计划，通知书上注着（' + (special ? special.L.log.some(x => /专项计划/.test(x.text)) : '') + '）',
      !!qiangji && /强基计划/.test(qiangji.L.report.tags.join('/')) && ['数学与应用数学', '物理学', '化学', '生物科学'].indexOf(qiangji.L.edu.major.name) >= 0 && !has(qiangji, /转到了/) && !!coop && coop.L.edu.tuition >= 60000 && /中外合作办学/.test(coop.L.report.tags.join('/')) && spHit >= 5 && spHit <= 30 && !!(special && special.L.log.some(x => /专项计划/.test(x.text))), JSON.stringify([qiangji && qiangji.L.edu.major.name, coop && coop.L.edu.tuition, spHit]));
    // 3. 入党（申请的大约一半成了预备党员）；强制选调生、特岗教师；四六级；驾照；大类分流
    let party = 0, cet4 = 0, cetNo = 0, lic = 0, detail = 0;
    for (let i = 1; i <= 150; i++) {
      const r = await live('un37_' + i, Object.assign({}, base37, { party: i % 2 ? 'yes' : 'no' }), oo37(2026, 640));
      const L = r.L;
      if (L.flags.party >= 1) party++;
      if (L.flags.cet4) cet4++;
      if (L.flags.cetTried && !L.flags.cet4) cetNo++;
      if (i % 3 === 0) { L.money.savings = 50000; if (W.spend(L, W.SPEND.find(x => x.id === 'license'), null) && L.flags.license) lic++; }
      if (L.edu.major && !/类$/.test(L.edu.major.name) && L.edu.level === 'bachelor') detail++;
    }
    let xd = null;
    for (let i = 1; i <= 200 && !xd; i++) { const r = await live('xd37_' + i, Object.assign({}, base37, { party: 'yes', graduate: 'xuandiao' }), oo37(2026, 680)); if (r.L.flags.uniform === 'xuandiao') xd = r; }
    let tg = null;
    for (let i = 1; i <= 30 && !tg; i++) { const r = await live('tg37_' + i, Object.assign({}, base37, { graduate: 'tegang' }), oo37(2026, 560)); if (r.L.flags.uniform === 'tegang') tg = r; }
    check('  入党：申请了的人里成了预备党员或党员的 ' + party + ' 段（申请的大约一半）；强制报选调生的 ' + (xd ? '考上了（' + xd.L.job.title + '，' + (xd.L.report.tags.join('/')) + '）' : '200 段都没考上') + '；强制报特岗教师的 ' + (tg ? '聘上了，三年后' + (tg.L.flags.lockUntil && tg.L.year >= tg.L.flags.lockUntil ? '入了编' : '还没到期') : '没聘上') + '；四级过了 ' + cet4 + ' 段、没过 ' + cetNo + ' 段；考驾照 ' + lic + ' 段；大类分流后是具体专业的 ' + detail + ' 段',
      party >= 2 && party <= 25 && !!xd && /选调生/.test(xd.L.report.tags.join('/')) && !!tg && /特岗教师/.test(tg.L.report.tags.join('/')) && /入了编/.test(tg.L.log.map(x => x.text).join('|')) && cet4 >= 40 && cetNo >= 8 && lic === 50 && detail >= 15, JSON.stringify([party, cet4, cetNo, lic, detail]));
    // 4. 校园贷（2013～2019 年）、出借银行卡（2019 年起）、心理健康
    let loan = 0, loanBad = 0, card = 0, cardCaught = 0, civilBad = 0, mind = 0, mindTreat = 0;
    for (let i = 1; i <= 300; i++) {
      const r = await live('mk37_' + i, { campusLoan: i % 2 ? 'borrow' : 'no', bankcard: i % 2 ? 'yes' : 'no', mental: i % 2 ? 'help' : 'hold', early: 'none' }, oo37(2017, [665, 560, 450][i % 3]));
      const L = r.L, seenIds = r.seen.map(s => s.id), txt = L.log.map(x => x.text).join('|');
      if (seenIds.indexOf('campusLoan') >= 0) { loan++; if (i % 2 && !/借了八千/.test(txt)) loanBad++; if (i % 2 && !/催收的电话打到了家里|一笔一笔地还/.test(txt)) loanBad++; }
      if (seenIds.indexOf('bankcard') >= 0) { card++; if (L.flags.helpCrime) { cardCaught++; if (W.civilProb(L) > 0.05) civilBad++; } }
      if (seenIds.indexOf('mental') >= 0) { mind++; if (i % 2 && /慢慢缓了过来/.test(txt)) mindTreat++; }
    }
    check('  校园贷问到 ' + loan + ' 段（借了的纪事里有「借了八千」，一年后利滚利，多半是家里替着还上；不对的 ' + loanBad + ' 段）；出借银行卡问到 ' + card + ' 段、其中 ' + cardCaught + ' 段被处理（被处理的考公机会接近零，不对的 ' + civilBad + ' 段）；心理健康问到 ' + mind + ' 段、去看了的 ' + mindTreat + ' 段缓了过来',
      loan >= 5 && loanBad === 0 && card >= 15 && cardCaught >= 1 && civilBad === 0 && mind >= 3 && mindTreat >= 2, JSON.stringify([loan, card, cardCaught, mind, mindTreat]));
    } finally { W.drawCandidate = draw0; }
  }

  console.log('\n【38】工作与理财的新事件：考证、外派、远程办公、体制内的去留、保险、超龄清退、教培行业、虚拟货币、银行理财、第二套房、长租公寓、期房');
  {
    const HEN38 = cfg.provinces.find(p => p.name === '河南');
    const ctx38 = { refresh() {} };
    const mk38 = over => {
      const L = W.createLife('m38', cfg);
      Object.assign(L, { baseYear: 2026, year: 2030, age: 32, phase: 'work', cityTier: '二线', city: '郑州', workProv: '河南', st: { k: 60, h: 60, s: 60, he: 80 }, focus: 'balance',
        money: { savings: 200000, debt: 0, income: 0, house: null }, fund: { balance: 0, rate: 0 }, pen: { years: 5, sumIdx: 5, n: 5, account: 20000, res: 0 }, flags: {}, log: [], series: [],
        family: { partner: null, married: false, marriedYear: null, children: 0, childBorn: [], kids: [] },
        edu: { level: 'bachelor', tier: 'public', major: { id: 'law', name: '法学类' }, gradYear: 2028, year: 4 },
        job: { title: '职员', jobs: ['职员', '主管', '经理'], salary: 120000, sector: 'corporate', stab: 0.8, level: 0, startYear: 2029, track: 'law' } }, over || {});
      L.cand = Object.assign({}, L.cand, { prov: HEN38, urban: true, gender: 'm', q: 3, rates: {}, only: false });
      return L;
    };
    let pick38 = {};
    const near38 = (a, b, tol) => Math.abs(a - b) <= (tol || 1);
    const ask38 = async card => (pick38[card.id] && card.options.some(o => o.id === pick38[card.id]) ? pick38[card.id] : W.autoChoice(card));
    const JOB38 = (track, sector, startYear) => ({ title: '职员', jobs: ['职员', '主管', '经理'], salary: 120000, sector: sector || 'corporate', stab: 0.8, level: 0, startYear: startYear == null ? 2029 : startYear, track });
    // 1. 该考哪个证
    const cf = id => (W.CERT_FOR(mk38({ job: JOB38(''), edu: { level: 'bachelor', tier: 'public', major: { id, name: id }, year: 4 } })) || {}).name;
    const certMap = [cf('law'), cf('econ'), cf('civil'), cf('cs'), cf('lang'), (W.CERT_FOR(mk38({ job: JOB38(''), edu: { level: 'highschool', tier: 'none', major: null, year: 0 } })) || {}).name];
    // 2. 超龄清退、考证、外派、远程、辞职下海、遴选、买保险：直接调 W.extraDecisions（卡片出现的概率先固定成一定出现）
    const ch0 = W.chance;
    const forceP = (...ps) => { W.chance = (L, q) => (ps.indexOf(q) >= 0 ? true : ch0(L, q)); };
    let certL, oldL, expatL, remoteL, govL, selL, insL, insNo;
    try {
      forceP(0.05, 0.14); pick38 = { cert: 'yes' };
      certL = mk38({}); await W.extraDecisions(certL, ask38, ctx38);
      W.chance = ch0; pick38 = {};
      oldL = mk38({ year: 2022, age: 61, edu: { level: 'highschool', tier: 'none', major: null, year: 0 }, job: JOB38('build') }); await W.extraDecisions(oldL, ask38, ctx38);
      forceP(0.02); pick38 = { expat: 'go' };
      expatL = mk38({ job: JOB38('rd', 'soe') }); await W.extraDecisions(expatL, ask38, ctx38);
      W.chance = ch0; forceP(0.06); pick38 = { remote: 'yes' };
      remoteL = mk38({ year: 2022, job: JOB38('tech', 'corporate', 2021) }); await W.extraDecisions(remoteL, ask38, ctx38);
      W.chance = ch0; forceP(0.01); pick38 = { leaveGov: 'go' };
      govL = mk38({ year: 2005, job: Object.assign(JOB38('public', 'public', 2001), { title: '科员', jobs: ['科员', '主任科员', '处长'], kind: 'civil' }) }); await W.extraDecisions(govL, ask38, ctx38);
      W.chance = ch0; forceP(0.03, 0.2); pick38 = { select: 'yes' };
      selL = mk38({ year: 2015, age: 30, job: Object.assign(JOB38('public', 'public', 2010), { title: '科员', jobs: ['科员', '主任科员', '处长'], kind: 'civil' }) }); await W.extraDecisions(selL, ask38, ctx38);
      W.chance = ch0; forceP(0.04); pick38 = { insure: 'yes' };
      insL = mk38({}); await W.extraDecisions(insL, ask38, ctx38);
      W.chance = ch0; pick38 = { insure: 'no' };
      insNo = mk38({}); await W.extraDecisions(insNo, ask38, ctx38);
    } finally { W.chance = ch0; pick38 = {}; }
    W.workEconomics(expatL, null); W.workEconomics(insL, null); W.workEconomics(insNo, null);
    check('  该考哪个证：学法的考法考、经济管理的考注会、土木的一级建造师、计算机的软考、别的本科考教资、高中毕业的不考 → ' + certMap.join('、') + '；法考考过了年收入 ' + certL.job.salary + ' 元（×1.25）；61 岁还在工地的男工人 2022 年被清退，转成了' + oldL.job.title + '（' + oldL.job.track + '）',
      certMap.join() === '法律职业资格证书,注册会计师,一级建造师,软考（中级）,教师资格证,' + (undefined || '') && certL.flags.cert === '法律职业资格证书' && certL.job.salary === 150000 && oldL.job.track === 'odd' && oldL.job.title === '保安' && /清退超龄/.test(oldL.log.map(x => x.text).join()), certMap.join('/'));
    check('  外派三年：年收入是工资的 1.6 倍（' + Math.round(expatL.money.income) + ' / 工资 ' + expatL.job.salary + '），人际降了（' + (expatL.log.some(x => /海外的项目/.test(x.text)) ? '纪事里有' : '纪事里没有') + '）；远程办公的人幸福涨、人际降（' + (remoteL.flags.remote ? '选了' : '没选') + '）；体制内辞职下海 → 自己做了生意（' + (govL.job.biz ? '是' : '否') + '）；遴选考上 → 升了一级、工资 ×1.25（' + selL.job.title + '，' + selL.job.salary + '）；买了重疾险的人一年的开销多 ' + Math.round(insL.flags.flow.out - insNo.flags.flow.out) + ' 元',
      near38(expatL.money.income / expatL.job.salary, 1.6, 0.001) && !!remoteL.flags.remote && !!govL.job.biz && !!govL.flags.govLeft && selL.job.level === 1 && selL.job.salary === 150000 && near38(insL.flags.flow.out - insNo.flags.flow.out, 6000, 5), JSON.stringify([expatL.money.income, expatL.job.salary, remoteL.flags.remote, !!govL.job.biz, selL.job.title, selL.job.salary, insL.flags.flow.out - insNo.flags.flow.out]));
    // 3. 教培行业
    const ed = W.TRACKS.find(t => t.id === 'edutrain'), edL = mk38({ year: 2021, job: JOB38('edutrain', 'corporate', 2019) });
    const edNow = W.eligibleTracks(mk38({ year: 2022 })).some(t => t.id === 'edutrain'), edThen = W.eligibleTracks(mk38({ year: 2015, edu: { level: 'bachelor', tier: 'public', major: { id: 'lang', name: '语言·文学类' }, year: 4 } })).some(t => t.id === 'edutrain');
    check('  培训机构：' + ed.from + '～' + ed.to + ' 年是能去的行当（2015 年能去：' + edThen + '；2022 年不能：' + edNow + '），2021 年被裁的风险是平时的 ' + W.layoffEraMult(edL, 'corporate') + ' 倍',
      ed.from === 2004 && ed.to === 2021 && edThen && !edNow && W.layoffEraMult(edL, 'corporate') === 6, '');
    // 4. 真的人生：虚拟货币（2013 年高考的）、银行理财（2012 年高考的）、第二套房（2012 年高考的）、长租公寓（2015 年高考的）、期房（今年高考的）
    const run38 = async (tag, force, year, n) => { const out = []; for (let i = 1; i <= n; i++) { const r = await live(tag + i, Object.assign({ early: 'none', army: 'no' }, force), { year, province: HEN38, trackId: 'physics', score: [665, 560, 450, 400][i % 4] }); out.push(r); } return out; };
    const has38 = (r, re) => r.L.log.some(x => re.test(x.text));
    const crypto = (await run38('cr38_', { crypto: 'buy', house: 'no', car: 'no' }, 2013, 320)).filter(r => r.seen.some(s => s.id === 'crypto'));
    const cryptoDone = crypto.filter(r => has38(r, /币价/));
    const wmCard0 = W.MISHAP.invest.wm.card; W.MISHAP.invest.wm.card = 0.5;
    const wm = (await run38('wm38_', { wm: 'put', house: 'no', car: 'no' }, 2005, 150)).filter(r => r.seen.some(s => s.id === 'wm'));
    W.MISHAP.invest.wm.card = wmCard0;
    const wmDone = wm.filter(r => has38(r, /银行理财/));
    const h2 = (await run38('h238_', { house2: 'buy', house: 'no', car: 'no' }, 2000, 200)).filter(r => r.seen.some(s => s.id === 'house2'));
    const h2Done = h2.filter(r => has38(r, /把那套投资房卖了/));
    const rs = (await run38('rs38_', { rentScam: 'pay', house: 'no', car: 'no' }, 2015, 200)).filter(r => r.seen.some(s => s.id === 'rentScam'));
    const rsDone = rs.filter(r => has38(r, /年付确实便宜|资金链断了/));
    const pre = (await run38('pr38_', { house: 'buy', early: 'none' }, 2026, 150)).filter(r => r.L.flags.presale);
    const preDone = pre.filter(r => has38(r, /停工了|延期交付了/));
    check('  虚拟货币问到 ' + crypto.length + ' 段，见分晓的 ' + cryptoDone.length + ' 段（2017 年前后进去的，币价翻了几倍或者亏掉大半）；银行理财问到 ' + wm.length + ' 段，见分晓的 ' + wmDone.length + ' 段；第二套房问到 ' + h2.length + ' 段，四年后卖掉的 ' + h2Done.length + ' 段；长租公寓问到 ' + rs.length + ' 段，有下文的 ' + rsDone.length + ' 段；今年高考的 150 段里买了期房、两年后延期或停工的 ' + pre.length + ' 段（有下文的 ' + preDone.length + ' 段，停工的三年后「保交楼」：' + pre.filter(r => r.L.flags.presaleStalled).length + ' / ' + pre.filter(r => r.L.flags.presaleDone).length + '）',
      crypto.length >= 2 && cryptoDone.length === crypto.length && wm.length >= 3 && wmDone.length === wm.length && h2.length >= 3 && h2Done.length === h2.length && rs.length >= 1 && rsDone.length === rs.length && pre.length >= 5 && preDone.length === pre.length && pre.filter(r => r.L.flags.presaleStalled).every(r => r.L.flags.presaleDone), [crypto.length, cryptoDone.length, wm.length, wmDone.length, h2.length, h2Done.length, rs.length, rsDone.length, pre.length, preDone.length].join('/'));
  }

  console.log('\n【39】家庭与健康的新事件：彩礼、孩子各年龄的开销、学区房、孩子的大事、父母失能、离婚的抚养费、配偶失业；慢性病、癌症、看牙、灾害、疫情');
  {
    const HEN39 = cfg.provinces.find(p => p.name === '河南'), ZJ39 = cfg.provinces.find(p => p.name === '浙江'), GD39 = cfg.provinces.find(p => p.name === '广东');
    const near39 = (a, b, tol) => Math.abs(a - b) <= (tol || 1);
    const mk39 = (over) => {
      const L = W.createLife('m39', cfg);
      Object.assign(L, { baseYear: 2026, year: 2036, age: 38, phase: 'work', cityTier: '二线', city: '郑州', workProv: '河南', st: { k: 60, h: 60, s: 60, he: 80 }, focus: 'balance',
        money: { savings: 300000, debt: 0, income: 0, house: null }, fund: { balance: 0, rate: 0 }, pen: { years: 10, sumIdx: 10, n: 10, account: 80000, res: 0 }, flags: {}, log: [], series: [],
        family: { partner: '某', married: true, marriedYear: 2030, children: 1, childBorn: [2032], kids: [{ name: '小孩', gender: 'f', born: 2032 }] },
        edu: { level: 'bachelor', tier: 'public', major: { id: 'cs', name: '计算机类' }, gradYear: 2030, year: 4 },
        job: { title: '职员', jobs: ['职员', '主管', '经理'], salary: 150000, sector: 'corporate', stab: 0.8, level: 0, startYear: 2030, track: 'office' } }, over || {});
      L.cand = Object.assign({}, L.cand, { prov: HEN39, urban: true, gender: 'm', q: 3, rates: {}, only: false });
      return L;
    };
    // 1. 彩礼、嫁妆；孩子各年龄的开销
    const Lzj = mk39({}), Lzr = mk39({}), Lgd = mk39({});
    Object.assign(Lzj.cand, { prov: ZJ39, urban: true }); Object.assign(Lzr.cand, { prov: ZJ39, urban: false }); Object.assign(Lgd.cand, { prov: GD39, urban: true });
    const sum39 = (() => { const L = mk39({}); let s = 0; for (let a = 0; a < 18; a++) { L.year = 2005 + a; s += W.childCost(L, a); } return s; })();
    const c0 = W.childCost(mk39({}), 0), c10 = W.childCost(mk39({}), 10), c10old = W.childCost(mk39({ year: 2015 }), 10), c22 = W.childCost(mk39({}), 17);
    check('  彩礼：浙江城里 ' + W.wan(W.bridePrice(Lzj)) + ' 元、浙江农村 ' + W.wan(W.bridePrice(Lzr)) + ' 元（高两成）、广东 ' + W.wan(W.bridePrice(Lgd)) + ' 元；一个孩子 0～17 岁合计 ' + W.wan(sum39) + ' 元（2005 年生的，按育娲人口研究的全国平均 53.8 万校准；2026 年以后生的少了课外班），0 岁 ' + W.wan(c0) + '（含分娩和月嫂）、10 岁 ' + W.wan(c10) + '（双减以后课外班 ' + (W.ASSUME.childCost.classAfter2020 / 10000) + ' 万）、2015 年的 10 岁 ' + W.wan(c10old) + '、高三 ' + W.wan(c22),
      W.bridePrice(Lzj) === 180000 && W.bridePrice(Lzr) === 216000 && W.bridePrice(Lgd) === 30000 && near39(sum39, 538000, 2000) && c0 > 60000 && c10 < c0 && c10old > c10 && c22 > c10, [W.bridePrice(Lzj), W.bridePrice(Lzr), W.bridePrice(Lgd), sum39, c0, c10, c10old, c22].join('/'));
    // 2. 父母失能的照护：请护工、住养老院的花销，独生子女一个人担；在家照顾的人收入打八折
    const Lc1 = mk39({ age: 60, flags: { care: 'nurse' } }), Lc2 = mk39({ age: 60, flags: { care: 'nurse' } }), Lc3 = mk39({ age: 60, cityTier: '一线', flags: { care: 'home-inst' } }), Lc4 = mk39({ age: 60, flags: { care: 'home' } }), Lc5 = mk39({ age: 60, flags: { care: 'nurse', lostFather: true, lostMother: true } });
    Lc2.cand.only = false; Lc1.cand.only = true; Lc3.cand.only = true;
    W.workEconomics(Lc4, null); W.workEconomics(Lc1, null);
    const Lc6 = mk39({ age: 60, flags: {} }); W.workEconomics(Lc6, null);
    check('  父母失能：请护工的独生子女一年 ' + W.careCost(Lc1) + ' 元，有兄弟姐妹的分摊 ' + W.careCost(Lc2) + ' 元；一线城市的养老院 ' + W.careCost(Lc3) + ' 元；在家照顾的不花钱，年收入是原来的 ' + Math.round(Lc4.money.income / Lc6.money.income * 100) / 100 + ' 倍（设 0.8）；父母都不在了就不用再花：' + W.careCost(Lc5) + ' 元',
      W.careCost(Lc1) === 36000 && W.careCost(Lc2) === 14400 && W.careCost(Lc3) === 90000 && W.careCost(Lc4) === 0 && near39(Lc4.money.income / Lc6.money.income, 0.8, 0.005) && W.careCost(Lc5) === 0, [W.careCost(Lc1), W.careCost(Lc2), W.careCost(Lc3), Lc4.money.income, Lc6.money.income].join('/'));
    // 3. 真的人生
    let care = 0, careDone = 0, support = 0, spouseLost = 0, kidCollege = 0, kidMarry = 0, schoolHouse = 0, htnYoung = 0, nYoung = 0, house3 = 0, htnOld = 0, nOld = 0, cancer = 0, covid = 0, tooth = 0;
    const run39 = async (tag, force, year, prov, n) => { const out = []; for (let i = 1; i <= n; i++) out.push(await live(tag + i, Object.assign({ early: 'none', army: 'no', care: i % 3 === 0 ? 'nurse' : i % 3 === 1 ? 'home' : 'home-inst' }, force), { year, province: prov, trackId: 'physics', score: [665, 560, 450, 400][i % 4], gender: i % 2 ? 'm' : 'f' })); return out; };
    for (const r of await run39('fm39_', {}, 2005, HEN39, 200)) {
      const L = r.L, txt = L.log.map(x => x.text).join('|'), seenIds = r.seen.map(s => s.id);
      if (seenIds.filter(x => x === 'house').length >= 3) house3++;
      if (seenIds.indexOf('care') >= 0) { care++; if (/住家护工|接到了身边|送进了养老院/.test(txt)) careDone++; }
      if (L.flags.support && /抚养费/.test(txt)) support++;
      if (/爱人失业了/.test(txt)) spouseLost++;
      if (/学费、生活费，一年三万/.test(txt)) kidCollege++;
      if (/结婚了。(首付|嫁妆)你出了一笔|结婚了。你在婚礼上喝多了/.test(txt)) kidMarry++;
      if (/带学区的贵两成/.test(txt)) schoolHouse++;
      if (/疫情来了/.test(txt)) covid++;
      if (/种了一颗|补了牙/.test(txt)) tooth++;
      if (/是癌症|一查是肺癌/.test(txt)) cancer++;
      if (L.flags.htn) { if (L.flags.htn <= 2035) { htnYoung++; } }
      // 60 岁那一年有没有高血压
      nYoung++; if (L.flags.htn && L.flags.htn <= 2005 + 42) htnOld++;
    }
    check('  2005 年高考的 200 段：问到父母走不动的 ' + care + ' 段（' + careDone + ' 段有下文）；离婚后有孩子的记着抚养费 ' + support + ' 段；爱人失过业的 ' + spouseLost + ' 段；孩子上大学（一年三万）' + kidCollege + ' 段、结婚 ' + kidMarry + ' 段；买学区房 ' + schoolHouse + ' 段（问到第三回的 ' + house3 + ' 段）；2020 年有疫情那一句的 ' + covid + ' 段（190 段以上）；看牙 ' + tooth + ' 段；得过癌症 ' + cancer + ' 段；60 岁以前查出高血压的 ' + (htnOld / nYoung * 100).toFixed(0) + '%（分年龄患病率推出来三成上下）',
      care >= 20 && careDone === care && support >= 1 && spouseLost >= 3 && kidCollege >= 10 && kidMarry >= 3 && covid >= 190 && tooth >= 20 && cancer >= 10 && cancer <= 60 && htnOld / nYoung > 0.22 && htnOld / nYoung < 0.5, [care, careDone, support, spouseLost, kidCollege, kidMarry, schoolHouse, covid, tooth, cancer, htnOld, nYoung].join('/'));
  }


  console.log('\n【40】这一生的账单对不对得上、成就和称号、关系网、平行时空');
  {
    const HEN40 = cfg.provinces.find(p => p.name === '河南');
    const run40 = async (tag, year, n) => { const out = []; for (let i = 1; i <= n; i++) out.push((await live(tag + i, { early: 'none' }, year ? { year } : {})).L.report); return out; };
    const reps40 = [].concat(await run40('lg40a_', 1983, 50), await run40('lg40b_', 1999, 50), await run40('lg40c_', 2012, 50), await run40('lg40d_', 0, 50));
    // 1. 账本：进账 − 扣掉的 − 花掉的 = 最后剩下的（存款 + 房子里自己的钱），每一段都对得上；没记全的零头很小
    let balBad = 0, badRow = 0;
    const resid40 = [];
    for (const r of reps40) {
      const b = W.ledgerRows(r);
      if (!b) { balBad++; continue; }
      const ded = b.deduct.reduce((a, x) => a + x[2], 0), eq = r.house ? Math.max(0, r.house.value - r.house.balance) : 0;
      if (b.ins.concat(b.deduct, b.rows).some(x => !(x[2] > 0) || typeof x[1] !== 'string' || !Number.isFinite(x[2]))) badRow++;
      if (Math.abs(b.inTotal - ded - b.outTotal - (r.savings + eq)) > 1 || Math.abs(b.left - (r.savings + eq)) > 1) balBad++;
      resid40.push(((b.ins.find(x => x[0] === 'resid') || [0, 0, 0])[2] + (b.rows.find(x => x[0] === 'resid') || [0, 0, 0])[2]) / Math.max(1, b.inTotal));
    }
    resid40.sort((a, b) => a - b);
    const p5040 = resid40[Math.floor(resid40.length * 0.5)], p9540 = resid40[Math.floor(resid40.length * 0.95)], max40 = resid40[resid40.length - 1];
    check('  ' + reps40.length + ' 段人生的账单（1977 年到今年高考的都有）：两边对不上的 ' + balBad + ' 段，有问题的行 ' + badRow + ' 行；没记全的零头占进账的比例：中位 ' + (p5040 * 100).toFixed(1) + '%、p95 ' + (p9540 * 100).toFixed(1) + '%、最大 ' + (max40 * 100).toFixed(1) + '%',
      reps40.length === 200 && balBad === 0 && badRow === 0 && p5040 < 0.06 && p9540 < 0.16 && max40 < 0.3, [balBad, badRow, p5040, p9540, max40].join(' '));
    // 一年的账：工资、税、社保、公积金、开销各记各的，合起来就是存款的变化；分类的开销加起来等于总开销
    const Lk = W.createLife('lg40k', cfg);
    Object.assign(Lk, { baseYear: 2010, year: 2020, age: 28, phase: 'work', cityTier: '二线', city: '郑州', workProv: '河南', st: { k: 60, h: 60, s: 60, he: 80 }, focus: 'balance',
      money: { savings: 200000, debt: 0, income: 0, house: null }, fund: { balance: 0, rate: 0 }, pen: { years: 5, sumIdx: 5, n: 5, account: 40000, res: 0 }, flags: {}, log: [], series: [],
      family: { partner: null, married: false, children: 0, childBorn: [], kids: [] },
      edu: { level: 'bachelor', tier: 'public', major: { id: 'cs', name: '计算机类' }, gradYear: 2016, year: 4 },
      job: { title: '职员', jobs: ['职员', '主管', '经理'], salary: 150000, sector: 'corporate', stab: 0.8, level: 0, startYear: 2016, track: 'office' } });
    Lk.cand = Object.assign({}, Lk.cand, { prov: HEN40, urban: true, gender: 'm', q: 3, rates: {}, only: false });
    const sv0 = Lk.money.savings;
    W.workEconomics(Lk, null);
    const g = Lk.ledger, items = g.living + g.mortgage + g.rent + g.kids + g.parents + g.car + g.insurance + g.support;
    const dSv = Lk.money.savings - sv0, expect = g.earn + g.spouse + g.otherIn - g.social - g.tax - g.fundSelf - g.out + g.interest;
    check('  一年的账（28 岁在郑州当职员，2020 年）：工资 ' + Math.round(g.earn / 100) / 10 + ' 千、社保 ' + Math.round(g.social / 100) / 10 + ' 千、税 ' + Math.round(g.tax / 100) / 10 + ' 千、公积金 ' + Math.round(g.fundSelf / 100) / 10 + ' 千、花掉 ' + Math.round(g.out / 100) / 10 + ' 千（吃穿用度 ' + Math.round(g.living / 100) / 10 + ' 千、房租 ' + Math.round(g.rent / 100) / 10 + ' 千）；分类加起来和总开销差 ' + Math.round(items - g.out) + '，存款的变化和账差 ' + Math.round(dSv - expect) + ' 元',
      Math.abs(items - g.out) <= 1 && Math.abs(dSv - expect) <= 1 && g.earn > 0 && g.living > 0 && g.rent > 0 && Math.abs(g.fundIn - g.fundSelf) < 1 && g.social > 0 && g.interest > 0, [items - g.out, dSv - expect].join(' '));
    // 2. 成就和称号：编号不重复；空报告也不抛错；条件各管各的
    const ids40 = W.ACHIEVEMENTS.map(a => a.id);
    let throw40 = 0;
    for (const a of W.ACHIEVEMENTS) { try { a.test({}); } catch (e) { throw40++; } }
    let ttl40 = null; try { ttl40 = W.lifeTitle({}); } catch (e) { ttl40 = null; }
    const mkR = over => Object.assign({ prov: '湖南', tags: [], log: [], series: [], mishaps: [], children: 0, workYears: 0, jobChanges: 0, savings: 0, netWorth: 0 }, over);
    const got40 = r => W.achievementList(r).map(a => a.id).join(',');
    const row = (city, prov, n, ph) => Array.from({ length: n }, () => ({ phase: ph || 'work', city, cityProv: prov }));
    const rA = got40(mkR({ sector: 'public', workYears: 30, pensionYears: 43, tags: ['退伍', '戒过烟'], savings: 2500000, children: 3, levelName: '博士', jobChanges: 5, elastic: -1, divorced: true,
      log: [{ text: '你开始自己买烟。' }], series: row('北京', '北京', 12).concat(row('长沙', '湖南', 20)) }));
    const rB = got40(mkR({ series: row('武汉', '湖北', 4, 'bachelor').concat(row('长沙', '湖南', 30)), workYears: 30 }));
    const tA = W.lifeTitle(mkR({ levelName: '博士' })).name, tB = W.lifeTitle(mkR({ jobTitle: '会计', workYears: 30, city: '株洲' })), tC = W.lifeTitle(mkR({ tags: ['下过海', '闯过海南'], log: [{ text: '你渡过琼州海峡。' }] })).name;
    const tD = W.lifeTitle(mkR({ log: [{ text: '你开始投简历。' }, { text: '你开始投简历。' }], jobTitle: '会计', workYears: 30 })).name;
    check('  ' + W.ACHIEVEMENTS.length + ' 个成就，编号重复的 ' + (ids40.length - new Set(ids40).size) + ' 个；拿空报告去算，抛错的 ' + throw40 + ' 个；什么都没有的报告只解锁「' + got40(mkR({})) + '」；' +
      '在机关干满 30 年、退伍、戒过烟、存款 250 万、三个孩子、博士、换过 5 回工作、提前退休、离过婚、在北京干过 12 年后回了湖南 →「' + rA + '」；' +
      '只在湖北读过书、回湖南干了 30 年 →「' + rB + '」（不算闯过，也不算回到起点）；称号：博士「' + tA + '」、白纸「' + tB.name + '／' + tB.why + '」、闯过海南「' + tC + '」、被裁过两回的会计「' + tD + '」',
      new Set(ids40).size === ids40.length && throw40 === 0 && !!ttl40 && got40(mkR({})) === 'nodebt,broke' &&
      ['ironbowl', 'veteran', 'quitsmoke', 'm2', 'manykids', 'phd', 'hopper', 'early', 'divorce', 'all40', 'bp', 'boomerang'].every(x => rA.split(',').indexOf(x) >= 0) && rA.indexOf('smoketill') < 0 && rA.indexOf('dink') < 0 &&
      rB.split(',').indexOf('hometown') >= 0 && rB.indexOf('boomerang') < 0 && tA === '读书人' && tB.name === '普通人' && tB.why === '在株洲做30 年会计，到了年纪退休' && tC === '闯海人' && tD === '被裁过的人',
      [rA, rB, tA, tB.why, tC, tD].join(' | '));
    const known40 = ['ironbowl', 'ironbowl', 'not-an-achievement', null];
    const merge40 = W.mergeAchievementIds(known40, ['wave1', 'ironbowl', 'wave1', 'bad-id']);
    const reopen40 = W.mergeAchievementIds(merge40.ids, ['wave2']);
    const broken40 = W.mergeAchievementIds(null, 'wave1');
    check('  本机成就收藏：合并后是「' + merge40.ids.join(',') + '」，只把「' + merge40.added.join(',') + '」算作新解锁；下一段再加入「' + reopen40.added.join(',') + '」后仍保留「' + reopen40.ids.join(',') + '」；重复编号、未知编号和坏存档不报错、不改动原记录',
      merge40.ids.join(',') === 'ironbowl,wave1' && merge40.added.join(',') === 'wave1' && reopen40.ids.join(',') === 'ironbowl,wave1,wave2' && reopen40.added.join(',') === 'wave2' &&
      broken40.ids.length === 0 && broken40.added.length === 0 && known40.join(',') === 'ironbowl,ironbowl,not-an-achievement,', merge40.ids.join(' '));
    // 真的人生里：每段解锁几个、有多少种解锁得到、称号的分布
    const achN = [], achSet = {}, titleSet = {};
    for (const r of reps40) { const a = W.achievementList(r); achN.push(a.length); for (const x of a) achSet[x.id] = 1; const t = W.lifeTitle(r).name; titleSet[t] = (titleSet[t] || 0) + 1; }
    const mean40 = achN.reduce((a, b) => a + b, 0) / achN.length, topTitle = Object.keys(titleSet).sort((a, b) => titleSet[b] - titleSet[a])[0];
    const topAch = W.ACHIEVEMENTS.map(a => [a.name, reps40.filter(r => W.achievementList(r).some(x => x.id === a.id)).length / reps40.length]).sort((a, b) => b[1] - a[1]);
    check('  ' + reps40.length + ' 段里：每段解锁 ' + Math.min.apply(null, achN) + '～' + Math.max.apply(null, achN) + ' 个（平均 ' + mean40.toFixed(1) + '），一共解锁到 ' + Object.keys(achSet).length + ' 种；最多的称号「' + topTitle + '」' + ((titleSet[topTitle] || 0) / reps40.length * 100).toFixed(0) + '%，共 ' + Object.keys(titleSet).length + ' 种称号；最常见的三个成就：' + topAch.slice(0, 3).map(x => x[0] + ' ' + (x[1] * 100).toFixed(0) + '%').join('、'),
      mean40 >= 2 && mean40 <= 12 && Object.keys(achSet).length >= 25 && topAch[0][1] < 0.75 && topAch[1][1] < 0.75 && topAch[2][1] < 0.7 && (titleSet['回了老家的人'] || 0) / reps40.length < 0.2 && (titleSet['普通人'] || 0) / reps40.length > 0.25,
      [mean40, Object.keys(achSet).length, topTitle, topAch.slice(0, 3).map(x => x[1]).join(' ')].join(' | '));
    // 3. 关系网：家人在里圈，同学、同分的人、同省同分的人在外圈；点一个人有近况
    const Ln = W.createLife('net40', cfg);
    Object.assign(Ln, { baseYear: 2005, year: 2040, age: 33, phase: 'work', city: '长沙', cityTier: '二线', workProv: '湖南', flags: {},
      family: { partner: '王芳', married: true, marriedYear: 2036, spouse: null, children: 2, childBorn: [2030, 2033], kids: [{ name: '李小明', gender: 'm', born: 2030, college: true }, { name: '李小红', gender: 'f', born: 2033 }] } });
    const mkPl = (name, prov, city, income, title) => ({ cand: { name, prov: { name: prov }, track: { name: '物理类' }, score: 600 }, flags: {}, edu: { school: { name: '某大学' }, major: { name: '计算机' } },
      series: [{ age: 25, income: 0, city: '北京', cityProv: '北京', phase: 'master' }, { age: 33, income, city, cityProv: prov, phase: 'work', title }], report: { retireAge: 60, jobTitle: title } });
    const Sn = { classmates: [mkPl('赵一', '湖北', '武汉', 120000, '工程师')], peers: [mkPl('钱二', '四川', '成都', 90000, '教师'), mkPl('孙三', '广东', '深圳', 200000, '产品经理')], same: [mkPl('李四', '湖南', '长沙', 80000, '会计')] };
    const nodes = W.networkNodes(Ln, Sn), htmlN = W.networkHtml(Ln, Object.assign({}, Sn, { netSel: 5 }));
    const names = nodes.map(n => n.name), cnt = (htmlN.match(/data-n="/g) || []).length;
    const famN = nodes.filter(n => n.k === 'f'), restN = nodes.filter(n => n.k !== 'f');
    const pills = (htmlN.match(/<button type="button" class="netnode [a-z]/g) || []).length, onN = (htmlN.match(/class="netnode [a-z] on"/g) || []).length;
    const groups = (htmlN.match(/<div class="netgroup"><b><i class="l[a-z]"><\/i>(高中同学|同分的人|同省同分)<\/b>/g) || []).map(x => x.replace(/.*<\/i>/, '').replace(/<\/b>/, ''));
    const leftN = (htmlN.match(/netfam-side l">(.*?)<\/div><div class="netme">/) || ['', ''])[1].split('</button>').length - 1, rightN = (htmlN.match(/netfam-side r">(.*?)<\/div><\/div><div class="netstem">/) || ['', ''])[1].split('</button>').length - 1;
    const detailOf = sel => { const h = W.networkHtml(Ln, Object.assign({}, Sn, { netSel: sel })); return (h.match(/<p class="netdetail">([\s\S]*?)<\/p>/) || ['', ''])[1].replace(/<[^>]+>/g, ' '); };
    const d5 = detailOf(5), dNone = detailOf(null), dOut = detailOf(99);
    const deadN = W.networkNodes(Object.assign({}, Ln, { flags: { lostFather: true } }), Sn).map(n => n.rel);
    check('  关系网：' + nodes.length + ' 个人（家人 ' + famN.length + '：' + names.slice(0, famN.length).join('、') + '；外圈 ' + restN.length + '，按收入排是 ' + restN.map(n => n.name).join('、') + '），' + groups.length + ' 格（' + groups.join('、') + '），' + pills + ' 个可以点的名字，父母在左 ' + leftN + ' 个、爱人和孩子在右 ' + rightN + ' 个；点「' + d5.slice(0, 30).trim() + '」；没人被点中时写「' + dNone.trim() + '」，点了没有的序号也不出近况：' + (dOut === '') + '；父亲走了以后家人剩：' + deadN.join('、'),
      nodes.length === 9 && famN.length === 5 && names.indexOf('李小明') >= 0 && names.indexOf('王芳') >= 0 && nodes.find(n => n.name === '李小明').line === '上小学' && restN[0].name === '孙三' &&
      groups.join(',') === '高中同学,同分的人,同省同分' && pills === 9 && onN === 1 && leftN === 2 && rightN === 3 && /^\s*孙三\s+· 同分的人/.test(d5) && d5.indexOf('产品经理') >= 0 && d5.indexOf('深圳') >= 0 &&
      /点一个人/.test(W.networkHtml(Ln, {})) && dOut === '' && deadN.indexOf('父亲') < 0 && deadN.indexOf('母亲') >= 0 && /还在算他们的人生/.test(W.networkHtml(Ln, {})) && !/NaN|undefined/.test(htmlN),
      [nodes.length, famN.length, restN.map(n => n.name).join(' '), groups.join(' '), pills, onN, leftN, rightN, deadN.join(' ')].join(' | '));
    // 4. 平行时空：照着一段走完的人生重走，卡片一张不差；改选一张，前面的选择不变、后面的还按原来的走；改不成的不硬改
    const optsF = { year: 2008, province: HEN40, trackId: 'physics', score: 592, gender: 'm' };
    const Jf = W.newJournal(W.createLife('fork40', cfg), { year: 2008, mode: 'custom', custom: { prov: '河南', track: 'physics', score: 592, gender: 'm' }, talent: null });
    const Bf = W.createLife('fork40', cfg);
    const uif = { opts: () => optsF, ask: async card => W.autoChoice(card), waitYear: async () => {}, waitFor: async () => {}, setNote: () => {}, note: () => '', classmates: () => [], peersLine: () => '', save: () => {}, onHandover: () => {}, stage: () => {}, refresh: () => {}, view: () => {} };
    await W.runLife(Bf, W.makeLifeCtx(Bf, Jf, false, uif));
    const rpf = { seed: Bf.seed, year: Jf.year, mode: Jf.mode, custom: Jf.custom, talent: Jf.talent, choices: Jf.choices.map(c => ({ id: c.id, c: c.c, n: c.n, y: c.y })), ev: Jf.ev.slice(0) };
    const Rf = await W.replayLife(rpf, cfg, optsF);
    const sameCards = Rf && Rf.cards.length === rpf.choices.length && Rf.cards.every((c, i) => c.id === rpf.choices[i].id && c.chosen === rpf.choices[i].c && c.title === Jf.choices[i].t && c.year === Jf.choices[i].y && c.age === Jf.choices[i].a && c.options.length >= 1);
    const sameR = Rf && Rf.L.report && Rf.L.report.summary === Bf.report.summary && Rf.L.report.pension.monthly === Bf.report.pension.monthly;
    const forks = [];
    for (let i = 0; Rf && i < Rf.cards.length; i++) { const c = Rf.cards[i]; if (c.age >= 22 && c.age <= 45 && c.options.length > 1 && c.options.some(o => o.id !== c.chosen)) forks.push(i); }
    const nF = forks.length ? forks[forks.length - 1] : -1, cF = nF >= 0 ? Rf.cards[nF].options.find(o => o.id !== Rf.cards[nF].chosen).id : null;
    const Ff = nF >= 0 ? await W.replayLife(rpf, cfg, optsF, { n: nF, c: cF }) : null;
    const headSame = !!(Ff && Ff.cards.slice(0, nF).every((c, i) => c.id === Rf.cards[i].id && c.chosen === Rf.cards[i].chosen));
    let reused = 0, auto = 0;
    if (Ff) for (let j = nF + 1; j < Ff.cards.length; j++) { const c = Ff.cards[j], o = rpf.choices.find((e, i) => i > nF && e.id === c.id && e.y === c.year); if (o && o.c === c.chosen) reused++; else auto++; }
    const badF = await W.replayLife(rpf, cfg, optsF, { n: nF, c: 'no-such-option' }), farF = await W.replayLife(Object.assign({}, rpf, { choices: rpf.choices.slice(0, 3) }), cfg, optsF, { n: 50, c: cF });
    check('  照着 2008 年河南 592 分的这一段重走：' + (Rf ? Rf.cards.length + ' 张卡片' : '没走完') + '（原来 ' + rpf.choices.length + ' 张），' + (sameCards ? '标题、年份、岁数、选项、选了哪一项都一样' : '对不上') + '，' + (sameR ? '概述和养老金也一样' : '报告对不上') + '；' +
      (Ff ? '把第 ' + (nF + 1) + ' 张「' + Ff.cards[nF].title + '」（' + Ff.cards[nF].age + ' 岁）从「' + Ff.cards[nF].options.find(o => o.id === Rf.cards[nF].chosen).label + '」改成「' + Ff.cards[nF].options.find(o => o.id === cF).label + '」：改成了 ' + Ff.forked + '，前面 ' + nF + ' 张的选择' + (headSame ? '不变' : '变了') + '，同一个人（' + Ff.L.report.name + '／' + Ff.L.report.prov + '／' + Ff.L.report.score + ' 分），后面 ' + (Ff.cards.length - nF - 1) + ' 张里 ' + reused + ' 张还按原来的选法、' + auto + ' 张按大多数人的选法；换完是「' + Ff.L.report.school + '／' + Ff.L.report.jobTitle + '」（原来是「' + Bf.report.school + '／' + Bf.report.jobTitle + '」）' : '没有可以改的卡片') +
      '；改成没有的选项 → ' + (badF === null ? '不硬改，返回空' : '返回了东西') + '；要改的那一张不在记录里 → ' + (farF && !farF.forked ? '不算平行时空' : '算成了平行时空'),
      !!Rf && sameCards && sameR && Rf.mismatch === 0 && !Rf.forked && !!Ff && Ff.forked === true && Ff.cards[nF].chosen === cF && headSame && Ff.mismatch === 0 && Ff.L.report.name === Bf.report.name && Ff.L.report.prov === Bf.report.prov && Ff.L.report.score === Bf.report.score &&
      badF === null && !!farF && !farF.forked, [Rf && Rf.cards.length, rpf.choices.length, nF, reused, auto, badF === null].join(' | '));
    // 5. 同班同学的消息：挑谁、挑哪一句不搅动本人这段人生的随机数；同学的人生算没算出来，本人的路都一样；接着走的时候重放对得上
    const optsC = { year: 2026, province: HEN40, trackId: 'physics', score: 560, gender: 'f' };
    const autoC = o => ({ opts: o, ask: async card => W.autoChoice(card), waitYear: async () => {}, waitFor: async () => {}, view() {}, stage() {}, refresh() {} });
    const cls = [];
    for (let i = 0; i < 6; i++) { const pl = W.createLife('cls40:cls' + i, cfg); const score = Math.round(560 + W.normal(pl) * 55); await W.runLife(pl, autoC({ province: HEN40, score, year: 2026 })); cls.push(pl); }
    const runC = async (seed, clsFn, over) => {
      reseed(seed);
      const L = W.createLife('cls40', cfg);
      const ctx = Object.assign({ opts: () => optsC, ui: true, ask: async card => W.autoChoice(card), waitYear: async () => {}, waitFor: async () => {}, view() {}, stage() {}, refresh() {}, note: () => '', peersLine: () => '', classmates: () => clsFn(L) }, over || {});
      try { await W.runLife(L, ctx); } catch (e) { if (!e || !e.quit) throw e; }
      return L;
    };
    const news = L => L.log.filter(x => /同学群里|同学来信说/.test(x.text)).length;
    const LA = await runC(4040, () => cls), LB = await runC(4040, () => []), LC = await runC(4040, L => L.age >= 23 ? cls : []);
    const LA2 = await runC(4040, () => cls);
    const sameC = (a, b) => a.report.pension.monthly === b.report.pension.monthly && a.report.netWorth === b.report.netWorth && a.report.summary === b.report.summary;
    check('  同班同学的人生：从头就在、一直没有、23 岁起才有，本人这三段的人生一模一样（养老金 ' + LA.report.pension.monthly + '、净资产 ' + LA.report.netWorth + '、纪事 ' + LA.log.length + ' 条）；纪事里同学的消息 ' + news(LA) + ' / ' + news(LB) + ' / ' + news(LC) + ' 条',
      sameC(LA, LB) && sameC(LA, LC) && news(LA) >= news(LC) && news(LC) >= news(LB) && cls.length === 6 && LA.log.length === LA2.log.length && LA.log.length - LB.log.length === news(LA) - news(LB) && W.lifeFingerprint(LA) === W.lifeFingerprint(LA2), [news(LA), news(LB), news(LC), LA.log.length, LA2.log.length, LB.log.length, LC.log.length].join(' '));
    // 玩到第 30 格关掉页面，回来接着走：先算好同学的人生，再重放到第 30 格，这一格开头的指纹要和离开时一样
    const Jc = W.newJournal(W.createLife('cls40', cfg), { year: 2026, mode: 'custom', custom: { prov: '河南', track: 'physics', score: 560, gender: 'f' }, talent: null });
    let waitsC = 0, quit = null;
    const uiC = { opts: () => optsC, ask: async card => W.autoChoice(card), waitYear: async () => { if (++waitsC === 30) { quit = { log: Bc.log.length, fp: W.lifeFingerprint(Bc) }; const e = new Error('quit'); e.quit = true; throw e; } }, waitFor: async () => {}, setNote: () => {}, note: () => '', classmates: () => Bc.age >= 23 ? cls : [], peersLine: () => '', save: () => {}, onHandover: () => {}, stage() {}, refresh() {}, view() {} };
    const Bc = W.createLife('cls40', cfg);
    reseed(4041);
    try { await W.runLife(Bc, W.makeLifeCtx(Bc, Jc, false, uiC)); } catch (e) { if (!e || !e.quit) throw e; }
    const Jr = JSON.parse(JSON.stringify(Jc)), B2 = W.createLife('cls40', cfg);
    let hand = null;
    const uiR = Object.assign({}, uiC, { classmates: () => cls, waitYear: async () => { if (!hand) hand = { log: B2.log.length, fp: W.lifeFingerprint(B2), age: B2.age }; } });
    reseed(4042);
    await W.runLife(B2, W.makeLifeCtx(B2, Jr, true, uiR));
    check('  玩到第 30 格（' + (quit && Bc.log[quit.log - 1] ? Bc.log[quit.log - 1].age : '?') + ' 岁）关掉，回来接着走：重放到这一格时纪事 ' + (hand && hand.log) + ' 条（离开时 ' + (quit && quit.log) + '）、指纹' + (hand && quit && hand.fp === quit.fp ? '一样' : '不一样') + '，没有对不上' + (Jr.broken ? '：「' + Jr.broken + '」' : '') + '；接上以后走到退休（' + (B2.report ? B2.report.retireAge + ' 岁退休）' : '没有报告）'),
      !!quit && !!hand && !Jr.broken && hand.log === quit.log && hand.fp === quit.fp && !!B2.report, JSON.stringify([quit && quit.log, hand && hand.log, quit && quit.fp, hand && hand.fp, Jr.broken || '']));
  }

  console.log('\n【41】毕业择业：去向 → 城市群 → 多产业 → 岗位 → 录用概率与兜底');
  {
    const prov41 = cfg.provinces.find(p => p.name === '河南') || cfg.provinces[0];
    const mk41 = year => Object.assign(W.createLife('market41' + year, cfg), {
      baseYear: 2026, year, age: 22, phase: 'work', cityTier: '二线', city: '郑州', workProv: prov41.name,
      cand: { prov: prov41, urban: true, only: false, q: 3, rates: {} },
      st: { k: 72, h: 65, s: 62, he: 80 }, flags: {}, money: { savings: 0, income: 0, debt: 0 }, family: {}, log: [],
      edu: { level: 'bachelor', tier: 'public', year: 4, school: { name: '测试大学', rk: 50 }, major: { id: 'cs', name: '计算机类' } }
    });
    const ctx41 = ask => ({ opts: {}, ask, waitYear: async () => {}, waitFor: async () => {}, view() {}, stage() {}, refresh() {} });
    const origChance = W.chance;
    try {
      W.chance = () => true;
      const L = mk41(2026), cards = [];
      await W.offerCareer(L, ctx41(async card => {
        cards.push(card);
        if (card.id === 'jobCluster') return card.options.find(o => o.label === '长三角').id;
        if (card.id === 'jobIndustry') return card.options.find(o => /数字经济/.test(o.label)).id;
        if (card.id === 'jobRole') return card.options.find(o => o.label === '软件开发工程师').id;
        if (card.id === 'careerStart') return 'accept';
        return W.autoChoice(card);
      }));
      const role = cards.find(c => c.id === 'jobRole');
      check('  2026 年计算机本科：先定去向，再选长三角、数字经济、软件开发工程师', L.job && L.job.clusterId === 'yangtze' && L.job.industryId === 'digital' && L.job.title === '软件开发工程师' && L.job.jobMatch === true && cards.map(c => c.id).join(',') === 'careerStart,jobCluster,jobIndustry,jobRole', [L.job && L.job.cluster, L.job && L.job.industry, L.job && L.job.title].join(' / '));
      const industryCard = cards.find(c => c.id === 'jobIndustry');
      const cluster41 = L.cfg.cityClusters.find(c => c.id === 'yangtze');
      check('  城市群列出全部可入行产业，优势产业有标记且不排斥其他产业', !!industryCard && industryCard.options.length > 3 && industryCard.options.filter(o => /当地优势产业/.test(o.hint)).length === 3 && industryCard.options.some(o => /其他产业/.test(o.hint)), industryCard && industryCard.options.map(o => o.label + ' / ' + o.hint).join(' | '));
      const digital41 = cluster41.industries.find(i => i.id === 'digital');
      check('  同岗位优势产业录用机会高于非优势产业', W.jobChance(L, cluster41, Object.assign({}, digital41, { advantage: true }), digital41.jobs[0]) > W.jobChance(L, cluster41, Object.assign({}, digital41, { advantage: false }), digital41.jobs[0]));
      const direct = cards.find(c => c.id === 'careerStart');
      check('  毕业去向提供正式入职、实习、间隔年和自由职业四条路，权重合计为 1', !!direct && direct.options.length === 4 && direct.options.reduce((s, o) => s + direct.w[o.id], 0).toFixed(6) === '1.000000' && direct.options.every(o => direct.w[o.id] > 0), direct && direct.options.map(o => o.label).join(' / '));
      check('  岗位概率由公开函数计算，相关专业机会高于完全不对口', W.jobChance(L, L.cfg.cityClusters.find(c => c.id === 'yangtze'), L.cfg.cityClusters.find(c => c.id === 'yangtze').industries.find(i => i.id === 'digital'), { title: '软件开发工程师', track: 'tech' }) > W.jobChance(L, L.cfg.cityClusters.find(c => c.id === 'yangtze'), L.cfg.cityClusters.find(c => c.id === 'yangtze').industries.find(i => i.id === 'finance'), { title: '法务专员', track: 'law' }));
      check('  岗位卡显示薪资区间、录用概率和专业相关性，工资为 2026 年税前年包口径', !!role && role.options.every(o => /税前约/.test(o.hint) && /录用机会约/.test(o.hint)) && /专业相关/.test(role.options.find(o => o.label === '软件开发工程师').hint) && L.job.marketSalary > 0 && L.job.monthly * 12 === L.job.salary, role && role.options.map(o => o.hint).join(' | '));

      for (const pair of [['intern', '先实习一年'], ['gap', '间隔一年'], ['self', '自由职业']]) {
        const D = mk41(2026), path = [];
        await W.offerCareer(D, ctx41(async card => {
          path.push(card.id);
          if (card.id === 'careerStart') return pair[0];
          return card.options[0].id;
        }));
        check('  选择' + pair[1] + '后进入对应状态，并在次年重新取得择业机会', D.flags.careerWaitUntil === 2027 && (pair[0] === 'gap' ? !D.job : !!D.job) && path.indexOf('careerStart') >= 0 && (pair[0] !== 'self' || D.job.salary === 96000), D.job ? D.job.title + ' / 年 ' + D.job.salary : '无工作');
        if (pair[0] === 'self') check('  自由职业不挑城市群、产业或岗位，直接留在当前城市开始', path.join(',') === 'careerStart' && D.job.sector === 'flex' && D.city === '郑州', path.join(',') + ' / ' + D.city);
      }

      for (const changes of [0, 1, 2]) {
        const R = mk41(2026), again = [];
        R.job = { title: '旧工作', jobs: ['旧工作'], salary: 100000, sector: 'corporate', clusterId: 'yangtze', cluster: '长三角' };
        R.flags.jobChanges = changes;
        await W.offerCareer(R, ctx41(async card => {
          again.push(card);
          if (card.id === 'careerStart') return 'accept';
          if (card.id === 'jobCluster') return card.options.find(o => o.id === 'c0').id;
          return W.autoChoice(card);
        }));
        check('  已换 ' + changes + ' 次工作后重新择业：' + (changes >= 2 ? '先问是否换城市群' : '不重复问城市群'), (again.some(c => c.id === 'jobCluster')) === (changes >= 2) && R.job.clusterId === 'yangtze', again.map(c => c.id).join(','));
      }

      W.chance = () => false;
      const M = mk41(2026), missed = [];
      await W.offerCareer(M, ctx41(async card => {
        missed.push(card);
        if (card.id === 'jobMiss') return card.options.find(o => o.id === 'another').id;
        return W.autoChoice(card);
      }));
      check('  两次都没录上：会先让玩家去另一个城市群，最后进入通用岗位兜底', missed.filter(c => c.id === 'jobMiss').length === 2 && missed.filter(c => c.id === 'jobCluster').length === 2 && M.job.title === '门店运营专员' && M.job.jobMatch === false && !!M.job.clusterId, M.job.title + ' / ' + M.job.cluster);

      const H = mk41(2010);
      await W.offerCareer(H, ctx41(async card => card.options[0].id));
      check('  2012 年以前仍走原来的第一份工作流程，不出现现代城市群卡片', H.job && !H.job.clusterId, H.job && H.job.title);
    } finally { W.chance = origChance; }
  }

  console.log('\n【42】分阶段人生抉择：大学、职场、家庭、财务、健康与退休');
  {
    const newIds = ['minor', 'exchange', 'internalMove', 'relocate', 'overtime', 'parentingSplit', 'schoolChoice', 'emergencyFund', 'prepayMortgage', 'chronicPlan', 'parentsNear', 'retireWork'];
    const base = tag => {
      const L = W.createLife(tag, cfg);
      L.flags.expandedLife = true; L.baseYear = 2026; L.year = 2027; L.age = 30;
      L.cand = { prov: { name: '河南' }, urban: true, gender: 'm', q: 3 };
      L.job = { title: '专员', jobs: ['专员', '主管', '经理'], salary: 120000, base: 120000, monthly: 10000, sector: 'corporate', stab: 0.7, level: 0, startYear: 2025, track: 'sales' };
      L.cityTier = '二线'; L.city = '郑州'; L.workProv = '河南';
      return L;
    };
    const school = base('school42'); school.edu.year = 2; school.age = 20;
    let schoolCard = null;
    await W.expandedSchoolChoices(school, { ask: async c => { schoolCard = c; return 'double'; } });
    check('  大二可以选双学位、辅修或只读本专业', schoolCard && schoolCard.id === 'minor' && schoolCard.options.length === 3 && school.flags.minor === 'double' && school.st.k === 63, schoolCard && schoolCard.title);
    const exchange = base('exchange42'); exchange.edu.year = 3; exchange.age = 21;
    let exchangeCard = null;
    await W.expandedSchoolChoices(exchange, { ask: async c => { exchangeCard = c; return 'online'; } });
    check('  大三可以选外地交流、线上课程或留校', exchangeCard && exchangeCard.id === 'exchange' && exchange.flags.exchange === 'online', exchangeCard && exchangeCard.title);

    const cases = [
      ['internalMove', L => { L.age = 28; }, 'move', L => L.job.salary > 120000],
      ['relocate', L => { L.age = 30; L.flags.internalMoveAsked = true; }, 'move', L => L.cityTier === '新一线' && L.workProv],
      ['overtime', L => { L.age = 31; L.flags.internalMoveAsked = true; L.flags.relocateAsked = true; }, 'talk', L => L.st.he > 80],
      ['parentingSplit', L => { L.family.married = true; L.family.childBorn = [L.year - 2]; }, 'grand', L => L.st.s > 60],
      ['schoolChoice', L => { L.family.childBorn = [L.year - 6]; L.family.kids = [{ born: L.year - 6, name: '小安' }]; }, 'near', L => L.family.kids[0].school === 'near'],
      ['emergencyFund', L => { L.age = 35; L.money.savings = 200000; L.flags.internalMoveAsked = true; L.flags.relocateAsked = true; L.flags.overtimeAsked = true; }, 'reserve', L => L.flags.emergencyFund > 0],
      ['prepayMortgage', L => { L.age = 45; L.money.savings = 500000; L.money.house = { balance: 200000, pay: 5000, rate: 0.04 }; }, 'prepay', L => L.money.house.balance < 200000],
      ['chronicPlan', L => { L.age = 50; L.st.he = 50; }, 'life', L => L.st.he > 50],
      ['parentsNear', L => { L.age = 55; L.flags.careAsked = true; L.flags.care = 'nurse'; }, 'visit', L => L.st.s > 60]
    ];
    for (const [id, setup, pick, ok] of cases) {
      const L = base(id + '42'); setup(L); let card = null;
      const asked = await W.expandedWorkChoices(L, async c => { card = c; L.flags.askedYear = L.year; return pick; }, {});
      check('  ' + id + ' 在对应阶段出现并改变后续状态', asked && card && card.id === id && ok(L) && !!W.DECISIONS[id], card && card.title);
    }
    const old = base('old42'); old.flags.expandedLife = false; old.age = 30;
    let oldAsked = false;
    const oldRan = await W.expandedWorkChoices(old, async () => { oldAsked = true; return 'stay'; }, {});
    check('  旧存档没有扩展标记时跳过新卡片，重放不中断', !oldRan && !oldAsked);

    const HEN42 = cfg.provinces.find(p => p.name === '河南');
    const full = await live('expand42', { army: 'no', early: 'none', graduate: 'job' }, { year: 2026, province: HEN42, trackId: 'physics', score: 610, expandedLife: true });
    const ids = full.seen.map(s => s.id);
    check('  完整人生能依次走过大学、毕业、职场与退休扩展卡', ids.includes('minor') && ids.includes('exchange') && ids.includes('careerStart') && ids.includes('retireWork') && ['internalMove', 'relocate', 'overtime'].some(id => ids.includes(id)), ids.filter(id => newIds.includes(id)).join(','));
    check('  所有扩展卡都有自动策略且只选可用项', newIds.every(id => W.DECISIONS[id]) && newIds.every(id => {
      const card = { id, options: [{ id: 'a', label: '甲' }, { id: 'b', label: '乙', disabled: true }] };
      return W.autoChoice(card) === 'a';
    }));
  }

  console.log('\n【43】人生轨迹事件：教育、职业、迁移、家庭、法律与晚年');
  {
    const HEN43 = cfg.provinces.find(p => p.name === '河南');
    const trajBase = tag => {
      const L = W.createLife(tag, cfg);
      L.flags.trajectoryLife = true; L.baseYear = 2026; L.year = 2030; L.age = 35; L.phase = 'work';
      L.cand = { prov: HEN43, urban: true, gender: 'm', q: 3 };
      L.st = { k: 75, h: 70, s: 65, he: 80 };
      L.money = { savings: 500000, debt: 0, income: 0, house: { balance: 100000, pay: 5000, rate: 0.04, value: 500000, base: 500000, year: 2028 } };
      L.family = { partner: '小安', married: true, marriedYear: 2028, childBorn: [2018], children: 1, kids: [{ name: '小安', born: 2018 }] };
      L.job = { title: '经理', jobs: ['专员', '主管', '经理'], salary: 240000, base: 240000, monthly: 20000, sector: 'corporate', stab: 0.7, level: 2, startYear: 2025, track: 'sales' };
      L.cityTier = '二线'; L.city = '郑州'; L.workProv = '河南'; L.log = [];
      return L;
    };
    const school = trajBase('trajSchool43'); school.phase = 'bachelor'; school.edu.year = 3; school.age = 21; school.year = 2010; school.flags.lab = true;
    const schoolEvents = W.trajectorySchoolEvents(school);
    check('  联合培养与科研转化在大学和研究生阶段进入事件池', schoolEvents.map(e => e.id).sort().join(',') === 'jointTraining,researchTransfer', schoolEvents.map(e => e.id).join(','));
    for (const e of schoolEvents) {
      const card = e.card();
      reseed(4300 + card.options.length);
      check('  ' + e.id + ' 提供多个长期分支且自动策略可选', card.options.length >= 3 && card.options.some(o => o.id === W.autoChoice(card)), card.options.map(o => o.label).join(' / '));
    }

    const states = [trajBase('trajWork43')];
    const policy = trajBase('trajPolicy43'); policy.year = 2022; policy.job.track = 'edutrain'; states.push(policy);
    const single = trajBase('trajSingle43'); single.family.married = false; single.family.marriedYear = null; states.push(single);
    const noKid = trajBase('trajAdopt43'); noKid.family.childBorn = []; noKid.family.children = 0; noKid.family.kids = []; states.push(noKid);
    const care = trajBase('trajCare43'); care.age = 42; states.push(care);
    const expected = ['degreeRequired', 'industryOffer', 'companyRestructure', 'newVenture', 'policyShift', 'familyBusiness', 'workVisible', 'megaProject', 'partnerMove', 'buyHukou', 'returnHome', 'immigrate', 'disasterMove', 'prenup', 'partnerBiz', 'careSpouse', 'kidPath', 'adopt', 'legacy', 'legalDispute', 'patent', 'viral', 'volunteer', 'communityLead'];
    const pool = [], seen = new Set();
    for (const L of states) for (const e of W.trajectoryWorkEvents(L)) { pool.push(e); seen.add(e.id); }
    check('  职业、迁移、家庭、法律与社会事件全部进入可选池', expected.every(id => seen.has(id)), expected.filter(id => !seen.has(id)).join(',') || expected.length + ' 类');
    const badCard = pool.filter(e => { const c = e.card(); return !c.options.length || c.options.map(o => o.id).indexOf(W.autoChoice(c)) < 0; });
    check('  所有轨迹卡都有可选项，自动策略不会选到禁用项', !badCard.length, badCard.map(e => e.id).join(','));

    const origChance = W.chance, origWpick = W.wpick, origNo = W.NO_TRAJECTORY;
    try {
      W.NO_TRAJECTORY = false; W.chance = () => true; W.wpick = (L, es) => es[0];
      const L = trajBase('trajAsk43'); let asked = null;
      const ran = await W.trajectoryWorkChoices(L, async c => { asked = c; return c.options[0].id; }, {});
      check('  工作阶段每年最多接一张轨迹卡，并写入年度预算', ran && asked && asked.id === 'degreeRequired' && L.flags.askedYear === L.year && L.flags.degreeRequiredAsked, asked && asked.title);
      const old = trajBase('trajOld43'); delete old.flags.trajectoryLife; const oldFp = W.lifeFingerprint(old); let oldAsked = false;
      const oldRan = await W.trajectoryWorkChoices(old, async () => { oldAsked = true; return 'stay'; }, {});
      check('  旧存档没有轨迹标记时跳过新事件，重放不中断', !oldRan && !oldAsked && W.lifeFingerprint(old) === oldFp);
      check('  新存档带有轨迹版本标记，旧标记不会被误开启', W.newJournal(trajBase('trajVersion43'), {}).lifeVersion === 2);
    } finally { W.chance = origChance; W.wpick = origWpick; W.NO_TRAJECTORY = origNo; }

    W.NO_TRAJECTORY = false;
    const retire = trajBase('trajRetire43'); retire.age = 60; retire.year = 2068; retire.retireAge = 60; let retireCard = null;
    await W.trajectoryRetireChoices(retire, { ask: async c => { retireCard = c; return 'home'; } });
    check('  退休后可以选择迁居，并改变居住城市', retireCard && retireCard.id === 'retireMove' && retire.flags.retireMove === 'home' && retire.city.indexOf('家乡') >= 0, retireCard && retireCard.title);
    const full = await live('trajFull43', { army: 'no', early: 'none', graduate: 'job' }, { year: 2026, province: HEN43, trackId: 'physics', score: 610, expandedLife: true, trajectoryLife: true });
    W.NO_TRAJECTORY = true;
    const tids = full.seen.map(s => s.id).filter(id => expected.indexOf(id) >= 0 || id === 'retireMove' || id === 'jointTraining' || id === 'researchTransfer');
    check('  完整人生能走到退休迁居，轨迹卡与报告映射齐全', tids.indexOf('retireMove') >= 0 && expected.every(id => W.DECISIONS[id]) && ['jointTraining', 'researchTransfer', 'retireMove'].every(id => W.DECISIONS[id]), tids.join(','));
    check('  所有轨迹卡都有自动策略且只选可用项', expected.concat(['jointTraining', 'researchTransfer', 'retireMove']).every(id => W.DECISIONS[id] && W.autoChoice({ id, options: [{ id: 'a', label: '甲' }, { id: 'b', label: '乙', disabled: true }] }) === 'a'));
  }

  console.log('\n共 ' + checks + ' 项检查，' + (failures ? failures + ' 项没通过' : '全部通过'));
})();

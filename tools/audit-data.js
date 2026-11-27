// 数据核对：node tools/audit-data.js
// 逐项检查院校档案、投档线、城市索引、保研率、特色标签，把可疑的地方列出来
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = f => JSON.parse(fs.readFileSync(path.join(root, 'data', f), 'utf8'));
const strip = s => String(s || '').replace(/[()（）\s·]/g, '');
const shortProv = p => String(p || '').replace(/维吾尔|壮族|回族|自治区|特别行政区|省|市/g, '');
let problems = 0, notes = [];
const out = {};
const flag = (kind, msg) => { problems++; (out[kind] = out[kind] || []).push(msg); };

const schools = read('universities/schools.json');
const cities = schools.cities || {}, guess = schools.cityGuess || {}, cityProv = schools.cityProv || {};
// 城市名 → 省份：原始的教育部高校名单
let provOfCity = {};
try {
  const h = JSON.parse(fs.readFileSync(path.join(__dirname, 'src', 'universities', 'moe_list.json'), 'utf8'));
  const cnt = {};
  for (const p of h) for (const u of p.schools) { const c = String(u.city || '').replace(/\s+/g, '').replace(/市$/, ''); if (!c) continue; cnt[c] = cnt[c] || {}; cnt[c][shortProv(p.province)] = (cnt[c][shortProv(p.province)] || 0) + 1; }
  for (const c of Object.keys(cnt)) provOfCity[c] = /^(北京|上海|天津|重庆)$/.test(c) ? c : Object.keys(cnt[c]).sort((a, b) => cnt[c][b] - cnt[c][a])[0];
} catch (e) { notes.push('没有 tools/src/universities/moe_list.json，跳过城市归属的检查'); }

// 1. 学校档案：城市能不能对上，城市是不是在这个省里（prov 是学校实际所在的省）
const noCity = [], wrongProv = [], notCity = [];
for (const s of schools.schools) {
  const c = s.city;
  if (!c) { noCity.push(s.name); continue; }
  if (provOfCity[c] && s.prov && provOfCity[c] !== shortProv(s.prov)) wrongProv.push(s.name + '：城市 ' + c + ' 在 ' + provOfCity[c] + '，档案里写的是 ' + s.prov);
  if (!provOfCity[c] && !cityProv[c]) notCity.push(s.name + ' → ' + c);
}
if (noCity.length) flag('档案里没有城市', noCity.join(' '));
if (wrongProv.length) flag('省份和城市对不上', wrongProv.join('；'));
if (notCity.length) flag('城市不在任何名单里', notCity.join(' '));

// 2. 投档线：城市、分数和位次是否自洽、标记是否和档案一致
const linesDir = path.join(root, 'data', 'universities', 'lines');
const unresolved = {}; let rows = 0, benkeRows = 0, benkeResolved = 0, benkeGuess = 0, orderBad = 0, overCand = 0, dup = 0, flagMismatch = 0;
const cand = {};
for (const f of ['gaokao/provinces_part1.json', 'gaokao/provinces_part2.json']) for (const p of read(f).provinces) for (const t of p.tracks || []) cand[p.name + ':' + t.id] = t.candidates || p.candidatesTotal;
const byName = Object.fromEntries(schools.schools.map(s => [s.name, s]));
for (const f of fs.readdirSync(linesDir).sort()) {
  const d = JSON.parse(fs.readFileSync(path.join(linesDir, f), 'utf8'));
  for (const tid of Object.keys(d.tracks)) {
    const tr = d.tracks[tid];
    for (const cls of ['benke', 'zhuanke']) {
      const arr = tr[cls], seen = new Set();
      let lastRank = -1, lastScore = -1, lastYear = 0;
      for (const r of arr) {
        rows++;
        if (seen.has(r[0])) { dup++; flag('投档线里重复的学校', d.province + ' ' + tid + ' ' + cls + ' ' + r[0]); }
        seen.add(r[0]);
        if (r[3] & 16) continue;                       // 估算行不查分数
        if (cls === 'benke') { benkeRows++; if (cities[r[0]]) benkeResolved++; else if (guess[r[0]]) benkeGuess++; else unresolved[r[0]] = (unresolved[r[0]] || 0) + 1; }
        if (cand[d.province + ':' + tid] && r[2] > cand[d.province + ':' + tid]) overCand++;   // 专科批的位次会超过一分一段表的人数，只记数
        if (r[2] > lastRank && lastRank >= 0) { orderBad++; if (orderBad <= 8) flag('位次没有从难到易排', d.province + ' ' + tid + ' ' + cls + ' ' + r[0] + ' ' + r[2] + ' 在 ' + lastRank + ' 之后'); }
        // 同一个位次上分数不同，是压线录取（征集志愿）记的线；分数和位次对不上的多半是数据集自身的错（8 行左右），按原样保留、只记录
        if (r[1] > 0 && lastScore > 0 && r[1] < lastScore - 3 && lastYear === r[4] && r[2] !== lastRank) {
          orderBad++;
          if (orderBad <= 8) notes.push('数据集里分数和位次对不上的一行：' + d.province + ' ' + tid + ' ' + r[0] + ' ' + r[1] + ' 分 / 第 ' + r[2] + ' 名（相邻 ' + lastScore + ' 分 / 第 ' + lastRank + ' 名）');
        }
        if (r[1] > 0) lastScore = r[1];
        lastRank = r[2]; lastYear = r[4];
        const p = byName[r[0]];
        if (p && p.tags) {
          const is985 = p.tags.indexOf('985') >= 0, is211 = p.tags.indexOf('211') >= 0;
          if (is985 !== !!(r[3] & 1) || is211 !== !!(r[3] & 2)) { flagMismatch++; if (flagMismatch <= 8) flag('985/211 标记和档案不一致', d.province + ' ' + r[0] + '：行 ' + ((r[3] & 1) ? '985 ' : '') + ((r[3] & 2) ? '211' : '') + '，档案 ' + p.tags.join('/')); }
        }
        const isPrivate = p && p.nature === '民办';
        if (isPrivate && !(r[3] & 4) && flagMismatch <= 8) { flagMismatch++; flag('民办学校没有打民办标记', d.province + ' ' + r[0]); }
      }
    }
  }
}
const unres = Object.keys(unresolved).sort((a, b) => unresolved[b] - unresolved[a]);
notes.push('投档线 ' + rows + ' 行；本科批的真实行 ' + benkeRows + ' 行里，城市对上的 ' + (benkeResolved / benkeRows * 100).toFixed(1) + '%，只按省份推断的 ' + (benkeGuess / benkeRows * 100).toFixed(1) + '%，对不上的 ' + unres.length + ' 所');
if (unres.length) flag('本科批里对不上城市的学校', unres.slice(0, 30).map(k => k + '×' + unresolved[k]).join(' '));
notes.push('专科批位次超过一分一段表人数的 ' + overCand + ' 行（一分一段表只列到某个分数，正常）');

// 3. 保研率、排名、标签
for (const s of schools.schools) {
  if (s.by != null && (s.by <= 0 || s.by > 0.8)) flag('保研率超出范围', s.name + ' ' + s.by);
  if (s.rk != null && (s.rk < 1 || s.rk > (s.src === 'user' ? 1000 : 400))) flag('软科名次超出范围', s.name + ' ' + s.rk);
  // 办在外省的学校：prov 是实际所在的省，provOf 是主管部门所在的省，只应该出现在西藏民族大学和河北工业大学身上
  if (s.provOf) { if (s.provOf === s.prov) flag('办在外省的学校的两个省相同', s.name); else notes.push('办在外省的学校：' + s.name + ' 在 ' + s.prov + ' · ' + s.city + '（' + s.provOf + '办的）'); }
  // 用户补充的学校（node tools/review-schools.js --add 加进来的）：省份、城市、类型、性质要有
  if (s.src === 'user' && ['prov', 'city', 'type', 'nature'].some(k => !s[k])) flag('用户补充的学校缺字段', s.name + '：缺 ' + ['prov', 'city', 'type', 'nature'].filter(k => !s[k]).join('、'));
  for (const t of s.sig || []) if (!schools.tagDefs[t]) flag('特色标签没有定义', s.name + ' ' + t);
  for (const t of Object.keys(s.teams || {})) if (!s.sig || s.sig.indexOf(t) < 0) flag('有战队名但没有这个标签', s.name + ' ' + t);
  // 用户补充的校园景致没有标月份，运行时会按文字里的月份词推（school.js 的 campusMonth）
  if (s.campus && !s.campusM && s.src !== 'user') flag('校园景致没有标月份', s.name + '：' + s.campus);
}

// 4. 站点代码里的静态引用
const sb = { console, window: {} }; sb.window = sb; vm.createContext(sb);
for (const f of ['defaults', 'content', 'engine', 'story', 'paths', 'career', 'school', 'decisions', 'mishaps', 'travel', 'report', 'map', 'charts', 'policy', 'era', 'awards', 'network']) vm.runInContext(fs.readFileSync(path.join(root, 'site', 'js', f + '.js'), 'utf8'), sb, { filename: f + '.js' });
const W = sb.window.D750; W.clamp = W.clamp || ((v, a, b) => Math.max(a, Math.min(b, v)));
const raw = {}; for (const f of W.DATA_FILES) { const p = path.join(root, 'data', f); if (fs.existsSync(p)) raw[f] = JSON.parse(fs.readFileSync(p, 'utf8')); }
const cfg = W.buildConfig(raw);
for (const f of W.DATA_FILES) if (!raw[f]) flag('数据文件缺失', f);
for (const t of Object.keys(W.CITIES)) for (const c of W.CITIES[t]) if (c.indexOf('老家') < 0 && !W.CITY_PROV[c]) flag('城市表里的城市没有省份', c + '（' + t + '）');
for (const c of Object.keys(W.EXTRA_CITY_TIER || {})) if (!W.CITY_PROV[c]) flag('补充城市的省份没有登记', c);
const focusIds = new Set(W.FOCUS_UNIV.map(f => f.id).concat(W.FOCUS_GRAD.map(f => f.id)));
for (const k of Object.keys(W.FOCUS_EVENTS)) if (!focusIds.has(k)) flag('日常事件的状态没有定义', k);
for (const k of Object.keys(W.GRAD_EVENTS)) if (!focusIds.has(k)) flag('研究生事件的状态没有定义', k);
for (const k of Object.keys(W.SUMMER)) if (!focusIds.has(k)) flag('暑假事件的状态没有定义', k);
for (const e of W.MONTH_EVENTS) {
  if (!(e.m >= 1 && e.m <= 12)) flag('校历事件的月份不对', JSON.stringify(e).slice(0, 60));
  if (!(e.y && e.y[0] >= 1 && e.y[0] <= e.y[1] && e.t)) flag('校历事件的学年或正文不对', JSON.stringify(e).slice(0, 60));
}
// 学校的特点：每一所档案里的学校都有几条适合自己的事，没有哪一条是所有学校都碰不到的
{
  const US = raw['universities/schools.json'];
  if (US && W.CAMPUS_EVENTS && W.campusFit) {
    const SCHOOL_MONTHS = [9, 10, 11, 12, 1, 3, 4, 5, 6, 7];
    for (const e of W.CAMPUS_EVENTS) {
      if (!(e.c && e.t && Array.isArray(e.m) && e.m.length && e.m.every(m => SCHOOL_MONTHS.indexOf(m) >= 0))) flag('学校的特点的格式不对', JSON.stringify(e).slice(0, 60));
      if (e.c && !Object.keys(e.c).length) flag('学校的特点没有写条件', JSON.stringify(e).slice(0, 60));
    }
    const mk = s => ({ cfg, phase: 'bachelor', year: 2026, baseYear: 2026, city: s.city, cityTier: W.cityTierOf(s.city), flags: { plan: 'job' }, st: { k: 60 }, edu: { school: { name: s.name, rk: s.rk, prov: s.prov, city: s.city, type: s.type, tags: s.tags, sig: s.sig, teams: s.teams, nature: s.nature, by: s.by, clubs: s.clubs } } });
    const reach = new Set(); let least = 99, leastName = '';
    for (const s of US.schools) {
      let n = 0;
      W.CAMPUS_EVENTS.forEach((e, i) => { if (W.campusFit(mk(s), e.c) && (!e.if || e.if(mk(s), 4))) { n++; reach.add(i); } });
      if (n < least) { least = n; leastName = s.name; }
    }
    if (least < 4) flag('有的学校没有几条适合自己的事', leastName + ' 只有 ' + least + ' 条');
    if (reach.size !== W.CAMPUS_EVENTS.length) flag('有的事哪所学校都碰不到', W.CAMPUS_EVENTS.length - reach.size + ' 条');
  }
}
// 校区和新升格的学校：城市要对
// 历年高考报名人数（首页的柱状图）：1977 年起逐年齐全，几个核对过的点要对得上
const CY = (cfg.national && cfg.national.candidatesByYear) || {};
const cyYears = Object.keys(CY).map(Number).sort((a, b) => a - b);
const cyGaps = []; for (let y = cyYears[0]; y <= cyYears[cyYears.length - 1]; y++) if (!(CY[y] > 0)) cyGaps.push(y);
if (cyYears[0] !== 1977 || cyGaps.length) flag('历年报名人数不齐全', cyYears.length + ' 个年份，' + cyYears[0] + '～' + cyYears[cyYears.length - 1] + '，缺 ' + cyGaps.join('、'));
for (const [y, v] of [[1977, 570], [1984, 164], [2008, 1050], [2010, 946], [2024, 1342]]) if (CY[y] !== v * 10000) flag('历年报名人数和核对过的数字不一致', y + ' 年 ' + CY[y] + '，应为 ' + v + ' 万');
const cyPeak = cyYears.slice().sort((a, b) => CY[b] - CY[a])[0];
if (cyPeak !== cfg.national.candidatesYear - 2) flag('历年报名人数最多的年份不对', String(cyPeak));
// 三项国际排名（泰晤士、U.S. News、ESI）：名单里不能有重名，ESI 的行数和学科合计要和报道一致，别名要对得上学校
const RK = raw['universities/rankings.json'];
if (RK) {
  for (const [k, at] of [['the', 0], ['usnews', 0], ['esi', 1]]) {
    const ns = RK[k].list.map(r => r[at]);
    const again = ns.filter((x, i) => ns.indexOf(x) !== i);
    if (again.length) flag('排名名单里有重名', k + '：' + again.join(' '));
  }
  if (RK.esi.list.length !== 561) flag('ESI 名单的行数不对', String(RK.esi.list.length));
  const sums = [3, 4, 5].map(i => RK.esi.list.reduce((a, r) => a + r[i], 0));
  if (sums[0] !== 3567 || sums[1] !== 535 || sums[2] !== 73) flag('ESI 学科合计不对', '前 1% ' + sums[0] + '、前 1‰ ' + sums[1] + '、前万分之一 ' + sums[2]);
  for (const a of Object.keys(RK.alias || {})) if (!byName[RK.alias[a]] && !cities[RK.alias[a]]) flag('排名名单的别名对不上学校', a + ' → ' + RK.alias[a]);
  for (const m of Object.keys(RK.merged || {})) for (const s of RK.merged[m]) if (!byName[s]) flag('两地办学的学校不在档案里', m + ' → ' + s);
}
const spot = { '大连理工大学(盘锦校区)': '盘锦', '哈尔滨工业大学(威海)': '威海', '山东大学威海分校': '威海', '华北电力大学(保定)': '保定', '中国石油大学(华东)': '青岛', '合肥工业大学(宣城校区)': '宣城', '北京师范大学(珠海校区)': '珠海', '中国人民大学(苏州校区)': '苏州', '东北大学秦皇岛分校': '秦皇岛', '河北科技工程职业技术大学': '邢台', '新疆和田学院': '和田', '泰山科技学院': '泰安', '清华大学': '北京' };
for (const k of Object.keys(spot)) if ((cfg.cityOfSchool[k] || cfg.cityGuess[k]) !== spot[k]) flag('校区或新学校的城市不对', k + ' → ' + (cfg.cityOfSchool[k] || '(猜)' + cfg.cityGuess[k]) + '，应为 ' + spot[k]);

// 5. 过去的世界：逐年录取、经济、毕业生、预期寿命、生育政策、下岗潮、时代事件
const HS = cfg.history && cfg.history.years, ER = cfg.era;
if (!HS || !ER) flag('过去的世界的数据缺失', 'gaokao/history.json、life/era.json');
else {
  const thisYear = Number(cfg.dataYear), inEra = (e, y) => (!e.from || y >= e.from) && (!e.to || y <= e.to);
  // 逐年录取：1977 年起逐年齐全，报名和首页柱状图是同一个数，录取不多于报名，本科不多于录取；今年只有报名数
  const hy = Object.keys(HS).map(Number).sort((a, b) => a - b), gaps = [];
  for (let y = 1977; y <= thisYear; y++) if (!HS[y]) gaps.push(y);
  if (hy[0] !== 1977 || gaps.length) flag('逐年录取不齐全', hy.length + ' 个年份，缺 ' + gaps.join('、'));
  for (const y of hy) {
    const r = HS[y];
    if (!(r[0] > 0)) flag('逐年的报名人数不对', y + ' 年 ' + r[0]);
    if (CY[y] != null && CY[y] !== r[0] * 10000) flag('逐年录取里的报名人数和首页柱状图不一致', y + ' 年 ' + r[0] + ' 万 / ' + CY[y] / 10000 + ' 万');
    if (y < thisYear) {
      if (!(r[1] > 0 && r[2] > 0)) flag('过去的年份缺录取数或本科数', y + ' 年 ' + JSON.stringify(r.slice(0, 3)));
      else if (r[2] > r[1] || r[1] > r[0]) flag('本科多于录取，或录取多于报名', y + ' 年 报名 ' + r[0] + '、录取 ' + r[1] + '、本科 ' + r[2]);
    }
  }
  for (const [y, a, u] of [[1977, 27.3, 13.65], [1999, 159.7, 68], [2024, 1068.9, 500.93]]) if (HS[y] && (HS[y][1] !== a || HS[y][2] !== u)) flag('逐年录取和核对过的数字不一致', y + ' 年 录取 ' + HS[y][1] + '、本科 ' + HS[y][2] + '，应为 ' + a + '、' + u);
  // 录取率随年份大体上升；插值和估算的年份带着标记
  let lastU = 0; for (const y of hy) { if (y >= thisYear) break; const u = HS[y][1] / HS[y][0]; if (y >= 2000 && u < lastU - 0.1) flag('2000 年以后本专科录取率掉得太多（超过 10 个百分点）', y + ' 年 ' + (u * 100).toFixed(1) + '%'); lastU = u; }
  for (const y of hy) if (y < thisYear && !(Number.isInteger(HS[y][3]) && HS[y][3] >= 0)) flag('逐年录取的来源标记不对', String(y));
  // GDP 增速、毕业生、预期寿命
  const gy = Object.keys(ER.gdp).map(Number).sort((a, b) => a - b);
  const gGaps = []; for (let y = 1978; y <= 2024; y++) if (ER.gdp[y] == null) gGaps.push(y);
  if (gGaps.length) flag('GDP 增速不齐全', '缺 ' + gGaps.join('、'));
  for (const y of gy) if (!(ER.gdp[y] > -3 && ER.gdp[y] < 16)) flag('GDP 增速超出范围', y + ' 年 ' + ER.gdp[y]);
  for (const [y, v] of [[1978, 11.7], [1990, 3.9], [2020, 2.3], [2024, 5]]) if (ER.gdp[y] != null && ER.gdp[y] !== v) flag('GDP 增速和核对过的数字不一致', y + ' 年 ' + ER.gdp[y] + '，应为 ' + v);
  if (!(ER.gdpDefault > 0 && ER.gdpDefault < 8)) flag('以后的 GDP 增速假设超出范围', String(ER.gdpDefault));
  const gr = ER.graduates || {};
  for (const [y, v] of [[2022, 1076], [2024, 1179], [2025, 1222]]) if (gr[y] != null && gr[y] !== v) flag('毕业生人数和核对过的数字不一致', y + ' 年 ' + gr[y] + ' 万，应为 ' + v + ' 万');
  let lastG = 0; for (const y of Object.keys(gr).map(Number).sort((a, b) => a - b)) { if (!(gr[y] > 0 && gr[y] < 2000)) flag('毕业生人数超出范围', y + ' 年 ' + gr[y]); if (y >= 2003 && gr[y] < lastG) flag('2003 年以后毕业生人数变少了', y + ' 年 ' + gr[y]); lastG = gr[y]; }
  const le = (ER.lifeExpectancy && ER.lifeExpectancy.anchors) || [];
  for (let i = 1; i < le.length; i++) if (!(le[i][0] > le[i - 1][0] && le[i][1] > le[i - 1][1])) flag('预期寿命的锚点没有递增', JSON.stringify(le[i]));
  if (le.length && (le[0][1] < 60 || le[le.length - 1][1] > Number(cfg.life.expectancy) + 0.01)) flag('预期寿命的锚点和今年的数接不上', String(le[le.length - 1][1]) + ' / ' + cfg.life.expectancy);
  // 生育政策：每一年恰好有一条
  for (let y = 1977; y <= 2040; y++) {
    const rows = (ER.childPolicy || []).filter(p => (!p.from || y >= p.from) && (!p.to || y <= p.to));
    if (rows.length !== 1) flag('生育政策在 ' + y + ' 年有 ' + rows.length + ' 条');
    else if (!(rows[0].urban > 0 && rows[0].rural > 0 && rows[0].urban <= 2 && rows[0].rural <= 2)) flag('生育政策的乘数超出范围', y + ' 年 ' + JSON.stringify(rows[0]));
  }
  // 下岗潮：年份区间和乘数
  for (const k of ['soe', 'corporate']) for (const r of ER.layoff[k]) if (!(r[0] <= r[1] && r[2] >= 1 && r[2] <= 8)) flag('下岗潮的区间或乘数不对', k + ' ' + JSON.stringify(r));
  // 时代事件：年份、月份、效果、适用的人
  const FX = ['k', 'h', 'he', 's', 'm'], WHO = [undefined, '', 'rural', 'student', 'worker'];
  const seenEv = {};
  for (const e of ER.events) {
    const bad = [];
    if (!(e.y >= 1977 && e.y <= thisYear)) bad.push('年份');
    if (!(Number.isInteger(e.m) && e.m >= 1 && e.m <= 12)) bad.push('月份');
    if (!e.t || typeof e.t !== 'string') bad.push('正文');
    if (WHO.indexOf(e.who) < 0) bad.push('适用的人');
    for (const k of Object.keys(e.fx || {})) if (FX.indexOf(k) < 0) bad.push('效果 ' + k);
    for (const k of Object.keys(e.fx2 || {})) if (FX.indexOf(k) < 0) bad.push('效果 ' + k);
    if (e.t2 && !e.who) bad.push('有另一种说法却没有限定的人');
    const key = e.y + '.' + e.m + ' ' + e.t;
    if (seenEv[key]) bad.push('重复'); seenEv[key] = true;
    if (bad.length) flag('时代事件有问题', key.slice(0, 40) + '：' + bad.join('、'));
  }
  if (!(ER.shenzhen && ER.shenzhen.years.length && ER.shenzhen.maxAge > 30)) flag('南下深圳的设置不对', JSON.stringify(ER.shenzhen));
  // 卡片问在哪一个月：每一年都要配，在 1～12 月里（没配的会记在那一格游标停下的地方，挤到后面月份的事件后面）
  for (const y of (ER.shenzhen && ER.shenzhen.years) || []) { const m = ER.shenzhen.months && ER.shenzhen.months[y]; if (!(m >= 1 && m <= 12)) flag('南下深圳的卡片没配月份', String(y)); }
  // 出路和日常事件里的年份
  for (const t of W.TRACKS) {
    if (t.from != null && t.to != null && t.from > t.to) flag('出路的起止年份颠倒', t.id);
    if (t.assigned && (t.from != null || t.to != null)) flag('国家分配的出路不该再有起止年份', t.id);
  }
  const statKeys = new Set(['k', 'h', 'he', 's']);
  const chkEv = (name, e) => { if (e.from != null && e.to != null && e.from > e.to) flag(name + '的起止年份颠倒', JSON.stringify(e).slice(0, 50)); for (const k of Object.keys(e.fx || {})) if (k !== 'm' && !statKeys.has(k)) flag(name + '的效果不对', JSON.stringify(e).slice(0, 50)); };
  for (const e of W.WORK_EVENTS) chkEv('工作后的日常事件', e);
  for (const e of W.MONTH_EVENTS) chkEv('校历', e);
  for (const id of Object.keys(W.FOCUS_EVENTS)) for (const e of W.FOCUS_EVENTS[id]) chkEv('在校的日常事件', e);
  for (const id of Object.keys(W.COMPETE_EVENTS)) for (const e of W.COMPETE_EVENTS[id]) chkEv('比赛', typeof e === 'string' ? { t: e } : e);
  // 每一年、每一种状态都还有事可写
  const pools = [['slack', 0]];
  for (const id of Object.keys(W.FOCUS_EVENTS)) pools.push([id, 0]);
  pools.push(['compete', 1]);
  for (let y = 1977; y <= thisYear; y++) for (const [id, comp] of pools) {
    const list = comp ? W.COMPETE_EVENTS.generic.map(t => typeof t === 'string' ? { t } : t) : W.FOCUS_EVENTS[id];
    if (!list.filter(e => inEra(e, y)).length) flag('某一年某个状态没有日常事件', y + ' 年 ' + id);
  }
  for (let y = 1977; y <= thisYear; y++) {
    if (W.WORK_EVENTS.filter(e => inEra(e, y) && (!e.if || true)).length < 8) flag('某一年工作后的日常事件太少', String(y));
    if (W.TRACKS.filter(t => !t.assigned && inEra(t, y) && !t.tenure && !t.temp && !t.rare).length < 6) flag('某一年能走的路太少', String(y));
  }
  if (!cfg.history.sources || !ER.sources) flag('过去的世界的数据没有写来源', '');
}

// 6. 意外和诱惑：统计带出处、和核对过的数字一致；模型设定的表能对上出路
{
  const RK = raw['life/risks.json'];
  if (!RK) flag('缺意外和诱惑的统计', 'life/risks.json');
  else {
    for (const k of ['gamble', 'alcohol', 'smoke', 'traffic', 'crime', 'injury', 'fire', 'hospital', 'stocks', 'p2p', 'lottery']) if (!(RK[k] && RK[k].sources && RK[k].sources.length)) flag('意外和诱惑的统计没写出处', k);
    const want = [['hospital', 'rate.2023', 0.214], ['hospital', 'rate.2019', 0.1903], ['hospital', 'rate.2003', 0.047], ['hospital', 'workerRate2023', 0.1193], ['alcohol', 'audLifetime', 0.044], ['alcohol', 'drink12m.m', 0.603], ['smoke', 'survey2018.m', 0.505], ['smoke', 'survey2018.f', 0.021], ['smoke', 'current2018.m', 0.5], ['smoke', 'survey2024.quitRate', 0.226], ['lottery', 'jackpotOdds', 17721088], ['lottery', 'prizeShare', 0.51], ['stocks', 'lossUnder100k', 0.2053], ['traffic', 'injured.2023', 253900], ['injury', 'recognized2021', 1299000], ['fire', 'fires2025', 841000]];
    for (const [sec, key, v] of want) { const got = key.split('.').reduce((o, p) => (o == null ? undefined : o[p]), RK[sec]); if (got !== v) flag('意外和诱惑的统计和核对过的数字不一致', sec + ' ' + key + '：' + got + '，应为 ' + v); }
    if (!(RK.gamble.disorderLifetime[0] === 0.006 && RK.gamble.disorderLifetime[1] === 0.012)) flag('赌博障碍的患病率不对', JSON.stringify(RK.gamble.disorderLifetime));
    for (const s of Object.values(RK).concat([].concat(...Object.values(RK).filter(x => x && x.sources).map(x => x.sources)))) if (s && s.url && !/^https?:\/\//.test(s.url)) flag('出处的网址不对', s.url);
  }
  if (W.MISHAP) {
    const M = W.MISHAP, ids = new Set(W.TRACKS.map(t => t.id));
    for (const t of M.injury.tracks) if (!ids.has(t)) flag('工伤的工种不在出路表里', t);
    { const ys = Object.keys(M.invest.stockIndex).map(Number); for (let i = 1; i < ys.length; i++) if (ys[i] !== ys[i - 1] + 1) flag('上证指数逐年涨跌幅的年份不连续', String(ys[i])); for (const y of ys) if (!(Math.abs(M.invest.stockIndex[y]) <= 150)) flag('上证指数某一年的涨跌幅不对', y + ':' + M.invest.stockIndex[y]); }
    for (const y of M.invest.p2pFail) if (!(y[0] >= M.invest.p2pYears[0] && y[0] <= M.invest.p2pYears[1] && y[1] > 0 && y[1] < 1)) flag('理财平台的出事比例不对', JSON.stringify(y));
    if (!(M.gamble.debt[0] > 0 && M.gamble.debt[0] <= M.gamble.debt[1] && M.hospital.severePay[0] < M.hospital.severePay[1] && M.hospital.age[0][1] < M.hospital.age[M.hospital.age.length - 1][1])) flag('意外事件的参数区间不对', '');
    // 跨专业读研
  {
    const CM = cfg.prob && cfg.prob.crossMajor;
    if (!CM) flag('缺跨专业读研的数据', 'admission_probabilities.json 的 crossMajor');
    else {
      if (!(CM.shareOfPostgrad === 0.26 && CM.byMajor && CM.byMajor.biz === 0.44 && CM.byMajor.econ === 0.4 && CM.byMajor.med === 0.12)) flag('跨专业读研的比例和核对过的数字不一致', JSON.stringify(CM).slice(0, 80));
      for (const k of Object.keys(CM.byMajor || {})) if (!W.MAJORS.some(m => m.id === k)) flag('跨专业读研的本科专业不在专业表里', k);
    }
    if (W.CROSS_HOT) { for (const k of Object.keys(W.CROSS_HOT)) if (!W.MAJORS.some(m => m.id === k)) flag('跨考的热门方向不在专业表里', k); if (!(W.CROSS_FACTOR > 0.5 && W.CROSS_FACTOR <= 1)) flag('跨考的成功系数不对', String(W.CROSS_FACTOR)); }
    else flag('没有加载跨考的模块', 'paths.js');
  }
  if (typeof W.habitLine !== 'function' || W.habitLine({ flags: { smoke: 2, drink: 2 } }).indexOf('烟') < 0) flag('习惯那一行显示不出来', '');
  // 特长和社团
  if (!(W.TALENTS && W.TALENT_BY && W.CLUBS)) flag('没有加载特长和社团的表', '');
  else {
    const ids = W.TALENTS.map(t => t.id);
    if (new Set(ids).size !== ids.length || !W.TALENT_BY.none) flag('特长有重名，或者缺「说不上有特长」', ids.join(','));
    let sum = 0;
    for (const t of W.TALENTS) { sum += t.w; for (const id of t.clubs) if (!W.CLUBS[id]) flag('特长对口的社团不存在', t.name + ' → ' + id); }
    if (Math.abs(sum - 100) > 0.01) flag('特长的占比合起来不是 100', String(sum));
    for (const id of Object.keys(W.CLUBS)) {
      const c = W.CLUBS[id];
      if (!(c.name && c.hint && c.fx && c.events.length >= 5 && c.star.length >= 1)) flag('社团的信息不全', id);
      for (const k of Object.keys(c.fx)) if (['k', 'h', 'he', 's'].indexOf(k) < 0) flag('社团加入时的效果不对', id + ' ' + k);
      for (const x of c.star) if (!x.tag) flag('拿得出手的事没有标记', id);
    }
    const used = new Set(W.TALENTS.reduce((a, t) => a.concat(t.clubs), []).concat(['student', 'volunteer', 'arts', 'sports']));
    for (const id of Object.keys(W.CLUBS)) if (!used.has(id)) flag('没有哪种特长会碰到这个社团', id);
  }
  } else flag('没有加载意外和诱惑的模块', 'mishaps.js');
}
// 7. 学校的沿革（过去的高考年份按它挑那年已经有的学校、写那年的校名）、专业的前景、应届起薪的年代
{
  const H = raw['universities/history.json'];
  if (!H) flag('缺学校的沿革表', 'universities/history.json');
  else {
    if (!(H.schema === 1 && H.defaultFrom >= 2010 && H.schools && Object.keys(H.schools).length >= 400)) flag('学校的沿革表不全', String(H.schools && Object.keys(H.schools).length));
    if (!H.sources || !H.sources.length) flag('学校的沿革表没有写来源', '');
    const names = new Set(schools.schools.map(s => s.name));
    for (const name of Object.keys(H.schools || {})) {
      const e = H.schools[name];
      if (!names.has(name)) flag('沿革表里的学校不在档案里', name);
      if (!(e.f >= 1890 && e.f <= 2024)) flag('开始招收本科的年份不对', name + ' ' + e.f);
      let last = e.f - 1;
      for (const rg of e.n || []) {
        if (!(rg[0] > last && rg[1] >= rg[0] && rg[1] <= 2024)) flag('曾用名的年份区间不对', name + ' ' + JSON.stringify(rg));
        last = rg[1];
      }
    }
    // 1977 年、1985 年、2000 年，每一档都得有学校可挑
    if (W.schoolExisted) for (const y of [1977, 1985, 2000]) {
      const n = { '985': 0, '211': 0, public: 0 };
      for (const p of cfg.schools) if (p.nature !== '民办' && W.schoolExisted(cfg, p.name, y)) n[p.tags && p.tags.indexOf('985') >= 0 ? '985' : p.tags && p.tags.indexOf('211') >= 0 ? '211' : 'public']++;
      for (const t of Object.keys(n)) if (n[t] < 10) flag('过去的日子某一档能挑的学校太少', y + ' ' + t + ' ' + n[t]);
    }
  }
  if (W.SIG_FROM) { for (const k of Object.keys(W.SIG_FROM)) if (!(W.SIG_FROM[k] >= 1985 && W.SIG_FROM[k] <= 2020)) flag('招牌战队和社团出现的年份不对', k + ' ' + W.SIG_FROM[k]); }
  else flag('没有加载招牌战队和社团的年代', 'school.js');
  if (W.MAJOR_PROSPECT) {
    for (const m of W.MAJORS) if (!W.MAJOR_PROSPECT[m.id]) flag('专业没有分年代的前景', m.id);
    for (const id of Object.keys(W.MAJOR_PROSPECT)) {
      if (!W.MAJORS.some(m => m.id === id)) flag('分年代的专业不在专业表里', id);
      const t = W.MAJOR_PROSPECT[id];
      for (let i = 1; i < t.length; i++) if (t[i][0] <= t[i - 1][0]) flag('专业前景的年代没有递增', id);
      for (const r of t) if (!(r[2] >= 0.7 && r[2] <= 1.4)) flag('专业前景的倍数太夸张', id + ' ' + r);
      if (!(t[0][0] <= 1977 && t[t.length - 1][1] >= 2099)) flag('专业前景没覆盖所有年份', id);
    }
    if (W.MAJORS.some(m => W.majorProspect(m.id, 2026) !== 1)) flag('今年的专业前景不是 1', '');
  } else flag('没有加载专业前景的表', 'career.js');
  if (W.startRatio) {
    if (['hs', 'co', 'ba', 'ma', 'ph'].some(k => W.startRatio(cfg, k, 2024) !== 1 || W.startRatio(cfg, k, 2033) !== 1)) flag('今年的应届起薪倍数不是 1', '');
    if (!(W.startRatio(cfg, 'ba', 1995) > W.startRatio(cfg, 'ba', 2010) && W.startRatio(cfg, 'ba', 2010) > W.startRatio(cfg, 'ba', 2020) && W.startRatio(cfg, 'hs', 1985) > W.startRatio(cfg, 'hs', 2010))) flag('应届起薪的年代不对（应该一路走低）', '');
  } else flag('没有加载应届起薪的年代', 'career.js');
}
// 8. 出远门和地图的数据
{
  const T = raw['life/travel.json'], G = raw['geo/china.json'], C = raw['geo/cities.json'];
  if (!T) flag('缺出游的数据', 'life/travel.json');
  else {
    for (const [k, v] of [[2025, 65.22], [2024, 56.15], [2023, 48.91], [2022, 25.30], [2020, 28.79], [2019, 60.06], [2015, 40], [2010, 21.03], [2000, 7.44], [1995, 6.29]]) if (!(T.domesticTrips && T.domesticTrips[k] === v)) flag('出游人次和核对过的数字不一致', k + '：' + (T.domesticTrips && T.domesticTrips[k]) + '，应为 ' + v);
    if (!(T.population && T.population[2023] === 14.1 && T.population[1990] === 11.43)) flag('年末人口和核对过的数字不一致', '');
    if (!(T.outboundTrips && T.outboundTrips[2025] === 1.48 && T.outboundTrips[2024] === 1.23)) flag('出境旅游人次和核对过的数字不一致', '');
    if (!T.sources || T.sources.length < 6) flag('出游的数据没有写出处', String(T.sources && T.sources.length));
    for (const src of T.sources || []) if (src.url && !/^https?:\/\//.test(src.url)) flag('出处的网址不对', src.url);
  }
  if (!G) flag('缺地图的底图', 'geo/china.json');
  else {
    const names = G.provinces.map(p => p.name);
    for (const n of ['河南', '广东', '新疆', '西藏', '台湾', '海南', '黑龙江']) if (names.indexOf(n) < 0) flag('地图缺省级单位', n);
    if (G.provinces.length < 33) flag('地图的省级单位不全', String(G.provinces.length));
    for (const p of G.provinces) {
      for (const ring of p.polys) { if (ring.length < 4) flag('地图上有一个轮廓不到四个点', p.name); for (const q of ring) if (!(q[0] >= 0 && q[0] <= G.w && q[1] >= 0 && q[1] <= G.h)) { flag('地图上有点在图外', p.name); break; } }
      if (!(p.c[0] >= 0 && p.c[0] <= G.w && p.c[1] >= 0 && p.c[1] <= G.h)) flag('省级单位的中心不对', p.name);
    }
    if (!G.sources || !G.sources.every(x => /Natural Earth/.test(x.title))) flag('地图没有写来源', '');
    if (cfg.provinces.some(p => names.indexOf(p.name) < 0)) flag('有的生源地不在地图上', cfg.provinces.filter(p => names.indexOf(p.name) < 0).map(p => p.name).join('、'));
  }
  if (!C) flag('缺城市坐标', 'geo/cities.json');
  else if (G) {
    const need = Object.keys(W.CITIES).reduce((a, k) => a.concat(W.CITIES[k]), []).filter(c => c.indexOf('老家') < 0).concat(Object.keys(W.EXTRA_CITY_TIER), Object.keys(W.PROV_CAPITAL));
    for (const c of need) if (!C.cities[c] && !G.provinces.some(p => p.name === c)) flag('城市没有坐标', c);
    for (const k of Object.keys(C.cities)) { const v = C.cities[k]; if (!(v[0] >= 0 && v[0] <= G.w && v[1] >= 0 && v[1] <= G.h)) flag('城市坐标在图外', k); }
  }
  if (W.TRAVEL) {
    for (const f of Object.keys(W.TRAVEL.BIZ)) if (!(W.TRAVEL.BIZ[f] >= 0 && W.TRAVEL.BIZ[f] <= 0.9)) flag('出差的概率不对', f);
    if (!(W.TRAVEL.BIZ_LOG > 0 && W.TRAVEL.BIZ_LOG <= 1 && W.TRAVEL.TOUR_LOG > 0 && W.TRAVEL.TOUR_LOG <= 1 && W.TRAVEL.tripsK > 0 && W.TRAVEL.tripsK <= 1)) flag('出远门的参数不对', '');
  } else flag('没有加载出远门的模块', 'travel.js');
  if (!W.lifeMapSVG || !W.lifePath || !W.geoOf) flag('没有加载地图的模块', 'map.js / report.js');
}
console.log(notes.join('\n'));
console.log('\n共发现 ' + problems + ' 处可疑：');
for (const k of Object.keys(out)) console.log('【' + k + '】' + out[k].length + ' 处\n  ' + out[k].slice(0, 20).join('\n  '));
if (!problems) console.log('  没有发现问题。');
process.exit(problems ? 1 : 0);

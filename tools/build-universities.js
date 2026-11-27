// 院校数据管线：node tools/build-universities.js <原始数据目录>
// 把软科排名、各省投档线、学校所在城市、保研率整理成 data/universities 下的数据文件。原始数据的来源见 data/README.md。
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const SRC = process.argv[2];
if (!SRC) { console.error('用法：node tools/build-universities.js <原始数据目录>'); process.exit(1); }
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
// 小体积的原始输入随仓库保存在 tools/src/universities/，以仓库里的这份为准（审核工具改过的 manual.json 才不会被原始目录里的旧副本盖掉）；
// <原始数据目录> 里放的是投档线 CSV，仓库里没有的文件才去那里找
const repoJson = f => path.join(__dirname, 'src', 'universities', f);
const json = f => JSON.parse(fs.readFileSync(fs.existsSync(repoJson(f)) ? repoJson(f) : path.join(SRC, f), 'utf8'));
const outDir = path.join(root, 'data', 'universities');
const lineDir = path.join(outDir, 'lines');
fs.mkdirSync(lineDir, { recursive: true });

const manual = json('manual.json');
manual.__overrides = json('lines_override.json');
manual.emptyCategoryTrack = manual.emptyCategoryTrack || { '河南:2024': 'h' };
const PROV = [ // 省份 → 投档线目录、科类
  ['北京', 'beijing', 'general'], ['天津', 'tianjin', 'general'], ['河北', 'hebei', 'phy'], ['山西', 'shanxi', 'phy'], ['内蒙古', 'neimenggu', 'phy'], ['辽宁', 'liaoning', 'phy'],
  ['吉林', 'jilin', 'phy'], ['黑龙江', 'heilongjiang', 'phy'], ['上海', 'shanghai', 'general'], ['江苏', 'jiangsu', 'phy'], ['浙江', 'zhejiang', 'general'], ['安徽', 'anhui', 'phy'],
  ['福建', 'fujian', 'phy'], ['江西', 'jiangxi', 'phy'], ['山东', 'shandong', 'general'], ['河南', 'henan', 'phy'], ['湖北', 'hubei', 'phy'], ['湖南', 'hunan', 'phy'],
  ['广东', 'guangdong', 'phy'], ['广西', 'guangxi', 'phy'], ['海南', 'hainan', 'general'], ['重庆', 'chongqing', 'phy'], ['四川', 'sichuan', 'phy'], ['贵州', 'guizhou', 'phy'],
  ['云南', 'yunnan', 'phy'], ['西藏', 'xizang', 'old'], ['陕西', 'shaanxi', 'phy'], ['甘肃', 'gansu', 'phy'], ['青海', 'qinghai', 'phy'], ['宁夏', 'ningxia', 'phy'], ['新疆', 'xinjiang', 'old']
];
const normName = s => String(s || '').replace(/[（]/g, '(').replace(/[）]/g, ')').replace(/\s+/g, '').trim();
const stripName = s => normName(s).replace(/[()]/g, '');
const moe = json('moe_list.json');
const moeInfo = {};   // 学校 → 所在市、办学性质、层次（教育部全国高等学校名单）
for (const p of moe) for (const u of p.schools) { const k = stripName(u.name); if (!moeInfo[k]) moeInfo[k] = { city: shortCity(u.city), prov: shortProv(p.province), nature: u.type, level: u.level }; }
const TAGS = {};      // 学校 → 软科标签（985 / 211 / 双一流）
for (const x of json('bcur2026_total.json').data.rankings) TAGS[stripName(x.univNameCn)] = x.univTags || [];
const aliasOf = s => { const n = normName(s); return manual.aliases[n] || n; };

// ---------- 投档线 ----------
function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift().map(h => h.replace(/^\uFEFF/, ''));
  return rows.filter(r => r.length >= head.length).map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
const catKey = (c, kind) => ({ '物理类': 'p', '理科': 'p', '理': 'p', '历史类': 'h', '文科': 'h', '文': 'h', '综合': 'g', '综合改革': 'g' }[String(c || '').trim()] || (kind === 'general' && !String(c || '').trim() ? 'g' : ''));
// 各省各科类的考生人数：换算百分位用（来自本项目 data/gaokao 的省份表）
const provData = {};
for (const f of ['provinces_part1.json', 'provinces_part2.json']) {
  for (const p of JSON.parse(fs.readFileSync(path.join(root, 'data', 'gaokao', f), 'utf8')).provinces) provData[p.name] = p;
}
const candOf = (name, tid) => { const p = provData[name]; const t = p && (p.tracks || []).find(x => x.id === tid); return (t && t.candidates) || (p && p.candidatesTotal) || 0; };
// 投档线齐全的省份：用它们算每所学校在各科类考生里的录取百分位，给仍然缺的学校估算
const REF = { p: ['河北', '江苏', '辽宁', '吉林', '内蒙古', '重庆', '贵州'], h: ['河北', '江苏', '辽宁', '吉林', '内蒙古', '重庆', '贵州'], g: ['山东', '上海', '浙江'] };
// 同一个省四个年份合并，每个学校取年份最新的那一行（这套数据单看一年，有的省缺不少学校）
const YEARS = [['a2025', 2025], ['a2024', 2024], ['a2023', 2023], ['a2022', 2022]];
const SPECIAL = /专项|提前|艺|体|定向|预科|民族班|较高收费/;
const stat = { provinces: 0, rows: 0, kept: 0, noRank: 0, filled: 0, overridden: 0, byYear: {} };
const all = {}; // 省份 → { dir, tracks: { 科类 id → { ck, cat, benke, zhuanke } } }
for (const [name, dir, kind] of PROV) {
  const def = kind === 'general' ? [['general', 'g']] : kind === 'phy' ? [['physics', 'p'], ['history', 'h']] : [['science', 'p'], ['arts', 'h']];
  const catName = {}, best = {}; // 科类|批次类|学校 → [学校, 最低分, 最低位次, 标记, 年份]
  for (const [folder, year] of YEARS) {
    const file = path.join(SRC, folder, dir + '.csv');
    if (!fs.existsSync(file)) continue;
    for (const r of parseCsv(fs.readFileSync(file, 'utf8'))) {
      stat.rows++;
      if (Array.isArray(r)) continue;
      let ck = catKey(r.category, kind);
      if (!ck) {
        // 老文件里科类一栏常常是空的：按选科要求判断，或者按人工确认的对应关系
        const req = String(r.subject_req || '');
        ck = /史|历史|文/.test(req) ? 'h' : /物|理/.test(req) ? 'p' : (manual.emptyCategoryTrack[name + ':' + year] || '');
      }
      const batch = String(r.batch || '');
      if (SPECIAL.test(batch)) continue;
      const cls = /专科|高职|二段/.test(batch) ? 'z' : /本科|本[一二]批?$|本[一二]|一段/.test(batch) ? 'b' : '';
      if (!ck || !cls) continue;
      const uname = normName(r.university_name);
      if (!uname || !/大学|学院|学校|分校|校区|职业|高等/.test(uname)) continue;
      if (!r.min_rank || !Number(r.min_rank)) { stat.noRank++; continue; }
      // 985 / 211 以软科的标签为准（数据集里有把西安电子科技大学标成 985 的），没有标签的学校才看数据集
      const tg = TAGS[stripName(r.university_name)], mo = moeInfo[stripName(r.university_name)] || {};
      const f985 = tg ? tg.indexOf('985') >= 0 : r.is_985 === '1', f211 = tg ? tg.indexOf('211') >= 0 : r.is_211 === '1';
      const flags = (f985 ? 1 : 0) | (f211 ? 2 : 0) | (r.school_nature === '民办' || (!r.school_nature && mo.nature === '民办') ? 4 : 0) | (r.school_nature === '中外合作办学' ? 8 : 0);
      const key = ck + '|' + cls + '|' + aliasOf(uname);
      const rank = Number(r.min_rank), score = Number(r.min_score) || 0;
      const b = best[key];
      // 年份越新越优先；同一年里取位次最靠后（最好进）的那个专业组
      if (!b || year > b[4] || (year === b[4] && rank > b[2])) best[key] = [aliasOf(uname), score, rank, flags, year];
      catName[ck] = String(r.category || '').trim() || (ck === 'p' ? '物理类' : ck === 'h' ? '历史类' : '综合');
    }
  }
  // 人工核对过的真实投档线（高考100 等公开的 2025 年投档表）优先于数据集
  const ov = manual.__overrides && manual.__overrides[name];
  if (ov) for (const tid of Object.keys(ov)) for (const sch of Object.keys(ov[tid])) {
    const [score, rank] = ov[tid][sch];
    const ck = tid === 'physics' ? 'p' : tid === 'history' ? 'h' : 'g';
    const key = ck + '|b|' + sch;
    const tg2 = TAGS[sch];
    const base = best[key] ? best[key][3] : (attrGuess(sch) | 32);
    const flags = tg2 ? ((base & ~3) | (tg2.indexOf('985') >= 0 ? 1 : 0) | (tg2.indexOf('211') >= 0 ? 2 : 0)) : base;
    best[key] = [sch, score, rank, flags | 32, 2025];
    stat.overridden++;
  }
  all[name] = { dir, tracks: {} };
  for (const [tid, ck] of def) {
    const benke = [], zhuanke = [];
    for (const k of Object.keys(best)) {
      if (k.indexOf(ck + '|') !== 0) continue;
      const v = best[k];
      (k.split('|')[1] === 'b' ? benke : zhuanke).push(v);
      stat.byYear[v[4]] = (stat.byYear[v[4]] || 0) + 1;
    }
    if (benke.length + zhuanke.length) { stat.kept += benke.length + zhuanke.length; all[name].tracks[tid] = { ck, cat: catName[ck] || (ck === 'p' ? '物理类' : ck === 'h' ? '历史类' : '综合'), benke, zhuanke }; }
  }
  if (!Object.keys(all[name].tracks).length) { console.log('没有可用科类：' + name); delete all[name]; continue; }
  stat.provinces++;
}
function attrGuess(name) { return /清华|北京大学|复旦|上海交通大学|浙江大学|南京大学|中国科学技术大学|哈尔滨工业大学|西安交通大学|北京航空航天大学|北京理工大学|中国人民大学|武汉大学|华中科技大学|中山大学|四川大学|山东大学|南开大学|天津大学|东南大学|同济大学|厦门大学|中南大学|吉林大学|大连理工大学|电子科技大学|西北工业大学|华东师范大学|华南理工大学|重庆大学|中国农业大学|湖南大学|东北大学|兰州大学|中国海洋大学|国防科技大学|中央民族大学|西北农林科技大学/.test(name) ? 1 : /211/.test(name) ? 2 : 0; }
// 百分位：学校 → 科类 → [在参考省里的 位次 ÷ 考生人数]；学校自己的属性（985/211/民办）也一起记下
const pct = {}, attr = {};
for (const ck of ['p', 'h', 'g']) for (const pn of REF[ck]) {
  const tr = all[pn] && all[pn].tracks; if (!tr) continue;
  for (const tid of Object.keys(tr)) {
    if (tr[tid].ck !== ck) continue;
    const cand = candOf(pn, tid);
    for (const cls of ['benke', 'zhuanke']) for (const s of tr[tid][cls]) {
      const key = s[0] + '|' + cls;
      (pct[key] = pct[key] || {})[ck] = (pct[key][ck] || []).concat(s[2] / Math.max(1, cand));
      attr[s[0]] = s[3];
    }
  }
}
const median = a => { const b = a.slice().sort((x, y) => x - y); return b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2; };
for (const name of Object.keys(all)) {
  const tracks = {};
  for (const tid of Object.keys(all[name].tracks)) {
    const t = all[name].tracks[tid], cand = candOf(name, tid);
    const out = { category: t.cat, benke: t.benke, zhuanke: t.zhuanke };
    // 各年合完、覆盖表也补不上的学校：按参考省份的录取百分位换算出位次（标 16 = 估算，年份 0，分数由运行时按位次反查）
    for (const cls of ['benke', 'zhuanke']) {
      if (!cand) continue;
      const have = new Set(out[cls].map(x => x[0]));
      const add = [];
      for (const key of Object.keys(pct)) {
        const sch = key.slice(0, key.lastIndexOf('|'));
        if (key.slice(key.lastIndexOf('|') + 1) !== cls || have.has(sch) || !pct[key][t.ck]) continue;
        add.push([sch, 0, Math.max(1, Math.round(median(pct[key][t.ck]) * cand)), (attr[sch] || 0) | 16, 0]);
      }
      out[cls] = out[cls].concat(add).sort((a, b) => b[2] - a[2]);
      stat.filled += add.length;
    }
    // 审核通过的用户补充（tools/review-schools.js 记在 manual.json 里）：原样带上，重建时不能丢
    for (const u of (manual.userLines || []).filter(x => x.province === name && x.track === tid)) {
      const arr = u.cls === 'zhuanke' ? out.zhuanke : out.benke;
      const i = arr.findIndex(x => x[0] === u.name), row = [u.name, u.score, u.rank, u.flags, u.year];
      if (i < 0) arr.push(row); else if (u.year >= arr[i][4]) arr[i] = row; else continue;
      arr.sort((a, b) => b[2] - a[2]);
    }
    tracks[tid] = out;
  }
  fs.writeFileSync(path.join(lineDir, all[name].dir + '.json'), JSON.stringify({ province: name, years: [2022, 2023, 2024, 2025], source: manual.lineSource, note: '每行是 [学校, 最低分, 最低位次, 标记, 年份]；标记 16 表示位次是按参考省份的录取百分位估算的，32 表示来自人工核对的公开投档表，分数为 0 的由运行时按位次反查', tracks }));
}

// ---------- 学校档案 ----------

// ---------- 学校档案 ----------
const total = json('bcur2026_total.json').data.rankings;
const cities = json('hugg.json');
const cityOf = Object.fromEntries(cities.city.map(c => [c.id, shortCity(c.name)]));
const uniCity = {};
for (const u of cities.university) uniCity[stripName(u.name)] = { city: cityOf[u.cid], nature: u.type, level: u.level };
const baoyan = Object.fromEntries(json('baoyan.json').map(x => [aliasOf(x.name), Number(String(x.rate).replace('%', '')) / 100]));
const sigOf = (name, type) => {
  const s = (manual.sig[name] || []).slice();
  if (type === '师范' && s.indexOf('TEACH') < 0) s.push('TEACH');
  return s.length ? s : undefined;
};
// 地名的短名：去掉「市」「地区」，自治州、盟只留前面的地名（延边朝鲜族自治州 → 延边）
function shortCity(c) { return String(c || '').replace(/\s+/g, '').replace(/市$|地区$/, '').replace(/(朝鲜族|彝族|白族|藏族|回族|哈萨克|苗族|侗族|土家族|傣族|傈僳族|壮族|蒙古族|羌族|哈尼族|布依族|景颇族|柯尔克孜|蒙古|藏|土族|回族|羌|黎族|苗族).*$/, '').replace(/盟$/, '').trim(); }
function shortProv(p) { return String(p || '').replace(/维吾尔|壮族|回族|自治区|特别行政区|省|市/g, ''); }

// 软科名次前 300 的，加上所有 985 / 211（它们大多在前 300 以内，西藏大学、石河子大学这类排在后面）
const isTop = x => Number(x.rankOverall) <= 300 || ((x.univTags || []).indexOf('985') >= 0 || (x.univTags || []).indexOf('211') >= 0);
const list = total.filter(isTop).sort((a, b) => Number(a.rankOverall) - Number(b.rankOverall));
const byRank = new Map(list.map(x => [aliasOf(x.univNameCn), x]));
const extras = manual.extraSchools.map(s => aliasOf(s));
const schools = [];
for (const r of list) {
  const name = aliasOf(r.univNameCn), info = uniCity[stripName(r.univNameCn)] || {}, m = moeInfo[stripName(r.univNameCn)] || {};
  const city = manual.cities[name] || info.city || m.city || manual.cityFallback[r.province] || '';
  const sub = /^[^\d]/.test(String(r.ranking)) ? String(r.ranking).replace(/^([^\d]+)(\d+)$/, (mm, x, y) => ({ 医: '医药类', 财: '财经类', 政: '政法类', 语: '语言类', 民: '民族类', 体: '体育类', 中医: '中医药类', 合作: '合作办学类' }[x] || x + '类') + '第 ' + y) : '';
  schools.push({
    name: normName(r.univNameCn), rk: Number(r.rankOverall), sc: Number(r.score) || null, prov: r.province, city, type: r.univCategory,
    tags: r.univTags || [], sub: sub || undefined,
    nature: manual.natures[name] || info.nature || m.nature || '',
    by: baoyan[name] != null ? baoyan[name] : undefined,
    sig: sigOf(name, r.univCategory), teams: manual.teams && manual.teams[name] || undefined, campus: manual.campus && manual.campus[name] || undefined,
    campusM: manual.campus && manual.campus[name] ? (manual.campusMonths && manual.campusMonths[name]) || undefined : undefined
  });
}
for (const name of extras) {
  if (byRank.has(name)) continue;
  const info = uniCity[name] || {}, m = moeInfo[name] || {};
  const city = manual.cities[name] || info.city || m.city || '';
  schools.push({ name, rk: null, sc: null, prov: m.prov || (city && provOfCityName(city)) || '', city, type: (manual.extraInfo[name] || {}).type || '', tags: (manual.extraInfo[name] || {}).tags || [], nature: manual.natures[name] || info.nature || m.nature || '',
    by: baoyan[name] != null ? baoyan[name] : undefined, sig: sigOf(name, (manual.extraInfo[name] || {}).type), teams: manual.teams && manual.teams[name] || undefined, campus: manual.campus && manual.campus[name] || undefined,
    campusM: manual.campus && manual.campus[name] ? (manual.campusMonths && manual.campusMonths[name]) || undefined : undefined });
}
// 审核通过的用户补充（tools/review-schools.js 写进 manual.json 的 userSchools）：原样带上
for (const s of manual.userSchools || []) if (!schools.some(x => x.name === s.name)) schools.push(Object.assign({ rk: null, sc: null, tags: [], nature: '' }, s));
function provOfCityName(city) { for (const p of moe) for (const u of p.schools) if (shortCity(u.city) === city) return shortProv(p.province); return ''; }

// ---------- 城市解析 ----------
// 顺序：手工补的 → 两份名单（教育部、旧名单）→ 校区括号里的地名 → 母体学校 → 校名里的地名 → 省份的省会（标为推测）
const gazetteer = Array.from(new Set(Object.keys(moeInfo).map(k => moeInfo[k].city).concat(Object.values(cityOf)).filter(Boolean).map(shortCity))).filter(c => c.length >= 2).sort((x, y) => y.length - x.length);
const PROV_NAMES = Array.from(new Set(moe.map(p => shortProv(p.province)))).filter(Boolean);
const cityIndex = {}, cityGuess = {}, cityProv = {};
// 城市 → 省份：直辖市归自己，其余看名单里这所城市下哪一省的学校最多（西藏民族大学在咸阳，咸阳不能因此记成西藏）
{
  const cnt = {};
  for (const p of moe) for (const u of p.schools) { const c = shortCity(u.city); if (!c) continue; cnt[c] = cnt[c] || {}; cnt[c][shortProv(p.province)] = (cnt[c][shortProv(p.province)] || 0) + 1; }
  for (const c of Object.keys(cnt)) cityProv[c] = /^(北京|上海|天津|重庆)$/.test(c) ? c : Object.keys(cnt[c]).sort((a, b) => cnt[c][b] - cnt[c][a])[0];
}
for (const k of Object.keys(uniCity)) if (uniCity[k].city) { const n = normName(k); if (!cityIndex[n]) cityIndex[n] = uniCity[k].city; }
for (const k of Object.keys(moeInfo)) { const n = normName(k); if (moeInfo[k].city && (!cityIndex[n] || /州$|盟$|地区$/.test(cityIndex[n]) && !/州$|盟$|地区$/.test(moeInfo[k].city))) cityIndex[n] = moeInfo[k].city; }
Object.assign(cityIndex, manual.cities);
for (const sch of schools) if (sch.city) { cityIndex[sch.name] = sch.city; }
const IGNORE = /^(较高收费|软件类|中外合作.*|民族团结.*|加试.*|应用科技学院|办学地点.*| .*组.*|.*组.*|其他|本部|校本部)$/;
function resolveCity(raw) {
  // 名字末尾带「·」之类杂质的，去掉再查
  const name = normName(raw).replace(/·.*$/, ''), key = stripName(raw).replace(/·.*$/, '');
  if (manual.cities[name] || manual.cities[key]) return { city: manual.cities[name] || manual.cities[key], how: 'manual' };
  // 校区优先：名单里常把分校区并进本部、记成本部的城市，所以括号里的地名能对上就用它
  const mm = name.match(/^(.+?)\((.+)\)$/);
  if (mm && !IGNORE.test(mm[2])) {
    const inner = mm[2];
    if (manual.campusCities && manual.campusCities[inner]) return { city: manual.campusCities[inner], how: 'manual-campus' };
    const place = inner.replace(/校区|分校|学院|办学点|$/, '').replace(/校区|分校|学院/g, '');
    if (gazetteer.indexOf(place) >= 0 && !PROV_NAMES.some(p => place.indexOf(p) === 0)) return { city: place, how: 'campus' };
  }
  if (cityIndex[name] || cityIndex[key]) return { city: cityIndex[name] || cityIndex[key], how: 'list' };
  if (mm) {
    const base = mm[1];
    if (cityIndex[base] || cityIndex[stripName(base)]) return { city: cityIndex[base] || cityIndex[stripName(base)], how: 'base' };
  }
  // 不带括号的校区名（哈尔滨工业大学威海、东北大学秦皇岛分校）：校名里靠后的地名
  const tail = key.replace(/^.*?大学|^.*/, '');
  const campusTail = key.match(/大学(.{2,6}?)(校区|分校|学院)$/);
  if (campusTail && gazetteer.indexOf(campusTail[1]) >= 0 && !PROV_NAMES.some(p => campusTail[1].indexOf(p) === 0)) return { city: campusTail[1], how: 'campus' };
  // 校名里（前六个字）出现的地名，最长的优先；省份名不算
  const head = key.slice(0, 7);
  const hit = gazetteer.find(c => c.length >= 2 && head.indexOf(c) >= 0);
  if (hit && !(PROV_NAMES.length && PROV_NAMES.indexOf(hit) >= 0)) return { city: hit, how: 'name' };
  const prov = PROV_NAMES.find(p => key.indexOf(p) === 0);
  if (prov && manual.cityFallback[prov]) { cityGuess[name] = manual.cityFallback[prov]; return { city: manual.cityFallback[prov], how: 'guess', prov }; }
  return { city: '', how: 'none' };
}
// 投档线里出现过的每一所学校都解析一遍，结果存进档案，运行时直接查
const howCount = {};
const names = new Set(schools.map(x => x.name));
for (const f of fs.readdirSync(lineDir)) {
  const d = JSON.parse(fs.readFileSync(path.join(lineDir, f), 'utf8'));
  for (const tid of Object.keys(d.tracks)) for (const r of d.tracks[tid].benke.concat(d.tracks[tid].zhuanke)) names.add(r[0]);
}
for (const n of names) {
  const res = resolveCity(n);
  howCount[res.how] = (howCount[res.how] || 0) + 1;
  if (res.city) cityIndex[n] = res.city; else if (!cityIndex[n]) cityIndex[n] = '';
}
// 档案里自己的城市也过一遍：没有城市的或者和名单对不上的，按上面的办法补
for (const sch of schools) {
  if (!sch.city || !gazetteer.some(c => c === sch.city) && !/^(北京|上海|天津|重庆)$/.test(sch.city)) {
    const res = resolveCity(sch.name);
    if (res.city && res.how !== 'guess') sch.city = res.city;
    else if (!sch.city && res.prov) sch.city = res.city;
  }
  if (sch.city && !cityProv[sch.city]) { const p = provOfCityName(sch.city); if (p) cityProv[sch.city] = p; }
  cityIndex[sch.name] = sch.city;
}
for (const s of schools) if (!s.prov && s.city && cityProv[s.city]) s.prov = cityProv[s.city];
// 办在外省的学校（西藏民族大学在陕西咸阳、河北工业大学在天津）：prov 记学校实际所在的省，主管部门所在的省记在 provOf，
// 不然页面上会出现「西藏 · 咸阳」这种省份和城市对不上的写法
for (const s of schools) if (s.city && cityProv[s.city] && cityProv[s.city] !== s.prov) { s.provOf = s.prov; s.prov = cityProv[s.city]; }
const out = {
  meta: { rankingYear: 2026, rankingSource: manual.rankingSource, baoyanSource: manual.baoyanSource, citySource: manual.citySource + '；2021 年以后升格、转设、更名的学校按校名里的地名和校区名推断，最常见的一批手工补', sigSource: manual.sigSource, lineYear: 2025, lineSource: manual.lineSource, generated: new Date().toISOString().slice(0, 10), count: schools.length },
  tagDefs: manual.tagDefs, schools, cities: cityIndex, cityGuess, cityProv
};
fs.writeFileSync(path.join(outDir, 'schools.json'), JSON.stringify(out));
console.log('投档线：' + stat.provinces + ' 个省，' + stat.rows + ' 行，保留 ' + stat.kept + ' 条，缺位次 ' + stat.noRank + '，覆盖表 ' + stat.overridden);
console.log('学校档案：' + schools.length + ' 所（软科前 300 名 ' + list.filter(x => Number(x.rankOverall) <= 300).length + ' 所，另有 985 / 211 ' + list.filter(x => Number(x.rankOverall) > 300).length + ' 所排在 300 名以后）；缺城市的 ' + schools.filter(x => !x.city).length + ' 所');
const unresolved = Object.keys(cityIndex).filter(k => !cityIndex[k]);
console.log('城市解析：' + Object.keys(howCount).map(k => k + ' ' + howCount[k]).join(' · ') + '；解析不出 ' + unresolved.length + ' 所：' + unresolved.slice(0, 30).join(' '));
const guessList = Object.keys(cityGuess);
console.log('按省份推断的（城市是省会，只用于定档）' + guessList.length + ' 所：' + guessList.slice(0, 30).join(' '));
console.log('有特色的学校 ' + schools.filter(s => s.sig).length + ' 所，有校园景致的 ' + schools.filter(s => s.campus).length + ' 所，有保研率的 ' + schools.filter(s => s.by != null).length + ' 所');

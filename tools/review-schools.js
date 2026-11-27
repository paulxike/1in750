// 审核学校补充：node tools/review-schools.js
// 首页「看看有没有你的学校」搜不到时，用户填的表存在 tools/src/universities/submitted/ 里，一份文件一所学校。
// 这个脚本把它们列出来、逐项核对；通过的写进 data/universities/，并记进 manual.json，以后重建数据时不会丢。
//   node tools/review-schools.js                  列出待审核的补充和核对结果
//   node tools/review-schools.js --show 3         看第 3 份的全文（也可以写 id 或校名）
//   node tools/review-schools.js --add 3          通过：写进档案和投档线，文件移到 approved/
//   node tools/review-schools.js --reject 3 原因  退回：文件移到 rejected/，记下原因
//   node tools/review-schools.js --remove 校名    撤销以前通过的用户补充
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const udir = path.join(__dirname, 'src', 'universities');
const dirs = { pending: path.join(udir, 'submitted'), approved: path.join(udir, 'approved'), rejected: path.join(udir, 'rejected') };
const dataDir = path.join(root, 'data', 'universities');
const linesDir = path.join(dataDir, 'lines');
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const today = () => new Date().toISOString().slice(0, 10);

const S = read(path.join(dataDir, 'schools.json'));
const manualPath = path.join(udir, 'manual.json');
const manualText = fs.readFileSync(manualPath, 'utf8');
const manual = JSON.parse(manualText);
const normName = s => String(s || '').replace(/[（]/g, '(').replace(/[）]/g, ')').replace(/\s+/g, '').trim();
const stripName = s => normName(s).replace(/[()]/g, '');
const shortProv = p => String(p || '').replace(/维吾尔|壮族|回族|自治区|特别行政区|省|市/g, '');
const normCity = c => String(c || '').replace(/\s+/g, '').replace(/(市|地区|盟)$/, '').trim();
const TYPES = ['综合', '理工', '师范', '财经', '政法', '医药', '中医药', '农业', '林业', '民族', '语言', '体育', '艺术', '其它'];
const USER = 64;   // 投档线行里的标记位：用户补充、审核通过（16 是估算，32 是人工核对的公开投档表）

// 参照：教育部名单、软科总榜、现有的投档线、各省的满分和考生人数
const moeByName = {};
for (const p of read(path.join(udir, 'moe_list.json'))) for (const u of p.schools) { const k = stripName(u.name); if (!moeByName[k]) moeByName[k] = { city: u.city, prov: shortProv(p.province), nature: u.type, level: u.level }; }
const bcurByName = {};
for (const x of read(path.join(udir, 'bcur2026_total.json')).data.rankings) bcurByName[stripName(x.univNameCn)] = x;
const lineByProv = {};
for (const f of fs.readdirSync(linesDir).filter(x => x.endsWith('.json')).sort()) { const d = read(path.join(linesDir, f)); lineByProv[d.province] = { file: path.join(linesDir, f), data: d }; }
const gkByProv = {};
for (const f of ['provinces_part1.json', 'provinces_part2.json']) for (const p of read(path.join(root, 'data', 'gaokao', f)).provinces) gkByProv[p.name] = p;
// 三项国际排名的数据文件：学校已经在榜单上时，用户填的名次不采用
const rankFile = path.join(dataDir, 'rankings.json');
const RK = fs.existsSync(rankFile) ? read(rankFile) : null;
const RK_SETS = RK ? { the: new Set(RK.the.list.map(r => r[0])), us: new Set(RK.usnews.list.map(r => r[0])), esi: new Set(RK.esi.list.map(r => r[1])) } : null;
function ranked(name) {
  if (!RK_SETS) return null;
  const n = normName(name).replace(/[（）]/g, m => m === '（' ? '(' : ')');
  const k = (RK.alias && RK.alias[n]) || n;
  const hit = which => { if (RK_SETS[which].has(k)) return true; for (const m of Object.keys(RK.merged || {})) if (RK.merged[m].indexOf(k) >= 0 && RK_SETS[which].has(m)) return true; return false; };
  const r = { the: hit('the'), us: hit('us'), esi: hit('esi') };
  return r.the || r.us || r.esi ? r : null;
}
const THIS_YEAR = new Date().getFullYear();
const fmt = n => Number(n).toLocaleString('zh-CN');
const flagsOf = s => ((s.tags || []).indexOf('985') >= 0 ? 1 : 0) | ((s.tags || []).indexOf('211') >= 0 ? 2 : 0) | (s.nature === '民办' ? 4 : 0) | (s.nature === '中外合作办学' ? 8 : 0);
const sigName = t => (S.tagDefs[t] || {}).name || t;

function loadDir(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => {
    const file = path.join(dir, f);
    try { return Object.assign({ _file: file }, read(file)); }
    catch (e) { return { _file: file, _broken: e.message, name: f }; }
  });
}
const pending = () => loadDir(dirs.pending).map((d, i) => Object.assign({ _n: i + 1 }, d));

// 逐项核对：warn 是要人看一眼的，info 是查到的参照
function check(doc) {
  const warn = [], info = [], name = normName(doc.name);
  if (S.schools.some(s => s.name === name)) warn.push('档案里已经有这所学校：--add 只补空着的字段，不覆盖已有的');
  const mo = moeByName[stripName(name)];
  if (mo) {
    info.push('教育部名单：' + mo.prov + ' · ' + normCity(mo.city) + ' · ' + (mo.nature || '性质未注明') + ' · ' + (mo.level || '层次未注明'));
    if (shortProv(doc.prov) !== mo.prov) warn.push('省份和教育部名单不一样：填的是「' + doc.prov + '」，名单里是「' + mo.prov + '」');
    if (normCity(doc.city) !== normCity(mo.city)) warn.push('城市和教育部名单不一样：填的是「' + doc.city + '」，名单里是「' + normCity(mo.city) + '」');
    if (doc.nature && mo.nature && doc.nature !== mo.nature) warn.push('办学性质和教育部名单不一样：填的是「' + doc.nature + '」，名单里是「' + mo.nature + '」');
    if (doc.level === 'zhuanke' && mo.level === '本科') warn.push('填的是高职专科，教育部名单里是本科');
    if (doc.level === 'benke' && mo.level === '专科') warn.push('填的是本科，教育部名单里是专科');
  } else warn.push('教育部全国高等学校名单里没有这个名字（更名、新设或校区要人工核对）');
  const bc = bcurByName[stripName(name)];
  const elite = (doc.tags || []).filter(t => t === '985' || t === '211');
  if (bc) {
    info.push('软科 2026 总榜第 ' + bc.rankOverall + ' 名 · ' + ((bc.univTags || []).join(' / ') || '没有标签') + ' · ' + bc.univCategory);
    if (doc.rk != null && Math.round(doc.rk) !== Number(bc.rankOverall)) warn.push('软科名次和榜单不一样：填的是 ' + doc.rk + '，榜单上是 ' + bc.rankOverall);
    for (const t of elite) if ((bc.univTags || []).indexOf(t) < 0) warn.push('填了 ' + t + '，软科给这所学校的标签里没有');
    if (doc.rk == null && !S.schools.some(s => s.name === name)) info.push('没有填软科名次；--add 会采用榜单上的第 ' + bc.rankOverall + ' 名');
  } else {
    if (doc.rk != null) warn.push('填的软科名次 ' + doc.rk + '，在软科 2026 总榜（816 所）里查不到这所学校');
    for (const t of elite) warn.push('填了 ' + t + '，但软科 2026 总榜里查不到这所学校，没法核对');
  }
  if (doc.rk != null && !(doc.rk >= 1 && doc.rk <= 1000)) warn.push('软科名次应在 1 到 1000 之间');
  if (doc.by != null && !(doc.by >= 0 && doc.by <= 80)) warn.push('保研率应在 0 到 80 之间（百分数）');
  if (TYPES.indexOf(doc.type) < 0) info.push('类型「' + doc.type + '」不在现有的类型里，模拟里按「各专业都还算对口」处理');
  for (const t of doc.sig || []) if (!S.tagDefs[t]) warn.push('特色标签 ' + t + ' 没有定义，不会采用');
  for (const k of Object.keys(doc.teams || {})) if ((doc.sig || []).indexOf(k) < 0) info.push('战队名「' + doc.teams[k] + '」对应的「' + sigName(k) + '」没有勾选，不会采用');
  // 三项国际排名
  if (doc.rkThe && !/^\d{1,4}(–\d{1,4})?\+?$/.test(doc.rkThe)) warn.push('泰晤士的名次写法不对：「' + doc.rkThe + '」，应是 351–375 或 1501+ 这样的');
  if (doc.rkUsnews != null && !(doc.rkUsnews >= 1 && doc.rkUsnews <= 3000)) warn.push('U.S. News 的全球排名应在 1 到 3000 之间');
  if (doc.esi1 != null && !(doc.esi1 >= 0 && doc.esi1 <= 22)) warn.push('ESI 前 1% 的学科数应在 0 到 22 之间');
  const rk = ranked(name);
  if (rk) info.push('三项国际排名的名单里已经有这所学校（' + ['the:泰晤士', 'us:U.S. News', 'esi:ESI'].filter(x => rk[x.split(':')[0]]).map(x => x.split(':')[1]).join('、') + '）：--add 以名单为准，不采用填的名次');
  for (const t of doc.tags || []) if (['985', '211', '双一流'].indexOf(t) < 0) warn.push('标签「' + t + '」不是 985 / 211 / 双一流，不会采用');
  for (const l of doc.lines || []) {
    const lf = lineByProv[l.prov], t = lf && lf.data.tracks[l.track];
    const where = '投档线（' + (l.prov || '省份没填') + ' · ' + (t ? t.category : l.track || '科类没填') + (l.cls === 'zhuanke' ? '专科批' : '本科批') + '）：';
    if (!lf) { warn.push(where + '这个省没有投档线文件'); continue; }
    if (!t) { warn.push(where + '这个省没有「' + l.track + '」这个科类'); continue; }
    if (!(l.year >= 2020 && l.year <= THIS_YEAR)) warn.push(where + '年份应在 2020 到 ' + THIS_YEAR + ' 之间');
    const gp = gkByProv[l.prov], fm = (gp && gp.fullMark) || 750;
    if (l.score != null && !(l.score >= 0 && l.score <= fm)) warn.push(where + '分数应在 0 到 ' + fm + ' 之间');
    if (!(l.rank >= 1)) { warn.push(where + '位次要大于 0'); continue; }
    const gt = gp && (gp.tracks || []).find(x => x.id === l.track), cand = (gt && gt.candidates) || (gp && gp.candidatesTotal) || 0;
    if (cand && l.rank > cand * 1.05) warn.push(where + '位次 ' + fmt(l.rank) + ' 超过了 ' + gt.name + '的考生人数（约 ' + fmt(cand) + '）');
    else info.push(l.prov + ' ' + (t.category || l.track) + ' · ' + (l.cls === 'zhuanke' ? '专科批' : '本科批') + '：' + (l.year || THIS_YEAR) + ' 年最低 ' + (l.score > 0 ? l.score + ' 分、' : '') + '第 ' + fmt(l.rank) + ' 名' + (cand ? '，约在全省前 ' + (l.rank / cand * 100).toFixed(1) + '%' : ''));
    const have = t[l.cls === 'zhuanke' ? 'zhuanke' : 'benke'].find(r => r[0] === name);
    if (have) warn.push(where + '已经有这所学校（' + (have[4] || '估算') + ' 年，第 ' + fmt(have[2]) + ' 名）；--add ' + ((l.year || 0) >= (have[4] || 0) ? '会换成这一条' : '保留年份更新的那一条'));
  }
  return { warn, info };
}

function head(doc) {
  const bits = [doc.prov, doc.city, doc.type, doc.nature, doc.level === 'zhuanke' ? '高职专科' : '本科'].filter(Boolean).join(' · ');
  return (doc.name || '(没有校名)') + (bits ? '　　' + bits : '');
}
function summary(doc, c) {
  const out = [];
  out.push('    标签：' + ((doc.tags || []).join(' / ') || '—') + '　软科：' + (doc.rk != null ? '第 ' + doc.rk + ' 名' : '—') + '　保研率：' + (doc.by != null ? doc.by + '%' : '—'));
  const sig = (doc.sig || []).map(t => sigName(t) + (doc.teams && doc.teams[t] ? '（' + doc.teams[t] + '）' : ''));
  if (sig.length || doc.clubs) out.push('    特色：' + sig.concat(doc.clubs ? [doc.clubs] : []).join('；'));
  if (doc.campus) out.push('    校园：' + doc.campus);
  if (doc.rkThe || doc.rkUsnews != null || doc.esi1 != null) out.push('    国际排名：泰晤士 ' + (doc.rkThe || '—') + '　U.S. News ' + (doc.rkUsnews != null ? '全球第 ' + doc.rkUsnews + ' 名' : '—') + '　ESI 前 1% 学科 ' + (doc.esi1 != null ? doc.esi1 + ' 个' : '—'));
  out.push('    投档线：' + ((doc.lines || []).length ? doc.lines.length + ' 条' : '没有填'));
  out.push('    出处：' + (doc.source || '没有填') + (doc.note ? '　备注：' + String(doc.note).slice(0, 80) + (String(doc.note).length > 80 ? '……' : '') : ''));
  out.push('    核对：' + (c.warn.length ? c.warn.length + ' 处要人看一眼' : '没有发现问题'));
  for (const w of c.warn) out.push('      ！ ' + w);
  for (const i of c.info) out.push('      · ' + i);
  return out.join('\n');
}
const pick = key => {
  const list = pending();
  if (/^\d+$/.test(key)) return list[Number(key) - 1];
  const k = normName(key);
  return list.find(d => d.id === key) || list.find(d => normName(d.name) === k);
};
const move = (doc, toDir, extra) => {
  fs.mkdirSync(toDir, { recursive: true });
  const target = path.join(toDir, path.basename(doc._file));
  const body = Object.assign({}, doc, extra || {});
  for (const k of Object.keys(body)) if (k.charAt(0) === '_') delete body[k];
  fs.writeFileSync(target, JSON.stringify(body, null, 2) + '\n');
  fs.unlinkSync(doc._file);
  return target;
};
const bundle = () => {
  console.log('重新生成内置数据……');
  execFileSync(process.execPath, [path.join(__dirname, 'bundle-data.js')], { stdio: 'inherit' });
};
function saveManual() {
  // 照原来的排版写回去：缩进几个空格、结尾有没有换行
  const m = manualText.match(/^\{\r?\n( +)"/), eol = /\r\n/.test(manualText) ? '\r\n' : '\n';
  for (const k of ['userSchools', 'userLines']) if (Array.isArray(manual[k]) && !manual[k].length) delete manual[k];
  fs.writeFileSync(manualPath, JSON.stringify(manual, null, m ? m[1].length : undefined).replace(/\n/g, eol) + (/\r?\n$/.test(manualText) ? eol : ''));
}
function saveLine(prov) {
  const lf = lineByProv[prov];
  fs.writeFileSync(lf.file, JSON.stringify(lf.data));
}

// 通过：写进档案（schools.json）和投档线（lines/*.json），记进 manual.json
function add(doc) {
  const name = normName(doc.name), c = check(doc);
  if (c.warn.length) { console.log('有 ' + c.warn.length + ' 处要人看一眼，仍然写入：'); for (const w of c.warn) console.log('  ！ ' + w); }
  const clean = (v, max) => String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, max);
  const city = normCity(doc.city);
  // 明显不合理的数字不写进去（核对时已经提示过）
  const rk = doc.rk != null && doc.rk >= 1 && doc.rk <= 1000 ? Math.round(doc.rk) : null, by = doc.by != null && doc.by >= 0 && doc.by <= 80 ? Math.round(doc.by * 10) / 1000 : null;
  const prev = doc.prev && typeof doc.prev === 'object' ? doc.prev : {};
  let s = S.schools.find(x => x.name === name);
  const did = [];
  if (doc.rk != null && rk == null) did.push('软科名次 ' + doc.rk + ' 不在 1 到 1000 之间，没有采用');
  if (doc.by != null && by == null) did.push('保研率 ' + doc.by + '% 不在 0 到 80 之间，没有采用');
  // 软科名次和 985 / 211 以榜单为准；榜单里没有这所学校时，才用填的
  const bc = bcurByName[stripName(name)];
  const bcTags = bc ? (bc.univTags || []).filter(t => ['985', '211', '双一流'].indexOf(t) >= 0) : [];
  const wantTags = bc ? Array.from(new Set(bcTags.concat((doc.tags || []).filter(t => t === '双一流')))) : (doc.tags || []).filter(t => ['985', '211', '双一流'].indexOf(t) >= 0);
  const wantRk = bc ? Number(bc.rankOverall) : rk;
  if (!s) {
    s = { name, rk: wantRk, sc: null, prov: doc.prov, city, type: doc.type || '', tags: wantTags, nature: doc.nature || '', level: doc.level === 'zhuanke' ? 'zhuanke' : 'benke' };
    S.schools.push(s);
    did.push('新建档案' + (wantRk != null ? '，软科名次第 ' + wantRk + ' 名' + (bc && doc.rk != null && doc.rk !== wantRk ? '（以榜单为准）' : bc && doc.rk == null ? '（取自榜单）' : '') : ''));
  } else {
    if (prev.city == null) prev.city = S.cities[name] == null ? '' : S.cities[name];
    did.push('档案里已有，补上缺的字段');
  }
  const fill = (k, v, label) => { if (v != null && v !== '' && (s[k] == null || s[k] === '' || (Array.isArray(s[k]) && !s[k].length))) { s[k] = v; did.push('补了' + label); } };
  fill('type', doc.type, '类型'); fill('nature', doc.nature, '办学性质'); fill('prov', doc.prov, '省份');
  if (city && (!s.city || S.cityGuess[name])) { s.city = city; did.push('学校所在城市：' + city); }
  fill('rk', wantRk, '软科名次');
  fill('by', by, '保研率');
  const addAll = (k, vals, label) => { const nw = (vals || []).filter(v => (s[k] || []).indexOf(v) < 0); if (nw.length) { s[k] = (s[k] || []).concat(nw); did.push('加了' + label + '：' + nw.join('、')); } };
  addAll('tags', wantTags, '标签');
  addAll('sig', (doc.sig || []).filter(t => S.tagDefs[t]), '特色（' + (doc.sig || []).filter(t => S.tagDefs[t]).map(sigName).join('、') + '）');
  for (const k of Object.keys(doc.teams || {})) if (s.sig && s.sig.indexOf(k) >= 0 && clean(doc.teams[k], 40) && !(s.teams && s.teams[k])) { s.teams = s.teams || {}; s.teams[k] = clean(doc.teams[k], 40); did.push(sigName(k) + '的队伍名：' + s.teams[k]); }
  fill('clubs', clean(doc.clubs, 120), '其它社团与传统');
  fill('campus', clean(doc.campus, 80), '校园景致');
  if (ranked(name) && (doc.rkThe || doc.rkUsnews != null || doc.esi1 != null)) did.push('三项国际排名以名单为准，没有采用填的');
  else {
    if (!(doc.rkThe && !/^\d{1,4}(–\d{1,4})?\+?$/.test(doc.rkThe))) fill('rkThe', doc.rkThe, '泰晤士名次');
    fill('rkUsnews', doc.rkUsnews != null && doc.rkUsnews >= 1 && doc.rkUsnews <= 3000 ? doc.rkUsnews : null, 'U.S. News 名次');
    fill('esi1', doc.esi1 != null && doc.esi1 >= 0 && doc.esi1 <= 22 ? doc.esi1 : null, 'ESI 前 1% 学科数');
  }
  if (s.src !== 'user') { s.src = 'user'; s.added = today(); }
  s.source = clean(doc.source, 200) || s.source || '';
  if (city) { S.cities[name] = city; if (!S.cityProv[city]) S.cityProv[city] = doc.prov; if (S.cityGuess[name]) delete S.cityGuess[name]; }
  S.meta.count = S.schools.length;
  // 投档线：标记位和档案里的 985 / 211 / 民办保持一致
  const touched = new Set();
  const sync = pn => { const lf = lineByProv[pn]; for (const tid of Object.keys(lf.data.tracks)) for (const cls of ['benke', 'zhuanke']) for (const r of lf.data.tracks[tid][cls]) if (r[0] === name && (r[3] & 15) !== flagsOf(s)) { r[3] = (r[3] & ~15) | flagsOf(s); touched.add(pn); } };
  for (const l of doc.lines || []) {
    const lf = lineByProv[l.prov], t = lf && lf.data.tracks[l.track];
    if (!t || !(l.rank >= 1)) continue;
    const cls = l.cls === 'zhuanke' ? 'zhuanke' : 'benke', arr = t[cls];
    const row = [name, l.score > 0 ? Math.round(l.score) : 0, Math.round(l.rank), flagsOf(s) | USER, l.year || S.meta.lineYear];
    const i = arr.findIndex(r => r[0] === name);
    if (i < 0) { arr.push(row); did.push('投档线：' + l.prov + (t.category || l.track) + (cls === 'zhuanke' ? '专科批' : '本科批') + '加了 ' + row[4] + ' 年的一条（第 ' + fmt(row[2]) + ' 名）'); }
    else if (row[4] >= (arr[i][4] || 0)) { prev.rows = prev.rows || []; prev.rows.push({ prov: l.prov, track: l.track, cls, row: arr[i] }); arr[i] = row; did.push('投档线：' + l.prov + (t.category || l.track) + (cls === 'zhuanke' ? '专科批' : '本科批') + '换成了 ' + row[4] + ' 年的一条'); }
    else did.push('投档线：' + l.prov + (t.category || l.track) + '已有更新的 ' + arr[i][4] + ' 年数据，保留');
    arr.sort((a, b) => b[2] - a[2]);
    touched.add(l.prov);
  }
  for (const pn of Object.keys(lineByProv)) sync(pn);
  if (touched.size) did.push('投档线的 985 / 211 / 民办标记和档案对齐');
  // 记进 manual.json，重建数据时原样带上
  manual.userSchools = (manual.userSchools || []).filter(x => x.name !== name);
  manual.userSchools.push(JSON.parse(JSON.stringify(s)));
  manual.userLines = (manual.userLines || []).filter(x => x.name !== name);
  for (const pn of Object.keys(lineByProv)) for (const tid of Object.keys(lineByProv[pn].data.tracks)) for (const cls of ['benke', 'zhuanke']) for (const r of lineByProv[pn].data.tracks[tid][cls]) if (r[0] === name && (r[3] & USER)) manual.userLines.push({ province: pn, track: tid, cls, name, score: r[1], rank: r[2], flags: r[3], year: r[4] });
  fs.writeFileSync(path.join(dataDir, 'schools.json'), JSON.stringify(S));
  for (const pn of touched) saveLine(pn);
  saveManual();
  const target = move(doc, dirs.approved, { added: today(), prev: Object.keys(prev).length ? prev : undefined });
  console.log('已通过：' + name);
  for (const d of did) console.log('  · ' + d);
  console.log('档案现在有 ' + S.schools.length + ' 所学校；文件移到 ' + path.relative(root, target).replace(/\\/g, '/'));
  bundle();
}

// 撤销以前通过的用户补充：删档案，去掉带 USER 标记的投档线，换回被替换的那一条
function remove(key) {
  const name = normName(key), s = S.schools.find(x => x.name === name);
  if (!s) return console.log('档案里没有「' + key + '」');
  if (s.src !== 'user') return console.log('「' + name + '」不是用户补充的学校，不能用这个命令删');
  const doc = loadDir(dirs.approved).find(d => normName(d.name) === name);
  const prev = (doc && doc.prev) || {};
  S.schools = S.schools.filter(x => x !== s);
  if (prev.city) S.cities[name] = prev.city; else delete S.cities[name];
  S.meta.count = S.schools.length;
  const touched = new Set(), restore = prev.rows || [];
  for (const pn of Object.keys(lineByProv)) for (const tid of Object.keys(lineByProv[pn].data.tracks)) for (const cls of ['benke', 'zhuanke']) {
    const arr = lineByProv[pn].data.tracks[tid][cls];
    if (!arr.some(r => r[0] === name)) continue;
    for (let i = arr.length - 1; i >= 0; i--) if (arr[i][0] === name && (arr[i][3] & USER)) { arr.splice(i, 1); touched.add(pn); }
    for (const r of restore) if (r.prov === pn && r.track === tid && r.cls === cls && !arr.some(x => x[0] === name)) { arr.push(r.row); touched.add(pn); }
    if (touched.has(pn)) arr.sort((a, b) => b[2] - a[2]);
  }
  manual.userSchools = (manual.userSchools || []).filter(x => x.name !== name);
  manual.userLines = (manual.userLines || []).filter(x => x.name !== name);
  fs.writeFileSync(path.join(dataDir, 'schools.json'), JSON.stringify(S));
  for (const pn of touched) saveLine(pn);
  saveManual();
  if (doc) move(doc, dirs.rejected, { rejectReason: '已撤销（--remove）', rejectedAt: new Date().toISOString() });
  console.log('已撤销：' + name + '。档案现在有 ' + S.schools.length + ' 所学校，改动 ' + touched.size + ' 个省的投档线文件');
  bundle();
}

const args = process.argv.slice(2), cmd = args[0] || '';
const USAGE = '用法见文件开头的说明：node tools/review-schools.js [--show 编号 | --add 编号 | --reject 编号 [原因] | --remove 校名]';
if (cmd === '--show') {
  const d = args[1] && pick(args[1]);
  if (!d) return console.log('找不到这份补充：' + args[1] + '\n' + USAGE);
  const body = Object.assign({}, d); for (const k of Object.keys(body)) if (k.charAt(0) === '_') delete body[k];
  console.log(JSON.stringify(body, null, 2));
} else if (cmd === '--add') {
  const d = args[1] && pick(args[1]);
  if (!d) return console.log('找不到这份补充：' + args[1]);
  if (d._broken) return console.log('这个文件读不出来（不是合法的 JSON）：' + d._broken + '\n  ' + d._file);
  add(d);
} else if (cmd === '--reject') {
  const d = args[1] && pick(args[1]);
  if (!d) return console.log('找不到这份补充：' + args[1]);
  const target = move(d, dirs.rejected, { rejectReason: args.slice(2).join(' ') || '没有写原因', rejectedAt: new Date().toISOString() });
  console.log('已退回「' + (d.name || '') + '」，文件移到 ' + path.relative(root, target).replace(/\\/g, '/'));
} else if (cmd === '--remove') {
  if (!args[1]) return console.log('要写校名：node tools/review-schools.js --remove 校名');
  remove(args[1]);
} else if (!cmd) {
  const list = pending(), approved = loadDir(dirs.approved), rejected = loadDir(dirs.rejected);
  console.log('待审核的学校补充 ' + list.length + ' 份（' + path.relative(root, dirs.pending).replace(/\\/g, '/') + '/）\n');
  if (!list.length) console.log('  没有待审核的。\n');
  for (const d of list) {
    if (d._broken) { console.log('#' + d._n + '  ' + path.basename(d._file) + '　读不出来：' + d._broken + '\n'); continue; }
    console.log('#' + d._n + '  ' + head(d) + '　　' + (d.submittedAt ? new Date(d.submittedAt).toLocaleString('zh-CN', { hour12: false }) : '') + (d.id ? '　id ' + d.id : ''));
    console.log(summary(d, check(d)) + '\n');
  }
  if (list.length) console.log('通过：node tools/review-schools.js --add 编号　　退回：--reject 编号 原因　　看全文：--show 编号\n');
  const added = S.schools.filter(s => s.src === 'user');
  console.log('数据库里来自用户补充的学校 ' + added.length + ' 所：' + (added.map(s => s.name + '（' + s.added + '）').join('、') || '没有'));
  console.log('已退回 ' + rejected.length + ' 份' + (rejected.length ? '：' + rejected.map(d => d.name + '（' + (d.rejectReason || '没有写原因') + '）').join('、') : ''));
  console.log('approved/ 里 ' + approved.length + ' 份，档案 ' + S.schools.length + ' 所（其中用户补充 ' + added.length + ' 所）');
} else console.log(USAGE);

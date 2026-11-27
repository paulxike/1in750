// 三项国际排名：node tools/build-rankings.js
// 把 tools/src/universities/rankings/ 下的三份源文件（泰晤士、U.S. News、科睿唯安 ESI）整理成 data/universities/rankings.json。
// 每所学校一个数组，文件小，站点启动时现建索引（engine.js 的 W.rankOf）。各项的出处和核对办法写在源文件的 meta 里。
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const src = path.join(__dirname, 'src', 'universities', 'rankings');
const rd = f => JSON.parse(fs.readFileSync(path.join(src, f), 'utf8'));
const the = rd('the_2027.json'), us = rd('usnews_2026_2027.json'), esi = rd('esi_2026_11.json');

// 榜单上的写法 → 站点里的校名（更名前的旧名，或者另一种叫法）
const ALIAS = { '徐州医学院': '徐州医科大学', '浙江树人大学': '浙江树人学院', '新乡医科大学': '新乡医学院', '长沙大学': '长沙学院', '杭州城市大学': '浙大城市学院' };
// 两地办学在榜单上合并成一行：榜单上的校名 → 站点里的几所学校
const MERGED = { '中国地质大学': ['中国地质大学(武汉)', '中国地质大学(北京)'], '中国石油大学': ['中国石油大学(北京)', '中国石油大学(华东)'], '中国矿业大学': ['中国矿业大学', '中国矿业大学(北京)'] };

const d = new Date();
const today = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x, i) => i ? String(x).padStart(2, '0') : x).join('-');
const S = JSON.parse(fs.readFileSync(path.join(root, 'data', 'universities', 'schools.json'), 'utf8'));
const prof = new Set(S.schools.map(s => s.name));
// 自检：三份名单里各自有没有重名；并列和区间的写法对不对
const dup = (rows, k) => { const seen = {}; for (const r of rows) seen[r[k]] = (seen[r[k]] || 0) + 1; return Object.keys(seen).filter(x => seen[x] > 1); };
const problems = [];
for (const [label, rows] of [['泰晤士', the.rows], ['ESI', esi.rows]]) { const z = dup(rows, 'n'); if (z.length) problems.push(label + ' 名单里有重名：' + z.join('、')); }
// U.S. News 的名单里有三所学校出现了两次（华东交通大学是重复行，吉林大学、江苏科技大学大概是两个校区或独立学院被写成同一个名字）：取名次靠前的那一行
const usDup = dup(us.rows, 'n');
const usRows = us.rows.filter((r, i) => us.rows.findIndex(x => x.n === r.n) === i);
for (const r of the.rows) if (!/^\d{1,4}(–\d{1,4})?$|^\d+\+$/.test(r.r)) problems.push('泰晤士的名次写法不对：' + r.n + ' ' + r.r);
for (const r of usRows) if (!(r.g >= 1 && r.g <= 3000)) problems.push('U.S. News 的全球名次不对：' + r.n + ' ' + r.g);
for (const r of esi.rows) if (!(r.f1 >= r.f1k && r.f1k >= r.f1w && r.f1 <= 22)) problems.push('ESI 的学科数不自洽：' + r.n + ' ' + r.f1 + '/' + r.f1k + '/' + r.f1w);
const rankOf = {};
for (const r of esi.rows) rankOf[r.r] = r.n;
const esiOf = {}; for (const r of esi.rows) esiOf[r.n] = r;
if (esi.rows.length !== 561 || Object.keys(rankOf).length !== 561) problems.push('ESI 应有 561 行、名次 1～561 各一行');
const sum = k => esi.rows.reduce((a, r) => a + r[k], 0);
if (sum('f1k') !== 535 || sum('f1w') !== 73) problems.push('ESI 前 1‰ 合计 ' + sum('f1k') + '、前万分之一合计 ' + sum('f1w') + '，与报道的 535、73 不一致');

const out = {
  meta: {
    generated: today,
    note: '三项国际排名里中国内地高校的数据。the、usnews、esi 各是一个数组，每项一所学校；alias 是榜单上的写法到站点校名的对照；merged 是两地办学在榜单上合并成一行的学校。只用来显示，不参与模拟。',
    caution: [
      '南方科技大学在 ESI 表里是 18 个前 1% 学科，学校官网同一天写的是 8 个；照表记下，前 1‰（4 个）两边一致。',
      'U.S. News 的完整名单只有排行榜网一个文字来源，前 11 名另与上海交通大学、教育在线的报道核对一致；官网从这边连不上。',
      'U.S. News 的名单里 ' + (usDup.join('、') || '没有学校') + ' 出现了两次，取名次靠前的那一行。'
    ],
    sources: { the: the.meta, usnews: us.meta, esi: esi.meta }
  },
  the: { edition: the.meta.edition, released: the.meta.released, list: the.rows.map(r => [r.n, r.r, r.tie ? 1 : 0, r.s || '']) },
  usnews: { edition: us.meta.edition, released: us.meta.released, list: usRows.map(r => [r.n, r.g, r.i, r.s]) },
  esi: { period: esi.meta.period, dataRange: esi.meta.dataRange, released: esi.meta.released, list: esi.rows.map(r => [r.r, r.n, r.g, r.f1, r.f1k, r.f1w, r.p, r.c, r.h, r.top && r.top.length ? r.top : null]) },
  alias: ALIAS,
  merged: MERGED
};
if (problems.length) { for (const p of problems) console.error('  ！ ' + p); process.exit(1); }
fs.writeFileSync(path.join(root, 'data', 'universities', 'rankings.json'), JSON.stringify(out));
const n = (list, at) => list.filter(r => prof.has(ALIAS[r[at]] || r[at])).length;
console.log('已生成 data/universities/rankings.json：泰晤士 ' + out.the.list.length + ' 所、U.S. News ' + out.usnews.list.length + ' 所、ESI ' + out.esi.list.length + ' 所');
console.log('其中在 458 所档案里的：泰晤士 ' + n(out.the.list, 0) + '、U.S. News ' + n(out.usnews.list, 0) + '、ESI ' + n(out.esi.list, 1) + '（另有两地办学合并的 ' + Object.keys(MERGED).length + ' 行）');
console.log('ESI 合计：前 1% ' + sum('f1') + ' 个、前 1‰ ' + sum('f1k') + ' 个、前万分之一 ' + sum('f1w') + ' 个');

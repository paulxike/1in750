// 无界面批量模拟：node tools/simulate.js [段数]
// 用自动抉择跑完 N 段人生，输出分布，用来查逻辑错误和做校准检查。
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const N = Number(process.argv[2]) || 200;

const sandbox = {
  console, setTimeout, clearTimeout,
  performance: { now: () => 0 },
  requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
  navigator: {}, location: { href: '' },
  document: { addEventListener() {}, getElementById() { return null; }, querySelectorAll() { return []; }, createElement() { return { style: {}, classList: { add() {} }, setAttribute() {}, appendChild() {} }; } },
  localStorage: { getItem() { return null; }, setItem() {} }
};
sandbox.window = sandbox;
sandbox.fetch = async url => {
  const file = path.join(root, 'site', url);
  return { ok: fs.existsSync(file), json: async () => JSON.parse(fs.readFileSync(file, 'utf8')) };
};
vm.createContext(sandbox);
for (const f of ['defaults', 'content', 'engine', 'story', 'paths', 'career', 'school', 'decisions', 'mishaps', 'report', 'charts', 'policy', 'era', 'awards', 'network']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'site', 'js', f + '.js'), 'utf8'), sandbox, { filename: f + '.js' });
}
const W = sandbox.window.D750;
W.esc = s => String(s == null ? '' : s);

(async () => {
  const raw = {};
  for (const f of W.DATA_FILES) {
    const p = path.join(root, 'data', f);
    if (fs.existsSync(p)) raw[f] = JSON.parse(fs.readFileSync(p, 'utf8'));
  }
  const cfg = W.buildConfig(raw);
  W.cfgData = cfg;
  const auto = { opts: {}, ask: async card => W.autoChoice(card), waitYear: async () => {}, waitFor: async () => {}, view() {}, stage() {}, refresh() {} };
  console.log('数据年份', cfg.dataYear, '· 生源地', cfg.provinces.length, '· 全国考生', cfg.national.candidates, '· 毕业生', cfg.graduates);
  console.log('用到的假设：', cfg.assumptionKeys.join('、'));

  const c = k => (c[k] = (c[k] || 0) + 1);
  let okCount = 0;
  const dist = { prov: {}, tier: {}, school: {}, level: {}, sector: {}, retire: {}, elastic: {}, cards: {}, focus: {} };
  const nums = { pension: [], net: [], peak: [], work: [], avgH: [], he: [], first: [], replace: [], years: [] };
  let errors = 0, nan = 0, maxRepeat = 0, repeatText = '', minCards = 1e9, maxCards = 0;
  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    try {
      const L = W.createLife('sim-' + i, cfg);
      const cards = [];
      const ctx = Object.assign({}, auto, { ask: async card => { cards.push(card.id); return W.autoChoice(card); } });
      await W.runLife(L, ctx);
      const r = L.report;
      if (!r) throw new Error('no report');
      if ([r.pension.monthly, r.netWorth, r.peakIncome, r.avgH, r.retireAge].some(v => !Number.isFinite(v))) { nan++; continue; }
      c('ok'); okCount++;
      dist.prov[r.prov] = (dist.prov[r.prov] || 0) + 1;
      const tierName = L.edu.school ? L.edu.school.name : (W.TIER_NAME[L.edu.tier] || '—');
      dist.tier[tierName] = (dist.tier[tierName] || 0) + 1;
      dist.school[tierName] = (dist.school[tierName] || 0) + 1;
      dist.level[r.levelName] = (dist.level[r.levelName] || 0) + 1;
      dist.sector[r.sector || 'none'] = (dist.sector[r.sector || 'none'] || 0) + 1;
      dist.retire[r.retireAge] = (dist.retire[r.retireAge] || 0) + 1;
      dist.elastic[r.elastic] = (dist.elastic[r.elastic] || 0) + 1;
      for (const id of cards) dist.cards[id] = (dist.cards[id] || 0) + 1;
      minCards = Math.min(minCards, cards.length); maxCards = Math.max(maxCards, cards.length);
      const seen = {};
      for (const x of r.log) { seen[x.text] = (seen[x.text] || 0) + 1; if (seen[x.text] > maxRepeat) { maxRepeat = seen[x.text]; repeatText = x.text; } }
      nums.pension.push(r.pension.monthly); nums.net.push(r.netWorth); nums.peak.push(r.peakIncome);
      nums.work.push(r.workYears); nums.avgH.push(r.avgH); nums.he.push(r.st.he); nums.first.push(r.firstIncome);
      if (r.pension.replacement) nums.replace.push(r.pension.replacement);
      nums.years.push(r.pension.years);
    } catch (e) {
      errors++;
      if (errors <= 3) console.log('ERROR', e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e);
    }
  }
  const q = (arr, p) => { const a = arr.slice().sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN; };
  const line = (name, arr, f) => console.log(name.padEnd(14), 'p10', f(q(arr, 0.1)), ' p50', f(q(arr, 0.5)), ' p90', f(q(arr, 0.9)));
  console.log('\n完成', N, '段，用时', ((Date.now() - t0) / 1000).toFixed(1), 's · 成功', okCount, '· 出错', errors, '· 数值异常', nan);
  line('月养老金', nums.pension, v => v);
  line('养老金替代率', nums.replace, v => (v * 100).toFixed(0) + '%');
  line('缴费年限', nums.years, v => v);
  line('净资产', nums.net, v => (v / 10000).toFixed(0) + '万');
  line('起薪(年)', nums.first, v => (v / 10000).toFixed(1) + '万');
  line('收入峰值(年)', nums.peak, v => (v / 10000).toFixed(1) + '万');
  line('工作年数', nums.work, v => v);
  line('平均幸福', nums.avgH, v => v.toFixed(0));
  line('退休时健康', nums.he, v => v.toFixed(0));
  const top = (o, k) => Object.keys(o).sort((a, b) => o[b] - o[a]).slice(0, k).map(x => x + ' ' + (o[x] / okCount * 100).toFixed(1) + '%').join(' · ');
  console.log('\n录取到最多的学校：', top(dist.school, 12));
  console.log('学历：', top(dist.level, 6));
  console.log('最后的工作类型：', top(dist.sector, 6));
  console.log('退休年龄：', top(dist.retire, 8));
  console.log('弹性退休：', top(dist.elastic, 5));
  console.log('抉择出现率：', Object.keys(dist.cards).map(x => x + ' ' + (dist.cards[x] / okCount).toFixed(2)).join(' · '));
  const exp = {};
  for (const p of cfg.provinces) exp[p.name] = p.candidatesTotal;
  const tot = Object.values(exp).reduce((a, b) => a + b, 0);
  const got = Object.keys(dist.prov).sort((a, b) => dist.prov[b] - dist.prov[a]).slice(0, 6)
    .map(x => x + ' 实际' + (dist.prov[x] / okCount * 100).toFixed(1) + '%/应得' + (exp[x] / tot * 100).toFixed(1) + '%').join(' · ');
  console.log('生源地抽选：', got);
  const withTable = cfg.provinces.filter(p => (p.tracks || []).some(t => W.hasScoreTable(p, t))).length;
  console.log('已有一分一段表的生源地：', withTable, '/', cfg.provinces.length);
  console.log('每段人生的抉择卡片：', minCards === 1e9 ? 0 : minCards, '～', maxCards, '张 · 同一条纪事最多出现', maxRepeat, '次：「' + repeatText + '」');
})();

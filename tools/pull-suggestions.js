// 把线上访客提交的学校补充拉回本地：node tools/pull-suggestions.js
// 第一次先运行：node tools/pull-suggestions.js --init
//   它会生成一把密钥，存进 tools/src/universities/sync.json；再把这把密钥填到 Qoder Sites 里这个网站的
//   设置 → Secrets，名字用 SUGGEST_ADMIN_KEY（密钥只在这两处出现，不要发给别人）。
// 拉回来的每一份存成 tools/src/universities/submitted/ 下的一个文件，和本地服务器存的一样的格式，
// 接着用 node tools/review-schools.js 审核就行。拉过一次的不会再来。
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const udir = path.join(root, 'tools', 'src', 'universities');
const cfgPath = path.join(udir, 'sync.json');
const pendingDir = path.join(udir, 'submitted');
const SITE = 'https://one-in-750-qqn0nit5yym.qoder.zone';
const SECRET_NAME = 'SUGGEST_ADMIN_KEY';
const args = process.argv.slice(2);
const readCfg = () => { try { return JSON.parse(fs.readFileSync(cfgPath, 'utf8')); } catch (e) { return null; } };
const stamp = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('') + '-' + [d.getHours(), d.getMinutes(), d.getSeconds()].map(x => String(x).padStart(2, '0')).join('');

if (args.includes('--init')) {
  const old = readCfg();
  if (old && old.key && !args.includes('--reset')) { console.log('已经有配置了：' + cfgPath + '（想换一把密钥加 --reset；换过以后网站设置里也要换成新的）'); process.exit(0); }
  fs.mkdirSync(udir, { recursive: true });
  const cfg = { site: SITE, key: crypto.randomBytes(32).toString('hex'), createdAt: new Date().toISOString() };
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n');
  console.log('密钥已经生成，存在 ' + cfgPath);
  console.log('接下来做一步：打开 Qoder Sites 里「750分之1」这个网站的设置 → Secrets，新建一个名字叫 ' + SECRET_NAME + ' 的，值填这个文件里 key 的那一串。');
  console.log('填好以后运行  node tools/pull-suggestions.js  就能把线上的补充拉回来。');
  process.exit(0);
}

const cfg = readCfg();
if (!cfg || !cfg.key) { console.log('还没有配置。先运行：node tools/pull-suggestions.js --init'); process.exit(1); }
const base = String(cfg.site || SITE).replace(/\/+$/, '');
const call = async (p, init) => {
  const r = await fetch(base + '/functions/v1/app' + p, Object.assign({ headers: { 'x-admin-key': cfg.key } }, init || {}));
  let j = null; try { j = await r.json(); } catch (e) { /* 没有 JSON */ }
  return { status: r.status, j };
};
(async () => {
  const pulled = await call('/api/suggestions/pull');
  if (pulled.status === 503 && pulled.j && pulled.j.error === 'service_not_configured') { console.log('网站那边还没有填密钥：到 Qoder Sites 里这个网站的设置 → Secrets 新建 ' + SECRET_NAME + '，值用 ' + cfgPath + ' 里 key 的那一串。'); process.exit(1); }
  if (pulled.status === 401) { console.log('密钥对不上：' + cfgPath + ' 里的 key 和网站设置里的 ' + SECRET_NAME + ' 不一样。'); process.exit(1); }
  if (pulled.status === 404 || pulled.status === 409) { console.log('这个地址上还没有提交接口（' + base + '）：网站要发布带接口的那个版本，并且先开通函数和数据库。'); process.exit(1); }
  if (!(pulled.status === 200 && pulled.j && pulled.j.ok)) { console.log('没有拉到（HTTP ' + pulled.status + (pulled.j && pulled.j.error ? '，' + pulled.j.error : '') + '），稍后再试。'); process.exit(1); }
  const items = pulled.j.items || [];
  if (!items.length) { console.log('线上没有新的补充。'); process.exit(0); }
  fs.mkdirSync(pendingDir, { recursive: true });
  const have = new Set(fs.readdirSync(pendingDir).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, '').slice(-36)));
  let fresh = 0; const names = [];
  for (const it of items) {
    const file = path.join(pendingDir, stamp(new Date(it.created_at)) + '-' + it.id + '.json');
    if (!have.has(it.id) || !fs.existsSync(file)) { fs.writeFileSync(file, JSON.stringify(Object.assign({}, it.doc, { id: it.id, submittedAt: it.created_at, via: 'site' }), null, 2) + '\n'); fresh++; }
    names.push(it.doc.name);
  }
  const marked = await call('/api/suggestions/mark', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids: items.map(x => x.id) }) });
  console.log('拉回 ' + fresh + ' 份新的' + (items.length > fresh ? '（另有 ' + (items.length - fresh) + ' 份以前已经拉过）' : '') + '：' + names.join('、'));
  console.log('都存在 tools/src/universities/submitted/，接下来运行  node tools/review-schools.js  审核。');
  if (!(marked.status === 200 && marked.j && marked.j.ok)) console.log('注意：这 ' + items.length + ' 份没能在线上标成「已拉」，下次还会再列出来（文件已经在了，不会重复写）。');
})().catch(e => { console.log('连不上网站（' + base + '）：' + (e && e.message || e)); process.exit(1); });

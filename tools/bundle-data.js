// 把 data/ 下的数据文件打包成两份内置副本（直接双击 site/index.html 打开时（file://），浏览器读不到 data/ 目录，站点会自动改用它们）：
//   site/js/data-bundle.js：除投档线以外的全部数据（页面一打开就加载）
//   site/js/data-lines.js：各省的院校投档线（6 MB 多，到出分填志愿、查学校时才加载）
// 每次更新 data/ 之后运行一次：node tools/bundle-data.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const defaultsSrc = fs.readFileSync(path.join(root, 'site', 'js', 'defaults.js'), 'utf8');
const listMatch = defaultsSrc.match(/W\.DATA_FILES\s*=\s*\[([^\]]*)\]/);
if (!listMatch) { console.error('没在 site/js/defaults.js 里找到 W.DATA_FILES'); process.exit(1); }
const files = listMatch[1].match(/'[^']+'/g).map(s => s.replace(/'/g, ''));
const isLine = f => f.indexOf('universities/lines/') === 0;

const d = new Date();
const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const note = '由 tools/bundle-data.js 从 data/ 生成，请勿手改';
const core = { _generatedAt: today, _note: note }, lines = { _generatedAt: today, _note: note };
const n = { core: 0, lines: 0 };
for (const f of files) {
  const p = path.join(root, 'data', f);
  if (!fs.existsSync(p)) continue;
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  (isLine(f) ? lines : core)[f] = j;
  n[isLine(f) ? 'lines' : 'core']++;
}
const kb = target => (fs.statSync(target).size / 1024).toFixed(0) + ' KB';
const t1 = path.join(root, 'site', 'js', 'data-bundle.js'), t2 = path.join(root, 'site', 'js', 'data-lines.js');
fs.writeFileSync(t1, 'window.D750_DATA = ' + JSON.stringify(core) + ';\n');
fs.writeFileSync(t2, 'window.D750_LINES = ' + JSON.stringify(lines) + ';\n');
console.log('已生成 site/js/data-bundle.js：' + n.core + ' 个文件，' + kb(t1) + '；site/js/data-lines.js：' + n.lines + ' / ' + files.filter(isLine).length + ' 个省的投档线，' + kb(t2));

const http = require('http');
const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, 'site');
const DATA = path.join(__dirname, 'data');
const PORT = Number(process.env.PORT) || 750;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

// 学校补充：首页「看看有没有你的学校」搜不到时，用户填一份表，存成一份文档，等 node tools/review-schools.js 审核
const SUGGEST = path.join(__dirname, 'tools', 'src', 'universities');
const SUGGEST_DIRS = { pending: 'submitted', approved: 'approved', rejected: 'rejected' };
const sendJson = (res, code, obj) => {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
};
const localOnly = addr => addr === '::1' || String(addr || '').endsWith('127.0.0.1');
const stamp = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('') + '-' + [d.getHours(), d.getMinutes(), d.getSeconds()].map(x => String(x).padStart(2, '0')).join('');
// 只收约定的字段：文字限长，数字只认有限数；用户填的内容不会进文件名
function readSuggestion(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const text = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';
  const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
  const list = v => Array.isArray(v) ? v.filter(x => typeof x === 'string').map(x => x.trim().slice(0, 20)).slice(0, 20) : [];
  const name = text(body.name, 60);
  if (name.length < 2) return null;
  const v = body.dataVersion || {};
  return {
    schema: '750/school-suggestion/1', name, prov: text(body.prov, 20), city: text(body.city, 40),
    level: body.level === 'zhuanke' ? 'zhuanke' : 'benke', nature: text(body.nature, 20), type: text(body.type, 20),
    tags: list(body.tags), rk: num(body.rk), by: num(body.by), sig: list(body.sig),
    teams: body.teams && typeof body.teams === 'object' && !Array.isArray(body.teams) ? Object.fromEntries(Object.keys(body.teams).slice(0, 20).map(k => [k.slice(0, 20), text(body.teams[k], 40)])) : {},
    clubs: text(body.clubs, 120), campus: text(body.campus, 80), rkThe: text(body.rkThe, 12), rkUsnews: num(body.rkUsnews), esi1: num(body.esi1),
    lines: (Array.isArray(body.lines) ? body.lines : []).slice(0, 20).map(x => x && typeof x === 'object' ? { prov: text(x.prov, 20), track: text(x.track, 20), cls: x.cls === 'zhuanke' ? 'zhuanke' : 'benke', year: num(x.year), score: num(x.score), rank: num(x.rank) } : null).filter(Boolean),
    source: text(body.source, 200), note: text(body.note, 1000),
    dataVersion: { schools: num(v.schools), generated: text(v.generated, 20) }
  };
}
function listSuggestions() {
  const out = { pending: [], approved: [], rejected: [] };
  for (const k of Object.keys(SUGGEST_DIRS)) {
    const dir = path.join(SUGGEST, SUGGEST_DIRS[k]);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json')).sort()) {
      try {
        const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
        out[k].push({ id: d.id, name: d.name, submittedAt: d.submittedAt, file: f, reason: d.rejectReason || '', added: d.added || '' });
      } catch (e) { /* 读不出来的文件留给审核工具去报 */ }
    }
  }
  return out;
}

http.createServer((req, res) => {
  let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/api/school-suggestions' && req.method === 'GET') return sendJson(res, 200, Object.assign({ ok: true }, listSuggestions()));
  if (urlPath === '/api/school-suggestion' && req.method === 'POST') {
    if (!localOnly(req.socket.remoteAddress)) return sendJson(res, 403, { ok: false, error: '只接受本机页面提交的补充' });
    const chunks = []; let size = 0, big = false;
    req.on('data', c => { size += c.length; if (size > 64 * 1024) big = true; else chunks.push(c); });
    req.on('end', () => {
      if (big) return sendJson(res, 413, { ok: false, error: '内容太大，最多 64 KB' });
      let body = null;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) { /* 按格式不对处理 */ }
      const doc = readSuggestion(body);
      if (!doc) return sendJson(res, 400, { ok: false, error: '学校名称没有填' });
      const now = new Date();
      doc.id = now.getTime().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
      doc.submittedAt = now.toISOString();
      doc.via = 'server';
      const dir = path.join(SUGGEST, SUGGEST_DIRS.pending), file = path.join(dir, stamp(now) + '-' + doc.id + '.json');
      try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(doc, null, 2) + '\n'); }
      catch (e) { return sendJson(res, 500, { ok: false, error: '写不进 tools/src/universities/submitted/：' + e.message }); }
      sendJson(res, 200, { ok: true, id: doc.id, file: path.relative(__dirname, file).replace(/\\/g, '/'), pending: listSuggestions().pending });
    });
    return;
  }
  let base = SITE;
  if (urlPath === '/data' || urlPath.startsWith('/data/')) {
    base = DATA;
    urlPath = urlPath.slice(5) || '/';
  }
  if (urlPath.endsWith('/')) urlPath += 'index.html';
  const file = path.normalize(path.join(base, urlPath));
  if (!file.startsWith(base)) {
    res.writeHead(403);
    return res.end('forbidden');
  }
  fs.readFile(file, (err, buf) => {
    if (err) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('not found: ' + urlPath);
    }
    res.writeHead(200, {
      'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-cache'
    });
    res.end(buf);
  });
}).listen(PORT, () => {
  console.log('750分之1 已启动：http://localhost:' + PORT + '/   （按 Ctrl+C 停止）');
});

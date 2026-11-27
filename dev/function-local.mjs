// 本地核对函数的路由：不起云上的东西，用一个假的数据库（内存里的表）把 routes.mjs 跑一遍
// node dev/function-local.mjs   （自己起一个 127.0.0.1 上的服务，跑完就关）
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { application } from '../functions/routes.mjs';

class LocalError extends Error { constructor(code, status) { super(code); this.code = code; this.status = status; } }
// 假数据库：只实现 routes.mjs 用到的那几个调用（select / eq / order / limit / insert / update，带精确计数）
function createDb() {
  const table = [];
  const db = { from(name) {
    if (name !== 'school_suggestions') throw new LocalError('invalid_table', 400);
    const filters = [], order = []; let mode = 'read', values, columns, count = 1000, exact = false;
    const query = {
      select(value, options) { columns = value; exact = !!(options && options.count === 'exact'); return query; },
      eq(key, value) { filters.push([key, value]); return query; },
      order(key, options = {}) { order.push([key, options.ascending !== false]); return query; },
      limit(value) { count = value; return query; },
      insert(value) { mode = 'insert'; values = value; return query; },
      update(value) { mode = 'update'; values = value; return query; },
      then(fulfilled, rejected) {
        return Promise.resolve().then(() => {
          let result;
          if (mode === 'insert') { const row = { id: randomUUID(), created_at: new Date().toISOString(), pulled: false, pulled_at: null, ...values }; table.push(row); result = [row]; }
          else {
            result = table.filter(row => filters.every(([key, value]) => row[key] === value));
            if (mode === 'update') { result = result.map(row => Object.assign({}, row, values)); result.forEach(row => Object.assign(table.find(x => x.id === row.id), values)); }
          }
          const total = result.length;
          for (const [key, asc] of [...order].reverse()) result = [...result].sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (asc ? 1 : -1));
          result = result.slice(0, count).map(row => columns ? Object.fromEntries(columns.split(',').map(key => [key, row[key]])) : { ...row });
          return { data: result, error: null, count: exact ? total : undefined };
        }).then(fulfilled, rejected);
      },
    };
    return query;
  } };
  return { db, table };
}

const KEY = 'test-key-0123456789abcdef';
const state = { key: KEY };
const { db, table } = createDb();
const handle = application({ db, BackendError: LocalError, adminKey: () => state.key });
const server = createServer(async (incoming, outgoing) => {
  try {
    const chunks = []; for await (const c of incoming) chunks.push(c);
    const body = ['GET', 'HEAD'].includes(incoming.method) ? undefined : Buffer.concat(chunks);
    const request = new Request(new URL(incoming.url, 'http://127.0.0.1'), { method: incoming.method, headers: incoming.headers, body });
    const response = await handle({ request, user: null });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers)); outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    outgoing.writeHead(error.status || 500, { 'content-type': 'application/json; charset=utf-8' }); outgoing.end(JSON.stringify({ ok: false, error: error.code || 'internal_error' }));
  }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port;
const call = async (path, init) => { const r = await fetch(base + path, init); let j = null; try { j = await r.json(); } catch (e) { /* 没有 JSON */ } return { status: r.status, j }; };
const json = body => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const doc = { name: '测试学院', prov: '河南', city: '郑州', level: 'benke', nature: '民办', type: '综合', source: '学校官网', tags: ['a'], rk: 321, lines: [{ prov: '河南', track: '理科', cls: 'benke', year: 2024, score: 420, rank: 300000 }] };
let fails = 0;
const check = (name, ok, detail) => { if (!ok) fails++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (detail ? '：' + JSON.stringify(detail) : '')); };

check('健康检查', (await call('/functions/v1/app/api/health')).status === 200);
check('物理名字的路径也认（app-d…）', (await call('/app-d0123456789abcdef0123456789abcdef/api/health')).status === 200);
check('没有 /functions/v1 前缀也认', (await call('/app/api/health')).status === 200);
let r = await call('/functions/v1/app/api/suggestions', json(doc));
check('提交一份补充 → 201、带 id', r.status === 201 && r.j && r.j.ok && r.j.id, r);
r = await call('/functions/v1/app/api/suggestions', json({ name: 'x' }));
check('校名只有一个字 → 400 invalid_input', r.status === 400 && r.j.error === 'invalid_input', r);
r = await call('/functions/v1/app/api/suggestions', json({ name: '坏数字', prov: 'a', rk: 'abc', teams: 'x', lines: 'nope', extra: '不许进来' }));
check('数字、列表不合规的字段被规范成空值，多余字段不收', r.status === 201 && table.at(-1).doc.rk === null && table.at(-1).doc.lines.length === 0 && !('extra' in table.at(-1).doc), table.at(-1) && table.at(-1).doc);
r = await call('/functions/v1/app/api/suggestions', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'x' });
check('不是 JSON → 400', r.status === 400, r);
r = await call('/functions/v1/app/api/suggestions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: '大', note: 'x'.repeat(70000) }) });
check('超过 64 KB → 413 payload_too_large', r.status === 413 && r.j.error === 'payload_too_large', r);
r = await call('/functions/v1/app/api/suggestions/pending');
check('待核对的校名（最新的在前，最多 50 个）', r.status === 200 && r.j.names.length === 2 && r.j.names[0] === '坏数字', r.j);
r = await call('/functions/v1/app/api/suggestions/pull');
check('没带密钥 → 401', r.status === 401 && r.j.error === 'unauthorized', r);
r = await call('/functions/v1/app/api/suggestions/pull', { headers: { 'x-admin-key': 'test-key-0123456789abcdee' } });
check('密钥只差最后一位 → 401', r.status === 401, r);
state.key = '';
r = await call('/functions/v1/app/api/suggestions/pull', { headers: { 'x-admin-key': 'anything' } });
check('站长还没配密钥 → 503 service_not_configured', r.status === 503 && r.j.error === 'service_not_configured', r);
state.key = KEY;
r = await call('/functions/v1/app/api/suggestions/pull', { headers: { 'x-admin-key': KEY } });
check('带对的密钥 → 拉到 2 份（最早的在前）', r.status === 200 && r.j.items.length === 2 && r.j.items[0].doc.name === '测试学院' && r.j.items[0].created_at, r.j.items.map(x => x.doc.name));
r = await call('/functions/v1/app/api/suggestions/mark', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': KEY }, body: JSON.stringify({ ids: [r.j.items[0].id, 'not-a-uuid'] }) });
check('标成已拉：认其中合法的 1 个', r.status === 200 && r.j.marked === 1, r);
r = await call('/functions/v1/app/api/suggestions/mark', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': KEY }, body: JSON.stringify({ ids: [table[0].id] }) });
check('再标一次 → 0（拉过的那一次为准）', r.status === 200 && r.j.marked === 0, r);
r = await call('/functions/v1/app/api/suggestions/mark', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': KEY }, body: '{}' });
check('没给编号 → 400', r.status === 400, r);
r = await call('/functions/v1/app/api/suggestions/pending');
check('标过以后待核对只剩 1 份', r.j.names.length === 1 && r.j.names[0] === '坏数字', r.j);
r = await call('/functions/v1/app/api/suggestions', { method: 'GET' });
check('用 GET 打提交的地址 → 405', r.status === 405, r);
r = await call('/functions/v1/app/api/other');
check('不认识的地址 → 404', r.status === 404, r);
r = await call('/functions/v1/app/api/suggestions/mark', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids: [] }) });
check('标已拉不带密钥 → 401', r.status === 401, r);
console.log(fails ? '\n' + fails + ' 项没通过' : '\n函数的路由全部通过');
server.close();
process.exit(fails ? 1 : 0);

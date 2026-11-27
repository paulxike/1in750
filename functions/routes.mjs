// 学校补充的接口：访客在首页填表 → POST /api/suggestions 写进站点的数据库；
// 站长在本机用 tools/pull-suggestions.js 凭密钥把没拉过的拉回去（GET …/pull），存好文件以后再标成已拉（POST …/mark）。
// 依赖（数据库、取密钥的函数）由 index.ts 注入；本地测试用 dev/function-local.mjs 里的假数据库。
export function application({ db, BackendError, adminKey, now = () => new Date() }) {
  const fail = (code, status) => { throw new BackendError(code, status); };
  const rows = result => { if (result.error) fail(result.error.code || 'database_unavailable', result.error.status || 503); return result.data; };
  const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
  const LIMIT = 64 * 1024, INBOX_MAX = 2000;
  // 只收 JSON，限长；超了就断开
  async function input(request, max) {
    if (!(request.headers.get('content-type') || '').startsWith('application/json')) fail('invalid_input', 400);
    const reader = request.body ? request.body.getReader() : null;
    if (!reader) fail('invalid_input', 400);
    let size = 0; const chunks = [];
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > max) { await reader.cancel(); fail('payload_too_large', 413); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const c of chunks) { bytes.set(c, offset); offset += c.length; }
    try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch (e) { fail('invalid_input', 400); }
  }
  // 字段规范化：和项目里 server.js 的 readSuggestion 是同一套规则（只收约定的字段，文字限长，数字只认有限数，用户填的内容不进文件名）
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
  // 站长凭密钥：没配密钥是「还没设置」，对不上是「不是站长」。逐字节比完再下结论，不因为前几位对上就早返回
  async function admin(request) {
    const key = adminKey();
    if (!key) fail('service_not_configured', 503);
    const given = request.headers.get('x-admin-key') || '';
    let diff = given.length ^ key.length;
    for (let i = 0; i < Math.max(given.length, key.length); i++) diff |= (given.charCodeAt(i) || 0) ^ (key.charCodeAt(i) || 0);
    if (diff !== 0) fail('unauthorized', 401);
  }
  return async ctx => {
    const request = ctx.request;
    // 网关会把 app 换成这一版的物理名字（app-d 加 32 位十六进制），服务商可能已经去掉了 /functions/v1
    const pathname = new URL(request.url).pathname;
    const match = pathname.match(/^\/(?:functions\/v1\/)?(?:app|app-d[0-9a-f]{32})(\/.*)?$/);
    if (!match) fail('not_found', 404);
    const path = match[1] || '/';
    if (path === '/api/health') {
      if (request.method !== 'GET') fail('method_not_allowed', 405);
      return Response.json({ ok: true });
    }
    if (path === '/api/suggestions' && request.method === 'POST') {
      const body = await input(request, LIMIT);
      const doc = readSuggestion(body);
      if (!doc) fail('invalid_input', 400);
      // 收件箱有上限，免得被灌爆；数不清也算不可用
      const counted = await db.from('school_suggestions').select('id', { count: 'exact' }).eq('pulled', false).limit(1);
      if (counted.error || !Number.isSafeInteger(counted.count) || counted.count < 0) fail('database_unavailable', 503);
      if (counted.count >= INBOX_MAX) fail('inbox_full', 503);
      const id = crypto.randomUUID();
      const inserted = rows(await db.from('school_suggestions').insert({ id, name: doc.name, doc }).select('id'));
      if (!inserted || !inserted.length) fail('write_unconfirmed', 503);
      return Response.json({ ok: true, id }, { status: 201 });
    }
    // 首页那一行「已经交来 N 份补充，等核对」：只给校名
    if (path === '/api/suggestions/pending' && request.method === 'GET') {
      const list = rows(await db.from('school_suggestions').select('name').eq('pulled', false).order('created_at', { ascending: false }).limit(50));
      return Response.json({ ok: true, names: (list || []).map(x => x.name) });
    }
    if (path === '/api/suggestions/pull' && request.method === 'GET') {
      await admin(request);
      const list = rows(await db.from('school_suggestions').select('id,name,doc,created_at').eq('pulled', false).order('created_at', { ascending: true }).limit(100));
      return Response.json({ ok: true, items: list || [] });
    }
    if (path === '/api/suggestions/mark' && request.method === 'POST') {
      await admin(request);
      const body = await input(request, 8192);
      const ids = Array.isArray(body && body.ids) ? [...new Set(body.ids.filter(uuid))].slice(0, 100) : [];
      if (!ids.length) fail('invalid_input', 400);
      let marked = 0;
      for (const id of ids) {
        // 已经标过的不再改：拉过的那一次为准
        const updated = rows(await db.from('school_suggestions').update({ pulled: true, pulled_at: now().toISOString() }).eq('id', id).eq('pulled', false).select('id'));
        if (updated && updated.length) marked++;
      }
      return Response.json({ ok: true, marked });
    }
    if (/^\/api\/suggestions(\/|$)/.test(path)) fail('method_not_allowed', 405);
    fail('not_found', 404);
  };
}

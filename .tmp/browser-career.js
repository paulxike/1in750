const fs = require('fs');
(async () => {
  const pages = await (await fetch('http://127.0.0.1:7599/json')).json();
  const page = pages.find(p => p.type === 'page' && p.url.includes('localhost:750'));
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0; const pending = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  const send = (method, params = {}) => new Promise(resolve => { const n = ++id; pending.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async (expression, wait = true) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: wait, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
    return r.result.result.value;
  };
  await send('Page.reload', { ignoreCache: true });
  await new Promise(r => setTimeout(r, 1500));
  await evaluate(`window.__careerCards = []; window.__oldChance = D750.chance; D750.chance = () => true;
    window.__mk = () => { const L = D750.createLife('browser-career', D750.cfgData); const p = L.cfg.provinces.find(x => x.name === '河南');
      Object.assign(L, { baseYear: 2026, year: 2026, age: 22, phase: 'work', cityTier: '二线', city: '郑州', workProv: '河南', cand: { prov: p, urban: true, only: false, q: 3, rates: {} }, st: { k: 72, h: 65, s: 62, he: 80 }, flags: {}, money: { savings: 0, income: 0, debt: 0 }, family: {}, log: [], edu: { level: 'bachelor', tier: 'public', year: 4, school: { name: '测试大学', rk: 50 }, major: { id: 'cs', name: '计算机类' } } }); return L; };
    window.__ctx = { ask: async card => { __careerCards.push({ id: card.id, title: card.title, options: card.options }); return D750.askCard(card); }, waitYear: async () => {}, waitFor: async () => {}, view() {}, stage() {}, refresh() {} };
    window.__run = () => { const L = __mk(); __careerCards = []; return D750.offerCareer(L, __ctx).then(() => ({ cards: __careerCards, job: L.job, city: L.city })).finally(() => { D750.chance = __oldChance; }); };`);
  const waitCard = async title => {
    for (let i = 0; i < 100; i++) { const s = await evaluate(`(() => { const c = document.querySelector('#scrim .card'); return c ? { title: c.querySelector('h2').textContent, options: [...c.querySelectorAll('.opt')].map(o => ({ id: o.dataset.id, text: o.textContent })) } : null; })()`); if (s && (!title || s.title === title)) return s; await new Promise(r => setTimeout(r, 50)); }
    throw new Error('card timeout ' + title);
  };
  const run = () => { evaluate(`D750.chance = () => true; window.__careerResult = null; window.__careerError = null; __run().then(r => { __careerResult = r; }).catch(e => { __careerError = String(e.stack || e); })`, false); };
  const result = async () => { for (let i = 0; i < 100; i++) { const r = await evaluate(`({ result: window.__careerResult, error: window.__careerError, card: window.__careerCards.map(c => c.id) })`); if (r.error) throw new Error(r.error); if (r.result) return r.result; await new Promise(r => setTimeout(r, 50)); } throw new Error('result timeout ' + JSON.stringify(await evaluate(`({ cards: __careerCards.map(c => c.id), html: document.querySelector('#scrim') && document.querySelector('#scrim').innerText })`))); };
  run();
  let card = await waitCard('第一份工作，怎么开始');
  await evaluate(`document.querySelector('.opt[data-id="self"]').click()`);
  const self = await result();
  run();
  card = await waitCard('第一份工作，怎么开始');
  await evaluate(`document.querySelector('.opt[data-id="accept"]').click()`);
  card = await waitCard('先去哪个城市群');
  await evaluate(`document.querySelector('.opt[data-id="c0"]').click()`);
  card = await waitCard();
  const industryCount = card.options.length;
  await evaluate(`document.querySelector('.opt[data-id="i0"]').click()`);
  card = await waitCard();
  await evaluate(`document.querySelector('.opt[data-id="j0"]').click()`);
  const market = await result();
  const overflow = await evaluate(`({ body: document.documentElement.scrollWidth > innerWidth, columns: [...document.querySelectorAll('.col')].map(c => ({ client: c.clientHeight, scroll: c.scrollHeight })) })`);
  console.log(JSON.stringify({ self: { cards: self.cards.map(c => c.id), city: self.city, title: self.job.title }, market: { cards: market.cards.map(c => c.id), industryCount, title: market.job.title }, overflow }, null, 2));
  ws.close();
})().catch(e => { console.error(e); process.exit(1); });

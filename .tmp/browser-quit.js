const fs = require('fs');
(async () => {
  const pages = await (await fetch('http://127.0.0.1:7599/json')).json();
  const page = pages.find(p => p.type === 'page');
  if (!page) throw new Error('no page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0; const pending = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  const send = (method, params = {}) => new Promise(resolve => { const n = ++id; pending.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
    return r.result.result.value;
  };
  await send('Page.reload', { ignoreCache: true });
  await new Promise(r => setTimeout(r, 1200));
  await send('Page.navigate', { url: 'http://localhost:750/' });
  await new Promise(r => setTimeout(r, 1800));
  const setup = await evaluate(`(() => {
    const L = D750.createLife('browser-quit', D750.cfgData);
    L.cand = { prov: L.cfg.provinces.find(p => p.name === '河南'), urban: true, gender: 'm', name: '测试', track: { name: '物理类' }, score: 620, rank: 3000, talent: 'stem' };
    Object.assign(L, { age: 35, year: 2026, phase: 'work', st: { he: 70, h: 60, k: 60, s: 60 }, flags: { smoke: 2, drink: 2 }, family: {}, money: { savings: 0, debt: 0, income: 0 }, log: [], city: '郑州', cityTier: '二线' });
    D750.state.life = L; D750.renderGame();
    const btn = document.querySelector('[data-spend="quitSmoke"]');
    const cs = getComputedStyle(btn), body = getComputedStyle(document.body);
    const rgb = s => { const n = s.match(/[\\d.]+/g).map(Number); return s.includes('color(srgb') ? n.slice(0, 3).map(v => v * 255) : n; };
    const panelBg = rgb(getComputedStyle(document.querySelector('#spend')).backgroundColor);
    const btnBg = rgb(cs.backgroundColor), alpha = btnBg.length === 4 ? btnBg[3] : 1;
    const bg = panelBg.slice(0, 3).map((v, i) => btnBg[i] * alpha + v * (1 - alpha));
    const lum = c => c.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
    const fg = lum(rgb(cs.color)), bgLum = lum(bg);
    return { title: document.querySelector('#spend .kicker').textContent, buttons: ['quitSmoke', 'quitDrink'].map(x => { const b = document.querySelector('[data-spend="' + x + '"]'); return { id: x, disabled: b.disabled, cls: b.className, color: getComputedStyle(b).color }; }), contrast: (Math.max(fg, bgLum) + .05) / (Math.min(fg, bgLum) + .05), overflow: document.documentElement.scrollWidth > innerWidth };
  })()`);
  const outcomes = {};
  for (const [name, value] of [['success', .1], ['relapse', .8], ['failed', .99]]) {
    outcomes[name] = await evaluate(`(() => { const L = D750.state.life; L.flags.smoke = 2; delete L.flags.spend_quitSmoke; L.rng = () => ${value}; D750.updateGame(); const before = L.log.length; document.querySelector('[data-spend="quitSmoke"]').click(); return { smoke: L.flags.smoke, quitSmoke: L.flags.quitSmoke, disabled: document.querySelector('[data-spend="quitSmoke"]').disabled, text: L.log.slice(before).map(x => x.text).join(' / ') }; })()`);
  }
  outcomes.drink = await evaluate(`(() => { const L = D750.state.life; L.rng = () => .8; document.querySelector('[data-spend="quitDrink"]').click(); return { drink: L.flags.drink, text: L.log.slice(-2).map(x => x.text).join(' / ') }; })()`);
  fs.writeFileSync('.tmp/browser-quit.json', JSON.stringify({ setup, outcomes }, null, 2));
  console.log(JSON.stringify({ setup, outcomes }, null, 2));
  ws.close();
})().catch(e => { console.error(e); process.exit(1); });

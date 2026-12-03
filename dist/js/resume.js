window.D750 = window.D750 || {};
(function (W) {
  // ---------- 中途退出后接着走 ----------
  // 一段人生由三样东西决定：种子、每张卡片选了什么、玩家在等待时做了什么（花钱、换重心、写想法）。这些都记在存档 J 里，
  // 每走一格、每做一次选择就存一次。回来时用同样的种子新建一段人生，按记录快速重放到离开的那一格（重放时不等计时、不弹卡片），
  // 每一步都核对状态指纹，对上了再交给玩家接着走。站点或数据更新过、对不上时只能重新开始。
  const stable = v => Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => k + ':' + stable(v[k])).join(',') + '}' : String(v);

  // 状态指纹：把这一刻的关键状态压成一个短字符串
  W.lifeFingerprint = function (L) {
    const log = L.log || [], m = L.money || {}, s = L.st || {}, f = L.family || {}, last = log[log.length - 1], ser = L.series || [], ls = ser[ser.length - 1];
    const str = [L.age, L.year, L.phase, L.tm, L.acy, log.length, last ? last.tag + '|' + last.text + '|' + (last.mark || '') : '',
      s.he, s.h, s.k, s.s, m.savings, m.income, m.debt, m.house ? stable(m.house) : '', m.pension ? 1 : 0,
      L.edu ? L.edu.level + '|' + L.edu.year + '|' + (L.edu.school && L.edu.school.name) + '|' + (L.edu.major && L.edu.major.name) + '|' + L.edu.tier : '',
      L.job ? stable(L.job) : '', L.focus, L.city, L.cityTier, L.retireAge, L.elastic,
      // 对方的工作、上不上班、月收入是第一次用到时才算的（界面上先算、重放时引擎后算），不算进指纹
      f && f.spouse ? stable(Object.assign({}, f, { spouse: Object.assign({}, f.spouse, { job: null, working: null, monthly: null }) })) : stable(f), stable(L.flags || {}), (L.notes || []).length, ser.length, ls ? [ls.age, ls.income, ls.net, ls.h, ls.he].join(',') : ''].join('~');
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  };

  // 新开一段人生时的存档
  W.newJournal = function (L, o) {
    return { v: 1, lifeVersion: 2, seed: L.seed, year: o.year || null, mode: o.mode === 'custom' ? 'custom' : 'random', custom: o.custom || null, yearMs: o.yearMs, auto: false, talent: o.talent || null,
      elapsed: 0, waits: 0, pending: null, fp: '', choices: [], ev: [], head: null, savedAt: 0 };
  };

  // 玩家在等待时做的事，重放时按记录补做一遍
  W.applyResumeEvent = function (L, e) {
    if (e.k === 'note') { (L.notes = L.notes || []).push({ age: L.age, year: L.year, q: '', text: e.t }); W.log(L, null, '你写下：「' + e.t + '」', '+'); }
    else if (e.k === 'spend') { const it = (W.SPEND || []).find(x => x.id === e.id); if (it) W.spend(L, it, { refresh() {} }); }
    else if (e.k === 'focus') L.focus = e.id;
  };

  // 照着一段走完的人生把它重走一遍：同一种子、同一开局（opts）、每张卡片选原来选的那一项、等待时做原来做过的事。
  // 站点更新以后卡片可能对不上：从对不上的那一张起，原来在同一年也问过的同一张卡片还按原来的选法，其余改用自动抉择，记下有几张对不上。
  // alter = { n, c }：平行时空——走到第 n 张卡片时改选 c。从那一张起，后面原来在同一年也问过的同一张卡片还按原来的选法，
  // 因为这一步才多出来（或者没再遇到）的抉择按自动抉择。
  // 返回 { L, mismatch, cards（这一路问过的每张卡片：标题、选项、选了哪一项）, forked }，走不下去返回 null
  W.replayLife = async function (rp, cfg, opts, alter) {
    if (!rp || !rp.seed) return null;
    const L = W.createLife(rp.seed, cfg), ch = rp.choices || [], ev = rp.ev || [], cards = [];
    if (!(rp.lifeVersion >= 2)) delete L.flags.trajectoryLife;
    let ptr = 0, waits = 0, off = false, forked = false, missed = 0, clsPtr = 0;
    const ctx = { opts: opts || {}, ui: true, note: () => '', classmates: () => [],
      ask: async card => {
        const ok = (card.options || []).filter(o => !o.disabled);
        let pick = null;
        if (!off && ptr < ch.length && ch[ptr].id === card.id) {
          if (alter && alter.n === ptr) {
            if (!ok.some(o => o.id === alter.c)) { const e = new Error('bad-alter'); e.badAlter = true; throw e; }
            pick = alter.c; forked = true; off = true;
          } else pick = ch[ptr].c;
          ptr++;
          if (!ok.some(o => o.id === pick)) pick = null;
        } else {
          if (!off) off = true;
          for (let j = ptr; j < ch.length && !pick; j++) {
            const e2 = ch[j];
            if (e2.id === card.id && (e2.y == null || e2.y === L.year) && ok.some(o => o.id === e2.c)) { pick = e2.c; ptr = j + 1; break; }
          }
          // 记录里还有没用的选择，这一张却对不上：才算一张对不上
          if (!pick && ptr < ch.length) missed++;
        }
        if (pick == null) pick = W.autoChoice(card);
        if (!ok.some(o => o.id === pick)) pick = ok.length ? ok[0].id : (card.options[0] || {}).id;
        cards.push({ id: card.id, title: card.title || '', year: L.year, age: L.age, options: ok.map(o => ({ id: o.id, label: o.label })), chosen: pick });
        return pick;
      },
      waitYear: async () => { waits++; for (const e of ev) if (e.w === waits) W.applyResumeEvent(L, e); },
      // 当年写下的同学的消息照原样补回来
      clsNews: () => { const list = rp.cls || []; if (clsPtr < list.length && list[clsPtr].w === waits) { L.log.push(Object.assign({}, list[clsPtr].e)); W.noteMonth(L, list[clsPtr].e.m); clsPtr++; } },
      waitFor: async () => {}, view() {}, stage() {}, refresh() {} };
    try { await W.runLife(L, ctx); } catch (e) { return null; }
    return { L, mismatch: off && !forked ? missed : 0, cards, forked };
  };

  // 跑人生用的 ctx。resume 为 true 时按存档 J 重放；ui 是界面这边提供的函数：
  // opts()、ask(card)、waitYear(part)、waitFor()、view(name)、stage(label)、refresh()、note()、classmates()、peersLine(age)、
  // setNote(text)、save(J)、onHandover()。ctx.rt 是只放在内存里的计数器。
  W.makeLifeCtx = function (L, J, resume, ui) {
    const rt = { waitNo: 0, ptr: 0, evPtr: 0, clsPtr: 0, replaying: !!resume, count: resume ? J.choices.length : 0,
      skipWaits: resume ? (J.pending ? J.waits : Math.max(0, J.waits - 1)) : 0, broken: null, handed: !resume };
    // 还没走到第一格、也没在等卡片（停在成绩页就退出了）：没什么可重放的，直接开始
    if (resume && !rt.count && !J.pending && !J.waits) rt.replaying = false;
    const fp = W.lifeFingerprint;
    const TAIL = '这段人生可能是用旧版本的网站开始的，只能重新开始。';
    // 对不上时把原因写进存档，首页据此说明并只留「重新开始」
    const fail = msg => { if (!rt.broken) rt.broken = msg; J.broken = rt.broken; const e = new Error(msg); e.resumeBroken = true; throw e; };
    const check = (want, where) => { if (rt.broken) fail(rt.broken); if (want && fp(L) !== want) fail('接着走的时候对不上了（' + where + '）。' + TAIL); };
    const applyEvents = w => {
      if (!rt.replaying) return;
      while (rt.evPtr < J.ev.length && J.ev[rt.evPtr].w <= w) { W.applyResumeEvent(L, J.ev[rt.evPtr]); rt.evPtr++; }
    };
    const handOver = () => { rt.replaying = false; rt.handed = true; ui.setNote(''); ui.onHandover(); };
    // 同班同学的消息：同学的人生算得快慢不定，重放时未必一样。走的时候写下哪一句就记进存档，重放到同一格时照原样补回来
    const clsNews = make => {
      if (rt.replaying) {
        const list = J.cls || [];
        if (rt.clsPtr < list.length && list[rt.clsPtr].w === rt.waitNo) { const e = list[rt.clsPtr].e; L.log.push(Object.assign({}, e)); W.noteMonth(L, e.m); rt.clsPtr++; }
        return;
      }
      const e = make();
      if (!e) return;
      W.log(L, null, e.text, e.mark, null, e.m);
      (J.cls = J.cls || []).push({ w: rt.waitNo, e: Object.assign({}, L.log[L.log.length - 1]) });
      ui.save(J);
    };
    return {
      rt,
      opts: ui.opts(),
      ui: true,
      note: () => ui.note(),
      classmates: () => ui.classmates(),
      peersLine: age => ui.peersLine(age),
      clsNews,
      score2: info => rt.replaying ? Promise.resolve() : ui.score2(info),
      ask: async card => {
        if (rt.replaying) {
          if (rt.ptr < rt.count) {
            const e = J.choices[rt.ptr];
            check(e.fp, '第 ' + (rt.ptr + 1) + ' 张卡片之前');
            if (e.id !== card.id) fail('接着走的时候对不上了（第 ' + (rt.ptr + 1) + ' 张卡片不一样）。' + TAIL);
            rt.ptr++;
            ui.setNote(e.n || '');
            return e.c;
          }
          check(J.fp, '离开时等着的那张卡片之前');
          if (J.pending !== card.id) fail('接着走的时候对不上了（离开时等着的那张卡片不一样）。' + TAIL);
          handOver();
        }
        J.pending = card.id; J.fp = fp(L); ui.save(J);
        const r = await ui.ask(card);
        // t、y、a、o：卡片问的是什么、哪一年、几个岁数、有哪些选项。报告页的「平行时空」靠它列出可以改的选择
        J.choices.push({ id: card.id, c: r, n: ui.note(), fp: fp(L), t: card.title || '', y: L.year, a: L.age,
          o: (card.options || []).filter(o => !o.disabled).map(o => [o.id, o.label]) });
        J.pending = null; ui.save(J);
        return r;
      },
      waitYear: part => {
        rt.waitNo++;
        applyEvents(rt.waitNo);
        if (rt.replaying) {
          if (rt.waitNo <= rt.skipWaits) return Promise.resolve();
          check(J.fp, '第 ' + rt.waitNo + ' 格之前');
          handOver();
        }
        J.waits = rt.waitNo; J.pending = null; J.fp = fp(L); ui.save(J);
        return ui.waitYear(part);
      },
      waitFor: () => resume ? Promise.resolve() : ui.waitFor(),
      view: name => ui.view(name),
      stage: label => { if (!rt.replaying) ui.stage(label); },
      refresh: () => { if (!rt.replaying) ui.refresh(); }
    };
  };
})(window.D750);

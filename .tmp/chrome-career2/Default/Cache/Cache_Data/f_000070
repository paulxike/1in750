window.D750 = window.D750 || {};
(function (W) {
  const S = W.state = W.state || {
    view: 'home', life: null, peers: [], yearMs: 7000, speed: 1, paused: false, auto: false,
    wait: null, card: null, resolveCard: null, raf: 0, lastT: 0, startedAt: 0, stage: '', cache: {}, lastNote: '', mode: 'random'
  };
  const $ = id => document.getElementById(id);
  const esc = W.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clock = ms => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  // ---- 计时：一年一格 ----
  // part：这一格占一年的多少（在校的一格是 0.75，研究生的一学期是 0.5）
  W.waitYear = function (part) {
    return new Promise(resolve => {
      S.wait = { resolve, acc: 0, part: part || 1, dur: Math.max(600, S.yearMs * (part || 1) / S.speed) };
      setProg(0);
    });
  };
  function setProg(p) {
    const el = $('prog');
    if (el) el.style.width = (p * 100).toFixed(2) + '%';
  }
  function syncBar() {
    const b = document.querySelector('.bar');
    if (b) document.documentElement.style.setProperty('--barh', b.offsetHeight + 'px');
  }
  if (window.addEventListener) window.addEventListener('resize', syncBar);
  function loop(now) {
    if (S.view !== 'game') return;
    if (S.wait && !S.paused && !S.card) {
      S.wait.acc += now - S.lastT;
      const p = Math.min(1, S.wait.acc / S.wait.dur);
      setProg(p);
      if (p >= 1) { const r = S.wait.resolve; S.wait = null; r(); }
    }
    S.lastT = now;
    const c = $('clock');
    if (c) {
      const L = S.life, left = L ? Math.max(0, W.ticksLeft(L) * S.yearMs / S.speed) : 0;
      const cards = L ? Math.max(0, Math.min(8, Math.round((L.retireAge - L.age) / 5))) * 12000 : 0;
      c.textContent = '已用 ' + clock(now - S.startedAt) + ' · 预计还需约 ' + Math.max(1, Math.ceil((left + cards) / 60000)) + ' 分钟';
    }
    S.raf = requestAnimationFrame(loop);
  }

  // ---- 抉择卡片 ----
  W.askCard = function (card) {
    return new Promise(resolve => {
      S.card = card; S.resolveCard = resolve; S.lastNote = ''; S.cardMin = false;
      renderCard(card);
      if (S.auto && card.id !== 'writenote') {
        const id = W.autoChoice(card);
        const note = $('autoNote');
        if (note) note.textContent = '稍后将选择「' + card.options.find(o => o.id === id).label + '」 · 点一下卡片就会停下';
        S.autoTimer = setTimeout(() => { if (S.card === card) W.chooseCard(id); }, 2200);
      }
    });
  };
  function renderCard(card) {
    let el = $('scrim');
    if (!el) { el = document.createElement('div'); el.id = 'scrim'; el.className = 'scrim'; document.body.appendChild(el); }
    el.innerHTML = '<div class="card" role="dialog" aria-modal="true" aria-label="' + esc(card.title) + '">' +
      '<div class="kicker">' + esc(card.kicker || '重大抉择') + ' · ' + esc(card.meta || '') + '</div>' +
      '<h2>' + esc(card.title) + '</h2>' +
      (card.text || []).map(t => '<p>' + esc(t) + '</p>').join('') +
      (card.q ? '<p class="q">' + esc(card.q) + '</p>' : '') +
      (card.note ? '<label class="tiny" for="cardNote">' + esc(card.note) + '</label><textarea id="cardNote" rows="2" maxlength="80"></textarea>' : '') +
      '<div class="opts">' + card.options.map((o, i) =>
        '<button type="button" class="opt" data-id="' + esc(o.id) + '"' + (o.disabled ? ' disabled' : '') + '><i>' + (i + 1) + '</i><span>' + esc(o.label) +
        (o.hint ? '<small>' + esc(o.hint) + '</small>' : '') + '</span></button>').join('') + '</div>' +
      '<div class="card-tools">' +
      '<button type="button" class="tb" id="cardMin" title="把卡片缩成一条，抉择仍在等你（Esc）">▾ 缩小窗口</button>' +
      (card.id === 'writenote' ? '' : '<button type="button" class="tb' + (S.auto ? ' on' : '') + '" id="cardAuto" aria-pressed="' + S.auto + '" title="打开后，这张卡片两秒多自动选择">自动抉择：' + (S.auto ? '开' : '关') + '</button>') +
      '</div>' +
      '<p class="tiny" id="autoNote">' + (S.auto && card.id !== 'writenote' ? '自动抉择已开启。' : '按数字键选择 · Esc 缩小窗口 · 空格键暂停') + '</p></div>' +
      '<div class="peek" role="status"><span>有一个抉择正在等你：' + esc(card.title) + '</span><button type="button" id="cardExpand">重新展开 ▴</button></div>';
    el.onclick = ev => { if (ev.target === el && S.auto && S.autoTimer) { clearTimeout(S.autoTimer); S.autoTimer = 0; const n = $('autoNote'); if (n) n.textContent = '已停下，由你来选。'; } };
    el.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => W.chooseCard(b.getAttribute('data-id'))));
    const mn = $('cardMin'), ex = $('cardExpand'), ca = $('cardAuto');
    if (mn) mn.addEventListener('click', () => W.setCardMin(true));
    if (ex) ex.addEventListener('click', () => W.setCardMin(false));
    if (ca) ca.addEventListener('click', () => W.toggleAuto());
    el.classList.toggle('min', !!S.cardMin);
    if (card.note) { const ta = $('cardNote'); if (ta) setTimeout(() => ta.focus(), 50); }
  }
  // 缩小窗口：卡片藏起来，只在右下角留一条；抉择还在等，时间也还停着
  W.setCardMin = function (flag) {
    S.cardMin = !!flag;
    const el = $('scrim');
    if (el) el.classList.toggle('min', S.cardMin);
    if (!S.cardMin) { const ta = $('cardNote'); if (ta) ta.focus(); else { const f = el && el.querySelector('.opt:not(:disabled)'); if (f) f.focus(); } }
  };
  // 自动抉择的开关：工具列和卡片上各有一个，状态共用
  W.toggleAuto = function (on) {
    S.auto = typeof on === 'boolean' ? on : !S.auto;
    const b = $('autoBtn');
    if (b) { b.classList.toggle('on', S.auto); b.textContent = S.auto ? '自动抉择：开' : '自动抉择'; }
    const ca = $('cardAuto');
    if (ca) { ca.classList.toggle('on', S.auto); ca.setAttribute('aria-pressed', String(S.auto)); ca.textContent = '自动抉择：' + (S.auto ? '开' : '关'); }
    if (S.auto && S.card && S.card.id !== 'writenote') {
      const card = S.card, note = $('autoNote');
      if (S.autoTimer) clearTimeout(S.autoTimer);
      const id = W.autoChoice(card);
      if (note) note.textContent = '稍后将选择「' + card.options.find(o => o.id === id).label + '」 · 点一下卡片就会停下';
      S.autoTimer = setTimeout(() => { if (S.card === card) W.chooseCard(id); }, 2200);
    } else if (!S.auto) {
      clearTimeout(S.autoTimer); S.autoTimer = 0;
      const note = $('autoNote');
      if (note && S.card) note.textContent = '自动抉择已停下，由你来选。';
    }
  };
  W.chooseCard = function (id) {
    const card = S.card;
    if (!card) return;
    // 禁用的选项（比如过了年龄线的「去考编」）不能选；自动抉择若碰巧指到它，就改选第一个可用的，免得卡片卡住
    let opt = card.options.find(o => o.id === id);
    if (opt && opt.disabled) opt = card.options.find(o => !o.disabled) || null;
    if (!opt) return;
    const ta = $('cardNote');
    S.lastNote = ta ? ta.value.trim() : '';
    clearTimeout(S.autoTimer); S.autoTimer = 0;
    S.card = null; S.cardMin = false; S.resolveCard(opt.id); S.resolveCard = null;
    const el = $('scrim');
    if (el) el.remove();
    S.lastT = performance.now();
  };

  // ---- 键盘 ----
  document.addEventListener('keydown', ev => {
    if (S.view !== 'game') return;
    const inText = ev.target && /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName);
    if (inText) return;
    if (ev.key === ' ') { ev.preventDefault(); W.togglePause(); }
    else if (ev.key === 'Escape' && S.card) W.setCardMin(!S.cardMin);
    else if (ev.key === 'f' || ev.key === 'F') W.fastForward();
    else if (/^[1-9]$/.test(ev.key) && S.card) W.chooseCard(S.card.options[Number(ev.key) - 1].id);
  });
  W.togglePause = function () {
    S.paused = !S.paused;
    const b = $('pauseBtn');
    if (b) { b.textContent = S.paused ? '▶ 继续' : '❚❚ 暂停'; b.classList.toggle('on', S.paused); }
  };
  W.fastForward = function () { if (S.wait) S.wait.acc = S.wait.dur; };
  W.setSpeed = function (x) {
    if (S.wait) { const f = S.wait.acc / S.wait.dur; S.wait.dur = Math.max(600, S.yearMs * (S.wait.part || 1) / x); S.wait.acc = f * S.wait.dur; }
    S.speed = x;
    document.querySelectorAll('#speeds button').forEach(b => b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-speed')) === x)));
  };
  W.setStage = function (label) { S.stage = label || ''; };
  // 页面切到后台时动画帧会停摆，明确进入暂停，回来后由玩家手动继续
  document.addEventListener('visibilitychange', () => {
    if (S.view !== 'game') return;
    if (document.hidden && !S.paused) { W.togglePause(); W.flash && W.flash('已暂停。回来后按空格键或「继续」接着走。'); }
    S.lastT = performance.now();
  });

  // ---- 抽签：先决定生源地，再查分 ----
  W.revealDraw = function (L, done) {
    const c = L.cand, cfg = L.cfg;
    const old = $('reveal');
    if (old) old.remove();
    const names = cfg.provinces.length ? cfg.provinces.map(p => p.name) : [c.prov.name];
    const total = cfg.provinces.reduce((a, p) => a + p.candidatesTotal, 0) || c.prov.candidatesTotal || 1;
    const share = (c.prov.candidatesTotal || 0) / total;
    const el = document.createElement('div');
    el.id = 'reveal';
    el.className = 'scrim reveal';
    el.innerHTML = '<div class="rv" role="status"><p class="kicker" id="rvK">正在决定生源地</p><div class="rv-big" id="rvMain"></div>' +
      '<p class="tiny" id="rvSub">没有人选择过自己在哪里考试。</p><p class="tiny" style="margin-top:22px">点一下画面可以跳过</p></div>';
    document.body.appendChild(el);
    const k = $('rvK'), main = $('rvMain'), sub = $('rvSub');
    // 各地满分不一样：上海 660、海南 900（标准分），查分时写明，滚动的数字也落在当地满分的范围里
    const fm = c.prov.fullMark || 750, fmTxt = '满分 ' + fm + ' 分' + (fm >= 900 ? '（标准分）' : '');
    const lo = fm >= 900 ? 260 : Math.round(fm * 0.13), hi = fm >= 900 ? 800 : Math.round(fm * 0.93);
    const T1 = 1900, T2 = 3900, T3 = 4800, LAND = 450;
    const t0 = performance.now();
    let finished = false, step = 0, nextAt = 0, timer = 0;
    const roll = () => names[Math.floor(Math.random() * names.length)];
    const finish = () => { if (finished) return; finished = true; clearTimeout(timer); el.remove(); done(); };
    // 按真实时间推进：后台标签页里定时器会被节流，但总时长不变
    const frame = () => {
      if (finished) return;
      const t = performance.now() - t0;
      if (t >= T3) return finish();
      if (t < T1) {
        if (t < T1 - LAND && t >= nextAt) { main.textContent = roll(); nextAt = t + Math.min(250, 55 + step * 12); step++; }
        if (t >= T1 - LAND) {
          main.textContent = c.prov.name; main.classList.add('land');
          sub.textContent = '机率：' + (share * 100).toFixed(1) + '% · 今年 ' + ((c.prov.candidatesTotal || 0) / 10000).toFixed(1) + ' 万考生';
        }
      } else if (t < T2) {
        if (k.textContent.indexOf('正在查分') < 0) { k.textContent = '正在查分 · ' + c.track.name; sub.textContent = fmTxt; step = 0; nextAt = 0; }
        if (t < T2 - LAND && t >= nextAt) { main.textContent = String(lo + Math.round(Math.random() * (hi - lo))); main.classList.remove('land'); nextAt = t + Math.min(230, 55 + step * 11); step++; }
        if (t >= T2 - LAND) {
          main.textContent = String(c.score); main.classList.add('land');
          sub.textContent = fmTxt + ' · 全省第 ' + c.rank.toLocaleString('zh-CN') + ' 名 · 前 ' + W.pct1(c.pct);
        }
      }
      timer = setTimeout(frame, 40);
    };
    el.addEventListener('click', finish);
    frame();
  };

  // ---- 复读一年以后再出分：新分数再用一个框浮出来，停在分数上，等玩家点「接着填志愿」 ----
  W.revealScore = function (L, info, done) {
    const c = L.cand, fm = c.prov.fullMark || 750;
    const old = $('reveal');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'reveal';
    el.className = 'scrim reveal';
    el.innerHTML = '<div class="rv" role="status"><p class="kicker" id="rvK">复读一年，再考一次</p><div class="rv-big" id="rvMain"></div>' +
      '<p class="tiny" id="rvSub">正在查分 · ' + esc(c.track.name) + ' · 满分 ' + fm + ' 分</p><p class="rv-diff" id="rvDiff"></p>' +
      '<div class="rows" id="rvBtn" style="justify-content:center;margin-top:18px;min-height:44px"></div><p class="tiny" id="rvTip" style="margin-top:14px">点一下画面可以直接出分</p></div>';
    document.body.appendChild(el);
    const k = $('rvK'), main = $('rvMain'), sub = $('rvSub'), diff = $('rvDiff'), btnBox = $('rvBtn'), tip = $('rvTip');
    const lo = fm >= 900 ? 260 : Math.round(fm * 0.13), hi = fm >= 900 ? 800 : Math.round(fm * 0.93), ROLL = 1700;
    const t0 = performance.now();
    let finished = false, landed = false, step = 0, nextAt = 0, timer = 0, auto = 0;
    const finish = () => { if (finished) return; finished = true; clearTimeout(timer); clearTimeout(auto); el.remove(); done(); };
    const land = () => {
      if (landed || finished) return;
      landed = true;
      main.textContent = String(c.score); main.classList.add('land');
      k.textContent = (info.attempts >= 2 ? '第三年出分' : '第二年出分') + ' · ' + c.prov.name + ' · ' + c.track.name;
      sub.textContent = '满分 ' + fm + ' 分 · 全省第 ' + c.rank.toLocaleString('zh-CN') + ' 名 · 前 ' + W.pct1(c.pct);
      const up = info.gain >= 0;
      diff.textContent = (info.attempts >= 2 ? '上一年 ' : '去年 ') + info.prev + ' 分，' + (up ? '高了 ' : '低了 ') + Math.abs(info.gain) + ' 分';
      diff.className = 'rv-diff ' + (up ? 'up' : 'down');
      tip.textContent = '';
      btnBox.innerHTML = '<button type="button" class="btn" id="rvGo">接着填志愿</button>';
      $('rvGo').addEventListener('click', finish);
      $('rvGo').focus();
      // 开着自动抉择的：停一下就走
      if (S.auto) auto = setTimeout(finish, 1600);
    };
    const frame = () => {
      if (finished || landed) return;
      const t = performance.now() - t0;
      if (t >= ROLL) return land();
      if (t >= nextAt) { main.textContent = String(lo + Math.round(Math.random() * (hi - lo))); nextAt = t + Math.min(200, 50 + step * 10); step++; }
      timer = setTimeout(frame, 40);
    };
    el.addEventListener('click', ev => { if (ev.target.closest('#rvGo')) return; land(); });
    frame();
  };

  // ---- 主界面 ----
  W.renderGame = function () {
    const L = S.life;
    S.view = 'game'; S.cache = {}; S.startedAt = S.lastT = performance.now();
    // 游戏界面用满窗口宽度：左栏是钱、地图和同年龄段，中间是重心、花钱与人生纪录，右栏是身份、家人和其余的数据
    $('main').classList.add('wide');
    const top = document.querySelector('.top');
    if (top) top.classList.add('ingame');
    $('main').innerHTML =
      '<div class="bar"><div class="in">' +
      '<span class="age" id="age">' + L.age + '岁</span>' +
      '<span id="stage"></span>' +
      '<span class="speeds" id="speeds">' + [1, 2, 4, 8].map(x => '<button type="button" data-speed="' + x + '" aria-pressed="' + (x === 1) + '">' + x + '×</button>').join('') + '</span>' +
      '<button type="button" class="tb" id="pauseBtn">❚❚ 暂停</button>' +
      '<button type="button" class="tb accent" id="ffBtn">快转到下一个抉择 »</button>' +
      '<button type="button" class="tb" id="autoBtn">自动抉择</button>' +
      '<button type="button" class="tb" id="noteBtn" title="给今年写一句话">✎ 写下想法</button>' +
      '<span class="tiny" id="clock"></span>' +
      '<span class="strip" id="strip"></span>' +
      '<i class="prog" id="prog"></i></div></div>' +
      '<div class="game-grid">' +
      '<div class="rail rail-left">' +
      '<section class="panel" id="money"></section>' +
      '<section class="panel game-map" id="gamemap"></section>' +
      '<section class="panel" id="rank"></section>' +
      '</div>' +
      '<div class="life-main">' +
      '<section class="panel" id="focus"></section>' +
      '<section class="panel" id="spend"></section>' +
      '<section class="panel" id="logpanel" aria-label="人生纪录"><div class="kicker">人生纪录</div><p class="tiny" style="margin:2px 0 4px">最新的在前</p><ul class="log" id="log"></ul></section>' +
      '</div>' +
      '<aside class="rail rail-right" aria-label="随时可看的数据">' +
      '<section class="panel" id="idcard"></section>' +
      '<section class="panel" id="family"></section>' +
      '<section class="panel" id="network"></section>' +
      '<section class="panel" id="peers"></section>' +
      '<section class="panel" id="same"></section>' +
      '<section class="panel" id="classmates"></section>' +
      '<section class="panel" id="charts"></section>' +
      '</aside>' +
      '</div>';
    $('foot').innerHTML = '<p>金额以 ' + esc(L.cfg.dataYear) + ' 年物价计。模拟依照公开统计，不是对任何人未来的预测。</p>';
    document.querySelectorAll('#speeds button').forEach(b => b.addEventListener('click', () => W.setSpeed(Number(b.getAttribute('data-speed')))));
    $('pauseBtn').addEventListener('click', W.togglePause);
    if (document.hidden) { S.paused = true; $('pauseBtn').textContent = '▶ 继续'; $('pauseBtn').classList.add('on'); }
    $('ffBtn').addEventListener('click', W.fastForward);
    $('noteBtn').addEventListener('click', () => W.writeNote());
    $('autoBtn').addEventListener('click', () => W.toggleAuto());
    W.updateGame();
    cancelAnimationFrame(S.raf);
    S.raf = requestAnimationFrame(loop);
  };
})(window.D750);

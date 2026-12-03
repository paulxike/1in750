window.D750 = window.D750 || {};
(function (W) {
  // 自动抉择：平行人生和界面上的「自动抉择」开关共用
  W.autoChoice = function (card) {
    const ids = card.options.filter(o => !o.disabled).map(o => o.id);
    if (!ids.length) return card.options[0].id;
    const has = id => ids.indexOf(id) >= 0, r = Math.random();
    // 有些选择按真实频率加权（比如去不去当兵、要不要二胎）
    const P = (W.cfgData && W.cfgData.prob) || {};
    const WGT = {
      // 在校生每年去当兵的比例没有官方统计，按很小的概率取（每年大约千分之三）
      army: { yes: 0.03, no: 0.97 },
      child: { yes: 0.75, later: 0.15, no: 0.1 },
      child2: { yes: ((P.birthOrder && P.birthOrder.second && P.birthOrder.first) ? clamp(P.birthOrder.second / P.birthOrder.first, 0.2, 0.8) : 0.4), no: 1 },
      marriageCrisis: { fix: 0.55, stay: 0.15, divorce: 0.3 },
      // 南下深圳：辞了铁饭碗南下的人在职工里是极少数（估计 5%），绝大多数人留在原地
      south: { go: 0.05, stay: 0.95 },
      // 没考上：再考一年的人大约三成（模型估计）
      fail: { repeat: 0.3, work: 0.7 },
      minor: { double: 0.3, audit: 0.35, no: 0.35 },
      exchange: { go: 0.3, online: 0.35, no: 0.35 },
      parentingSplit: { family: 0.35, grand: 0.4, nurse: 0.25 },
      schoolChoice: { district: 0.35, private: 0.2, near: 0.45 },
      internalMove: { move: 0.45, stay: 0.55 },
      relocate: { move: 0.4, stay: 0.6 },
      overtime: { talk: 0.4, endure: 0.35, refuse: 0.25 },
      emergencyFund: { reserve: 0.5, learn: 0.3, enjoy: 0.2 },
      prepayMortgage: { prepay: 0.4, cash: 0.4, refi: 0.2 },
      chronicPlan: { treat: 0.45, life: 0.4, ignore: 0.15 },
      parentsNear: { move: 0.3, visit: 0.45, money: 0.25 },
      retireWork: { reemploy: 0.25, teach: 0.15, biz: 0.1, kids: 0.25, rest: 0.25 }
    };
    const w = card.w || WGT[card.id];
    if (w) {
      const enabled = card.options.filter(o => !o.disabled), opts = enabled.filter(o => w[o.id] != null).map(o => ({ o, wt: w[o.id] }));
      let tot = opts.reduce((a, x) => a + x.wt, 0);
      // 写了权重的合计不到 1 时，剩下的那一份归没写权重的选项（比如时代的机会只写了「去」的概率，「不去」占其余）
      const rest = enabled.filter(o => w[o.id] == null);
      if (rest.length && tot < 1) { const each = (1 - tot) / rest.length; for (const o of rest) opts.push({ o, wt: each }); tot += each * rest.length; }
      let x = r * tot;
      for (const it of opts) { x -= it.wt; if (x <= 0) return it.o.id; }
      return opts.length ? opts[opts.length - 1].o.id : enabled[0].id;
    }
    switch (card.id) {
      case 'path': return has('fill') ? 'fill' : ids[0];
      case 'priority': return r < 0.4 ? 'school' : r < 0.75 ? 'major' : 'city';
      case 'strategy': return r < 0.25 ? 'rush' : r < 0.8 ? 'steady' : 'safe';
      case 'major': return ids[Math.floor(r * ids.length)];
      case 'gongfei': return r < 0.3 ? 'yes' : 'no';
      case 'army': return r < 0.25 ? 'yes' : 'no';
      case 'graduate': {
        // 过去的年代没有考公、考编、基层项目这些选项，指到的选项不在卡片里时，就选找工作
        let c = 'job';
        if (has('zhibo') && r < 0.05) c = 'zhibo';
        else if (has('tuimian') && r < 0.55) c = 'tuimian';
        else if (has('grass') && r >= 0.55 && r < 0.59) c = 'grass';
        else if (has('teacher') && r >= 0.59 && r < 0.74) c = 'teacher';
        else if (has('master') && r >= 0.74 && r < 0.86) c = 'master';
        else if (has('upgrade') && r >= 0.74 && r < 0.92) c = 'upgrade';
        else if (r >= 0.86 && r < 0.93 && has('civil')) c = 'civil';
        else if (has('abroad') && r >= 0.93 && r < 0.95) c = 'abroad';
        return has(c) ? c : 'job';
      }
      case 'civilAgain': return r < 0.4 ? 'again' : 'work';
      case 'grassEnd': return r < 0.6 ? 'civil' : 'work';
      case 'sbld': return r < 0.08 ? 'yes' : 'no';
      case 'masterGrad': return r < 0.9 ? 'work' : r < 0.96 ? 'phd' : has('civil') ? 'civil' : 'work';
      case 'startup': return r < 0.2 ? 'quit' : r < 0.45 ? 'side' : 'no';
      case 'bizFail': return r < 0.65 ? 'work' : r < 0.8 ? 'again' : 'free';
      case 'tenureFail': return r < 0.5 ? 'rd' : r < 0.75 ? 'faculty2' : 'postdoc';
      case 'postdocEnd': return r < 0.5 ? 'faculty' : r < 0.8 ? 'rd' : 'research';
      case 'switch': return r < 0.7 ? 'no' : r < 0.9 ? 't0' : 't1';
      case 'pause': return r < 0.92 ? 'heart' : 'never';
      case 'team': return r < 0.35 ? 'yes' : 'no';
      case 'lab': return r < 0.45 ? 'yes' : 'no';
      case 'second': return r < 0.5 ? 'again' : 'work';
      case 'third': return r < 0.4 ? 'again' : 'work';
      case 'firstJob': return r < 0.5 ? 'o0' : r < 0.8 ? 'o1' : 'o2';
      case 'jobchange': return r < 0.5 ? 'go' : 'stay';
      case 'civilMid': return r < 0.3 ? 'quit' : 'stay';
      case 'parttimeMaster': return r < 0.4 ? 'yes' : 'no';
      case 'marriage': return r < 0.75 ? 'yes' : r < 0.92 ? 'later' : 'no';
      case 'marriageCrisis': return r < 0.7 ? 'fix' : r < 0.9 ? 'stay' : 'divorce';
      case 'child': return r < 0.7 ? 'yes' : r < 0.9 ? 'later' : 'no';
      case 'child2': return r < 0.4 ? 'yes' : 'no';
      case 'house': return has('buy') && r < 0.7 ? 'buy' : 'no';
      case 'car': return r < 0.6 ? 'buy' : 'no';
      case 'layoff': return r < 0.55 ? 'find' : r < 0.63 && has('civil') ? 'civil' : r < 0.78 ? 'flex' : r < 0.9 ? 'gig' : 'rest';
      case 'parents': return r < 0.4 ? 'full' : r < 0.5 ? 'home' : 'money';
      case 'health': return r < 0.6 ? 'treat' : 'wait';
      case 'elastic': return r < 0.85 ? 'on' : r < 0.93 ? 'early' : 'late';
      default: return ids[0];
    }
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
})(window.D750);

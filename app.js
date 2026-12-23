// Screens and actions. Budget rules live in core.js, saving in store.js.
(function () {
  const C = window.Core, $ = (s) => document.querySelector(s);
  const app = $('#app'), sheet = $('#sheet'), toastEl = $('#toast');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wideMq = matchMedia('(min-width: 900px)');
  const now = () => new Date();
  let store, data = null, user, problem = null, form = null, startData = null;
  const ui = { who: 'n', tab: 'spending', person: 'both', cutWho: 'n', card: null, open: null, k: null, year: null, month: null, sel: {}, group: 'cat', showPaid: false, hidePaid: false };
  try { const w = localStorage.getItem('budget-who'); if (w === 'o' || w === 'n') ui.who = ui.cutWho = w; } catch (e) { /* optional */ }

  const DEFAULTS = {
    people: { o: 'Osh', n: 'Nobi' }, days: [7, 22],
    cats: [['inc', 'Income', 'income'], ['sav', 'Savings', 'savings'], ['inv', 'Investments', 'savings'], ['uti', 'Utilities', 'expense'], ['food', 'Food', 'expense'], ['care', 'Personal care', 'expense'], ['cc', 'Credit cards', 'expense'], ['inst', 'Installments', 'expense'], ['debt', 'Debt', 'expense'], ['fam', 'Family support', 'expense'], ['fun', 'Fun fund', 'expense'], ['sub', 'Subscriptions', 'expense'], ['oth', 'Others', 'expense'], ['fund', 'Sinking funds', 'fund']].map(([id, name, kind]) => ({ id, name, kind })),
    accts: ['SeaBank', 'GCash', 'Maya', 'GoTyme', 'BDO', 'Cash'].map((name) => ({ id: name.toLowerCase(), name }))
  };

  // ---------- Reading the data ----------
  const set = () => data.meta.settings;
  const days = () => set().days;
  const pName = (p) => set().people[p];
  const cat = (id) => set().cats.find((c) => c.id === id) || { id, name: 'Others', kind: 'expense' };
  const kindOf = (i) => cat(i.cat).kind;
  const acctName = (id) => (set().accts.find((a) => a.id === id) || {}).name || '';
  const items = () => Object.entries(data.items).filter(([, i]) => i && i.name && i.cat).map(([id, i]) => ({ id, ...i })).sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name));
  const nowKey = () => C.current(days(), now());
  const dateText = (k, short) => { const d = C.date(k, days()); return (short ? C.MONTHS[d.getMonth()].slice(0, 3) : C.MONTHS[d.getMonth()]) + ' ' + d.getDate(); };
  const fullDate = (k) => dateText(k) + ', ' + C.parts(k).y;
  const newId = () => (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : Date.now().toString(36) + Math.random().toString(36).slice(2)).slice(0, 20);

  // ---------- Small pieces ----------
  const icon = (d, n = 24, w = 2) => `<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const I = {
    more: icon('<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>', 22, 2.6),
    left: icon('<path d="M15 5l-7 7 7 7"/>', 20, 2.4), right: icon('<path d="M9 5l7 7-7 7"/>', 20, 2.4), x: icon('<path d="M6 6l12 12M18 6L6 18"/>', 20, 2.4),
    tick: icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16, 3.4), plus: icon('<path d="M12 5v14M5 12h14"/>', 26, 2.6),
    cutoff: icon('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'), installments: icon('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h4"/>'),
    savings: icon('<path d="M5 8h14l-1.5 12h-11zM9 8V6a3 3 0 016 0v2"/>'), analytics: icon('<path d="M5 20V11M12 20V4M19 20v-6"/>'),
    money: icon('<path d="M4 8h13l-3-3M20 16H7l3 3"/>'), networth: icon('<path d="M4 17l5-6 4 3 7-8M15 6h5v5"/>'), settings: icon('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>')
  };
  // Every control gets a stable id so keyboard focus survives a redraw.
  const seg = (name, value, opts, act, cls = '') => `<div class="seg ${cls}" role="group" aria-label="${esc(name)}">${opts.map(([v, t]) => `<button type="button" id="sg-${act}-${v}" data-act="${act}" data-v="${v}" aria-pressed="${v === value}">${esc(t)}</button>`).join('')}</div>`;
  const people = () => [['o', pName('o')], ['n', pName('n')]];
  const check = (id, on, label, attrs) => `<button type="button" class="tick" role="checkbox" id="${id}" aria-checked="${on}" aria-label="${esc(label)}" ${attrs}><span>${I.tick}</span></button>`;
  const toast = (msg, undo) => {
    clearTimeout(toast.t); toastEl.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button" data-act="undo">Undo</button>' : ''}`;
    toast.undo = undo; toastEl.classList.add('on'); toast.t = setTimeout(() => toastEl.classList.remove('on'), undo ? 8000 : 4500);
  };
  const clone = (x) => JSON.parse(JSON.stringify(x));

  // ---------- Address ----------
  const SCREENS = ['cutoff', 'money', 'installments', 'savings', 'analytics', 'networth', 'setup'];
  const screen = () => { const s = location.hash.slice(1).split('-')[0]; return SCREENS.includes(s) ? s : 'cutoff'; };
  const readHash = () => { const k = location.hash.slice(1).split('-')[1]; if (C.validKey(k)) ui.k = k; };
  const goCutoff = (k, s = screen()) => { ui.k = k; history.replaceState(null, '', `#${s}-${k}`); render(); };

  // ---------- Cutoff ----------
  const topBar = (inner) => `<header class="top">${inner}</header>`;
  const cutNav = (k) => `<div class="datenav"><button type="button" class="round" id="prev" data-act="step" data-v="-1" aria-label="Previous cutoff, ${dateText(C.prev(k))}">${I.left}</button><h1>${fullDate(k)}</h1><button type="button" class="round" id="next" data-act="step" data-v="1" aria-label="Next cutoff, ${dateText(C.next(k))}">${I.right}</button></div>`;
  const status = (s) => !s.income ? 'No income' : s.left < 0 ? C.peso(-s.left) + ' over' : s.left === 0 ? 'Balanced' : C.peso(s.left) + ' left';
  const mark = (s) => !s.planned && !s.income ? 'Empty' : !s.income ? 'No income' : s.left < 0 ? 'Over' : 'OK';

  // Every cutoff of the year in one strip, with the last and next year one tap away.
  function strip(k, list) {
    const y = C.parts(k).y, now1 = nowKey(), keys = [C.key(y - 1, 12, 2), ...C.yearKeys(y), C.key(y + 1, 1, 1)];
    const st = (q) => { const m = C.P.map((p) => mark(C.summary(list, q, p, kindOf))); return wideMq.matches ? (m.includes('Over') ? 'Over' : m.every((x) => x === 'Empty') ? 'Empty' : m.includes('No income') ? 'No income' : 'OK') : m[C.P.indexOf(ui.who)]; };
    return `<div class="strip" id="strip" role="group" aria-label="Cutoffs">${keys.map((q) => { const m = st(q), other = C.parts(q).y !== y; return `<button type="button" id="q-${q}" data-act="cut" data-k="${q}" ${q === k ? 'aria-current="date"' : ''} class="${m === 'Over' ? 'over' : ''} ${q === now1 ? 'now' : ''}"><b>${dateText(q, 1)}</b><span>${other ? C.parts(q).y : q === now1 && m === 'OK' ? 'Current' : m}</span></button>`; }).join('')}</div>`;
  }
  // Income against what is planned. The longer of the two fills the bar.
  function meter(s) {
    const top = Math.max(s.income, s.planned) || 1, w = (v) => v / top * 100;
    const segs = [['savings', 'Savings'], ['expense', 'Bills'], ['fund', 'Funds']];
    return `<div class="meter" role="img" aria-label="${C.peso(s.planned)} planned${s.income ? ' against ' + C.peso(s.income) + ' income' : ''}"><div class="mbar">${segs.map(([k]) => s[k] ? `<i class="${k}" style="width:${w(s[k])}%"></i>` : '').join('')}</div>${s.income && s.left < 0 ? `<u style="width:${w(-s.left)}%"></u>` : ''}</div>
      <p class="mlegend">${segs.filter(([k]) => s[k]).map(([k, t]) => `<span><i class="${k}"></i>${t} <b>${C.peso(s[k])}</b></span>`).join('') || '<span>Nothing planned yet</span>'}${s.income && s.left < 0 ? `<span class="bad"><i class="overkey"></i>Over income <b>${C.peso(-s.left)}</b></span>` : ''}</p>`;
  }
  const amtInput = (i, k, p) => { const v = C.value(i, k, p); return `<label class="amtin">${kindOf(i) === 'income' ? '<span aria-hidden="true">₱</span>' : ''}<input id="am-${i.id}-${p}" data-chg="amt" data-id="${i.id}" data-p="${p}" inputmode="decimal" autocomplete="off" aria-label="${esc(i.name)}, ${esc(pName(p))}'s amount for this cutoff" value="${v ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : ''}" ${wideMq.matches && !v ? 'placeholder="0"' : ''}></label>`; };
  const incomeRows = (list, k, p) => {
    const rows = list.filter((i) => kindOf(i) === 'income' && C.value(i, k, p));
    return rows.length ? rows.map((i) => `<div class="inc"><button type="button" class="linkrow" id="in-${i.id}-${p}" data-act="edit" data-id="${i.id}">${esc(i.name)}</button>${amtInput(i, k, p)}</div>`).join('')
      : `<div class="inc none"><label for="incq-${p}">${esc(pName(p))}'s income</label><span class="amtin"><span aria-hidden="true">₱</span><input id="incq-${p}" data-chg="income" data-p="${p}" inputmode="decimal" autocomplete="off" placeholder="Enter" value=""></span></div>`;
  };
  const groupsFor = (list, k, test) => set().cats.filter((c) => c.kind !== 'income').map((c) => ({ c, rows: list.filter((i) => cat(i.cat).id === c.id && test(i)) })).filter((g) => g.rows.length);

  function vCutoff() {
    const k = ui.k, list = items();
    if (wideMq.matches) return vCutoffWide(k, list);
    const p = ui.who, sums = Object.fromEntries(C.P.map((q) => [q, C.summary(list, k, q, kindOf)])), s = sums[p];
    const has = (i) => C.value(i, k, p) > 0, on = (i) => C.paid(i, k, p), bills = list.filter((i) => kindOf(i) !== 'income' && has(i)), done = bills.filter(on);
    const row = (i, sub) => `<li class="bill ${on(i) ? 'done' : ''}">${check(`pd-${i.id}`, on(i), i.name + ' paid', `data-act="paid" data-id="${i.id}" data-p="${p}"`)}<button type="button" class="name" id="ed-${i.id}" data-act="edit" data-id="${i.id}"><b>${esc(i.name)}</b><small>${esc(sub)}</small></button>${amtInput(i, k, p)}</li>`;
    const acct = (i) => acctName(i.acct) || 'No account set';
    let body;
    if (!bills.length) body = `<div class="blank"><h2>Nothing planned yet</h2><p>Copy the last cutoff to start, or tap + to add an item.</p><button type="button" class="btn blue" id="copy" data-act="copy" data-p="${p}">Copy from ${dateText(C.prev(k))}</button></div>`;
    else if (ui.group === 'acct') body = acctRows(k, p).map((r) => { const ok = r.was === r.sum; return `<div class="ghead"><h2>${esc(r.name)}</h2><b>${C.peso(r.sum)}</b>${r.id ? `<button type="button" class="pill" role="checkbox" aria-checked="${ok}" id="gm-${esc(r.id)}" data-act="moved" data-p="${p}" data-id="${esc(r.id)}" data-v="${r.sum}">${ok ? I.tick + 'Money in' : 'Money in?'}</button>` : ''}</div>${r.was != null && !ok ? `<p class="gnote">You put in ${C.peso(r.was)}, but the amount changed.</p>` : ''}<ul>${bills.filter((i) => (i.acct && acctName(i.acct) ? i.acct : '') === r.id).map((i) => row(i, cat(i.cat).name)).join('')}</ul>`; }).join('');
    else body = (groupsFor(list, k, (i) => has(i) && !on(i)).map(({ c, rows }) => `<div class="ghead"><h2>${esc(c.name)}</h2>${rows.length > 1 ? `<b>${C.peso(C.sum(rows.map((i) => C.value(i, k, p))))}</b>` : ''}</div><ul>${rows.map((i) => row(i, acct(i))).join('')}</ul>`).join('') || '<div class="blank"><h2>All paid</h2><p>Every bill in this cutoff is done.</p></div>') +
      (done.length ? `<button type="button" class="paidhead" id="paidhead" data-act="showpaid" aria-expanded="${!!ui.showPaid}"><span>Paid (${done.length})</span><b>${C.peso(s.paid)}</b><i>${I.right}</i></button>${ui.showPaid ? `<ul>${done.map((i) => row(i, acct(i))).join('')}</ul>` : ''}` : '');
    return topBar(strip(k, list) + `<div class="pcards" role="group" aria-label="Person">${C.P.map((q) => { const x = sums[q]; return `<button type="button" id="pc-${q}" data-act="who" data-v="${q}" aria-pressed="${q === p}"><span>${esc(pName(q))}</span><strong class="${x.income && x.left < 0 ? 'over' : ''}">${status(x)}</strong><small>${x.planned && !x.toPay ? 'All paid' : C.peso(x.toPay) + ' to pay'}</small></button>`; }).join('')}</div>`) +
      `<main class="page cutoff"><section class="card flow"><h1>${fullDate(k)}</h1>${incomeRows(list, k, p)}${meter(s)}</section>
      <div class="tools">${seg('Group bills by', ui.group, [['cat', 'By category'], ['acct', 'By account']], 'group')}<button type="button" class="round" id="more" data-act="more" aria-label="More actions">${I.more}</button></div>
      <section class="card bills">${body}</section></main>`;
  }
  function vCutoffWide(k, list) {
    const sums = C.P.map((p) => [p, C.summary(list, k, p, kindOf)]);
    const groups = groupsFor(list, k, (i) => C.both(i, k) > 0), hid = ui.hidePaid;
    const open = (i) => C.P.some((p) => C.value(i, k, p) && !C.paid(i, k, p));
    const cell = (i, p) => { const v = C.value(i, k, p), on = C.paid(i, k, p); return `<td class="num"><span class="amt ${on && v ? 'done' : ''}">${amtInput(i, k, p)}${v ? check(`pd-${i.id}-${p}`, on, `${i.name} paid by ${pName(p)}`, `data-act="paid" data-id="${i.id}" data-p="${p}"`) : '<i class="notick"></i>'}</span></td>`; };
    const shown = groups.map((g) => ({ ...g, vis: hid ? g.rows.filter(open) : g.rows })).filter((g) => g.vis.length), paidN = groups.reduce((a, g) => a + g.rows.filter((i) => !open(i)).length, 0);
    return `<main class="page cutoff"><div class="pagehead">${cutNav(k)}<div class="actions">${k === nowKey() ? '' : `<button type="button" class="link" id="today" data-act="today">Go to ${dateText(nowKey())}</button>`}<button type="button" class="btn plain" id="more" data-act="more">More actions</button><button type="button" class="btn blue" id="addwide" data-act="add">Add item</button></div></div>${strip(k, list)}
      <div class="two">${sums.map(([p, s]) => `<section class="card flow"><div class="fhead"><h2>${esc(pName(p))}</h2><strong class="${s.income && s.left < 0 ? 'bad' : ''}">${status(s)}</strong></div>${incomeRows(list, k, p)}${meter(s)}<p class="ends mute"><span>${C.peso(s.paid)} paid</span><span>${C.peso(s.toPay)} to pay</span></p></section>`).join('')}</div>
      <section class="card flush"><table class="t"><thead><tr><th scope="col">Bill</th><th scope="col">Account</th>${C.P.map((p) => `<th scope="col" class="num">${esc(pName(p))}<i class="notick">Paid</i></th>`).join('')}</tr></thead>
      ${shown.map(({ c, rows, vis }) => `<tbody><tr class="g"><th scope="rowgroup" colspan="2">${esc(c.name)}</th>${C.P.map((p) => { const t = C.sum(rows.map((i) => C.value(i, k, p))); return `<td class="num">${t ? `<span class="amt">${C.peso(t)}<i class="notick"></i></span>` : ''}</td>`; }).join('')}</tr>${vis.map((i) => `<tr><th scope="row"><button type="button" class="linkrow" id="ed-${i.id}" data-act="edit" data-id="${i.id}">${esc(i.name)}</button></th><td>${esc(acctName(i.acct)) || '<span class="mute">No account set</span>'}</td>${C.P.map((p) => cell(i, p)).join('')}</tr>`).join('')}</tbody>`).join('') || `<tbody><tr><td colspan="4" class="none">${groups.length ? 'Everything here is paid.' : 'Nothing planned yet. Add an item, or copy the last cutoff from More actions.'}</td></tr></tbody>`}
      </table></section>${paidN ? `<button type="button" class="link start" id="hidepaid" data-act="hidepaid">${hid ? `Show ${paidN} paid` : `Hide ${paidN} paid`}</button>` : ''}</main>`;
  }

  // ---------- Money per account ----------
  function acctRows(k, p) {
    const m = {};
    for (const i of items()) { const v = C.value(i, k, p); if (!v || kindOf(i) === 'income') continue; const id = i.acct && acctName(i.acct) ? i.acct : ''; (m[id] = m[id] || { id, sum: 0, names: [] }).sum += v; m[id].names.push(i.name); }
    const moved = (data.moves[k] || {}).m || {};
    return set().accts.map((a) => m[a.id]).concat(m['']).filter(Boolean).map((r) => ({ ...r, sum: C.cents(r.sum), was: moved[p + '_' + r.id], name: r.id ? acctName(r.id) : 'No account set' }));
  }
  function vMoney() {
    const k = ui.k, block = (p) => {
      const rows = acctRows(k, p), rem = C.sum(rows.filter((r) => r.was !== r.sum).map((r) => r.sum));
      return `<section class="moneycol">${wideMq.matches ? `<h2>${esc(pName(p))}</h2>` : ''}${rows.map((r) => {
        const on = r.was === r.sum, sub = r.names.slice(0, 4).join(', ') + (r.names.length > 4 ? ` and ${r.names.length - 4} more` : '');
        const inner = `<span class="grow"><b>${esc(r.name)}</b><small>${esc(sub)}</small>${r.was != null && !on ? `<small class="bad">You moved ${C.peso(r.was)}, but the amount changed.</small>` : ''}${r.id ? '' : '<small>Set an account on these items first.</small>'}</span><strong>${C.peso(r.sum)}</strong>`;
        return r.id ? `<button type="button" class="move ${on ? 'on' : ''}" role="checkbox" aria-checked="${on}" id="mv-${p}-${esc(r.id)}" data-act="moved" data-p="${p}" data-id="${esc(r.id)}" data-v="${r.sum}"><span class="box">${I.tick}</span>${inner}</button>` : `<div class="move">${inner}</div>`;
      }).join('') || '<section class="card empty"><p>No money to move for this cutoff.</p></section>'}<p class="remain"><span>${rem ? 'Still to move' : 'All money is in place'}</span><strong>${C.peso(rem)}</strong></p></section>`;
    };
    return `<main class="page"><div class="pagehead"><div class="titles"><h1>Money per account</h1><p>Put these amounts in each account, then tick each when done.</p></div></div>${cutNav(k).replace('<h1>', '<p class="when">').replace('</h1>', '</p>')}${wideMq.matches ? `<div class="two">${C.P.map(block).join('')}</div>` : seg('Person', ui.who, people(), 'who') + block(ui.who)}</main>`;
  }

  // ---------- Installments ----------
  const insts = () => items().filter((i) => i.inst);
  const whoPays = (i) => { const { o, n } = i.inst; return o && n ? `${pName('o')} ${C.peso(o)} and ${pName('n')} ${C.peso(n)}` : o ? `${pName('o')} ${C.peso(o)}` : n ? `${pName('n')} ${C.peso(n)}` : ''; };
  function vInstallments() {
    const from = C.openMonth(days(), now()), all = insts();
    const live = all.filter((i) => i.inst.end && C.monthsLeft(i.inst, from) > 0).sort((a, b) => a.inst.end.localeCompare(b.inst.end));
    const noEnd = all.filter((i) => !i.inst.end), done = all.filter((i) => i.inst.end && !C.monthsLeft(i.inst, from));
    const total = C.sum(live.map((i) => C.owed(i.inst, from))), month = C.sum(live.map((i) => C.dueIn(i.inst, from)));
    const last = live.length ? live[live.length - 1].inst.end : from, span = C.monthsBetween(from, last);
    return `<section class="hero"><h1>Installments</h1><strong>${C.peso0(total)} left to pay</strong><p>${live.length ? `${C.peso0(month)} due in ${C.monthText(from)}` : 'Nothing to pay from ' + C.monthText(from)}</p></section><main class="page cols">
      <section class="card"><h2>When each one ends</h2>${live.length ? `<p class="ends mute"><span>${C.monthText(from, 1)}</span><span>${C.monthText(last, 1)}</span></p>${live.map((i) => { const left = C.monthsLeft(i.inst, from), open = ui.open === i.id; return `<div class="plan"><button type="button" id="pl-${i.id}" data-act="open" data-id="${i.id}" aria-expanded="${open}"><span class="ends"><b>${esc(i.name)}</b><b>${C.peso0(C.owed(i.inst, from))}</b></span><span class="track"><i style="width:${C.monthsBetween(from, i.inst.end) / span * 100}%"></i></span><span class="ends mute"><span>${C.peso(i.inst.monthly)} a month</span><span>Ends ${C.monthText(i.inst.end, 1)}</span></span></button>${open ? `<div class="detail"><p>${left} ${left === 1 ? 'month' : 'months'} left. ${esc(whoPays(i))} every cutoff${i.acct ? ', from ' + esc(acctName(i.acct)) : ''}.</p>${i.note ? `<p>${esc(i.note)}</p>` : ''}<button type="button" class="btn plain" id="ei-${i.id}" data-act="inst" data-id="${i.id}">Edit installment</button></div>` : ''}</div>`; }).join('')}` : '<p class="mute">No installments running.</p>'}</section>
      <div class="stack">${noEnd.map((i) => `<section class="card warn"><div class="cardhead"><h2>${esc(i.name)}</h2><b>${C.peso(i.inst.monthly)} a month</b></div><p>No end date yet, so it isn't in the total or in your coming cutoffs.</p><button type="button" class="btn ink" id="ei-${i.id}" data-act="inst" data-id="${i.id}">Set end date</button></section>`).join('')}
      <button type="button" class="btn blue" id="newinst" data-act="inst">Add installment</button>
      ${done.length ? `<details class="card" id="done"><summary>Finished (${done.length})</summary>${done.map((i) => `<button type="button" class="line" id="ei-${i.id}" data-act="inst" data-id="${i.id}"><span>${esc(i.name)}</span><span class="mute">Ended ${C.monthText(i.inst.end, 1)}</span></button>`).join('')}</details>` : ''}</div></main>`;
  }

  // ---------- Savings ----------
  function vSavings() {
    const up = nowKey(), list = items().filter((i) => ['savings', 'fund'].includes(kindOf(i))).map((i) => ({ ...i, have: C.saved(i, up) }));
    const row = (i) => { const pct = i.target ? Math.min(100, i.have / i.target * 100) : 0; return `<button type="button" class="fund" id="fd-${i.id}" data-act="fund" data-id="${i.id}"><span class="ends"><b>${esc(i.name)}</b><b>${C.peso(i.have)}</b></span>${i.target ? `<span class="track violet" role="img" aria-label="${Math.round(pct)} percent of target"><i style="width:${pct}%"></i></span><span class="ends mute"><span>${i.have >= i.target ? 'Target reached' : C.peso(i.target - i.have) + ' to go of ' + C.peso(i.target)}</span><span>${Math.floor(pct)}%</span></span>` : `<span class="ends"><small>${esc(acctName(i.acct))}</small><span class="settarget">Set target</span></span>`}</button>`; };
    const sec = (kind, title) => { const l = list.filter((i) => kindOf(i) === kind); return `<section class="card"><h2>${title}</h2>${l.map(row).join('') || '<p class="mute">None yet.</p>'}</section>`; };
    return `<section class="hero"><h1>Savings and funds</h1><strong>${C.peso(C.sum(list.map((i) => i.have)))} set aside</strong><p>Planned amounts up to ${fullDate(up)}</p></section><main class="page cols">${sec('savings', 'Savings')}${sec('fund', 'Sinking funds')}<button type="button" class="btn blue" id="addfund" data-act="add" data-cat="fund">Add to savings or a fund</button></main>`;
  }

  // ---------- Analytics ----------
  const yearNav = (y, title) => `<div class="datenav"><button type="button" class="round" id="yprev" data-act="year" data-v="-1" aria-label="Previous year">${I.left}</button><h1>${title} ${y}</h1><button type="button" class="round" id="ynext" data-act="year" data-v="1" aria-label="Next year">${I.right}</button></div>`;
  const niceTop = (m) => { if (m <= 0) return 1000; const e = Math.pow(10, Math.floor(Math.log10(m))); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((x) => x * e).find((x) => x >= m * 1.02) || 20 * e; };
  // cols: [{label, tip, parts:[{v, cls}]}]
  function columns(id, cols, top, act = 'pick') {
    const sel = ui.sel[id];
    return `<div class="plot"><div class="grid"><span style="bottom:100%">${C.peso0(top)}</span><span style="bottom:50%">${C.peso0(top / 2)}</span></div><div class="colset" style="grid-template-columns:repeat(${cols.length},minmax(0,1fr))">${cols.map((c, i) => `<button type="button" id="c-${id}-${i}" data-act="${act}" data-id="${id}" data-v="${i}" aria-label="${esc(c.tip)}" aria-pressed="${i === sel}">${c.parts.map((q) => `<i class="${q.cls || ''}" style="height:${q.v / top * 100}%"></i>`).join('')}</button>`).join('')}</div></div><div class="axis" aria-hidden="true" style="grid-template-columns:repeat(${cols.length},minmax(0,1fr))">${cols.map((c) => `<span>${c.label}</span>`).join('')}</div>`;
  }
  const mLab = (m) => wideMq.matches ? C.MONTHS[m].slice(0, 3) : C.MONTHS[m][0];
  const readout = (a, b) => `<p class="read" aria-live="polite"><b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}</p>`;
  function aSpending(y, list) {
    const ps = ui.person === 'both' ? C.P : [ui.person], ex = list.filter((i) => kindOf(i) === 'expense');
    const m = C.MONTHS.map((_, j) => Object.fromEntries(C.P.map((p) => [p, C.sum(ex.map((i) => C.value(i, C.key(y, j + 1, 1), p) + C.value(i, C.key(y, j + 1, 2), p)))])));
    const tot = m.map((x) => C.sum(ps.map((p) => x[p]))), all = C.sum(tot);
    const picker = seg('Show spending for', ui.person, [['both', 'Both'], ...people()], 'person');
    if (!all) return picker + `<section class="card empty"><h2>No expenses in ${y}</h2></section>`;
    const hi = tot.indexOf(Math.max(...tot)), s = ui.sel.spend == null ? (ui.sel.spend = hi) : ui.sel.spend;
    const cats = set().cats.filter((c) => c.kind === 'expense').map((c) => ({ c, v: C.sum(ex.filter((i) => i.cat === c.id).flatMap((i) => C.yearKeys(y).map((k) => C.sum(ps.map((p) => C.value(i, k, p)))))) })).filter((x) => x.v).sort((a, b) => b.v - a.v);
    const debt = C.sum(cats.filter((x) => ['cc', 'inst'].includes(x.c.id)).map((x) => x.v));
    const cy = C.parts(nowKey()).y, note = y >= cy && nowKey() < C.key(y, 12, 2) ? '<p class="mute">Includes amounts already planned for later cutoffs.</p>' : '';
    return `${picker}<section class="card"><h2>${C.MONTHS[hi]} is the most expensive month</h2>${note}${readout(`${C.MONTHS[s]}: ${C.peso0(tot[s])}`, ps.length > 1 ? `${pName('o')} ${C.peso0(m[s].o)}, ${pName('n')} ${C.peso0(m[s].n)}` : `${pName(ps[0])} only`)}${ps.length > 1 ? `<p class="legend"><span><i></i>${esc(pName('o'))}</span><span><i class="b"></i>${esc(pName('n'))}</span></p>` : ''}${columns('spend', m.map((x, j) => ({ label: mLab(j), tip: `${C.MONTHS[j]}, ${C.peso0(tot[j])}`, parts: ps.slice().reverse().map((p) => ({ v: x[p], cls: p === 'n' ? 'b' : '' })) })), niceTop(Math.max(...tot)))}</section>
    <section class="card"><h2>${debt ? `Cards and installments are ${Math.round(debt / all * 100)}% of expenses` : 'Where the money goes'}</h2><p class="mute">${C.peso0(all)} in all</p><ul class="rank">${cats.map((x) => `<li><span class="ends"><span>${esc(x.c.name)}</span><b>${C.peso0(x.v)}</b></span><i class="${['cc', 'inst'].includes(x.c.id) ? '' : 'lite'}" style="width:${x.v / cats[0].v * 100}%"></i></li>`).join('')}</ul></section>${aCompare(y, ex, ps)}`;
  }
  function aCompare(y, ex, ps) {
    // Same stretch of both years, up to the latest cutoff that has arrived.
    const nk = nowKey(), keys = C.yearKeys(y).filter((k) => k <= nk); if (!keys.length) return '';
    const back = (k) => (y - 1) + k.slice(4), tot = (l, f) => C.sum(l.flatMap((i) => keys.map((k) => C.sum(ps.map((p) => C.value(i, f(k), p))))));
    const a = tot(ex, back), b = tot(ex, (k) => k); if (!a || !b) return '';
    const rows = set().cats.filter((c) => c.kind === 'expense').map((c) => { const l = ex.filter((i) => i.cat === c.id); return [c.name, tot(l, back), tot(l, (k) => k)]; }).filter((r) => r[1] || r[2]);
    const pc = Math.round((b - a) / a * 100);
    return `<section class="card"><h2>${pc === 0 ? `About the same as ${y - 1}` : `${Math.abs(pc)}% ${pc > 0 ? 'more' : 'less'} than ${y - 1}`}</h2><p class="mute">January to ${dateText(keys[keys.length - 1])} of each year</p><table class="mini"><thead><tr><th scope="col">Category</th><th scope="col">${y - 1}</th><th scope="col">${y}</th></tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${esc(r[0])}</th><td>${C.peso0(r[1])}</td><td>${C.peso0(r[2])}</td></tr>`).join('')}</tbody></table></section>`;
  }
  function aCutoffs(y, list) {
    const p = ui.cutWho, name = pName(p), rows = C.yearKeys(y).map((k) => ({ k, s: C.summary(list, k, p, kindOf) })).filter((r) => r.s.income > 0);
    const picker = seg('Person', p, people(), 'cutwho');
    if (!rows.length) return picker + `<section class="card empty"><h2>No income for ${esc(name)} in ${y}</h2><p>Add income to a cutoff to see which ones go over budget.</p><a class="btn soft" href="#cutoff-${nowKey()}">Go to the cutoff</a></section>`;
    const over = rows.filter((r) => r.s.left < 0).length, max = Math.max(1, ...rows.map((r) => Math.abs(r.s.left)));
    let run = 0; for (let i = rows.length - 1; i >= 0 && rows[i].s.left < 0; i--) run++;
    const title = !over ? `${name} stayed within budget every time` : run > 1 ? `${name}'s last ${run} cutoffs all went over` : `${name} went over in ${over} of ${rows.length} cutoffs`;
    const inc = C.sum(rows.map((r) => r.s.income)), sv = C.sum(rows.map((r) => r.s.savings + r.s.fund)), blank = C.yearKeys(y).filter((k) => k <= nowKey()).length - rows.filter((r) => r.k <= nowKey()).length;
    return `${picker}<section class="card span"><h2>${esc(title)}</h2><p class="mute">${over} of ${rows.length} went over budget.${blank > 0 ? ` ${blank} ${blank === 1 ? 'cutoff has' : 'cutoffs have'} no income, so ${blank === 1 ? "it isn't" : "they aren't"} counted.` : ''}</p><ul class="diff">${rows.map((r) => { const v = r.s.left, w = Math.abs(v) / max * 100; return `<li><a href="#cutoff-${r.k}" data-act="gocut" data-k="${r.k}" data-p="${p}">${dateText(r.k, 1)}</a><span class="neg"><i style="width:${v < 0 ? w : 0}%"></i></span><span class="pos"><i style="width:${v > 0 ? w : 0}%"></i></span><b class="${v < 0 ? 'bad' : ''}">${v < 0 ? 'Over ' + C.peso0(-v) : v === 0 ? 'Even' : C.peso0(v) + ' left'}</b></li>`; }).join('')}</ul></section>
    <section class="card span"><h2>${esc(name)} sets aside ${Math.round(sv / inc * 100)}% of income</h2><p>${C.peso0(sv)} of ${C.peso0(inc)} goes to savings and funds, counting cutoffs with income.</p></section>`;
  }
  function aCards(y, list) {
    const cs = list.filter((i) => i.cat === 'cc').map((i) => ({ i, m: C.MONTHS.map((_, j) => C.cents(C.both(i, C.key(y, j + 1, 1)) + C.both(i, C.key(y, j + 1, 2)))) })).map((x) => ({ ...x, t: C.sum(x.m) })).filter((x) => x.t).sort((a, b) => b.t - a.t);
    if (!cs.length) return `<section class="card empty"><h2>No credit card bills in ${y}</h2><p>Add a card bill to a cutoff to see its trend.</p></section>`;
    const c = cs.find((x) => x.i.id === ui.card) || cs[0], hi = c.m.indexOf(Math.max(...c.m)), s = ui.sel.card == null ? hi : ui.sel.card; ui.sel.card = s;
    const h1 = C.sum(c.m.slice(0, 6)), h2 = C.sum(c.m.slice(6)), full = nowKey() >= C.key(y, 12, 1), pc = Math.round((h2 - h1) / h1 * 100);
    const title = full && h1 && h2 && pc ? `${c.i.name} ${pc > 0 ? 'rose' : 'fell'} ${Math.abs(pc)}% in the second half` : `${c.i.name}: ${C.peso0(c.t)} in ${y}`;
    return `<section class="card"><h2>${esc(title)}</h2><p class="mute">January to June ${C.peso0(h1)}, July to December ${C.peso0(h2)}</p><div class="chips">${cs.map((x) => `<button type="button" id="cd-${x.i.id}" data-act="card" data-id="${x.i.id}" aria-pressed="${x === c}"><b>${esc(x.i.name)}</b><span>${C.peso0(x.t)}</span></button>`).join('')}</div>${readout(`${C.MONTHS[s]}: ${C.peso0(c.m[s])}`)}${columns('card', c.m.map((v, j) => ({ label: mLab(j), tip: `${C.MONTHS[j]}, ${C.peso0(v)}`, parts: [{ v }] })), niceTop(Math.max(...c.m)))}</section>`;
  }
  function aPayoff() {
    const from = C.openMonth(days(), now()), live = insts().filter((i) => i.inst.end && C.monthsLeft(i.inst, from) > 0).sort((a, b) => a.inst.end.localeCompare(b.inst.end));
    if (!live.length) return `<section class="card empty"><h2>No installments left to pay</h2></section>`;
    const n = C.monthsBetween(from, live[live.length - 1].inst.end), shown = Math.min(n, 36), due = (j) => C.sum(live.map((i) => C.dueIn(i.inst, C.addMonths(from, j))));
    const v = Array.from({ length: shown }, (_, j) => due(j)), s = Math.min(ui.sel.pay || 0, shown - 1); ui.sel.pay = s;
    const ends = [...new Set(live.map((i) => i.inst.end))].map((e) => ({ e, names: live.filter((i) => i.inst.end === e).map((i) => i.name), after: due(C.monthsBetween(from, e)) }));
    const half = ends.find((x) => x.after <= v[0] / 2), step = n > 24 ? 12 : 6;
    return `<section class="card"><h2>${half ? `Payments drop ${Math.round((1 - half.after / v[0]) * 100)}% after ${C.monthText(half.e)}` : 'What you will pay each month'}</h2><p class="mute">${half ? `From ${C.peso0(v[0])} to ${C.peso0(half.after)} a month, if` : 'If'} you add no new installments.</p>${readout(`${C.monthText(C.addMonths(from, s))}: ${C.peso0(v[s])}`)}${columns('pay', v.map((x, j) => { const mo = C.addMonths(from, j), mm = +mo.slice(5); return { label: mm === 1 ? mo.slice(0, 4) : j % step === 0 && Math.abs(j - (13 - +from.slice(5))) > 2 || (mm === 7 && step === 6) ? C.MONTHS[mm - 1].slice(0, 3) : '', tip: `${C.monthText(mo)}, ${C.peso0(x)}`, parts: [{ v: x }] }; }), niceTop(Math.max(...v)))}</section>
    <section class="card"><h2>What you pay after each one ends</h2>${ends.map((x) => `<div class="line"><span><b>${esc(x.names.join(', '))}</b><small>Ends ${C.monthText(x.e)}</small></span><b>${x.after ? C.peso0(x.after) + ' a month' : 'Nothing left'}</b></div>`).join('')}</section>`;
  }
  function vAnalytics() {
    const y = ui.year || (ui.year = C.parts(nowKey()).y), list = items(), t = ui.tab;
    if (wideMq.matches) return `<main class="page"><div class="pagehead">${yearNav(y, 'Analytics')}</div><h2 class="part">Spending</h2><div class="cols">${aSpending(y, list)}</div><h2 class="part">Cutoffs</h2><div class="cols">${aCutoffs(y, list)}</div><div class="cols"><div class="stack"><h2 class="part">Cards</h2>${aCards(y, list)}</div><div class="stack"><h2 class="part">Payoff</h2>${aPayoff()}</div></div></main>`;
    return topBar(yearNav(y, 'Analytics') + seg('Section', t, [['spending', 'Spending'], ['cutoffs', 'Cutoffs'], ['cards', 'Cards'], ['payoff', 'Payoff']], 'tab', 'dark four')) + `<main class="page">${t === 'spending' ? aSpending(y, list) : t === 'cutoffs' ? aCutoffs(y, list) : t === 'cards' ? aCards(y, list) : aPayoff()}<div class="stack"><a class="btn plain" href="#networth">Open net worth</a><a class="btn plain" href="#setup">Open settings</a></div></main>`;
  }

  // ---------- Net worth ----------
  function vWorth() {
    const t = nowKey(), mo = ui.month || (ui.month = C.ym(C.parts(t).y, C.parts(t).m)), id = (m) => 'm' + m.replace('-', '');
    const rows = Object.entries(data.worth).filter(([, w]) => w && w.name).map(([i, w]) => ({ id: i, ...w, v: w.v || {} })).sort((a, b) => (a.order || 0) - (b.order || 0));
    const instOwed = (m) => C.sum(insts().map((i) => C.owed(i.inst, C.addMonths(m, 1))));
    const has = (m) => rows.some((r) => r.v[id(m)] != null), net = (m) => C.cents(C.sum(rows.map((r) => (r.kind === 'debt' ? -1 : 1) * (r.v[id(m)] || 0))) - instOwed(m));
    const sec = (kind, title, extra = '') => `<section class="card"><h2>${title}</h2>${rows.filter((r) => r.kind === kind).map((r) => `<div class="worth"><button type="button" class="linkrow" id="wn-${r.id}" data-act="wrow" data-id="${r.id}">${esc(r.name)}</button><span class="peso"><input id="wv-${r.id}" data-chg="worth" data-id="${r.id}" inputmode="decimal" aria-label="${esc(r.name)} in pesos" placeholder="0" value="${r.v[id(mo)] == null ? '' : esc(r.v[id(mo)].toLocaleString('en-US'))}"></span></div>`).join('')}${extra}<button type="button" class="btn soft" id="addw-${kind}" data-act="wrow" data-kind="${kind}">Add ${kind === 'debt' ? 'a debt' : 'something you own'}</button></section>`;
    const past = Array.from({ length: 12 }, (_, j) => C.addMonths(mo, j - 11)).filter(has);
    return `<section class="hero"><h1>Net worth</h1><strong>${has(mo) ? C.peso(net(mo)) : 'Not filled in yet'}</strong><p>End of ${C.monthText(mo)}</p></section><main class="page"><div class="datenav lite"><button type="button" class="round" id="mprev" data-act="month" data-v="-1" aria-label="Previous month">${I.left}</button><p class="when">${C.monthText(mo)}</p><button type="button" class="round" id="mnext" data-act="month" data-v="1" aria-label="Next month">${I.right}</button></div>${!has(mo) && has(C.addMonths(mo, -1)) ? `<button type="button" class="btn soft" id="wcopy" data-act="wcopy">Copy amounts from ${C.monthText(C.addMonths(mo, -1))}</button>` : ''}
    <div class="cols">${sec('asset', 'What you own')}${sec('debt', 'What you owe', `<div class="worth"><span><b>Installments left</b><small>Counted for you</small></span><b>${C.peso(instOwed(mo))}</b></div>`)}</div>${past.length > 1 ? `<section class="card"><h2>${net(past[past.length - 1]) >= net(past[0]) ? 'Up' : 'Down'} ${C.peso0(Math.abs(net(past[past.length - 1]) - net(past[0])))} since ${C.monthText(past[0])}</h2>${past.map((m) => `<div class="line"><span>${C.monthText(m)}</span><b>${C.peso0(net(m))}</b></div>`).join('')}</section>` : ''}</main>`;
  }

  // ---------- Settings ----------
  function vSetup() {
    const s = set(), used = (f, id) => items().some((i) => i[f] === id);
    const acc = user && user.local ? 'Your budget is saved on this device only.' : `Signed in as ${esc((user || {}).email)}.`;
    return `<main class="page"><div class="pagehead"><h1>Settings</h1></div><div class="cols"><section class="card"><h2>People and cutoffs</h2>
      ${C.P.map((p, i) => `<label class="field" for="st-${p}">${i ? 'Second' : 'First'} person<input id="st-${p}" data-chg="person" data-p="${p}" maxlength="20" value="${esc(s.people[p])}"></label>`).join('')}
      <div class="two tight">${[0, 1].map((i) => `<label class="field" for="st-d${i}">${i ? 'Second' : 'First'} cutoff day<input id="st-d${i}" data-chg="day" data-i="${i}" inputmode="numeric" maxlength="2" value="${s.days[i]}"></label>`).join('')}</div><p class="mute">Changing a day moves the dates shown, not the amounts.</p></section>
      <section class="card"><h2>Accounts</h2>${s.accts.map((a) => `<div class="editrow"><input id="ac-${esc(a.id)}" data-chg="acct" data-id="${esc(a.id)}" maxlength="30" aria-label="Account name" value="${esc(a.name)}">${used('acct', a.id) ? '' : `<button type="button" class="round" id="xa-${esc(a.id)}" data-act="delacct" data-id="${esc(a.id)}" aria-label="Remove ${esc(a.name)}">${I.x}</button>`}</div>`).join('')}<button type="button" class="btn soft" id="addacct" data-act="addacct">Add account</button></section>
      <section class="card"><h2>Categories</h2>${s.cats.map((c) => `<div class="editrow"><input id="ct-${esc(c.id)}" data-chg="cat" data-id="${esc(c.id)}" maxlength="30" aria-label="Category name" value="${esc(c.name)}">${c.kind !== 'expense' || ['cc', 'inst'].includes(c.id) || used('cat', c.id) ? '' : `<button type="button" class="round" id="xc-${esc(c.id)}" data-act="delcat" data-id="${esc(c.id)}" aria-label="Remove ${esc(c.name)}">${I.x}</button>`}</div>`).join('')}<button type="button" class="btn soft" id="addcat" data-act="addcat">Add expense category</button></section>
      ${window.TRIAL ? '' : `<section class="card"><h2>Backup</h2><p class="mute">Save a copy now and then. You can bring it back here.</p><button type="button" class="btn soft" id="backup" data-act="backup">Save a backup</button><button type="button" class="btn soft" id="csv" data-act="csv">Save ${C.parts(nowKey()).y} as a spreadsheet (CSV)</button><label class="btn soft" for="restore">Bring in a backup or data file</label><input class="hidefile" type="file" id="restore" data-chg="file" accept=".json,application/json"></section>`}
      <section class="card"><h2>Account</h2><p>${acc}</p>${user && user.local ? '' : '<button type="button" class="btn soft" id="signout" data-act="signout">Sign out</button>'}</section></div></main>`;
  }

  // ---------- Frame ----------
  const NAV = [['cutoff', 'Cutoff'], ['money', 'Money per account'], ['installments', 'Installments'], ['savings', 'Savings and funds'], ['analytics', 'Analytics'], ['networth', 'Net worth'], ['setup', 'Settings']];
  const VIEW = { cutoff: vCutoff, money: vMoney, installments: vInstallments, savings: vSavings, analytics: vAnalytics, networth: vWorth, setup: vSetup };
  function shell(s, body) {
    const banner = (user && user.local && !window.HIDE_LOCAL_NOTE ? `<p class="banner">Trial mode: saved on this device only.</p>` : '') + (!navigator.onLine && !(user && user.local) ? '<p class="banner">You are offline. Changes will sync when you reconnect.</p>' : '');
    const link = (id, text, cls) => `<a href="#${id}" ${s === id ? 'aria-current="page"' : ''} class="${cls || ''}">${I[id === 'setup' ? 'settings' : id]}<span>${text}</span></a>`;
    if (wideMq.matches) return `<div class="wide"><nav class="side" aria-label="Main"><p>${esc(pName('o'))} and ${esc(pName('n'))}</p>${NAV.map(([id, t]) => link(id, t)).join('')}</nav><div class="body">${banner}${body}</div></div>`;
    return `<div class="phone s-${s}">${banner}${body}<nav class="tabs" aria-label="Main">${link('cutoff', 'Cutoff')}${link('installments', 'Installments')}<button type="button" class="plus" id="plus" data-act="${s === 'installments' ? 'inst' : 'add'}" ${s === 'savings' ? 'data-cat="fund"' : ''} aria-label="${s === 'installments' ? 'Add installment' : 'Add item'}">${I.plus}</button>${link('savings', 'Savings')}${link('analytics', 'Analytics')}</nav></div>`;
  }
  const gate = (inner) => `<main class="gate"><img src="${window.APP_ICON || 'icon-192.png'}" alt="" width="72" height="72">${inner}</main>`;
  // Changes only what differs, so the keyboard, focus and scroll stay put.
  function morph(a, b) {
    for (const t of [...a.attributes]) if (!b.hasAttribute(t.name) && !(t.name === 'open' && a.nodeName === 'DETAILS')) a.removeAttribute(t.name);
    for (const t of b.attributes) if (a.getAttribute(t.name) !== t.value) a.setAttribute(t.name, t.value);
    if (a.nodeName === 'INPUT') { if (a.type !== 'file' && a !== document.activeElement) a.value = b.getAttribute('value') || ''; return; }
    let at = a.firstChild;
    for (const n of [...b.childNodes]) {
      const same = n.id && [...a.children].find((x) => x.id === n.id);
      if (same && same !== at) { a.insertBefore(same, at); at = same; }
      if (at && at.nodeType === n.nodeType && at.nodeName === n.nodeName && (at.id || '') === (n.id || '')) {
        if (n.nodeType === 1) morph(at, n); else if (at.data !== n.data) at.data = n.data;
        at = at.nextSibling;
      } else a.insertBefore(n, at);
    }
    while (at) { const x = at.nextSibling; at.remove(); at = x; }
  }
  let shownKey = '';
  function render() {
    let html;
    if (problem) html = gate(`<h1>${problem === 'denied' ? "This account isn't on the list" : 'Your budget did not load'}</h1><p>${problem === 'denied' ? `${esc((user || {}).email)} does not have access. Sign in with the other account, or add this email to the Firestore rules.` : esc(problem)}</p><button type="button" class="btn blue" data-act="${problem === 'denied' ? 'signout' : 'reload'}">${problem === 'denied' ? 'Use another account' : 'Try again'}</button>`);
    else if (user === undefined) html = '<p class="wait">Opening your budget…</p>';
    else if (user === null) html = gate(`<h1>Osh and Nobi Budget</h1><p>Sign in with the Google account that was given access.</p><button type="button" class="btn blue" id="signin" data-act="signin">Sign in with Google</button>`);
    else if (!data) html = `<p class="wait">${navigator.onLine ? 'Loading your budget…' : 'Connect to the internet to load your budget the first time.'}</p>`;
    else if (!data.meta.settings) html = gate(`<h1>Set up your budget</h1><p>Bring in your 2026 data file, or start with an empty budget.</p><label class="btn blue" for="restore">Choose budget-2026-data.json</label><input class="hidefile" type="file" id="restore" data-chg="file" accept=".json,application/json"><button type="button" class="btn plain" data-act="blank">Start empty</button>`);
    else {
      if (!ui.k) ui.k = nowKey();
      const s = screen(); html = shell(s, VIEW[s]());
      document.title = `${NAV.find((x) => x[0] === s)[1]} | ${pName('o')} and ${pName('n')} Budget`;
    }
    const next = document.createElement('div'); next.innerHTML = html;
    const a = document.activeElement, id = a && app.contains(a) ? a.id : '';
    next.id = 'app'; morph(app, next);
    if (id && document.activeElement !== a) { const e = document.getElementById(id); if (e) e.focus({ preventScroll: true }); }
    const st = $('#strip'), key = st ? ui.k + wideMq.matches : '';
    if (st && key !== shownKey) { const c = st.querySelector('[aria-current]'); st.scrollLeft = c.offsetLeft - (st.clientWidth - c.offsetWidth) / 2; }
    shownKey = key;
  }

  // ---------- Forms ----------
  const opt = (list, v, blank) => (blank ? `<option value="">${blank}</option>` : '') + list.map((x) => `<option value="${esc(x.id)}" ${x.id === v ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  const show = (title, body, save, f) => { form = f; sheet.innerHTML = `<form method="dialog" novalidate><div class="sheethead"><h1 id="sheet-title">${esc(title)}</h1><button type="button" class="round" data-act="close" aria-label="Close">${I.x}</button></div><div class="sheetbody">${body}<p class="err" role="alert"></p></div>${save ? `<div class="sheetfoot"><button type="submit" class="btn blue big">${save}</button></div>` : ''}</form>`; if (!sheet.open) sheet.showModal(); };
  const close = () => { form = null; if (sheet.open) sheet.close(); };
  const radios = (name, legend, value, opts) => `<fieldset><legend>${legend}</legend><div class="opts ${opts.length === 3 ? 'three' : ''}">${opts.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}" ${v === value ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div></fieldset>`;
  const amount = (id, label, v) => `<label class="field big" for="${id}">${esc(label)}<span class="peso"><input id="${id}" name="${id}" inputmode="decimal" autocomplete="off" placeholder="0" value="${v ? esc(v.toLocaleString('en-US', { maximumFractionDigits: 2 })) : ''}"></span></label>`;
  const text = (id, label, v, extra = '') => `<label class="field" for="${id}">${label}<input id="${id}" name="${id}" maxlength="60" autocomplete="off" value="${esc(v || '')}" ${extra}></label>`;
  const select = (id, label, inner) => `<label class="field" for="${id}">${label}<select id="${id}" name="${id}">${inner}</select></label>`;
  const every = () => [['once', 'This cutoff only'], ['all', 'Every cutoff'], ['1', `Every ${ord(days()[0])}`], ['2', `Every ${ord(days()[1])}`]];
  const ord = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const err = (m, id) => { sheet.querySelector('.err').textContent = m; const e = id && document.getElementById(id); if (e) e.focus(); return false; };

  function formAdd(d) {
    const c = d.cat || 'uti', p = d.p || ui.who, k = ui.k;
    show(c === 'inc' ? 'Add income' : 'Add an item', amount('amt', 'Amount', 0) + text('name', 'Item', c === 'inc' ? 'Salary (Net Pay)' : '', 'list="names" required') + `<datalist id="names">${[...new Set(items().map((i) => i.name))].map((n) => `<option value="${esc(n)}">`).join('')}</datalist><div class="two tight">${select('cat', 'Category', opt(set().cats, c))}${select('acct', 'Account', opt(set().accts, '', 'None'))}</div>` +
      radios('who', c === 'inc' ? 'Whose income' : 'Who pays', p, [['o', pName('o')], ['n', pName('n')], ['both', 'Split 50/50']]) + radios('when', 'Repeat', 'once', every()) + `<p class="mute">Starts ${fullDate(k)}.</p>`, 'Save item', { type: 'add', k });
  }
  const splitEven = (t) => { const o = C.cents(Math.ceil(t * 50 - 1e-9) / 100); return { o, n: C.cents(t - o) }; };
  function saveAdd(f) {
    const amt = C.parseAmount(f.amt.value), name = f.name.value.trim(), k = form.k, who = f.who.value;
    if (amt === null) return err('Enter the amount as a number, such as 1,500.', 'amt');
    if (!amt) return err('Enter an amount.', 'amt');
    if (!name) return err('Enter a name for the item.', 'name');
    const amounts = who === 'both' ? splitEven(amt) : { [who]: amt };
    const same = items().find((i) => i.name.toLowerCase() === name.toLowerCase() && i.cat === f.cat.value);
    if (same && C.P.some((p) => amounts[p] && C.value(same, k, p))) return err(`${same.name} already has an amount in this cutoff. Tap it in the list to change it.`, 'name');
    const base = same || { a: {}, r: {} }, ch = f.when.value === 'once' ? C.setOnce(k, amounts) : C.setRepeat(base, k, amounts, f.when.value);
    if (same) { if (f.acct.value) ch.acct = f.acct.value; store.patch('items', same.id, ch); }
    else store.patch('items', newId(), { name, cat: f.cat.value, acct: f.acct.value || null, note: '', order: Math.max(0, ...items().map((i) => i.order || 0)) + 10, ...ch });
    if (who !== 'both') ui.who = who;
    toast(`${name} saved`); return true;
  }
  function formEdit(id) {
    const i = items().find((x) => x.id === id), k = ui.k; if (!i) return;
    const rep = C.P.some((p) => i.r && i.r[p] && (!i.r[p].to || i.r[p].to >= k));
    show(i.name, `<p class="mute">${fullDate(k)}</p><div class="two tight">${C.P.map((p) => amount('amt_' + p, pName(p), C.value(i, k, p))).join('')}</div>` + radios('scope', 'Use these amounts for', 'once', [['once', 'This cutoff only'], ['later', 'This and later cutoffs']]) +
      (i.inst ? `<p class="mute">This is an installment. <button type="button" class="link" data-act="inst" data-id="${id}">Edit the installment</button> to change its end date.</p>` : rep ? '<p class="mute">This item repeats.</p>' : '') +
      `<h2 class="rule">Item details, for every cutoff</h2>` + text('name', 'Item', i.name) + `<div class="two tight">${select('cat', 'Category', opt(set().cats, i.cat))}${select('acct', 'Account', opt(set().accts, i.acct, 'None'))}</div>` + text('note', 'Note', i.note, 'maxlength="200"') +
      `<div class="stack"><button type="button" class="btn plain" data-act="removeonce" data-id="${id}">Remove from this cutoff</button><button type="button" class="btn plain bad" data-act="askdelete" data-id="${id}">Delete item from all cutoffs</button></div>`, 'Save changes', { type: 'edit', id, k });
  }
  function saveEdit(f) {
    const i = items().find((x) => x.id === form.id), k = form.k, amounts = {};
    if (!i) return err('This item was deleted on another device.');
    for (const p of C.P) { const v = C.parseAmount(f['amt_' + p].value); if (v === null) return err('Enter the amount as a number, such as 1,500.', 'amt_' + p); if (v !== C.value(i, k, p) || f.scope.value === 'later') amounts[p] = v; }
    const name = f.name.value.trim(); if (!name) return err('Enter a name for the item.', 'name');
    const inst = i.inst;
    const ch = f.scope.value === 'once' ? C.setOnce(k, amounts) : (() => { const c = {}; for (const p of C.P) { const old = i.r && i.r[p]; Object.assign(c, C.setRepeat(i, k, { [p]: amounts[p] }, old && (!old.to || old.to >= k) ? old.when : 'all', inst && inst.end ? inst.end.replace('-', '') + '2' : old ? old.to && old.to >= k ? old.to : null : null)); } return c; })();
    if (name !== i.name) ch.name = name; if (f.cat.value !== i.cat) ch.cat = f.cat.value; if ((f.acct.value || null) !== (i.acct || null)) ch.acct = f.acct.value || null; if (f.note.value.trim() !== (i.note || '')) ch.note = f.note.value.trim();
    store.patch('items', i.id, ch); toast('Changes saved'); return true;
  }
  const monthPick = (id, label, v) => { const [y, m] = v ? v.split('-') : ['', '']; const cy = now().getFullYear(); return `<fieldset><legend>${label}</legend><div class="two tight"><select id="${id}_m" name="${id}_m" aria-label="${label}, month"><option value="">Month</option>${C.MONTHS.map((n, j) => `<option value="${String(j + 1).padStart(2, '0')}" ${+m === j + 1 ? 'selected' : ''}>${n}</option>`).join('')}</select><select id="${id}_y" name="${id}_y" aria-label="${label}, year"><option value="">Year</option>${Array.from({ length: 14 }, (_, j) => cy - 3 + j).map((n) => `<option ${+y === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div></fieldset>`; };
  function formInst(id) {
    const i = id && items().find((x) => x.id === id), t = (i && i.inst) || {}, from = C.openMonth(days(), now());
    show(i ? i.name : 'Add an installment', text('name', 'Item', i ? i.name : '') + amount('monthly', 'Amount each month', t.monthly) + `<div class="two tight">${select('cat', 'Category', opt(set().cats.filter((c) => c.kind === 'expense'), i ? i.cat : 'inst'))}${select('acct', 'Account', opt(set().accts, i ? i.acct : '', 'None'))}</div>` + radios('who', 'Who pays', t.o && t.n ? 'both' : t.o ? 'o' : t.n ? 'n' : ui.who, [['o', pName('o')], ['n', pName('n')], ['both', 'Split 50/50']]) + monthPick('start', 'First month', t.start || from) + monthPick('end', 'Last month', t.end) + `<p class="mute" id="preview"></p>` + (i ? `<button type="button" class="btn plain bad" data-act="askdelete" data-id="${id}">Delete installment from all cutoffs</button>` : ''), 'Save installment', { type: 'inst', id: id || null });
    preview();
  }
  const getMonth = (f, n) => f[n + '_y'].value && f[n + '_m'].value ? `${f[n + '_y'].value}-${f[n + '_m'].value}` : '';
  function preview() {
    const f = sheet.querySelector('form'), el = $('#preview'); if (!el || !f) return;
    const m = C.parseAmount(f.monthly.value), s = getMonth(f, 'start'), e = getMonth(f, 'end');
    if (!m) { el.textContent = 'The amount is split over the two cutoffs each month.'; return; }
    const c = C.perCutoff(m, f.who.value), who = C.P.filter((p) => c[p]).map((p) => `${pName(p)} ${C.peso(c[p])}`).join(' and ');
    el.textContent = `${who} every cutoff, rounded up to the peso.` + (s && e && e >= s ? ` ${C.monthsBetween(s, e)} months in all.` : '');
  }
  function saveInst(f) {
    const i = form.id && items().find((x) => x.id === form.id), name = f.name.value.trim(), monthly = C.parseAmount(f.monthly.value), start = getMonth(f, 'start'), end = getMonth(f, 'end');
    if (!name) return err('Enter a name.', 'name'); if (!monthly) return err('Enter the monthly amount as a number.', 'monthly');
    if (!start) return err('Choose the first month.', 'start_m'); if (!end) return err('Choose the last month.', 'end_m'); if (end < start) return err('The last month is before the first month.', 'end_m');
    const per = C.perCutoff(monthly, f.who.value), base = i || { a: {}, r: {} };
    // Past cutoffs stay as they were; only coming ones are refilled.
    let k = C.current(days(), now()); if (C.date(k, days()) < new Date(now().getFullYear(), now().getMonth(), now().getDate())) k = C.next(k);
    const first = start.replace('-', '') + '1', last = end.replace('-', '') + '2', from = !i || first > k ? first : k;
    const ch = i && i.inst && i.inst.end && monthly === i.inst.monthly && end === i.inst.end && start === i.inst.start && per.o === i.inst.o && per.n === i.inst.n ? {} : last < from ? (i ? Object.assign({}, ...C.P.map((p) => C.setRepeat(base, k, { [p]: 0 }, 'all'))) : {}) : C.setRepeat(base, from, per, 'all', last);
    if (i && first > k && (ch['r.o'] || ch['r.n'])) for (const p of C.P) for (let q = k; q < first; q = C.next(q)) if (C.value(i, q, p)) ch['a.k' + q + p] = 0;
    Object.assign(ch, { name, cat: f.cat.value, acct: f.acct.value || null, inst: { monthly, start, end, ...per } });
    if (!i) Object.assign(ch, { note: '', order: Math.max(0, ...items().map((x) => x.order || 0)) + 10 });
    store.patch('items', i ? i.id : newId(), ch); toast(`${name} saved`); return true;
  }
  function formFund(id) {
    const i = items().find((x) => x.id === id); if (!i) return;
    show(i.name, amount('target', 'Target (optional)', i.target) + amount('have', 'Money in it now', C.saved(i, nowKey())) + '<p class="mute">Change this when you spend from it, or if it already had money. Planned amounts keep adding to it.</p>', 'Save', { type: 'fund', id });
  }
  function saveFund(f) {
    const i = items().find((x) => x.id === form.id), t = C.parseAmount(f.target.value), h = C.parseAmount(f.have.value);
    if (t === null) return err('Enter the target as a number.', 'target'); if (h === null) return err('Enter the amount as a number.', 'have');
    store.patch('items', i.id, { target: t || null, adj: C.cents((i.adj || 0) + h - C.saved(i, nowKey())) }); toast(`${i.name} saved`); return true;
  }
  function formText(title, label, v, f, extra = '') { show(title, text('val', label, v) + extra, 'Save', f); }
  const SAVE = {
    add: saveAdd, edit: saveEdit, inst: saveInst, fund: saveFund,
    acct(f) { const n = f.val.value.trim(); if (!n) return err('Enter a name.', 'val'); if (set().accts.some((a) => a.name.toLowerCase() === n.toLowerCase())) return err('You already have that account.', 'val'); store.patch('meta', 'settings', { accts: set().accts.concat({ id: 'a' + newId(), name: n }) }); return true; },
    cat(f) { const n = f.val.value.trim(); if (!n) return err('Enter a name.', 'val'); const l = set().cats.slice(), at = l.map((c) => c.kind).lastIndexOf('expense') + 1; l.splice(at, 0, { id: 'c' + newId(), name: n, kind: 'expense' }); store.patch('meta', 'settings', { cats: l }); return true; },
    worth(f) { const n = f.val.value.trim(); if (!n) return err('Enter a name.', 'val'); if (form.id) store.patch('worth', form.id, { name: n }); else store.patch('worth', newId(), { name: n, kind: form.kind, order: Object.keys(data.worth).length + 100, v: {} }); return true; }
  };

  // ---------- Actions ----------
  const saveFile = (name, body, type) => { const u = URL.createObjectURL(new Blob([body], { type })), a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
  const today = () => { const d = now(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const patchMany = (list) => list.forEach(([id, ch]) => store.patch('items', id, ch));
  const ACT = {
    close, reload: () => location.reload(),
    undo() { toastEl.classList.remove('on'); if (toast.undo) toast.undo(); toast.undo = null; },
    async signin() { try { await store.signIn(); } catch (e) { if (!/popup-closed|cancelled/.test(e.code || '')) toast(e.code === 'auth/unauthorized-domain' ? 'Add this web address under Authentication, Settings, Authorized domains.' : e.code === 'auth/popup-blocked' ? 'Allow pop-ups for this site, then try again.' : 'Sign-in did not work. ' + (e.code || '')); } },
    signout: () => store.signOut(),
    blank: () => store.put('meta', 'settings', clone(DEFAULTS)),
    who(d) { ui.who = d.v; try { localStorage.setItem('budget-who', d.v); } catch (e) { /* optional */ } render(); },
    step: (d) => goCutoff(d.v > 0 ? C.next(ui.k) : C.prev(ui.k)), today: () => goCutoff(nowKey()),
    cut: (d) => goCutoff(d.k), group(d) { ui.group = d.v; render(); }, showpaid() { ui.showPaid = !ui.showPaid; render(); }, hidepaid() { ui.hidePaid = !ui.hidePaid; render(); },
    paid(d) {
      const i = items().find((x) => x.id === d.id), id = 'p.k' + ui.k + d.p, on = C.paid(i, ui.k, d.p);
      store.patch('items', d.id, { [id]: on ? undefined : true });
      if (!on) toast(`${i.name} paid`, () => store.patch('items', d.id, { [id]: undefined }));
    },
    more() {
      const k = ui.k, ps = wideMq.matches ? C.P : [ui.who], list = items(), b = (act, id, t) => `<button type="button" class="btn plain" data-act="${act}" data-p="${id}" data-close="1">${t}</button>`;
      show(fullDate(k), `<div class="stack">${ps.map((p) => (C.summary(list, k, p, kindOf).toPay ? b('allpaid', p, `Mark all of ${esc(pName(p))}'s bills as paid`) : '') + b('copy', p, `Copy ${esc(pName(p))}'s missing items from ${dateText(C.prev(k))}`)).join('')}<a class="btn plain" href="#money-${k}" data-act="close">Open money per account</a>${k === nowKey() ? '' : b('today', '', `Go to the current cutoff, ${dateText(nowKey())}`)}</div>`, '', { type: 'none' });
    },
    allpaid(d) { const id = 'p.k' + ui.k + d.p, l = items().filter((i) => kindOf(i) !== 'income' && C.value(i, ui.k, d.p) && !C.paid(i, ui.k, d.p)).map((i) => i.id); patchMany(l.map((x) => [x, { [id]: true }])); toast(`${l.length} ${l.length === 1 ? 'item' : 'items'} marked as paid`, () => patchMany(l.map((x) => [x, { [id]: undefined }]))); },
    copy(d) { const k = ui.k, b = C.prev(k), id = 'a.k' + k + d.p, l = items().filter((i) => !i.inst && C.value(i, b, d.p) && !C.value(i, k, d.p)); if (!l.length) return toast('Nothing to copy. This cutoff already has those items.'); const old = l.map((i) => [i.id, { [id]: (i.a || {})['k' + k + d.p] }]); patchMany(l.map((i) => [i.id, { [id]: C.value(i, b, d.p) }])); toast(`${l.length} ${l.length === 1 ? 'item' : 'items'} copied`, () => patchMany(old)); },
    add: formAdd, edit: (d) => formEdit(d.id), inst: (d) => formInst(d.id), fund: (d) => formFund(d.id),
    removeonce(d) { const i = items().find((x) => x.id === d.id), k = form.k, old = {}, ch = {}; for (const p of C.P) { const id = 'a.k' + k + p; old[id] = (i.a || {})['k' + k + p]; ch[id] = 0; } store.patch('items', d.id, ch); close(); toast(`${i.name} removed from this cutoff`, () => store.patch('items', d.id, old)); },
    askdelete(d) { const i = items().find((x) => x.id === d.id); show(`Delete ${i.name}?`, `<p>This removes it from every cutoff, past and future, so your past totals change too. To stop it from now on, use "This and later cutoffs" with 0 instead.</p><div class="stack"><button type="button" class="btn danger" data-act="delete" data-id="${d.id}">Delete from all cutoffs</button><button type="button" class="btn plain" data-act="close">Keep it</button></div>`, '', { type: 'none' }); },
    delete(d) { const doc = clone(data.items[d.id]); store.remove('items', d.id); close(); toast(`${doc.name} deleted`, () => store.put('items', d.id, doc)); },
    moved(d) { const id = `m.${d.p}_${d.id}`, was = ((data.moves[ui.k] || {}).m || {})[`${d.p}_${d.id}`]; store.patch('moves', ui.k, { [id]: was === +d.v ? undefined : +d.v }); },
    open(d) { ui.open = ui.open === d.id ? null : d.id; render(); },
    tab(d) { ui.tab = d.v; scrollTo(0, 0); render(); }, person(d) { ui.person = d.v; ui.sel.spend = null; render(); }, cutwho(d) { ui.cutWho = d.v; render(); }, card(d) { ui.card = d.id; ui.sel.card = null; render(); },
    pick(d) { if (ui.sel[d.id] !== +d.v) { ui.sel[d.id] = +d.v; render(); } },
    gocut(d) { ui.who = d.p; }, year(d) { ui.year += +d.v; ui.sel.spend = ui.sel.card = null; render(); }, month(d) { ui.month = C.addMonths(ui.month, +d.v); render(); },
    wrow(d) { const w = d.id && data.worth[d.id]; formText(w ? 'Rename' : d.kind === 'debt' ? 'Add a debt' : 'Add something you own', 'Name', w ? w.name : '', { type: 'worth', id: d.id, kind: d.kind }, w ? `<button type="button" class="btn plain bad" data-act="wdel" data-id="${d.id}">Remove ${esc(w.name)}</button>` : ''); },
    wdel(d) { const doc = clone(data.worth[d.id]); store.remove('worth', d.id); close(); toast(`${doc.name} removed`, () => store.put('worth', d.id, doc)); },
    wcopy() { const a = 'm' + C.addMonths(ui.month, -1).replace('-', ''), b = 'v.m' + ui.month.replace('-', ''); for (const [id, w] of Object.entries(data.worth)) if (w.v && w.v[a] != null) store.patch('worth', id, { [b]: w.v[a] }); },
    addacct: () => formText('Add account', 'Account name', '', { type: 'acct' }), addcat: () => formText('Add expense category', 'Category name', '', { type: 'cat' }),
    delacct: (d) => store.patch('meta', 'settings', { accts: set().accts.filter((a) => a.id !== d.id) }), delcat: (d) => store.patch('meta', 'settings', { cats: set().cats.filter((c) => c.id !== d.id) }),
    backup: () => saveFile(`budget-backup-${today()}.json`, JSON.stringify({ app: 'budget', v: 1, ...data }, null, 1), 'application/json'),
    csv() {
      const y = C.parts(nowKey()).y, ks = C.yearKeys(y), q = (s) => { s = String(s == null ? '' : s); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
      const rows = [['Category', 'Item', 'Account', ...ks.flatMap((k) => C.P.map((p) => `${dateText(k, 1)} ${pName(p)}`)), 'Total']];
      for (const i of items()) { const v = ks.flatMap((k) => C.P.map((p) => C.value(i, k, p))); if (C.sum(v)) rows.push([cat(i.cat).name, i.name, acctName(i.acct), ...v, C.sum(v)]); }
      saveFile(`budget-${y}.csv`, '\ufeff' + rows.map((r) => r.map((x) => typeof x === 'number' ? x : q(x)).join(',')).join('\r\n'), 'text/csv');
    },
    async restore() { const d = startData; try { await store.replaceAll({ meta: d.meta, items: d.items, moves: d.moves || {}, worth: d.worth || {} }); close(); ui.k = null; location.hash = '#cutoff'; render(); toast('Your data is in'); } catch (e) { toast('Nothing was changed. ' + (e.message || '')); } }
  };
  const goodFile = (d) => d && d.app === 'budget' && d.meta && d.meta.settings && Array.isArray(d.meta.settings.cats) && Array.isArray(d.meta.settings.accts) && Array.isArray(d.meta.settings.days) && d.items && typeof d.items === 'object' && Object.keys(d.items).every((k) => /^[\w-]+$/.test(k));
  const CHG = {
    amt(el) {
      const { id, p } = el.dataset, k = ui.k, i = items().find((x) => x.id === id), v = C.parseAmount(el.value); if (!i) return;
      const was = C.value(i, k, p), show1 = (x) => (x ? x.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '');
      if (v === null) { el.value = show1(was); return toast('Enter the amount as a number, such as 1,500.'); }
      el.value = show1(v); if (v === was) return;
      const old = (i.a || {})['k' + k + p];
      store.patch('items', id, C.setOnce(k, { [p]: v }));
      toast(v ? `${i.name} is ${C.peso(v)} for this cutoff` : `${i.name} removed from this cutoff`, () => store.patch('items', id, { ['a.k' + k + p]: old }));
    },
    income(el) {
      const p = el.dataset.p, k = ui.k, v = C.parseAmount(el.value); if (v === null) { el.value = ''; return toast('Enter the income as a number, such as 15,000.'); } if (!v) return;
      const i = items().find((x) => kindOf(x) === 'income'), c = set().cats.find((x) => x.kind === 'income'), id = i ? i.id : newId();
      store.patch('items', id, i ? C.setOnce(k, { [p]: v }) : { name: 'Salary', cat: c.id, acct: null, note: '', order: 1, ...C.setOnce(k, { [p]: v }) });
      toast(`${pName(p)}'s income saved`, () => (i ? store.patch('items', id, { ['a.k' + k + p]: undefined }) : store.remove('items', id)));
    },
    worth(el) { const v = C.parseAmount(el.value); if (v === null) { toast('Enter the amount as a number.'); el.value = el.defaultValue; return; } store.patch('worth', el.dataset.id, { ['v.m' + ui.month.replace('-', '')]: el.value.trim() === '' ? undefined : v }); },
    person(el) { const v = el.value.trim(); if (v) store.patch('meta', 'settings', { ['people.' + el.dataset.p]: v }); else el.value = pName(el.dataset.p); },
    day(el) { const d = days().slice(), v = +el.value; d[el.dataset.i] = v; if (!Number.isInteger(v) || v < 1 || v > 31 || d[0] >= d[1]) { toast('Use days from 1 to 31, with the first cutoff before the second.'); el.value = days()[el.dataset.i]; return; } store.patch('meta', 'settings', { days: d }); },
    acct(el) { const v = el.value.trim(); if (!v) { el.value = acctName(el.dataset.id); return; } store.patch('meta', 'settings', { accts: set().accts.map((a) => a.id === el.dataset.id ? { ...a, name: v } : a) }); },
    cat(el) { const v = el.value.trim(); if (!v) { el.value = cat(el.dataset.id).name; return; } store.patch('meta', 'settings', { cats: set().cats.map((c) => c.id === el.dataset.id ? { ...c, name: v } : c) }); },
    async file(el) {
      const file = el.files[0]; el.value = ''; if (!file) return;
      let d; try { d = JSON.parse(await file.text()); } catch (e) { d = null; }
      if (!goodFile(d)) return toast('That file is not a budget data file.');
      startData = d; if (!data.meta.settings) return ACT.restore();
      show('Replace your budget?', `<p>This file has ${Object.keys(d.items).length} items. It replaces everything in the app now, for both of you.</p><div class="stack"><button type="button" class="btn danger" data-act="restore">Replace everything</button><button type="button" class="btn plain" data-act="close">Keep what I have</button></div>`, '', { type: 'none' });
    }
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && ACT[b.dataset.act]) { if (b.dataset.close) close(); ACT[b.dataset.act](b.dataset, b); } else if (e.target === sheet) close(); });
  document.addEventListener('change', (e) => { const c = e.target.dataset && CHG[e.target.dataset.chg]; if (c) c(e.target); });
  document.addEventListener('mouseover', (e) => { const b = e.target.closest('.colset button'); if (b && wideMq.matches && ui.sel[b.dataset.id] !== +b.dataset.v) ACT.pick(b.dataset); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.chg) e.target.blur(); });
  document.addEventListener('focusin', (e) => { if (e.target.matches('.amtin input')) e.target.select(); });
  sheet.addEventListener('input', () => { if (form && form.type === 'inst') preview(); });
  sheet.addEventListener('submit', (e) => { e.preventDefault(); if (form && SAVE[form.type] && SAVE[form.type](e.target.elements)) { close(); render(); } });
  sheet.addEventListener('close', () => { form = null; });
  wideMq.addEventListener('change', render); addEventListener('online', render); addEventListener('offline', render);
  addEventListener('hashchange', () => { readHash(); scrollTo(0, 0); render(); });
  readHash();
  openStore({
    user(u) { user = u; data = null; problem = null; render(); },
    data(d) { data = d; if (!sheet.open || sheet.querySelector('.err')) render(); },
    denied(m) { problem = m; render(); }, error: (m) => toast(m)
  }).then((s) => { store = s; }).catch((e) => { problem = navigator.onLine ? 'Check your internet connection and firebase-config.js. ' + e.message : 'Connect to the internet, then try again.'; user = null; render(); });
})();

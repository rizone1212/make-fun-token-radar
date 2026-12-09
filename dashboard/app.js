// Token Radar's dashboard (radar-2). It reads window.RADAR (written beside dashboard/ by main.ts)
// and renders the ranked board, a filterable table, a per-protocol detail view with the model's
// five factors and the protocol's farm plan, a live-token comparison, and the method itself.
// No network: every byte it shows is in data.js. No name is ever special-cased.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = {
    q: '', category: 'all', chain: 'all', watchlistOnly: false, minTvl: 0,
    tab: 'pre-token', sort: 'implied', dir: -1, selected: null,
  };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) { return 'x' + n.toFixed(2); }

  // The model in one function: the page recomputes a row from the snapshot figures and checks the
  // number board.json carries, so the page's code and the board's data are visibly the same arithmetic.
  function categoryMultipleOf(row) {
    if (row.category && DATA.multiples && DATA.multiples[row.category] !== undefined) {
      return { multiple: DATA.multiples[row.category], peers: (DATA.peer_counts || {})[row.category] || 0 };
    }
    return { multiple: DATA.overall_multiple, peers: 0 };
  }
  function impliedOf(row, model) {
    var cm = categoryMultipleOf(row);
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var breadth = 1 + Math.max(0, Math.min((row.chains || []).length - 1, model.breadth_max_chains)) * model.breadth_per_chain;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    return Math.max(1, Math.round(row.tvl_usd * cm.multiple * growthMult * breadth * maturity));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // The farm plan is the same derivation main.ts writes to board.json: category, chains, TVL and age
  // decide the action, the capital, the hold and every cost and time. No name is special-cased.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt token.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged trade.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the vault shares.';
    if (c.indexOf('stable') >= 0 || c.indexOf('wrapper') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield-bearing asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active.';
    if (c.indexOf('yield') >= 0) return 'Deposit $' + capital + ' into ' + name + "'s highest-TVL yield vault on " + chain + ' and keep the shares.';
    if (c.indexOf('basis') >= 0) return 'Deposit $' + capital + ' into ' + name + "'s basis vault on " + chain + ' and keep the position open.';
    if (c.indexOf('governance') >= 0) return 'Deposit $' + capital + ' into ' + name + ' on ' + chain + ' and vote once with the position.';
    if (c.indexOf('payment') >= 0) return 'Fund $' + capital + ' and make one payment through ' + name + ' on ' + chain + '.';
    if (c.indexOf('chain') >= 0) return 'Bridge $' + capital + ' of USDC to the ' + name + ' chain and use one of its apps.';
    if (c.indexOf('farm') >= 0 || c.indexOf('vault') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + ' Hold the position and check the protocol\'s own page.';
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var steps = [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' }
    ];
    if (p.chains && p.chains.length > 1) {
      steps.push({ text: 'Repeat the core action on ' + p.chains[1] + ' with a smaller position, so the wallet shows activity on two chains.', cost: '$' + Math.round(capital / 2) + ' of capital and about $3 of gas', time: '10 minutes' });
    } else {
      steps.push({ text: "Open the protocol's own points or rewards page from its official site and check that your position is counted.", cost: 'no fee to check', time: '5 minutes' });
    }
    steps.push(
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: "Check the protocol through its DefiLlama listing and its official links only, and revoke token approvals you no longer use.", cost: 'nothing but the check', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    );
    return steps.map(stepText);
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('wl') === '1') state.watchlistOnly = true;
    if (params.get('tab')) state.tab = params.get('tab');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.watchlistOnly) params.set('wl', '1');
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  var WATCHLIST = {};
  (DATA.watchlist || []).forEach(function (s) { WATCHLIST[s] = true; });
  function isWatchlisted(r) { return !!WATCHLIST[r.slug]; }

  function categories() {
    var seen = {};
    DATA.rows.forEach(function (r) { if (r.category) seen[r.category] = true; });
    return Object.keys(seen).sort();
  }
  function chains() {
    var seen = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { seen[c] = true; }); });
    return Object.keys(seen).sort();
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.watchlistOnly && !isWatchlisted(r)) return false;
      if (r.tvl_usd < state.minTvl) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function breakdownRows(r) {
    var cm = categoryMultipleOf(r);
    var model = DATA.model;
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, r.change_7d === null ? 0 : r.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var breadth = 1 + Math.max(0, Math.min((r.chains || []).length - 1, model.breadth_max_chains)) * model.breadth_per_chain;
    var age = r.age_days === null ? model.unknown_age_days : r.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    return [
      ['TVL (snapshot)', fmtUsd(r.tvl_usd), 'The protocol’s locked value on ' + DATA.as_of + '.'],
      ['Category multiple', fmtMult(cm.multiple), (cm.peers > 0 ? cm.peers + ' live peers in ' + (r.category || 'no category') : 'No live peers in this category, so the whole-market median') + '. Median market-cap / TVL of live-token protocols in the same category.'],
      ['Growth (7d)', fmtPct(r.change_7d) + '  →  ' + fmtMult(growthMult), 'TVL change over seven days, clamped to −60% … +120%.'],
      ['Chain breadth', (r.chains || []).length + ' chain' + ((r.chains || []).length === 1 ? '' : 's') + '  →  ' + fmtMult(breadth), '+2% per extra chain, up to 10 extra chains.'],
      ['Maturity', fmtAge(r.age_days) + '  →  ' + fmtMult(maturity), '0.60 for a new protocol, rising to 1.00 at three years.'],
      ['Implied value', fmtUsd(r.implied_value_usd), 'TVL × multiple × growth × breadth × maturity. This entry’s own claim — not a prediction that a token will launch, or when.'],
    ];
  }

  function renderDetail(r) {
    var cm = categoryMultipleOf(r);
    var steps = farmSteps(r);
    var checked = impliedOf(r, DATA.model) === r.implied_value_usd;
    return el('section', { 'class': 'detail', 'aria-label': 'Protocol detail' },
      el('div', { 'class': 'detail-head' },
        el('button', { 'class': 'back', text: '← Back to the board', onclick: function () { state.selected = null; writeHash(); render(); } }),
        el('span', { 'class': 'rank-badge', text: '#' + r.rank + ' of ' + DATA.rows.length })
      ),
      el('h2', { text: r.name }),
      el('p', { 'class': 'detail-sub', text: (r.category || 'No category') + ' · ' + (r.chains || []).join(', ') + ' · tracked since ' + (r.listed_at || 'unknown') + ' · ' + (isWatchlisted(r) ? 'on the house watchlist' : 'below the house floor — found by this radar') }),
      el('div', { 'class': 'detail-grid' },
        el('div', {},
          el('h3', { text: 'Why this rank' }),
          el('table', { 'class': 'breakdown' },
            el('tbody', {},
              breakdownRows(r).map(function (row) {
                return el('tr', {}, el('th', { text: row[0] }), el('td', { 'class': 'num', text: row[1] }), el('td', { 'class': 'why', text: row[2] }));
              })
            )
          ),
          el('p', { 'class': 'check', text: checked ? '✓ The page recomputes this value from the same figures and matches board.json.' : 'The page’s recomputation differs from board.json — see the method note.' })
        ),
        el('div', {},
          el('h3', { text: 'How to farm it — 8 steps' }),
          el('ol', { 'class': 'steps' }, steps.map(function (s) { return el('li', { text: s }); })),
          el('p', { 'class': 'note', text: 'Airdrops are never guaranteed. Only use the protocol’s own links, never pay to claim, and never share a seed phrase.' })
        )
      )
    );
  }

  function renderTable(list) {
    var head = el('thead', {},
      el('tr', {},
        el('th', { text: '#' }),
        el('th', { text: 'Protocol' }),
        el('th', { text: 'Category' }),
        el('th', { text: 'Chains' }),
        el('th', { 'class': 'num', text: 'TVL' }),
        el('th', { 'class': 'num', text: '7d' }),
        el('th', { 'class': 'num', text: 'Age' }),
        el('th', { 'class': 'num', text: 'Implied value' }),
        el('th', { 'class': 'num', text: 'Multiple' })
      )
    );
    var body = el('tbody', {},
      list.map(function (r) {
        var cm = categoryMultipleOf(r);
        return el('tr', { 'class': 'row', onclick: function () { state.selected = r.slug; writeHash(); render(); } },
          el('td', { 'class': 'num', text: String(r.rank) }),
          el('td', {}, el('strong', { text: r.name }), isWatchlisted(r) ? el('span', { 'class': 'wl', text: ' watchlist' }) : null),
          el('td', { text: r.category || '—' }),
          el('td', { text: (r.chains || []).slice(0, 3).join(', ') + ((r.chains || []).length > 3 ? ' +' + ((r.chains || []).length - 3) : '') }),
          el('td', { 'class': 'num', text: fmtUsd(r.tvl_usd) }),
          el('td', { 'class': 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'up' : 'down'), text: fmtPct(r.change_7d) }),
          el('td', { 'class': 'num', text: fmtAge(r.age_days) }),
          el('td', { 'class': 'num strong', text: fmtUsd(r.implied_value_usd) }),
          el('td', { 'class': 'num', text: fmtMult(cm.multiple) })
        );
      })
    );
    return el('table', { 'class': 'board-table' }, head, body);
  }

  function renderLive() {
    return el('section', { 'class': 'live' },
      el('h2', { text: 'Live tokens — where the multiples come from' }),
      el('p', { 'class': 'muted', text: 'The ' + DATA.live.length + ' largest live-token protocols by market cap. Their market-cap / TVL is the market’s own pricing: the median per category is the multiple this radar applies to pre-token protocols in that category.' }),
      el('table', { 'class': 'board-table' },
        el('thead', {}, el('tr', {}, el('th', { text: 'Protocol' }), el('th', { text: 'Category' }), el('th', { 'class': 'num', text: 'TVL' }), el('th', { 'class': 'num', text: 'Market cap' }), el('th', { 'class': 'num', text: 'Mcap / TVL' }))),
        el('tbody', {}, DATA.live.map(function (p) {
          return el('tr', {},
            el('td', {}, el('strong', { text: p.name })),
            el('td', { text: p.category || '—' }),
            el('td', { 'class': 'num', text: fmtUsd(p.tvl_usd) }),
            el('td', { 'class': 'num', text: fmtUsd(p.mcap_usd) }),
            el('td', { 'class': 'num', text: p.mcap_tvl === null ? 'n/a' : fmtMult(p.mcap_tvl) })
          );
        }))
      )
    );
  }

  function render() {
    app.setAttribute('aria-busy', 'false');
    app.innerHTML = '';
    var selected = null;
    if (state.selected) {
      for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === state.selected) selected = DATA.rows[i];
    }
    var top = DATA.rows.slice(0, 10);
    var totalImplied = DATA.rows.reduce(function (a, r) { return a + r.implied_value_usd; }, 0);

    app.appendChild(el('div', { 'class': 'shell' },
      el('header', { 'class': 'top' },
        el('div', { 'class': 'brand' }, el('span', { 'class': 'mark' }), el('span', { 'class': 'brand-name', text: 'TOKEN RADAR · ' + DATA.model_version.toUpperCase() })),
        el('div', { 'class': 'top-meta' },
          el('span', { text: 'Snapshot ' + DATA.as_of }),
          el('span', { text: DATA.rows.length + ' pre-token protocols' }),
          el('span', { text: 'Floor $' + (DATA.floor_usd / 1e6) + 'M' })
        )
      ),
      el('div', { 'class': 'lede' },
        el('div', {},
          el('h1', { text: 'Which pre-token protocol is worth farming next?' }),
          el('p', { text: 'Every protocol DefiLlama tracks that has no token yet, ranked by what its token would be worth if the protocol’s record stayed as it is. The board covers the whole house watchlist and every other rankable pre-token protocol below the floor — ' + DATA.rows.length + ' rows in all, worth ' + fmtUsd(totalImplied) + ' of implied value.' })
        ),
        el('div', { 'class': 'facts' },
          el('div', {}, el('strong', { text: 'Top implied value' }), el('span', { text: ' ' + DATA.rows[0].name + ' — ' + fmtUsd(DATA.rows[0].implied_value_usd) })),
          el('div', {}, el('strong', { text: 'Watchlist' }), el('span', { text: ' ' + DATA.watchlist_size + ' protocols at or above the $50M floor' })),
          el('div', {}, el('strong', { text: 'Found below the floor' }), el('span', { text: ' ' + DATA.early_size + ' protocols this radar adds' })),
          el('div', {}, el('strong', { text: 'Overall multiple' }), el('span', { text: ' ' + fmtMult(DATA.overall_multiple) + ' median mcap / TVL across live tokens' }))
        )
      ),
      selected ? renderDetail(selected) : null,
      el('section', { 'class': 'spotlight' },
        el('h2', { text: 'Top 10 by implied value' }),
        el('div', { 'class': 'cards' }, top.map(function (r) {
          return el('button', { 'class': 'card', onclick: function () { state.selected = r.slug; writeHash(); render(); } },
            el('span', { 'class': 'card-rank', text: '#' + r.rank }),
            el('strong', { text: r.name }),
            el('span', { 'class': 'card-cat', text: r.category || 'No category' }),
            el('span', { 'class': 'card-val', text: fmtUsd(r.implied_value_usd) }),
            el('span', { 'class': 'card-tvl', text: 'TVL ' + fmtUsd(r.tvl_usd) + ' · ' + fmtPct(r.change_7d) + ' 7d' })
          );
        }))
      ),
      el('div', { 'class': 'tabs' },
        el('button', { 'class': state.tab === 'pre-token' ? 'tab active' : 'tab', text: 'Pre-token board (' + DATA.rows.length + ')', onclick: function () { state.tab = 'pre-token'; writeHash(); render(); } }),
        el('button', { 'class': state.tab === 'live' ? 'tab active' : 'tab', text: 'Live tokens (' + DATA.live.length + ')', onclick: function () { state.tab = 'live'; writeHash(); render(); } }),
        el('button', { 'class': state.tab === 'method' ? 'tab active' : 'tab', text: 'Method', onclick: function () { state.tab = 'method'; writeHash(); render(); } })
      ),
      state.tab === 'live' ? renderLive() :
      state.tab === 'method' ? el('section', { 'class': 'method' },
        el('h2', { text: 'How the ranking works' }),
        el('p', { text: 'Implied value = TVL × category multiple × growth × chain breadth × maturity. The category multiple is the median market-cap / TVL of live-token protocols in the same category, recomputed from this snapshot on every run (at least 3 peers, otherwise the whole-market median of ' + fmtMult(DATA.overall_multiple) + '). Growth is the 7-day TVL change clamped to −60% … +120% at half weight. Breadth adds 2% per extra chain, up to 10. Maturity rises from 0.60 for a new protocol to 1.00 at three years. No protocol name is special-cased; the same function scores every row, and this page recomputes each value from the same figures.' }),
        el('p', { text: 'The watchlist is the house’s floor — protocols at or above $50M of TVL with no token, not a wrapped, staked or bridged product. This radar keeps that floor and also ranks every other pre-token protocol the same rule would keep, at any size: a protocol below the floor is no worse a subject than one on it. The implied value is this entry’s own claim about what a token would be worth if the protocol’s record stayed as it is. It does not predict whether or when a token is issued.' }),
        el('p', { text: 'Farm plans are derived from each protocol’s own record — its category, its chains, its TVL and its age — never from a hand-written list of names. Each plan has 8 steps with a cost and a time. Airdrops are never guaranteed: only use a protocol’s own links, never pay to claim, and never share a seed phrase.' })
      ) :
      el('section', {},
        el('div', { 'class': 'filters' },
          el('input', { 'class': 'search', type: 'search', placeholder: 'Search name, slug, category or chain…', value: state.q, oninput: function (e) { state.q = e.target.value; writeHash(); render(); } }),
          el('select', { 'aria-label': 'Category', onchange: function (e) { state.category = e.target.value; writeHash(); render(); } },
            el('option', { value: 'all', text: 'All categories' }),
            categories().map(function (c) { return el('option', { value: c, text: c, selected: state.category === c ? 'selected' : null }); })
          ),
          el('select', { 'aria-label': 'Chain', onchange: function (e) { state.chain = e.target.value; writeHash(); render(); } },
            el('option', { value: 'all', text: 'All chains' }),
            chains().map(function (c) { return el('option', { value: c, text: c, selected: state.chain === c ? 'selected' : null }); })
          ),
          el('select', { 'aria-label': 'Minimum TVL', onchange: function (e) { state.minTvl = Number(e.target.value); writeHash(); render(); } },
            el('option', { value: '0', text: 'Any TVL' }),
            el('option', { value: '50000000', text: 'TVL ≥ $50M (watchlist floor)' }),
            el('option', { value: '100000000', text: 'TVL ≥ $100M' }),
            el('option', { value: '500000000', text: 'TVL ≥ $500M' })
          ),
          el('label', { 'class': 'check-label' }, el('input', { type: 'checkbox', checked: state.watchlistOnly ? 'checked' : null, onchange: function (e) { state.watchlistOnly = e.target.checked; writeHash(); render(); } }), document.createTextNode(' Watchlist only')),
          el('select', { 'aria-label': 'Sort by', onchange: function (e) { var v = e.target.value; state.sort = v; writeHash(); render(); } },
            el('option', { value: 'implied', text: 'Sort: implied value', selected: state.sort === 'implied' ? 'selected' : null }),
            el('option', { value: 'tvl', text: 'Sort: TVL', selected: state.sort === 'tvl' ? 'selected' : null }),
            el('option', { value: 'growth', text: 'Sort: 7d growth', selected: state.sort === 'growth' ? 'selected' : null }),
            el('option', { value: 'age', text: 'Sort: age', selected: state.sort === 'age' ? 'selected' : null }),
            el('option', { value: 'name', text: 'Sort: name', selected: state.sort === 'name' ? 'selected' : null })
          )
        ),
        (function () {
          var list = sortedRows(rows());
          return el('div', {},
            el('p', { 'class': 'count', text: 'Showing ' + list.length + ' of ' + DATA.rows.length + ' pre-token protocols. Click any row for its detail view and farm plan.' }),
            renderTable(list)
          );
        })()
      ),
      el('footer', { 'class': 'foot' },
        el('p', { text: 'Data: DefiLlama public API, snapshot ' + DATA.as_of + ' (' + DATA.source + '). ' + DATA.rows.length + ' pre-token protocols ranked; ' + DATA.live.length + ' live-token protocols shown for comparison. Implied values are this entry’s own claim, not a prediction.' })
      )
    ));
  }

  readHash();
  render();
})();

(function () {
  var MINUS = '−';
  function pct(value) { return value == null ? '—' : (Number(value) * 100).toFixed(1) + '%'; }
  function label(value) { return value == null ? '—' : String(value); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  /* Trend strength prints as a WORD plus a signed number in the template's own vocabulary
     (Strong +3 / Positive +1 / Weak -1). Deriving both from one score keeps the label and the
     number from ever disagreeing, which a hand-written sample row cannot guarantee. */
  function strengthWord(v) {
    v = Number(v);
    if (!isFinite(v)) return '—';
    if (v >= 3) return 'Strong';
    if (v >= 2) return 'Firm';          /* 2026-12-23: a +3 trend that is not a Stage-2 leader (second layer) */
    if (v >= 1) return 'Positive';
    if (v <= -1) return 'Weak';
    return 'Flat';
  }
  function signed(v) {
    v = Number(v);
    if (!isFinite(v)) return '';
    return (v > 0 ? '+' : v < 0 ? MINUS : '') + Math.abs(v);
  }
  function strength(v) { return strengthWord(v) + ' ' + signed(v); }
  function toneOf(v) { v = Number(v); return v >= 1 ? 'good' : v <= -1 ? 'bad' : 'warn'; }
  function badgeOf(trend) { return trend === 'Bull' ? 'good' : trend === 'Bear' ? 'bad' : 'warn'; }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function shortDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) { return label(iso); }
    return m[3] + ' ' + MON[Number(m[2]) - 1];
  }
  /* Map a -3..+3 trend score onto the bar width the template uses for its samples (18%..100%),
     so a weak sector reads as a short bar instead of inheriting a hardcoded width. */
  function barWidth(v) {
    v = Math.max(-3, Math.min(3, Number(v) || 0));
    return Math.round(18 + ((v + 3) / 6) * 82) + '%';
  }

  /* ---------------- Sector Stage-2 popup (2026-12-23) ----------------
     Owner: "if I click on it can I see the stage 2 stock list in pop up?" The list is `intel.json.sector_stage2`
     (symbol + market cap, the same stocks the count on the bar counts). Names come from the company explorer
     file, fetched once on the first click; a symbol without a name is shown alone. Descriptive only: no signal. */
  var namesPromise = null;
  function companyNames() {
    if (!namesPromise) {
      namesPromise = fetch('../data/company_explorer.json').then(function (r) { return r.ok ? r.json() : {}; })
        .then(function (d) {
          var out = {};
          Object.keys(d || {}).forEach(function (k) {
            (Array.isArray(d[k]) ? d[k] : []).forEach(function (x) { if (x && x.symbol && x.name) out[x.symbol] = x.name; });
          });
          return out;
        }).catch(function () { return {}; });
    }
    return namesPromise;
  }
  function titleCase(n) {
    return String(n || '').toLowerCase().replace(/\b([a-z])/g, function (m) { return m.toUpperCase(); })
      .replace(/\b(Ltd|Limited)\.?$/i, function (m) { return m.charAt(0).toUpperCase() + m.slice(1).toLowerCase(); });
  }
  function closeSectorPopup() {
    var el = document.getElementById('sector-pop');
    if (el) { el.parentNode.removeChild(el); }
    document.removeEventListener('keydown', popKey);
    if (closeSectorPopup.back && closeSectorPopup.back.focus) { closeSectorPopup.back.focus(); }
  }
  function popKey(e) { if (e.key === 'Escape') { closeSectorPopup(); } }
  function openSectorPopup(sector, rows, from, total) {
    closeSectorPopup();
    closeSectorPopup.back = from || null;
    var wrap = document.createElement('div');
    wrap.id = 'sector-pop';
    wrap.setAttribute('style', 'position:fixed;inset:0;z-index:1000;background:rgba(15,23,42,.45);display:flex;' +
      'align-items:center;justify-content:center;padding:16px');
    wrap.innerHTML = '<div role="dialog" aria-modal="true" aria-labelledby="sector-pop-h" style="background:#fff;' +
      'color:inherit;border-radius:var(--r-md,12px);box-shadow:var(--sh-2,0 10px 30px rgba(0,0,0,.2));width:min(680px,100%);' +
      'max-height:80vh;display:flex;flex-direction:column">' +
      '<div style="display:flex;align-items:flex-start;gap:12px;padding:16px 18px;border-bottom:1px solid var(--line,#e5e7eb)">' +
      '<div style="flex:1"><h3 id="sector-pop-h" style="margin:0;font-size:var(--fs-lg,18px)">' + esc(sector) + '</h3>' +
      '<p style="margin:4px 0 0;color:var(--mut,#64748b);font-size:var(--fs-sm,13px)">' + rows.length +
      ' of ' + (total || rows.length) + ' Stage-2 stocks, those with RS rank 90 or higher and market cap of 10,000 cr or more, longest in Stage 2 first. ' +
      'Return is from the close on the day the stock entered Stage 2. ' +
      'Stage is a description of the price trend, not a recommendation.</p></div>' +
      '<button type="button" aria-label="Close" data-close="1" style="border:0;background:none;font-size:22px;line-height:1;' +
      'cursor:pointer;color:var(--mut,#64748b);padding:2px 6px">×</button></div>' +
      '<div style="overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:var(--fs-sm,13px)">' +
      '<thead><tr id="sector-pop-head"></tr></thead><tbody id="sector-pop-list"></tbody></table></div></div>';
    document.body.appendChild(wrap);
    wrap.addEventListener('click', function (e) {
      var th = e.target && e.target.closest ? e.target.closest('[data-sort]') : null;
      if (th) { var k = th.getAttribute('data-sort'); sortDir = sortKey === k ? -sortDir : (k === 's' ? 1 : (k === 'd' ? 1 : -1)); sortKey = k; draw(lastNames); return; }
      if (e.target === wrap || (e.target.getAttribute && e.target.getAttribute('data-close'))) { closeSectorPopup(); }
    });
    document.addEventListener('keydown', popKey);
    var btn = wrap.querySelector('[data-close]');
    if (btn) { btn.focus(); }
    /* Owner 2026-12-23: Stock, Mcap, Stage 2 since, Return; default sort = Stage 2 since, oldest first. A stock that
       entered Stage 2 before the stage history starts has no date (`b` = "before" that day) and sorts first. */
    var sortKey = 'd', sortDir = 1, lastNames = {};
    function dateKey(r) { return r.d || ('0' + (r.b || '')); }
    function val(r, k) { return k === 'd' ? dateKey(r) : k === 'mc' ? r.mc : k === 'r' ? r.r : k === 'rs' ? r.rs : r.s; }
    function fmtDate(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? m[3] + ' ' + MON[Number(m[2]) - 1] + ' ' + m[1].slice(2) : '—'; }
    function draw(names) {
      lastNames = names || {};
      var head = document.getElementById('sector-pop-head'), body = document.getElementById('sector-pop-list');
      if (!head || !body) { return; }
      /* Owner 2026-12-23: on a phone the 5 columns ran off-screen (493px table in a 358px box) and "Stage 2 since" /
         "Return" were hidden. Narrow screens: no company name, tighter padding, shorter labels, mcap without the symbol. */
      var narrow = (window.innerWidth || 1024) < 560, pad = narrow ? '6px 5px' : '8px 12px';
      var cols = [['s', 'Stock', 'left'], ['mc', narrow ? 'Mcap cr' : 'Mcap', 'right'], ['rs', narrow ? 'RS' : 'RS rank', 'right'],
                  ['d', 'Stage 2 since', 'right'], ['r', 'Return', 'right']];
      head.innerHTML = cols.map(function (c) {
        var on = sortKey === c[0];
        return '<th scope="col" style="position:sticky;top:0;background:#fff;text-align:' + c[2] + ';padding:' + pad + ';' +
          'border-bottom:1px solid var(--line,#e5e7eb);font-weight:600;white-space:' + (narrow ? 'normal' : 'nowrap') + '">' +
          '<button type="button" data-sort="' + c[0] + '" style="border:0;background:none;font:inherit;cursor:pointer;' +
          'color:inherit;padding:0" aria-sort="' + (on ? (sortDir > 0 ? 'ascending' : 'descending') : 'none') + '">' +
          c[1] + (on ? (sortDir > 0 ? ' ▲' : ' ▼') : '') + '</button></th>';
      }).join('');
      var list = rows.slice().sort(function (a, b) {
        var x = val(a, sortKey), y = val(b, sortKey);
        if (x == null && y == null) { return 0; } if (x == null) { return 1; } if (y == null) { return -1; }
        return (x < y ? -1 : x > y ? 1 : 0) * sortDir || String(a.s).localeCompare(String(b.s));
      });
      body.innerHTML = list.map(function (r) {
        var nm = (!narrow && lastNames[r.s]) ? titleCase(lastNames[r.s]) : '';
        var mc = r.mc == null ? '—' : (narrow ? '' : '₹') + Number(r.mc).toLocaleString('en-IN') + (narrow ? '' : ' cr');
        var since = r.d ? fmtDate(r.d) : (r.b ? 'before ' + fmtDate(r.b) : '—');
        var ret = r.r == null ? '—' : (r.r > 0 ? '+' : r.r < 0 ? MINUS : '') + Math.abs(r.r).toFixed(1) + '%';
        var tone = r.r == null ? 'var(--mut,#64748b)' : r.r >= 0 ? 'var(--good,#15803d)' : 'var(--bad,#b91c1c)';
        var td = 'padding:' + pad + ';border-bottom:1px solid var(--line,#f1f5f9);';
        return '<tr><td style="' + td + '"><a href="../company/?sym=' + encodeURIComponent(r.s) +
          '" style="text-decoration:none;color:inherit"><b>' + esc(r.s) + '</b>' +
          (nm ? ' <span style="color:var(--mut,#64748b)">' + esc(nm) + '</span>' : '') + '</a></td>' +
          '<td style="' + td + 'text-align:right;white-space:nowrap;color:var(--mut,#64748b)">' + mc + '</td>' +
          '<td style="' + td + 'text-align:right;white-space:nowrap">' + (r.rs == null ? '—' : Math.round(r.rs)) + '</td>' +
          '<td style="' + td + 'text-align:right;white-space:' + (narrow ? 'normal' : 'nowrap') + '">' + since + '</td>' +
          '<td style="' + td + 'text-align:right;white-space:nowrap;font-weight:600;color:' + tone + '">' + ret + '</td></tr>';
      }).join('');
    }
    draw({});
    companyNames().then(draw);
  }
  function bindSectorPopup(list, members) {
    if (list.getAttribute('data-pop-bound')) { return; }
    list.setAttribute('data-pop-bound', '1');
    function hit(e) {
      var el = e.target && e.target.closest ? e.target.closest('.sector-open') : null;
      if (!el) { return; }
      var sec = el.getAttribute('data-sector');
      if (e.type === 'keydown') { if (e.key !== 'Enter' && e.key !== ' ') { return; } e.preventDefault(); }
      openSectorPopup(sec, list.__members[sec] || [], el, Number(el.getAttribute('data-n')) || 0);
    }
    list.addEventListener('click', hit);
    list.addEventListener('keydown', hit);
    list.__members = members;
  }

  /* ---------------- F&O index direction (2026-12-08) ----------------
     Renders `data.fno_direction` (build_deploy/fno_public.py) into #fno-index-direction. The
     section stays hidden when the payload is null; the chart is skipped (tables still render) when
     the self-hosted library failed to load. Colours come from the page's CSS variables, never
     literals, so the section follows the site palette. */
  var FNO_SCOPE = { ALL_NSE_6: 'All NSE indices' };
  function cssVar(name, fallback) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name);
    return (v && v.trim()) || fallback;
  }
  function sgn(v) {
    if (!isNum(v)) { return '—'; }      /* Number(null) is 0: test before converting */
    v = Number(v);
    var s = Math.abs(v) >= 100 ? Math.round(Math.abs(v)).toLocaleString('en-IN')
                                : (Math.round(Math.abs(v) * 10) / 10).toLocaleString('en-IN');
    return (v > 0 ? '+' : v < 0 ? MINUS : '') + s;
  }
  function isNum(v) { return v !== null && v !== undefined && v !== '' && isFinite(Number(v)); }
  /* goodWhenNegative: on call tables covering (negative) is the supportive reading. */
  function toneClass(v, goodWhenNegative) {
    if (!isNum(v) || Number(v) === 0) { return ''; }
    var good = goodWhenNegative ? Number(v) < 0 : Number(v) > 0;
    return good ? 'up' : 'down';
  }
  function pivotTable(id, piv, goodWhenNegative) {
    var t = document.getElementById(id);
    if (!t) { return; }
    var bins = (piv && piv.bins) || [], rows = (piv && piv.rows) || [];
    t.querySelector('thead').innerHTML = '<tr><th>Expiry</th>' + bins.map(function (b) {
      return '<th>DTE ' + esc(b) + '</th>'; }).join('') + '</tr>';
    t.querySelector('tbody').innerHTML = rows.length ? rows.map(function (r) {
      return '<tr><td>' + esc(r.ym) + '</td>' + bins.map(function (b) {
        var v = (r.cells || {})[String(b)];
        if (!isNum(v)) { return '<td class="nil">—</td>'; }
        var tone = toneClass(v, goodWhenNegative);
        return '<td class="' + (tone === 'up' ? 'pos' : tone === 'down' ? 'neg' : '') + '">' + sgn(v) + '</td>';
      }).join('') + '</tr>';
    }).join('') : '<tr><td colspan="' + (bins.length + 1) + '" class="nil">No data</td></tr>';
  }
  var fnoChart = null;
  function fnoChartRender(nc) {
    var el = document.getElementById('fno-chart');
    var L = window.LightweightCharts;
    if (!el || !nc || !(nc.dates || []).length || !L) {
      if (el) { el.hidden = true; }
      return;
    }
    if (fnoChart) { fnoChart.remove(); fnoChart = null; }
    var line = cssVar('--line', 'rgba(15,23,42,.08)'), mut = cssVar('--mut', '#475569');
    var good = cssVar('--good', '#059669'), hl = cssVar('--hl', '#2563eb');
    fnoChart = L.createChart(el, {
      autoSize: true,
      layout: { background: { type: 'solid', color: 'transparent' }, textColor: mut,
                fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
      grid: { vertLines: { color: line }, horzLines: { color: line } },
      rightPriceScale: { visible: true, borderColor: line },
      leftPriceScale: { visible: true, borderColor: line },
      timeScale: { borderColor: line },
      crosshair: { mode: 0 }
    });
    var net = nc.dates.map(function (_, i) {
      var pe = (nc.cum_pe || [])[i], ce = (nc.cum_ce || [])[i];
      return (isNum(pe) && isNum(ce)) ? Math.round((pe - ce) * 10) / 10 : null;
    });
    function series(vals) {
      var out = [];
      nc.dates.forEach(function (d, i) { if (isNum(vals[i])) { out.push({ time: d, value: Number(vals[i]) }); } });
      return out;
    }
    var sSpot = fnoChart.addLineSeries({ color: good, lineWidth: 2, priceScaleId: 'right',
                                         priceLineVisible: false, priceFormat: { type: 'price', precision: 0, minMove: 1 } });
    var sNet = fnoChart.addLineSeries({ color: hl, lineWidth: 2, priceScaleId: 'left',
                                        priceLineVisible: false, priceFormat: { type: 'price', precision: 0, minMove: 1 } });
    sSpot.setData(series(nc.spot || []));
    sNet.setData(series(net));
    fnoChart.timeScale().fitContent();
    var legend = document.getElementById('fno-legend'), base = legend ? legend.innerHTML : '';
    fnoChart.subscribeCrosshairMove(function (p) {
      if (!legend) { return; }
      var i = p && p.time ? nc.dates.indexOf(p.time) : -1;
      if (i < 0) { legend.innerHTML = base; return; }
      legend.innerHTML = '<b>' + esc(shortDate(nc.dates[i])) + ' ' + esc(String(nc.dates[i]).slice(0, 4)) +
        '</b> · <span class="k-spot">NIFTY spot ' + (isNum(nc.spot[i]) ? Number(nc.spot[i]).toLocaleString('en-IN') : '—') +
        '</span> · <span class="k-flow">Net flow PE−CE ' + sgn(net[i]) + '</span>';
    });
  }
  function renderFno(fno) {
    var sec = document.getElementById('fno-index-direction');
    if (!sec) { return; }
    var s = fno && fno.index_summary;
    if (!s || !fno.index_pivots) { sec.hidden = true; return; }
    sec.hidden = false;
    function set(id, html) { var e = document.getElementById(id); if (e) { e.innerHTML = html; } }
    set('fno-asof', 'as of ' + esc(shortDate(s.as_of)) + ' ' + esc(String(s.as_of || '').slice(0, 4)));
    var bias = document.getElementById('fno-bias');
    if (bias) {
      var st = toneClass(s.nifty_cum_ce, true), sk = toneClass(s.stocks_cum_opt, false);
      bias.className = 'badge ' + (st === 'up' && sk !== 'down' ? 'good' : st === 'down' && sk === 'down' ? 'bad' : 'warn');
      bias.textContent = s.bias || '—';
    }
    /* The "FII index: <n> contracts" chip moved to #fno-flows (renderFlows, owner 2026-12-14). Its payload
       fields (fii_net_contracts / fii_judgement / fii_oi_pct) still ship for the pre-release page; not read. */
    function kpi(id, v, goodWhenNegative) {
      var e = document.getElementById(id);
      if (!e) { return; }
      e.textContent = sgn(v);
      e.className = 'kpi-value ' + toneClass(v, goodWhenNegative);
    }
    kpi('fno-k-ce', s.nifty_cum_ce, true);
    kpi('fno-k-pe', s.nifty_cum_pe, false);
    kpi('fno-k-stk', s.stocks_cum_opt, false);
    set('fno-k-nse', '<span class="' + toneClass(s.nse6_cum_ce, true) + '">' + sgn(s.nse6_cum_ce) +
      '</span> <span class="sep">/</span> <span class="' + toneClass(s.nse6_cum_pe, false) + '">' + sgn(s.nse6_cum_pe) + '</span>');
    var sel = document.getElementById('idx-pivot-select');
    var keys = Object.keys(fno.index_pivots).filter(function (k) {
      return ((fno.index_pivots[k] || {}).rows || []).length; });
    if (sel) {
      sel.innerHTML = keys.map(function (k) {
        return '<option value="' + esc(k) + '">' + esc(FNO_SCOPE[k] || k) + '</option>'; }).join('');
      var draw = function () {
        var k = sel.value;
        pivotTable('fno-t-ce', fno.index_pivots[k], true);
        pivotTable('fno-t-pe', (fno.index_pe_pivots || {})[k], false);
        set('fno-pe-scope', esc(FNO_SCOPE[k] || k));
      };
      sel.onchange = draw;
      draw();
    }
    pivotTable('fno-t-stk', fno.stocks_cumsum_pivot, false);
    fnoChartRender(fno.nifty_cumsum_chart);
  }

  /* ---------------- Institutional flows (#fno-flows, 2026-12-14) ----------------
     Renders `data.fno_flows` (build_deploy/flows_public.py). Every state says what it has IN WORDS: no cash on file,
     1-4 cash sessions (cards only), 5+ (daily chart + the cumulative view), a missed session (named; any sum that
     would span it is withheld), a futures history too short for a percentile. Never a bare "—" chip.
     Colour: --good/--bad for the SIGN of a cash flow only; positions and percentiles are neutral (owner decision 3).
     ONE combined positioning chart (owner decision 5): the three series sit in separate stacked bands on hidden
     scales (a banded scale would print values across the whole pane, and a hidden scale's last-value label leaked
     "946.13K" onto the visible axis in the demo); the legend carries every value, latest by default. */
  var flChart = null, flCashChart = null;
  var FL_CASH_DAILY = 66;   /* sessions of daily cash bars (~3 months); the cumulative view covers the whole series */
  var FL_SEP = ' · ';
  /* cssVar fallbacks = the tokens' real values (big_picture.html :root), as the rest of this file does. */
  var FL_FALLBACK = { '--g700': '#334155', '--hl': '#2563eb', '--g500': '#64748b', '--warn': '#d97706' };
  function flDate(iso) { iso = String(iso || ''); return iso ? shortDate(iso) + ' ' + iso.slice(0, 4) : ''; }
  function flInr(v, dec) {
    return Math.abs(Number(v)).toLocaleString('en-IN', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
  }
  function flSign(v) { v = Number(v); return v > 0 ? '+' : v < 0 ? MINUS : ''; }
  function flCr(v, dec) { return isNum(v) ? flSign(v) + '₹' + flInr(v, dec) + ' Cr' : ''; }
  function flCrPlain(v) { return isNum(v) ? '₹' + flInr(v, 0) + ' Cr' : ''; }
  function flCnt(v) { return isNum(v) ? flSign(v) + flInr(v, 0) : ''; }
  function flCrCompact(v) {
    if (!isNum(v)) { return ''; }
    var a = Math.abs(Number(v));
    return '₹' + (a >= 1e5 ? (a / 1e5).toFixed(2) + 'L Cr' : flInr(a, 0) + ' Cr');
  }
  function flOrdinal(n) {
    n = Math.round(Number(n));
    var t = n % 100, u = n % 10;
    return n + (t >= 11 && t <= 13 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th');
  }
  function flTone(v) { return !isNum(v) || Number(v) === 0 ? '' : Number(v) > 0 ? 'up' : 'down'; }
  function flDays(ds) {
    ds = ds || [];
    var head = ds.slice(-3).map(shortDate).join(', ');
    return ds.length > 3 ? head + ' and ' + (ds.length - 3) + ' earlier' : head;
  }
  function flKpi(label, valueHtml, valueTone, noteHtml) {
    return '<article class="kpi"><div class="kpi-label">' + label + '</div><div class="kpi-value' +
      (valueTone ? ' ' + valueTone : '') + '">' + valueHtml + '</div><div class="kpi-note">' + noteHtml + '</div></article>';
  }
  function flSumText(s, who) {
    if (isNum(s[who])) { return s.need + '-day <b>' + flCr(s[who], 0) + '</b>'; }
    if ((s.missed || []).length) {
      return s.need + '-day sum withheld: ' + s.have + ' of ' + s.need + ' sessions on file (missed ' + esc(flDays(s.missed)) + ')';
    }
    return s.need + '-day sum once ' + s.need + ' sessions are on file';
  }
  function flSumsNote(c, who) {
    var s5 = (c.sums || {})['5'] || {}, s20 = (c.sums || {})['20'] || {};
    var m5 = s5.missed || [], m20 = s20.missed || [];
    if (!isNum(s5[who]) && !isNum(s20[who]) && !m5.length && !m20.length) {
      return '5- and 20-day sums start once 5 and 20 sessions are on file (' + c.days_available + ' so far)';
    }
    if (m20.length) {      /* name the missed sessions ONCE (phones), then say which sums they withhold */
      var w = m5.length ? '5- and 20-day sums withheld' : flSumText(s5, who) + FL_SEP + '20-day sum withheld';
      return 'Missed: ' + esc(flDays(m20)) + FL_SEP + w;
    }
    return flSumText(s5, who) + FL_SEP + flSumText(s20, who);
  }
  function flCashKpi(c, who, name) {
    if (!c || !c.days_available) {
      return flKpi(name + ' cash, net', 'Not on file yet', '', 'Exchange provisional cash figures appear here from the first session on file.');
    }
    var note = flSumsNote(c, who);
    var newer = (c.missed || []).filter(function (d) { return d > c.date; });
    if (c.behind_sessions > 0 && note.indexOf('Missed: ') !== 0) {
      note = 'Newer session' + (newer.length > 1 ? 's' : '') + ' not on file: ' + esc(flDays(newer)) + FL_SEP + note;
    }
    /* Bought/sold live HERE, once: the cash panel's own cards repeated the net (owner 2026-12-14: "showing twice"). */
    if (isNum(c[who + '_buy_cr']) && isNum(c[who + '_sell_cr'])) {
      note = 'Bought ' + flCrPlain(c[who + '_buy_cr']) + FL_SEP + 'sold ' + flCrPlain(c[who + '_sell_cr']) + '<br>' + note;
    }
    return flKpi(name + ' cash, net' + FL_SEP + esc(shortDate(c.date)), flCr(c[who + '_net_cr'], 0), flTone(c[who + '_net_cr']), note);
  }
  function flBookKpi(b, label, win, tail) {
    if (!b) { return flKpi(label, 'Not on file', '', 'NSE participant open interest is not on file.'); }
    var note = 'Long share <b>' + Number(b.long_pct).toFixed(1) + '%</b>';
    if (b.extreme) {
      note += FL_SEP + '<span class="p-pill">' + esc(b.extreme) + ' ' + esc(win.label) + '</span>';
    } else if (isNum(b.long_pct_rank)) {
      note += FL_SEP + '<span class="p-pill">' + flOrdinal(b.long_pct_rank) + ' percentile</span> ' + esc(win.label);
    } else {
      note += FL_SEP + 'percentile from ' + win.min + ' sessions (' + win.n + ' so far)';
    }
    if (isNum(b.long_pct_avg)) { note += ' (average ' + Number(b.long_pct_avg).toFixed(1) + '%)'; }
    if (isNum(b.chg_1d)) { note += FL_SEP + '1-day ' + flCnt(b.chg_1d); }
    if (tail) { note += FL_SEP + tail; }
    return flKpi(label + FL_SEP + esc(shortDate(b.date)), flCnt(b.net), '', note);
  }
  function flPoints(dates, vals, colorOf) {
    return dates.map(function (d, i) {
      var v = vals[i];
      if (!isNum(v)) { return { time: d }; }                 /* whitespace: a missing day stays a visible gap */
      var p = { time: d, value: Number(v) };
      if (colorOf) { p.color = colorOf(Number(v)); }
      return p;
    });
  }
  function flChartOpts(L, showRight) {
    var line = cssVar('--line', 'rgba(15,23,42,.08)'), mut = cssVar('--mut', '#475569');
    return {
      autoSize: true,
      layout: { background: { type: 'solid', color: 'transparent' }, textColor: mut,
                fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
      grid: { vertLines: { color: line }, horzLines: { color: line } },
      rightPriceScale: { visible: !!showRight, borderColor: line },
      leftPriceScale: { visible: false },
      timeScale: { borderColor: line },
      crosshair: { mode: 0, horzLine: { visible: !!showRight, labelVisible: !!showRight } },
      handleScroll: { vertTouchDrag: false }
    };
  }
  function flLine(chart, color, scaleId, dashed) {
    return chart.addLineSeries({ color: color, lineWidth: 2, lineStyle: dashed ? 2 : 0, priceScaleId: scaleId,
      lastValueVisible: false, priceLineVisible: false, priceFormat: { type: 'price', precision: 0, minMove: 1 } });
  }
  function flCashChartRender(f) {
    var wrap = document.getElementById('fl-cash-wrap'), el = document.getElementById('fl-cash-chart');
    var legend = document.getElementById('fl-cash-legend'), credit = document.getElementById('fl-cash-credit');
    var L = window.LightweightCharts, S = f.series || {}, c = f.cash || {};
    if (flCashChart) { flCashChart.remove(); flCashChart = null; }
    var on = !!(L && el && c.days_available >= (c.chart_min || 5));
    [wrap, legend, credit].forEach(function (x) { if (x) { x.hidden = !on; } });
    if (!on) { return; }
    var from = (S.cash_fii || []).findIndex(function (v) { return isNum(v); });
    if (from >= 0) { from = Math.max(from, S.dates.length - FL_CASH_DAILY); }   /* daily bars: last 3 months */
    if (from < 0) { [wrap, legend, credit].forEach(function (x) { if (x) { x.hidden = true; } }); return; }
    var dates = S.dates.slice(from), fv = S.cash_fii.slice(from), dv = S.cash_dii.slice(from);
    var good = cssVar('--good', '#059669'), bad = cssVar('--bad', '#dc2626'), grey = cssVar('--g500', '#64748b');
    flCashChart = L.createChart(el, flChartOpts(L, true));
    var sF = flCashChart.addHistogramSeries({ priceScaleId: 'right', lastValueVisible: false, priceLineVisible: false,
      priceFormat: { type: 'price', precision: 0, minMove: 1 } });
    var sD = flLine(flCashChart, grey, 'right', false);
    sF.setData(flPoints(dates, fv, function (v) { return v >= 0 ? good : bad; }));
    sD.setData(flPoints(dates, dv));
    flCashChart.timeScale().fitContent();
    function at(i) {
      return '<b>' + esc(flDate(dates[i])) + '</b>' + FL_SEP +
        (dates.length >= FL_CASH_DAILY ? 'last ' + FL_CASH_DAILY + ' sessions' + FL_SEP : '') +
        '<span class="li">FII/FPI (bars) ' + (isNum(fv[i]) ? '<span class="' + flTone(fv[i]) + '">' + flCr(fv[i], 0) + '</span>' : 'not on file') + '</span>' + FL_SEP +
        '<span class="li k-d"><i class="sw"></i>DII ' + (isNum(dv[i]) ? flCr(dv[i], 0) : 'not on file') + '</span>';
    }
    var last = dates.length - 1;
    while (last > 0 && !isNum(fv[last])) { last--; }     /* default = newest session ON FILE, not a missed one */
    legend.innerHTML = at(last);
    flCashChart.subscribeCrosshairMove(function (p) {
      var i = p && p.time ? dates.indexOf(p.time) : -1;
      legend.innerHTML = at(i < 0 ? last : i);
    });
  }
  var FL_BANDS = {
    fut: [['nifty', { top: 0.06, bottom: 0.70 }], ['idx', { top: 0.38, bottom: 0.38 }], ['stk', { top: 0.70, bottom: 0.04 }]],
    cash: [['nifty', { top: 0.06, bottom: 0.62 }], ['cash', { top: 0.46, bottom: 0.04 }]]
  };
  function flMainRender(f, mode, range) {
    var el = document.getElementById('fl-chart'), legend = document.getElementById('fl-legend');
    var L = window.LightweightCharts, S = f.series || {};
    if (flChart) { flChart.remove(); flChart = null; }
    if (!L || !el || !(S.dates || []).length) { return false; }
    /* Each view starts where ITS data starts: cash history (2014 on) is far longer than participant OI. */
    var start = Math.max(0, (S.fii_idx_net || []).findIndex(function (v) { return isNum(v); }));
    if (mode === 'cash') {
      start = (S.cash_fii_cum || []).findIndex(function (v) { return isNum(v); });
      if (start < 0) { mode = 'fut'; start = 0; }
    }
    var n = S.dates.length;
    if (range > 0) { start = Math.max(start, n - range); }
    var dates = S.dates.slice(start);
    var cols = mode === 'cash'
      ? [['nifty', 'NIFTY 50', 'k-n', '--g700', S.nifty, 'nifty', false, function (v) { return flInr(v, 2); }],
         ['fii', 'FII/FPI cash, cumulative', 'k-i', '--hl', S.cash_fii_cum, 'cash', false, function (v) { return flCr(v, 0); }],
         ['dii', 'DII cash, cumulative', 'k-d', '--g500', S.cash_dii_cum, 'cash', true, function (v) { return flCr(v, 0); }]]
      : [['nifty', 'NIFTY 50', 'k-n', '--g700', S.nifty, 'nifty', false, function (v) { return flInr(v, 2); }],
         ['idx', 'FII index futures, net', 'k-i', '--hl', S.fii_idx_net, 'idx', false, function (v) { return flCnt(v) + ' contracts'; }],
         ['stk', 'FII stock futures, net', 'k-s', '--warn', S.fii_stk_net, 'stk', false, function (v) { return flCnt(v) + ' contracts'; }]];
    flChart = L.createChart(el, flChartOpts(L, false));
    var vals = cols.map(function (c) { return (c[4] || []).slice(start); });
    cols.forEach(function (c, k) {
      var s = flLine(flChart, cssVar(c[3], FL_FALLBACK[c[3]]), c[5], c[6]);
      s.setData(flPoints(dates, vals[k]));
    });
    FL_BANDS[mode].forEach(function (b) { flChart.priceScale(b[0]).applyOptions({ scaleMargins: b[1] }); });
    flChart.timeScale().fitContent();
    var tags = mode === 'cash' ? ['NIFTY 50', 'FII and DII cash, cumulative ₹ Cr since ' + flDate(dates[0]), ''] :
                                 ['NIFTY 50', 'FII index futures, net', 'FII stock futures, net'];
    var tops = mode === 'cash' ? ['0', 'calc((100% - 28px) * .40)', ''] : ['0', 'calc((100% - 28px) * .33)', 'calc((100% - 28px) * .66)'];
    tags.forEach(function (t, k) {
      var e = document.getElementById('fl-band-' + (k + 1));
      if (e) { e.textContent = t; e.style.top = tops[k]; }
    });
    function at(i) {
      return '<b>' + esc(flDate(dates[i])) + '</b>' + cols.map(function (c, k) {
        var v = vals[k][i];
        return FL_SEP + '<span class="li ' + c[2] + '"><i class="sw"></i>' + c[1] + ' ' + (isNum(v) ? c[7](v) : 'not on file') + '</span>';
      }).join('');
    }
    var last = dates.length - 1;
    while (last > 0 && !isNum(vals[1][last])) { last--; }
    if (legend) { legend.innerHTML = at(last); }
    flChart.subscribeCrosshairMove(function (p) {
      if (!legend) { return; }
      var i = p && p.time ? dates.indexOf(p.time) : -1;
      legend.innerHTML = at(i < 0 ? last : i);
    });
    return true;
  }
  function renderFlows(f) {
    var sec = document.getElementById('fno-flows');
    if (!sec) { return; }
    if (!f || !f.idx || !f.series || !(f.series.dates || []).length) { sec.hidden = true; return; }
    sec.hidden = false;
    function set(id, html) { var e = document.getElementById(id); if (e) { e.innerHTML = html; } }
    var c = f.cash || { days_available: 0, sums: {}, missed: [] }, win = f.window || { label: '', n: 0, min: 0 };
    var minDays = c.chart_min || 5;
    set('fl-asof', 'as of ' + esc(flDate(f.as_of)));

    var badges = [];
    var t = f.nifty_traded;
    if (t && isNum(t.net)) {
      badges.push('<span class="badge plain">NIFTY futures traded ' + esc(shortDate(t.date)) + ': FII bought ' +
        flInr(t.buy, 0) + ', sold ' + flInr(t.sell, 0) + ' contracts (net ' + flCnt(t.net) + ')</span>');
    }
    badges.push('<span class="badge plain">Positioning history: ' + flInr(win.n, 0) + ' sessions ' + esc(win.label) + '</span>');
    /* No 20-day cash badge: the 5/20-day sums are on the FII/DII cards (one place per number, owner 2026-12-14). */
    set('fl-badges', badges.join(''));

    var stkTail = f.stk && isNum(f.stk.oi_value_cr) ? 'open interest ' + flCrCompact(f.stk.oi_value_cr) : '';
    set('fl-kpis', [
      flCashKpi(c, 'fii', 'FII/FPI'),
      flCashKpi(c, 'dii', 'DII'),
      flBookKpi(f.idx, 'FII index futures, net', win, ''),
      flBookKpi(f.stk, 'FII stock futures, net', win, stkTail)
    ].join(''));

    /* Cash panel: cards from session 1; the daily chart from `chart_min` sessions. */
    var missed = c.missed || [];
    set('fl-cash-sub', c.days_available
      ? 'Exchange provisional figures, ₹ crore' + FL_SEP + flInr(c.days_available, 0) + (c.days_available === 1 ? ' session' : ' sessions') +
        ' on file since ' + esc(flDate(c.start_date)) + (missed.length ? FL_SEP + 'missed: ' + esc(flDays(missed)) : '')
      : 'Exchange provisional figures, ₹ crore' + FL_SEP + 'none on file yet');
    function card(who, name) {
      return '<div class="cash-card"><div class="cash-card-head">' + name + FL_SEP + esc(shortDate(c.date)) + '</div>' +
        '<div class="cash-card-val ' + flTone(c[who + '_net_cr']) + '">' + flCr(c[who + '_net_cr'], 2) + '</div>' +
        '<div class="cash-card-sub">Bought ' + flCrPlain(c[who + '_buy_cr']) + FL_SEP + 'sold ' + flCrPlain(c[who + '_sell_cr']) + '</div></div>';
    }
    void card;   // kept for reference; the per-day cash cards duplicated the headline KPIs (owner 2026-12-14)
    set('fl-cash-cards', '');
    var notes = [];
    if (c.days_available < minDays) {
      notes.push('A daily chart appears once ' + minDays + ' sessions are on file (' + c.days_available + ' so far).');
    }
    if (missed.length) {
      notes.push('A missing session is left as a gap, and no 5- or 20-day sum is shown across it.');
    }
    var cn = document.getElementById('fl-cash-note');
    if (cn) { cn.textContent = notes.join(' '); cn.hidden = !notes.length; }

    /* Positioning chart (+ the cumulative cash view once there are `chart_min` cash sessions). */
    var modeBox = document.getElementById('fl-mode'), rangeBox = document.getElementById('fl-range');
    var wrap = document.getElementById('fl-wrap'), note = document.getElementById('fl-chart-note');
    var state = { mode: 'fut', range: 0 };
    if (modeBox) { modeBox.hidden = c.days_available < minDays; }
    function press(box, attr, val) {
      if (!box) { return; }
      Array.prototype.forEach.call(box.querySelectorAll('button'), function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute(attr) === String(val)));
      });
    }
    function draw() {
      var ok = false;
      try { ok = flMainRender(f, state.mode, state.range); } catch (e) { ok = false; }   /* a chart failure keeps the cards */
      if (wrap) { wrap.hidden = !ok; }
      if (rangeBox) { rangeBox.hidden = !ok; }
      if (modeBox && !ok) { modeBox.hidden = true; }
      if (note) {
        note.hidden = ok;
        note.textContent = ok ? '' : 'The chart library did not load; every figure above is current.';
      }
    }
    if (modeBox) {
      modeBox.onclick = function (e) {
        var b = e.target.closest('button[data-mode]');
        if (!b) { return; }
        state.mode = b.getAttribute('data-mode'); press(modeBox, 'data-mode', state.mode); draw();
      };
      press(modeBox, 'data-mode', state.mode);
    }
    if (rangeBox) {
      rangeBox.onclick = function (e) {
        var b = e.target.closest('button[data-range]');
        if (!b) { return; }
        state.range = Number(b.getAttribute('data-range')) || 0; press(rangeBox, 'data-range', state.range); draw();
      };
      press(rangeBox, 'data-range', state.range);
    }
    draw();
    try { flCashChartRender(f); } catch (e) {
      ['fl-cash-wrap', 'fl-cash-legend', 'fl-cash-credit'].forEach(function (id) { var x = document.getElementById(id); if (x) { x.hidden = true; } });
    }

    var parts = [
      'Cash flows are the exchanges’ provisional daily net purchases (bought minus sold) in the cash market by foreign ' +
        'portfolio investors (FII/FPI) and domestic institutions (DII), in ₹ crore. A session missing from the record ' +
        'is left as a gap, and a 5- or 20-day sum that would include one is not shown.',
      'Futures positioning is FIIs’ open index and stock futures contracts from NSE’s participant-wise open interest. ' +
        '<strong>Net</strong> is long minus short contracts; <strong>long share</strong> is long contracts as a share of long plus short. ' +
        'The percentile places today’s long share among the ' + win.n + ' sessions ' + esc(win.label) + '.'
    ].concat((f.notes || []).map(esc)).concat([
      'The chart stacks NIFTY 50 and the two futures books in separate bands, each on its own scale; the line above the chart gives the values.',
      'This describes positioning only. It is context, not a prediction or a trading call.'
    ]);
    set('fl-explain-body', parts.map(function (p) { return '<span>' + p + '</span>'; }).join(''));
  }

  function update(data) {
    try { renderFno(data.fno_direction); } catch (e) {
      var s = document.getElementById('fno-index-direction'); if (s) { s.hidden = true; }
    }
    try { renderFlows(data.fno_flows); } catch (e) {
      var fl = document.getElementById('fno-flows'); if (fl) { fl.hidden = true; }
    }
    var regime = data.regime || {}, breadth = regime.breadth || {};
    // The page-head `.asof` block ("Data as of <date> / Live Unified Intel snapshot") was REMOVED
    // 2026-09-01 on the owner's instruction. Its <p class="asof"> went from big_picture.html in the
    // same change: a writer kept without its element is a `querySelector` that silently returns
    // null forever, which is indistinguishable from working. The date still ships in the FOOTER
    // below, so it is relocated, not lost.
    var footerAsOf = document.getElementById('big-picture-asof');
    if (footerAsOf) footerAsOf.textContent = 'Data as of ' + label(data.as_of);
    var name = document.querySelector('.regime-name');
    if (name) {
      name.innerHTML = esc(label(regime.name)) +
        ' <span class="status" style="background:var(--warn-bg);color:var(--warn)"><i></i>' +
        esc(label(regime.code)) + ' · ' + esc(label(regime.hero)) + ' conditions</span>';
    }
    var mini = document.querySelectorAll('.regime-meta .mini-stat');
    if (mini.length >= 4) {
      mini[0].innerHTML = '<b>' + esc(label(regime.aggr)) + ' / 5</b><span>Market participation</span>';
      mini[1].innerHTML = '<b>' + esc(label(regime.major_trend)) + '</b><span>Broad trend</span>';
      mini[2].innerHTML = '<b>' + esc(label(regime.minor_trend)) + '</b><span>Near-term trend</span>';
      mini[3].innerHTML = '<b>' + (Number(regime.sepa_momentum) > 0 ? 'Building' :
        Number(regime.sepa_momentum) < 0 ? 'Fading' : 'Flat') +
        '</b><span>Trend momentum · ' + esc(label(regime.sepa_momentum)) + '</span>';
    }

    var grid = data.sector_grid || [];
    var stage2 = grid.reduce(function (t, r) { return t + (Number(r.stage2_buys) || 0); }, 0);
    var stage2Bull = grid.reduce(function (t, r) {
      return t + (r.trend === 'Bull' ? (Number(r.stage2_buys) || 0) : 0);
    }, 0);

    /* EVERY KPI, INCLUDING ITS NOTE. This used to set three .kpi-value cells and nothing else, so
       KPI 4 and all four .kpi-note lines kept the template's sample figures: the page showed "438
       Stage-2 buys" against a real 428, and a hydrated "62.9%" sat directly above its own
       un-hydrated note reading "20 of 35" (= 57.1%). It contradicted itself on one screen. A value
       and the note explaining it must come from the same payload, or neither should move. */
    var n = Number(breadth.n_indices) || 0;
    function countOf(p) { return (p == null || !n) ? null : Math.round(Number(p) * n); }
    var kpis = document.querySelectorAll('.kpis .kpi');
    function setKpi(i, value, noteHtml) {
      if (!kpis[i]) { return; }
      var v = kpis[i].querySelector('.kpi-value'), note = kpis[i].querySelector('.kpi-note');
      if (v) { v.textContent = value; }
      if (note && noteHtml != null) { note.innerHTML = noteHtml; }
    }
    var cBull = countOf(breadth.bull_pct);
    var cSide = countOf(breadth.sideways_pct);
    var cBear = countOf(breadth.bear_pct);
    setKpi(0, pct(breadth.bull_pct), cBull == null ? null :
      '<span class="up">' + cBull + ' of ' + n + '</span> · tracked indices in Bull');
    setKpi(1, pct(breadth.sideways_pct), cSide == null ? null :
      cSide + ' of ' + n + ' · range-bound structures');
    setKpi(2, pct(breadth.bear_pct), cBear == null ? null :
      '<span class="down">' + cBear + ' of ' + n + '</span> · tracked indices in Bear');
    /* The sample note read "378 aligned - with current regime". No field in the payload defines
       "aligned", so this states something the data actually supports rather than reproducing a
       number nobody can derive. */
    setKpi(3, grid.length ? String(stage2) : '—', !grid.length ? null :
      '<span class="up">' + stage2Bull + ' in Bull sectors</span> · of ' + stage2 + ' total');

    /* SECTOR LEADERSHIP - leaders and laggards from the grid, not five frozen rows. */
    var list = document.querySelector('.sector-list');
    if (list && grid.length) {
      /* 2026-12-23 SECOND LAYER: `score` = the weekly leadership rating (+3 only for a Stage-2 leader beating Nifty with
         its RS line near its high; a +3 laggard is +2); `sepa_score` (3 daily MA conditions) is the fallback. */
      var rating = function (r) { return r.score != null ? Number(r.score) : (Number(r.sepa_score) || 0); };
      var rsOf = function (r) { return r.rs3m != null ? Number(r.rs3m) : -1e9; };
      var members = data.sector_stage2 || {};
      /* Owner 2026-12-23: "If no stock on it don't show the row" - a sector with no popup stock (Stage 2, RS rank 90+,
         mcap 10,000 cr+) is left out. An older payload without sector_stage2 keeps every row. */
      var hasMembers = Object.keys(members).length > 0;
      var byScore = grid.filter(function (r) { return !hasMembers || (members[r.sector] || []).length > 0; })
        .sort(function (a, b) {
        /* Owner 2026-12-23: "date since sector is +3, oldest leading sector first" */
        /* then the longest run at +2/+3 first (owner: "how many weeks ... score 2 or 3") */
        return rating(b) - rating(a) || (Number(b.lead_weeks) || 0) - (Number(a.lead_weeks) || 0) || rsOf(b) - rsOf(a) ||
               (Number(b.stage2_buys) || 0) - (Number(a.stage2_buys) || 0);
      });
      /* Owner 2026-12-23: "show the strongest max 5 rows ... under them a Show all button". */
      var picked = byScore.slice(0, 5);
      var LABELS = {'close>150&200': 'close above 150/200-day', '150>200': '150-day above 200-day',
        '200 rising 1m': '200-day rising', '50>150&200': '50-day above 150/200-day', 'close>50': 'close above 50-day',
        'within 25% of high': 'within 25% of 52-week high', 'weekly stage 2': 'weekly Stage 2',
        'RS > Nifty 3m': 'beating Nifty over 3 months', 'RS > Nifty 6m': 'beating Nifty over 6 months',
        'RS > Nifty 12m': 'beating Nifty over 12 months', 'RS line near high': 'RS line near its high'};
      var why = function (r) {
        if (r.score == null) { return ''; }
        if (r.leader) { return 'Stage-2 leader: every check passed (week of ' + shortDate(r.score_asof) + ')'; }
        var f = (r.lead_failed || []).map(function (k) { return LABELS[k] || k; });
        return f.length ? 'Not a Stage-2 leader. Missing: ' + f.join(', ') : '';
      };
      var rowHtml = function (r) {
        var sc = rating(r), tone = toneOf(sc);
        var n = Number(r.stage2_buys) || 0;
        var rows = members[r.sector] || [];
        var open = rows.length > 0;
        return '<div class="sector' + (open ? ' sector-open' : '') + '"' + (open ?
          ' role="button" tabindex="0" data-sector="' + esc(r.sector) + '" data-n="' + n + '" title="Show the ' + rows.length +
          ' Stage-2 stocks with RS rank 90+ and mcap 10,000 cr+ in ' + esc(r.sector) + '" style="cursor:pointer"' : '') + '><b>' + esc(r.sector) +
          (open ? ' <span aria-hidden="true" style="color:var(--mut);font-weight:400">›</span>' : '') +
          (sc >= 2 && Number(r.lead_weeks) > 0 ? '<span class="sector-weeks" style="display:block;font-weight:400;' +
          'font-size:var(--fs-xs,12px);color:var(--mut,#64748b);white-space:nowrap" title="Rated +2 or +3 every week for ' +
          r.lead_weeks + (r.lead_weeks_capped ? ' or more' : '') + ' weeks in a row">' + r.lead_weeks + (r.lead_weeks_capped ? '+' : '') +
          (Number(r.lead_weeks) === 1 ? ' wk' : ' wks') + ' at +2/+3</span>' : '') +
          '</b><div class="track"><div class="fill' +
          (tone === 'good' ? '' : ' ' + tone) + '" style="width:' + barWidth(sc) +
          '"></div></div><span class="trend ' + tone + '" title="' + esc(why(r)) + '">' + strength(sc) +
          ' · ' + n + '</span></div>';
      };
      var rest = byScore.filter(function (r) { return picked.indexOf(r) < 0; });
      var asof = (byScore.filter(function (r) { return r.score_asof; })[0] || {}).score_asof;
      var expanded = false;
      var draw = function () {
        var shown = expanded ? byScore : picked;
        list.innerHTML = (shown.length ? shown.map(rowHtml).join('') :
          '<p style="margin:0;color:var(--mut,#64748b)">No sector has a Stage-2 stock with RS rank 90+ and market cap ' +
          'of 10,000 cr or more this week.</p>') + (rest.length ?
          '<button type="button" class="sector-more" aria-expanded="' + expanded + '" style="margin-top:var(--sp-2,8px);' +
          'background:none;border:1px solid var(--line,#e5e7eb);border-radius:var(--r-pill,999px);padding:6px 14px;' +
          'cursor:pointer;font:inherit;font-size:var(--fs-sm,13px);color:inherit;justify-self:start">' +
          (expanded ? 'Show fewer' : 'Show all ' + byScore.length + ' sectors (+' + rest.length + ')') + '</button>' : '') +
          (asof ? '<p class="sector-note" style="margin:var(--sp-2,8px) 0 0;color:var(--mut,#64748b);font-size:var(--fs-xs,12px)">' +
          'Rating set weekly on the first session of the week (' + shortDate(asof) + '). Strong +3 = Stage-2 leader beating ' +
          'Nifty over 3, 6 and 12 months with its relative-strength line near its high; Firm +2 = the same trend without that leadership.</p>' : '');
        var more = list.querySelector('.sector-more');
        if (more) { more.addEventListener('click', function () { expanded = !expanded; draw();
          var m2 = list.querySelector('.sector-more'); if (m2) { m2.focus(); } }); }
      };
      draw();
      bindSectorPopup(list, members);
      list.__members = members;
    }

    var bodies = document.querySelectorAll('.panel table tbody');
    /* BROADER INDICES (tbody 0). */
    if (bodies[0] && (data.broader_strip || []).length) {
      bodies[0].innerHTML = data.broader_strip.map(function (r) {
        return '<tr><td>' + esc(r.index) + '</td><td><span class="badge ' + badgeOf(r.trend) + '">' +
          esc(r.trend) + '</span></td><td>' + esc(r.minor) + '</td><td>' + strength(r.sepa) + '</td></tr>';
      }).join('');
    }
    /* RISK MONITOR (tbody 1). `fired` arrives as a real bool for most rows but as the STRING
       "True" for at least one, and every non-empty string is truthy - so a future "False" would
       have rendered as Triggered. Compare against the values explicitly. */
    var riskRows = bodies[1] && bodies[1].querySelectorAll('tr');
    if (riskRows && data.risk_off) {
      data.risk_off.forEach(function (row, i) {
        if (!riskRows[i]) { return; }
        var fired = row.fired === true || row.fired === 'True' || row.fired === 'true' || row.fired === 1;
        riskRows[i].children[0].textContent = row.name;
        riskRows[i].children[1].innerHTML = '<span class="badge ' + (fired ? 'warn' : 'good') + '">' +
          (fired ? 'Triggered' : 'Clear') + '</span>';
      });
    }
    /* RECENT REGIME CHANGES (tbody 2), newest first. The samples were three weeks stale and one
       was misdated, because nothing ever rewrote them. */
    if (bodies[2] && (data.change_log || []).length) {
      var chg = data.change_log.slice().sort(function (a, b) {
        return String(b.date || '').localeCompare(String(a.date || ''));
      }).slice(0, 4);
      bodies[2].innerHTML = chg.map(function (r) {
        var worse = r.to === 'Bear' || (r.from === 'Bull' && r.to !== 'Bull');
        return '<tr><td>' + esc(r.index) + '</td><td>' + shortDate(r.date) +
          '</td><td><span class="badge ' + (worse ? 'warn' : 'good') + '">' +
          esc(r.from) + ' → ' + esc(r.to) + '</span></td></tr>';
      }).join('');
    }

    /* CURRENT MARKET READ - the prose repeated the two headline numbers, so it was a third place
       for them to be wrong. */
    /* Find the box BY ITS TITLE. `querySelector('.insight b')` took the FIRST insight box on the page
       ("How to read Big Picture"), failed the title test and returned, so the live page showed the
       template's sample prose ("438 Stage-2 BUY candidates") for good (found 2026-12-14). */
    var readTitle = null, insightTitles = document.querySelectorAll('.insight b');
    for (var ri = 0; ri < insightTitles.length; ri++) {
      if (insightTitles[ri].textContent.indexOf('Current market read') === 0) { readTitle = insightTitles[ri]; break; }
    }
    if (readTitle && readTitle.parentNode) {
      readTitle.parentNode.innerHTML = '<b>Current market read</b>Market is ' +
        esc(String(regime.hero || '').toUpperCase()) + ' (' + esc(label(regime.code)) +
        '). Breadth is ' + pct(breadth.bull_pct) + ' and ' + stage2 +
        ' Stage-2 BUY candidates are present, while the broad trend is ' +
        esc(String(regime.major_trend || '').toLowerCase()) + ' and trend momentum is ' +
        esc(label(regime.sepa_momentum)) +
        '. The page surfaces this alignment and divergence so visitors can form their own view.';
    }
  }
  (function(){
    /* Prefer the published payload; fall back to scraping the old screens page.
       The scrape is why `screens/index.html` (a 546 KB copy of the dashboard) could not be retired:
       this page depended on it. `publish._export_public` now writes the SAME public-sanitised
       payload to data/intel.json, so the fetch below is the primary path and the scrape is only a
       bridge for a cached page. Remove the fallback once no built page carries `intel-data`. */
    return fetch('../data/intel.json').then(function(r){
      if(!r.ok) throw new Error('no intel.json');
      return r.text().then(function(t){ return {ok:true, text:function(){return Promise.resolve(
        '<script id="intel-data" type="application/json">'+t+'<\/script>');}}; });
    }).catch(function(){ return fetch('../screens/index.html'); });
  })().then(function (r) {
    if (!r.ok) throw new Error('Could not load the current market snapshot');
    return r.text();
  }).then(function (html) {
    var match = html.match(/<script id="intel-data" type="application\/json">([\s\S]*?)<\/script>/);
    if (match) update(JSON.parse(match[1]));
  }).catch(function () { /* Static snapshot remains available for file:// review. */ });
}());

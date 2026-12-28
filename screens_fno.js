/* /screens/fno/ — F&O v2: 3-tab layout (F&O Desk, Symbol Levels, All F&O Stocks).
 *
 * Tab 1 (F&O Desk): reads `data/screens_fno.json`.fut_scan and .opt_scan — signal tables for the
 * futures breakout scanner and option early breakout scanner. All fields are whitelisted in
 * fno_public.py; nothing here can show a field the producer did not publish.
 *
 * Tab 2 (Symbol Levels): the per-stock deep-dive. Reads data/fno/<SYM>.json.
 *
 * Tab 3 (All F&O Stocks): the full 207-stock scanner table. Reads .rows from screens_fno.json.
 *
 * Pinned file of the `screens` unit (shell_release.RENDERERS).
 */
(function () {
  'use strict';
  var CFG = window.__FNO__ || {}, UP = CFG.up || '../../';
  var MINUS = '\u2212';
  var ROW_CAP = 15;
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function isNum(v) { return v !== null && v !== undefined && v !== '' && isFinite(Number(v)); }
  function fmt(v, dp) {
    if (!isNum(v)) { return '\u2014'; }
    v = Number(v);
    var s = Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp });
    return (v < 0 ? MINUS : '') + s;
  }
  function signed(v, dp, suffix) {
    if (!isNum(v)) { return '\u2014'; }
    v = Number(v);
    var cls = v > 0 ? 'pos' : v < 0 ? 'neg' : '';
    return '<span class="' + cls + '">' + (v > 0 ? '+' : '') + fmt(v, dp) + (suffix || '') + '</span>';
  }
  function day(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? (m[3] + '-' + m[2] + '-' + m[1]) : '\u2014';
  }
  function dayShort(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? (m[3] + '-' + m[2]) : '';
  }
  function dayLong(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? (m[3] + ' ' + MON[Number(m[2]) - 1] + ' ' + m[1]) : '\u2014';
  }

  /* ═══════════════════ TAB MANAGEMENT ═══════════════════ */
  var TABS = ['desk', 'levels', 'all'];
  var activeTab = 'desk';
  function switchTab(id) {
    activeTab = id;
    TABS.forEach(function (t) {
      var pane = $('fno-pane-' + t);
      var btn = $('fno-tab-' + t);
      if (pane) { pane.classList.toggle('active', t === id); }
      if (btn) { btn.classList.toggle('active', t === id); }
    });
  }
  function wireTabBar() {
    var bar = $('fno-tabs');
    if (!bar) { return; }
    bar.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-tab]');
      if (btn) { switchTab(btn.getAttribute('data-tab')); }
    });
  }

  /* ═══════════════════ V2 HELPERS ═══════════════════ */

  function symBtn(sym) {
    return '<button class="sym-link" data-sym="' + esc(sym) + '">' + esc(sym) + '</button>';
  }

  function futSrcPill(r) {
    if (r.oi_trend_sync) { return '<span class="pill sync">\u2605 IN SYNC</span>'; }
    if (r._src === 'ANCHORED') { return '<span class="pill anc">ANCHORED</span>'; }
    return '<span class="pill flat">COIL</span>';
  }

  function sidePill(side) {
    if (!side) { return ''; }
    var up = side === 'LONG' || side === 'UP';
    return '<span class="pill ' + (up ? 'bull' : 'bear') + '">' + (up ? '\u25B2 ' : '\u25BC ') + esc(side) + '</span>';
  }

  function futProfHtml(r) {
    if (!r.oi_profile) { return '\u2014'; }
    var aligned = r.oi_profile_aligned;
    var mixed = r.oi_profile === 'MIXED' || r.oi_profile === 'NONE';
    var c = aligned ? 'bull' : (mixed ? 'flat' : 'warn');
    return '<span class="pill ' + c + '">' + esc(r.oi_profile) + '</span>' +
      '<span class="mono-sub">' + (r.oi_heavy_up || 0) + 'U/' + (r.oi_heavy_dn || 0) + 'D (' + signed(r.oi_heavy_net_pct, 1, '%') + ')</span>';
  }

  function futCliHtml(r) {
    var s = r.cli_status;
    if (!s || s === 'NONE') { return '<span style="color:#64748b">NONE</span>'; }
    var c = s === 'ENTERING' ? 'bull' : s === 'HELD' ? 'info' : s === 'EXITING' ? 'bear' : 'flat';
    var detail = isNum(r.pct_mwpl) ? fmt(r.pct_mwpl, 1) + '%' : '';
    if (isNum(r.cli_active_days)) { detail += ' (' + r.cli_active_days + 'd)'; }
    return '<span class="pill ' + c + '">' + esc(s) + '</span>' +
      (detail ? '<span class="mono-sub">' + detail + '</span>' : '');
  }

  function boxBarHtml(lo, hi, cur) {
    if (!isNum(lo) || !isNum(hi) || !isNum(cur)) { return '\u2014'; }
    lo = Number(lo); hi = Number(hi); cur = Number(cur);
    var span = (hi - lo) || 1;
    var pos = Math.max(4, Math.min(96, 22 + ((cur - lo) / span) * 56));
    var col = cur > hi ? '#16a34a' : cur < lo ? '#dc2626' : '#2563eb';
    return '<div style="font-size:10.5px;color:#64748b">' + fmt(lo, 0) + ' \u2013 ' + fmt(hi, 0) + '</div>' +
      '<div class="box-bar"><div class="range"></div><div class="dot" style="left:' + pos.toFixed(1) + '%;background:' + col + '"></div></div>';
  }

  function boxNowPill(lo, hi, cur) {
    if (!isNum(lo) || !isNum(hi) || !isNum(cur)) { return '\u2014'; }
    lo = Number(lo); hi = Number(hi); cur = Number(cur);
    if (cur > hi) { return '<span class="pill bull">Above Box</span>'; }
    if (cur < lo) { return '<span class="pill bear">Below Box</span>'; }
    return '<span class="pill flat">Inside</span>';
  }

  function regimePill(r) {
    if (r.oi_regime === 'UPTREND OI') { return '<span class="pill bull">UPTREND OI</span>'; }
    if (r.oi_regime === 'DOWNTREND OI') { return '<span class="pill bear">DOWNTREND OI</span>'; }
    return '<span class="pill flat">' + esc(r.day_regime || '\u2014') + '</span>';
  }

  function levelsBtn(sym) {
    return '<button class="btn sm" data-sym="' + esc(sym) + '">Levels \u2192</button>';
  }

  function cappedTable(rows, renderRow, cap, tableId) {
    var capped = cap && rows.length > cap;
    var show = capped ? rows.slice(0, cap) : rows;
    var html = show.map(renderRow).join('');
    if (capped) {
      html += '</tbody></table><div class="more-bar"><button class="more-btn" data-tbl="' + tableId + '">Show all ' + rows.length + ' rows (+' + (rows.length - cap) + ')</button></div>';
    }
    return { html: html, capped: capped };
  }

  function wireMoreBtns() {
    document.querySelector('.fno-page').addEventListener('click', function (e) {
      var mb = e.target.closest('.more-btn[data-tbl]');
      if (!mb) { return; }
      var id = mb.getAttribute('data-tbl');
      var wrap = mb.closest('.sec') || mb.closest('.fno-pane');
      if (!wrap) { return; }
      var fn = window['__fno_expand_' + id];
      if (fn) { fn(); }
    });
  }

  /* ═══════════════════ TAB 1: F&O DESK ═══════════════════ */

  function renderDesk(data) {
    var fs = data.fut_scan || {}, os = data.opt_scan || {};
    var futFresh = fs.fresh || [];
    var futActive = fs.active || [];
    var futWatch = fs.watchlist || [];
    var futAncRadar = fs.anchored_radar || [];
    var futAncActive = fs.anchored_active || [];
    var optFresh = os.fresh || [];
    var optActive = os.active_early || [];
    var optWatch = os.watch_early || [];

    var allActive = futActive.concat(futAncActive.map(function (r) { var o = {}; for (var k in r) { o[k] = r[k]; } o._src = 'ANCHORED'; return o; }));
    var allRadar = futWatch.map(function (r) { var o = {}; for (var k in r) { o[k] = r[k]; } o._src = 'COIL'; return o; })
      .concat(futAncRadar.map(function (r) { var o = {}; for (var k in r) { o[k] = r[k]; } o._src = 'ANCHORED'; return o; }));

    var futFreshSyms = {}; futFresh.forEach(function (r) { futFreshSyms[r.symbol] = 1; });
    var optFreshSyms = {}; optFresh.forEach(function (r) { optFreshSyms[r.symbol] = 1; });
    var futAllSyms = {}; futFresh.concat(futActive).concat(futAncActive).forEach(function (r) { futAllSyms[r.symbol] = 1; });
    var optAllSyms = {}; optFresh.concat(optActive).concat(optWatch).forEach(function (r) { optAllSyms[r.symbol] = 1; });
    var alignedSyms = Object.keys(futAllSyms).filter(function (s) { return optAllSyms[s]; });

    var syncActive = allActive.filter(function (r) { return r.oi_trend_sync; }).length;
    var syncRadar = allRadar.filter(function (r) { return r.oi_trend_sync; }).length;
    var syncTotal = syncActive + syncRadar;

    /* Pulse strip */
    var asofStr = fs.as_of ? day(fs.as_of) : (os.as_of ? day(os.as_of) : '\u2014');
    var pulseEl = $('fno-pulse');
    if (pulseEl) {
      var pcards = [];
      var alignNote = alignedSyms.length ? alignedSyms.slice(0, 3).join(', ') + (alignedSyms.length > 3 ? ' +' + (alignedSyms.length - 3) : '') : 'None aligned today';
      pcards.push({ lbl: 'F+O Aligned', val: alignedSyms.length, color: '#5b21b6', note: alignNote, cls: 'fo', scroll: 'fno-active-sec' });
      pcards.push({ lbl: 'Fresh Signals Today', val: futFresh.length + optFresh.length, color: '#1d4ed8',
        note: 'Live ' + asofStr + ' \u00B7 ' + optFresh.length + ' Opt \u00B7 ' + futFresh.length + ' Fut', cls: 'fresh', scroll: 'fno-fresh-sec' });
      pcards.push({ lbl: 'Early Radar (Coiling)', val: allRadar.length, color: '#0369a1', note: 'Heads-up before trigger', cls: 'up', scroll: 'fno-radar-sec' });
      pcards.push({ lbl: 'Active Signals', val: allActive.length + optActive.length, color: '#b45309',
        note: allActive.length + ' Fut \u00B7 ' + optActive.length + ' Opt', cls: 'early', scroll: 'fno-active-sec' });
      pcards.push({ lbl: '\u2605 IN SYNC (Fut)', val: syncTotal, color: '#92400e',
        note: syncActive + ' Active \u00B7 ' + syncRadar + ' Radar', cls: 'dn', scroll: 'fno-active-sec' });

      pulseEl.innerHTML = pcards.map(function (p) {
        return '<button class="pcard ' + p.cls + '" data-scroll="' + p.scroll + '">' +
          '<div class="pcard-lbl">' + esc(p.lbl) + '</div>' +
          '<div class="pcard-val" style="color:' + p.color + '">' + p.val + '</div>' +
          '<div class="pcard-note">' + esc(p.note) + '</div></button>';
      }).join('');

      pulseEl.addEventListener('click', function (e) {
        var card = e.target.closest('.pcard[data-scroll]');
        if (!card) { return; }
        var target = $(card.getAttribute('data-scroll'));
        if (target) { target.scrollIntoView({ behavior: smooth(), block: 'start' }); }
      });
    }

    /* As-of line */
    var asof = $('fno-desk-asof');
    if (asof) { asof.textContent = 'as of ' + asofStr + (os.active_expiry ? ' \u00B7 Active Expiry ' + day(os.active_expiry) + ' (' + fmt(os.active_dte, 0) + ' DTE)' : ''); }

    /* Index Watch */
    renderIndexWatch(os);

    /* Fresh Signals */
    renderFreshTable(futFresh, optFresh, futFreshSyms, optFreshSyms);

    /* Active Signals */
    renderActiveSection(allActive, optActive, alignedSyms);

    /* Early Radar */
    renderRadarTable(allRadar);
  }

  /* ── Index Watch ── */
  function renderIndexWatch(os) {
    var sec = $('fno-idx-sec');
    if (!sec) { return; }
    var indices = os.indices || [];
    if (!indices.length) { sec.style.display = 'none'; return; }
    sec.style.display = '';
    var grid = $('fno-idx-grid');
    if (!grid) { return; }
    grid.innerHTML = indices.map(function (r) {
      var span = (Number(r.box_hi) - Number(r.box_lo)) || 1;
      var pad = span * 0.25;
      var lo = Number(r.box_lo) - pad, hi = Number(r.box_hi) + pad;
      var range = hi - lo;
      var px = function (v) { return Math.max(2, Math.min(98, ((Number(v) - lo) / range) * 100)); };
      var bandL = px(r.box_lo), bandW = Math.max(2, px(r.box_hi) - bandL);
      var mkL = px(r.cur_fut);
      var badge = '';
      if (r.has_strict) {
        var bc = (r.break_sig || '').indexOf('bull') >= 0 ? 'bull' : 'bear';
        badge = '<span class="pill ' + bc + '">' + esc((r.break_sig || '').replace(/_/g, ' ')) + '</span>';
      } else if (isNum(r.nearest_edge_pct)) {
        badge = '<span class="pill flat">Inside Box \u00B7 ' + fmt(Math.abs(Number(r.nearest_edge_pct)), 1) + '% to ' + esc(r.nearest_edge_side) + '</span>';
      }

      var peOtm = isNum(r.cur_pe_otm_cr) ? Number(r.cur_pe_otm_cr) : null;
      var ceOtm = isNum(r.cur_ce_otm_cr) ? Number(r.cur_ce_otm_cr) : null;

      return '<div class="idx-card">' +
        '<div class="idx-top"><span class="idx-name">' + symBtn(r.symbol) + ' ' + badge + '</span>' +
        levelsBtn(r.symbol) + '</div>' +
        '<div class="ladder"><div class="axis"></div>' +
        '<div class="band" style="left:' + bandL.toFixed(1) + '%;width:' + bandW.toFixed(1) + '%"></div>' +
        '<div class="mk" style="left:' + mkL.toFixed(1) + '%"></div></div>' +
        '<div class="ladder-lbls"><span>Lo ' + fmt(r.box_lo, 0) + '</span><span><b>Fut ' + fmt(r.cur_fut, 1) + '</b></span><span>Hi ' + fmt(r.box_hi, 0) + '</span></div>' +
        '<div class="idx-stats">' +
        '<div><div class="idx-slbl">OTM PE Net</div><div class="idx-sval ' + (peOtm !== null && peOtm >= 0 ? 'pos' : 'neg') + '">' + (peOtm !== null ? '\u20B9' + fmt(peOtm, 1) + ' Cr' : '\u2014') + '</div></div>' +
        '<div><div class="idx-slbl">OTM CE Net</div><div class="idx-sval ' + (ceOtm !== null && ceOtm >= 0 ? 'pos' : 'neg') + '">' + (ceOtm !== null ? '\u20B9' + fmt(ceOtm, 1) + ' Cr' : '\u2014') + '</div></div>' +
        '<div><div class="idx-slbl">Current Skew</div><div class="idx-sval">' + esc(r.skew_confirm || '\u2014') + '</div></div>' +
        '<div><div class="idx-slbl">PE Floor</div><div class="idx-sval pos">' + (isNum(r.pe_wall) ? fmt(r.pe_wall, 0) : '\u2014') + '</div></div>' +
        '<div><div class="idx-slbl">CE Ceiling</div><div class="idx-sval neg">' + (isNum(r.ce_wall) ? fmt(r.ce_wall, 0) : '\u2014') + '</div></div>' +
        '</div></div>';
    }).join('');
  }

  /* ── Fresh Signals TABLE ── */
  function renderFreshTable(futFresh, optFresh, futFreshSyms, optFreshSyms) {
    var area = $('fno-fresh-area');
    if (!area) { return; }
    var pill = $('fno-fresh-pill');

    var merged = [];
    futFresh.forEach(function (r) {
      merged.push({ sym: r.symbol, type: 'fut', r: r, both: !!optFreshSyms[r.symbol] });
    });
    optFresh.forEach(function (r) {
      if (!futFreshSyms[r.symbol]) {
        merged.push({ sym: r.symbol, type: 'opt', r: r, both: false });
      } else {
        merged.push({ sym: r.symbol, type: 'opt', r: r, both: true });
      }
    });

    if (pill) { pill.textContent = merged.length; }

    if (!merged.length) {
      area.innerHTML = '<div class="empty-box">No fresh breakout signals today. Watch the Early Radar for stocks coiling near trigger.</div>';
      return;
    }

    var hasFut = futFresh.length > 0;
    var th = '<thead><tr>' +
      '<th class="l" scope="col">Symbol</th>' +
      '<th class="c" scope="col">Source</th>' +
      '<th class="c" scope="col">Signal</th>' +
      '<th class="c" scope="col">DTE / Box</th>' +
      '<th scope="col">Ref Price</th>' +
      (hasFut ? '<th scope="col">OI Profile (\u0394OI&gt;3%)</th><th scope="col">Client MWPL (\u22653% OI)</th>' : '') +
      '<th class="c" scope="col">Levels</th>' +
      '</tr></thead>';

    var rows = merged.map(function (m) {
      var r = m.r;
      var src, sig, dteBox, refPx;
      if (m.type === 'fut') {
        src = m.both ? '<span class="pill fo">F+O BOTH</span>' : '<span class="pill flat">FUT</span> ' + futSrcPill(r);
        sig = r.side === 'LONG' ? '<span class="pill bull">\u25B2 LONG</span>' : '<span class="pill bear">\u25BC SHORT</span>';
        dteBox = 'Box ' + fmt(r.range_pct, 1) + '%<span class="mono-sub">OI +' + fmt(r.oi_build_pct, 1) + '%</span>';
        refPx = '\u20B9' + fmt(r.entry_px, 1);
      } else {
        src = m.both ? '<span class="pill fo">F+O BOTH</span>' : '<span class="pill info">OPTION</span>';
        var upDir = r.direction === 'UP';
        sig = upDir ? '<span class="pill bull">\u25B2 UP ' + esc(r.opt_type) + '</span>' :
                      '<span class="pill bear">\u25BC DN ' + esc(r.opt_type) + '</span>';
        dteBox = 'D' + fmt(r.break_dte, 0);
        refPx = '\u20B9' + fmt(r.break_fut, 1);
      }
      return '<tr data-sym="' + esc(m.sym) + '">' +
        '<td class="l">' + symBtn(m.sym) + '</td>' +
        '<td class="c">' + src + '</td>' +
        '<td class="c">' + sig + '</td>' +
        '<td class="c">' + dteBox + '</td>' +
        '<td>' + refPx + '</td>' +
        (hasFut ? '<td>' + (m.type === 'fut' ? futProfHtml(r) : '\u2014') + '</td><td>' + (m.type === 'fut' ? futCliHtml(r) : '\u2014') + '</td>' : '') +
        '<td class="c">' + levelsBtn(m.sym) + '</td></tr>';
    });

    area.innerHTML = '<div class="tbl-wrap"><table>' + th + '<tbody>' + rows.join('') + '</tbody></table></div>';
  }

  /* ── Active Signals (sub-tabbed: Futures / Option Early) ── */
  var activeState = { tab: 'fut', futFilter: 'all', optFilter: 'all' };

  function renderActiveSection(allActive, optActive, alignedSyms) {
    var sec = $('fno-active-sec');
    if (!sec) { return; }
    var pill = $('fno-active-pill');
    if (pill) { pill.textContent = allActive.length + optActive.length; }

    var alignedSet = {};
    alignedSyms.forEach(function (s) { alignedSet[s] = 1; });

    window.__fno_activeData = { allActive: allActive, optActive: optActive, alignedSet: alignedSet };
    renderActiveSubTabs();
    renderActiveFutTable();

    var tabs = $('fno-active-tabs');
    if (tabs) {
      tabs.addEventListener('click', function (e) {
        var b = e.target.closest('.fpill');
        if (!b) { return; }
        activeState.tab = b.getAttribute('data-atab');
        renderActiveSubTabs();
        if (activeState.tab === 'fut') { renderActiveFutTable(); } else { renderActiveOptTable(); }
      });
    }
    var futFilters = $('fno-active-fut-filters');
    if (futFilters) {
      futFilters.addEventListener('click', function (e) {
        var b = e.target.closest('.fpill');
        if (!b) { return; }
        activeState.futFilter = b.getAttribute('data-af');
        renderActiveFutTable();
      });
    }
    var optFilters = $('fno-active-opt-filters');
    if (optFilters) {
      optFilters.addEventListener('click', function (e) {
        var b = e.target.closest('.fpill');
        if (!b) { return; }
        activeState.optFilter = b.getAttribute('data-of');
        renderActiveOptTable();
      });
    }
  }

  function renderActiveSubTabs() {
    var d = window.__fno_activeData;
    var tabs = $('fno-active-tabs');
    if (!tabs) { return; }
    tabs.innerHTML = '<button class="fpill' + (activeState.tab === 'fut' ? ' active' : '') + '" data-atab="fut">Futures (' + d.allActive.length + ')</button>' +
      '<button class="fpill' + (activeState.tab === 'opt' ? ' active' : '') + '" data-atab="opt">Option Early (' + d.optActive.length + ')</button>';
  }

  function renderActiveFutTable() {
    var d = window.__fno_activeData;
    var rows = d.allActive;
    var area = $('fno-active-area');
    if (!area) { return; }

    var sync = rows.filter(function (r) { return r.oi_trend_sync; }).length;
    var longs = rows.filter(function (r) { return r.side === 'LONG'; }).length;
    var shorts = rows.filter(function (r) { return r.side === 'SHORT'; }).length;

    var filters = $('fno-active-fut-filters');
    if (filters) {
      filters.style.display = '';
      filters.innerHTML =
        '<button class="fpill' + (activeState.futFilter === 'all' ? ' active' : '') + '" data-af="all">All (' + rows.length + ')</button>' +
        '<button class="fpill' + (activeState.futFilter === 'sync' ? ' active' : '') + '" data-af="sync">\u2605 IN SYNC (' + sync + ')</button>' +
        '<button class="fpill' + (activeState.futFilter === 'long' ? ' active' : '') + '" data-af="long">LONG (' + longs + ')</button>' +
        '<button class="fpill' + (activeState.futFilter === 'short' ? ' active' : '') + '" data-af="short">SHORT (' + shorts + ')</button>';
    }
    var optF = $('fno-active-opt-filters');
    if (optF) { optF.style.display = 'none'; }

    var filtered = rows.filter(function (r) {
      if (activeState.futFilter === 'sync') { return r.oi_trend_sync; }
      if (activeState.futFilter === 'long') { return r.side === 'LONG'; }
      if (activeState.futFilter === 'short') { return r.side === 'SHORT'; }
      return true;
    });

    if (!filtered.length) {
      area.innerHTML = '<div class="empty-box">No active futures signals match this filter.</div>';
      return;
    }

    var th = '<thead><tr>' +
      '<th class="l" scope="col">Symbol</th>' +
      '<th class="c" scope="col">Type</th>' +
      '<th class="c" scope="col">Side</th>' +
      '<th class="c" scope="col">Entry Date</th>' +
      '<th scope="col">Entry \u2192 LTP</th>' +
      '<th class="c" scope="col">Box / OI Build</th>' +
      '<th class="c" scope="col">Hold</th>' +
      '<th scope="col">OI Profile (\u0394OI&gt;3%)</th>' +
      '<th scope="col">Client MWPL (\u22653% OI)</th>' +
      '<th class="c" scope="col">Levels</th>' +
      '</tr></thead>';

    var renderRow = function (r) {
      var hold = isNum(r.days_held) && isNum(r.days_left) ? (Number(r.days_held) + Number(r.days_left)) : 45;
      return '<tr data-sym="' + esc(r.symbol) + '">' +
        '<td class="l">' + symBtn(r.symbol) + '</td>' +
        '<td class="c">' + futSrcPill(r) + '</td>' +
        '<td class="c">' + sidePill(r.side) + '</td>' +
        '<td class="c"><b>' + dayShort(r.entry_date) + '</b></td>' +
        '<td>\u20B9' + fmt(r.entry_px, 1) + ' \u2192 <b>\u20B9' + fmt(r.current_px, 1) + '</b></td>' +
        '<td class="c">Box ' + fmt(r.range_pct, 1) + '%<span class="mono-sub">OI ' + fmt(r.oi_build_pct, 1) + '%</span></td>' +
        '<td class="c"><b>D' + fmt(r.days_held, 0) + '/' + hold + '</b></td>' +
        '<td>' + futProfHtml(r) + '</td>' +
        '<td>' + futCliHtml(r) + '</td>' +
        '<td class="c">' + levelsBtn(r.symbol) + '</td></tr>';
    };

    var cap = cappedTable(filtered, renderRow, ROW_CAP, 'activeFut');
    var html = '<div class="tbl-wrap"><table>' + th + '<tbody>' + cap.html;
    if (!cap.capped) { html += '</tbody></table>'; }
    html += '</div>';
    area.innerHTML = html;

    if (cap.capped) {
      window['__fno_expand_activeFut'] = function () {
        area.innerHTML = '<div class="tbl-wrap"><table>' + th + '<tbody>' + filtered.map(renderRow).join('') + '</tbody></table></div>';
      };
    }
  }

  function renderActiveOptTable() {
    var d = window.__fno_activeData;
    var rows = d.optActive;
    var area = $('fno-active-area');
    if (!area) { return; }

    var ups = rows.filter(function (r) { return r.direction === 'UP'; }).length;
    var dns = rows.filter(function (r) { return r.direction === 'DN'; }).length;

    var filters = $('fno-active-opt-filters');
    if (filters) {
      filters.style.display = '';
      filters.innerHTML =
        '<button class="fpill' + (activeState.optFilter === 'all' ? ' active' : '') + '" data-of="all">All (' + rows.length + ')</button>' +
        '<button class="fpill' + (activeState.optFilter === 'up' ? ' active' : '') + '" data-of="up">UP (' + ups + ')</button>' +
        '<button class="fpill' + (activeState.optFilter === 'dn' ? ' active' : '') + '" data-of="dn">DN (' + dns + ')</button>';
    }
    var futF = $('fno-active-fut-filters');
    if (futF) { futF.style.display = 'none'; }

    var filtered = rows.filter(function (r) {
      if (activeState.optFilter === 'up') { return r.direction === 'UP'; }
      if (activeState.optFilter === 'dn') { return r.direction === 'DN'; }
      return true;
    });

    if (!filtered.length) {
      area.innerHTML = '<div class="empty-box">No active option early breakout signals match this filter.</div>';
      return;
    }

    var th = '<thead><tr>' +
      '<th class="l" scope="col">Symbol</th>' +
      '<th class="c" scope="col">Signal</th>' +
      '<th class="c" scope="col">Break Date (DTE)</th>' +
      '<th class="c" scope="col">Skew</th>' +
      '<th scope="col">Fut Break \u2192 Now</th>' +
      '<th class="c" scope="col">Opening Box</th>' +
      '<th class="c" scope="col">Box Now</th>' +
      '<th class="c" scope="col">Levels</th>' +
      '</tr></thead>';

    var renderRow = function (r) {
      var upDir = r.direction === 'UP';
      var subNote = r.kind === 'INDEX' ? 'INDEX' : (isNum(r.liq_rank) ? 'Liq #' + r.liq_rank : '');
      return '<tr data-sym="' + esc(r.symbol) + '">' +
        '<td class="l">' + symBtn(r.symbol) +
          (d.alignedSet[r.symbol] ? ' <span class="pill fo">F+O</span>' : '') +
          (subNote ? '<span class="mono-sub">' + esc(subNote) + '</span>' : '') + '</td>' +
        '<td class="c">' + (upDir ? '<span class="pill bull">\u25B2 UP ' + esc(r.opt_type) + '</span>' :
                                     '<span class="pill bear">\u25BC DN ' + esc(r.opt_type) + '</span>') + '</td>' +
        '<td class="c"><b>' + dayShort(r.break_date) + '</b><span class="mono-sub">D' + fmt(r.break_dte, 0) + '</span></td>' +
        '<td class="c"><b>' + esc(r.skew_confirm || '\u2014') + '</b></td>' +
        '<td>' + fmt(r.break_fut, 1) + ' \u2192 <b>' + fmt(r.cur_fut, 1) + '</b></td>' +
        '<td class="c">' + boxBarHtml(r.box_lo, r.box_hi, r.cur_fut) + '</td>' +
        '<td class="c">' + boxNowPill(r.box_lo, r.box_hi, r.cur_fut) + '</td>' +
        '<td class="c">' + levelsBtn(r.symbol) + '</td></tr>';
    };

    var cap = cappedTable(filtered, renderRow, ROW_CAP, 'activeOpt');
    var html = '<div class="tbl-wrap"><table>' + th + '<tbody>' + cap.html;
    if (!cap.capped) { html += '</tbody></table>'; }
    html += '</div>';
    area.innerHTML = html;

    if (cap.capped) {
      window['__fno_expand_activeOpt'] = function () {
        area.innerHTML = '<div class="tbl-wrap"><table>' + th + '<tbody>' + filtered.map(renderRow).join('') + '</tbody></table></div>';
      };
    }
  }

  /* ── Early Radar TABLE ── */
  var radarState = { f: 'all' };

  function renderRadarTable(allRadar) {
    var sec = $('fno-radar-sec');
    if (!sec) { return; }
    var pill = $('fno-radar-pill');
    if (pill) { pill.textContent = allRadar.length; }

    window.__fno_radarData = allRadar;
    renderRadarFilters();
    paintRadarTable();

    var filters = $('fno-radar-filters');
    if (filters) {
      filters.addEventListener('click', function (e) {
        var b = e.target.closest('.fpill');
        if (!b) { return; }
        radarState.f = b.getAttribute('data-rf');
        renderRadarFilters();
        paintRadarTable();
      });
    }
  }

  function renderRadarFilters() {
    var rows = window.__fno_radarData || [];
    var el = $('fno-radar-filters');
    if (!el) { return; }
    var longs = rows.filter(function (r) { return r.side === 'LONG'; }).length;
    var shorts = rows.filter(function (r) { return r.side === 'SHORT'; }).length;
    var sync = rows.filter(function (r) { return r.oi_trend_sync; }).length;
    el.innerHTML =
      '<button class="fpill' + (radarState.f === 'all' ? ' active' : '') + '" data-rf="all">All (' + rows.length + ')</button>' +
      '<button class="fpill' + (radarState.f === 'long' ? ' active' : '') + '" data-rf="long">LONG (' + longs + ')</button>' +
      '<button class="fpill' + (radarState.f === 'short' ? ' active' : '') + '" data-rf="short">SHORT (' + shorts + ')</button>' +
      '<button class="fpill' + (radarState.f === 'sync' ? ' active' : '') + '" data-rf="sync">\u2605 IN SYNC (' + sync + ')</button>';
  }

  function paintRadarTable() {
    var rows = (window.__fno_radarData || []).filter(function (r) {
      if (radarState.f === 'long') { return r.side === 'LONG'; }
      if (radarState.f === 'short') { return r.side === 'SHORT'; }
      if (radarState.f === 'sync') { return r.oi_trend_sync; }
      return true;
    });
    var area = $('fno-radar-area');
    if (!area) { return; }

    if (!rows.length) {
      area.innerHTML = '<div class="empty-box">No stocks coiling near a breakout trigger match this filter.</div>';
      return;
    }

    var th = '<thead><tr>' +
      '<th class="l" scope="col">Symbol</th>' +
      '<th class="c" scope="col">Type</th>' +
      '<th class="c" scope="col">Bias</th>' +
      '<th scope="col">Setup</th>' +
      '<th scope="col">LTP</th>' +
      '<th scope="col">Trigger</th>' +
      '<th scope="col">Away</th>' +
      '<th scope="col">Box %</th>' +
      '<th class="c" scope="col">OI Profile (\u0394OI&gt;3%)</th>' +
      '<th class="c" scope="col">Client MWPL (\u22653% OI)</th>' +
      '<th class="c" scope="col">Levels</th>' +
      '</tr></thead>';

    var renderRow = function (r) {
      var setup, away;
      if (r._src === 'ANCHORED') {
        setup = 'Anchor ' + dayShort(r.start_date) + ' (' + fmt(r.days_coiling, 0) + 'd)<span class="mono-sub">OI +' + fmt(r.oi_build_pct, 1) + '%</span>';
      } else {
        setup = '20d box' + (isNum(r.tight_5d_pct) ? ' (5d: ' + fmt(r.tight_5d_pct, 1) + '%)' : '') +
          '<span class="mono-sub">OI +' + fmt(r.oi_build_pct, 1) + '%</span>';
      }
      var dist = isNum(r.dist_to_trigger_pct) ? Number(r.dist_to_trigger_pct) : null;
      if (dist !== null && Math.abs(dist) <= 1.5) {
        away = '<b>' + fmt(dist, 1) + '%</b> <span class="pill near">NEAR</span>';
      } else {
        away = fmt(dist, 1) + '%';
      }
      return '<tr data-sym="' + esc(r.symbol) + '">' +
        '<td class="l">' + symBtn(r.symbol) + '</td>' +
        '<td class="c">' + futSrcPill(r) + '</td>' +
        '<td class="c">' + sidePill(r.side) + '</td>' +
        '<td>' + setup + '</td>' +
        '<td>\u20B9' + fmt(r.current_px, 1) + '</td>' +
        '<td><b>\u20B9' + fmt(r.trigger_px, 1) + '</b></td>' +
        '<td>' + away + '</td>' +
        '<td>' + fmt(r.range_pct, 1) + '%</td>' +
        '<td class="c">' + futProfHtml(r) + '</td>' +
        '<td class="c">' + futCliHtml(r) + '</td>' +
        '<td class="c">' + levelsBtn(r.symbol) + '</td></tr>';
    };

    var cap = cappedTable(rows, renderRow, ROW_CAP, 'radar');
    var html = '<div class="tbl-wrap"><table>' + th + '<tbody>' + cap.html;
    if (!cap.capped) { html += '</tbody></table>'; }
    html += '</div>';
    area.innerHTML = html;

    if (cap.capped) {
      window['__fno_expand_radar'] = function () {
        area.innerHTML = '<div class="tbl-wrap"><table>' + th + '<tbody>' + rows.map(renderRow).join('') + '</tbody></table></div>';
      };
    }
  }

  /* ═══════════════════ TAB 3: ALL F&O STOCKS ═══════════════════ */
  var ROWS = [], state = { f: 'all', q: '', sort: null, dir: -1 };

  function regimeTag(r) {
    if (r.oi_regime === 'UPTREND OI') { return '<span class="pill bull">UPTREND OI</span>'; }
    if (r.oi_regime === 'DOWNTREND OI') { return '<span class="pill bear">DOWNTREND OI</span>'; }
    return '<span class="pill flat">' + esc(r.day_regime || '\u2014') + '</span>';
  }
  function flagTags(flags) {
    return (flags || []).length ? flags.map(function (f) { return '<span class="pill flag">' + esc(f) + '</span>'; }).join(' ')
                                : '\u2014';
  }

  var SCOLS = [
    ['symbol', 'Symbol', 'sym'], ['spot', 'Spot', 'n1'], ['ret_20d', '20D %', 'pct'],
    ['vs_50dma', 'vs 50D %', 'pct'], ['vs_200dma', 'vs 200D %', 'pct'], ['oi_regime', 'OI regime', 'reg'],
    ['cycles_held', 'Cycles', 'n0'], ['oi_retained_pct', 'OI ret %', 'n1'], ['fut_oi_rank', 'FUT OI rank', 'n1'],
    ['cli_mwpl', 'Cli MWPL %', 'n1'], ['cli_rank', 'Cli rank', 'n1'], ['pcr_oi', 'PCR', 'n2'],
    ['deliv_20d', 'Deliv 20D %', 'n1'], ['net_opt_cr', 'Mo net opt (Cr)', 'sgn1'],
    ['del_val_month_cr', 'Mo del val (Cr)', 'sgn1']
  ];
  function isNumKind(k) { return k !== 'sym' && k !== 'reg' && k !== 'txt' && k !== 'flags'; }
  function scanCell(c, r) {
    var v = r[c[0]], k = c[2];
    if (k === 'sym') {
      return '<td class="l">' + symBtn(r.symbol) + '</td>';
    }
    if (k === 'reg') { return '<td class="c">' + regimeTag(r) + '</td>'; }
    if (k === 'flags') { return '<td class="l">' + flagTags(r.flags) + '</td>'; }
    if (k === 'pct') { return '<td>' + signed(v, 1, '%') + '</td>'; }
    if (k === 'sgn1') { return '<td>' + signed(v, 1) + '</td>'; }
    if (k === 'n2') { return '<td>' + fmt(v, 2) + '</td>'; }
    if (k === 'n0') { return '<td>' + (isNum(v) && Number(v) > 0 ? fmt(v, 0) : '\u2014') + '</td>'; }
    return '<td>' + fmt(v, 1) + '</td>';
  }
  function scanHead(id, cols, sortable) {
    $(id).innerHTML = cols.map(function (c) {
      var cls = [];
      if (c[2] === 'sym' || c[2] === 'flags') { cls.push('l'); }
      else if (c[2] === 'reg') { cls.push('c'); }
      if (sortable) { cls.push('sort'); }
      var arr = sortable && state.sort === c[0] ? '<span class="fno-arr">' + (state.dir < 0 ? '\u25BC' : '\u25B2') + '</span>' : '';
      return '<th' + (cls.length ? ' class="' + cls.join(' ') + '"' : '') +
        (sortable ? ' data-k="' + c[0] + '"' : '') +
        ' scope="col">' + esc(c[1]) + arr + '</th>';
    }).join('') + '<th class="c" scope="col">Levels</th>';
  }
  function scanRow(cols, r) {
    return '<tr data-sym="' + esc(r.symbol) + '">' + cols.map(function (c) { return scanCell(c, r); }).join('') +
      '<td class="c">' + levelsBtn(r.symbol) + '</td></tr>';
  }
  function renderScanner() {
    var q = state.q.toUpperCase();
    var out = ROWS.filter(function (r) {
      if (state.f === 'up' && r.oi_regime !== 'UPTREND OI') { return false; }
      if (state.f === 'down' && r.oi_regime !== 'DOWNTREND OI') { return false; }
      if (state.f === 'extra' && !r.is_extraordinary) { return false; }
      if (q && String(r.symbol).toUpperCase().indexOf(q) < 0) { return false; }
      return true;
    });
    if (state.sort) {
      var k = state.sort, d = state.dir;
      out = out.slice().sort(function (a, b) {
        var x = a[k], y = b[k];
        if (k === 'symbol' || k === 'oi_regime') {
          return d * String(x || '').localeCompare(String(y || ''));
        }
        var nx = isNum(x), ny = isNum(y);
        if (!nx && !ny) { return 0; }
        if (!nx) { return 1; }
        if (!ny) { return -1; }
        return d * (Number(x) - Number(y));
      });
    }
    scanHead('fno-scan-h', SCOLS, true);
    $('fno-count').textContent = out.length + ' of ' + ROWS.length + ' stocks';
    $('fno-scan-b').innerHTML = out.length ? out.map(function (r) { return scanRow(SCOLS, r); }).join('')
      : '<tr><td colspan="' + (SCOLS.length + 1) + '">No stocks match these filters.</td></tr>';
  }

  function renderAllTab(data) {
    ROWS = (data && data.rows) || [];
    var up = ROWS.filter(function (r) { return r.oi_regime === 'UPTREND OI'; }).length;
    var down = ROWS.filter(function (r) { return r.oi_regime === 'DOWNTREND OI'; }).length;
    $('fno-all-asof').textContent = data && data.as_of ? 'as of ' + day(data.as_of) : '';
    $('fno-n-up').textContent = String(up);
    $('fno-n-down').textContent = String(down);
    $('fno-n-all').textContent = String(ROWS.length);
    renderScanner();
    renderAnomalies();
    window.__FNO_ROWS__ = ROWS;
    document.dispatchEvent(new CustomEvent('fno:rows', { detail: ROWS }));
  }

  function wireTab3() {
    $('fno-f').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) { return; }
      [].forEach.call(this.querySelectorAll('button'), function (x) { x.classList.toggle('on', x === b); });
      state.f = b.getAttribute('data-f');
      renderScanner();
    });
    $('fno-q').addEventListener('input', function () { state.q = this.value || ''; renderScanner(); });
    $('fno-scan-h').addEventListener('click', function (e) {
      var th = e.target.closest('th[data-k]');
      if (!th) { return; }
      var k = th.getAttribute('data-k');
      if (state.sort === k) { state.dir = -state.dir; } else { state.sort = k; state.dir = (k === 'symbol' || k === 'oi_regime') ? 1 : -1; }
      renderScanner();
    });
    var anomMin = $('fno-anom-min');
    if (anomMin) {
      anomMin.addEventListener('change', function () { renderAnomalies(); });
    }
  }

  /* ── Anomalies table ── */
  function renderAnomalies() {
    var area = $('fno-anom-area');
    if (!area) { return; }
    var minSel = $('fno-anom-min');
    var minVal = minSel ? Number(minSel.value) : 50;
    var pill = $('fno-anom-pill');

    var eligible = ROWS.filter(function (r) {
      return isNum(r.ce_month_cr) || isNum(r.pe_month_cr);
    });
    var filtered = eligible.filter(function (r) {
      return !minVal || (isNum(r.net_opt_cr) && Math.abs(Number(r.net_opt_cr)) >= minVal);
    });
    filtered.sort(function (a, b) {
      var av = isNum(a.net_opt_cr) ? Math.abs(Number(a.net_opt_cr)) : 0;
      var bv = isNum(b.net_opt_cr) ? Math.abs(Number(b.net_opt_cr)) : 0;
      return bv - av;
    });

    if (pill) { pill.textContent = filtered.length; }

    if (!filtered.length) {
      area.innerHTML = '<div class="empty-box">No stocks match the selected filter.</div>';
      return;
    }

    var th = '<thead><tr>' +
      '<th class="l" scope="col">Symbol</th>' +
      '<th scope="col">Spot</th>' +
      '<th class="c" scope="col">OI regime</th>' +
      '<th scope="col">CE month (Cr)</th>' +
      '<th scope="col">PE month (Cr)</th>' +
      '<th scope="col">Net opt PE\u2212CE (Cr)</th>' +
      '<th scope="col">Del val (Cr)</th>' +
      '<th class="l" scope="col">Activity flags</th>' +
      '<th class="c" scope="col">Levels</th>' +
      '</tr></thead>';

    var renderRow = function (r) {
      return '<tr data-sym="' + esc(r.symbol) + '">' +
        '<td class="l">' + symBtn(r.symbol) + '</td>' +
        '<td>' + fmt(r.spot, 1) + '</td>' +
        '<td class="c">' + regimeTag(r) + '</td>' +
        '<td>' + fmt(r.ce_month_cr, 1) + '</td>' +
        '<td>' + fmt(r.pe_month_cr, 1) + '</td>' +
        '<td>' + signed(r.net_opt_cr, 1) + '</td>' +
        '<td>' + fmt(r.del_val_month_cr, 1) + '</td>' +
        '<td class="l">' + flagTags(r.flags) + '</td>' +
        '<td class="c">' + levelsBtn(r.symbol) + '</td></tr>';
    };

    var cap = cappedTable(filtered, renderRow, ROW_CAP, 'anom');
    var html = '<div class="tbl-wrap"><table>' + th + '<tbody>' + cap.html;
    if (!cap.capped) { html += '</tbody></table>'; }
    html += '</div>';
    area.innerHTML = html;

    if (cap.capped) {
      window['__fno_expand_anom'] = function () {
        area.innerHTML = '<div class="tbl-wrap"><table>' + th + '<tbody>' + filtered.map(renderRow).join('') + '</tbody></table></div>';
      };
    }
  }

  /* ═══════════════════ TAB 2: SYMBOL LEVELS (existing deep-dive) ═══════════════════ */
  var DD = { sym: null, data: null, charts: [], cache: {}, req: 0 };

  function token(name, fallback) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name);
    return (v && v.trim()) || fallback;
  }
  function alpha(hex, a) {
    var m = /^#([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) { return hex; }
    var n = parseInt(m[1], 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function palette() {
    return {
      spot: token('--info', '#2563eb'), d50: token('--warn', '#d97706'), d200: token('--mut', '#475569'),
      foi: token('--good', '#059669'), cli: token('--g500', '#64748b'), good: token('--good', '#059669'),
      bad: token('--bad', '#dc2626'), flow: token('--hl', '#2563eb'), line: token('--line', 'rgba(15,23,42,.08)'),
      text: token('--mut', '#475569')
    };
  }
  var MARK = {
    LB: { t: 'Long build-up', shape: 'arrowUp', pos: 'belowBar', c: 'good' },
    SB: { t: 'Short build-up', shape: 'arrowDown', pos: 'aboveBar', c: 'bad' },
    SC: { t: 'Short covering', shape: 'circle', pos: 'belowBar', c: 'good' },
    LU: { t: 'Long unwinding', shape: 'circle', pos: 'aboveBar', c: 'bad' },
    OIX_UP: { t: 'OI expansion, uptrend', shape: 'square', pos: 'belowBar', c: 'spot' },
    OIX_DN: { t: 'OI expansion, downtrend', shape: 'square', pos: 'aboveBar', c: 'd50' }
  };
  function buildup(pchg, doi, pctOi) {
    if (!isNum(pchg) || !isNum(doi) || !isNum(pctOi) || Math.abs(Number(pctOi)) <= 3) { return null; }
    var up = Number(pchg) >= 0, add = Number(doi) >= 0;
    return up && add ? 'LB' : !up && add ? 'SB' : up ? 'SC' : 'LU';
  }
  function buildupTag(code) {
    return code ? '<span class="pill ' + code.toLowerCase() + '">' + MARK[code].t + '</span>' : '\u2014';
  }

  var MCOLS = [
    ['exp', 'Expiry', 'exp'], ['foi_m', 'FUT OI (M)', 'n2'], ['cli', 'Cli MWPL %', 'n1'],
    ['mm_oi_chg', 'M-M OI %', 'pct'], ['ret', 'Ret %', 'pct'], ['vwap', 'VWAP', 'n1'],
    ['ce_itm_atm', 'CE ITM/ATM (Cr)', 'sgn1'], ['ce_otm', 'CE OTM (Cr)', 'sgn1'],
    ['pe_itm_atm', 'PE ITM/ATM (Cr)', 'sgn1'], ['pe_otm', 'PE OTM (Cr)', 'sgn1'],
    ['net_opt', 'Net opt PE\u2212CE (Cr)', 'sgn1'], ['del_val', 'Del val (Cr)', 'sgn1'],
    ['fmwpl', 'FUT MWPL %', 'n1'], ['flags', 'Activity flags', 'flags']
  ];
  var DCOLS = [
    ['date', 'Date', 'date'], ['spot', 'Spot', 'n1'], ['pchg', '% chg', 'pct'], ['vwap', 'VWAP', 'n1'],
    ['pct_oi', '% OI chg', 'pct'], ['cli_mwpl', 'Cli MWPL %', 'n1'], ['fut_mwpl', 'FUT MWPL %', 'n1'],
    ['deliv_pct', 'Deliv %', 'n1'], ['del_val_cr', 'Del val (Cr)', 'sgn1'], ['ce_day', 'CE (Cr)', 'sgn1'],
    ['pe_day', 'PE (Cr)', 'sgn1'], ['net_opt', 'Net opt (Cr)', 'sgn1'], ['buildup', 'OI build-up', 'bu']
  ];
  function ddCell(c, r) {
    var v = r[c[0]], k = c[2];
    if (k === 'exp') {
      return '<td><b>' + esc(dayLong(v)) + '</b>' + (r.is_cur ? ' <span class="pill info">Live</span>' : '') + '</td>';
    }
    if (k === 'date') { return '<td>' + esc(day(v)) + '</td>'; }
    if (k === 'bu') { return '<td>' + buildupTag(v) + '</td>'; }
    if (k === 'flags') { return '<td class="l">' + flagTags(r.flags) + '</td>'; }
    if (k === 'pct') { return '<td>' + signed(v, 1, '%') + '</td>'; }
    if (k === 'sgn1') { return '<td>' + signed(v, 1) + '</td>'; }
    if (k === 'n2') { return '<td>' + fmt(v, 2) + '</td>'; }
    if (k === 'n0') { return '<td>' + (isNum(v) && Number(v) > 0 ? fmt(v, 0) : '\u2014') + '</td>'; }
    return '<td>' + fmt(v, 1) + '</td>';
  }
  function ddHead(id, cols) {
    $(id).innerHTML = cols.map(function (c) {
      return '<th' + (c[2] === 'flags' ? ' class="l"' : '') +
        ' scope="col">' + esc(c[1]) + '</th>';
    }).join('');
  }

  function dropCharts() {
    DD.charts.forEach(function (ch) { try { ch.remove(); } catch (e) { /* already gone */ } });
    DD.charts = [];
  }
  function series(dates, vals) {
    var out = [];
    for (var i = 0; i < dates.length; i++) {
      if (isNum(vals && vals[i])) { out.push({ time: dates[i], value: Number(vals[i]) }); }
    }
    return out;
  }
  function chartOpts(P, leftScale) {
    var LC = window.LightweightCharts;
    return {
      autoSize: true,
      layout: { background: { color: 'transparent' }, textColor: P.text, fontFamily: 'Inter, sans-serif' },
      grid: { vertLines: { color: P.line }, horzLines: { color: P.line } },
      rightPriceScale: { borderColor: P.line },
      leftPriceScale: { visible: leftScale !== false, borderColor: P.line },
      timeScale: { borderColor: P.line },
      crosshair: { mode: LC.CrosshairMode.Normal },
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: true }
    };
  }
  function cycleCum(c) {
    var del = [], opt = [], cur, rd = 0, ro = 0;
    for (var i = 0; i < c.dates.length; i++) {
      var ex = c.exp ? c.exp[i] : null;
      if (ex !== cur) { cur = ex; rd = 0; ro = 0; }
      if (isNum(c.del_val_cr[i])) { rd += Number(c.del_val_cr[i]); }
      if (isNum(c.net_opt[i])) { ro += Number(c.net_opt[i]); }
      del.push(Math.round(rd * 10) / 10);
      opt.push(Math.round(ro * 10) / 10);
    }
    return { del: del, opt: opt };
  }
  function tkey(t) {
    if (typeof t === 'string') { return t; }
    if (t && t.year) { return t.year + '-' + ('0' + t.month).slice(-2) + '-' + ('0' + t.day).slice(-2); }
    if (typeof t === 'number') { return new Date(t * 1000).toISOString().slice(0, 10); }
    return null;
  }
  function unit(v, dp, suf) { return isNum(v) ? fmt(v, dp) + suf : '\u2014'; }
  function sw(color, dashed) {
    return '<i style="background:' + color + (dashed ? ';opacity:.7' : '') + '"></i>';
  }

  function renderCharts(c) {
    dropCharts();
    var LC = window.LightweightCharts;
    if (!LC || !c || !(c.dates || []).length) {
      $('fno-lg-px').textContent = LC ? 'No chart data for this stock.' : 'Charts could not load.';
      $('fno-lg-flow').textContent = '';
      return;
    }
    var P = palette(), idx = {};
    c.dates.forEach(function (d, i) { idx[d] = i; });
    var cum = cycleCum(c);

    var px = LC.createChart($('fno-ch-px'), chartOpts(P, false));
    var sSpot = px.addLineSeries({ color: P.spot, lineWidth: 2, priceScaleId: 'right', priceLineVisible: false,
                                   priceFormat: { type: 'price', precision: 1, minMove: 0.1 } });
    var s50 = px.addLineSeries({ color: P.d50, lineWidth: 1, lineStyle: LC.LineStyle.Dashed, priceScaleId: 'right',
                                 priceLineVisible: false, lastValueVisible: false });
    var s200 = px.addLineSeries({ color: P.d200, lineWidth: 1, lineStyle: LC.LineStyle.Dotted, priceScaleId: 'right',
                                  priceLineVisible: false, lastValueVisible: false });
    px.priceScale('right').applyOptions({ scaleMargins: { top: 0.05, bottom: 0.37 } });
    sSpot.setData(series(c.dates, c.spot));
    s50.setData(series(c.dates, c.dma50));
    s200.setData(series(c.dates, c.dma200));
    var marks = (c.markers || []).filter(function (m) { return MARK[m.regime] && idx[m.time] !== undefined; })
      .sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; })
      .map(function (m) { var k = MARK[m.regime]; return { time: m.time, position: k.pos, shape: k.shape, color: P[k.c] }; });
    sSpot.setMarkers(marks);
    var sFoi = px.addLineSeries({ color: P.foi, lineWidth: 2, priceScaleId: 'left', priceLineVisible: false,
                                  priceFormat: { type: 'price', precision: 2, minMove: 0.01 } });
    px.priceScale('left').applyOptions({ visible: false, scaleMargins: { top: 0.70, bottom: 0.03 } });
    sFoi.setData(series(c.dates, c.fut_oi_m));
    var sCli = px.addLineSeries({ color: P.cli, lineWidth: 2, lineStyle: LC.LineStyle.Dotted, priceScaleId: 'cli',
                                  priceLineVisible: false, lastValueVisible: false });
    px.priceScale('cli').applyOptions({ visible: false, scaleMargins: { top: 0.70, bottom: 0.03 } });
    sCli.setData(series(c.dates, c.cli_mwpl));
    px.timeScale().fitContent();

    var fl = LC.createChart($('fno-ch-flow'), chartOpts(P));
    var sDel = fl.addHistogramSeries({ priceScaleId: 'right', priceLineVisible: false,
                                       priceFormat: { type: 'price', precision: 0, minMove: 1 } });
    sDel.setData(c.dates.map(function (d, i) {
      return { time: d, value: cum.del[i], color: alpha(cum.del[i] >= 0 ? P.good : P.bad, 0.55) };
    }));
    var sOpt = fl.addLineSeries({ color: P.flow, lineWidth: 2, priceScaleId: 'left', priceLineVisible: false,
                                  priceFormat: { type: 'price', precision: 0, minMove: 1 } });
    sOpt.setData(series(c.dates, cum.opt));
    fl.timeScale().fitContent();
    DD.charts = [px, fl];

    var markAt = {};
    (c.markers || []).forEach(function (m) { if (MARK[m.regime]) { markAt[m.time] = m; } });
    function legends(t) {
      var i = idx[t];
      if (i === undefined) { return; }
      var m = markAt[t];
      $('fno-lg-px').innerHTML = '<b>' + esc(dayLong(t)) + '</b>' +
        sw(P.spot) + 'Spot <b>\u20B9' + fmt(c.spot[i], 1) + '</b>' +
        sw(P.d50, 1) + '50D \u20B9' + fmt(c.dma50[i], 1) + sw(P.d200, 1) + '200D \u20B9' + fmt(c.dma200[i], 1) +
        sw(P.foi) + 'FUT OI <b>' + unit(c.fut_oi_m[i], 2, 'M') + '</b>' + sw(P.cli, 1) + 'Cli MWPL <b>' + unit(c.cli_mwpl[i], 1, '%') + '</b>' +
        (m ? ' \u00B7 <b>' + MARK[m.regime].t + '</b> \u0394OI ' + signed(m.doi_m, 2, 'M') + ' (' + signed(m.pct_oi, 1, '%') + ')' : '');
      $('fno-lg-flow').innerHTML = '<b>' + esc(dayLong(t)) + '</b>' +
        (c.exp && c.exp[i] ? ' <span>(expiry ' + esc(dayLong(c.exp[i])) + ')</span>' : '') +
        sw(alpha(P.good, 0.55)) + 'Delivery this expiry <b>\u20B9' + fmt(cum.del[i], 0) + ' Cr</b> (day \u20B9' + fmt(c.del_val_cr[i], 0) + ' Cr)' +
        sw(P.flow) + 'Net option flow PE\u2212CE <b>\u20B9' + fmt(cum.opt[i], 0) + ' Cr</b>';
    }
    legends(c.dates[c.dates.length - 1]);

    var lock = false;
    function syncRange(a, b) {
      a.timeScale().subscribeVisibleLogicalRangeChange(function (r) {
        if (lock || !r) { return; }
        lock = true; b.timeScale().setVisibleLogicalRange(r); lock = false;
      });
    }
    syncRange(px, fl);
    syncRange(fl, px);
    var xlock = false;
    function syncCross(src, dst, dstSeries, val) {
      src.subscribeCrosshairMove(function (p) {
        if (xlock) { return; }
        xlock = true;
        var t = p && p.time ? tkey(p.time) : null;
        if (!t || idx[t] === undefined) {
          dst.clearCrosshairPosition();
          legends(c.dates[c.dates.length - 1]);
        } else {
          legends(t);
          var v = val(idx[t]);
          if (isNum(v) && dst.setCrosshairPosition) { dst.setCrosshairPosition(Number(v), t, dstSeries); }
        }
        xlock = false;
      });
    }
    syncCross(px, fl, sDel, function (i) { return cum.del[i]; });
    syncCross(fl, px, sSpot, function (i) { return c.spot[i]; });

    var used = {};
    (c.markers || []).forEach(function (m) { if (MARK[m.regime]) { used[m.regime] = 1; } });
    var arrow = { arrowUp: '\u25B2', arrowDown: '\u25BC', circle: '\u25CF', square: '\u25A0' };
    $('fno-key-px').innerHTML = Object.keys(MARK).filter(function (k) { return used[k]; }).map(function (k) {
      return '<span style="color:' + P[MARK[k].c] + '">' + arrow[MARK[k].shape] + '</span> ' + MARK[k].t;
    }).join(' &nbsp; ') + (Object.keys(used).length ? ' &nbsp;\u00B7&nbsp; ' : '') +
      'Markers flag days of heavy change in futures OI. Top: spot (right scale). Bottom band: FUT OI in million shares and client MWPL % (values in the legend above).';
  }

  function dailyRows(c, exp) {
    var out = [];
    if (!c || !c.exp) { return out; }
    for (var i = c.dates.length - 1; i >= 0; i--) {
      if (c.exp[i] !== exp) { continue; }
      out.push({ date: c.dates[i], spot: c.spot[i], pchg: c.pchg[i], vwap: c.vwap[i], pct_oi: c.pct_oi[i],
                 cli_mwpl: c.cli_mwpl[i], fut_mwpl: c.fut_mwpl[i], deliv_pct: c.deliv_pct[i],
                 del_val_cr: c.del_val_cr[i], ce_day: c.ce_day[i], pe_day: c.pe_day[i], net_opt: c.net_opt[i],
                 buildup: buildup(c.pchg[i], c.doi_m[i], c.pct_oi[i]) });
    }
    return out;
  }
  function renderDaily(exp) {
    var c = DD.data && DD.data.chart, rows = dailyRows(c, exp);
    $('fno-exp').value = exp;
    [].forEach.call(document.querySelectorAll('#fno-mon-b tr[data-exp]'), function (tr) {
      tr.classList.toggle('fno-sel', tr.getAttribute('data-exp') === exp);
    });
    ddHead('fno-day-h', DCOLS);
    $('fno-day-count').textContent = rows.length ? rows.length + (rows.length === 1 ? ' session' : ' sessions') : '';
    $('fno-day-b').innerHTML = rows.length
      ? rows.map(function (r) { return '<tr>' + DCOLS.map(function (col) { return ddCell(col, r); }).join('') + '</tr>'; }).join('')
      : '<tr><td colspan="' + DCOLS.length + '">No daily rows for this expiry.</td></tr>';
  }
  function renderMonthly(mon) {
    var rows = (mon || []).slice().reverse();
    ddHead('fno-mon-h', MCOLS);
    $('fno-mon-b').innerHTML = rows.length
      ? rows.map(function (m) {
          return '<tr data-exp="' + esc(m.exp) + '">' + MCOLS.map(function (col) { return ddCell(col, m); }).join('') + '</tr>';
        }).join('')
      : '<tr><td colspan="' + MCOLS.length + '">No expiry history for this stock.</td></tr>';
    $('fno-exp').innerHTML = rows.map(function (m) {
      return '<option value="' + esc(m.exp) + '">' + esc(dayLong(m.exp)) + (m.is_cur ? ' (live)' : '') + '</option>';
    }).join('');
    return rows.length ? rows[0].exp : null;
  }
  function renderHero(d) {
    var s = d.summary || {};
    $('fno-dd-sym').textContent = DD.sym;
    $('fno-dd-asof').textContent = d.as_of ? 'as of ' + day(d.as_of) : '';
    $('fno-dd-spot').textContent = isNum(s.spot) ? '\u20B9' + fmt(s.spot, 1) : '\u2014';
    $('fno-dd-reg').innerHTML = regimeTag(s);
    $('fno-dd-cli').textContent = isNum(s.cli_mwpl) ? fmt(s.cli_mwpl, 1) + '%' + (isNum(s.cli_rank) ? ' (' + fmt(s.cli_rank, 0) + ')' : '') : '\u2014';
    $('fno-dd-foi').textContent = isNum(s.fut_oi_rank) ? fmt(s.fut_oi_rank, 0) : '\u2014';
    $('fno-dd-pcr').textContent = fmt(s.pcr_oi, 2);
    var exp = (s.oi_expansion || []).map(dayShort).filter(Boolean);
    $('fno-dd-note').innerHTML = s.oi_regime
      ? 'In the ' + esc(s.oi_regime) + ' regime since <b>' + esc(day(s.entry_date)) + '</b>' +
        (isNum(s.entry_px) ? ' (ref \u20B9' + fmt(s.entry_px, 1) + ')' : '') +
        (isNum(s.cycles_held) && Number(s.cycles_held) > 0 ? ', ' + fmt(s.cycles_held, 0) + ' expiry cycle' + (Number(s.cycles_held) === 1 ? '' : 's') : '') +
        '; ' + (s.oi_regime === 'DOWNTREND OI' ? 'price change' : 'change') + ' since start ' + signed(s.hold_ret_pct, 1, '%') +
        (isNum(s.oi_retained_pct) ? '; OI retained ' + fmt(s.oi_retained_pct, 1) + '%' : '') +
        (exp.length ? '. OI expansion: ' + esc(exp.join(', ')) + '.' : '.')
      : '';
  }
  /* ═══ TAB 2 Sections 01+02: Option Flow & Active Levels (V2) ═══ */
  var chainMode = '8', lastCsv = '';

  function fmtCr(v) {
    if (!isNum(v)) return '\u2014';
    var n = Number(v);
    return (n >= 0 ? '+' : '\u2212') + '\u20B9' + Math.abs(n).toFixed(2);
  }
  function ddmm(s) {
    if (!s) return '\u2014';
    var p = String(s).split('-');
    return p.length === 3 ? p[2] + '-' + p[1] + '-' + p[0] : s;
  }
  function bandStatusClass(t, p) {
    if (p == null) return '';
    if (t === 'ce' || t === 'net') return p >= 80 ? 'bear' : p <= 20 ? 'bull' : 'info';
    return p >= 80 ? 'bull' : p <= 20 ? 'bear' : 'info';
  }
  function bandStatusText(t, p) {
    if (p == null) return '';
    var hi = p >= 80, lo = p <= 20;
    if (t === 'ce') return hi ? 'Very High (top 20%)' : lo ? 'Very Low (bottom 20%)' : 'Normal range';
    if (t === 'pe') return hi ? 'Very High (top 20%)' : lo ? 'Very Low (bottom 20%)' : 'Normal range';
    return hi ? 'Extreme high' : lo ? 'Extreme low' : 'Normal range';
  }
  function wallBadge(st) {
    if (!st) return '';
    var c = st === 'BROKEN' ? 'bear' : st === 'TESTED' || st === 'CUTTING' ? 'warn' : 'bull';
    return '<span class="pill ' + c + '">' + esc(st) + '</span>';
  }
  function futBadge(reg, dayReg) {
    if (!reg && !dayReg) return '\u2014';
    var txt = reg || dayReg || '';
    var c = /long|uptrend|covering/i.test(txt) ? 'bull' : /short|downtrend|unwinding/i.test(txt) ? 'bear' : 'info';
    return '<span class="pill ' + c + '">' + esc(txt) + '</span>';
  }

  function renderFutStrip(fut) {
    var el = $('dFutStrip');
    if (!el || !fut) { if (el) el.style.display = 'none'; return; }
    el.style.display = '';
    var items = [
      ['OI Regime', futBadge(fut.oi_regime, fut.day_regime)],
      ['Spot', '\u20B9' + fmt(fut.spot, 1)],
      ['20D Ret', signed(fut.ret_20d, 1, '%')],
      ['vs 50D', signed(fut.vs_50dma, 1, '%')],
      ['vs 200D', signed(fut.vs_200dma, 1, '%')],
      ['FUT OI Rank', isNum(fut.fut_oi_rank) ? fmt(fut.fut_oi_rank, 0) : '\u2014'],
      ['Cli MWPL', isNum(fut.cli_mwpl) ? fmt(fut.cli_mwpl, 1) + '%' : '\u2014'],
      ['PCR (OI)', fmt(fut.pcr_oi, 2)],
      ['Deliv 20D', isNum(fut.deliv_20d) ? fmt(fut.deliv_20d, 1) + '%' : '\u2014']
    ];
    el.innerHTML = items.map(function (kv) {
      return '<span class="fut-kv"><span class="k">' + esc(kv[0]) + '</span><span class="v">' + kv[1] + '</span></span>';
    }).join('') + ((fut.flags || []).length ? ' ' + (fut.flags || []).map(function (f) {
      return '<span class="pill warn">' + esc(f) + '</span>';
    }).join(' ') : '');
  }

  function renderFlowKpis(flow) {
    var el = $('dFlowKpis');
    if (!el || !flow || !(flow.rows || []).length) { if (el) el.innerHTML = ''; return; }
    var lat = flow.rows[flow.rows.length - 1];
    function kpi(label, field, bField) {
      var v = lat[field], b = lat[bField] || {};
      var cls = bandStatusClass(field, b.pct);
      var txt = bandStatusText(field, b.pct);
      return '<div class="kpi"><div class="kpi-head">' + esc(label) + '</div>' +
        '<div class="kpi-val">' + fmtCr(v) + '</div>' +
        (b.pct != null ? '<span class="pill ' + cls + '">' + esc(txt) + '</span>' : '') +
        (b.p25 != null ? '<div class="kpi-band">p25\u2013p75: ' + fmtCr(b.p25) + ' to ' + fmtCr(b.p75) + '</div>' : '') +
        '</div>';
    }
    el.innerHTML = kpi('Call Flow (CE)', 'ce', 'ce_b') + kpi('Put Flow (PE)', 'pe', 'pe_b') + kpi('Net Flow (PE\u2212CE)', 'net', 'net_b');
  }

  function renderCycleStatus(flow) {
    var el = $('dFlowStrip');
    if (!el || !flow) { if (el) el.innerHTML = ''; return; }
    var sig = flow.break_signal;
    var cls = !sig || sig === 'sellers_range' ? 'info' : /bullish/i.test(sig) ? 'bull' : /bearish/i.test(sig) ? 'bear' : 'warn';
    var txt = !sig || sig === 'sellers_range'
      ? 'Inside opening cycle range \u2014 no breakout yet'
      : (flow.break_signal || '').replace(/_/g, ' ') + ' on ' + ddmm(flow.break_date) + ' (' + (flow.break_dte || '?') + ' DTE)';
    el.innerHTML = '<div class="strip ' + cls + '"><span class="strip-label">Cycle Status</span><span class="strip-val">' + esc(txt) + '</span></div>';
  }

  var _bandTip;
  function _ensureTip() {
    if (_bandTip) return;
    _bandTip = document.createElement('div');
    _bandTip.className = 'bp-tip';
    _bandTip.style.cssText = 'display:none;position:fixed;z-index:9999;background:#fff;border:1px solid #e2e8f0;border-radius:6px;padding:8px 10px;font-size:12px;box-shadow:0 2px 8px rgba(0,0,0,.12);pointer-events:none;max-width:260px';
    document.body.appendChild(_bandTip);
  }
  function _showTip(ev, html) {
    _ensureTip();
    _bandTip.innerHTML = html;
    _bandTip.style.display = 'block';
    var x = ev.clientX + 14, y = ev.clientY + 14;
    var r = _bandTip.getBoundingClientRect();
    if (x + r.width > window.innerWidth - 10) x = ev.clientX - r.width - 14;
    if (y + r.height > window.innerHeight - 10) y = ev.clientY - r.height - 14;
    _bandTip.style.left = x + 'px';
    _bandTip.style.top = y + 'px';
  }
  function _hideTip() { if (_bandTip) _bandTip.style.display = 'none'; }
  function _fmtN(v, s) {
    if (v == null || !isFinite(v)) return '\u2014';
    var out = Math.round(v).toLocaleString('en-IN');
    return (s && v > 0) ? '+' + out : out;
  }

  function renderBandChart(elId, rows, field, bField, opts) {
    var el = $(elId);
    if (!el || !rows || !rows.length) { if (el) el.innerHTML = ''; return; }
    opts = opts || {};
    var W = opts.width || 540, H = opts.height || 215;
    var M = { top: 18, right: 16, bottom: 28, left: 48 };
    var pw = W - M.left - M.right, ph = H - M.top - M.bottom;
    var color = opts.color || '#2563eb';
    var n = rows.length, i, b;
    var allY = [];
    for (i = 0; i < n; i++) {
      allY.push(Number(rows[i][field]));
      b = rows[i][bField];
      if (b) { allY.push(b.p25, b.p75, b.p90); if (opts.showP10) allY.push(b.p10); }
    }
    if (opts.includeZero) allY.push(0);
    var filtered = [];
    for (i = 0; i < allY.length; i++) { if (isNum(allY[i])) filtered.push(Number(allY[i])); }
    if (!filtered.length) { el.innerHTML = ''; return; }
    var yMin = Math.min.apply(null, filtered), yMax = Math.max.apply(null, filtered);
    var span = (yMax - yMin) || 100;
    yMin -= span * 0.08; yMax += span * 0.10;
    function sx(j) { return M.left + (n <= 1 ? pw / 2 : (j / (n - 1)) * pw); }
    function sy(v) { return M.top + ph - ((v - yMin) / (yMax - yMin)) * ph; }

    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;max-width:' + W + 'px">';
    for (i = 0; i <= 4; i++) {
      var gv = yMin + ((yMax - yMin) * i) / 4, gy = sy(gv);
      svg += '<line x1="' + M.left + '" y1="' + gy.toFixed(1) + '" x2="' + (W - M.right) + '" y2="' + gy.toFixed(1) + '" stroke="#f1f5f9"/>';
      svg += '<text x="' + (M.left - 7) + '" y="' + (gy + 3.5).toFixed(1) + '" text-anchor="end" font-size="10" fill="#64748b">' + _fmtN(gv) + '</text>';
    }
    if (opts.includeZero && yMin < 0 && yMax > 0) {
      svg += '<line x1="' + M.left + '" y1="' + sy(0).toFixed(1) + '" x2="' + (W - M.right) + '" y2="' + sy(0).toFixed(1) + '" stroke="#cbd5e1" stroke-width="1.2"/>';
    }
    var topPts = [], botPts = [];
    for (i = 0; i < n; i++) {
      b = rows[i][bField];
      if (b && isNum(b.p25) && isNum(b.p75)) {
        topPts.push(sx(i).toFixed(1) + ',' + sy(b.p75).toFixed(1));
        botPts.unshift(sx(i).toFixed(1) + ',' + sy(b.p25).toFixed(1));
      }
    }
    if (topPts.length >= 2) svg += '<polygon points="' + topPts.concat(botPts).join(' ') + '" fill="rgba(148,163,184,0.22)"/>';
    function polyLine(fn, stroke, w, dash) {
      var pts = [];
      for (var j = 0; j < n; j++) { var v = fn(rows[j]); if (v != null && isNum(v)) pts.push(sx(j).toFixed(1) + ',' + sy(v).toFixed(1)); }
      if (pts.length < 2) return '';
      return '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + stroke + '" stroke-width="' + w + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + ' stroke-linejoin="round" stroke-linecap="round"/>';
    }
    if (opts.showP10) svg += polyLine(function (r) { return r[bField] ? r[bField].p10 : null; }, '#94a3b8', 1.2, '4,4');
    svg += polyLine(function (r) { return r[bField] ? r[bField].p90 : null; }, '#94a3b8', 1.2, '4,4');
    svg += polyLine(function (r) { return r[bField] ? r[bField].p50 : null; }, '#64748b', 1.1, '2,3');
    if (opts.breakDate) {
      for (i = 0; i < n; i++) {
        if (rows[i].date === opts.breakDate) {
          var bx = sx(i), by = sy(rows[i][field]);
          svg += '<line x1="' + bx.toFixed(1) + '" x2="' + bx.toFixed(1) + '" y1="' + M.top + '" y2="' + (H - M.bottom).toFixed(1) + '" stroke="#d97706" stroke-width="1.4" stroke-dasharray="4,3"/>';
          svg += '<circle cx="' + bx.toFixed(1) + '" cy="' + by.toFixed(1) + '" r="4.5" fill="#d97706" stroke="#fff" stroke-width="1.5"/>';
          var anchor = i > n * 0.7 ? 'end' : 'start';
          var lx = i > n * 0.7 ? Math.max(M.left + 2, bx - 5) : Math.min(W - M.right - 2, bx + 5);
          svg += '<text x="' + lx.toFixed(1) + '" y="' + (M.top + 10).toFixed(1) + '" font-size="9.5" font-weight="700" fill="#b45309" text-anchor="' + anchor + '">Range shift (' + dayShort(rows[i].date) + ')</text>';
          break;
        }
      }
    }
    svg += polyLine(function (r) { return r[field]; }, color, 2.5, '');
    var last = rows[n - 1];
    if (isNum(last[field])) svg += '<circle cx="' + sx(n - 1).toFixed(1) + '" cy="' + sy(last[field]).toFixed(1) + '" r="4" fill="' + color + '" stroke="#fff" stroke-width="1.5"/>';
    var idxSet = {}, tc = Math.min(n, 7);
    for (i = 0; i < tc; i++) idxSet[Math.round((i / Math.max(1, tc - 1)) * (n - 1))] = true;
    for (i in idxSet) { if (idxSet.hasOwnProperty(i)) svg += '<text x="' + sx(Number(i)).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="#64748b">D' + rows[Number(i)].dte + '</text>'; }
    svg += '<line x1="' + M.left + '" y1="' + M.top + '" x2="' + M.left + '" y2="' + (H - M.bottom) + '" stroke="#e2e8f0"/>';
    svg += '<line x1="' + M.left + '" y1="' + (H - M.bottom) + '" x2="' + (W - M.right) + '" y2="' + (H - M.bottom) + '" stroke="#e2e8f0"/>';
    var colW = n > 1 ? pw / (n - 1) : pw;
    for (i = 0; i < n; i++) svg += '<rect data-i="' + i + '" x="' + Math.max(M.left, sx(i) - colW / 2).toFixed(1) + '" y="' + M.top + '" width="' + colW.toFixed(1) + '" height="' + ph + '" fill="transparent" style="cursor:crosshair"/>';
    svg += '</svg>';
    var legLabel = opts.label || 'Current expiry';
    el.innerHTML = svg + '<div class="bp-legend"><span style="color:' + color + '">\u25CF ' + esc(legLabel) + '</span> <span style="color:#94a3b8">\u2588 Typical range</span> <span style="opacity:.5">\u2500\u2500 Mid / High</span>' + (opts.breakDate ? ' <span style="color:#d97706">\u25CF Range shift</span>' : '') + '</div>';
    var rects = el.querySelectorAll('rect[data-i]');
    for (i = 0; i < rects.length; i++) {
      (function (rect) {
        var ri = Number(rect.getAttribute('data-i')), r = rows[ri], rb = r[bField];
        rect.addEventListener('mousemove', function (ev) {
          var html = '<div style="font-weight:600;margin-bottom:3px"><span>' + ddmm(r.date) + ' (DTE ' + r.dte + ')</span></div>';
          html += '<div>' + esc(legLabel) + ': <b>' + _fmtN(r[field], opts.signed) + '</b></div>';
          if (rb) {
            html += '<div>Mid: ' + _fmtN(rb.p50, opts.signed) + '</div>';
            html += '<div>Typical range: ' + _fmtN(rb.p25, opts.signed) + ' to ' + _fmtN(rb.p75, opts.signed) + '</div>';
          }
          _showTip(ev, html);
        });
        rect.addEventListener('mouseleave', _hideTip);
      })(rects[i]);
    }
  }

  function renderWallsKpis(walls) {
    if (!walls) return;
    var anc = walls.anchor || {}, d = (walls.days || []).length ? walls.days[walls.days.length - 1] : {};
    var sig = walls.break_signal;
    var sigCls = isNum(d.fut) && isNum(anc.box_hi) && d.fut > anc.box_hi ? 'bull' : isNum(d.fut) && isNum(anc.box_lo) && d.fut < anc.box_lo ? 'bear' : 'info';
    var sigTxt = sig && sig !== 'sellers_range' ? sig.replace(/_/g, ' ') : 'Inside opening range';
    var el;
    el = $('dWallTitle'); if (el) el.textContent = 'Active Levels \u2014 ' + (walls.expiry || '');
    el = $('dWallSig'); if (el) el.innerHTML = '<span class="pill ' + sigCls + '">' + esc(sigTxt) + '</span>';
    el = $('dWallSub'); if (el) el.textContent = (walls.active_count || 0) + ' of ' + (walls.listed_count || 0) + ' listed strikes active, lot ' + (walls.lot || '?');
    el = $('dBoxVal'); if (el) el.innerHTML = isNum(anc.box_lo) ? '\u20B9' + fmt(anc.box_lo, 0) + ' \u2013 \u20B9' + fmt(anc.box_hi, 0) : '\u2014';
    el = $('dBoxSub'); if (el) el.textContent = 'Opening cycle range (day-1 straddle)';
    el = $('dPeVal'); if (el) el.innerHTML = isNum(d.cur_pe_wall) ? '\u20B9' + fmt(d.cur_pe_wall, 0) : '\u2014';
    el = $('dPeSub'); if (el) el.textContent = 'Active PE floor' + (isNum(anc.init_pe_wall) ? ' (started \u20B9' + fmt(anc.init_pe_wall, 0) + ')' : '');
    el = $('dCeVal'); if (el) el.innerHTML = isNum(d.cur_ce_wall) ? '\u20B9' + fmt(d.cur_ce_wall, 0) : '\u2014';
    el = $('dCeSub'); if (el) el.textContent = 'Active CE ceiling' + (isNum(anc.init_ce_wall) ? ' (started \u20B9' + fmt(anc.init_ce_wall, 0) + ')' : '');
  }

  function renderBrokenWalls(walls) {
    var el = $('dBreaks');
    if (!el || !walls) { if (el) el.innerHTML = ''; return; }
    var ev = walls.events || [];
    if (!ev.length) { el.innerHTML = '<div class="strip bull"><span class="strip-label">Walls</span><span class="strip-val">No broken walls this cycle</span></div>'; return; }
    el.innerHTML = '<div class="strip bear"><span class="strip-label">Broken (' + ev.length + ')</span><span class="strip-val">' +
      ev.map(function (e) { return esc(e.side) + ' \u20B9' + fmt(e.strike, 0) + ' on ' + ddmm(e.date) + ' (' + fmtCr(e.cf_cr) + ')'; }).join(' \u00B7 ') + '</span></div>';
  }

  function renderLadder(walls) {
    var track = $('dLadder'), ticks = $('dTicks');
    if (!track || !ticks || !walls) { if (track) track.innerHTML = ''; if (ticks) ticks.innerHTML = ''; return; }
    var anc = walls.anchor || {}, d = (walls.days || []).length ? walls.days[walls.days.length - 1] : {};
    var pe = d.cur_pe_wall, ce = d.cur_ce_wall, fu = d.fut;
    if (!isNum(pe) || !isNum(ce) || !isNum(fu)) { track.innerHTML = ''; ticks.innerHTML = ''; return; }
    var stp = walls.step || 50, all = [pe, ce, fu];
    if (isNum(anc.box_lo)) all.push(anc.box_lo);
    if (isNum(anc.box_hi)) all.push(anc.box_hi);
    var lo = Math.min.apply(null, all) - stp * 2, hi = Math.max.apply(null, all) + stp * 2, rng = hi - lo || 1;
    function pct(v) { return ((v - lo) / rng * 100).toFixed(1) + '%'; }
    track.innerHTML = '<div class="bp-axis"></div>' +
      (isNum(anc.box_lo) && isNum(anc.box_hi) ? '<div class="bp-band" style="left:' + pct(anc.box_lo) + ';right:' + (100 - parseFloat(pct(anc.box_hi))).toFixed(1) + '%"></div>' : '') +
      '<div class="bp-marker bp-marker-pe" style="left:' + pct(pe) + '"><div class="bp-tag below">\u20B9' + fmt(pe, 0) + '</div></div>' +
      '<div class="bp-marker bp-marker-ce" style="left:' + pct(ce) + '"><div class="bp-tag above">\u20B9' + fmt(ce, 0) + '</div></div>' +
      '<div class="bp-marker bp-marker-fut" style="left:' + pct(fu) + '"><div class="bp-tag above">Fut \u20B9' + fmt(fu, 0) + '</div></div>';
    ticks.innerHTML = '<span>' + fmt(lo, 0) + '</span><span>' + fmt((lo + hi) / 2, 0) + '</span><span>' + fmt(hi, 0) + '</span>';
  }

  function renderChainTable(walls) {
    var body = $('dChainBody'), meta = $('dStrikeMeta');
    if (!body || !walls || !(walls.chain || []).length) { if (body) body.innerHTML = ''; return; }
    var chain = walls.chain;
    chain.forEach(function (s) { s._totVal = Math.abs(s.ce.in_cr || 0) + Math.abs(s.ce.out_cr || 0) + Math.abs(s.pe.in_cr || 0) + Math.abs(s.pe.out_cr || 0); });
    var sorted = chain.slice().sort(function (a, b) { return b._totVal - a._totVal; });
    var keep;
    if (chainMode === 'all') { keep = sorted; }
    else {
      var n = chainMode === '15' ? 15 : 8, must = {}, added = {};
      chain.forEach(function (s) { if (s.is_atm || s.is_pe_wall || s.is_ce_wall) must[s.strike] = 1; });
      keep = [];
      sorted.forEach(function (s) { if ((keep.length < n || must[s.strike]) && !added[s.strike]) { keep.push(s); added[s.strike] = 1; } });
      keep.sort(function (a, b) { return a.strike - b.strike; });
    }
    body.innerHTML = keep.map(function (s) {
      var tags = [];
      if (s.is_atm) tags.push('ATM');
      if (s.is_pe_wall) tags.push('PE Wall');
      if (s.is_ce_wall) tags.push('CE Wall');
      return '<tr' + (s.is_atm ? ' class="atm"' : '') + '>' +
        '<td>' + wallBadge(s.ce.st) + '</td><td>' + fmtCr(s.ce.cf_cr) + '</td><td>' + fmtCr(s.ce.out_cr) + '</td><td>' + fmtCr(s.ce.in_cr) + '</td>' +
        '<td class="strike"><b>\u20B9' + fmt(s.strike, 0) + '</b>' + (s._totVal > 0 ? ' <small>(\u20B9' + fmt(s._totVal, 1) + ' Cr)</small>' : '') + (tags.length ? '<br><small>' + tags.join(' \u00B7 ') + '</small>' : '') + '</td>' +
        '<td>' + fmtCr(s.pe.in_cr) + '</td><td>' + fmtCr(s.pe.out_cr) + '</td><td>' + fmtCr(s.pe.cf_cr) + '</td><td>' + wallBadge(s.pe.st) + '</td></tr>';
    }).join('');
    if (meta) meta.textContent = keep.length + ' of ' + chain.length + ' strikes shown';
  }

  function renderDailyLog(walls, flow) {
    var body = $('dDailyBody'), logMeta = $('dDailyMeta');
    if (!body || !walls || !(walls.days || []).length) { if (body) body.innerHTML = ''; return; }
    var days = walls.days, anc = walls.anchor || {}, flowMap = {};
    if (flow && flow.rows) flow.rows.forEach(function (r) { flowMap[r.date] = r; });
    var csvLines = ['Date,DTE,Futures,vs Box,PE Wall,CE Wall,PE OTM,CE OTM,Skew,Signal,Cum Call,Cum Put,Cum Net'];
    var firstStrict = null;
    for (var i = 0; i < days.length; i++) { if (days[i].sig && days[i].sig !== 'sellers_range' && !firstStrict) firstStrict = days[i].date; }
    body.innerHTML = days.map(function (dy) {
      var fr = flowMap[dy.date] || {};
      var vsBox = '';
      if (isNum(dy.fut) && isNum(anc.box_hi) && isNum(anc.box_lo)) {
        if (dy.fut > anc.box_hi) vsBox = '+' + ((dy.fut - anc.box_hi) / anc.box_hi * 100).toFixed(1) + '% above';
        else if (dy.fut < anc.box_lo) vsBox = ((dy.fut - anc.box_lo) / anc.box_lo * 100).toFixed(1) + '% below';
        else vsBox = 'Inside';
      }
      var sigCls = !dy.sig || dy.sig === 'sellers_range' ? '' : /bullish/i.test(dy.sig) ? ' day-bull' : /bearish/i.test(dy.sig) ? ' day-bear' : ' day-watch';
      if (dy.date === firstStrict) sigCls += ' day-first';
      var skew = '';
      if (isNum(dy.ce_otm) && isNum(dy.pe_otm)) {
        if (dy.fut > (anc.box_hi || Infinity)) skew = dy.ce_otm < 0 ? 'CE writers losing' : (dy.pe_otm > 0 && dy.ce_otm > 0 ? 'P/C ' + (dy.pe_otm / dy.ce_otm).toFixed(1) : '');
        else if (dy.fut < (anc.box_lo || -Infinity)) skew = dy.pe_otm < 0 ? 'PE writers losing' : (dy.pe_otm > 0 && dy.ce_otm > 0 ? 'C/P ' + (dy.ce_otm / dy.pe_otm).toFixed(1) : '');
      }
      csvLines.push([dy.date, dy.dte, dy.fut, vsBox, dy.cur_pe_wall, dy.cur_ce_wall, dy.pe_otm, dy.ce_otm, skew, dy.sig || '', fr.ce || '', fr.pe || '', fr.net || ''].join(','));
      return '<tr class="' + sigCls.trim() + '"><td>' + ddmm(dy.date) + '</td><td>' + (dy.dte != null ? dy.dte : '') + '</td><td>\u20B9' + fmt(dy.fut, 1) + '</td><td>' + esc(vsBox) + '</td>' +
        '<td>\u20B9' + fmt(dy.cur_pe_wall, 0) + '</td><td>\u20B9' + fmt(dy.cur_ce_wall, 0) + '</td><td>' + fmtCr(dy.pe_otm) + '</td><td>' + fmtCr(dy.ce_otm) + '</td>' +
        '<td>' + esc(skew) + '</td><td>' + (dy.sig ? '<span class="pill ' + (dy.sig === 'sellers_range' ? 'info' : /bullish/i.test(dy.sig) ? 'bull' : 'bear') + '">' + esc((dy.sig || '').replace(/_/g, ' ')) + '</span>' : '') + '</td>' +
        '<td>' + fmtCr(fr.ce) + '</td><td>' + fmtCr(fr.pe) + '</td><td>' + fmtCr(fr.net) + '</td></tr>';
    }).join('');
    lastCsv = csvLines.join('\n');
    if (logMeta) logMeta.textContent = days.length + ' sessions, ' + (walls.expiry || '') + ' expiry';
  }

  function renderOptionSections(d) {
    var sec01 = $('fno-opt-flow-sec'), sec02 = $('fno-opt-levels-sec'), futDiv = $('dFutDiv');
    if (d.flow && (d.flow.rows || []).length) {
      if (sec01) sec01.style.display = '';
      renderFutStrip(d.fut);
      renderFlowKpis(d.flow);
      renderCycleStatus(d.flow);
      renderBandChart('dChartCe', d.flow.rows, 'ce', 'ce_b', { color: '#dc2626', label: 'Call Flow', width: 540, height: 215, breakDate: d.flow.break_date });
      renderBandChart('dChartPe', d.flow.rows, 'pe', 'pe_b', { color: '#16a34a', label: 'Put Flow', width: 540, height: 215, breakDate: d.flow.break_date });
      renderBandChart('dChartNet', d.flow.rows, 'net', 'net_b', { color: '#2563eb', label: 'Net (Puts \u2212 Calls)', width: 1100, height: 230, signed: true, includeZero: true, showP10: true, breakDate: d.flow.break_date });
    } else { if (sec01) sec01.style.display = 'none'; }
    if (d.walls && (d.walls.days || []).length) {
      if (sec02) sec02.style.display = '';
      renderWallsKpis(d.walls);
      renderBrokenWalls(d.walls);
      renderLadder(d.walls);
      renderChainTable(d.walls);
      renderDailyLog(d.walls, d.flow);
    } else { if (sec02) sec02.style.display = 'none'; }
    if (futDiv) futDiv.style.display = (d.flow || d.walls) ? '' : 'none';
  }

  function wireOptionSections() {
    var chainBtn = $('dChainBtn'), dailyBtn = $('dDailyBtn'), csvBtn = $('dCopyCsvBtn'), modeEl = $('dChainMode');
    if (chainBtn) chainBtn.addEventListener('click', function () {
      chainBtn.classList.add('active'); if (dailyBtn) dailyBtn.classList.remove('active');
      var cw = $('dChainWrap'), dw = $('dDailyWrap');
      if (cw) cw.style.display = ''; if (dw) dw.style.display = 'none';
    });
    if (dailyBtn) dailyBtn.addEventListener('click', function () {
      dailyBtn.classList.add('active'); if (chainBtn) chainBtn.classList.remove('active');
      var cw = $('dChainWrap'), dw = $('dDailyWrap');
      if (cw) cw.style.display = 'none'; if (dw) dw.style.display = '';
    });
    if (csvBtn) csvBtn.addEventListener('click', function () {
      if (lastCsv && navigator.clipboard) navigator.clipboard.writeText(lastCsv);
    });
    if (modeEl) modeEl.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-cm]');
      if (!btn) return;
      chainMode = btn.getAttribute('data-cm');
      [].forEach.call(modeEl.querySelectorAll('.fpill'), function (b) { b.classList.toggle('active', b === btn); });
      if (DD.data && DD.data.walls) renderChainTable(DD.data.walls);
    });
  }

  function renderStock(d) {
    DD.data = d;
    renderHero(d);
    try { renderOptionSections(d); } catch (e) { /* sections 01+02 fail-soft */ }
    try { renderCharts(d.chart); } catch (e) { dropCharts(); $('fno-lg-px').textContent = 'Charts could not load.'; }
    var latest = renderMonthly(d.monthly);
    if (latest) { renderDaily(latest); } else { ddHead('fno-day-h', DCOLS); $('fno-day-b').innerHTML = ''; }
    $('fno-dd').hidden = false;
    switchTab('levels');
  }
  function loadStock(sym) {
    if (DD.cache[sym]) { return Promise.resolve(DD.cache[sym]); }
    return fetch(UP + 'data/fno/' + encodeURIComponent(sym) + '.json').then(function (r) {
      if (!r.ok) { throw new Error('HTTP ' + r.status); }
      return r.json();
    }).then(function (d) { DD.cache[sym] = d; return d; });
  }
  function showStock(sym, scroll) {
    var my = ++DD.req;
    DD.sym = sym;
    if (history.replaceState) {
      history.replaceState(null, '', location.pathname + '?sym=' + encodeURIComponent(sym) + location.hash);
    }
    return loadStock(sym).then(function (d) {
      if (my !== DD.req) { return; }
      renderStock(d);
      if (scroll) { $('fno-dd').scrollIntoView({ behavior: smooth(), block: 'start' }); }
    }).catch(function () {
      if (my !== DD.req) { return; }
      DD.data = null;
      dropCharts();
      $('fno-dd-sym').textContent = sym;
      $('fno-dd-note').textContent = 'History for ' + sym + ' could not load. Please try again.';
      $('fno-dd').hidden = false;
      switchTab('levels');
    });
  }
  function smooth() {
    return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }

  function initPicker(syms, rowOf) {
    var inp = $('fno-dd-q'), list = $('fno-dd-list'), hits = [], active = -1;
    function close() { list.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); active = -1; }
    function mark(sym, q) {
      var i = q ? sym.indexOf(q) : -1;
      return i < 0 ? esc(sym) : esc(sym.slice(0, i)) + '<mark>' + esc(sym.slice(i, i + q.length)) + '</mark>' + esc(sym.slice(i + q.length));
    }
    function paint() {
      [].forEach.call(list.children, function (li, i) {
        li.setAttribute('aria-selected', i === active ? 'true' : 'false');
        if (i === active) { inp.setAttribute('aria-activedescendant', li.id); li.scrollIntoView({ block: 'nearest' }); }
      });
    }
    function open() {
      var q = inp.value.trim().toUpperCase();
      var starts = [], has = [];
      syms.forEach(function (s) { var i = s.indexOf(q); if (!q || i === 0) { starts.push(s); } else if (i > 0) { has.push(s); } });
      hits = starts.concat(has);
      list.innerHTML = hits.length ? hits.map(function (s, i) {
        var r = rowOf[s] || {};
        return '<li role="option" id="fno-opt-' + i + '" data-pick="' + esc(s) + '"><span>' + mark(s, q) + '</span>' +
          (r.oi_regime ? '<span class="pill ' + (r.oi_regime === 'UPTREND OI' ? 'bull' : 'bear') + '">' + esc(r.oi_regime) + '</span>' : '') + '</li>';
      }).join('') : '<li class="fno-pick-none" role="option" aria-disabled="true">No F&amp;O stock matches "' + esc(inp.value.trim()) + '"</li>';
      active = hits.length && q ? 0 : -1;
      list.hidden = false;
      inp.setAttribute('aria-expanded', 'true');
      paint();
    }
    function choose(sym) {
      if (!sym) { return; }
      inp.value = '';
      close();
      inp.blur();
      showStock(sym, false);
    }
    inp.addEventListener('input', open);
    inp.addEventListener('focus', open);
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (list.hidden) { open(); }
        if (!hits.length) { return; }
        active = e.key === 'ArrowDown' ? Math.min(active + 1, hits.length - 1) : Math.max(active - 1, 0);
        paint();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        var q = inp.value.trim().toUpperCase();
        choose(active >= 0 ? hits[active] : (syms.indexOf(q) >= 0 ? q : hits[0]));
      } else if (e.key === 'Escape') {
        inp.value = '';
        close();
      }
    });
    list.addEventListener('mousedown', function (e) {
      var li = e.target.closest('li[data-pick]');
      e.preventDefault();
      if (li) { choose(li.getAttribute('data-pick')); }
    });
    inp.addEventListener('blur', function () { setTimeout(close, 120); });
  }

  function initDeepDive(rows) {
    var syms = rows.map(function (r) { return r.symbol; }).filter(Boolean).sort();
    if (!syms.length) { return; }
    var rowOf = {};
    rows.forEach(function (r) { rowOf[r.symbol] = r; });
    initPicker(syms, rowOf);
    $('fno-back').addEventListener('click', function () { switchTab('desk'); });
    $('fno-mon-b').addEventListener('click', function (e) {
      var tr = e.target.closest('tr[data-exp]');
      if (tr) { renderDaily(tr.getAttribute('data-exp')); }
    });
    $('fno-exp').addEventListener('change', function () { renderDaily(this.value); });
    wireOptionSections();
    window.__FNO_SELECT__ = function (sym) { showStock(sym, true); };
    var want = (/[?&]sym=([^&#]+)/.exec(location.search) || [])[1];
    want = want ? decodeURIComponent(want).toUpperCase() : null;
    if (want && syms.indexOf(want) >= 0) {
      showStock(want, true);
    }
  }
  document.addEventListener('fno:rows', function (e) { initDeepDive(e.detail || []); });

  /* ═══════════════════ SHARED: symbol clicks ═══════════════════ */
  function select(sym, ev) {
    if (ev && (ev.ctrlKey || ev.metaKey || ev.shiftKey)) { return; }
    if (typeof window.__FNO_SELECT__ === 'function') {
      if (ev) { ev.preventDefault(); }
      window.__FNO_SELECT__(sym);
      return;
    }
    if (ev && ev.target && ev.target.closest && ev.target.closest('a')) { return; }
    location.search = '?sym=' + encodeURIComponent(sym);
  }
  function wireClicks() {
    document.querySelector('.fno-page').addEventListener('click', function (e) {
      var t = e.target.closest('[data-sym]');
      if (!t || e.target.closest('thead')) { return; }
      select(t.getAttribute('data-sym'), e);
    });
  }

  /* ═══════════════════ BOOT ═══════════════════ */
  function failed(msg) {
    var e = $('fno-scan-b');
    if (e) { e.innerHTML = '<tr><td>' + esc(msg) + '</td></tr>'; }
  }

  wireTabBar();
  wireTab3();
  wireClicks();
  wireMoreBtns();
  fetch(UP + 'data/screens_fno.json').then(function (r) {
    if (!r.ok) { throw new Error('HTTP ' + r.status); }
    return r.json();
  }).then(function (d) {
    if (!d) { failed('F&O data is not available for this session.'); return; }
    if (d.fut_scan || d.opt_scan) { renderDesk(d); }
    if ((d.rows || []).length) { renderAllTab(d); }
    if (!(d.rows || []).length && !d.fut_scan) { failed('F&O data is not available for this session.'); }
  }).catch(function () { failed('F&O data could not load. Please try again.'); });
}());

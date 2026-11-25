/* ============================================================
   记 · 知识卡片复习器
   SM-2 间隔重复 / 本地存储 / 复习会话 / 卡片管理 / 统计
   无依赖，纯原生
   ============================================================ */
(function () {
  'use strict';

  /* ==================== 常量 ==================== */
  var KEY_CARDS = 'ji.cards.v1';
  var KEY_LOG = 'ji.log.v1';
  var KEY_THEME = 'ji.theme';
  var MAX_INTERVAL = 365;

  /* ==================== 基础工具 ==================== */
  function $(id) { return document.getElementById(id); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return ymd(new Date()); }
  function parseDate(s) {
    var p = String(s).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  function addDays(s, n) {
    var d = parseDate(s);
    d.setDate(d.getDate() + n);
    return ymd(d);
  }
  function diffDays(from, to) {
    return Math.round((parseDate(to) - parseDate(from)) / 86400000);
  }
  function uid() {
    return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }

  /* ==================== 存储 ==================== */
  var cards = [];
  var log = {};
  var storageOK = true;

  function load() {
    try {
      var raw = localStorage.getItem(KEY_CARDS);
      cards = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(cards)) cards = [];

      var rawLog = localStorage.getItem(KEY_LOG);
      log = rawLog ? JSON.parse(rawLog) : {};
      if (!log || typeof log !== 'object') log = {};
    } catch (e) {
      storageOK = false;
      cards = [];
      log = {};
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY_CARDS, JSON.stringify(cards));
      localStorage.setItem(KEY_LOG, JSON.stringify(log));
    } catch (e) {
      storageOK = false;
      toast('浏览器存储不可用，本次修改无法保存');
    }
  }

  /* ==================== 示例数据 ==================== */
  function seedCards() {
    var t = today();
    var samples = [
      ['TCP 为什么需要三次握手？', '为了确认双方的收发能力都正常，并同步各自的初始序列号。两次握手无法确认客户端的接收能力，也无法处理历史连接请求。', '计算机网络'],
      ['进程和线程的区别？', '进程是资源分配的基本单位，有独立地址空间；线程是调度的基本单位，同一进程内的线程共享地址空间，切换开销更小。', '操作系统'],
      ['HTTP 和 HTTPS 的区别？', 'HTTPS 在 HTTP 之下加了 TLS 层，提供加密、完整性校验和身份认证，默认端口从 80 变成 443。', '计算机网络'],
      ['什么是闭包？', '函数与其词法环境的组合。内部函数引用了外部函数的变量，即使外部函数已返回，这些变量依然被保留。', 'JavaScript'],
      ['关系型数据库的 ACID 指什么？', '原子性（Atomicity）、一致性（Consistency）、隔离性（Isolation）、持久性（Durability）。', '数据库'],
      ['哈希表如何解决冲突？', '常见有链地址法（同一桶挂链表或红黑树）和开放定址法（线性探测、二次探测、双重散列）。', '数据结构'],
      ['时间复杂度 O(log n) 的常见例子？', '二分查找、平衡二叉搜索树的查找/插入/删除、堆的调整操作。', '数据结构'],
      ['SM-2 算法靠哪两个量决定复习间隔？', '难度因子 EF（初始 2.5，范围 1.3–2.5）和连续答对次数 n。间隔按 1 天、6 天、之后乘以 EF 递增。', '学习方法'],
      ['什么是事件循环（Event Loop）？', 'JS 单线程运行时用任务队列调度异步回调：执行栈清空后，先清微任务队列，再取一个宏任务，循环往复。', 'JavaScript'],
      ['贝叶斯公式是什么？', 'P(A|B) = P(B|A)·P(A) / P(B)。用先验概率和新证据的似然，得到后验概率。', '概率论']
    ];

    cards = samples.map(function (s, i) {
      return {
        id: uid() + i,
        front: s[0],
        back: s[1],
        tag: s[2],
        created: Date.now() - i * 1000,
        reps: 0,
        interval: 0,
        ef: 2.5,
        due: t,
        reviews: 0,
        last: null
      };
    });
    save();
  }

  /* ==================== SM-2 算法 ==================== */
  // q: 1 忘记 / 3 模糊 / 4 记得 / 5 很熟
  function schedule(card, q) {
    var ef = Number(card.ef) || 2.5;
    var reps = Number(card.reps) || 0;
    var interval = Number(card.interval) || 0;

    if (q < 3) {
      // 没想起来：重新开始，明天再来
      reps = 0;
      interval = 1;
    } else {
      reps += 1;
      if (reps === 1) interval = 1;
      else if (reps === 2) interval = 6;
      else interval = Math.round(interval * ef);
    }

    interval = clamp(interval, 1, MAX_INTERVAL);

    // 更新难度因子
    ef = ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
    ef = clamp(Math.round(ef * 100) / 100, 1.3, 2.8);

    card.reps = reps;
    card.interval = interval;
    card.ef = ef;
    card.due = addDays(today(), interval);
    card.reviews = (Number(card.reviews) || 0) + 1;
    card.last = Date.now();
    return card;
  }

  // 只预测间隔，不改动卡片
  function predict(card, q) {
    var ef = Number(card.ef) || 2.5;
    var reps = Number(card.reps) || 0;
    var interval = Number(card.interval) || 0;

    if (q < 3) return 1;
    reps += 1;
    if (reps === 1) return 1;
    if (reps === 2) return 6;
    return clamp(Math.round(interval * ef), 1, MAX_INTERVAL);
  }

  /* ==================== 派生数据 ==================== */
  function isDue(card) { return card.due <= today(); }
  function dueCards() {
    return cards.filter(isDue).sort(function (a, b) {
      if (a.due === b.due) return 0;
      return a.due < b.due ? -1 : 1;
    });
  }
  function isNew(card) { return (Number(card.reviews) || 0) === 0; }
  function masteryOf(card) {
    if (isNew(card)) return 'new';
    var iv = Number(card.interval) || 0;
    if (iv <= 1) return 'learning';
    if (iv <= 21) return 'familiar';
    return 'known';
  }

  function streakDays() {
    var n = 0;
    var d = new Date();
    if (!log[ymd(d)]) d.setDate(d.getDate() - 1); // 今天还没复习，从昨天开始算
    while (log[ymd(d)]) {
      n += 1;
      d.setDate(d.getDate() - 1);
      if (n > 3650) break;
    }
    return n;
  }

  /* ==================== 提示条 ==================== */
  var toastEl = $('toast');
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-show'); }, 2200);
  }

  /* ==================== 主题 ==================== */
  var themeBtn = $('themeBtn');
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
  }
  (function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(KEY_THEME); } catch (e) {}
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(saved || (prefersDark ? 'dark' : 'light'));
  })();

  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem(KEY_THEME, next); } catch (e) {}
    });
  }

  /* ==================== 视图切换 ==================== */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));
  var views = {
    review: $('view-review'),
    library: $('view-library'),
    stats: $('view-stats')
  };

  function switchView(name) {
    Object.keys(views).forEach(function (k) {
      if (views[k]) views[k].classList.toggle('is-active', k === name);
    });
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-view') === name;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (name === 'review') renderHome();
    if (name === 'library') renderLibrary();
    if (name === 'stats') renderStats();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  tabs.forEach(function (t) {
    t.addEventListener('click', function () { switchView(t.getAttribute('data-view')); });
  });

  Array.prototype.forEach.call(document.querySelectorAll('[data-goto]'), function (btn) {
    btn.addEventListener('click', function () {
      switchView(btn.getAttribute('data-goto'));
    });
  });

  /* ==================== 首页 ==================== */
  function renderHome() {
    var due = dueCards();
    var dueEl = $('dueCount');
    if (dueEl) dueEl.textContent = String(due.length);

    var startBtn = $('startBtn');
    if (startBtn) startBtn.disabled = due.length === 0;

    var hint = $('dueHint');
    if (hint) {
      if (cards.length === 0) {
        hint.textContent = '还没有卡片。添加第一张，或者用「批量导入」把笔记搬进来。';
      } else if (due.length === 0) {
        var next = cards.slice().sort(function (a, b) { return a.due < b.due ? -1 : 1; })[0];
        var d = next ? diffDays(today(), next.due) : 0;
        hint.textContent = d <= 0
          ? '今天没有到期的卡片了，休息一下。'
          : '今天没有到期的卡片了。最早的一张 ' + d + ' 天后（' + next.due + '）到期。';
      } else {
        var overdue = due.filter(function (c) { return c.due < today(); }).length;
        hint.textContent = overdue > 0
          ? '其中 ' + overdue + ' 张是之前落下的，建议今天一起清掉。'
          : '按计划来，' + due.length + ' 张大概需要 ' + Math.max(1, Math.round(due.length * 0.4)) + ' 分钟。';
      }
    }

    var totalEl = $('statTotal');
    if (totalEl) totalEl.textContent = String(cards.length);
    var todayEl = $('statToday');
    if (todayEl) todayEl.textContent = String(log[today()] || 0);
    var streakEl = $('statStreak');
    if (streakEl) streakEl.textContent = String(streakDays());

    renderMastery();
    renderHeatmap();
    renderRecent();
  }

  function renderMastery() {
    var groups = { new: 0, learning: 0, familiar: 0, known: 0 };
    cards.forEach(function (c) { groups[masteryOf(c)] += 1; });

    var bar = $('masteryBar');
    if (bar) {
      bar.innerHTML = '';
      var total = cards.length || 1;
      var colors = { new: 'var(--line-2)', learning: 'var(--warn)', familiar: 'var(--good)', known: 'var(--easy)' };
      ['new', 'learning', 'familiar', 'known'].forEach(function (k) {
        if (!groups[k]) return;
        var seg = document.createElement('span');
        seg.style.width = (groups[k] / total * 100) + '%';
        seg.style.background = colors[k];
        seg.title = k + '：' + groups[k];
        bar.appendChild(seg);
      });
      if (!cards.length) {
        bar.style.background = 'var(--line)';
      } else {
        bar.style.background = '';
      }
    }

    var legend = $('masteryLegend');
    if (legend) {
      var items = legend.querySelectorAll('b');
      var order = ['new', 'learning', 'familiar', 'known'];
      order.forEach(function (k, i) {
        if (items[i]) items[i].textContent = String(groups[k]);
      });
    }
  }

  /* ==================== 热力图 ==================== */
  function renderHeatmap() {
    var el = $('heatmap');
    if (!el) return;
    el.innerHTML = '';

    var now = new Date();
    var dow = now.getDay();
    var WEEKS = 26;
    var start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    start.setDate(start.getDate() - ((WEEKS - 1) * 7 + dow));

    var todayStr = today();
    var maxCount = 0;
    var cells = [];

    for (var i = 0; i < WEEKS * 7; i++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      var key = ymd(d);
      var future = key > todayStr;
      var count = future ? 0 : (log[key] || 0);
      if (count > maxCount) maxCount = count;
      cells.push({ date: d, key: key, count: count, future: future });
    }

    var levels = function (c) {
      if (!c) return '';
      if (c <= 2) return 'lv1';
      if (c <= 5) return 'lv2';
      if (c <= 9) return 'lv3';
      return 'lv4';
    };

    for (var w = 0; w < WEEKS; w++) {
      var col = document.createElement('div');
      col.className = 'heatmap__col';
      for (var r = 0; r < 7; r++) {
        var cell = cells[w * 7 + r];
        var sq = document.createElement('i');
        if (cell.future) {
          sq.className = 'heat is-blank';
        } else {
          sq.className = 'heat ' + levels(cell.count) + (cell.key === todayStr ? ' is-today' : '');
          sq.title = (cell.date.getMonth() + 1) + '月' + cell.date.getDate() + '日 · ';
          sq.title += cell.count ? '复习 ' + cell.count + ' 张' : '没有复习';
        }
        col.appendChild(sq);
      }
      el.appendChild(col);
    }

    var axis = $('heatAxis');
    if (axis) {
      axis.textContent = (start.getMonth() + 1) + '月' + start.getDate() + '日 — 今天' +
        (maxCount ? '，单日最多 ' + maxCount + ' 张' : '');
    }
  }

  /* ==================== 最近添加 ==================== */
  function relTime(ts) {
    if (!ts) return '';
    var diff = Math.floor((Date.now() - ts) / 86400000);
    if (diff <= 0) return '今天';
    if (diff === 1) return '昨天';
    if (diff < 30) return diff + ' 天前';
    var d = new Date(ts);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  function renderRecent() {
    var el = $('recentList');
    if (!el) return;
    el.innerHTML = '';

    var latest = cards.slice().sort(function (a, b) {
      return (b.created || 0) - (a.created || 0);
    }).slice(0, 3);

    if (!latest.length) {
      var li = document.createElement('li');
      li.className = 'recent__empty';
      li.textContent = '还没有卡片。点右上角「添加卡片」开始。';
      el.appendChild(li);
      return;
    }

    latest.forEach(function (card) {
      var li = document.createElement('li');
      li.className = 'recent__item';

      var front = document.createElement('span');
      front.className = 'recent__front';
      front.textContent = card.front;

      li.appendChild(front);

      if (card.tag) {
        var tag = document.createElement('span');
        tag.className = 'recent__tag';
        tag.textContent = card.tag;
        li.appendChild(tag);
      }

      var when = document.createElement('span');
      when.className = 'recent__when';
      when.textContent = relTime(card.created);
      li.appendChild(when);

      li.addEventListener('click', function () { openEditor(card.id); });
      el.appendChild(li);
    });
  }

  /* ==================== 卡片库 ==================== */
  var searchInput = $('searchInput');
  var tagFilter = $('tagFilter');

  function allTags() {
    var set = {};
    cards.forEach(function (c) { if (c.tag) set[c.tag] = 1; });
    return Object.keys(set).sort();
  }

  function refreshTagOptions() {
    if (!tagFilter) return;
    var cur = tagFilter.value;
    var tags = allTags();
    tagFilter.innerHTML = '<option value="">全部标签</option>';
    tags.forEach(function (t) {
      var o = document.createElement('option');
      o.value = t;
      o.textContent = t;
      tagFilter.appendChild(o);
    });
    tagFilter.value = tags.indexOf(cur) > -1 ? cur : '';

    var dl = $('tagOptions');
    if (dl) {
      dl.innerHTML = '';
      tags.forEach(function (t) {
        var o = document.createElement('option');
        o.value = t;
        dl.appendChild(o);
      });
    }
  }

  function renderLibrary() {
    refreshTagOptions();

    var kw = (searchInput ? searchInput.value : '').trim().toLowerCase();
    var tag = tagFilter ? tagFilter.value : '';

    var list = cards.filter(function (c) {
      if (tag && c.tag !== tag) return false;
      if (!kw) return true;
      return (c.front + ' ' + c.back + ' ' + (c.tag || '')).toLowerCase().indexOf(kw) > -1;
    }).sort(function (a, b) {
      if (a.due === b.due) return (b.created || 0) - (a.created || 0);
      return a.due < b.due ? -1 : 1;
    });

    var wrap = $('cardList');
    var empty = $('libEmpty');
    if (!wrap) return;

    wrap.innerHTML = '';

    if (!list.length) {
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;

    list.forEach(function (card) {
      wrap.appendChild(buildRow(card));
    });
  }

  function buildRow(card) {
    var row = document.createElement('div');
    row.className = 'cardrow';
    row.setAttribute('tabindex', '0');
    row.setAttribute('role', 'button');

    var left = document.createElement('div');

    var front = document.createElement('div');
    front.className = 'cardrow__front';
    front.textContent = card.front;

    var back = document.createElement('div');
    back.className = 'cardrow__back';
    back.textContent = card.back;

    left.appendChild(front);
    left.appendChild(back);

    var meta = document.createElement('div');
    meta.className = 'cardrow__meta';

    if (card.tag) {
      var pill = document.createElement('span');
      pill.className = 'pill';
      pill.textContent = card.tag;
      meta.appendChild(pill);
    }

    var d = diffDays(today(), card.due);
    var duePill = document.createElement('span');
    if (d < 0) {
      duePill.className = 'pill pill--due';
      duePill.textContent = '逾期 ' + (-d) + ' 天';
    } else if (d === 0) {
      duePill.className = 'pill pill--due';
      duePill.textContent = '今天';
    } else {
      duePill.className = 'pill--ok due-date';
      duePill.textContent = d + ' 天后';
    }
    meta.appendChild(duePill);

    row.appendChild(left);
    row.appendChild(meta);

    function openIt() { openEditor(card.id); }
    row.addEventListener('click', openIt);
    row.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openIt(); }
    });

    return row;
  }

  if (searchInput) searchInput.addEventListener('input', renderLibrary);
  if (tagFilter) tagFilter.addEventListener('change', renderLibrary);

  /* ==================== 统计 ==================== */
  function renderStats() {
    var totalEl = $('kpiTotal');
    if (totalEl) totalEl.textContent = String(cards.length);

    var known = cards.filter(function (c) {
      return (Number(c.interval) || 0) > 21;
    }).length;
    var knownEl = $('kpiKnown');
    if (knownEl) knownEl.textContent = String(known);

    var easeEl = $('kpiEase');
    if (easeEl) {
      if (!cards.length) easeEl.textContent = '—';
      else {
        var sum = cards.reduce(function (s, c) { return s + (Number(c.ef) || 2.5); }, 0);
        easeEl.textContent = (sum / cards.length).toFixed(2);
      }
    }

    renderFutureChart();
    renderHistoryChart();
  }

  function renderFutureChart() {
    var el = $('futureChart');
    if (!el) return;
    el.innerHTML = '';

    var days = [];
    for (var i = 0; i < 7; i++) {
      var d = addDays(today(), i);
      var count = cards.filter(function (c) {
        // 逾期的算在今天
        if (i === 0) return c.due <= d;
        return c.due === d;
      }).length;
      days.push({ date: d, count: count, label: i === 0 ? '今天' : parseDate(d).getMonth() + 1 + '/' + parseDate(d).getDate() });
    }

    var max = Math.max.apply(null, days.map(function (x) { return x.count; }).concat([1]));

    days.forEach(function (day, idx) {
      var col = document.createElement('div');
      col.className = 'col' + (day.count ? '' : ' col--empty') + (idx === 0 ? ' col--today' : '');

      var val = document.createElement('span');
      val.className = 'col__val';
      val.textContent = String(day.count);

      var bar = document.createElement('div');
      bar.className = 'col__bar';
      bar.style.height = day.count ? Math.max(6, (day.count / max) * 118) + 'px' : '3px';

      var lb = document.createElement('span');
      lb.className = 'col__label';
      lb.textContent = day.label;

      col.appendChild(val);
      col.appendChild(bar);
      col.appendChild(lb);
      el.appendChild(col);
    });
  }

  function renderHistoryChart() {
    var el = $('historyChart');
    if (!el) return;
    el.innerHTML = '';

    var days = [];
    for (var i = 6; i >= 0; i--) {
      var d = addDays(today(), -i);
      days.push({ date: d, count: log[d] || 0 });
    }

    var max = Math.max.apply(null, days.map(function (x) { return x.count; }).concat([1]));

    days.forEach(function (day, idx) {
      var col = document.createElement('div');
      col.className = 'col' + (day.count ? '' : ' col--empty') + (idx === 6 ? ' col--today' : '');

      var val = document.createElement('span');
      val.className = 'col__val';
      val.textContent = String(day.count);

      var bar = document.createElement('div');
      bar.className = 'col__bar';
      bar.style.height = day.count ? Math.max(6, (day.count / max) * 118) + 'px' : '3px';

      var lb = document.createElement('span');
      lb.className = 'col__label';
      lb.textContent = parseDate(day.date).getMonth() + 1 + '/' + parseDate(day.date).getDate();

      col.appendChild(val);
      col.appendChild(bar);
      col.appendChild(lb);
      el.appendChild(col);
    });
  }

  /* ==================== 复习会话 ==================== */
  var sessionEl = $('session');
  var flipEl = $('flipCard');
  var frontText = $('frontText');
  var backText = $('backText');
  var faceTag = $('faceTag');
  var rateBar = $('rateBar');
  var sessionBar = $('sessionBar');
  var sessionIdxEl = $('sessionIdx');
  var sessionTotalEl = $('sessionTotal');
  var donePanel = $('sessionDone');
  var doneSub = $('doneSub');

  var sess = null;

  function startSession() {
    var queue = dueCards();
    if (!queue.length) {
      toast('今天没有待复习的卡片');
      return;
    }
    // 单轮最多 40 张，避免一次太久
    queue = queue.slice(0, 40);

    sess = { queue: queue, idx: 0, flipped: false, stats: { again: 0, hard: 0, good: 0, easy: 0 } };

    if (sessionEl) sessionEl.hidden = false;
    if (donePanel) donePanel.hidden = true;
    if (rateBar) rateBar.classList.remove('is-ready');
    document.body.style.overflow = 'hidden';

    if (sessionTotalEl) sessionTotalEl.textContent = String(queue.length);
    showCard();
  }

  function showCard() {
    if (!sess) return;
    if (sess.idx >= sess.queue.length) {
      finishSession();
      return;
    }

    var card = sess.queue[sess.idx];
    sess.flipped = false;
    if (flipEl) flipEl.classList.remove('is-flipped');
    if (rateBar) rateBar.classList.remove('is-ready');

    if (frontText) frontText.textContent = card.front;
    if (backText) backText.textContent = card.back;
    if (faceTag) faceTag.textContent = card.tag || '卡片';

    if (sessionIdxEl) sessionIdxEl.textContent = String(sess.idx + 1);
    if (sessionTotalEl) sessionTotalEl.textContent = String(sess.queue.length);
    if (sessionBar) {
      sessionBar.style.width = (sess.idx / sess.queue.length * 100) + '%';
    }

    // 在评分按钮上预演下次间隔
    var btns = document.querySelectorAll('.rate');
    Array.prototype.forEach.call(btns, function (btn) {
      var q = Number(btn.getAttribute('data-q'));
      var next = predict(card, q);
      var label = btn.querySelector('.rate__next');
      if (label) label.textContent = next === 1 ? '明天' : next + ' 天后';
    });
  }

  function flipCard() {
    if (!sess || sess.idx >= sess.queue.length) return;
    sess.flipped = !sess.flipped;
    if (flipEl) flipEl.classList.toggle('is-flipped', sess.flipped);
    if (rateBar) rateBar.classList.toggle('is-ready', sess.flipped);
  }

  function rate(q) {
    if (!sess || !sess.flipped || sess.idx >= sess.queue.length) return;

    var card = sess.queue[sess.idx];
    // 确保会话里的对象就是 cards 里的对象
    var real = cards.filter(function (c) { return c.id === card.id; })[0] || card;

    schedule(real, q);

    if (q === 1) sess.stats.again += 1;
    else if (q === 3) sess.stats.hard += 1;
    else if (q === 4) sess.stats.good += 1;
    else if (q === 5) sess.stats.easy += 1;

    var t = today();
    log[t] = (log[t] || 0) + 1;
    save();

    sess.idx += 1;
    showCard();
  }

  function finishSession() {
    if (sessionBar) sessionBar.style.width = '100%';
    if (rateBar) rateBar.classList.remove('is-ready');
    if (donePanel) donePanel.hidden = false;

    var s = sess ? sess.stats : { again: 0, hard: 0, good: 0, easy: 0 };
    var done = (s.again + s.hard + s.good + s.easy);
    var nextDue = dueCards().length;

    if (doneSub) {
      var parts = [];
      parts.push('这一轮复习了 ' + done + ' 张：记得 ' + (s.good + s.easy) + ' 张，模糊 ' + s.hard + ' 张，忘记 ' + s.again + ' 张。');
      parts.push(nextDue > 0 ? '还有 ' + nextDue + ' 张没处理，可以再来一轮。' : '今天的卡片清完了。');
      doneSub.textContent = parts.join('');
    }
  }

  function closeSession() {
    if (sessionEl) sessionEl.hidden = true;
    document.body.style.overflow = '';
    sess = null;
    renderHome();
  }

  function quitSession() {
    var s = sess && sess.stats ? sess.stats : null;
    var done = s ? (s.again + s.hard + s.good + s.easy) : 0;
    closeSession();
    if (done > 0) toast('已退出，本次复习的 ' + done + ' 张已记录');
  }

  if (flipEl) flipEl.addEventListener('click', flipCard);

  Array.prototype.forEach.call(document.querySelectorAll('.rate'), function (btn) {
    btn.addEventListener('click', function () { rate(Number(btn.getAttribute('data-q'))); });
  });

  var startBtn = $('startBtn');
  if (startBtn) startBtn.addEventListener('click', startSession);

  var quitBtn = $('quitBtn');
  if (quitBtn) quitBtn.addEventListener('click', quitSession);

  var doneBack = $('doneBack');
  if (doneBack) doneBack.addEventListener('click', closeSession);

  /* ==================== 弹窗：添加 / 编辑 ==================== */
  var modal = $('modal');
  var modalTitle = $('modalTitle');
  var frontInput = $('frontInput');
  var backInput = $('backInput');
  var tagInput = $('tagInput');
  var deleteBtn = $('deleteBtn');
  var editingId = null;

  function openEditor(id) {
    editingId = id || null;
    var card = id ? cards.filter(function (c) { return c.id === id; })[0] : null;

    if (modalTitle) modalTitle.textContent = card ? '编辑卡片' : '添加卡片';
    if (frontInput) frontInput.value = card ? card.front : '';
    if (backInput) backInput.value = card ? card.back : '';
    if (tagInput) tagInput.value = card ? (card.tag || '') : '';
    if (deleteBtn) deleteBtn.hidden = !card;

    if (modal) modal.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { if (frontInput) frontInput.focus(); }, 40);
  }

  function closeModal() {
    if (modal) modal.hidden = true;
    document.body.style.overflow = '';
    editingId = null;
  }

  function saveCard() {
    var front = frontInput ? frontInput.value.trim() : '';
    var back = backInput ? backInput.value.trim() : '';
    var tag = tagInput ? tagInput.value.trim() : '';

    if (!front) {
      toast('正面不能为空');
      if (frontInput) frontInput.focus();
      return;
    }
    if (!back) {
      toast('背面不能为空');
      if (backInput) backInput.focus();
      return;
    }

    if (editingId) {
      var card = cards.filter(function (c) { return c.id === editingId; })[0];
      if (card) {
        card.front = front;
        card.back = back;
        card.tag = tag;
      }
      toast('卡片已更新');
    } else {
      cards.push({
        id: uid(),
        front: front,
        back: back,
        tag: tag,
        created: Date.now(),
        reps: 0,
        interval: 0,
        ef: 2.5,
        due: today(),
        reviews: 0,
        last: null
      });
      toast('卡片已添加，今天就能复习');
    }

    save();
    closeModal();
    renderHome();
    if (views.library && views.library.classList.contains('is-active')) renderLibrary();
    if (views.stats && views.stats.classList.contains('is-active')) renderStats();
  }

  function deleteCard() {
    if (!editingId) return;
    cards = cards.filter(function (c) { return c.id !== editingId; });
    save();
    closeModal();
    toast('卡片已删除');
    renderHome();
    renderLibrary();
    renderStats();
  }

  var addBtn = $('addBtn');
  if (addBtn) addBtn.addEventListener('click', function () { openEditor(null); });
  var addBtn2 = $('addBtn2');
  if (addBtn2) addBtn2.addEventListener('click', function () { openEditor(null); });

  var closeBtn = $('closeModal');
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  var saveBtn = $('saveBtn');
  if (saveBtn) saveBtn.addEventListener('click', saveCard);
  if (deleteBtn) deleteBtn.addEventListener('click', deleteCard);

  /* ==================== 弹窗：批量导入 ==================== */
  var importModal = $('importModal');
  var importInput = $('importInput');

  function openImport() {
    if (importModal) importModal.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { if (importInput) importInput.focus(); }, 40);
  }
  function closeImport() {
    if (importModal) importModal.hidden = true;
    document.body.style.overflow = '';
  }

  var importBtn = $('importBtn');
  if (importBtn) importBtn.addEventListener('click', openImport);

  var importConfirm = $('importConfirm');
  if (importConfirm) {
    importConfirm.addEventListener('click', function () {
      var text = importInput ? importInput.value : '';
      var lines = text.split(/\r?\n/);
      var added = 0;

      lines.forEach(function (line) {
        line = line.trim();
        if (!line) return;
        var parts = line.split('|').map(function (s) { return s.trim(); });
        if (parts.length < 2 || !parts[0] || !parts[1]) return;

        cards.push({
          id: uid() + added,
          front: parts[0],
          back: parts[1],
          tag: parts[2] || '',
          created: Date.now() + added,
          reps: 0,
          interval: 0,
          ef: 2.5,
          due: today(),
          reviews: 0,
          last: null
        });
        added += 1;
      });

      if (added) {
        save();
        closeImport();
        if (importInput) importInput.value = '';
        toast('导入了 ' + added + ' 张卡片');
        renderHome();
        renderLibrary();
      } else {
        toast('没有识别到有效行，检查一下分隔符 |');
      }
    });
  }

  /* ==================== 导出 ==================== */
  var exportBtn = $('exportBtn');
  if (exportBtn) {
    exportBtn.addEventListener('click', function () {
      if (!cards.length) { toast('没有卡片可导出'); return; }
      var data = JSON.stringify({ version: 1, exported: new Date().toISOString(), cards: cards }, null, 2);
      var blob = new Blob([data], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'knowledge-cards-' + today() + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast('已导出 ' + cards.length + ' 张卡片');
    });
  }

  /* ==================== 键盘 ==================== */
  document.addEventListener('keydown', function (e) {
    var tag = (document.activeElement && document.activeElement.tagName) || '';
    var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    // 弹窗内：Esc 关闭，⌘/Ctrl + Enter 保存
    if (modal && !modal.hidden) {
      if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); saveCard(); }
      return;
    }
    if (importModal && !importModal.hidden) {
      if (e.key === 'Escape') { e.preventDefault(); closeImport(); }
      return;
    }

    // 复习中
    if (sess) {
      if (e.key === 'Escape') { e.preventDefault(); quitSession(); return; }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        flipCard();
        return;
      }
      if (['1', '2', '3', '4'].indexOf(e.key) > -1) {
        e.preventDefault();
        var map = { '1': 1, '2': 3, '3': 4, '4': 5 };
        rate(map[e.key]);
        return;
      }
      return;
    }

    if (typing) return;

    if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      openEditor(null);
    }
  });

  /* 点击遮罩关闭 */
  Array.prototype.forEach.call(document.querySelectorAll('[data-close]'), function (el) {
    el.addEventListener('click', function () {
      var m = el.closest('.modal');
      if (!m) return;
      if (m.id === 'importModal') closeImport();
      else closeModal();
    });
  });

  /* ==================== 启动 ==================== */
  load();
  if (!cards.length && storageOK) {
    seedCards();
  }
  refreshTagOptions();
  renderHome();

  // 支持用 URL 直接进入某个视图： #library / #stats / #session
  (function routeFromHash() {
    var h = (window.location.hash || '').replace('#', '');
    if (h === 'library') switchView('library');
    else if (h === 'stats') switchView('stats');
    else if (h === 'session' || h === 'session-flip') {
      startSession();
      if (h === 'session-flip') setTimeout(flipCard, 600);
    }
  })();

  if (!storageOK) {
    toast('当前浏览器禁用了本地存储，卡片无法保存');
  }
})();

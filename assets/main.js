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
  var KEY_GOAL = 'ji.goal.v1';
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
  var goal = 20;
  var storageOK = true;

  function load() {
    try {
      var raw = localStorage.getItem(KEY_CARDS);
      cards = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(cards)) cards = [];

      var rawLog = localStorage.getItem(KEY_LOG);
      log = rawLog ? JSON.parse(rawLog) : {};
      if (!log || typeof log !== 'object') log = {};

      var rawGoal = localStorage.getItem(KEY_GOAL);
      var g = Number(rawGoal);
      if (g && g > 0) goal = g;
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

  /* ==================== 内置卡片包 ==================== */
  var PACKS = [
    {
      id: 'cs', name: '计算机基础', tag: '计算机',
      desc: '网络 · 操作系统 · 数据库 · 数据结构',
      cards: [
        ['TCP 为什么需要三次握手？', '确认双方的收发能力都正常，并同步各自的初始序列号。两次握手无法确认客户端的接收能力，也无法识别历史遗留的连接请求。'],
        ['进程和线程的区别？', '进程是资源分配的基本单位，有独立地址空间；线程是调度的基本单位，同一进程内的线程共享地址空间，切换开销更小。'],
        ['HTTP 和 HTTPS 的区别？', 'HTTPS 在 HTTP 之下加了 TLS 层，提供加密、完整性校验与身份认证，默认端口从 80 变为 443。'],
        ['什么是闭包？', '函数与其词法环境的组合。内部函数引用外部函数的变量，即使外部函数已返回，这些变量仍被保留。'],
        ['关系型数据库的 ACID 指什么？', '原子性 Atomicity、一致性 Consistency、隔离性 Isolation、持久性 Durability。'],
        ['哈希表如何解决冲突？', '链地址法：同一桶挂链表或红黑树；开放定址法：线性探测、二次探测、双重散列。'],
        ['时间复杂度 O(log n) 的常见例子？', '二分查找、平衡二叉搜索树的查找与插入、堆的调整操作。'],
        ['什么是事件循环？', 'JavaScript 单线程用任务队列调度异步回调：执行栈清空后先清空微任务队列，再取一个宏任务，如此循环。'],
        ['数据库索引为什么常用 B+ 树？', 'B+ 树矮而宽，磁盘 IO 次数少；叶子节点用链表相连，适合范围查询；非叶节点只存键，同样页能容纳更多索引项。'],
        ['死锁的四个必要条件？', '互斥、占有并等待、不可剥夺、循环等待。破坏其中任意一个即可避免死锁。'],
        ['虚拟内存解决什么问题？', '提供独立地址空间实现进程隔离；让程序可使用超过物理内存的地址空间；便于共享库与按需调页。'],
        ['快速排序的时间复杂度？', '平均 O(n log n)，最坏 O(n²)（每次划分极不均衡），空间复杂度平均 O(log n)。'],
        ['CDN 的基本原理？', '把静态资源缓存到离用户更近的边缘节点，用户请求由最近节点响应，减少延迟并分担源站压力。'],
        ['什么接口是幂等的？', '同一请求执行一次与多次，对服务端状态的影响相同。GET、PUT、DELETE 是幂等的，POST 通常不是。'],
        ['什么是脏读？', '一个事务读到了另一个事务尚未提交的修改；若对方回滚，读到的数据就是无效的。']
      ]
    },
    {
      id: 'en', name: '英语高频词', tag: '英语',
      desc: '四六级与考研核心词汇',
      cards: [
        ['ambiguous', 'adj. 模棱两可的，含糊不清的'],
        ['coherent', 'adj. 连贯的，条理清楚的'],
        ['deteriorate', 'v. 恶化，变坏'],
        ['elaborate', 'v. 详细阐述；adj. 精心制作的，复杂的'],
        ['feasible', 'adj. 可行的，行得通的'],
        ['inevitable', 'adj. 不可避免的，必然发生的'],
        ['legitimate', 'adj. 合法的；合理的，正当的'],
        ['mitigate', 'v. 减轻，缓解（痛苦、损失等）'],
        ['negligible', 'adj. 微不足道的，可以忽略的'],
        ['obsolete', 'adj. 过时的，废弃的'],
        ['persistent', 'adj. 坚持不懈的；持续存在的'],
        ['preliminary', 'adj. 初步的，预备的'],
        ['reluctant', 'adj. 不情愿的，勉强的'],
        ['substantial', 'adj. 大量的；实质性的'],
        ['tentative', 'adj. 试探性的，暂定的'],
        ['versatile', 'adj. 多才多艺的；多用途的'],
        ['undermine', 'v. 削弱，逐渐破坏'],
        ['vulnerable', 'adj. 脆弱的，易受伤害的'],
        ['comprehensive', 'adj. 全面的，综合的'],
        ['discrepancy', 'n. 差异，不一致之处']
      ]
    },
    {
      id: 'math', name: '高等数学', tag: '高数',
      desc: '极限 · 微分 · 积分 · 级数',
      cards: [
        ['导数的定义式', "f'(x) = lim(h→0) [f(x+h) − f(x)] / h"],
        ['洛必达法则的适用条件', '只适用于 0/0 或 ∞/∞ 型；在去心邻域内可导且分母导数不为零；导数之比的极限存在或为无穷。'],
        ['泰勒公式中 e^x 的展开', 'e^x = 1 + x + x²/2! + x³/3! + … ，在 x=0 处展开，收敛域为全体实数。'],
        ['拉格朗日中值定理', '若 f 在 [a,b] 连续、在 (a,b) 可导，则存在 ξ∈(a,b)，使 f(b) − f(a) = f\'(ξ)(b − a)。'],
        ['极值的必要条件', '可导函数在极值点处导数必为零，即该点为驻点；但驻点不一定是极值点。'],
        ['p 积分的收敛性', '∫₁^∞ 1/x^p dx：p > 1 时收敛，p ≤ 1 时发散。'],
        ['二重积分的几何意义', '当被积函数非负时，二重积分等于以积分区域为底、以曲面 z=f(x,y) 为顶的曲顶柱体体积。'],
        ['梯度的方向含义', '函数在该点增长最快的方向，其模等于该方向上的最大方向导数。'],
        ['无穷小的比较', '设 α、β 为无穷小：β/α → 0 则 β 是 α 的高阶无穷小；比值趋于非零常数则为同阶；趋于 1 则为等价无穷小。'],
        ['定积分的基本思想', '分割、近似、求和、取极限：把区间分成小段，用矩形面积近似，求和后令最大子区间长度趋于零。']
      ]
    },
    {
      id: 'la', name: '线性代数', tag: '线代',
      desc: '矩阵 · 秩 · 特征值 · 方程组',
      cards: [
        ['矩阵可逆的等价条件', '行列式不为零；矩阵满秩；齐次方程组 Ax=0 只有零解；行（列）向量组线性无关。'],
        ['特征值与特征向量的定义', '若存在非零向量 x 使 Ax = λx，则 λ 为特征值，x 为对应的特征向量。'],
        ['矩阵的秩是什么意思？', '矩阵中极大线性无关列（行）向量的个数，也等于行阶梯形中非零行的数目。'],
        ['正交矩阵的定义', '满足 AᵀA = I 的方阵，其列向量两两正交且长度为 1，行列式为 ±1。'],
        ['初等变换会改变矩阵的秩吗？', '不会。初等行（列）变换不改变矩阵的秩，这是用行阶梯形求秩的依据。'],
        ['齐次方程组基础解系含几个向量？', '若未知数个数为 n，系数矩阵秩为 r，则基础解系含 n − r 个线性无关的解向量。'],
        ['相似矩阵有什么共同性质？', '相似矩阵有相同的特征多项式、相同的特征值与相同的迹、行列式，但特征向量一般不同。'],
        ['如何判定矩阵正定？', '对称矩阵正定等价于全部顺序主子式大于零，也等价于所有特征值大于零。']
      ]
    },
    {
      id: 'method', name: '学习方法', tag: '方法',
      desc: '记忆与练习背后的认知原理',
      cards: [
        ['间隔重复为什么有效？', '记忆强度随复习间隔拉长而衰减，在即将遗忘时复习能最大化留存率，同时减少总复习次数。'],
        ['主动回忆比重读有效吗？', '有效得多。合上书自己回想会触发提取练习，比重读产生的熟悉感更能形成长期记忆。'],
        ['费曼技巧怎么做？', '把概念讲给一个外行听，讲不清的地方就是理解缺口，回到材料补齐，再用更简单的话重讲一遍。'],
        ['什么是交错练习？', '把不同题型混在一起练，而不是同类题连续刷。它提高辨别题型的能力，短期正确率下降但迁移效果更好。'],
        ['睡眠对记忆的作用？', '睡眠期间海马体会重放白天经历，促进记忆巩固；熬夜复习会显著削弱第二天的提取能力。'],
        ['组块化是什么？', '把零散信息按意义组织成更大的单元，如把电话号码分成几段，能突破工作记忆约 4 个组块的容量限制。'],
        ['刻意练习的核心要素', '明确的具体目标、专注的重复、及时的反馈、走出舒适区的难度，以及针对弱点的反复修正。'],
        ['为什么熟悉不等于掌握？', '反复阅读带来流畅感，容易误判为已掌握；真正的检验标准是能否在不看材料的情况下复述或应用。']
      ]
    }
  ];

  function makeCard(front, back, tag, offset) {
    return {
      id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      front: front,
      back: back,
      tag: tag,
      created: Date.now() + (offset || 0),
      reps: 0,
      interval: 0,
      ef: 2.5,
      due: today(),
      reviews: 0,
      lapses: 0,
      last: null
    };
  }

  function packImportedCount(pack) {
    var existing = {};
    cards.forEach(function (c) { existing[c.front] = 1; });
    return pack.cards.filter(function (c) { return existing[c[0]]; }).length;
  }

  function importPack(pack, silent) {
    var existing = {};
    cards.forEach(function (c) { existing[c.front] = 1; });
    var added = 0;
    pack.cards.forEach(function (c, i) {
      if (existing[c[0]]) return;
      cards.push(makeCard(c[0], c[1], pack.tag, i));
      added += 1;
    });
    if (added) save();
    if (!silent) {
      toast(added ? '已导入 ' + added + ' 张 · ' + pack.name : '「' + pack.name + '」已全部导入');
    }
    return added;
  }

  function seedCards() {
    importPack(PACKS[0], true);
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

    // 错题本：忘记加一，记得或很熟减一，模糊不变
    if (q === 1) {
      card.lapses = (Number(card.lapses) || 0) + 1;
    } else if (q >= 4) {
      card.lapses = Math.max(0, (Number(card.lapses) || 0) - 1);
    }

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
    wrong: $('view-wrong'),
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
    if (name === 'wrong') renderWrong();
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

    var doneToday = log[today()] || 0;
    var gNow = $('goalNow');
    if (gNow) gNow.textContent = String(doneToday);
    var gTarget = $('goalTarget');
    if (gTarget) gTarget.textContent = String(goal);
    var gFill = $('goalFill');
    if (gFill) gFill.style.width = Math.min(100, (doneToday / goal) * 100).toFixed(1) + '%';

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
  var sortSelect = $('sortSelect');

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

  function renderPacks() {
    var el = $('packs');
    if (!el) return;
    el.innerHTML = '';

    PACKS.forEach(function (pack) {
      var done = packImportedCount(pack);
      var total = pack.cards.length;
      var full = done >= total;

      var box = document.createElement('div');
      box.className = 'pack' + (full ? ' is-done' : '');

      var head = document.createElement('div');
      head.className = 'pack__head';

      var name = document.createElement('span');
      name.className = 'pack__name';
      name.textContent = pack.name;

      var count = document.createElement('span');
      count.className = 'pack__count';
      count.textContent = done + '/' + total;

      head.appendChild(name);
      head.appendChild(count);

      var desc = document.createElement('p');
      desc.className = 'pack__desc';
      desc.textContent = pack.desc;

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pack__btn';
      btn.textContent = full ? '已全部导入' : (done ? '补全 ' + (total - done) + ' 张' : '导入 ' + total + ' 张');
      btn.disabled = full;

      btn.addEventListener('click', function () {
        importPack(pack);
        renderLibrary();
        renderHome();
      });

      box.appendChild(head);
      box.appendChild(desc);
      box.appendChild(btn);
      el.appendChild(box);
    });
  }

  function renderLibrary() {
    refreshTagOptions();
    renderPacks();

    var kw = (searchInput ? searchInput.value : '').trim().toLowerCase();
    var tag = tagFilter ? tagFilter.value : '';
    var sortBy = sortSelect ? sortSelect.value : 'due';

    var list = cards.filter(function (c) {
      if (tag && c.tag !== tag) return false;
      if (!kw) return true;
      return (c.front + ' ' + c.back + ' ' + (c.tag || '')).toLowerCase().indexOf(kw) > -1;
    }).sort(function (a, b) {
      if (sortBy === 'created') return (b.created || 0) - (a.created || 0);
      if (sortBy === 'ease') return (Number(a.ef) || 2.5) - (Number(b.ef) || 2.5);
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
  if (sortSelect) sortSelect.addEventListener('change', renderLibrary);

  /* ==================== 错题本 ==================== */
  function wrongCards() {
    return cards.filter(function (c) { return (Number(c.lapses) || 0) > 0; })
      .sort(function (a, b) {
        var d = (Number(b.lapses) || 0) - (Number(a.lapses) || 0);
        if (d) return d;
        return (Number(a.ef) || 2.5) - (Number(b.ef) || 2.5);
      });
  }

  function renderWrong() {
    var list = wrongCards();

    var cEl = $('wrongCount');
    if (cEl) cEl.textContent = String(list.length);

    var topEl = $('wrongTop');
    if (topEl) topEl.textContent = String(list.length ? (Number(list[0].lapses) || 0) : 0);

    var rEl = $('wrongRatio');
    if (rEl) rEl.textContent = cards.length ? Math.round(list.length / cards.length * 100) + '%' : '0%';

    var wrap = $('wrongList');
    if (!wrap) return;
    wrap.innerHTML = '';

    if (!list.length) {
      var empty = document.createElement('li');
      empty.className = 'recent__empty';
      empty.textContent = '错题本是空的。复习时评「忘记」的卡片会自动收到这里。';
      wrap.appendChild(empty);
      return;
    }

    list.slice(0, 50).forEach(function (card) {
      var li = document.createElement('li');
      li.className = 'recent__item';

      var front = document.createElement('span');
      front.className = 'recent__front';
      front.textContent = card.front;

      var badge = document.createElement('span');
      badge.className = 'recent__tag';
      badge.textContent = '忘 ' + (Number(card.lapses) || 0) + ' 次';

      li.appendChild(front);
      li.appendChild(badge);

      if (card.tag) {
        var tg = document.createElement('span');
        tg.className = 'recent__when';
        tg.textContent = card.tag;
        li.appendChild(tg);
      }

      li.addEventListener('click', function () { openEditor(card.id); });
      wrap.appendChild(li);
    });
  }

  function startWrongSession() {
    var list = wrongCards();
    if (!list.length) {
      toast('错题本是空的');
      return;
    }
    openSession(list.slice(0, 30), 'review');
  }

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

  var browseBar = $('browseBar');
  var browsePos = $('browsePos');

  function openSession(queue, mode) {
    sess = { queue: queue, idx: 0, flipped: false, mode: mode, stats: { again: 0, hard: 0, good: 0, easy: 0 } };

    if (sessionEl) sessionEl.hidden = false;
    if (donePanel) donePanel.hidden = true;
    if (rateBar) {
      rateBar.classList.remove('is-ready');
      rateBar.hidden = (mode === 'browse');
    }
    if (browseBar) browseBar.hidden = (mode !== 'browse');
    document.body.style.overflow = 'hidden';

    if (sessionTotalEl) sessionTotalEl.textContent = String(queue.length);
    showCard();
  }

  function startSession() {
    var queue = dueCards();
    if (!queue.length) {
      toast('今天没有待复习的卡片');
      return;
    }
    openSession(queue.slice(0, 40), 'review');
  }

  function startBrowse() {
    if (!cards.length) {
      toast('还没有卡片，先添加或导入卡片包');
      return;
    }
    var list = cards.slice().sort(function (a, b) { return (b.created || 0) - (a.created || 0); });
    openSession(list.slice(0, 100), 'browse');
  }

  function showCard() {
    if (!sess) return;
    if (sess.idx >= sess.queue.length) {
      if (sess.mode === 'browse') {
        sess.idx = sess.queue.length - 1;
      } else {
        finishSession();
        return;
      }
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
      sessionBar.style.width = (((sess.idx + 1) / sess.queue.length) * 100) + '%';
    }

    if (sess.mode === 'browse') {
      if (browsePos) browsePos.textContent = (sess.idx + 1) + ' / ' + sess.queue.length;
      return;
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
    if (rateBar) {
      rateBar.hidden = false;
      rateBar.classList.remove('is-ready');
    }
    if (browseBar) browseBar.hidden = true;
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

  function moveCard(delta) {
    if (!sess || sess.mode !== 'browse') return;
    var next = sess.idx + delta;
    if (next < 0) { toast('已经是第一张'); return; }
    if (next >= sess.queue.length) { toast('已经是最后一张'); return; }
    sess.idx = next;
    showCard();
  }

  var startBtn = $('startBtn');
  if (startBtn) startBtn.addEventListener('click', startSession);

  var browseBtn = $('browseBtn');
  if (browseBtn) browseBtn.addEventListener('click', startBrowse);

  var wrongBtn = $('wrongReviewBtn');
  if (wrongBtn) wrongBtn.addEventListener('click', startWrongSession);

  var prevBtn = $('prevBtn');
  if (prevBtn) prevBtn.addEventListener('click', function () { moveCard(-1); });

  var nextBtn = $('nextBtn');
  if (nextBtn) nextBtn.addEventListener('click', function () { moveCard(1); });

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

  /* ==================== 恢复备份 ==================== */
  var restoreBtn = $('restoreBtn');
  var fileInput = $('fileInput');

  if (restoreBtn && fileInput) {
    restoreBtn.addEventListener('click', function () { fileInput.click(); });

    fileInput.addEventListener('change', function () {
      var f = fileInput.files && fileInput.files[0];
      if (!f) return;

      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(String(reader.result));
          var arr = Array.isArray(data) ? data : (data && data.cards);
          if (!Array.isArray(arr) || !arr.length) {
            toast('文件里没有卡片数据');
            return;
          }

          var existing = {};
          cards.forEach(function (c) { existing[c.front] = 1; });

          var added = 0;
          arr.forEach(function (c) {
            if (!c || !c.front || !c.back) return;
            if (existing[c.front]) return;
            cards.push({
              id: c.id || ('c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)),
              front: String(c.front),
              back: String(c.back),
              tag: c.tag || '',
              created: Number(c.created) || Date.now(),
              reps: Number(c.reps) || 0,
              interval: Number(c.interval) || 0,
              ef: Number(c.ef) || 2.5,
              due: c.due || today(),
              reviews: Number(c.reviews) || 0,
              lapses: Number(c.lapses) || 0,
              last: c.last || null
            });
            added += 1;
          });

          save();
          renderHome();
          renderLibrary();
          toast(added ? '已恢复 ' + added + ' 张卡片' : '没有新卡片，都已存在');
        } catch (err) {
          toast('文件格式不对，请选择之前导出的 JSON');
        }
        fileInput.value = '';
      };
      reader.readAsText(f);
    });
  }

  /* ==================== 每日目标 ==================== */
  var goalEdit = $('goalEdit');
  if (goalEdit) {
    goalEdit.addEventListener('click', function () {
      var v = window.prompt('每天计划复习多少张？', String(goal));
      if (v === null) return;
      var n = parseInt(v, 10);
      if (!n || n < 1 || n > 500) {
        toast('请输入 1 到 500 之间的数字');
        return;
      }
      goal = n;
      try { localStorage.setItem(KEY_GOAL, String(goal)); } catch (e) {}
      renderHome();
      toast('每日目标已设为 ' + goal + ' 张');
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

    // 复习 / 浏览中
    if (sess) {
      if (e.key === 'Escape') { e.preventDefault(); quitSession(); return; }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        flipCard();
        return;
      }
      if (sess.mode === 'browse') {
        if (e.key === 'ArrowRight') { e.preventDefault(); moveCard(1); return; }
        if (e.key === 'ArrowLeft') { e.preventDefault(); moveCard(-1); return; }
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
    else if (h === 'wrong') switchView('wrong');
    else if (h === 'browse') startBrowse();
    else if (h === 'session' || h === 'session-flip') {
      startSession();
      if (h === 'session-flip') setTimeout(flipCard, 600);
    }
  })();

  if (!storageOK) {
    toast('当前浏览器禁用了本地存储，卡片无法保存');
  }
})();

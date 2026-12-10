/* ============================================
   此刻 FocusNow · 核心应用逻辑 v2
   日历热力图 · 粉黑主题 · 桌面布局
   ============================================ */

(function () {
  'use strict';

  /* ---------- localStorage 兜底 ----------
     部分安卓 WebView 在 file:// 下会禁用 localStorage 并抛 SecurityError，
     导致整页初始化中断（白屏/打不开）。这里先探测，若不可用则退回内存存储，
     保证应用在任何环境都能正常启动。（安卓壳已改用合成 https 源加载，
     正常情况下真实 localStorage 可用，数据可持久化。） */
  try {
    var __t = '__fn_probe__';
    window.localStorage.setItem(__t, '1');
    window.localStorage.removeItem(__t);
  } catch (e) {
    var __mem = {};
    try {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        value: {
          getItem: function (k) { return Object.prototype.hasOwnProperty.call(__mem, k) ? __mem[k] : null; },
          setItem: function (k, v) { __mem[k] = String(v); },
          removeItem: function (k) { delete __mem[k]; },
          clear: function () { __mem = {}; },
          key: function (i) { return Object.keys(__mem)[i] || null; },
          get length() { return Object.keys(__mem).length; }
        }
      });
    } catch (e2) { /* 极端情况下忽略，按默认处理 */ }
  }

  /* ---------- 工具 ---------- */
  const $ = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function todayStr(d) {
    const x = d || new Date();
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  }

  function parseDate(s) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(dateStr, n) {
    const d = parseDate(dateStr);
    d.setDate(d.getDate() + n);
    return todayStr(d);
  }

  function formatDateCN(dateStr, showYear) {
    const d = parseDate(dateStr);
    const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
    let s = (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + week;
    if (showYear) s = d.getFullYear() + '年' + s;
    return s;
  }

  function formatSecs(secs) {
    return String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(Math.floor(secs % 60)).padStart(2, '0');
  }

  function nowHM() {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function minutesFromHM(hm) {
    const [h, m] = hm.split(':').map(Number);
    return h * 60 + m;
  }

  function escapeHtml(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  const APP_LABELS = {
    wechat: '微信', qq: 'QQ', chrome: 'Chrome', msedge: 'Edge', firefox: 'Firefox',
    steam: 'Steam', douyin: '抖音', bilibili: 'B站', neteasecloudmusic: '网易云音乐',
    spotify: 'Spotify', slack: 'Slack', discord: 'Discord', zoom: 'Zoom',
    away: '离开电脑', unknown: '未识别'
  };
  function normalizeAppKey(name) {
    let k = String(name || 'unknown').toLowerCase().replace(/\.exe$/, '').trim() || 'unknown';
    Object.keys(APP_LABELS).some(p => { if (k.indexOf(p) !== -1) { k = p; return true; } return false; });
    return k;
  }
  function appLabel(key) { return APP_LABELS[key] || String(key); }

  const CATS = ['设计', '绘制', '工作', '学习', '生活', '健康', '其他'];
  function catBadge(cat) {
    const c = CATS.includes(cat) ? cat : '其他';
    return `<span class="badge badge-category badge-cat-${c}">${escapeHtml(cat || c)}</span>`;
  }

  function daysInMonth(year, month) {
    return new Date(year, month + 1, 0).getDate();
  }

  /* ---------- 存储 ---------- */
  const STORAGE_KEY = 'focusnow_data_v2';

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('focusnow_data_v1');
      if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore */ }
    return null;
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(app.data));
    } catch (e) { /* quota */ }
  }

  function defaultData() {
    return {
      todos: [],
      events: [],
      sessions: [],
      distractionApps: ['wechat', 'chrome', 'msedge', 'firefox', 'steam', 'douyin', 'bilibili'],
      distractionAllow: [],
      unlockedAchievements: [],
      reviews: {},
      insights: {},
      journals: {},
      settings: {
        pomodoroWork: 25,
        pomodoroShortBreak: 5,
        pomodoroLongBreak: 15,
        pomodorosUntilLongBreak: 4,
        dailyFocusGoal: 120,
        soundEnabled: true,
        notifEnabled: true,
        peakRemindEnabled: true,
        shortcutsEnabled: true,
        idleDetectEnabled: true,
        idleThresholdSec: 30
      }
    };
  }

  /* ---------- 应用状态 ---------- */
  const app = {
    data: loadState() || defaultData(),
    ui: {
      currentView: 'today',
      todoFilter: 'all',
      scheduleDate: todayStr(),
      calendarYear: new Date().getFullYear(),
      calendarMonth: new Date().getMonth(),
      calendarSelected: todayStr(),
      calFilter: 'all'
    },
    timer: {
      mode: 'pomodoro',
      phase: 'work',
      running: false,
      remaining: 25 * 60,
      total: 25 * 60,
      pomodoroCount: 0,
      linkedTodoId: null,
      startedAt: null,
      intervalId: null,
      customMinutes: 25,
      distractions: 0,
      distractionSec: 0,
      distractionByApp: {},
      idleSec: 0,
      idleCount: 0,
      intention: '',
      pauses: 0
    },
    shieldActive: false
  };

  // 迁移：老数据可能没有 distractionApps 字段
  if (!Array.isArray(app.data.distractionApps)) {
    app.data.distractionApps = ['wechat', 'chrome', 'msedge', 'firefox', 'steam', 'douyin', 'bilibili'];
  }
  // 迁移：老数据可能没有 unlockedAchievements 字段
  if (!Array.isArray(app.data.unlockedAchievements)) {
    app.data.unlockedAchievements = [];
  }
  // 迁移：老数据可能没有分心豁免白名单
  if (!Array.isArray(app.data.distractionAllow)) app.data.distractionAllow = [];
  // 迁移：确保 settings 存在
  if (!app.data.settings) app.data.settings = defaultData().settings;

  /* ---------- 音效 ---------- */
  let audioCtx = null;

  function playTone(freq, dur, type, vol) {
    if (!app.data.settings.soundEnabled) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      // 自动播放策略下 AudioContext 可能是 suspended，不 resume 就会「静默失败」
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.25, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.connect(g);
      g.connect(audioCtx.destination);
      o.start();
      o.stop(audioCtx.currentTime + dur);
    } catch (e) { /* skip */ }
  }

  // 首次用户交互就解锁音频，保证计时到点时 AudioContext 已处于 running
  function unlockAudio() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    } catch (e) { /* ignore */ }
    window.removeEventListener('pointerdown', unlockAudio);
    window.removeEventListener('keydown', unlockAudio);
  }
  window.addEventListener('pointerdown', unlockAudio);
  window.addEventListener('keydown', unlockAudio);

  function playCompleteSound() {
    playTone(523, 0.15);
    setTimeout(() => playTone(659, 0.15), 150);
    setTimeout(() => playTone(784, 0.25), 300);
  }

  // 阶段结束提示音：专注结束上行（轻松），休息结束下行（收心），比原来的双音更醒目
  function playPhaseSound(kind) {
    const seq = kind === 'breakEnd'
      ? [[784, 0.2], [659, 0.2], [523, 0.34]]
      : [[523, 0.18], [659, 0.18], [784, 0.22], [1047, 0.4]];
    seq.forEach(([f, d], i) => setTimeout(() => playTone(f, d, 'sine', 0.32), i * 200));
  }

  function playTickSound() { playTone(880, 0.04, 'triangle'); }

  /* ---------- Toast ---------- */
  function showToast(msg, type) {
    const c = $('#toast-container');
    const t = document.createElement('div');
    t.className = 'toast' + (type ? ' ' + type : '');
    t.textContent = msg;
    c.appendChild(t);
    setTimeout(() => t.remove(), 3000);
  }

  /* ---------- 通知（桌面端优先走主进程原生 Windows toast） ---------- */
  function requestNotifPermission() {
    // 桌面端原生通知不需要权限，点铃铛即发一条测试通知，方便确认链路通畅
    if (window.electronAPI && window.electronAPI.showSystemNotification) {
      Promise.resolve(window.electronAPI.showSystemNotification('此刻 FocusNow · 测试通知',
        '系统弹窗已就绪，计时到点时会这样提醒你 🔔')).catch(() => {});
      playPhaseSound('focusEnd');
      showToast('已发送测试通知，看看右下角 🔔', 'success');
      return;
    }
    if (typeof Notification === 'undefined') return showToast('此浏览器不支持通知', 'warning');
    if (Notification.permission === 'granted') {
      showToast('通知已开启 ✓', 'success');
      updateNotifBtn();
      return;
    }
    Notification.requestPermission().then(p => {
      showToast(p === 'granted' ? '通知已开启 ✓' : '通知权限被拒绝', p === 'granted' ? 'success' : 'warning');
      updateNotifBtn();
    });
  }

  function updateNotifBtn() {
    const on = (window.electronAPI && window.electronAPI.showSystemNotification)
      || (typeof Notification !== 'undefined' && Notification.permission === 'granted');
    if (on) $('#btn-notify').classList.add('notif-on');
  }

  function sendNotification(title, body, opts) {
    const o = opts || {};
    const kind = o.kind || 'reminder';
    // 桌面端：主进程 Electron Notification（Windows 原生 toast，不需权限、离开软件也可见）
    if (app.data.settings.notifEnabled !== false) {
      if (window.electronAPI && window.electronAPI.showSystemNotification) {
        Promise.resolve(window.electronAPI.showSystemNotification(title, body)).catch(() => {});
      } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try { new Notification(title, { body, tag: 'focusnow-' + Date.now() }); } catch (e) { /* skip */ }
      }
    }
    showToast(title + ' · ' + body, 'warning');
    if (o.sound !== false) {
      if (kind === 'reminder') {
        playTone(880, 0.3, 'triangle');
        setTimeout(() => playTone(660, 0.3, 'triangle'), 250);
      } else {
        playPhaseSound(kind);
      }
    }
  }

  /* ---------- 阶段结束醒目弹窗 ---------- */
  function showPhaseModal(cfg) {
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set('phase-icon', cfg.icon);
    set('phase-title', cfg.title);
    set('phase-desc', cfg.desc);
    set('phase-detail', cfg.detail || '');
    set('phase-start', cfg.action || '开始下一段 →');
    const icon = document.getElementById('phase-icon');
    if (icon) { // 重放弹跳动画
      icon.style.animation = 'none';
      void icon.offsetWidth;
      icon.style.animation = '';
    }
    openModal('modal-phase');
  }

  function initPhaseModal() {
    const start = document.getElementById('phase-start');
    if (start) start.addEventListener('click', () => {
      closeModal('modal-phase');
      if (!app.timer.running) startTimer();
    });
    const later = document.getElementById('phase-later');
    if (later) later.addEventListener('click', () => closeModal('modal-phase'));
  }

  // 到点统一播报：原生系统弹窗 + 提示音 + 应用内醒目弹窗，三层兜底
  function announcePhaseEnd(elapsedMin) {
    const isPomo = app.timer.mode === 'pomodoro';
    const goingBreak = isPomo && app.timer.phase !== 'work';
    const longBreak = goingBreak && app.timer.phase === 'longBreak';
    const todayMin = app.data.sessions.filter(s => s.date === todayStr())
      .reduce((a, s) => a + (s.durationMin || 0), 0);

    let cfg;
    if (goingBreak) {
      cfg = {
        icon: longBreak ? '🌴' : '🌿',
        title: longBreak ? '完成一轮！该长休息了' : '专注完成！',
        desc: longBreak ? '连续完成多个番茄，好好放松一下再回来。' : '这一段结束了，起来活动一下、让眼睛歇会儿。',
        detail: elapsedMin > 0 ? '本次专注 ' + elapsedMin + ' 分钟 · 今天累计 ' + todayMin + ' 分钟' : '',
        action: longBreak ? '开始长休息 →' : '开始休息 →',
        kind: 'focusEnd',
        notifTitle: longBreak ? '完成一轮！长休息开始' : '专注完成！',
        notifBody: longBreak ? '辛苦了，好好放松一下 🌴' : '该休息一下啦，起来活动活动 🌿'
      };
    } else if (isPomo) {
      cfg = {
        icon: '🎯', title: '休息结束',
        desc: '准备好进入下一段专注了吗？', detail: '',
        action: '开始专注 →', kind: 'breakEnd',
        notifTitle: '休息结束', notifBody: '准备开始下一轮专注 💪'
      };
    } else {
      cfg = {
        icon: '⏱', title: '计时完成！',
        desc: '这一段计时已经结束，要不要再来一段？',
        detail: elapsedMin > 0 ? '本次 ' + elapsedMin + ' 分钟 · 今天累计 ' + todayMin + ' 分钟' : '',
        action: '再来一段 →', kind: 'focusEnd',
        notifTitle: '计时完成！', notifBody: '本次计时已结束 ⏱'
      };
    }
    sendNotification(cfg.notifTitle, cfg.notifBody, { kind: cfg.kind });
    showPhaseModal(cfg);
  }

  /* ==========================================
     导航
     ========================================== */
  const viewTitles = {
    today: '今日', todos: '待办', schedule: '日程',
    calendar: '日历', focus: '专注计时', journal: '日记', settings: '设置'
  };

  function switchView(view) {
    app.ui.currentView = view;
    $$('.view').forEach(v => v.classList.remove('active'));
    const el = $('#view-' + view);
    if (el) el.classList.add('active');

    $$('.sidebar-item, .nav-item, .sidebar-settings-btn').forEach(n => {
      n.classList.toggle('active', n.dataset.view === view);
    });

    $('#page-title').textContent = viewTitles[view] || '';

    if (view === 'schedule') renderSchedule();
    if (view === 'calendar') renderCalendar();
    if (view === 'focus') { renderFocus(); renderFocusTodoSelect(); }
    if (view === 'today') renderToday();
    if (view === 'journal') { renderJournalList(); renderJournalEditor(journalEditingDate || todayStr()); renderMoodCalendar(); }
    if (view === 'todos') renderTodos();
    if (view === 'settings') { renderThemeSelector(); loadSettingsUI(); }
  }

  /* ==========================================
     今日看板
     ========================================== */
  function renderToday() {
    const today = todayStr();
    const hour = new Date().getHours();
    const greet = hour < 6 ? '夜深了' : hour < 12 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
    $('#greeting-msg').textContent = greet;

    const subs = [
      '新的一天，从小事开始 🌟', '专注当下，稳步推进 💪',
      '今天的你也很棒，加油 ✨', '完成比完美更重要 🌱', '小步前进也是前进 🚀'
    ];
    $('#greeting-sub').textContent = formatDateCN(today, true) + ' · ' + subs[new Date().getDate() % subs.length];

    const todaySessions = app.data.sessions.filter(s => s.date === today);
    const focusMin = todaySessions.reduce((a, s) => a + s.durationMin, 0);
    const doneCount = app.data.todos.filter(t => t.completed && t.completedAt && t.completedAt.startsWith(today)).length;
    const todayEvents = getEventsForDate(today);

    $('#today-focus-min').textContent = focusMin;
    $('#today-done-count').textContent = doneCount;
    $('#today-event-count').textContent = todayEvents.length;

    // 目标环
    const goal = app.data.settings.dailyFocusGoal;
    const pct = Math.min(100, Math.round((focusMin / goal) * 100));
    const circ = 2 * Math.PI * 42;
    const fill = $('#goal-ring-fill');
    fill.style.strokeDasharray = circ;
    fill.style.strokeDashoffset = circ - circ * pct / 100;
    $('#goal-percent').textContent = pct + '%';
    $('#goal-detail').textContent = focusMin + ' / ' + goal + ' 分钟';

    // 侧边栏环
    const sideRing = $('.side-ring-fill');
    if (sideRing) {
      const sCirc = 2 * Math.PI * 34;
      sideRing.style.strokeDasharray = sCirc;
      sideRing.style.strokeDashoffset = sCirc - sCirc * pct / 100;
    }
    $('#sidebar-focus-min').textContent = focusMin;

    // 今日日程
    const ec = $('#today-events');
    if (!todayEvents.length) {
      ec.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📅</div><p>今天还没有日程安排<br><small>去「日程」或安排台放一件事进来</small></p></div>';
    } else {
      const now = nowHM();
      ec.innerHTML = todayEvents.slice(0, 5).map(ev => {
        const active = ev.start <= now && (!ev.end || ev.end >= now);
        return `<div class="event-mini${active ? ' reminder-pulse' : ''}">
          <span class="event-mini-time">${ev.start}</span>
          <span class="event-mini-title">${escapeHtml(ev.title)}</span>
          ${active ? '<span class="badge badge-due">进行中</span>' : ''}
        </div>`;
      }).join('');
    }

    // 今日待办（紧凑显示）
    const todayTodos = app.data.todos.filter(t => !t.completed && (t.due === today || !t.due));
    const tc = $('#today-todos');
    if (!todayTodos.length) {
      tc.innerHTML = app.data.todos.length
        ? '<div class="empty-state"><div class="empty-state-icon">✅</div><p>太棒了，今天的任务都完成了！</p></div>'
        : '<div class="empty-state"><div class="empty-state-icon">📝</div><p>还没有任务<br><small>去「待办」写下第一件想做的事吧</small></p></div>';
    } else {
      tc.innerHTML = todayTodos.slice(0, 4).map(t => renderTodoCompact(t)).join('');
    }

    renderNextReminder();
    renderArrangeDesk();
    renderDailyCheckin();
    $('#header-date').textContent = formatDateCN(today, true);

    const motives = [
      '完成比完美更重要，现在开始就是最好的时机。', '25分钟的专注，胜过2小时的焦虑。',
      '你不需要很厉害才能开始，但你需要开始才能很厉害。', '把大任务拆成小步骤，一步一步来。',
      '专注不是天赋，是可以练习的技能。', '今天的坚持，是明天的底气。'
    ];
    $('#motivation-text').textContent = motives[Math.floor(Math.random() * motives.length)];
    renderGrowth();
    renderTodayInsight();
    renderFocusNow();
    renderDailyInsight();
  }

  function renderNextReminder() {
    const box = $('#next-reminder');
    const now = new Date();
    const today = todayStr();
    let next = null;

    for (const ev of app.data.events) {
      if (ev.completed) continue; // 已完成的任务不再产生任何主页提示
      if (ev.notified && ev.repeat === 'none') continue;
      if (ev.date > today) continue;

      const [h, m] = ev.start.split(':').map(Number);
      const d = parseDate(ev.date <= today ? today : ev.date);
      d.setHours(h, m, 0, 0);
      if (d <= now) continue;

      if (!next || d < next._dt) next = { ...ev, _dt: d };
    }

    if (next) {
      box.style.display = 'flex';
      $('#next-reminder-title').textContent = next.title;
      const diff = Math.round((next._dt - now) / 60000);
      $('#next-reminder-time').textContent = diff < 60 ? diff + ' 分钟后' : '今天 ' + next.start;
    } else {
      box.style.display = 'none';
    }
  }

  /* ==========================================
     待办
     ========================================== */
  function renderTodos() {
    const filter = app.ui.todoFilter;
    const today = todayStr();
    let todos = [...app.data.todos];

    if (filter === 'today') todos = todos.filter(t => t.due === today);
    else if (filter === 'upcoming') todos = todos.filter(t => t.due && t.due > today && !t.completed);
    else if (filter === 'done') todos = todos.filter(t => t.completed);

    const po = { high: 0, medium: 1, low: 2 };
    todos.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const pa = po[a.priority] ?? 1, pb = po[b.priority] ?? 1;
      return pa !== pb ? pa - pb : (a.due || '9999').localeCompare(b.due || '9999');
    });

    const list = $('#todo-list');
    list.innerHTML = todos.length
      ? todos.map(t => renderTodoItem(t)).join('')
      : '<div class="empty-state"><div class="empty-state-icon">📋</div><p>没有待办任务<br>点击 + 添加第一个任务吧</p></div>';

    const all = app.data.todos;
    $('#todo-total').textContent = all.length;
    $('#todo-done').textContent = all.filter(t => t.completed).length;
    const ts = app.data.sessions.filter(s => s.date === today);
    $('#todo-focus-time').textContent = ts.reduce((a, s) => a + s.durationMin, 0);
  }

  function renderTodoItem(todo) {
    const pm = { high: ['高', 'badge-priority-high'], medium: ['普通', 'badge-priority-medium'], low: ['低', 'badge-priority-low'] };
    const [pl, pc] = pm[todo.priority] || pm.medium;
    const today = todayStr();

    let dueBadge = '';
    if (todo.due) {
      let cls = 'badge-due';
      let label = todo.due === today ? '今天' : formatDateCN(todo.due).replace(/ .*/, '');
      if (todo.due < today && !todo.completed) { cls = 'badge-priority-high'; label = '已过期 · ' + label; }
      dueBadge = `<span class="badge ${cls}">${label}</span>`;
    }

    const focusBadge = todo.focusedMin > 0 ? `<span class="badge badge-focus">已专注 ${todo.focusedMin}分</span>` : '';
    const repLabel = REPEAT_LABEL[todo.repeat || 'none'];
    const repeatBadge = repLabel ? `<span class="badge badge-repeat" title="${repLabel}循环任务">⟳ ${repLabel}</span>` : '';

    return `<div class="todo-item${todo.completed ? ' completed' : ''}" data-todo-id="${todo.id}">
      <div class="todo-checkbox${todo.completed ? ' checked' : ''}" data-action="toggle" data-id="${todo.id}"></div>
      <div class="todo-body" data-action="edit" data-id="${todo.id}">
        <div class="todo-title">${escapeHtml(todo.title)}</div>
        <div class="todo-meta">
          <span class="badge ${pc}">${pl}</span>
          ${catBadge(todo.category)}
          ${dueBadge}${repeatBadge}${focusBadge}
          ${todo.estimatedMin ? `<span class="badge badge-due">预估${todo.estimatedMin}分</span>` : ''}
        </div>
      </div>
      ${!todo.completed ? `<button class="todo-focus-btn" data-action="focus" data-id="${todo.id}" title="开始专注">▶</button>` : ''}
    </div>`;
  }

  /** 紧凑待办项（首页用，一目了然多显示几条） */
  function renderTodoCompact(todo) {
    const pm = { high: '高', medium: '中', low: '低' };
    const priLabel = pm[todo.priority] || '中';
    const today = todayStr();
    const overdue = todo.due && todo.due < today && !todo.completed;

    return `<div class="todo-compact${todo.completed ? ' done' : ''}" data-todo-id="${todo.id}">
      <div class="todo-checkbox${todo.completed ? ' checked' : ''}" data-action="toggle" data-id="${todo.id}"></div>
      <span class="todo-compact-title">${escapeHtml(todo.title)}</span>
      <span class="todo-compact-tag pri-${todo.priority || 'medium'}">${priLabel}</span>
      ${todo.category ? `<span class="todo-compact-tag cat-${todo.category}">${escapeHtml(todo.category)}</span>` : ''}
      ${overdue ? '<span class="todo-compact-tag overdue">逾期</span>' : ''}
      ${REPEAT_LABEL[todo.repeat || 'none'] ? `<span class="todo-compact-tag repeat" title="循环任务">⟳</span>` : ''}
      ${!todo.completed ? `<button class="todo-compact-focus" data-action="focus" data-id="${todo.id}" title="开始专注">▶</button>` : ''}
    </div>`;
  }

  const REPEAT_LABEL = { daily: '每天', weekly: '每周', monthly: '每月' };
  function nextRepeatDue(due, repeat) {
    const base = due && due >= todayStr() ? due : todayStr();
    const d = parseDate(base);
    if (repeat === 'daily') d.setDate(d.getDate() + 1);
    else if (repeat === 'weekly') d.setDate(d.getDate() + 7);
    else if (repeat === 'monthly') d.setMonth(d.getMonth() + 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function addTodo(d) {
    app.data.todos.unshift({
      id: uid(), title: d.title, description: d.desc || '', priority: d.priority || 'medium',
      category: d.category || '其他', due: d.due || '', estimatedMin: d.estimatedMin || 25,
      repeat: d.repeat || 'none',
      focusedMin: 0, completed: false, createdAt: new Date().toISOString(), completedAt: null
    });
    saveState();
    showToast('任务已添加 ✓', 'success');
  }

  function toggleTodo(id) {
    const t = app.data.todos.find(x => x.id === id);
    if (!t) return;
    const wasCompleted = t.completed;
    t.completed = !t.completed;
    t.completedAt = t.completed ? new Date().toISOString() : null;
    syncLinkedEvents(id, t.completed);
    // 重复任务：每完成一次就自动生成下一个周期的实例，当前记录保留为历史
    const rep = t.repeat || 'none';
    if (!wasCompleted && t.completed && REPEAT_LABEL[rep]) {
      app.data.todos.unshift({
        id: uid(), title: t.title, description: t.description || '', priority: t.priority || 'medium',
        category: t.category || '其他', due: nextRepeatDue(t.due, rep),
        estimatedMin: t.estimatedMin || 25, repeat: rep,
        focusedMin: 0, completed: false, createdAt: new Date().toISOString(), completedAt: null
      });
    }
    saveState();
    if (t.completed) {
      showToast(REPEAT_LABEL[rep] ? `完成啦！${REPEAT_LABEL[rep]}的下一次已排上 ⟳` : '完成啦！🎉', 'success');
      playCompleteSound();
    }
    refresh();
  }

  function deleteTodo(id) {
    app.data.todos = app.data.todos.filter(t => t.id !== id);
    saveState();
    showToast('任务已删除', 'success');
  }

  function updateTodo(id, d) {
    const t = app.data.todos.find(x => x.id === id);
    if (t) { Object.assign(t, d); saveState(); showToast('修改已保存 ✓', 'success'); }
  }

  /* ==========================================
     日程
     ========================================== */
  function getEventsForDate(dateStr) {
    return app.data.events.filter(ev => {
      if (ev.date === dateStr) return true;
      if (ev.repeat === 'daily' && ev.date <= dateStr) return true;
      if (ev.repeat === 'weekly' && ev.date <= dateStr) {
        return parseDate(ev.date).getDay() === parseDate(dateStr).getDay();
      }
      if (ev.repeat === 'monthly' && ev.date <= dateStr) {
        return parseDate(ev.date).getDate() === parseDate(dateStr).getDate();
      }
      return false;
    }).sort((a, b) => a.start.localeCompare(b.start));
  }

  function renderSchedule() {
    const date = app.ui.scheduleDate;
    $('#schedule-date-label').textContent = formatDateCN(date, true);
    const isToday = date === todayStr();
    $('#btn-today-jump').style.display = isToday ? 'none' : 'inline';

    const events = getEventsForDate(date);
    const timeline = $('#timeline');
    let html = '<div class="timeline-now" id="timeline-now"></div>';

    for (let h = 6; h <= 23; h++) {
      const hourEvents = events.filter(ev => parseInt(ev.start.split(':')[0], 10) === h);
      html += `<div class="timeline-row"><div class="timeline-hour">${String(h).padStart(2, '0')}:00</div><div class="timeline-slot">`;
      hourEvents.forEach(ev => {
        const dur = ev.end ? minutesFromHM(ev.end) - minutesFromHM(ev.start) : 60;
        const h2 = Math.max(30, (dur / 60) * 56 - 4);
        html += `<div class="timeline-event${ev.reminder >= 0 ? ' event-high' : ''}" data-event-id="${ev.id}" style="height:${h2}px">
          <strong>${escapeHtml(ev.title)}</strong>
          <span>${ev.start}${ev.end ? '-' + ev.end : ''}${ev.repeat !== 'none' ? ' · ' + ({ daily: '每天', weekly: '每周', monthly: '每月' })[ev.repeat] : ''}</span>
        </div>`;
      });
      html += '</div></div>';
    }

    timeline.innerHTML = html;

    if (isToday) {
      const now = new Date();
      const offset = ((now.getHours() * 60 + now.getMinutes() - 360) / 60) * 56 + 18;
      const el = $('#timeline-now');
      if (el && offset > 0) { el.style.display = 'block'; el.style.top = offset + 'px'; }
    }

    // 安排台同步刷新
    renderArrangeDesk();
  }

  function addEvent(d) {
    app.data.events.push({
      id: uid(), title: d.title, date: d.date, start: d.start, end: d.end || '',
      repeat: d.repeat || 'none', reminder: d.reminder !== undefined ? d.reminder : 15,
      notes: d.notes || '', category: d.category || '其他',
      todoId: d.todoId || null,
      notified: false, createdAt: new Date().toISOString()
    });
    saveState();
    showToast('日程已添加 ✓', 'success');
  }

  function deleteEvent(id) {
    app.data.events = app.data.events.filter(e => e.id !== id);
    saveState();
    showToast('日程已删除', 'success');
    renderSchedule();
  }

  /* ==========================================
     今日安排台 —— 日程 × 待办 绑定系统
     ========================================== */

  /** 获取某天待安排的事项（只含未完成、且当天尚未被安排的任务） */
  function getPendingItems(dateStr) {
    const items = [];

    // 未完成的待办（未过期、且当天尚未排成日程）
    app.data.todos.forEach(t => {
      if (t.completed) return;
      const isOverdue = t.due && t.due < dateStr;
      if (isOverdue) return; // 过期待办不进安排台

      const arrangedEvent = app.data.events.find(e => e.todoId === t.id && e.date === dateStr);
      items.push({
        type: 'todo',
        id: t.id,
        title: t.title,
        category: t.category,
        time: t.due ? '截止 ' + t.due : '无截止',
        priority: t.priority,
        estimatedMin: t.estimatedMin,
        arranged: !!arrangedEvent,
        arrangedTime: arrangedEvent ? arrangedEvent.start : null,
        data: t
      });
    });

    return items;
  }

  /** 获取某天已排的事项（按时间排序） */
  function getArrangedItems(dateStr) {
    return app.data.events
      .filter(e => e.date === dateStr)
      .sort((a, b) => a.start.localeCompare(b.start))
      .map(ev => {
        const linkedTodo = ev.todoId ? app.data.todos.find(t => t.id === ev.todoId) : null;
        return {
          eventId: ev.id,
          todoId: ev.todoId,
          title: ev.title,
          start: ev.start,
          end: ev.end,
          category: ev.category,
          isLinked: !!ev.todoId,
          todoCompleted: linkedTodo ? linkedTodo.completed : null
        };
      });
  }

  /* ---------- 智能整理（自适应重排） ---------- */
  function dateDiffDays(a, b) {
    const da = new Date(a + 'T00:00:00');
    const db = new Date(b + 'T00:00:00');
    return Math.round((db - da) / 86400000);
  }

  function computeReplanSuggestions() {
    const today = todayStr();
    const sugg = [];
    app.data.todos.forEach(t => {
      if (t.completed) return;
      if (t.due && t.due < today) {
        const dd = dateDiffDays(t.due, today);
        sugg.push({ id: uid(), kind: 'todo', refId: t.id, title: t.title, category: t.category,
          reason: '已逾期 ' + dd + ' 天', actions: ['roll', 'weekly', 'drop'], def: dd >= 4 ? 'drop' : 'roll' });
      } else if (!t.due && t.createdAt && dateDiffDays(t.createdAt.slice(0, 10), today) >= 7) {
        sugg.push({ id: uid(), kind: 'todo', refId: t.id, title: t.title, category: t.category,
          reason: '挂起超一周未安排', actions: ['weekly', 'drop'], def: 'weekly' });
      }
    });
    app.data.events.forEach(ev => {
      if (ev.date < today) {
        const linked = ev.todoId ? app.data.todos.find(t => t.id === ev.todoId) : null;
        if (linked && linked.completed) return;
        sugg.push({ id: uid(), kind: 'event', refId: ev.id, title: ev.title, category: ev.category,
          reason: '排在 ' + ev.date + '（已过）', actions: ['roll', 'drop'], def: 'roll' });
      }
    });
    return sugg;
  }

  const REPLAN_ACTION_LABEL = { roll: '滚到明天', weekly: '转为每周目标', drop: '放弃' };

  function renderReplan() {
    const list = computeReplanSuggestions();
    const box = $('#replan-list');
    const desc = $('#replan-desc');
    if (!box) return;
    const applyBtn = $('#replan-btn-apply');
    if (!list.length) {
      box.innerHTML = '<div class="replan-empty">🎉 没有逾期或遗留的任务，日程很清爽！</div>';
      if (desc) desc.textContent = '当前没有需要整理的项。';
      if (applyBtn) applyBtn.style.display = 'none';
      return;
    }
    if (applyBtn) applyBtn.style.display = '';
    if (desc) desc.textContent = '检测到 ' + list.length + ' 项逾期或停留在过去的任务，挑出你想处理的：';
    box.innerHTML = list.map(s => `
      <div class="replan-item">
        <label class="replan-check">
          <input type="checkbox" class="replan-item-check" data-id="${s.id}" checked>
          <span class="replan-item-title">${escapeHtml(s.title)}</span>
        </label>
        ${catBadge(s.category || '其他')}
        <span class="replan-reason">${s.reason}</span>
        <select class="replan-action" data-id="${s.id}">
          ${s.actions.map(a => `<option value="${a}"${a === s.def ? ' selected' : ''}>${REPLAN_ACTION_LABEL[a]}</option>`).join('')}
        </select>
      </div>`).join('');
    box._suggestions = list;
  }

  function applyReplan() {
    const box = $('#replan-list');
    const list = (box && box._suggestions) || [];
    const tomorrow = addDays(todayStr(), 1);
    let roll = 0, weekly = 0, drop = 0;
    list.forEach(s => {
      const checkEl = box.querySelector('.replan-item-check[data-id="' + s.id + '"]');
      if (checkEl && !checkEl.checked) return;
      const actionEl = box.querySelector('.replan-action[data-id="' + s.id + '"]');
      const action = actionEl ? actionEl.value : s.def;
      if (s.kind === 'todo') {
        const t = app.data.todos.find(x => x.id === s.refId);
        if (!t) return;
        if (action === 'roll') { t.due = tomorrow; roll++; }
        else if (action === 'weekly') {
          app.data.dailyTodos = app.data.dailyTodos || [];
          app.data.dailyTodos.push({ id: uid(), title: t.title, category: t.category || '其他', history: {} });
          app.data.todos = app.data.todos.filter(x => x.id !== t.id); weekly++;
        } else { app.data.todos = app.data.todos.filter(x => x.id !== t.id); drop++; }
      } else {
        const ev = app.data.events.find(x => x.id === s.refId);
        if (!ev) return;
        if (action === 'roll') { ev.date = tomorrow; roll++; }
        else if (action === 'weekly') {
          app.data.dailyTodos = app.data.dailyTodos || [];
          app.data.dailyTodos.push({ id: uid(), title: ev.title, category: ev.category || '其他', history: {} });
          app.data.events = app.data.events.filter(x => x.id !== ev.id); weekly++;
        } else { app.data.events = app.data.events.filter(x => x.id !== ev.id); drop++; }
      }
    });
    saveState();
    closeModal('modal-replan');
    showToast('已整理：滚到明天 ' + roll + ' · 转每周 ' + weekly + ' · 放弃 ' + drop, 'success');
    refresh();
  }

  function initReplan() {
    const btn = $('#btn-replan');
    if (btn) btn.addEventListener('click', () => { renderReplan(); openModal('modal-replan'); });
    const applyBtn = $('#replan-btn-apply');
    if (applyBtn) applyBtn.addEventListener('click', applyReplan);
    const cancelBtn = $('#replan-btn-cancel');
    if (cancelBtn) cancelBtn.addEventListener('click', () => closeModal('modal-replan'));
    const all = $('#replan-select-all');
    if (all) all.addEventListener('change', e => {
      document.querySelectorAll('.replan-item-check').forEach(c => c.checked = e.target.checked);
    });
  }

  /** 渲染安排台（与日程表共用 scheduleDate） */
  function renderArrangeDesk(dateStr = app.ui.scheduleDate) {
    const pending = getPendingItems(dateStr);
    const arranged = getArrangedItems(dateStr);
    const unarranged = pending.filter(p => !p.arranged);

    // 动态标题：已排日程（显示当前绑定日期）
    const arrangedTitle = $('#desk-arranged-title');
    if (arrangedTitle) arrangedTitle.textContent = formatDateCN(dateStr, true) + ' 已排';

    // 计数
    const countEl = $('#desk-count');
    if (countEl) {
      countEl.textContent = unarranged.length > 0
        ? unarranged.length + ' 项待安排'
        : '全部已安排 ✓';
    }

    // 待安排池
    const pool = $('#desk-pending');
    if (pool) {
      if (!unarranged.length) {
        pool.innerHTML = `<div class="desk-empty"><div class="desk-empty-icon">🎉</div>所有事项都已安排到今天！</div>`;
      } else {
        pool.innerHTML = unarranged.map(item => {
          const icon = item.type === 'todo' ? '📝' : '📅';
          const typeCls = item.type === 'todo' ? 'type-todo' : 'type-event';
          const priBadge = item.type === 'todo' && item.priority
            ? `<span class="badge badge-priority-${item.priority}">${
                { high: '高', medium: '普通', low: '低' }[item.priority] || ''
              }</span>` : '';
          return `<div class="desk-item" data-arrange-type="${item.type}" data-arrange-id="${item.id}">
            <div class="desk-item-icon ${typeCls}">${icon}</div>
            <div class="desk-item-info">
              <div class="desk-item-title">${escapeHtml(item.title)}</div>
              <div class="desk-item-meta">
                ${catBadge(item.category)}
                ${priBadge}
                <span>${escapeHtml(item.time)}</span>
              </div>
            </div>
            <button class="desk-item-btn" data-arrange-type="${item.type}" data-arrange-id="${item.id}">安排</button>
          </div>`;
        }).join('');
      }
    }

    // 今日已排
    const list = $('#desk-arranged-list');
    if (list) {
      if (!arranged.length) {
        list.innerHTML = `<div class="desk-empty"><div class="desk-empty-icon">📭</div>今天还没有安排任何事项<br><small>从左边选一个「安排」吧</small></div>`;
      } else {
        list.innerHTML = arranged.map(item => {
          const linkIcon = item.isLinked ? '🔗' : '';
          const doneCls = item.todoCompleted === true ? ' style="opacity:0.55"' : '';
          return `<div class="desk-item"${doneCls}>
            <span class="desk-item-time">${item.start}</span>
            <div class="desk-item-info">
              <div class="desk-item-title">
                ${escapeHtml(item.title)}
                ${item.isLinked ? `<span class="desk-item-link">${linkIcon} 已绑定</span>` : ''}
              </div>
              <div class="desk-item-meta">
                ${catBadge(item.category)}
                <span>${item.end ? item.start + '-' + item.end : ''}</span>
              </div>
            </div>
            <button class="desk-item-btn" data-unarrange="${item.eventId}" title="取消安排">✕</button>
          </div>`;
        }).join('');
      }
    }
  }

  /** 打开快速安排弹窗 */
  let arrangeTarget = null;

  function openArrangeModal(type, id) {
    arrangeTarget = { type, id };
    const targetDate = app.ui.scheduleDate;
    const dateLabel = formatDateCN(targetDate, true);
    $('#arrange-modal-title').textContent = '⏰ 安排到 ' + dateLabel;
    const confirmBtn = $('#btn-arrange-confirm');
    if (confirmBtn) confirmBtn.textContent = '📅 安排到 ' + dateLabel;

    // 预览信息
    const preview = $('#arrange-preview');
    if (type === 'todo') {
      const t = app.data.todos.find(x => x.id === id);
      if (!t) return;
      preview.innerHTML = `
        <div class="preview-icon">📝</div>
        <div>
          <div class="preview-title">${escapeHtml(t.title)}</div>
          <div class="preview-meta">${catBadge(t.category)} 预估 ${t.estimatedMin || 25} 分钟</div>
        </div>`;
      // 根据预估时长设置默认时间（未来日期默认上午，今天默认从当前时段起）
      const dur = t.estimatedMin || 60;
      const isToday = targetDate === todayStr();
      const now = new Date();
      const startH = isToday ? Math.max(8, now.getHours()) : 9;
      const startM = isToday ? (now.getMinutes() > 30 ? 30 : 0) : 0;
      $('#arrange-start').value = `${String(startH).padStart(2, '0')}:${String(startM).padStart(2, '0')}`;
      const endTotal = startH * 60 + startM + dur;
      $('#arrange-end').value = `${String(Math.floor(endTotal / 60)).padStart(2, '0')}:${String(endTotal % 60).padStart(2, '0')}`;
    } else {
      const ev = app.data.events.find(x => x.id === id);
      if (!ev) return;
      preview.innerHTML = `
        <div class="preview-icon">📅</div>
        <div>
          <div class="preview-title">${escapeHtml(ev.title)}</div>
          <div class="preview-meta">${catBadge(ev.category)} 原定 ${ev.date} ${ev.start}</div>
        </div>`;
      $('#arrange-start').value = ev.start;
      $('#arrange-end').value = ev.end || '';
    }

    openModal('modal-arrange');
  }

  /** 确认安排 — 创建绑定日程 */
  function confirmArrange() {
    if (!arrangeTarget) return;
    const start = $('#arrange-start').value;
    const end = $('#arrange-end').value;
    if (!start) { showToast('请选择开始时间', 'warning'); return; }

    const targetDate = app.ui.scheduleDate;

    if (arrangeTarget.type === 'todo') {
      const t = app.data.todos.find(x => x.id === arrangeTarget.id);
      if (!t) return;
      addEvent({
        title: t.title, date: targetDate, start, end,
        repeat: 'none', reminder: 10,
        notes: `从待办安排 · 预估${t.estimatedMin || 25}分钟`,
        category: t.category,
        todoId: t.id
      });
      showToast(`「${t.title}」已安排到 ${targetDate} ${start} 🔗`, 'success');
    } else {
      // 日程重新排到目标日期
      const ev = app.data.events.find(x => x.id === arrangeTarget.id);
      if (!ev) return;
      addEvent({
        title: ev.title, date: targetDate, start, end: end || ev.end,
        repeat: 'none', reminder: ev.reminder,
        notes: ev.notes, category: ev.category,
        todoId: ev.todoId
      });
      showToast(`「${ev.title}」已安排到 ${targetDate} ${start} 📅`, 'success');
    }

    closeModal('modal-arrange');
    arrangeTarget = null;
    refresh();
  }

  /** 取消安排（删除今天的绑定日程） */
  function unarrange(eventId) {
    const ev = app.data.events.find(e => e.id === eventId);
    if (!ev) return;
    app.data.events = app.data.events.filter(e => e.id !== eventId);
    saveState();
    showToast(`「${ev.title}」已从今天移除`, 'info');
    refresh();
  }

  /** 绑定完成联动：完成待办时，标记关联日程 */
  function syncLinkedEvents(todoId, completed) {
    app.data.events.forEach(ev => {
      if (ev.todoId === todoId) {
        ev.completed = completed;
      }
    });
    saveState();
  }

  /* ==========================================
     每日打卡系统
     ========================================== */

  /** 确保 dailyTodos 数据结构存在 */
  function ensureDailyData() {
    if (!app.data.dailyTodos) app.data.dailyTodos = [];
  }

  /** 获取每日打卡的连续天数 */
  function getDailyStreak(dailyId) {
    ensureDailyData();
    const d = app.data.dailyTodos.find(x => x.id === dailyId);
    if (!d || !d.history) return 0;
    let streak = 0;
    const day = new Date();
    // 从今天或昨天开始往回数
    const todayStr2 = todayStr();
    if (!d.history[todayStr2]) day.setDate(day.getDate() - 1);
    while (true) {
      const ds = todayStr(day);
      if (d.history[ds]) { streak++; day.setDate(day.getDate() - 1); }
      else break;
    }
    return streak;
  }

  /** 添加每日打卡项 */
  function addDailyTodo(title, category, emoji) {
    ensureDailyData();
    app.data.dailyTodos.push({
      id: uid(), title, category: category || '其他',
      emoji: emoji || '✏️',
      history: {},
      createdAt: new Date().toISOString()
    });
    saveState();
    showToast('每日打卡已添加 ✓', 'success');
  }

  /** 切换今天的打卡状态 */
  function toggleDaily(id) {
    ensureDailyData();
    const d = app.data.dailyTodos.find(x => x.id === id);
    if (!d) return;
    const today = todayStr();
    if (d.history[today]) {
      delete d.history[today];
    } else {
      d.history[today] = true;
      showToast('打卡成功！🌟', 'success');
      playCompleteSound();
    }
    saveState();
    renderDailyCheckin();
    // 如果在今日视图，也刷新
    if (app.ui.currentView === 'today') renderToday();
  }

  /** 删除每日打卡项 */
  function deleteDaily(id) {
    ensureDailyData();
    app.data.dailyTodos = app.data.dailyTodos.filter(x => x.id !== id);
    saveState();
    showToast('已删除打卡项', 'info');
    renderDailyCheckin();
  }

  /** 渲染每日打卡区域 */
  function renderDailyCheckin() {
    ensureDailyData();
    const list = $('#daily-list');
    const streakEl = $('#daily-streak');
    if (!list) return;

    const today = todayStr();

    if (!app.data.dailyTodos.length) {
      list.innerHTML = `<div class="desk-empty"><div class="desk-empty-icon">🌟</div>还没有每日打卡项<br><small>点击右上角「+ 添加」创建你的第一个打卡</small></div>`;
      if (streakEl) streakEl.textContent = '连续 0 天';
      return;
    }

    // 计算总体连续天数（所有打卡项都完成的天数）
    let totalStreak = 0;
    {
      const day = new Date();
      while (true) {
        const ds = todayStr(day);
        const allDone = app.data.dailyTodos.every(d => d.history[ds]);
        if (allDone && app.data.dailyTodos.length > 0) { totalStreak++; day.setDate(day.getDate() - 1); }
        else break;
      }
    }
    if (streakEl) streakEl.textContent = `连续 ${totalStreak} 天`;

    list.innerHTML = app.data.dailyTodos.map(d => {
      const doneToday = !!d.history[today];
      const streak = getDailyStreak(d.id);
      return `<div class="daily-item${doneToday ? ' done' : ''}" data-daily-id="${d.id}">
        <div class="daily-check${doneToday ? ' checked' : ''}" data-action="toggle-daily" data-id="${d.id}"></div>
        <div class="daily-emoji">${d.emoji}</div>
        <div class="daily-info">
          <div class="daily-title">${escapeHtml(d.title)}</div>
          <div class="daily-meta">
            ${catBadge(d.category)}
            ${streak > 0 ? `<span class="daily-streak-badge">🔥 ${streak} 天</span>` : ''}
            ${doneToday ? '<span style="color:var(--success)">✓ 今日已完成</span>' : ''}
          </div>
        </div>
        <button class="daily-delete" data-delete-daily="${d.id}" title="删除">✕</button>
      </div>`;
    }).join('');
  }

  /* ---------- 提醒检查 ---------- */
  function startReminderCheck() {
    setInterval(checkReminders, 30000);
    checkReminders();
  }

  function checkReminders() {
    const now = new Date();
    const today = todayStr();

    app.data.events.forEach(ev => {
      if (ev.completed) return; // 已完成的任务不再弹提醒
      if (ev.notified && ev.repeat === 'none') return;
      if (ev.reminder < 0) return;

      let shouldCheck = ev.date === today;
      if (ev.repeat === 'daily' && ev.date <= today) shouldCheck = true;
      if (ev.repeat === 'weekly' && ev.date <= today) shouldCheck = parseDate(ev.date).getDay() === parseDate(today).getDay();
      if (ev.repeat === 'monthly' && ev.date <= today) shouldCheck = parseDate(ev.date).getDate() === parseDate(today).getDate();
      if (!shouldCheck) return;

      const [h, m] = ev.start.split(':').map(Number);
      const eventTime = new Date();
      eventTime.setHours(h, m, 0, 0);
      const reminderTime = new Date(eventTime.getTime() - ev.reminder * 60000);
      const diff = now - reminderTime;

      if (diff >= 0 && diff < 60000) {
        sendNotification('日程提醒', `「${ev.title}」${ev.reminder > 0 ? '将在 ' + ev.reminder + ' 分钟后' : '现在'}开始 (${ev.start})`);
        ev.notified = true;
        saveState();
      }
    });

    if (app.ui.currentView === 'today') renderNextReminder();
  }

  /* ==========================================
     日历 + 热力图
     ========================================== */
  function getFocusMinutesByDate(dateStr, category) {
    // 只统计已完成的：绑定任务的 session 只有任务完成才算，纯专注时间正常算
    let sessions = app.data.sessions.filter(s => {
      if (s.date !== dateStr) return false;
      if (s.todoId) {
        const todo = app.data.todos.find(t => t.id === s.todoId);
        return todo && todo.completed; // 只有任务完成才计数
      }
      return true; // 纯专注（无绑定任务）正常计数
    });
    if (category && category !== 'all') {
      sessions = sessions.filter(s => {
        if (s.category === category) return true;
        if (s.todoId) {
          const todo = app.data.todos.find(t => t.id === s.todoId);
          return todo && todo.category === category;
        }
        return false;
      });
    }
    let total = sessions.reduce((a, s) => a + s.durationMin, 0);

    // 额外：已完成的任务也贡献热力（每完成一个任务 +5 分钟等效热力）
    const doneTodos = app.data.todos.filter(t => {
      if (!t.completed || !t.completedAt) return false;
      const doneDate = t.completedAt.split('T')[0];
      if (doneDate !== dateStr) return false;
      if (category && category !== 'all' && t.category !== category) return false;
      return true;
    });
    total += doneTodos.length * 5;

    return total;
  }

  function getHeatLevel(minutes) {
    if (minutes <= 0) return 0;
    if (minutes <= 15) return 1;
    if (minutes <= 30) return 2;
    if (minutes <= 60) return 3;
    return 4;
  }

  function renderCalendar() {
    const year = app.ui.calendarYear;
    const month = app.ui.calendarMonth;
    const selected = app.ui.calendarSelected;
    const filter = app.ui.calFilter;

    $('#cal-month-label').textContent = year + '年' + (month + 1) + '月';

    // 生成日历网格
    const firstDay = new Date(year, month, 1).getDay(); // 0=Sun
    const totalDays = daysInMonth(year, month);
    const today = todayStr();

    let html = '';
    // 上月填充
    const prevMonthDays = daysInMonth(month === 0 ? year - 1 : year, month === 0 ? 11 : month - 1);
    for (let i = firstDay - 1; i >= 0; i--) {
      const day = prevMonthDays - i;
      html += `<div class="cal-day empty other-month"><span class="cal-day-num">${day}</span></div>`;
    }

    // 本月日期
    for (let d = 1; d <= totalDays; d++) {
      const dateStr = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      const focusMin = getFocusMinutesByDate(dateStr, filter);
      const heat = getHeatLevel(focusMin);
      const isToday = dateStr === today;
      const isSelected = dateStr === selected;

      // 事件点
      const dayEvents = getEventsForDate(dateStr).filter(ev => {
        return filter === 'all' || !ev.category || ev.category === filter;
      });
      const dots = dayEvents.slice(0, 3).map(() => '<div class="cal-dot"></div>').join('');

      const dayFocusSessions = app.data.sessions.filter(s => {
        if (s.date !== dateStr) return false;
        if (filter === 'all') return true;
        if (s.category === filter) return true;
        if (s.todoId) {
          const todo = app.data.todos.find(t => t.id === s.todoId);
          return todo && todo.category === filter;
        }
        return false;
      });

      const focusDot = dayFocusSessions.length > 0 ? '<div class="cal-dot focus"></div>' : '';

      html += `<div class="cal-day heat-${heat}${isToday ? ' today' : ''}${isSelected ? ' selected' : ''}"
        data-date="${dateStr}" title="${focusMin > 0 ? '专注 ' + focusMin + ' 分钟' : ''}">
        <span class="cal-day-num">${d}</span>
        <div class="cal-dots">${dots}${focusDot}</div>
      </div>`;
    }

    // 下月填充
    const totalCells = firstDay + totalDays;
    const remaining = (7 - totalCells % 7) % 7;
    for (let i = 1; i <= remaining; i++) {
      html += `<div class="cal-day empty other-month"><span class="cal-day-num">${i}</span></div>`;
    }

    $('#calendar-grid').innerHTML = html;

    // 日详情
    renderDayDetail(selected, filter);

    // 月度统计
    renderMonthStats(year, month, filter);

    // 本周回顾（叙事化）
    renderWeekNarrative();
    renderInsight30();
    renderTimeline();
    renderAchievements();
  }

  function renderDayDetail(dateStr, filter) {
    $('#cal-day-title').textContent = formatDateCN(dateStr, true);

    const focusMin = getFocusMinutesByDate(dateStr, filter);
    const events = getEventsForDate(dateStr).filter(ev => filter === 'all' || !ev.category || ev.category === filter);
    const todos = app.data.todos.filter(t => {
      if (t.due !== dateStr) return false;
      return filter === 'all' || t.category === filter;
    });
    const sessions = app.data.sessions.filter(s => {
      if (s.date !== dateStr) return false;
      if (filter === 'all') return true;
      if (s.category === filter) return true;
      if (s.todoId) {
        const todo = app.data.todos.find(t => t.id === s.todoId);
        return todo && todo.category === filter;
      }
      return false;
    });

    // 统计行
    $('#day-stats-row').innerHTML = `
      <div class="day-stat-pill">专注 <strong>${focusMin}</strong> 分钟</div>
      <div class="day-stat-pill"><strong>${events.length}</strong> 个日程</div>
      <div class="day-stat-pill"><strong>${todos.length}</strong> 个任务</div>
      <div class="day-stat-pill"><strong>${sessions.length}</strong> 次专注</div>
    `;

    // 日程
    $('#cal-day-events').innerHTML = events.length
      ? events.map(ev => `<div class="day-item">
          <span class="day-item-time">${ev.start}</span>
          <span class="day-item-title">${escapeHtml(ev.title)}</span>
          ${ev.category ? catBadge(ev.category) : ''}
        </div>`).join('')
      : '<div class="day-empty">暂无日程</div>';

    // 任务
    $('#cal-day-todos').innerHTML = todos.length
      ? todos.map(t => `<div class="day-item">
          <span class="day-item-title" style="${t.completed ? 'text-decoration:line-through;opacity:0.6' : ''}">${escapeHtml(t.title)}</span>
          ${catBadge(t.category || '其他')}
          ${t.completed ? '<span class="badge badge-focus">✓</span>' : ''}
        </div>`).join('')
      : '<div class="day-empty">暂无任务</div>';

    // 专注记录
    $('#cal-day-sessions').innerHTML = sessions.length
      ? sessions.map(s => {
          const todo = s.todoId ? app.data.todos.find(t => t.id === s.todoId) : null;
          return `<div class="day-item">
            <span class="day-item-time">${s.durationMin}分</span>
            <span class="day-item-title">${todo ? escapeHtml(todo.title) : '独立专注'}</span>
            ${catBadge(s.category || '专注')}
            ${s.focusScore != null ? `<span class="day-quality" title="专注质量 ${s.focusScore} 分（切走 ${s.distractions || 0} 段 / 离开 ${s.idleCount || 0} 次 / 暂停 ${s.pauses || 0} 次）">${qualityIcon(s.focusScore)}</span>` : ''}
            ${s.intention ? `<span class="day-item-intention">🎯 ${escapeHtml(s.intention)}</span>` : ''}
          </div>`;
        }).join('')
      : '<div class="day-empty">暂无专注记录</div>';
  }

  /* ---------- 本周回顾（叙事化） ---------- */
  /* ---------- 让数据说话：结束小结 / 今日摘要 / 高效时段提醒 ---------- */
  function renderFocusSummary(elapsedMin, intention) {
    const el = document.getElementById('focus-summary');
    if (!el) return;
    const today = todayStr();
    const yest = addDays(today, -1);
    const sumOn = d => app.data.sessions.filter(s => s.date === d)
      .reduce((a, s) => a + (s.durationMin || 0), 0);
    const todayMin = sumOn(today);
    const yestMin = sumOn(yest);
    const delta = todayMin - yestMin;
    const cmp = yestMin === 0
      ? '昨天没有记录，今天开了个好头'
      : (delta > 0 ? '比昨天多 ' + delta + ' 分钟'
        : (delta < 0 ? '比昨天少 ' + (-delta) + ' 分钟' : '与昨天持平'));
    el.innerHTML = '<div class="fs-head">✨ 本次 +' + elapsedMin + ' 分钟</div>'
      + '<div class="fs-body">今天累计 <b>' + todayMin + '</b> 分钟 · '
      + escapeHtml(cmp) + ' · 连续 <b>' + computeStreak() + '</b> 天</div>'
      + (intention ? '<div class="fs-intention">🎯 ' + escapeHtml(intention) + '</div>' : '');
    el.hidden = false;
    el.classList.remove('pop');
    void el.offsetWidth; // 强制重排，让动画每次完成都重放
    el.classList.add('pop');
  }

  function renderTodayInsight() {
    const el = document.getElementById('growth-insight');
    if (!el) return;
    const data = buildWeekNarrative();
    if (!data) {
      el.innerHTML = '<span class="insight-chip tone-neutral">完成第一次专注，这里会出现你的本周洞察 ✨</span>';
      return;
    }
    const trend = data.chips.find(c => c.label.indexOf('环比') >= 0);
    const best = data.chips.find(c => c.label === '最佳时段');
    const html = [];
    if (trend) html.push('<span class="insight-chip tone-' + trend.tone + '">'
      + escapeHtml(trend.label) + ' ' + escapeHtml(trend.value) + '</span>');
    if (best) html.push('<span class="insight-chip tone-good">高效时段 ' + escapeHtml(best.value) + '</span>');
    try {
      const unlocked = new Set(getUnlockedAchievements());
      const next = ACHIEVEMENTS.find(a => !unlocked.has(a.id));
      html.push(next
        ? '<span class="insight-chip tone-neutral">🎯 下一个成就：' + escapeHtml(next.name) + '</span>'
        : '<span class="insight-chip tone-good">🏆 成就已全部解锁</span>');
    } catch (e) { /* 成就数据异常不影响今日视图其余部分 */ }
    el.innerHTML = html.join('');
  }

  // 用最近 14 天的专注记录算出高产时段；数据太少或分布太散就不提醒
  function computePeakSlot() {
    const today = todayStr();
    const from = addDays(today, -13);
    const ss = app.data.sessions.filter(s => s.date >= from && s.date <= today && (s.durationMin || 0) > 0);
    if (ss.length < 3) return null;
    const slots = [
      { label: '早晨', start: 6, end: 8 }, { label: '上午', start: 8, end: 11 },
      { label: '中午', start: 11, end: 14 }, { label: '下午', start: 14, end: 18 },
      { label: '晚上', start: 18, end: 23 }
    ];
    const mins = slots.map(() => 0);
    ss.forEach(s => {
      const h = s.startTime ? new Date(s.startTime).getHours() : 12;
      const i = slots.findIndex(x => h >= x.start && h < x.end);
      if (i >= 0) mins[i] += s.durationMin;
    });
    const total = mins.reduce((a, b) => a + b, 0);
    if (!total) return null;
    let bi = 0;
    mins.forEach((m, i) => { if (m > mins[bi]) bi = i; });
    if (mins[bi] / total < 0.35) return null;
    return { label: slots[bi].label, start: slots[bi].start, end: slots[bi].end, minutes: mins[bi] };
  }

  function initPeakReminder() {
    const banner = document.getElementById('peak-banner');
    const textEl = document.getElementById('peak-banner-text');
    const closeBtn = document.getElementById('peak-banner-close');
    if (!banner || !textEl) return;
    if (closeBtn) closeBtn.addEventListener('click', () => { banner.hidden = true; });

    const check = () => {
      if (app.data.settings.peakRemindEnabled === false) return;
      if (app.ui.currentView !== 'today') return; // 只在今日视图提示，保证横幅可见
      const peak = computePeakSlot();
      if (!peak) return;
      const h = new Date().getHours();
      if (h < peak.start || h >= peak.end) return;
      const key = 'fn_peak_reminded_' + todayStr();
      try { if (localStorage.getItem(key) === '1') return; } catch (e) { return; }
      textEl.innerHTML = '你过去两周在 <b>' + escapeHtml(peak.label) + '</b> 投入最多（累计 '
        + peak.minutes + ' 分钟）。现在正是你的高产时段，要不要来一段专注？';
      banner.hidden = false;
      try { localStorage.setItem(key, '1'); } catch (e) { /* ignore */ }
    };
    check();
    setInterval(check, 60000);
  }

  function buildWeekNarrative() {
    const today = todayStr();
    const days = [];
    for (let i = 6; i >= 0; i--) days.push(addDays(today, -i));
    const inWeek = s => days.includes(s.date);
    const ws = app.data.sessions.filter(s => inWeek(s) && (s.durationMin || 0) > 0);
    if (!ws.length) return null;
    const totalMin = ws.reduce((a, s) => a + s.durationMin, 0);
    const activeDays = new Set(ws.map(s => s.date)).size;
    const avg = Math.round(totalMin / activeDays);
    const byDay = {};
    ws.forEach(s => byDay[s.date] = (byDay[s.date] || 0) + s.durationMin);
    let bestDay = null, bestMin = -1;
    Object.entries(byDay).forEach(([d, m]) => { if (m > bestMin) { bestMin = m; bestDay = d; } });
    const slots = { 凌晨: 0, 早晨: 0, 上午: 0, 中午: 0, 下午: 0, 晚上: 0 };
    ws.forEach(s => {
      const h = s.startTime ? new Date(s.startTime).getHours() : 12;
      if (h < 5) slots.凌晨 += s.durationMin;
      else if (h < 8) slots.早晨 += s.durationMin;
      else if (h < 11) slots.上午 += s.durationMin;
      else if (h < 14) slots.中午 += s.durationMin;
      else if (h < 18) slots.下午 += s.durationMin;
      else slots.晚上 += s.durationMin;
    });
    const topSlot = Object.entries(slots).sort((a, b) => b[1] - a[1])[0];
    const byCat = {};
    ws.forEach(s => { const c = s.category || '其他'; byCat[c] = (byCat[c] || 0) + s.durationMin; });
    const topCat = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
    const avgQ = Math.round(ws.reduce((a, s) => a + (s.focusScore || 0), 0) / ws.length);
    const qWord = avgQ >= 80 ? '非常专注' : avgQ >= 60 ? '比较专注' : avgQ >= 40 ? '偶有分心' : '容易分心';
    const bestDayCN = bestDay ? formatDateCN(bestDay, true) : '';
    const hours = Math.round(totalMin / 60 * 10) / 10;
    const tail = topSlot[1] > totalMin * 0.4
      ? '你的节奏明显偏向「' + topSlot[0] + '」，可以把最重要的事尽量排在这个时段。'
      : '你的专注时段比较分散，试着固定一个每天不变的高效窗口，会更容易进入状态。';
    const text = '过去 7 天，你在 ' + activeDays + ' 天里累计专注 ' + totalMin + ' 分钟（约 ' + hours + ' 小时），日均 ' + avg + ' 分钟，整体' + qWord + '（平均质量 ' + avgQ + ' 分）。最高产的是 ' + bestDayCN + '（' + bestMin + ' 分钟），最常投入的时段是「' + topSlot[0] + '」，主力落在「' + topCat[0] + '」类任务。' + tail;

    // 本地洞察：环比上周 / 分心趋势 / 节奏
    const prevDays = [];
    for (let i = 13; i >= 7; i--) prevDays.push(addDays(today, -i));
    const inPrev = s => prevDays.includes(s.date);
    const prevWs = app.data.sessions.filter(s => inPrev(s) && (s.durationMin || 0) > 0);
    const prevMin = prevWs.reduce((a, s) => a + s.durationMin, 0);
    const delta = totalMin - prevMin;
    let trendChip;
    if (prevMin === 0) trendChip = { label: '环比', value: '新起点', tone: 'neutral' };
    else if (delta > 0) trendChip = { label: '环比上周', value: '▲ +' + delta + ' 分', tone: 'good' };
    else if (delta < 0) trendChip = { label: '环比上周', value: '▼ ' + delta + ' 分', tone: 'warn' };
    else trendChip = { label: '环比上周', value: '持平', tone: 'neutral' };

    // 分心口径升级为「停留时长占比」；老数据无时长字段时按每次 20 秒估算
    const distSec = ws.reduce((a, s) => a
      + (typeof s.distractionSec === 'number' ? s.distractionSec : (s.distractions || 0) * 20)
      + (s.idleSec || 0), 0);
    const distPct = Math.round(distSec / Math.max(totalMin * 60, 1) * 100);
    let distChip;
    if (distPct === 0) distChip = { label: '分心占比', value: '0% · 零分心', tone: 'good' };
    else if (distPct < 10) distChip = { label: '分心占比', value: distPct + '% · 偶尔', tone: 'neutral' };
    else distChip = { label: '分心占比', value: distPct + '% · 偏多', tone: 'warn' };

    const rhythmChip = topSlot[1] > totalMin * 0.4
      ? { label: '节奏', value: '集中于' + topSlot[0], tone: 'good' }
      : { label: '节奏', value: '较分散', tone: 'neutral' };

    return {
      text,
      chips: [
        trendChip,
        { label: '最佳时段', value: topSlot[0], tone: 'good' },
        distChip,
        rhythmChip
      ]
    };
  }

  function renderWeekNarrative() {
    const el = $('#week-narrative');
    if (!el) return;
    const data = buildWeekNarrative();
    const since = addDays(todayStr(), -6);
    const hasReviews = Object.keys(app.data.reviews || {}).some(d => d >= since);
    if (!data && !hasReviews) { el.style.display = 'none'; return; }
    el.style.display = '';
    const textEl = $('#week-narrative-text');
    if (textEl) textEl.textContent = data ? data.text : '这一周还没有专注记录，但复盘已经开始。';
    const ic = $('#week-insights');
    if (ic) {
      ic.innerHTML = data
        ? data.chips.map(c => `<span class="insight-chip tone-${c.tone}"><b>${c.label}</b> ${c.value}</span>`).join('')
        : '';
    }
    renderWeekReviews();
  }

  /* ==========================================
     近 30 天趋势 + 分心来源排行 + 周报导出
     ========================================== */
  function get30InsightData() {
    const end = todayStr();
    const days = Array.from({ length: 30 }, (_, i) => addDays(end, i - 29));
    const inRange = new Set(days);
    const byDay = {};
    days.forEach(d => { byDay[d] = { min: 0, sec: 0, n: 0 }; });
    const dist = {};
    (app.data.sessions || []).forEach(s => {
      if (!inRange.has(s.date)) return;
      byDay[s.date].min += s.durationMin || 0;
      byDay[s.date].sec += (typeof s.distractionSec === 'number' ? s.distractionSec : (s.distractions || 0) * 20)
        + (s.idleSec || 0);
      byDay[s.date].n += 1;
      const detail = s.distractionByApp || {};
      Object.keys(detail).forEach(k => { dist[k] = (dist[k] || 0) + (detail[k] || 0); });
    });
    return { days, byDay, dist };
  }

  function computeBestRecipe() {
    const since = addDays(todayStr(), -89);
    const ss = (app.data.sessions || []).filter(s =>
      s.date >= since && (s.durationMin || 0) > 0 && typeof s.focusScore === 'number');
    if (ss.length < 3) return null;
    const overall = ss.reduce((a, s) => a + s.focusScore, 0) / ss.length;
    const weekNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const slotOf = h => {
      if (!Number.isFinite(h)) return '';
      if (h >= 5 && h < 9) return '清晨';
      if (h >= 9 && h < 12) return '上午';
      if (h >= 12 && h < 14) return '午后';
      if (h >= 14 && h < 18) return '下午';
      if (h >= 18 && h < 22) return '晚间';
      return '深夜';
    };
    const lenOf = m => m <= 25 ? '25 分钟内' : m <= 45 ? '26-45 分钟' : m <= 75 ? '46-75 分钟' : '75 分钟以上';
    const dims = [
      { key: 'day', get: s => weekNames[parseDate(s.date).getDay()] },
      { key: 'slot', get: s => slotOf(parseInt((s.startTime || '').slice(11, 13), 10)) },
      { key: 'len', get: s => lenOf(s.durationMin || 0) },
      { key: 'cat', get: s => s.category || '其他' }
    ];
    const best = {};
    dims.forEach(d => {
      const groups = {};
      ss.forEach(s => {
        const k = d.get(s);
        if (!k) return;
        (groups[k] = groups[k] || []).push(s.focusScore);
      });
      let cand = null;
      Object.keys(groups).forEach(k => {
        const arr = groups[k];
        if (arr.length < 2) return;
        const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
        if (!cand || avg > cand.avg) cand = { k, avg, n: arr.length };
      });
      if (cand && cand.avg >= overall + 2) best[d.key] = cand;
    });
    if (!Object.keys(best).length) return null;
    const top = Object.values(best).sort((a, b) => b.avg - a.avg)[0];
    return { overall, best, top, n: ss.length };
  }

  function renderBestRecipe() {
    const el = $('#best-recipe');
    if (!el) return;
    const r = computeBestRecipe();
    if (!r) {
      el.innerHTML = '<div class="recipe-empty">🎯 高光配方：再积累几次带质量分的专注，就能算出最适合你的时段、时长和任务类型。</div>';
      return;
    }
    const b = r.best;
    const parts = [];
    if (b.day) parts.push(b.day.k);
    if (b.slot) parts.push(b.slot.k);
    if (b.len) parts.push(b.len.k);
    if (b.cat) parts.push(b.cat.k + '类');
    el.innerHTML = '<div class="recipe-title">🎯 你的高光配方</div>'
      + '<div class="recipe-main">' + escapeHtml(parts.join(' · ')) + '</div>'
      + '<div class="recipe-sub">这段时间平均质量 <b>' + Math.round(r.top.avg) + '</b> 分，比平时高 <b>'
      + Math.round(r.top.avg - r.overall) + '</b> 分（基于 ' + r.top.n + ' 次记录）。重要任务可以照这个节奏安排。</div>';
  }

  function renderInsight30() {
    const wrap = $('#insight30');
    if (!wrap) return;
    const { days, byDay, dist } = get30InsightData();
    const vals = days.map(d => byDay[d].min);
    const max = Math.max(60, ...vals);
    const total = vals.reduce((a, b) => a + b, 0);
    const active = vals.filter(v => v > 0).length;
    const sub = $('#insight30-sub');
    if (sub) sub.textContent = `累计 ${total} 分钟 · 有专注 ${active} 天`;

    const chart = $('#trend-chart');
    if (chart) {
      const W = 600, H = 118, base = 94, top = 10, step = (W - 20) / 30;
      let bars = '';
      days.forEach((d, i) => {
        const v = vals[i];
        const h = v > 0 ? Math.max(3, Math.round((v / max) * (base - top))) : 0;
        const x = 10 + i * step + 1;
        // 今天与最高的一天用强调色，其余用主色，趋势一眼能看出重点
        const isToday = i === days.length - 1;
        const isPeak = v > 0 && v === max && !isToday;
        const fill = (isToday || isPeak) ? 'var(--accent)' : 'var(--primary)';
        bars += `<rect x="${x.toFixed(1)}" y="${base - h}" width="${Math.max(6, step - 3).toFixed(1)}" height="${h}" rx="3" fill="${fill}" opacity="${v ? (isToday || isPeak ? 1 : 0.85) : 0.12}"><title>${d} · ${v} 分钟</title></rect>`;
      });
      chart.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="118" role="img" aria-label="近 30 天专注趋势"><line x1="10" y1="${base}" x2="590" y2="${base}" stroke="var(--border)" stroke-width="1"/>${bars}<text x="10" y="112" font-size="11" fill="var(--text-secondary)">30 天前</text><text x="590" y="112" text-anchor="end" font-size="11" fill="var(--text-secondary)">今天</text></svg>`;
    }

    const top = $('#dist-top');
    if (top) {
      const entries = Object.keys(dist).map(k => ({ k, sec: dist[k] }));
      const allSec = entries.reduce((a, b) => a + b.sec, 0);
      const arr = entries.sort((a, b) => b.sec - a.sec).slice(0, 5);
      if (!arr.length) {
        top.innerHTML = '<div class="dist-empty">从这一版开始，切走时被记下的软件会出现在这里。完成一次专注就能看到排行。</div>';
      } else {
        top.innerHTML = '<div class="dist-title">最常切走的软件</div>' + arr.map(x => {
          const pct = allSec ? Math.round(x.sec / allSec * 100) : 0;
          const mins = Math.max(1, Math.round(x.sec / 60));
          return `<div class="dist-row"><span class="dist-name">${escapeHtml(appLabel(x.k))}</span><span class="dist-bar"><i style="width:${pct}%"></i></span><span class="dist-val">${mins} 分钟</span></div>`;
        }).join('');
      }
    }
    renderBestRecipe();
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function getWeekSessions() {
    const end = todayStr();
    const start = addDays(end, -6);
    return (app.data.sessions || []).filter(s => s.date >= start && s.date <= end)
      .sort((a, b) => (a.date + (a.startTime || '')).localeCompare(b.date + (b.startTime || '')));
  }

  function exportWeekCSV() {
    const rows = getWeekSessions();
    if (!rows.length) { showToast('最近 7 天还没有专注记录', 'warning'); return; }
    const esc = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const head = ['日期', '开始时间', '时长(分钟)', '分类', '关联任务', '质量分', '分心秒数', '离开秒数', '离开次数', '分心来源'];
    const lines = rows.map(s => {
      const todo = s.todoId ? (app.data.todos || []).find(t => t.id === s.todoId) : null;
      const detail = s.distractionByApp || {};
      const apps = Object.keys(detail).map(k => appLabel(k) + ' ' + Math.round(detail[k] / 60) + '分').join('；');
      return [s.date, (s.startTime || '').slice(11, 16) || '', s.durationMin || 0,
        s.category || '其他', todo ? todo.text : '', s.focusScore == null ? '' : s.focusScore,
        s.distractionSec || 0, s.idleSec || 0, s.idleCount || 0, apps].map(esc).join(',');
    });
    const csv = '\ufeff' + [head.map(esc).join(','), ...lines].join('\r\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'FocusNow-周报-' + todayStr() + '.csv');
    showToast('周报 CSV 已导出 ✓', 'success');
  }

  function exportWeekPNG() {
    const data = buildWeekNarrative();
    if (!data) { showToast('最近 7 天还没有可用数据', 'warning'); return; }
    const W = 900, H = 520, pad = 56;
    const canvas = document.createElement('canvas');
    canvas.width = W * 2; canvas.height = H * 2;
    const ctx = canvas.getContext('2d');
    ctx.scale(2, 2);
    const styles = getComputedStyle(document.body);
    const primary = styles.getPropertyValue('--primary').trim() || '#FF2E7E';
    const text = styles.getPropertyValue('--text').trim() || '#F5F5FA';
    const secondary = styles.getPropertyValue('--text-secondary').trim() || '#C0C0D0';
    const card = styles.getPropertyValue('--bg-card').trim() || '#282834';
    ctx.fillStyle = card; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = primary; ctx.fillRect(0, 0, W, 6);
    ctx.fillStyle = primary; ctx.font = '600 28px sans-serif';
    ctx.fillText('此刻 FocusNow · 本周回顾', pad, 66);
    ctx.fillStyle = secondary; ctx.font = '16px sans-serif';
    ctx.fillText(addDays(todayStr(), -6) + ' — ' + todayStr(), pad, 94);
    const wrapText = (str, maxWidth) => {
      let line = '', out = [];
      for (const ch of String(str)) {
        if (ctx.measureText(line + ch).width > maxWidth && line) { out.push(line); line = ch; }
        else line += ch;
      }
      if (line) out.push(line);
      return out;
    };
    ctx.fillStyle = text; ctx.font = '20px sans-serif';
    let y = 142;
    wrapText(data.text, W - pad * 2).forEach(line => { ctx.fillText(line, pad, y); y += 34; });
    y += 10;
    (data.chips || []).forEach(c => {
      const label = c.label + ' ' + c.value;
      const w = Math.min(W - pad * 2, ctx.measureText(label).width + 28);
      ctx.fillStyle = primary; ctx.globalAlpha = 0.16;
      ctx.fillRect(pad, y - 22, w, 34); ctx.globalAlpha = 1;
      ctx.fillStyle = text; ctx.font = '16px sans-serif';
      ctx.fillText(label, pad + 14, y);
      y += 46;
    });
    ctx.fillStyle = secondary; ctx.font = '14px sans-serif';
    ctx.fillText('数据仅保存在你的本机 · focusnow', pad, H - 28);
    canvas.toBlob(blob => {
      if (!blob) { showToast('图片生成失败', 'warning'); return; }
      downloadBlob(blob, 'FocusNow-周报-' + todayStr() + '.png');
      showToast('周报图片已导出 ✓', 'success');
    }, 'image/png');
  }

  function initInsightExports() {
    const png = $('#btn-export-week-png');
    if (png) png.addEventListener('click', exportWeekPNG);
    const csv = $('#btn-export-week-csv');
    if (csv) csv.addEventListener('click', exportWeekCSV);
  }

  /* 历史分数重算：先快照再改派生分，支持一键撤销 */
  const SCORE_SNAPSHOT_KEY = 'focusnow_score_recalc_snapshot_v114';
  function initScoreRecalcUI() {
    const btn = $('#btn-recalc-scores');
    const undo = $('#btn-undo-recalc');
    const syncButtons = () => {
      const done = !!(app.data.settings && app.data.settings.scoreRecalcV114);
      if (btn) { btn.textContent = done ? '已重算' : '重算'; btn.disabled = done; }
      if (undo) undo.style.display = done ? '' : 'none';
    };
    syncButtons();

    if (btn) btn.addEventListener('click', () => {
      const sessions = app.data.sessions || [];
      if (!sessions.length) { showToast('还没有专注记录', 'warning'); return; }
      const snapshot = JSON.stringify(app.data);
      try { localStorage.setItem(SCORE_SNAPSHOT_KEY, snapshot); } catch (e) { /* 容量不足时仍有主进程备份 */ }
      if (window.electronAPI && window.electronAPI.backupSave) {
        window.electronAPI.backupSave(snapshot).catch(() => {});
      }
      let changed = 0;
      sessions.forEach(s => {
        if (s.legacyFocusScore == null) s.legacyFocusScore = s.focusScore == null ? null : s.focusScore;
        const dSec = (typeof s.distractionSec === 'number') ? s.distractionSec : (s.distractions || 0) * 20;
        const next = computeFocusScore(s.durationMin || 0, s.distractions || 0, s.pauses || 0,
          dSec, s.idleSec || 0, s.idleCount || 0);
        if (s.focusScore !== next) { s.focusScore = next; changed++; }
      });
      if (!app.data.settings) app.data.settings = defaultData().settings;
      app.data.settings.scoreRecalcV114 = true;
      saveState(); syncButtons(); refresh();
      showToast(`已按统一口径重算 ${changed} 条记录，重算前的数据已备份 ✓`, 'success');
    });

    if (undo) undo.addEventListener('click', () => {
      let raw = null;
      try { raw = localStorage.getItem(SCORE_SNAPSHOT_KEY); } catch (e) { /* ignore */ }
      if (!raw) { showToast('找不到重算前的备份，无法撤销', 'warning'); return; }
      if (!window.confirm('撤销后恢复重算前的数据，确定吗？')) return;
      try {
        app.data = JSON.parse(raw);
        try { localStorage.removeItem(SCORE_SNAPSHOT_KEY); } catch (e) { /* ignore */ }
        saveState(); syncButtons(); refresh();
        showToast('已撤销重算 ✓', 'success');
      } catch (e) { showToast('备份文件损坏，撤销失败', 'warning'); }
    });
  }

  function renderMonthStats(year, month, filter) {
    const prefix = year + '-' + String(month + 1).padStart(2, '0');
    const monthSessions = app.data.sessions.filter(s => {
      if (!s.date.startsWith(prefix)) return false;
      if (filter === 'all') return true;
      if (s.category === filter) return true;
      if (s.todoId) {
        const todo = app.data.todos.find(t => t.id === s.todoId);
        return todo && todo.category === filter;
      }
      return false;
    });

    const totalFocus = monthSessions.reduce((a, s) => a + s.durationMin, 0);
    const pomodoro = monthSessions.filter(s => s.type === 'pomodoro' && s.phase === 'work').length;
    const monthEvents = app.data.events.filter(e => {
      if (!e.date.startsWith(prefix)) return false;
      return filter === 'all' || !e.category || e.category === filter;
    }).length;
    const monthTodos = app.data.todos.filter(t => {
      return t.completed && t.completedAt && t.completedAt.startsWith(prefix) &&
        (filter === 'all' || t.category === filter);
    }).length;

    // 计算日均和最佳
    const dailyMap = {};
    monthSessions.forEach(s => {
      dailyMap[s.date] = (dailyMap[s.date] || 0) + s.durationMin;
    });
    const dayCount = Object.keys(dailyMap).length;
    const avg = dayCount > 0 ? Math.round(totalFocus / dayCount) : 0;
    const best = Object.values(dailyMap).reduce((a, b) => Math.max(a, b), 0);

    $('#ms-focus-total').textContent = totalFocus;
    $('#ms-pomodoro').textContent = pomodoro;
    $('#ms-events').textContent = monthEvents;
    $('#ms-tasks').textContent = monthTodos;
    $('#ms-avg').textContent = avg;
    $('#ms-best').textContent = best;
  }

  /* ==========================================
     计时器引擎
     ========================================== */
  function initTimer() {
    const t = app.timer;
    if (t.mode === 'stopwatch') {
      t.remaining = 0; t.total = 0;
    } else if (t.mode === 'custom') {
      t.remaining = t.customMinutes * 60;
      t.total = t.customMinutes * 60;
    } else {
      const s = app.data.settings;
      const mins = t.phase === 'work' ? s.pomodoroWork : t.phase === 'shortBreak' ? s.pomodoroShortBreak : s.pomodoroLongBreak;
      t.remaining = mins * 60;
      t.total = mins * 60;
    }
    updateTimerDisplay();
  }

  function startTimer() {
    if (app.timer.running) return;
    app.timer.running = true;
    app.timer.startedAt = new Date().toISOString();
    app.timer.distractions = 0;
    app.timer.distractionSec = 0;
    app.timer.distractionByApp = {};
    app.timer.idleSec = 0;
    app.timer.idleCount = 0;
    const intentionEl = $('#intention-input');
    app.timer.intention = intentionEl ? (intentionEl.value || '').trim() : '';
    app.timer.pauses = 0;
    updateLiveDistractions();
    // 启动前台「分心应用」监控（仅桌面端 Windows 生效）：名单 + 豁免白名单
    if (window.electronAPI && window.electronAPI.startFocusMonitor) {
      window.electronAPI.startFocusMonitor(buildFgCfg());
    }
    // 启动离开检测：键鼠无动作超过阈值即计入分心
    if (idleEnabled() && window.electronAPI && window.electronAPI.startIdleMonitor) {
      window.electronAPI.startIdleMonitor(buildIdleCfg());
    }

    if (app.timer.mode === 'stopwatch') {
      app.timer.intervalId = setInterval(() => { app.timer.remaining++; updateTimerDisplay(); }, 1000);
    } else {
      app.timer.intervalId = setInterval(() => {
        app.timer.remaining--;
        if (app.timer.remaining <= 0) {
          app.timer.remaining = 0;
          updateTimerDisplay();
          timerComplete();
        } else {
          updateTimerDisplay();
          if (app.timer.remaining <= 5) playTickSound();
        }
      }, 1000);
    }
    updateTimerControls();
  }

  function pauseTimer() {
    if (!app.timer.running) return;
    app.timer.running = false;
    clearInterval(app.timer.intervalId);
    app.timer.intervalId = null;
    if (window.electronAPI && window.electronAPI.stopFocusMonitor) window.electronAPI.stopFocusMonitor();
    if (window.electronAPI && window.electronAPI.stopIdleMonitor) window.electronAPI.stopIdleMonitor();
    updateTimerControls();
  }

  function resetTimer() { pauseTimer(); initTimer(); }

  function toggleTimer() {
    if (app.timer.running) {
      app.timer.pauses = (app.timer.pauses || 0) + 1;
      pauseTimer();
    } else {
      startTimer();
    }
  }

  function skipPhase() {
    if (app.timer.mode === 'stopwatch') { resetTimer(); return; }
    pauseTimer();
    timerComplete(true);
  }

  function timerComplete(skipped) {
    closeShieldIfOpen();
    if (window.electronAPI && window.electronAPI.stopFocusMonitor) window.electronAPI.stopFocusMonitor();
    if (window.electronAPI && window.electronAPI.stopIdleMonitor) window.electronAPI.stopIdleMonitor();
    // 提示音由 announcePhaseEnd 统一播放（区分专注结束 / 休息结束），避免与旧提示音叠加

    const focusPhases = ['work', 'custom', 'stopwatch'];
    const isFocus = focusPhases.includes(app.timer.phase);
    const elapsedMin = Math.round((app.timer.total - app.timer.remaining) / 60);

    if (isFocus && elapsedMin > 0) {
      // 确定分类
      let category = '其他';
      if (app.timer.linkedTodoId) {
        const todo = app.data.todos.find(t => t.id === app.timer.linkedTodoId);
        if (todo) {
          category = todo.category || '其他';
          todo.focusedMin = (todo.focusedMin || 0) + elapsedMin;
        }
      }

      app.data.sessions.push({
        id: uid(), type: app.timer.mode, phase: app.timer.phase,
        date: todayStr(), startTime: app.timer.startedAt,
        endTime: new Date().toISOString(), durationMin: elapsedMin,
        todoId: app.timer.linkedTodoId || null, category,
        distractions: app.timer.distractions || 0,
        distractionSec: app.timer.distractionSec || 0,
        distractionByApp: Object.assign({}, app.timer.distractionByApp || {}),
        idleSec: app.timer.idleSec || 0,
        idleCount: app.timer.idleCount || 0,
        intention: app.timer.intention || '',
        pauses: app.timer.pauses || 0,
        focusScore: computeFocusScore(elapsedMin, app.timer.distractions || 0, app.timer.pauses || 0,
          app.timer.distractionSec || 0, app.timer.idleSec || 0, app.timer.idleCount || 0)
      });
      saveState();
      maybeBackup();
      renderFocusSummary(elapsedMin, app.timer.intention || '');
    }

    if (app.timer.mode === 'pomodoro' && !skipped) {
      if (app.timer.phase === 'work') {
        app.timer.pomodoroCount++;
        const s = app.data.settings;
        if (app.timer.pomodoroCount % s.pomodorosUntilLongBreak === 0) {
          app.timer.phase = 'longBreak';
          showToast('🍅 完成一个番茄！进入长休息', 'success');
        } else {
          app.timer.phase = 'shortBreak';
          showToast('🍅 专注完成！休息一下吧', 'success');
        }
      } else {
        app.timer.phase = 'work';
        showToast('休息结束，继续加油 💪', 'success');
      }
    } else if (app.timer.mode === 'custom' && !skipped) {
      app.timer.phase = 'custom'; // 由 announcePhaseEnd 统一弹出醒目提醒
    }

    initTimer();
    updateTimerControls();
    refresh();
    checkAchievements(true);
    renderGrowth();
    renderAchievements();

    if (!skipped) announcePhaseEnd(elapsedMin);
  }

  /* ---------- 专注质量采集与评分 ---------- */
  function buildFgCfg() {
    return { apps: app.data.distractionApps || [], allow: app.data.distractionAllow || [] };
  }
  function buildIdleCfg() {
    const s = app.data.settings || {};
    return { thresholdSec: s.idleThresholdSec || 30 };
  }
  const idleEnabled = () => !!(app.data.settings && app.data.settings.idleDetectEnabled !== false);

  // 评分以「分心停留时长占本次专注的比例」为主，而非切换次数：
  // 在微信待 10 分钟应远比瞄一眼 8 个窗口严重。老数据无时长字段时按每次 20 秒估算。
  // v1.19：键鼠无动作的「离开电脑」按时长并入分心占比，另按离开次数额外扣分。
  function computeFocusScore(min, distractions, pauses, distractionSec, idleSec, idleCount) {
    if (!min || min <= 0) return 0;
    const totalSec = Math.max(min * 60, 1);
    const dSec = (typeof distractionSec === 'number')
      ? distractionSec
      : (distractions || 0) * 20;
    const awaySec = Math.max(0, Number(idleSec) || 0);
    const ratio = Math.min(1, (dSec + awaySec) / totalSec);
    let score = 100 - ratio * 100 * 1.2;
    score -= Math.min(pauses || 0, 6) * 3;
    // 频繁离席比一次长离开更伤：每次扣 2 分，最多扣 12 分；没有离开时长则不扣
    const awayN = Math.max(0, Number(idleCount) || 0);
    if (awaySec > 0 && awayN > 0) score -= Math.min(12, awayN * 2);
    if (min < 10) score += 8; // 短会话适度放宽
    return Math.max(0, Math.min(100, Math.round(score)));
  }

  /* ---------- 游戏化：连续天数 / 等级 / 成就 ---------- */
  // 连续专注天数：从今天往前数（今天还没专注则宽容地从昨天起算）
  function computeStreak() {
    const days = new Set(app.data.sessions.filter(s => (s.durationMin || 0) > 0).map(s => s.date));
    if (!days.size) return 0;
    let streak = 0;
    let cursor = todayStr();
    if (!days.has(cursor)) cursor = addDays(cursor, -1);
    while (days.has(cursor)) {
      streak++;
      cursor = addDays(cursor, -1);
    }
    return streak;
  }

  function computeTotals() {
    let totalMin = 0;
    for (const s of app.data.sessions) totalMin += (s.durationMin || 0);
    return { totalMin, totalSessions: app.data.sessions.length };
  }

  // 等级阈值（累计专注分钟），Lv1 起；超出 Lv10 后每 1200 分钟升一级
  const LEVEL_XP = [0, 120, 360, 720, 1200, 1800, 2520, 3360, 4320, 5400];
  function levelThreshold(lv) {
    if (lv <= LEVEL_XP.length) return LEVEL_XP[lv - 1];
    return LEVEL_XP[LEVEL_XP.length - 1] + (lv - LEVEL_XP.length) * 1200;
  }
  function computeLevel(totalMin) {
    let level = 1;
    for (let i = 0; i < LEVEL_XP.length; i++) if (totalMin >= LEVEL_XP[i]) level = i + 1;
    if (totalMin >= LEVEL_XP[LEVEL_XP.length - 1]) {
      level = LEVEL_XP.length + Math.floor((totalMin - LEVEL_XP[LEVEL_XP.length - 1]) / 1200);
    }
    const floor = levelThreshold(level);
    const ceil = levelThreshold(level + 1);
    return { level, cur: totalMin - floor, need: ceil - floor };
  }

  // 成就定义：check 基于本地数据判定，零成本零依赖
  const ACHIEVEMENTS = [
    { id: 'first_focus', emoji: '🎯', name: '初次专注', desc: '完成第一次专注', check: () => app.data.sessions.some(s => (s.durationMin || 0) > 0) },
    { id: 'streak3', emoji: '🔥', name: '三日之约', desc: '连续专注 3 天', check: () => computeStreak() >= 3 },
    { id: 'streak7', emoji: '🌟', name: '一周不断', desc: '连续专注 7 天', check: () => computeStreak() >= 7 },
    { id: 'streak30', emoji: '💎', name: '月度冠军', desc: '连续专注 30 天', check: () => computeStreak() >= 30 },
    { id: 'hour10', emoji: '⏳', name: '十小时', desc: '累计专注满 10 小时', check: () => computeTotals().totalMin >= 600 },
    { id: 'hour50', emoji: '🌳', name: '专注森林', desc: '累计专注满 50 小时', check: () => computeTotals().totalMin >= 3000 },
    { id: 'hour100', emoji: '🏔', name: '百分专注', desc: '累计专注满 100 小时', check: () => computeTotals().totalMin >= 6000 },
    { id: 'deep90', emoji: '🧠', name: '深度沉浸', desc: '单次专注 ≥ 90 分钟', check: () => app.data.sessions.some(s => (s.durationMin || 0) >= 90) },
    { id: 'perfect100', emoji: '✨', name: '满分时刻', desc: '单次专注质量分 100', check: () => app.data.sessions.some(s => (s.focusScore || 0) === 100) },
    { id: 'week_full', emoji: '📅', name: '全勤一周', desc: '过去 7 天每天都有专注', check: () => { const t = todayStr(); const set = new Set(app.data.sessions.map(s => s.date)); for (let i = 0; i < 7; i++) if (!set.has(addDays(t, -i))) return false; return true; } },
    { id: 'clean_day', emoji: '🍃', name: '心无旁骛', desc: '单日 ≥3 次专注且零分心', check: () => { const byDate = {}; app.data.sessions.forEach(s => { if (!byDate[s.date]) byDate[s.date] = { n: 0, d: 0 }; byDate[s.date].n++; byDate[s.date].d += (s.distractions || 0) + (s.idleCount || 0); }); return Object.values(byDate).some(o => o.n >= 3 && o.d === 0); } },
    { id: 'early_bird', emoji: '🌅', name: '早起鸟', desc: '在 8:00 前开始过专注', check: () => app.data.sessions.some(s => { const h = s.startTime ? new Date(s.startTime).getHours() : 12; return h < 8; }) }
  ];

  function getUnlockedAchievements() {
    return ACHIEVEMENTS.filter(a => { try { return a.check(); } catch (e) { return false; } }).map(a => a.id);
  }

  // 同步已解锁成就；toastNew=true 时对新增项弹 toast
  function checkAchievements(toastNew) {
    const stored = new Set(app.data.unlockedAchievements || []);
    const before = stored.size;
    const newly = [];
    for (const a of ACHIEVEMENTS) {
      if (a.check() && !stored.has(a.id)) { stored.add(a.id); newly.push(a); }
    }
    app.data.unlockedAchievements = Array.from(stored);
    if (toastNew && newly.length) {
      newly.forEach((a, i) => setTimeout(() => showToast('🎖 解锁成就：' + a.name + ' ' + a.emoji, 'success'), 400 + i * 350));
      saveState();
    } else if (app.data.unlockedAchievements.length !== before) {
      saveState();
    }
    return newly;
  }

  function renderGrowth() {
    const streak = computeStreak();
    const { totalMin, totalSessions } = computeTotals();
    const lv = computeLevel(totalMin);
    const unlocked = getUnlockedAchievements().length;
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set('growth-level', 'Lv.' + lv.level);
    set('growth-streak', '🔥 连续 ' + streak + ' 天');
    set('growth-total', '累计专注 ' + (Math.round(totalMin / 60 * 10) / 10) + ' 小时 · ' + totalSessions + ' 次');
    set('growth-ach', '已解锁成就 ' + unlocked + ' / ' + ACHIEVEMENTS.length);
    const bar = document.getElementById('growth-bar');
    if (bar) {
      const pct = lv.need ? Math.min(100, Math.max(0, Math.round(lv.cur / lv.need * 100))) : 100;
      bar.style.width = pct + '%';
    }
    set('growth-bar-label', '距下一级还需 ' + Math.max(0, lv.need - lv.cur) + ' 分钟');
  }

  function renderAchievements() {
    const grid = document.getElementById('ach-grid');
    const count = document.getElementById('ach-count');
    if (!grid) return;
    const unlocked = new Set(getUnlockedAchievements());
    if (count) count.textContent = unlocked.size + ' / ' + ACHIEVEMENTS.length;
    const hint = document.getElementById('ach-hint');
    if (hint) {
      hint.textContent = unlocked.size === 0
        ? '✨ 完成第一次专注，即可解锁你的第一个成就'
        : (unlocked.size < 3 ? '✨ 好的开始！连续专注 3 天可解锁「三日之约」' : '');
    }
    grid.innerHTML = ACHIEVEMENTS.map(a => {
      const on = unlocked.has(a.id);
      return `<div class="ach-item${on ? '' : ' locked'}" title="${escapeHtml(a.desc)}">
        <div class="ach-emoji">${on ? a.emoji : '🔒'}</div>
        <div class="ach-name">${escapeHtml(a.name)}</div>
        <div class="ach-desc">${escapeHtml(a.desc)}</div>
      </div>`;
    }).join('');
  }


  function qualityIcon(score) {
    if (score >= 85) return '🟢';
    if (score >= 70) return '🔵';
    if (score >= 50) return '🟡';
    if (score >= 30) return '🟠';
    return '🔴';
  }

  function initFocusQuality() {
    const isFocusPhase = () => ['work', 'custom', 'stopwatch'].includes(app.timer.phase);
    const canCount = () => app.timer.running && isFocusPhase() && !app.shieldActive;
    const hasMonitor = !!(window.electronAPI && window.electronAPI.onFocusDistractionTime);
    const bumpApp = (name, sec) => {
      const k = normalizeAppKey(name);
      if (!app.timer.distractionByApp) app.timer.distractionByApp = {};
      app.timer.distractionByApp[k] = (app.timer.distractionByApp[k] || 0) + sec;
    };

    // 桌面端：主进程按「停留时长」累计，每 3 秒上报一次，切应用次数只作段数统计
    if (hasMonitor) {
      window.electronAPI.onFocusDistractionTime(info => {
        if (!canCount()) return;
        if (info && info.entered) app.timer.distractions = (app.timer.distractions || 0) + 1;
        const sec = (info && info.seconds) || 0;
        app.timer.distractionSec = (app.timer.distractionSec || 0) + sec;
        bumpApp(info && info.app, sec);
        updateLiveDistractions();
      });
    } else {
      // 浏览器预览环境无主进程监控，退化为失焦次数兜底（每次按 20 秒估算）
      let lastHidden = false;
      const bumpFallback = () => {
        if (!canCount() || floatWindowOpen) return;
        app.timer.distractions = (app.timer.distractions || 0) + 1;
        app.timer.distractionSec = (app.timer.distractionSec || 0) + 20;
        bumpApp('unknown', 20);
        updateLiveDistractions();
      };
      window.addEventListener('blur', bumpFallback);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden === lastHidden) return;
        lastHidden = document.hidden;
        if (document.hidden) bumpFallback();
      });
    }

    // 离开检测：系统级键鼠空闲，与「切走应用」检测并行，独立记时长与次数
    if (window.electronAPI && window.electronAPI.onFocusIdleTime) {
      window.electronAPI.onFocusIdleTime(info => {
        if (!canCount() || !idleEnabled()) return;
        const sec = (info && info.seconds) || 0;
        if (!sec) return;
        app.timer.idleSec = (app.timer.idleSec || 0) + sec;
        if (info && info.entered) app.timer.idleCount = (app.timer.idleCount || 0) + 1;
        bumpApp('away', sec);
        updateLiveDistractions();
      });
    }

    // 「刚才那段是正事」：一键把本次分心归零，避免误判污染质量分
    const clearBtn = document.getElementById('btn-clear-distraction');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        app.timer.distractions = 0;
        app.timer.distractionSec = 0;
        app.timer.distractionByApp = {};
        app.timer.idleSec = 0;
        app.timer.idleCount = 0;
        updateLiveDistractions();
        showToast('已把本次分心归零，这段不算 ✨', 'success');
      });
    }
  }

  // 专注页实时「本次分心」提示（时长为主口径）
  function updateLiveDistractions() {
    const el = document.getElementById('live-distractions');
    if (!el) return;
    const dSec = app.timer.distractionSec || 0;
    const iSec = app.timer.idleSec || 0;
    const iN = app.timer.idleCount || 0;
    const sec = dSec + iSec;
    const n = (app.timer.distractions || 0) + iN;
    const fmt = s => s >= 60
      ? Math.floor(s / 60) + ' 分' + (s % 60 ? ' ' + (s % 60) + ' 秒' : '')
      : s + ' 秒';
    const has = sec > 0 || n > 0;
    let text = '';
    if (has) {
      text = sec > 0 ? '本次分心 ' + fmt(sec) + '（' + n + ' 段）' : '本次分心 ' + n + ' 次';
      if (iSec > 0) text += ' · 其中离开 ' + fmt(iSec) + ' / ' + iN + ' 次';
    }
    el.textContent = text;
    el.classList.toggle('active', has);
    const btn = document.getElementById('btn-clear-distraction');
    if (btn) btn.style.display = has ? '' : 'none';
  }

  function updateTimerDisplay() {
    const t = app.timer;
    $('#timer-display').textContent = formatSecs(t.remaining);

    const circ = 2 * Math.PI * 100;
    const ring = $('#timer-ring-fill');
    if (t.mode === 'stopwatch') {
      ring.style.strokeDashoffset = 0;
    } else {
      const progress = t.total > 0 ? t.remaining / t.total : 1;
      ring.style.strokeDasharray = circ;
      ring.style.strokeDashoffset = circ * (1 - progress);
    }

    const labels = { work: '专注中', shortBreak: '短休息', longBreak: '长休息', custom: '自定义专注', stopwatch: '秒表运行中' };
    $('#timer-phase-label').textContent = t.running ? (labels[t.phase] || '进行中') : (t.remaining < t.total ? '已暂停' : '准备开始');

    $('.timer-hero').classList.toggle('break-mode', ['shortBreak', 'longBreak'].includes(t.phase));

    $$('.phase-chip').forEach(c => c.classList.toggle('active', c.dataset.phase === t.phase));

    // 同步首页当前专注位的实时显示
    if (typeof syncFocusNowRing === 'function') syncFocusNowRing();

    // 同步悬浮钟
    if (typeof updateFloatingDisplay === 'function') updateFloatingDisplay();

    // 向独立置顶悬浮窗广播计时状态
    broadcastFloatState();

    document.title = t.running && t.mode !== 'stopwatch'
      ? formatSecs(t.remaining) + ' · 此刻 FocusNow'
      : '此刻 FocusNow · 专注日程管理';
  }

  function updateTimerControls() {
    const icon = $('#btn-timer-icon');
    icon.innerHTML = app.timer.running
      ? '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>'
      : '<polygon points="6 3 20 12 6 21 6 3"/>';
    syncTrayState();
  }

  function setTimerMode(mode) {
    pauseTimer();
    app.timer.mode = mode;
    if (mode === 'pomodoro') {
      app.timer.phase = 'work';
      $('#phase-indicator').style.display = 'flex';
      $('#custom-duration').style.display = 'none';
    } else if (mode === 'custom') {
      app.timer.phase = 'custom';
      $('#phase-indicator').style.display = 'none';
      $('#custom-duration').style.display = 'block';
    } else {
      app.timer.phase = 'stopwatch';
      $('#phase-indicator').style.display = 'none';
      $('#custom-duration').style.display = 'none';
    }
    initTimer();
    $$('.mode-chip').forEach(c => c.classList.toggle('active', c.dataset.mode === mode));
  }

  function renderFocus() {
    const today = todayStr();
    const ts = app.data.sessions.filter(s => s.date === today);
    $('#fstat-today').textContent = ts.reduce((a, s) => a + s.durationMin, 0);
    $('#fstat-pomodoro').textContent = ts.filter(s => s.type === 'pomodoro' && s.phase === 'work').length;
    $('#fstat-sessions').textContent = ts.length;

    let streak = 0, cd = today;
    while (app.data.sessions.some(s => s.date === cd)) { streak++; cd = addDays(cd, -1); }
    $('#fstat-streak').textContent = streak;

    // 今日专注质量
    const avgQuality = ts.length ? Math.round(ts.reduce((a, s) => a + (s.focusScore || 0), 0) / ts.length) : 0;
    const qEl = $('#focus-quality');
    if (qEl) {
      if (ts.length) {
        const stars = avgQuality >= 85 ? '★★★★★' : avgQuality >= 70 ? '★★★★☆' : avgQuality >= 50 ? '★★★☆☆' : avgQuality >= 30 ? '★★☆☆☆' : '★☆☆☆☆';
        qEl.innerHTML = `<span class="fq-label">今日专注质量</span><span class="fq-stars">${stars}</span><span class="fq-score">${avgQuality}</span>`;
      } else {
        qEl.innerHTML = '<span class="fq-label">今日专注质量</span><span class="fq-hint">还没有专注记录</span>';
      }
    }

    updateTimerDisplay();
    updateTimerControls();
  }

  function renderFocusTodoSelect() {
    const sel = $('#focus-todo-select');
    const todos = app.data.todos.filter(t => !t.completed);
    sel.innerHTML = '<option value="">— 不关联任务 —</option>' +
      todos.map(t => `<option value="${t.id}" ${app.timer.linkedTodoId === t.id ? 'selected' : ''}>${escapeHtml(t.title)}</option>`).join('');
  }

  /* ==========================================
     弹窗
     ========================================== */
  function openModal(id) {
    $('#' + id).classList.add('show');
    document.body.style.overflow = 'hidden';
  }

  function closeModal(id) {
    $('#' + id).classList.remove('show');
    document.body.style.overflow = '';
  }

  function closeAllModals() {
    $$('.modal-overlay').forEach(m => m.classList.remove('show'));
    document.body.style.overflow = '';
  }

  /* ==========================================
     刷新
     ========================================== */
  function refresh() {
    const v = app.ui.currentView;
    if (v === 'today') renderToday();
    else if (v === 'todos') renderTodos();
    else if (v === 'schedule') renderSchedule();
    else if (v === 'calendar') renderCalendar();
    else if (v === 'focus') renderFocus();
    syncTrayState();
  }

  /* ==========================================
     事件绑定
     ========================================== */
  function bindEvents() {
    // 导航（侧边栏 + 底部栏 + 侧边栏设置按钮）
    $$('.sidebar-item, .nav-item, .sidebar-settings-btn').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    $$('[data-goto]').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.dataset.goto));
    });

    // 通知
    $('#btn-notify').addEventListener('click', requestNotifPermission);

    // 待办筛选
    $$('#todo-filters .filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        $$('#todo-filters .filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        app.ui.todoFilter = chip.dataset.filter;
        renderTodos();
      });
    });

    // 添加待办
    $('#btn-add-todo').addEventListener('click', () => {
      $('#form-todo').reset();
      $('#todo-due').value = todayStr();
      openModal('modal-todo');
      setTimeout(() => $('#todo-title').focus(), 100);
    });

    $('#form-todo').addEventListener('submit', e => {
      e.preventDefault();
      addTodo({
        title: $('#todo-title').value.trim(), desc: $('#todo-desc').value.trim(),
        priority: $('#todo-priority').value, category: $('#todo-category').value,
        due: $('#todo-due').value, estimatedMin: parseInt($('#todo-est').value, 10) || 25,
        repeat: $('#todo-repeat') ? $('#todo-repeat').value : 'none'
      });
      closeModal('modal-todo');
      refresh();
    });

    // 编辑待办
    $('#form-edit-todo').addEventListener('submit', e => {
      e.preventDefault();
      updateTodo($('#edit-todo-id').value, {
        title: $('#edit-todo-title').value.trim(), description: $('#edit-todo-desc').value.trim(),
        priority: $('#edit-todo-priority').value, category: $('#edit-todo-category').value,
        due: $('#edit-todo-due').value, estimatedMin: parseInt($('#edit-todo-est').value, 10) || 25,
        repeat: $('#edit-todo-repeat') ? $('#edit-todo-repeat').value : 'none'
      });
      closeModal('modal-edit-todo');
      refresh();
    });

    $('#btn-delete-todo').addEventListener('click', () => {
      if (confirm('确定删除这个任务吗？')) {
        deleteTodo($('#edit-todo-id').value);
        closeModal('modal-edit-todo');
        refresh();
      }
    });

    // 待办点击委托
    function todoClickHandler(e) {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action, id = el.dataset.id;

      if (action === 'toggle') return toggleTodo(id);
      if (action === 'focus') {
        const todo = app.data.todos.find(t => t.id === id);
        if (todo) {
          app.timer.linkedTodoId = id;
          setTimerMode('pomodoro');
          switchView('focus');
          startTimer();
          showToast(`开始专注：${todo.title}`, 'success');
        }
      }
      if (action === 'edit') {
        const todo = app.data.todos.find(t => t.id === id);
        if (todo) {
          $('#edit-todo-id').value = todo.id;
          $('#edit-todo-title').value = todo.title;
          $('#edit-todo-desc').value = todo.description || '';
          $('#edit-todo-priority').value = todo.priority;
          $('#edit-todo-category').value = todo.category;
          $('#edit-todo-due').value = todo.due || '';
          $('#edit-todo-est').value = todo.estimatedMin || 25;
          if ($('#edit-todo-repeat')) $('#edit-todo-repeat').value = todo.repeat || 'none';
          openModal('modal-edit-todo');
        }
      }
    }

    $('#todo-list').addEventListener('click', todoClickHandler);
    $('#today-todos').addEventListener('click', todoClickHandler);

    // 添加日程
    $('#btn-add-event').addEventListener('click', () => {
      $('#form-event').reset();
      $('#event-date').value = app.ui.scheduleDate;
      const now = new Date();
      const h = String(now.getHours()).padStart(2, '0');
      const m = String(Math.ceil(now.getMinutes() / 30) * 30 % 60).padStart(2, '0');
      const hh = m === '00' && now.getMinutes() > 29 ? String(Math.min(23, now.getHours() + 1)).padStart(2, '0') : h;
      $('#event-start').value = hh + ':' + m;
      $('#event-end').value = String(Math.min(23, parseInt(hh, 10) + 1)).padStart(2, '0') + ':' + m;
      openModal('modal-event');
      setTimeout(() => $('#event-title').focus(), 100);
    });

    $('#form-event').addEventListener('submit', e => {
      e.preventDefault();
      addEvent({
        title: $('#event-title').value.trim(), date: $('#event-date').value,
        start: $('#event-start').value, end: $('#event-end').value,
        repeat: $('#event-repeat').value, reminder: parseInt($('#event-reminder').value, 10),
        notes: $('#event-notes').value.trim(), category: $('#event-category').value
      });
      closeModal('modal-event');
      refresh();
    });

    // 日期导航
    $('#btn-prev-day').addEventListener('click', () => {
      app.ui.scheduleDate = addDays(app.ui.scheduleDate, -1);
      renderSchedule();
    });
    $('#btn-next-day').addEventListener('click', () => {
      app.ui.scheduleDate = addDays(app.ui.scheduleDate, 1);
      renderSchedule();
    });
    $('#btn-today-jump').addEventListener('click', () => {
      app.ui.scheduleDate = todayStr();
      renderSchedule();
    });

    // 日程事件删除
    $('#timeline').addEventListener('click', e => {
      const el = e.target.closest('.timeline-event');
      if (el && confirm('删除这个日程？')) deleteEvent(el.dataset.eventId);
    });

    // ===== 日历 =====
    $('#cal-prev').addEventListener('click', () => {
      app.ui.calendarMonth--;
      if (app.ui.calendarMonth < 0) { app.ui.calendarMonth = 11; app.ui.calendarYear--; }
      renderCalendar();
    });

    $('#cal-next').addEventListener('click', () => {
      app.ui.calendarMonth++;
      if (app.ui.calendarMonth > 11) { app.ui.calendarMonth = 0; app.ui.calendarYear++; }
      renderCalendar();
    });

    // 日历分类筛选
    $$('#cal-filters .filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        $$('#cal-filters .filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        app.ui.calFilter = chip.dataset.cat;
        renderCalendar();
      });
    });

    // 日历点击日期
    $('#calendar-grid').addEventListener('click', e => {
      const day = e.target.closest('.cal-day[data-date]');
      if (!day) return;
      app.ui.calendarSelected = day.dataset.date;
      renderCalendar();
    });

    // ===== 计时器 =====
    $$('.mode-chip').forEach(chip => {
      chip.addEventListener('click', () => setTimerMode(chip.dataset.mode));
    });

    $$('.phase-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        if (app.timer.mode !== 'pomodoro') return;
        pauseTimer();
        app.timer.phase = chip.dataset.phase;
        initTimer();
      });
    });

    $$('.dur-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        $$('.dur-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        app.timer.customMinutes = parseInt(btn.dataset.min, 10);
        if (app.timer.mode === 'custom') initTimer();
      });
    });

    $('#btn-timer-toggle').addEventListener('click', toggleTimer);
    $('#btn-timer-reset').addEventListener('click', resetTimer);
    $('#btn-timer-skip').addEventListener('click', skipPhase);

    $('#focus-todo-select').addEventListener('change', e => {
      app.timer.linkedTodoId = e.target.value || null;
    });

    // ===== 安排台事件 =====
    // 点击「安排」按钮 / 点击待安排项
    document.addEventListener('click', e => {
      const btn = e.target.closest('.desk-item-btn');
      if (btn && btn.dataset.arrangeType) {
        openArrangeModal(btn.dataset.arrangeType, btn.dataset.arrangeId);
        return;
      }
      const unBtn = e.target.closest('[data-unarrange]');
      if (unBtn) {
        unarrange(unBtn.dataset.unarrange);
        return;
      }
    });

    // 快速时间选择
    $$('.quick-time-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        $$('.quick-time-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        const hours = parseFloat(chip.dataset.hours);
        const start = $('#arrange-start').value;
        if (start) {
          const [h, m] = start.split(':').map(Number);
          const endMin = h * 60 + m + hours * 60;
          $('#arrange-end').value = `${String(Math.floor(endMin / 60) % 24).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
        }
      });
    });

    // 确认安排
    $('#btn-arrange-confirm').addEventListener('click', confirmArrange);

    // ===== 每日打卡事件 =====
    const addDailyBtn = $('#btn-add-daily');
    if (addDailyBtn) {
      addDailyBtn.addEventListener('click', () => {
        $('#daily-title').value = '';
        $('#daily-category').value = '设计';
        $$('.emoji-opt').forEach(b => b.classList.remove('active'));
        const first = $('.emoji-opt');
        if (first) first.classList.add('active');
        openModal('modal-daily');
        setTimeout(() => $('#daily-title').focus(), 100);
      });
    }

    // Emoji 选择
    document.querySelectorAll('.emoji-opt').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.emoji-opt').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    // 保存每日打卡
    const dailySaveBtn = $('#btn-daily-save');
    if (dailySaveBtn) {
      dailySaveBtn.addEventListener('click', () => {
        const title = $('#daily-title').value.trim();
        if (!title) { showToast('请输入打卡项目', 'warning'); return; }
        const category = $('#daily-category').value;
        const emoji = ($('.emoji-opt.active') || {}).dataset?.emoji || '✏️';
        addDailyTodo(title, category, emoji);
        closeModal('modal-daily');
        renderDailyCheckin();
      });
    }

    // 每日打卡点击事件（勾选/删除）
    document.addEventListener('click', e => {
      const check = e.target.closest('[data-action="toggle-daily"]');
      if (check) {
        toggleDaily(check.dataset.id);
        return;
      }
      const del = e.target.closest('[data-delete-daily]');
      if (del) {
        deleteDaily(del.dataset.deleteDaily);
        return;
      }
    });

    // 弹窗关闭
    $$('.modal-close').forEach(btn => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    $$('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', e => { if (e.target === overlay) closeAllModals(); });
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAllModals(); });
  }

  /* ==========================================
     皮肤系统
     ========================================== */
  const themes = {
    pinkblack: {
      name: '粉黑', desc: '暗夜玫瑰',
      swatches: ['#FF2E7E', '#282834', '#FF8FAB', '#0A0A0E', '#3DDC91']
    },
    candy: {
      name: 'Candy Pop', desc: '糖果汽水',
      swatches: ['#0B63C8', '#3D86E8', '#D6247C', '#00875A', '#E11D48']
    },
    midnight: {
      name: 'Midnight', desc: '夜间数字世界',
      swatches: ['#E58BB9', '#303C68', '#F1CF76', '#72C9C0', '#9890ED']
    },
    matcha: {
      name: 'Matcha', desc: '抹茶甜品',
      swatches: ['#227A3E', '#4CA168', '#C2702A', '#0B7A4B', '#D0432C']
    },
    strawberry: {
      name: 'Strawberry', desc: '草莓奶油',
      swatches: ['#D81B60', '#EC5A8C', '#8E24AA', '#00875A', '#E53935']
    },
    ocean: {
      name: 'Ocean', desc: '深海蓝',
      swatches: ['#4FC3D9', '#7FE3C4', '#142A38', '#F2C56B', '#5FD9A8']
    },
    paper: {
      name: 'Paper', desc: '纸墨 · 浅色',
      swatches: ['#1157A6', '#4A83CE', '#B26A22', '#00795A', '#D0343C']
    },
    aurora: {
      name: 'Aurora', desc: '极光夜色',
      swatches: ['#A98BFF', '#66E3C0', '#221A3A', '#F2C56B', '#6ED7A8']
    }
  };

  /* ---- 自定义配色：从两个颜色派生整套界面色 ---- */
  const TAG_KEYS = ['工作', '学习', '生活', '健康', '其他', '设计', '绘制'];
  const CUSTOM_BASE_VARS = ['--primary', '--primary-light', '--primary-dark', '--on-primary',
    '--on-primary-soft', '--primary-glow', '--primary-pale', '--accent', '--accent-pale',
    '--on-accent', '--primary-rgb', '--accent-rgb',
    '--primary-ink', '--accent-ink', '--text', '--text-secondary', '--text-muted'];
  const TAG_VARS = TAG_KEYS.flatMap(k => ['--tag-bg-' + k, '--tag-fg-' + k]);
  const SEMANTIC_VARS = ['--success', '--success-pale', '--warning', '--warning-pale',
    '--danger', '--danger-pale'];
  const CUSTOM_VARS = CUSTOM_BASE_VARS.concat(TAG_VARS, SEMANTIC_VARS);
  const DEFAULT_CUSTOM = { primary: '#FF2E7E', accent: '#FF8FAB' };

  /* 着色范围：决定自定义颜色覆盖到多少界面 */
  const CUSTOM_SCOPES = {
    controls: { name: '仅控件', desc: '只有按钮、开关等控件用你的颜色，背景保持原样' },
    balanced: { name: '均衡', desc: '按钮 + 侧栏、卡片描边、分类标签、日历都跟着变色（推荐）' },
    full: { name: '沉浸', desc: '连背景、语义色、图表都染上你的颜色，整体感最强' }
  };
  function getCustomScope() {
    const v = localStorage.getItem('focusnow_custom_scope');
    return CUSTOM_SCOPES[v] ? v : 'balanced';
  }

  function hexToRgb(hex) {
    const h = String(hex || '').replace('#', '');
    const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
    if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
    const n = parseInt(full, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgbHex(r, g, b) {
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  }
  function mixHex(hex, target, ratio) {
    const c = hexToRgb(hex), t = hexToRgb(target);
    if (!c || !t) return hex;
    return rgbHex(c.r + (t.r - c.r) * ratio, c.g + (t.g - c.g) * ratio, c.b + (t.b - c.b) * ratio);
  }
  function hexRgba(hex, alpha) {
    const c = hexToRgb(hex);
    return c ? `rgba(${c.r},${c.g},${c.b},${alpha})` : hex;
  }
  function hexToHsl(hex) {
    const c = hexToRgb(hex);
    if (!c) return null;
    const r = c.r / 255, g = c.g / 255, b = c.b / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return { h: h * 360, s: s * 100, l: l * 100 };
  }
  function hslHex(h, s, l) {
    h = (((h % 360) + 360) % 360) / 360;
    s = Math.max(0, Math.min(100, s)) / 100;
    l = Math.max(0, Math.min(100, l)) / 100;
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const f = t => {
      t = (t + 1) % 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return rgbHex(f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255);
  }
  function relativeLum(hex) {
    const c = hexToRgb(hex);
    if (!c) return 0;
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function loadCustomColors() {
    try {
      const o = JSON.parse(localStorage.getItem('focusnow_custom_colors') || '{}');
      return {
        primary: hexToRgb(o.primary) ? o.primary : DEFAULT_CUSTOM.primary,
        accent: hexToRgb(o.accent) ? o.accent : DEFAULT_CUSTOM.accent
      };
    } catch (e) { return Object.assign({}, DEFAULT_CUSTOM); }
  }

  /* 分类标签：围绕主色色相展开，保证 7 类彼此可分辨，但整体跟着自定义颜色走 */
  const TAG_HUE_OFFSETS = {
    '工作': 0, '学习': 210, '生活': 140, '健康': 75, '其他': 280, '设计': 40, '绘制': 190
  };
  function deriveTagVars(root, p, a, dark) {
    const ph = hexToHsl(p) || { h: 330, s: 80, l: 55 };
    const ah = hexToHsl(a) || { h: 340, s: 80, l: 70 };
    const sat = Math.max(46, Math.min(88, ph.s));
    const satA = Math.max(46, Math.min(88, ah.s));
    TAG_KEYS.forEach(k => {
      // 「学习」用强调色，其余围绕主色色相旋转
      const useAccent = k === '学习';
      const hue = useAccent ? ah.h : ph.h + (TAG_HUE_OFFSETS[k] || 0);
      const s = useAccent ? satA : sat;
      const base = hslHex(hue, s, 55);
      if (dark) {
        root.style.setProperty('--tag-bg-' + k, hexRgba(base, 0.2));
        root.style.setProperty('--tag-fg-' + k, hslHex(hue, Math.min(92, s + 10), 80));
      } else {
        root.style.setProperty('--tag-bg-' + k, mixHex(base, '#ffffff', 0.82));
        root.style.setProperty('--tag-fg-' + k, hslHex(hue, Math.max(45, s - 10), 24));
      }
    });
  }

  /* 语义色：保留「绿=完成 / 橙=提醒 / 红=危险」的含义，只往主色靠拢一点，整体更统一 */
  function deriveSemanticVars(root, p) {
    const map = { success: '#3DDC91', warning: '#F0A830', danger: '#FF6B7A' };
    Object.keys(map).forEach(k => {
      const mixed = mixHex(map[k], p, 0.22);
      root.style.setProperty('--' + k, mixed);
      root.style.setProperty('--' + k + '-pale', hexRgba(mixed, 0.14));
    });
  }

  /* ---- 可读性守护：不管用户选什么颜色，文字都必须看得清 ---- */
  function contrastRatio(a, b) {
    const l1 = relativeLum(a), l2 = relativeLum(b);
    const hi = Math.max(l1, l2), lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }
  // 把 color 往「与 bg 相反的明度方向」推，直到对比度达标
  function ensureContrast(color, bg, min) {
    if (!hexToRgb(color) || !hexToRgb(bg)) return color;
    const toward = relativeLum(bg) > 0.45 ? '#000000' : '#FFFFFF';
    let c = color;
    for (let i = 0; i < 40 && contrastRatio(c, bg) < min; i++) c = mixHex(c, toward, 0.06);
    return c;
  }
  // 推算当前自定义配色下各表面的真实颜色（与 style.css 的 color-mix 规则保持一致）
  function estimateSurfaces(p, dark, scope) {
    const n = getTint();
    const faint = Math.min(1, n / 3 / 100);
    const soft = Math.min(1, n * 0.6 / 100);
    const surfPct = Math.min(20, Math.round(n * 0.9)) / 100;
    const base = dark
      ? { card: '#1D1D28', sidebar: '#0E0E16', soft: '#292938' }
      : { card: '#FFFFFF', sidebar: '#FAFBFD', soft: '#F4F5F9' };
    const card0 = mixHex(base.card, p, dark ? soft : faint);
    const sidebar0 = mixHex(base.sidebar, p, faint);
    // 均衡/沉浸档会在侧栏、卡片上再叠一层主色渐变
    const extra = scope === 'controls' ? 0 : surfPct;
    const sidebar = mixHex(sidebar0, p, extra);
    const card = scope === 'full' ? mixHex(card0, p, soft) : card0;
    return {
      card,
      sidebar,
      soft: mixHex(base.soft, p, soft),
      // 侧栏选中项：底色上再叠一层主色（均衡/沉浸 16%，仅控件档走 primary-pale 13%）
      active: mixHex(sidebar, p, scope === 'controls' ? 0.13 : 0.16),
      // 徽章类：primary-pale 叠在卡片上
      pale: mixHex(card, p, 0.13)
    };
  }
  // 同时对多个底色达标（取最苛刻的那个）
  function ensureContrastAll(color, bgs, min) {
    if (!hexToRgb(color)) return color;
    const list = bgs.filter(b => hexToRgb(b));
    if (!list.length) return color;
    const avgLight = list.reduce((s, b) => s + relativeLum(b), 0) / list.length > 0.45;
    const toward = avgLight ? '#000000' : '#FFFFFF';
    let c = color;
    for (let i = 0; i < 40; i++) {
      if (list.every(b => contrastRatio(c, b) >= min)) break;
      c = mixHex(c, toward, 0.06);
    }
    return c;
  }

  function applyCustomColors(c, scope) {
    const root = document.documentElement;
    const p = c.primary, a = c.accent;
    const sc = scope || getCustomScope();
    const dark = effectiveMode() === 'dark';
    const darkText = relativeLum(p) > 0.45;
    const pr = hexToRgb(p), ar = hexToRgb(a);
    root.style.setProperty('--primary', p);
    root.style.setProperty('--primary-light', mixHex(p, '#ffffff', 0.22));
    root.style.setProperty('--primary-dark', mixHex(p, '#000000', 0.18));
    root.style.setProperty('--on-primary', darkText ? '#1A1A1A' : '#FFFFFF');
    root.style.setProperty('--on-primary-soft', darkText ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.35)');
    root.style.setProperty('--primary-glow', hexRgba(p, 0.2));
    root.style.setProperty('--primary-pale', hexRgba(p, 0.13));
    root.style.setProperty('--accent', a);
    root.style.setProperty('--accent-pale', hexRgba(a, 0.13));
    root.style.setProperty('--on-accent', relativeLum(a) > 0.45 ? '#1A1A1A' : '#FFFFFF');
    if (pr) root.style.setProperty('--primary-rgb', pr.r + ',' + pr.g + ',' + pr.b);
    if (ar) root.style.setProperty('--accent-rgb', ar.r + ',' + ar.g + ',' + ar.b);

    // 主色/强调色当文字用时，必须在「染了主色的底」上仍然看得清
    const surf = estimateSurfaces(p, dark, sc);
    root.style.setProperty('--primary-ink', ensureContrastAll(p, [surf.active, surf.pale, surf.card], 4.5));
    root.style.setProperty('--accent-ink', ensureContrastAll(a, [mixHex(surf.card, a, 0.13), surf.card], 4.5));
    // 正文三档文字：底色被染浓后也要保住对比度（卡片与侧栏都要达标）
    const textBase = dark
      ? { '--text': '#F5F5FA', '--text-secondary': '#C0C0D0', '--text-muted': '#8888A0' }
      : { '--text': '#2C2C3C', '--text-secondary': '#5B5B70', '--text-muted': '#77758A' };
    Object.keys(textBase).forEach(k => {
      const fixed = ensureContrastAll(textBase[k], [surf.card, surf.sidebar, surf.soft], 4.5);
      if (fixed !== textBase[k]) root.style.setProperty(k, fixed);
      else root.style.removeProperty(k);
    });

    // 标签与语义色按范围决定是否跟随
    if (sc === 'controls') {
      TAG_VARS.concat(SEMANTIC_VARS).forEach(v => root.style.removeProperty(v));
    } else {
      deriveTagVars(root, p, a, dark);
      if (sc === 'full') deriveSemanticVars(root, p);
      else SEMANTIC_VARS.forEach(v => root.style.removeProperty(v));
    }
    root.setAttribute('data-custom', '1');
    root.setAttribute('data-custom-scope', sc);
  }
  function clearCustomColors() {
    CUSTOM_VARS.forEach(v => document.documentElement.style.removeProperty(v));
    document.documentElement.removeAttribute('data-custom');
    document.documentElement.removeAttribute('data-custom-scope');
  }

  /* 内置皮肤也要有可读的强调色墨色：强调色现在会当文字/描边用，
     直接用 --accent 在浅底上可能看不清，这里按当前明暗模式算一个达标版本。 */
  function syncAccentInk() {
    const root = document.documentElement;
    if (getTheme() === 'custom') return; // 自定义配色在 applyCustomColors 里已算过
    const raw = (getComputedStyle(root).getPropertyValue('--accent') || '').trim();
    if (!hexToRgb(raw)) return;
    const dark = effectiveMode() === 'dark';
    const card = dark ? '#1D1D28' : '#FFFFFF';
    const soft = dark ? '#292938' : '#F4F5F9';
    root.style.setProperty('--accent-ink', ensureContrastAll(raw, [card, soft, mixHex(card, raw, 0.13)], 4.5));
    root.style.setProperty('--on-accent', relativeLum(raw) > 0.45 ? '#1A1A1A' : '#FFFFFF');
  }

  /* ---- 明暗模式：与皮肤主色解耦，单独控制底色 ---- */
  const DARK_THEMES = ['pinkblack', 'midnight', 'ocean', 'aurora'];
  function getColorMode() {
    return localStorage.getItem('focusnow_mode') || 'auto';
  }
  function effectiveMode() {
    const m = getColorMode();
    if (m === 'light' || m === 'dark') return m;
    const key = getTheme();
    if (key === 'custom') return 'dark'; // 自定义配色默认深色底
    return DARK_THEMES.includes(key) ? 'dark' : 'light';
  }
  function syncModeUI() {
    const sel = $('#setting-color-mode');
    if (sel) sel.value = getColorMode();
    const eff = effectiveMode();
    $$('#custom-mode-picks button').forEach(b => b.classList.toggle('active', b.dataset.mode === eff));
    const sc = getCustomScope();
    $$('#custom-scope-picks button').forEach(b => b.classList.toggle('active', b.dataset.scope === sc));
    const desc = $('#custom-scope-desc');
    if (desc && CUSTOM_SCOPES[sc]) desc.textContent = CUSTOM_SCOPES[sc].desc;
  }
  function applyColorMode(mode, persist) {
    const v = (mode === 'light' || mode === 'dark') ? mode : 'auto';
    if (persist !== false) localStorage.setItem('focusnow_mode', v);
    document.documentElement.setAttribute('data-mode', effectiveMode());
    // 明暗变化会影响标签/语义色的派生结果，自定义主题需要重新算一遍
    if (getTheme() === 'custom') applyCustomColors(loadCustomColors());
    else syncAccentInk();
    syncModeUI();
  }
  function toggleColorMode() {
    const next = effectiveMode() === 'dark' ? 'light' : 'dark';
    applyColorMode(next);
    showToast(next === 'dark' ? '已切到深色模式 🌙' : '已切到浅色模式 ☀', 'success');
  }

  /* 背景色调：自定义主题单独一套（默认更浓、上限更高），其余皮肤沿用原来的 0-20% */
  const TINT_MAX = 20;
  const TINT_MAX_CUSTOM = 38;
  function tintKey() { return getTheme() === 'custom' ? 'focusnow_tint_custom' : 'focusnow_tint'; }
  function tintMax() { return getTheme() === 'custom' ? TINT_MAX_CUSTOM : TINT_MAX; }
  function getTint() {
    const raw = localStorage.getItem(tintKey());
    const def = getTheme() === 'custom' ? 18 : 7;
    if (raw === null || raw === '') return def;
    const v = parseInt(raw, 10);
    return isFinite(v) ? Math.max(0, Math.min(tintMax(), v)) : def;
  }
  function applyTint(v) {
    const n = Math.max(0, Math.min(tintMax(), Number(v) || 0));
    localStorage.setItem(tintKey(), String(n));
    const root = document.documentElement;
    root.style.setProperty('--tint-faint', Math.round(n / 3) + '%');
    root.style.setProperty('--tint-soft', Math.round(n * 0.6) + '%');
    root.style.setProperty('--tint', n + '%');
    // 强色调要封顶：底色染太浓会吃掉文字对比度
    root.style.setProperty('--tint-strong', Math.min(34, Math.round(n * 1.8)) + '%');
    // 侧栏/卡片这类「上面有正文」的大面积底，单独给一个更保守的上限
    root.style.setProperty('--tint-surface', Math.min(20, Math.round(n * 0.9)) + '%');
    const a = $('#setting-tint'), b = $('#custom-tint');
    if (a) { a.max = String(tintMax()); a.value = n; }
    if (b) { b.max = String(tintMax()); b.value = n; }
    const la = $('#tint-value'), lb = $('#custom-tint-value');
    if (la) la.textContent = n + '%';
    if (lb) lb.textContent = n + '%';
    // 色调变了，可读性守护要跟着重算
    if (getTheme() === 'custom') applyCustomColors(loadCustomColors());
    else syncAccentInk();
  }

  function applyTheme(key) {
    if (key === 'custom') {
      document.documentElement.setAttribute('data-theme', 'pinkblack');
      localStorage.setItem('focusnow_theme', 'custom');
      applyCustomColors(loadCustomColors());
    } else {
      if (!themes[key]) key = 'pinkblack';
      document.documentElement.setAttribute('data-theme', key);
      localStorage.setItem('focusnow_theme', key);
      clearCustomColors();
    }
    applyColorMode(getColorMode(), false);
    applyTint(getTint());
    renderThemeSelector();
    // 悬浮专注钟是独立窗口，主题色变了要主动推一次
    if (typeof broadcastFloatState === 'function') {
      try { broadcastFloatState(); } catch (e) { /* ignore */ }
    }
  }

  function getTheme() {
    return localStorage.getItem('focusnow_theme') || 'pinkblack';
  }

  function renderThemeSelector() {
    const bar = $('#theme-bar');
    if (!bar) return;
    const current = getTheme();
    const cc = loadCustomColors();
    bar.innerHTML = Object.entries(themes).map(([key, t]) =>
      `<button class="theme-card${key === current ? ' active' : ''}" data-theme-key="${key}">
        <div class="theme-swatches">${t.swatches.map(c => `<i style="background:${c}"></i>`).join('')}</div>
        <b>${t.name}</b><small>${t.desc}</small>
      </button>`
    ).join('') + `<button class="theme-card theme-card-custom${current === 'custom' ? ' active' : ''}" data-theme-key="custom">
        <div class="theme-swatches"><i style="background:${cc.primary}"></i><i style="background:${cc.accent}"></i><i style="background:${mixHex(cc.primary, '#ffffff', 0.25)}"></i><i style="background:${mixHex(cc.accent, '#ffffff', 0.3)}"></i></div>
        <b>自定义</b><small>自己调主色</small>
      </button>`;

    bar.querySelectorAll('[data-theme-key]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.themeKey;
        if (key === 'custom') {
          if (current !== 'custom') applyTheme('custom');
          openCustomThemeModal();
          return;
        }
        applyTheme(key);
        showToast('已切换到「' + themes[key].name + '」皮肤', 'success');
      });
    });
  }

  function openCustomThemeModal() {
    const c = loadCustomColors();
    const p = $('#custom-primary'), a = $('#custom-accent');
    if (p) p.value = c.primary;
    if (a) a.value = c.accent;
    customPreviewDirty = false;
    syncModeUI();
    previewCustomColors();
    openModal('modal-custom-theme');
  }

  /* 实时预览：拖动取色器时整个界面立刻跟着变，不等点「应用配色」 */
  let customPreviewDirty = false;
  function previewCustomColors() {
    const p = $('#custom-primary'), a = $('#custom-accent');
    const pv = (p && p.value) || DEFAULT_CUSTOM.primary;
    const av = (a && a.value) || DEFAULT_CUSTOM.accent;
    const box = $('#custom-preview');
    if (box) {
      box.style.background = pv;
      box.style.color = relativeLum(pv) > 0.45 ? '#1A1A1A' : '#FFFFFF';
      const dot = box.querySelector('.cp-dot');
      if (dot) dot.style.background = av;
    }
    const hp = $('#custom-primary-hex'), ha = $('#custom-accent-hex');
    if (hp) hp.textContent = pv.toUpperCase();
    if (ha) ha.textContent = av.toUpperCase();
    if (hexToRgb(pv) && hexToRgb(av)) {
      customPreviewDirty = true;
      applyCustomColors({ primary: pv, accent: av });
    }
  }
  /* 没点「应用」就关掉弹窗：把界面恢复到已保存的配色 */
  function revertCustomPreview() {
    if (!customPreviewDirty) return;
    customPreviewDirty = false;
    applyTheme(getTheme());
  }

  function initCustomThemeUI() {
    const p = $('#custom-primary'), a = $('#custom-accent');
    if (p) p.addEventListener('input', previewCustomColors);
    if (a) a.addEventListener('input', previewCustomColors);
    // 底色切换即时生效，让用户直接看到白天/黑夜的整体差别
    $$('#custom-mode-picks button').forEach(b => b.addEventListener('click', () => {
      applyColorMode(b.dataset.mode);
      customPreviewDirty = true;
    }));
    // 着色范围：决定自定义颜色覆盖到多少界面
    $$('#custom-scope-picks button').forEach(b => b.addEventListener('click', () => {
      localStorage.setItem('focusnow_custom_scope', b.dataset.scope);
      customPreviewDirty = true;
      applyCustomColors({
        primary: (p && p.value) || DEFAULT_CUSTOM.primary,
        accent: (a && a.value) || DEFAULT_CUSTOM.accent
      });
      syncModeUI();
    }));
    const customTint = $('#custom-tint');
    if (customTint) customTint.addEventListener('input', () => { customPreviewDirty = true; applyTint(customTint.value); });
    const apply = $('#btn-custom-theme-apply');
    if (apply) apply.addEventListener('click', () => {
      const colors = {
        primary: (p && p.value) || DEFAULT_CUSTOM.primary,
        accent: (a && a.value) || DEFAULT_CUSTOM.accent
      };
      localStorage.setItem('focusnow_custom_colors', JSON.stringify(colors));
      customPreviewDirty = false;
      applyTheme('custom');
      closeModal('modal-custom-theme');
      showToast('自定义配色已应用 🎨', 'success');
    });
    const reset = $('#btn-custom-theme-reset');
    if (reset) reset.addEventListener('click', () => {
      localStorage.setItem('focusnow_custom_colors', JSON.stringify(DEFAULT_CUSTOM));
      localStorage.removeItem('focusnow_custom_scope');
      if (p) p.value = DEFAULT_CUSTOM.primary;
      if (a) a.value = DEFAULT_CUSTOM.accent;
      previewCustomColors();
      syncModeUI();
      showToast('已恢复默认颜色，点「应用配色」生效', 'info');
    });
    // 关闭弹窗（✕ / 点遮罩 / Esc）时撤销未应用的预览
    const overlay = $('#modal-custom-theme');
    if (overlay) {
      overlay.addEventListener('click', e => { if (e.target === overlay) revertCustomPreview(); });
      const closeBtn = overlay.querySelector('.modal-close');
      if (closeBtn) closeBtn.addEventListener('click', revertCustomPreview);
    }
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      const ov = $('#modal-custom-theme');
      if (ov && ov.classList.contains('show')) revertCustomPreview();
    });
  }

  /* ==========================================
     设置系统
     ========================================== */
  function loadSettingsUI() {
    const s = app.data.settings;
    const $ = sel => document.querySelector(sel);

    const soundEl = $('#setting-sound');
    const notifyEl = $('#setting-notify');
    const goalEl = $('#setting-daily-goal');
    const workEl = $('#setting-pomo-work');
    const shortEl = $('#setting-pomo-short');
    const longEl = $('#setting-pomo-long');
    const peakEl = $('#setting-peak-remind');
    const shortcutsEl = $('#setting-shortcuts');
    const idleEl = $('#setting-idle-detect');
    const idleSecEl = $('#setting-idle-threshold');

    if (idleEl) idleEl.checked = s.idleDetectEnabled !== false;
    if (idleSecEl) {
      idleSecEl.value = s.idleThresholdSec || 30;
      idleSecEl.disabled = idleEl ? !idleEl.checked : false;
    }
    if (shortcutsEl) shortcutsEl.checked = s.shortcutsEnabled !== false;
    if (soundEl) soundEl.checked = s.soundEnabled !== false;
    if (notifyEl) notifyEl.checked = s.notifEnabled !== false;
    if (peakEl) peakEl.checked = s.peakRemindEnabled !== false;
    if (goalEl) goalEl.value = s.dailyFocusGoal || 120;
    if (workEl) workEl.value = s.pomodoroWork || 25;
    if (shortEl) shortEl.value = s.pomodoroShortBreak || 5;
    if (longEl) longEl.value = s.pomodoroLongBreak || 15;
    syncModeUI();
  }

  function bindSettingsEvents() {
    const $ = sel => document.querySelector(sel);

    // 音效开关
    const soundEl = $('#setting-sound');
    if (soundEl) soundEl.addEventListener('change', () => {
      app.data.settings.soundEnabled = soundEl.checked;
      saveState();
      showToast(soundEl.checked ? '音效已开启 🔊' : '音效已关闭', 'success');
    });

    // 系统通知开关（桌面端为原生 Windows 弹窗，无需授权）
    const notifyEl = $('#setting-notify');
    if (notifyEl) notifyEl.addEventListener('change', () => {
      app.data.settings.notifEnabled = notifyEl.checked;
      saveState();
      if (notifyEl.checked && !window.electronAPI && 'Notification' in window) {
        Notification.requestPermission().then(p => {
          showToast(p === 'granted' ? '通知已开启 🔔' : '浏览器拒绝了通知权限', p === 'granted' ? 'success' : 'warning');
        });
      } else {
        showToast(notifyEl.checked ? '系统弹窗已开启 🔔' : '系统弹窗已关闭', 'success');
      }
    });

    // 试听：让用户能立刻确认声音链路没坏
    const testSound = $('#btn-test-sound');
    if (testSound) testSound.addEventListener('click', () => {
      if (!app.data.settings.soundEnabled) {
        showToast('「提示音效」当前是关着的，先打开它再试听', 'warning');
        return;
      }
      playPhaseSound('focusEnd');
      showToast('已播放阶段结束提示音 🔊', 'success');
    });

    // 高效时段提醒开关
    const peakEl = $('#setting-peak-remind');
    if (peakEl) peakEl.addEventListener('change', () => {
      app.data.settings.peakRemindEnabled = peakEl.checked;
      saveState();
      if (!peakEl.checked) {
        const b = document.getElementById('peak-banner');
        if (b) b.hidden = true;
      }
      showToast(peakEl.checked ? '高效时段提醒已开启 ⏰' : '高效时段提醒已关闭', 'success');
    });

    // 全局快捷键（主进程持久化，渲染层只做开关与状态同步）
    const shortcutsEl = $('#setting-shortcuts');
    if (shortcutsEl) shortcutsEl.addEventListener('change', async () => {
      app.data.settings.shortcutsEnabled = shortcutsEl.checked;
      saveState();
      if (window.electronAPI && window.electronAPI.setShortcuts) {
        try { await window.electronAPI.setShortcuts(shortcutsEl.checked); } catch (e) { /* ignore */ }
      }
      showToast(shortcutsEl.checked ? '全局快捷键已开启 ⌨' : '全局快捷键已关闭', 'success');
    });

    // 明暗模式：独立于皮肤，单独控制底色
    const modeEl = $('#setting-color-mode');
    if (modeEl) modeEl.addEventListener('change', () => {
      applyColorMode(modeEl.value);
      showToast('明暗模式已更新 🌗', 'success');
    });
    const tintEl = $('#setting-tint');
    if (tintEl) tintEl.addEventListener('input', () => applyTint(tintEl.value));

    // 离开检测：开关与判定阈值，改动时同步主进程（正在计时才需要重启监控）
    const idleEl = $('#setting-idle-detect');
    const idleSecEl = $('#setting-idle-threshold');
    if (idleEl) idleEl.addEventListener('change', () => {
      app.data.settings.idleDetectEnabled = idleEl.checked;
      saveState();
      if (idleSecEl) idleSecEl.disabled = !idleEl.checked;
      if (!idleEl.checked) {
        if (window.electronAPI && window.electronAPI.stopIdleMonitor) window.electronAPI.stopIdleMonitor();
      } else if (app.timer.running && window.electronAPI && window.electronAPI.startIdleMonitor) {
        window.electronAPI.startIdleMonitor(buildIdleCfg());
      }
      showToast(idleEl.checked ? '离开检测已开启 🚶' : '离开检测已关闭', 'success');
    });
    if (idleSecEl) idleSecEl.addEventListener('change', () => {
      const v = Math.max(10, Math.min(300, parseInt(idleSecEl.value) || 30));
      idleSecEl.value = v;
      app.data.settings.idleThresholdSec = v;
      saveState();
      if (app.timer.running && idleEnabled() && window.electronAPI && window.electronAPI.startIdleMonitor) {
        window.electronAPI.startIdleMonitor(buildIdleCfg());
      }
      showToast('离开判定阈值已设为 ' + v + ' 秒', 'success');
    });

    // 每日目标
    const goalEl = $('#setting-daily-goal');
    if (goalEl) goalEl.addEventListener('change', () => {
      const v = Math.max(10, Math.min(999, parseInt(goalEl.value) || 120));
      goalEl.value = v;
      app.data.settings.dailyFocusGoal = v;
      saveState();
      showToast('每日目标已设为 ' + v + ' 分钟', 'success');
    });

    // 番茄钟设置
    [['#setting-pomo-work', 'pomodoroWork', 5, 120], ['#setting-pomo-short', 'pomodoroShortBreak', 1, 30], ['#setting-pomo-long', 'pomodoroLongBreak', 5, 60]].forEach(([sel, key, min, max]) => {
      const el = $(sel);
      if (el) el.addEventListener('change', () => {
        const v = Math.max(min, Math.min(max, parseInt(el.value) || min));
        el.value = v;
        app.data.settings[key] = v;
        saveState();
        showToast('设置已保存', 'success');
      });
    });

    // 数据导出
    const exportBtn = $('#btn-export-data');
    if (exportBtn) exportBtn.addEventListener('click', () => {
      const data = JSON.stringify(app.data, null, 2);
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'focusnow-backup-' + todayStr() + '.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('数据已导出 ✓', 'success');
    });

    // 数据导入
    const importBtn = $('#btn-import-data');
    if (importBtn) importBtn.addEventListener('click', () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json';
      input.onchange = e => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = ev => {
          try {
            const data = JSON.parse(ev.target.result);
            if (data && data.todos && data.events) {
              app.data = data;
              saveState();
              showToast('数据导入成功 ✓', 'success');
              refresh();
            } else {
              showToast('文件格式不正确', 'warning');
            }
          } catch (err) {
            showToast('文件解析失败', 'warning');
          }
        };
        reader.readAsText(file);
      };
      input.click();
    });

    // 清除数据
    const clearBtn = $('#btn-clear-data');
    if (clearBtn) clearBtn.addEventListener('click', () => {
      if (confirm('⚠️ 确定要清除所有数据吗？此操作不可恢复！')) {
        if (confirm('再次确认：真的要删除全部任务、日程和记录吗？')) {
          app.data = defaultData();
          saveState();
          showToast('所有数据已清除', 'warning');
          refresh();
        }
      }
    });
  }

  /* ==========================================
     分心应用名单（专注时前台检测）
     ========================================== */
  function initDistractionSettings() {
    const PRESETS = [
      { key: 'wechat', label: '微信' },
      { key: 'qq', label: 'QQ' },
      { key: 'chrome', label: 'Chrome' },
      { key: 'msedge', label: 'Edge' },
      { key: 'firefox', label: 'Firefox' },
      { key: 'steam', label: 'Steam' },
      { key: 'douyin', label: '抖音' },
      { key: 'bilibili', label: 'B站' }
    ];
    const presetKeys = PRESETS.map(p => p.key);
    const presetsEl = document.getElementById('distraction-presets');
    const customEl = document.getElementById('distraction-custom');
    const inputEl = document.getElementById('distraction-input');
    const addBtn = document.getElementById('distraction-add-btn');
    const allowEl = document.getElementById('distraction-allow');
    const allowInput = document.getElementById('distraction-allow-input');
    const allowAddBtn = document.getElementById('distraction-allow-add-btn');

    const syncToMain = () => {
      if (window.electronAPI && window.electronAPI.setDistractionApps) {
        window.electronAPI.setDistractionApps(buildFgCfg());
      }
    };

    const render = () => {
      const list = app.data.distractionApps || [];
      if (presetsEl) {
        presetsEl.innerHTML = PRESETS.map(p => {
          const on = list.includes(p.key);
          return `<button type="button" class="distraction-chip${on ? ' active' : ''}" data-key="${p.key}">${p.label}${on ? ' ✓' : ''}</button>`;
        }).join('');
      }
      if (customEl) {
        const custom = list.filter(k => !presetKeys.includes(k));
        customEl.innerHTML = custom.length
          ? custom.map(k => `<span class="distraction-custom-item" data-key="${escapeHtml(k)}">${escapeHtml(k)}<button type="button" class="distraction-remove" data-key="${escapeHtml(k)}" title="移除">×</button></span>`).join('')
          : '<span class="distraction-empty">（暂无自定义）</span>';
      }
      if (allowEl) {
        const allow = app.data.distractionAllow || [];
        allowEl.innerHTML = allow.length
          ? allow.map(k => `<span class="distraction-custom-item allow" data-key="${escapeHtml(k)}">${escapeHtml(k)}<button type="button" class="distraction-remove" data-key="${escapeHtml(k)}" title="移除">×</button></span>`).join('')
          : '<span class="distraction-empty">（暂无豁免，工作软件可加到这里）</span>';
      }
    };

    const togglePreset = (key) => {
      const list = app.data.distractionApps || [];
      const i = list.indexOf(key);
      if (i >= 0) list.splice(i, 1); else list.push(key);
      app.data.distractionApps = list;
      saveState(); render(); syncToMain();
    };
    const removeCustom = (key) => {
      app.data.distractionApps = (app.data.distractionApps || []).filter(k => k !== key);
      saveState(); render(); syncToMain();
    };
    const addCustom = () => {
      const v = (inputEl.value || '').trim().toLowerCase();
      if (!v) return;
      const list = app.data.distractionApps || [];
      if (!list.includes(v)) { list.push(v); app.data.distractionApps = list; saveState(); }
      inputEl.value = '';
      render(); syncToMain();
    };

    if (presetsEl) presetsEl.addEventListener('click', e => {
      const b = e.target.closest('[data-key]');
      if (b) togglePreset(b.getAttribute('data-key'));
    });
    if (customEl) customEl.addEventListener('click', e => {
      const b = e.target.closest('.distraction-remove');
      if (b) removeCustom(b.getAttribute('data-key'));
    });
    if (addBtn) addBtn.addEventListener('click', addCustom);
    if (inputEl) inputEl.addEventListener('keydown', e => { if (e.key === 'Enter') addCustom(); });

    const removeAllow = (key) => {
      app.data.distractionAllow = (app.data.distractionAllow || []).filter(k => k !== key);
      saveState(); render(); syncToMain();
    };
    const addAllow = () => {
      if (!allowInput) return;
      const v = (allowInput.value || '').trim().toLowerCase();
      if (!v) return;
      const list = app.data.distractionAllow || [];
      if (!list.includes(v)) { list.push(v); app.data.distractionAllow = list; saveState(); }
      allowInput.value = '';
      render(); syncToMain();
    };
    if (allowEl) allowEl.addEventListener('click', e => {
      const b = e.target.closest('.distraction-remove');
      if (b) removeAllow(b.getAttribute('data-key'));
    });
    if (allowAddBtn) allowAddBtn.addEventListener('click', addAllow);
    if (allowInput) allowInput.addEventListener('keydown', e => { if (e.key === 'Enter') addAllow(); });

    render();
    syncToMain();
  }

  /* ==========================================
     拖拽时间轴系统
     ========================================== */
  let dragMode = 'snap'; // snap | free | time
  let dragState = {
    active: false,
    eventId: null,
    startX: 0,
    startY: 0,
    origTop: 0,
    origLeft: 0
  };

  function initDragSystem() {
    // 模式切换
    document.querySelectorAll('[data-drag-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-drag-mode]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        dragMode = btn.dataset.dragMode;

        const labels = { snap: '📌 吸附拖拽模式', free: '🖐 自由拖拽模式', time: '⏱ 时间定位模式' };
        showToast(labels[dragMode] + ' 已启用', 'success');

        if (dragMode === 'time') {
          showToast('点击日程事件可直接编辑精确时间', 'warning');
        }
        renderSchedule();
      });
    });

    // 拖拽事件委托
    const timeline = $('#timeline');
    if (!timeline) return;

    timeline.addEventListener('mousedown', onDragStart);
    timeline.addEventListener('touchstart', onDragStart, { passive: false });
    document.addEventListener('mousemove', onDragMove);
    document.addEventListener('touchmove', onDragMove, { passive: false });
    document.addEventListener('mouseup', onDragEnd);
    document.addEventListener('touchend', onDragEnd);
  }

  function onDragStart(e) {
    const eventEl = e.target.closest('.timeline-event');
    if (!eventEl) return;

    if (dragMode === 'time') {
      // 时间定位模式：点击打开编辑
      const id = eventEl.dataset.eventId;
      const ev = app.data.events.find(x => x.id === id);
      if (ev) {
        const newStart = prompt('输入开始时间 (HH:MM):', ev.start);
        if (newStart && /^\d{1,2}:\d{2}$/.test(newStart)) {
          ev.start = newStart.padStart(5, '0');
          saveState();
          renderSchedule();
          showToast('时间已更新为 ' + ev.start, 'success');
        }
      }
      return;
    }

    e.preventDefault();
    const pos = e.touches ? e.touches[0] : e;
    dragState.active = true;
    dragState.eventId = eventEl.dataset.eventId;
    dragState.startX = pos.clientX;
    dragState.startY = pos.clientY;
    dragState.origTop = eventEl.offsetTop;
    dragState.origLeft = eventEl.offsetLeft;

    eventEl.classList.add('dragging');
  }

  function onDragMove(e) {
    if (!dragState.active) return;
    e.preventDefault();

    const pos = e.touches ? e.touches[0] : e;
    const dx = pos.clientX - dragState.startX;
    const dy = pos.clientY - dragState.startY;

    const eventEl = document.querySelector(`.timeline-event[data-event-id="${dragState.eventId}"]`);
    if (!eventEl) return;

    if (dragMode === 'free') {
      // 自由拖拽：像素级移动
      eventEl.style.transform = `translate(${dx}px, ${dy}px) scale(1.03)`;
      eventEl.style.opacity = '0.7';
    } else if (dragMode === 'snap') {
      // 吸附拖拽：吸附到 30 分钟网格
      const rowHeight = 56;
      const snapDy = Math.round(dy / (rowHeight / 2)) * (rowHeight / 2);
      eventEl.style.transform = `translate(0px, ${snapDy}px) scale(1.03)`;
      eventEl.style.opacity = '0.7';

      // 高亮最近的槽位
      highlightNearestSlot(eventEl, snapDy);
    }
  }

  function highlightNearestSlot(eventEl, dy) {
    document.querySelectorAll('.timeline-slot.drop-ready').forEach(s => s.classList.remove('drop-ready'));
    const rect = eventEl.getBoundingClientRect();
    const slots = document.querySelectorAll('.timeline-slot');
    let closest = null, closestDist = Infinity;

    slots.forEach(slot => {
      const slotRect = slot.getBoundingClientRect();
      const dist = Math.abs(slotRect.top - rect.top);
      if (dist < closestDist) { closestDist = dist; closest = slot; }
    });

    if (closest && closestDist < 40) {
      closest.classList.add('drop-ready');
    }
  }

  function onDragEnd(e) {
    if (!dragState.active) return;
    dragState.active = false;

    const eventEl = document.querySelector(`.timeline-event[data-event-id="${dragState.eventId}"]`);
    if (!eventEl) return;

    eventEl.classList.remove('dragging');
    eventEl.style.transform = '';
    eventEl.style.opacity = '';

    const ev = app.data.events.find(x => x.id === dragState.eventId);
    if (!ev) return;

    if (dragMode === 'snap') {
      // 根据拖拽距离计算新的时间
      const dy = (e.changedTouches ? e.changedTouches[0].clientY : e.clientY) - dragState.startY;
      const rowHeight = 56;
      const slotsMoved = Math.round(dy / (rowHeight / 2)) * 0.5; // 30分钟粒度

      const oldMinutes = parseInt(ev.start.split(':')[0], 10) * 60 + parseInt(ev.start.split(':')[1], 10);
      const newMinutes = Math.max(6 * 60, Math.min(23 * 60 + 30, oldMinutes + slotsMoved * 30));
      const h = Math.floor(newMinutes / 60);
      const m = newMinutes % 60;
      ev.start = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');

      if (ev.end) {
        const oldDur = parseInt(ev.end.split(':')[0], 10) * 60 + parseInt(ev.end.split(':')[1], 10) - oldMinutes;
        const endMin = Math.min(23 * 60 + 59, newMinutes + oldDur);
        ev.end = String(Math.floor(endMin / 60)).padStart(2, '0') + ':' + String(endMin % 60).padStart(2, '0');
      }

      saveState();
      renderSchedule();
      showToast('已移动到 ' + ev.start, 'success');
    } else if (dragMode === 'free') {
      // 自由模式：像素级精确计算时间，不吸附网格
      const dy = (e.changedTouches ? e.changedTouches[0].clientY : e.clientY) - dragState.startY;
      const rowHeight = 56;
      const minutesMoved = Math.round(dy * (60 / rowHeight)); // 精确到分钟，不吸附

      const oldMinutes = parseInt(ev.start.split(':')[0], 10) * 60 + parseInt(ev.start.split(':')[1], 10);
      const newMinutes = Math.max(6 * 60, Math.min(23 * 60 + 59, oldMinutes + minutesMoved));
      ev.start = String(Math.floor(newMinutes / 60)).padStart(2, '0') + ':' + String(newMinutes % 60).padStart(2, '0');

      if (ev.end) {
        const oldDur = parseInt(ev.end.split(':')[0], 10) * 60 + parseInt(ev.end.split(':')[1], 10) - oldMinutes;
        const endMin = Math.min(23 * 60 + 59, newMinutes + Math.max(1, oldDur));
        ev.end = String(Math.floor(endMin / 60)).padStart(2, '0') + ':' + String(endMin % 60).padStart(2, '0');
      }

      saveState();
      renderSchedule();
      showToast('已移动到 ' + ev.start, 'success');
    }

    document.querySelectorAll('.timeline-slot.drop-ready').forEach(s => s.classList.remove('drop-ready'));
  }

  /* ==========================================
     悬浮专注钟小组件
     ========================================== */
  let floatState = {
    mini: false,
    hidden: false,
    size: 'm', // s | m | l
    posX: null,
    posY: null
  };
  let floatWindowOpen = false; // 独立置顶悬浮窗是否打开

  /* ---------- 专注护盾 ---------- */
  let shieldOpen = false;

  function closeShieldIfOpen() {
    if (shieldOpen && window.electronAPI && window.electronAPI.closeShield) {
      window.electronAPI.closeShield();
    }
  }

  function initShield() {
    const btn = $('#btn-shield-toggle');
    if (btn) {
      btn.addEventListener('click', () => {
        if (!window.electronAPI || !window.electronAPI.openShield) {
          showToast('护盾模式仅桌面端可用（打包后的应用）', 'info');
          return;
        }
        if (shieldOpen) window.electronAPI.closeShield();
        else window.electronAPI.openShield();
      });
    }
    if (window.electronAPI && window.electronAPI.onShieldWindowState) {
      window.electronAPI.onShieldWindowState(open => {
        shieldOpen = !!open;
        app.shieldActive = shieldOpen;
        if (btn) {
          btn.classList.toggle('active', shieldOpen);
          const span = btn.querySelector('span');
          if (span) span.textContent = shieldOpen ? '护盾中' : '护盾';
        }
      });
    }
  }

  /* 设置分区折叠：默认折叠高级/次要分区，状态持久化到 localStorage */
  function initSettingsCollapse() {
    const KEY = 'fn_settings_collapsed';
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { saved = null; }
    const sections = document.querySelectorAll('.settings-section[data-collapse]');
    sections.forEach(sec => {
      const id = sec.id;
      const def = sec.dataset.defaultCollapsed === '1';
      const collapsed = (saved && Array.isArray(saved.closed)) ? (saved.closed.indexOf(id) !== -1) : def;
      sec.classList.toggle('collapsed', collapsed);
      const header = sec.querySelector('.settings-section-header');
      if (!header) return;
      header.addEventListener('click', () => {
        const nowCollapsed = !sec.classList.contains('collapsed');
        sec.classList.toggle('collapsed', nowCollapsed);
        const closed = Array.prototype.slice
          .call(document.querySelectorAll('.settings-section[data-collapse].collapsed'))
          .map(s => s.id);
        try { localStorage.setItem(KEY, JSON.stringify({ closed })); } catch (e) { /* ignore */ }
      });
    });
  }

  /* ---------- 自动本地备份 ---------- */
  let pendingRestore = null;

  function dataIsEmpty() {
    return !(app.data.sessions && app.data.sessions.length)
      && !(app.data.todos && app.data.todos.length)
      && !(app.data.events && app.data.events.length)
      && !(app.data.unlockedAchievements && app.data.unlockedAchievements.length);
  }

  function maybeBackup() {
    // 空数据绝不写备份，避免「数据已丢失」的状态覆盖掉最近一份可用备份
    if (dataIsEmpty()) return;
    let json;
    try { json = JSON.stringify(app.data); } catch (e) { return; }
    try {
      if (window.electronAPI && window.electronAPI.backupSave) {
        Promise.resolve(window.electronAPI.backupSave(json)).catch(() => {});
      } else {
        try { localStorage.setItem('focusnow_backup_mirror', json); } catch (e) { /* ignore */ }
      }
    } catch (e) { /* 备份失败绝不影响计时主流程 */ }
    try { localStorage.removeItem('fn_restore_dismissed'); } catch (e) { /* ignore */ }
  }

  async function initBackup() {
    const api = window.electronAPI;
    let list = [];
    if (api && api.backupList) {
      try { list = (await api.backupList()) || []; } catch (e) { list = []; }
    } else {
      let mirror = null;
      try { mirror = localStorage.getItem('focusnow_backup_mirror'); } catch (e) { /* ignore */ }
      if (mirror) list = [{ name: '本地镜像' }];
    }

    let dismissed = false;
    try { dismissed = localStorage.getItem('fn_restore_dismissed') === '1'; } catch (e) { /* ignore */ }

    if (dataIsEmpty() && list.length && !dismissed) {
      let raw = null;
      if (api && api.backupRead) {
        try { raw = await api.backupRead(list[0].name); } catch (e) { raw = null; }
      } else {
        try { raw = localStorage.getItem('focusnow_backup_mirror'); } catch (e) { /* ignore */ }
      }
      let parsed = null;
      try { parsed = raw ? JSON.parse(raw) : null; } catch (e) { /* ignore */ }
      if (parsed) {
        pendingRestore = parsed;
        const desc = $('#restore-desc');
        if (desc) {
          const dateTxt = /\d{4}-\d{2}-\d{2}/.test(list[0].name) ? list[0].name.match(/\d{4}-\d{2}-\d{2}/)[0] : '最近一次';
          desc.textContent = '找到 ' + dateTxt + ' 的本地备份：' + ((parsed.sessions || []).length) + ' 条专注记录、'
            + ((parsed.todos || []).length) + ' 个待办、' + ((parsed.events || []).length) + ' 条日程。'
            + '当前数据为空，是否恢复？';
        }
        openModal('modal-restore');
        // 避免恢复弹窗与首次启动引导叠加
        try { localStorage.setItem('fn_onboarded', '1'); } catch (e) { /* ignore */ }
        initOnboarding();
        return;
      }
    }
    maybeBackup();
    initOnboarding();
  }

  function initBackupUI() {
    const ok = $('#restore-confirm');
    if (ok) ok.addEventListener('click', () => {
      if (!pendingRestore) { closeModal('modal-restore'); return; }
      const base = defaultData();
      app.data = Object.assign(base, pendingRestore);
      if (!Array.isArray(app.data.distractionApps)) app.data.distractionApps = base.distractionApps;
      if (!Array.isArray(app.data.distractionAllow)) app.data.distractionAllow = [];
      if (!Array.isArray(app.data.unlockedAchievements)) app.data.unlockedAchievements = [];
      app.data.settings = Object.assign(base.settings, app.data.settings || {});
      saveState();
      maybeBackup();
      try { localStorage.removeItem('fn_restore_dismissed'); } catch (e) { /* ignore */ }
      closeModal('modal-restore');
      window.location.reload();
    });
    const skip = $('#restore-skip');
    if (skip) skip.addEventListener('click', () => {
      try { localStorage.setItem('fn_restore_dismissed', '1'); } catch (e) { /* ignore */ }
      closeModal('modal-restore');
    });
  }

  /* ---------- 新手引导 ---------- */
  const ONBOARD_STEPS = [
    { icon: '👋', title: '欢迎来到「此刻」', html: '<p>一个<b>全本地、零账号、零隐私顾虑</b>的专注与日程工具。</p><p>所有数据只存在你自己的电脑上：不联网、不上传、不需要注册。</p>' },
    { icon: '🍅', title: '三步上手', html: '<p><b>① 专注计时</b> —— 左侧「专注」页选好模式，点开始。</p><p><b>② 记下要做的事</b> —— 用「待办」与「日程」安放任务。</p><p><b>③ 自动沉淀</b> —— 每天的专注会汇成日历热力图、周报洞察与成就墙。</p>' },
    { icon: '🛡️', title: '让专注更纯粹', html: '<p>计时中可开<b>「护盾」</b>全屏挡住桌面干扰，或开<b>「悬浮钟」</b>——离开软件去做事也能看时间。</p><p>在设置里勾选<b>「分心应用」</b>名单：专注时切去刷微信会被如实记进专注质量分。</p>' },
    { icon: '🚀', title: '准备好了', html: '<p>完成第一次专注即可解锁首个成就，连续专注天数会点亮你的成长卡。</p><p>现在，开始你的第一次专注吧！</p>' }
  ];
  let onboardStep = 0;

  function renderOnboardStep() {
    const s = ONBOARD_STEPS[onboardStep];
    $('#onboard-icon').textContent = s.icon;
    $('#onboard-title').textContent = s.title;
    $('#onboard-body').innerHTML = s.html;
    $('#onboard-dots').innerHTML = ONBOARD_STEPS
      .map((_, i) => '<span class="onboard-dot' + (i === onboardStep ? ' active' : '') + '"></span>')
      .join('');
    const last = onboardStep === ONBOARD_STEPS.length - 1;
    $('#onboard-next').textContent = last ? '开始专注 →' : '下一步';
    $('#onboard-skip').style.display = last ? 'none' : '';
  }

  function showOnboard() {
    onboardStep = 0;
    renderOnboardStep();
    openModal('modal-onboard');
  }

  function initOnboarding() {
    $('#onboard-next').addEventListener('click', () => {
      if (onboardStep < ONBOARD_STEPS.length - 1) { onboardStep++; renderOnboardStep(); }
      else { closeModal('modal-onboard'); switchView('focus'); }
    });
    $('#onboard-skip').addEventListener('click', () => closeModal('modal-onboard'));
    const re = $('#btn-show-onboard');
    if (re) re.addEventListener('click', showOnboard);
    // 首次启动自动展示一次（看过即记，之后可从设置随时重看）
    if (!localStorage.getItem('fn_onboarded')) {
      try { localStorage.setItem('fn_onboarded', '1'); } catch (e) { /* ignore */ }
      showOnboard();
    }
  }

  function initFloatingWidget() {
    const widget = $('#floating-timer');
    const ball = $('#floating-ball');
    const panel = $('#floating-panel');
    const header = $('#floating-header');

    if (!widget) return;

    // 最小化按钮
    $('#float-minimize').addEventListener('click', () => {
      floatState.mini = true;
      widget.classList.add('mini');
    });

    // 关闭按钮（隐藏）
    $('#float-close').addEventListener('click', () => {
      floatState.hidden = true;
      widget.style.display = 'none';
      updateFloatToggleBtn();
      showToast('专注钟已隐藏', 'info');
    });

    // 悬浮钟开关按钮：打包环境下优先打开「可离开软件的独立置顶悬浮窗」，
    // 浏览器预览环境回退到内置小组件
    const toggleBtn = $('#btn-float-toggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        if (window.electronAPI && window.electronAPI.openFloat) {
          if (floatWindowOpen) window.electronAPI.closeFloat();
          else window.electronAPI.openFloat();
        } else {
          if (floatState.hidden) {
            floatState.hidden = false;
            widget.style.display = '';
            showToast('悬浮专注钟已开启', 'success');
          } else {
            floatState.hidden = true;
            widget.style.display = 'none';
            showToast('悬浮专注钟已隐藏', 'info');
          }
          updateFloatToggleBtn();
        }
      });
    }

    // 独立悬浮窗状态回调（开/关）— 同步按钮高亮
    if (window.electronAPI && window.electronAPI.onFloatWindowState) {
      window.electronAPI.onFloatWindowState((open) => {
        floatWindowOpen = open;
        const btn = $('#btn-float-toggle');
        if (btn) btn.classList.toggle('active', open);
      });
    }

    // 来自独立悬浮窗的控制指令 → 执行计时控制并回传状态
    if (window.electronAPI && window.electronAPI.onFloatCmd) {
      window.electronAPI.onFloatCmd((type) => {
        if (type === 'toggle') toggleTimer();
        else if (type === 'reset') resetTimer();
        else if (type === 'skip') skipPhase();
        broadcastFloatState();
      });
    }

    // 独立悬浮窗请求初始状态
    if (window.electronAPI && window.electronAPI.onFloatRequestState) {
      window.electronAPI.onFloatRequestState(() => broadcastFloatState());
    }

    // 计时控制
    $('#float-toggle').addEventListener('click', toggleTimer);
    $('#float-reset').addEventListener('click', resetTimer);
    $('#float-skip').addEventListener('click', skipPhase);

    // 尺寸控制
    $('#float-size-s').addEventListener('click', () => setFloatSize('s'));
    $('#float-size-m').addEventListener('click', () => setFloatSize('m'));
    $('#float-size-l').addEventListener('click', () => setFloatSize('l'));

    // 拖拽移动（区分点击和拖拽，避免拖完误触发展开）
    let isDragging = false, dragOffset = { x: 0, y: 0 };
    let dragStartX = 0, dragStartY = 0, hasDragged = false;

    function startDrag(e) {
      isDragging = true;
      hasDragged = false;
      const pos = e.touches ? e.touches[0] : e;
      dragStartX = pos.clientX;
      dragStartY = pos.clientY;
      const rect = widget.getBoundingClientRect();
      dragOffset.x = pos.clientX - rect.left;
      dragOffset.y = pos.clientY - rect.top;
      e.preventDefault();
    }

    function moveDrag(e) {
      if (!isDragging) return;
      e.preventDefault();
      const pos = e.touches ? e.touches[0] : e;

      // 判断是否真的在拖动（超过 5px）
      const dx = Math.abs(pos.clientX - dragStartX);
      const dy = Math.abs(pos.clientY - dragStartY);
      if (dx > 5 || dy > 5) hasDragged = true;

      let x = pos.clientX - dragOffset.x;
      let y = pos.clientY - dragOffset.y;

      // 边界限制
      const w = widget.offsetWidth;
      const h = widget.offsetHeight;
      x = Math.max(0, Math.min(window.innerWidth - w, x));
      y = Math.max(0, Math.min(window.innerHeight - h, y));

      widget.style.left = x + 'px';
      widget.style.top = y + 'px';
      widget.style.right = 'auto';
      widget.style.bottom = 'auto';
    }

    function endDrag(e) {
      if (isDragging && !hasDragged) {
        // 视为点击：小球点击展开
        if (widget.classList.contains('mini')) {
          floatState.mini = false;
          widget.classList.remove('mini');
        }
      }
      isDragging = false;
    }

    header.addEventListener('mousedown', startDrag);
    header.addEventListener('touchstart', startDrag, { passive: false });
    ball.addEventListener('mousedown', startDrag);
    ball.addEventListener('touchstart', startDrag, { passive: false });
    document.addEventListener('mousemove', moveDrag);
    document.addEventListener('touchmove', moveDrag, { passive: false });
    document.addEventListener('mouseup', endDrag);
    document.addEventListener('touchend', endDrag);
  }

  function updateFloatToggleBtn() {
    const btn = $('#btn-float-toggle');
    if (btn) btn.classList.toggle('active', !floatState.hidden);
  }

  function setFloatSize(size) {
    floatState.size = size;
    const panel = $('#floating-panel');
    panel.classList.remove('size-s', 'size-l');
    if (size === 's') panel.classList.add('size-s');
    if (size === 'l') panel.classList.add('size-l');

    // 更新按钮状态
    ['#float-size-s', '#float-size-m', '#float-size-l'].forEach(id => {
      const btn = $(id);
      btn.style.background = '';
      btn.style.color = '';
      btn.style.borderColor = '';
    });
    const activeBtn = $(`#float-size-${size}`);
    activeBtn.style.background = 'var(--primary-pale)';
    activeBtn.style.color = 'var(--primary)';
    activeBtn.style.borderColor = 'var(--primary)';
  }

  function showFloatingWidget() {
    floatState.hidden = false;
    const widget = $('#floating-timer');
    if (widget) widget.style.display = '';
    updateFloatToggleBtn();
  }

  function updateFloatingDisplay() {
    const display = $('#float-display');
    const phase = $('#float-phase');
    const ballTime = $('#ball-time');
    const ballLabel = $('#ball-label');
    const ballRing = $('#ball-ring-fill');
    const icon = $('#float-icon');

    if (!display) return;

    const t = app.timer;
    display.textContent = formatSecs(t.remaining);
    ballTime.textContent = formatSecs(t.remaining);

    const labels = { work: '专注中', shortBreak: '短休息', longBreak: '长休息', custom: '自定义专注', stopwatch: '秒表运行中' };
    const phaseText = t.running ? (labels[t.phase] || '进行中') : (t.remaining < t.total ? '已暂停' : '准备开始');
    phase.textContent = phaseText;
    ballLabel.textContent = labels[t.phase]?.slice(0, 2) || '专注';

    // 小球进度环
    if (t.total > 0 && t.mode !== 'stopwatch') {
      const progress = t.remaining / t.total;
      const circ = 2 * Math.PI * 32;
      ballRing.style.strokeDasharray = circ;
      ballRing.style.strokeDashoffset = circ * (1 - progress);
    }

    // 播放/暂停图标
    if (icon) {
      icon.innerHTML = t.running
        ? '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>'
        : '<polygon points="6 3 20 12 6 21 6 3"/>';
    }
  }

  /* 构建供独立悬浮窗使用的计时状态快照 */
  function buildFloatState() {
    const t = app.timer;
    const labels = { work: '专注中', shortBreak: '短休息', longBreak: '长休息', custom: '自定义', stopwatch: '秒表' };
    let themeColor = '';
    let accentColor = '';
    try {
      const cs = getComputedStyle(document.documentElement);
      themeColor = cs.getPropertyValue('--primary').trim();
      accentColor = cs.getPropertyValue('--accent').trim();
    } catch (e) { /* ignore */ }
    return {
      remaining: t.remaining,
      total: t.total,
      phase: t.phase,
      running: t.running,
      mode: t.mode,
      display: formatSecs(t.remaining),
      phaseText: t.running ? (labels[t.phase] || '进行中') : (t.remaining < t.total ? '已暂停' : '准备开始'),
      label: (labels[t.phase] || '专注').slice(0, 2),
      themeColor: themeColor || '#FF2E7E',
      accentColor: accentColor || '#FF8FAB'
    };
  }

  /* 把计时状态广播给独立悬浮窗（经由主进程中继） */
  function broadcastFloatState() {
    if (window.electronAPI && window.electronAPI.sendFloatState) {
      window.electronAPI.sendFloatState(buildFloatState());
    }
  }

  /* ==========================================
     窗口控制（✕ 关闭挂后台 / ⏻ 完全退出）
     ========================================== */
  function winCloseToBackground() {
    if (window.electronAPI && window.electronAPI.winHide) {
      window.electronAPI.winHide();
      showToast('已关闭到后台，程序继续运行 ⏳');
    } else {
      showToast('浏览器预览模式下无需关闭', 'warning');
    }
  }

  function winPowerOff() {
    const ok = window.confirm('完全关闭程序？\n计时将停止，数据已自动保存。');
    if (!ok) return;
    if (window.electronAPI && window.electronAPI.quitApp) {
      window.electronAPI.quitApp();
    } else {
      showToast('浏览器预览模式下无需退出', 'warning');
    }
  }

  function bindWindowControls() {
    document.querySelectorAll('[data-win]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.getAttribute('data-win');
        if (act === 'close') winCloseToBackground();
        else if (act === 'power') winPowerOff();
        else if (act === 'min' && window.electronAPI && window.electronAPI.winMin) window.electronAPI.winMin();
        else if (act === 'max' && window.electronAPI && window.electronAPI.winMax) window.electronAPI.winMax();
      });
    });
    // 非桌面端隐藏最小化/最大化按钮
    if (!window.electronAPI) {
      document.querySelectorAll('[data-win="min"], [data-win="max"]').forEach(b => {
        b.style.display = 'none';
      });
    }
  }

  /* ---------- 更新状态：侧栏 / 设置 / 托盘三处常驻入口共用 ---------- */
  let updatePending = null;        // { version, notes } 已下载待安装
  let updateFound = false;         // 发现有新版本
  let currentAppVersion = '';
  let openUpdateModalForPending = null; // 由 initUpdateUI 注入（renderModal 在其闭包内）
  let manualCheck = false;              // 区分「用户主动检查」与「启动自动检查」
  let checkTimeout = null;              // 主动检查的超时兜底：网络失败也要给用户反馈
  let downloadActive = false;           // 后台下载中（点侧栏可重开进度弹窗）

  function clearManualCheck() {
    manualCheck = false;
    if (checkTimeout) { clearTimeout(checkTimeout); checkTimeout = null; }
  }

  function refreshUpdateIndicators() {
    const badge = $('#sidebar-version');
    const txt = $('#sidebar-version-text');
    if (txt) txt.textContent = 'v' + (currentAppVersion || '—');
    if (badge) {
      badge.classList.toggle('has-update', updateFound && !updatePending);
      badge.classList.toggle('pending', !!updatePending);
      badge.title = updatePending
        ? 'v' + updatePending.version + ' 已下载，点此安装'
        : (updateFound ? '发现新版本，点此查看' : '当前版本 · 点击检查更新');
    }
    const btn = $('#btn-install-pending');
    if (btn) {
      btn.style.display = updatePending ? '' : 'none';
      if (updatePending) btn.textContent = '⬆ 安装 v' + updatePending.version + '（重启生效）';
    }
  }

  /* ---------- 托盘：上报今日专注与计时状态、接收菜单命令 ---------- */
  function syncTrayState() {
    if (!window.electronAPI || !window.electronAPI.setTrayState) return;
    const today = todayStr();
    const todayMin = (app.data.sessions || [])
      .filter(s => s.date === today)
      .reduce((a, s) => a + (s.durationMin || 0), 0);
    window.electronAPI.setTrayState({ todayMin, running: !!app.timer.running }).catch(() => {});
  }

  function initTrayBridge() {
    const api = window.electronAPI;
    syncTrayState();
    if (!api) return;
    if (api.onTrayCommand) {
      api.onTrayCommand(type => {
        if (type === 'toggle-timer') {
          toggleTimer();
          syncTrayState();
        } else if (type === 'install-update') {
          if (openUpdateModalForPending) openUpdateModalForPending();
        }
      });
    }
  }

  function initShortcutBridge() {
    const api = window.electronAPI;
    if (!api) return;
    // 主进程文件是开关的真源，启动时拉一次；老数据没有该字段时补默认值
    if (api.getShortcuts) {
      api.getShortcuts().then(r => {
        app.data.settings.shortcutsEnabled = r.enabled !== false;
        const el = document.querySelector('#setting-shortcuts');
        if (el) el.checked = app.data.settings.shortcutsEnabled;
      }).catch(() => {});
    }
    if (!api.onShortcutCommand) return;
    api.onShortcutCommand(type => {
      if (type !== 'toggle-timer') return;
      const wasRunning = !!app.timer.running;
      toggleTimer();
      syncTrayState();
      const msg = wasRunning ? '⏸ 已暂停专注' : '▶ 已开始专注';
      if (document.visibilityState === 'visible') showToast(msg, 'info');
      else if (api.showSystemNotification) api.showSystemNotification('此刻 FocusNow', msg).catch(() => {});
    });
  }

  function initIntention() {
    const input = $('#intention-input');
    const hint = $('#intention-hint');
    const clearBtn = $('#btn-clear-intention');
    const syncHint = () => {
      if (!hint) return;
      hint.textContent = app.timer.running
        ? '这段进行中，现在改的文字会计入本次'
        : '写一句话，结束时会被记进这段专注';
    };
    syncHint();
    if (input) input.addEventListener('input', () => {
      if (app.timer.running) app.timer.intention = (input.value || '').trim();
      syncHint();
    });
    if (clearBtn) clearBtn.addEventListener('click', () => {
      if (input) input.value = '';
      app.timer.intention = '';
      if (hint) hint.textContent = '已清空，下一句会更明确';
      showToast('意图已清空', 'info');
    });
  }

  function initReview() {
    const best = $('#review-best');
    const block = $('#review-block');
    const plan = $('#review-plan');
    const status = $('#review-status');
    const saved = $('#btn-save-review');
    const today = todayStr();
    const entry = (app.data.reviews || {})[today];
    if (best) best.value = entry ? (entry.best || '') : '';
    if (block) block.value = entry ? (entry.block || '') : '';
    if (plan) plan.value = entry ? (entry.plan || '') : '';
    const syncStatus = () => {
      if (!status) return;
      status.textContent = entry ? '已保存 · ' + (entry.savedAt || '').slice(11, 16) : '还没写';
    };
    syncStatus();
    if (saved) saved.addEventListener('click', () => {
      const data = {
        best: best ? (best.value || '').trim() : '',
        block: block ? (block.value || '').trim() : '',
        plan: plan ? (plan.value || '').trim() : '',
        savedAt: new Date().toISOString()
      };
      if (!data.best && !data.block && !data.plan) {
        showToast('三问至少写一问再保存 ✍️', 'warning');
        return;
      }
      app.data.reviews[today] = data;
      saveState();
      syncStatus();
      renderWeekReviews();
      showToast('今天的复盘已收好 🌙', 'success');
    });
  }

  function renderWeekReviews() {
    const wrap = $('#week-reviews');
    if (!wrap) return;
    const end = todayStr();
    const days = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));
    const reviews = app.data.reviews || {};
    const entries = days.filter(d => reviews[d]).map(d => ({ date: d, r: reviews[d] }));
    if (!entries.length) {
      wrap.innerHTML = '<div class="review-entry"><span>还没有复盘记录。在「今日」页面写下三问，一周后回看会很不一样。</span></div>';
      return;
    }
    wrap.innerHTML = entries.map(({ date, r }) => {
      const parts = [];
      if (r.best) parts.push('<b>专注：</b>' + escapeHtml(r.best));
      if (r.block) parts.push('<b>打断：</b>' + escapeHtml(r.block));
      if (r.plan) parts.push('<b>明天：</b>' + escapeHtml(r.plan));
      return `<div class="review-entry">${formatDateCN(date)} · ${parts.join('　')}</div>`;
    }).join('');
  }

  /* ==========================================
     v1.18 · 当前专注位
     ========================================== */
  function pickNextTask() {
    const today = todayStr();
    const now = nowHM();
    // 优先：正在进行的日程
    const ongoing = getEventsForDate(today).find(e => !e.completed && e.start <= now && (!e.end || e.end >= now));
    if (ongoing) return { kind: 'event', title: ongoing.title, sub: '日程进行中 · ' + ongoing.start, ref: ongoing };
    // 其次：下一个日程（2 小时内）
    const next = getEventsForDate(today).filter(e => !e.completed && e.start > now).sort((a, b) => a.start.localeCompare(b.start))[0];
    if (next) {
      const diff = minutesFromHM(next.start) - minutesFromHM(now);
      if (diff <= 120) return { kind: 'event', title: next.title, sub: diff + ' 分钟后开始 · ' + next.start, ref: next };
    }
    // 再其次：未完成待办，按优先级
    const rank = { high: 0, medium: 1, low: 2 };
    const todos = app.data.todos.filter(t => !t.completed)
      .sort((a, b) => (rank[a.priority] ?? 3) - (rank[b.priority] ?? 3));
    if (todos.length) {
      const t = todos[0];
      const label = t.priority === 'high' ? '高优先级' : t.priority === 'medium' ? '中优先级' : '待办';
      return { kind: 'todo', title: t.title, sub: label + (t.due ? ' · ' + (t.due === today ? '今天截止' : t.due) : ''), ref: t };
    }
    return null;
  }

  function renderFocusNow() {
    const card = $('#focus-now-card');
    if (!card) return;
    const t = app.timer;
    const eyebrow = $('#fnc-eyebrow');
    const headline = $('#fnc-headline');
    const detail = $('#fnc-detail');
    const actions = $('#fnc-actions');
    card.classList.toggle('is-running', !!t.running);

    if (t.running || t.remaining < t.total) {
      const isBreak = ['shortBreak', 'longBreak'].includes(t.phase);
      eyebrow.textContent = isBreak ? '此刻 · 休息中' : '此刻 · 正在专注';
      let title = t.intention || (t.linkedTodoId
        ? (app.data.todos.find(x => x.id === t.linkedTodoId) || {}).title
        : null) || (isBreak ? '放松一下，等会儿继续' : '专注进行中');
      headline.textContent = title;
      const sec = (t.distractionSec || 0) + (t.idleSec || 0);
      const awayN = t.idleCount || 0;
      const distText = sec > 0
        ? `<span class="fnc-focus-tag">分心 ${sec >= 60 ? Math.floor(sec / 60) + '分' : sec + '秒'}${awayN ? ' · 离开 ' + awayN + ' 次' : ''}</span>`
        : '';
      detail.innerHTML = (isBreak ? '休息时不计分心，安心放松' : '保持这个节奏，别切走') + distText;
      actions.innerHTML = '<button class="btn-primary btn-sm" id="fnc-go-focus">查看专注页</button>'
        + (t.running ? '<button class="btn-secondary btn-sm" id="fnc-pause">暂停</button>' : '<button class="btn-secondary btn-sm" id="fnc-resume">继续</button>');
      const a1 = $('#fnc-go-focus'); if (a1) a1.addEventListener('click', () => switchView('focus'));
      const a2 = $('#fnc-pause'); if (a2) a2.addEventListener('click', () => { toggleTimer(); renderFocusNow(); });
      const a3 = $('#fnc-resume'); if (a3) a3.addEventListener('click', () => { toggleTimer(); renderFocusNow(); });
    } else {
      const next = pickNextTask();
      eyebrow.textContent = '此刻 · 专注位';
      if (next) {
        headline.textContent = next.title;
        detail.textContent = next.sub + ' · 现在开始正合适';
        actions.innerHTML = '<button class="btn-primary btn-sm" id="fnc-start">开始专注</button>'
          + '<button class="btn-secondary btn-sm" id="fnc-go-schedule">看看安排</button>';
        const s1 = $('#fnc-start'); if (s1) s1.addEventListener('click', () => {
          if (next.kind === 'todo') {
            app.timer.linkedTodoId = next.ref.id;
            renderFocusTodoSelect();
          }
          switchView('focus'); startTimer(); renderFocusNow();
          showToast('已开始专注 · ' + next.title, 'success');
        });
        const s2 = $('#fnc-go-schedule'); if (s2) s2.addEventListener('click', () => switchView('schedule'));
      } else {
        headline.textContent = '今天还没有安排';
        detail.textContent = '添加一件想做的事，或者直接用秒表开始';
        actions.innerHTML = '<button class="btn-primary btn-sm" id="fnc-add-todo">添加待办</button>'
          + '<button class="btn-secondary btn-sm" id="fnc-go-focus2">去专注页</button>';
        const b1 = $('#fnc-add-todo'); if (b1) b1.addEventListener('click', () => openTodoModal());
        const b2 = $('#fnc-go-focus2'); if (b2) b2.addEventListener('click', () => switchView('focus'));
      }
    }
    syncFocusNowRing();
  }

  function syncFocusNowRing() {
    const ring = $('#fnc-ring-fill');
    const time = $('#fnc-time');
    const label = $('#fnc-ring-label');
    if (!ring || !time) return;
    const t = app.timer;
    const circ = 2 * Math.PI * 52;
    ring.style.strokeDasharray = circ;
    if (t.running || t.remaining < t.total) {
      const progress = t.total > 0 ? (t.mode === 'stopwatch' ? 1 : t.remaining / t.total) : 1;
      ring.style.strokeDashoffset = circ * (1 - progress);
      time.textContent = formatSecs(t.remaining);
      label.textContent = t.running ? '进行中' : '已暂停';
    } else {
      ring.style.strokeDashoffset = circ;
      const min = app.data.settings.pomodoroWork || 25;
      time.textContent = String(min).padStart(2, '0') + ':00';
      label.textContent = '待开始';
    }
  }

  /* ==========================================
     v1.18 · 洞察卡与时光轴
     ========================================== */
  function buildDailyInsight(date) {
    const sessions = (app.data.sessions || []).filter(s => s.date === date);
    const min = sessions.reduce((a, s) => a + (s.durationMin || 0), 0);
    const done = (app.data.todos || []).filter(t => t.completed && t.completedAt && t.completedAt.startsWith(date)).length;
    const review = (app.data.reviews || {})[date];
    const avgQ = sessions.length
      ? Math.round(sessions.reduce((a, s) => a + (s.focusScore || 0), 0) / sessions.length) : 0;
    if (!sessions.length && !done && !review) return null;
    const qText = avgQ >= 85 ? '质量很高' : avgQ >= 70 ? '状态稳定' : avgQ > 0 ? '有点起伏' : '';
    let text = '';
    if (min >= 120) text = `今天专注了 ${min} 分钟${qText ? '，' + qText : ''}。${done ? '还完成了 ' + done + ' 件事，' : ''}这是个扎实的一天。`;
    else if (min >= 60) text = `今天专注了 ${min} 分钟${qText ? '，' + qText : ''}。${done ? '完成 ' + done + ' 件事，' : ''}节奏刚刚好。`;
    else if (min > 0) text = `今天有 ${min} 分钟的专注${qText ? '，' + qText : ''}。不必求多，开始本身就很了不起。`;
    else text = `今天还没有专注记录${done ? '，但已经完成了 ' + done + ' 件事' : ''}。留一段时间给自己吧。`;
    if (review && review.plan) text += ' 你写下想保护的时间：' + review.plan;
    return { text, date, createdAt: new Date().toISOString() };
  }

  function renderDailyInsight() {
    const wrap = $('#daily-insight');
    if (!wrap) return;
    const today = todayStr();
    const diDate = $('#di-date'); if (diDate) diDate.textContent = formatDateCN(today);
    const textEl = $('#di-text'); if (!textEl) return;
    const saved = (app.data.insights || {})[today];
    const entry = saved || buildDailyInsight(today);
    textEl.textContent = entry ? entry.text : '开始专注后，这里会出现属于今天的观察。';
    const btn = $('#btn-gen-insight');
    if (btn) btn.textContent = saved ? '重新生成' : '生成今日洞察';
  }

  function initInsightUI() {
    const gen = $('#btn-gen-insight');
    if (gen) gen.addEventListener('click', () => {
      const today = todayStr();
      const entry = buildDailyInsight(today);
      if (!entry) { showToast('先专注一会儿或写点复盘，再生成洞察', 'warning'); return; }
      if (!app.data.insights || typeof app.data.insights !== 'object') app.data.insights = {};
      app.data.insights[today] = entry;
      saveState(); renderDailyInsight(); renderTimeline();
      showToast('今日洞察已收进时光轴 💡', 'success');
    });
    const goto = $('#btn-goto-timeline');
    if (goto) goto.addEventListener('click', () => {
      switchView('calendar');
      setTimeout(() => { const el = $('#insight-timeline'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 120);
    });
  }

  function renderTimeline() {
    const list = $('#timeline-list');
    if (!list) return;
    const entries = Object.keys(app.data.insights || {})
      .filter(d => (app.data.insights[d] || {}).text)
      .sort((a, b) => b.localeCompare(a)).slice(0, 30);
    const count = $('#timeline-count');
    if (count) count.textContent = entries.length + ' 条记录';
    if (!entries.length) {
      list.innerHTML = '<div class="timeline-entry"><div class="timeline-date">还没有记录</div><div class="timeline-text">在今日页生成一条洞察，它会被收进这里，随时回看。</div></div>';
      return;
    }
    list.innerHTML = entries.map(d =>
      `<div class="timeline-entry"><div class="timeline-date">${formatDateCN(d, true)}</div><div class="timeline-text">${escapeHtml(app.data.insights[d].text)}</div></div>`
    ).join('');
  }

  /* ==========================================
     v1.18 · 日记
     ========================================== */
  let journalMood = '';
  let journalEditingDate = null;
  let moodCalMonth = todayStr().slice(0, 7);

  function renderJournalEditor(date) {
    const d = date || todayStr();
    journalEditingDate = d;
    const dateEl = $('#journal-date'); if (dateEl) dateEl.value = d;
    const entry = (app.data.journals || {})[d];
    const titleEl = $('#journal-title'); if (titleEl) titleEl.value = entry ? (entry.title || '') : '';
    const contentEl = $('#journal-content'); if (contentEl) contentEl.value = entry ? (entry.content || '') : '';
    const tagsEl = $('#journal-tags'); if (tagsEl) tagsEl.value = entry && entry.tags ? entry.tags.join(', ') : '';
    journalMood = entry ? (entry.mood || '') : '';
    $$('#je-moods button').forEach(b => b.classList.toggle('selected', b.dataset.mood === journalMood));
    const status = $('#journal-status');
    if (status) status.textContent = entry ? '上次保存 ' + (entry.updatedAt || '').slice(0, 16).replace('T', ' ') : '自动保存在本机';
    const del = $('#btn-journal-delete'); if (del) del.style.display = entry ? '' : 'none';
  }

  function saveJournal() {
    const d = ($('#journal-date') && $('#journal-date').value) || todayStr();
    const title = ($('#journal-title') && $('#journal-title').value || '').trim();
    const content = ($('#journal-content') && $('#journal-content').value || '').trim();
    const tagsRaw = ($('#journal-tags') && $('#journal-tags').value || '').trim();
    if (!title && !content) { showToast('写点什么再保存吧 ✍️', 'warning'); return; }
    if (!app.data.journals || typeof app.data.journals !== 'object') app.data.journals = {};
    app.data.journals[d] = {
      title, content, mood: journalMood,
      tags: tagsRaw ? tagsRaw.split(/[,，]/).map(s => s.trim()).filter(Boolean) : [],
      updatedAt: new Date().toISOString()
    };
    saveState(); renderJournalList(); renderJournalEditor(d); renderMoodCalendar();
    showToast('日记已保存 📖', 'success');
  }

  function journalSnapshot() {
    const d = ($('#journal-date') && $('#journal-date').value) || todayStr();
    const sessions = (app.data.sessions || []).filter(s => s.date === d);
    const min = sessions.reduce((a, s) => a + (s.durationMin || 0), 0);
    const done = (app.data.todos || []).filter(t => t.completed && t.completedAt && t.completedAt.startsWith(d)).length;
    const avg = sessions.length ? Math.round(sessions.reduce((a, s) => a + (s.focusScore || 0), 0) / sessions.length) : 0;
    const line = `\n【${formatDateCN(d)} 数据快照】专注 ${min} 分钟 · ${sessions.length} 次专注 · 完成 ${done} 件事${avg ? ' · 平均质量 ' + avg + ' 分' : ''}\n`;
    const el = $('#journal-content');
    if (el) { el.value += line; el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    showToast('已插入当日数据', 'info');
  }

  function renderJournalList() {
    const list = $('#journal-list');
    if (!list) return;
    const q = (($('#journal-search') && $('#journal-search').value) || '').trim().toLowerCase();
    const entries = Object.keys(app.data.journals || {})
      .filter(d => app.data.journals[d] && (app.data.journals[d].content || app.data.journals[d].title))
      .sort((a, b) => b.localeCompare(a));
    const shown = q ? entries.filter(d => {
      const j = app.data.journals[d];
      const hay = (j.title + ' ' + j.content + ' ' + (j.tags || []).join(' ')).toLowerCase();
      return hay.indexOf(q) !== -1;
    }) : entries;
    const count = $('#journal-count'); if (count) count.textContent = entries.length;
    if (!shown.length) {
      list.innerHTML = '<div class="journal-empty">' + (q ? '没有匹配的日记' : '还没有日记。写下第一篇，记录今天的生活。') + '</div>';
      return;
    }
    list.innerHTML = shown.map(d => {
      const j = app.data.journals[d];
      const body = (j.content || '').replace(/\n/g, ' ').slice(0, 160);
      return `<div class="journal-entry" data-date="${d}">
        <div class="je-entry-head">
          <span class="je-entry-date">${formatDateCN(d, true)}</span>
          ${j.mood ? '<span class="je-entry-mood">' + escapeHtml(j.mood) + '</span>' : ''}
          <span class="je-entry-title">${escapeHtml(j.title || '（无标题）')}</span>
        </div>
        <div class="je-entry-body">${escapeHtml(body)}</div>
        ${j.tags && j.tags.length ? '<div class="je-entry-tags">' + j.tags.map(t => '<span class="je-tag">' + escapeHtml(t) + '</span>').join('') + '</div>' : ''}
      </div>`;
    }).join('');
    $$('.journal-entry', list).forEach(el => el.addEventListener('click', () => {
      renderJournalEditor(el.dataset.date);
      $('#journal-editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
  }

  function journalToMarkdown(d) {
    const j = (app.data.journals || {})[d];
    if (!j) return '';
    const head = '# ' + (j.title || formatDateCN(d)) + '\n\n'
      + '> ' + d + (j.mood ? ' · ' + j.mood : '') + (j.tags && j.tags.length ? '\n> #' + j.tags.join(' #') : '') + '\n\n';
    return head + (j.content || '') + '\n';
  }

  function exportJournal(date) {
    const d = date || journalEditingDate || todayStr();
    const md = journalToMarkdown(d);
    if (!md) { showToast('这一天还没有日记', 'warning'); return; }
    downloadBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), 'FocusNow-日记-' + d + '.md');
    showToast('日记已导出 📖', 'success');
  }

  function exportAllJournals() {
    const dates = Object.keys(app.data.journals || {})
      .filter(d => (app.data.journals[d] || {}).content || (app.data.journals[d] || {}).title)
      .sort();
    if (!dates.length) { showToast('还没有日记可以导出', 'warning'); return; }
    const md = '# FocusNow 日记集\n\n> 共 ' + dates.length + ' 篇 · 导出于 ' + todayStr() + '\n\n'
      + dates.map(d => journalToMarkdown(d)).join('\n---\n\n');
    downloadBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), 'FocusNow-日记集-' + todayStr() + '.md');
    showToast('已导出 ' + dates.length + ' 篇日记 📚', 'success');
  }

  function renderMoodCalendar() {
    const grid = $('#mc-grid');
    if (!grid) return;
    const [y, m] = moodCalMonth.split('-').map(Number);
    const title = $('#mc-title');
    if (title) title.textContent = y + ' 年 ' + m + ' 月 · 心情日历';
    const first = new Date(y, m - 1, 1);
    const days = new Date(y, m, 0).getDate();
    const lead = (first.getDay() + 6) % 7; // 周一开头
    let html = '';
    for (let i = 0; i < lead; i++) html += '<div class="mc-cell mc-empty"></div>';
    for (let day = 1; day <= days; day++) {
      const d = y + '-' + String(m).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      const j = (app.data.journals || {})[d];
      const has = !!(j && (j.content || j.title));
      const cls = 'mc-cell' + (has ? ' has' : '') + (d === todayStr() ? ' today' : '');
      html += `<div class="${cls}" data-date="${d}" title="${d}"><span class="mc-day">${day}</span>`
        + (has && j.mood ? `<span class="mc-mood">${escapeHtml(j.mood)}</span>` : '')
        + (has && !j.mood ? '<span class="mc-dot"></span>' : '') + '</div>';
    }
    grid.innerHTML = html;
    grid.querySelectorAll('[data-date]').forEach(cell => {
      cell.addEventListener('click', () => {
        renderJournalEditor(cell.dataset.date);
        $('#journal-editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  function initJournal() {
    renderMoodCalendar();
    const dateEl = $('#journal-date');
    if (dateEl) dateEl.addEventListener('change', () => renderJournalEditor(dateEl.value));
    $$('#je-moods button').forEach(b => b.addEventListener('click', () => {
      journalMood = b.dataset.mood;
      $$('#je-moods button').forEach(x => x.classList.toggle('selected', x === b));
    }));
    const save = $('#btn-journal-save'); if (save) save.addEventListener('click', saveJournal);
    const snap = $('#btn-journal-snapshot'); if (snap) snap.addEventListener('click', journalSnapshot);
    const del = $('#btn-journal-delete'); if (del) del.addEventListener('click', () => {
      const d = journalEditingDate;
      if (!d || !(app.data.journals || {})[d]) return;
      if (!window.confirm('删除 ' + formatDateCN(d) + ' 的日记？此操作不可撤销。')) return;
      delete app.data.journals[d];
      saveState(); renderJournalList(); renderJournalEditor(d); renderMoodCalendar();
      showToast('日记已删除', 'warning');
    });
    const search = $('#journal-search'); if (search) search.addEventListener('input', renderJournalList);
    const exp = $('#btn-journal-export'); if (exp) exp.addEventListener('click', () => exportJournal());
    const expAll = $('#btn-journal-export-all'); if (expAll) expAll.addEventListener('click', exportAllJournals);
    const shiftMonth = delta => {
      const [y, m] = moodCalMonth.split('-').map(Number);
      const d = new Date(y, m - 1 + delta, 1);
      moodCalMonth = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      renderMoodCalendar();
    };
    const prevM = $('#mc-prev'); if (prevM) prevM.addEventListener('click', () => shiftMonth(-1));
    const nextM = $('#mc-next'); if (nextM) nextM.addEventListener('click', () => shiftMonth(1));
    const fresh = $('#btn-new-journal'); if (fresh) fresh.addEventListener('click', () => {
      renderJournalEditor(todayStr());
      $('#journal-editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    // 自动保存：正文停止输入 1.5 秒后静默保存
    const content = $('#journal-content');
    if (content) {
      let timer = null;
      content.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          const d = journalEditingDate || todayStr();
          const vals = {
            title: ($('#journal-title') || {}).value || '',
            content: content.value || '',
            mood: journalMood,
            tags: (($('#journal-tags') || {}).value || '').split(/[,，]/).map(s => s.trim()).filter(Boolean),
            updatedAt: new Date().toISOString()
          };
          if (!vals.title.trim() && !vals.content.trim()) return;
          if (!app.data.journals || typeof app.data.journals !== 'object') app.data.journals = {};
          app.data.journals[d] = vals;
          saveState(); renderJournalList();
          const status = $('#journal-status'); if (status) status.textContent = '已自动保存 ' + new Date().toTimeString().slice(0, 5);
        }, 1500);
      });
    }
  }

  /* ==========================================
     v1.18 · Ctrl+K 命令面板
     ========================================== */
  let cmdItems = [];
  let cmdIndex = 0;

  function buildCommands() {
    const list = [
      { icon: '▶', title: '开始 / 暂停专注', hint: '计时', run: () => toggleTimer() },
      { icon: '◎', title: '前往专注页', hint: '导航', run: () => switchView('focus') },
      { icon: '☀', title: '前往今日', hint: '导航', run: () => switchView('today') },
      { icon: '✓', title: '前往待办', hint: '导航', run: () => switchView('todos') },
      { icon: '▦', title: '前往日程', hint: '导航', run: () => switchView('schedule') },
      { icon: '▩', title: '前往日历', hint: '导航', run: () => switchView('calendar') },
      { icon: '▤', title: '前往日记', hint: '导航', run: () => switchView('journal') },
      { icon: '✎', title: '写一篇日记', hint: '日记', run: () => { switchView('journal'); renderJournalEditor(todayStr()); } },
      { icon: '＋', title: '添加待办', hint: '创建', run: () => openModal('modal-todo') },
      { icon: '＋', title: '添加日程', hint: '创建', run: () => openModal('modal-event') },
      { icon: '🧹', title: '智能整理遗留任务', hint: '行动', run: () => { switchView('schedule'); renderReplan(); openModal('modal-replan'); } },
      { icon: '💡', title: '生成今日洞察', hint: '数据', run: () => { const b = $('#btn-gen-insight'); if (b) b.click(); } },
      { icon: '📷', title: '导出周报图片', hint: '导出', run: () => exportWeekPNG() },
      { icon: '📄', title: '导出周报 CSV', hint: '导出', run: () => exportWeekCSV() },
      { icon: '📚', title: '导出全部日记', hint: '导出', run: () => exportAllJournals() },
      { icon: '⬆', title: '检查更新', hint: '系统', run: () => { const b = $('#btn-check-update'); if (b) b.click(); } },
      { icon: '◐', title: '切换下一套皮肤', hint: '外观', run: () => {
        const keys = Object.keys(themes);
        const i = keys.indexOf(getTheme());
        applyTheme(keys[(i + 1) % keys.length]);
        showToast('已切换到「' + themes[keys[(i + 1) % keys.length]].name + '」', 'success');
      } },
      { icon: '🌗', title: '切换白天 / 黑夜', hint: '外观', run: () => toggleColorMode() },
      { icon: '🎨', title: '自定义配色', hint: '外观', run: () => {
        switchView('settings');
        if (getTheme() !== 'custom') applyTheme('custom');
        openCustomThemeModal();
      } }
    ];
    // 加入待办快捷项
    (app.data.todos || []).filter(t => !t.completed).slice(0, 12).forEach(t => {
      list.push({ icon: '•', title: t.title, hint: '待办 · 去专注', run: () => {
        app.timer.linkedTodoId = t.id; renderFocusTodoSelect();
        switchView('focus'); startTimer();
        showToast('已开始专注 · ' + t.title, 'success');
      } });
    });
    return list;
  }

  function renderCmdResults() {
    const box = $('#cmd-results');
    if (!box) return;
    const q = (($('#cmd-input') && $('#cmd-input').value) || '').trim().toLowerCase();
    cmdItems = buildCommands().filter(c => !q || (c.title + ' ' + c.hint).toLowerCase().indexOf(q) !== -1).slice(0, 12);
    if (cmdIndex >= cmdItems.length) cmdIndex = 0;
    if (!cmdItems.length) {
      box.innerHTML = '<div class="cmd-empty">没有匹配的命令</div>';
      return;
    }
    box.innerHTML = cmdItems.map((c, i) =>
      `<div class="cmd-item${i === cmdIndex ? ' selected' : ''}" data-i="${i}">
        <span class="cmd-item-icon">${c.icon}</span>
        <span class="cmd-item-text"><span class="cmd-item-title">${escapeHtml(c.title)}</span><span class="cmd-item-hint">${escapeHtml(c.hint)}</span></span>
      </div>`).join('');
    $$('.cmd-item', box).forEach(el => {
      el.addEventListener('click', () => runCmd(parseInt(el.dataset.i, 10)));
      el.addEventListener('mouseenter', () => { cmdIndex = parseInt(el.dataset.i, 10); renderCmdResults(); });
    });
  }

  function runCmd(i) {
    const cmd = cmdItems[i];
    if (!cmd) return;
    closeCmd();
    setTimeout(() => { try { cmd.run(); refresh(); } catch (e) { showToast('命令执行失败', 'warning'); } }, 40);
  }

  function openCmd() {
    const overlay = $('#modal-command');
    if (!overlay) return;
    cmdIndex = 0;
    const input = $('#cmd-input'); if (input) { input.value = ''; }
    renderCmdResults();
    overlay.classList.add('show');
    setTimeout(() => { if (input) input.focus(); }, 30);
  }

  function closeCmd() {
    const overlay = $('#modal-command');
    if (overlay) overlay.classList.remove('show');
  }

  function initCommandPalette() {
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const overlay = $('#modal-command');
        if (overlay && overlay.classList.contains('show')) closeCmd(); else openCmd();
        return;
      }
      const overlay = $('#modal-command');
      if (!overlay || !overlay.classList.contains('show')) return;
      if (e.key === 'Escape') { e.preventDefault(); closeCmd(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); cmdIndex = Math.min(cmdItems.length - 1, cmdIndex + 1); renderCmdResults(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); cmdIndex = Math.max(0, cmdIndex - 1); renderCmdResults(); }
      else if (e.key === 'Enter') { e.preventDefault(); runCmd(cmdIndex); }
    });
    const input = $('#cmd-input'); if (input) input.addEventListener('input', () => { cmdIndex = 0; renderCmdResults(); });
    const overlay = $('#modal-command');
    if (overlay) overlay.addEventListener('click', e => { if (e.target === overlay) closeCmd(); });
  }

  /* ==========================================
     应用内更新弹窗（替代系统原生对话框）
     ========================================== */
  function initUpdateUI() {
    const overlay = $('#modal-update');
    if (!overlay) return;
    const iconEl = $('#update-modal-icon');
    const titleEl = $('#update-modal-title');
    const subEl = $('#update-modal-sub');
    const notesEl = $('#update-modal-notes');
    const progWrap = $('#update-modal-progress');
    const progFill = $('#update-progress-fill');
    const progText = $('#update-progress-text');
    const actionsEl = $('#update-modal-actions');
    const btnMain = $('#update-btn-main');
    const btnLater = $('#update-btn-later');

    // 当前更新上下文：记住版本号，供下载中状态使用
    const updateCtx = { version: '' };

    function renderModal(opts) {
      notesEl.textContent = (opts.notes && opts.notes.trim())
        ? opts.notes
        : ('v' + (opts.version || '') + ' 已就绪，包含若干体验优化与稳定性修复，点「立即更新」即可升级。');
      if (opts.mode === 'available') {
        iconEl.textContent = '⬆️';
        titleEl.textContent = '发现新版本';
        subEl.textContent = `v${opts.version} 现已可用（当前 v${opts.currentVersion}）`;
        progWrap.style.display = 'none';
        actionsEl.style.display = 'flex';
        btnLater.style.display = '';
        btnLater.textContent = '稍后再说';
        btnMain.textContent = '立即更新 →';
        btnMain.dataset.action = 'download';
      } else if (opts.mode === 'downloading') {
        iconEl.textContent = '⬇️';
        titleEl.textContent = '正在下载更新';
        subEl.textContent = `v${opts.version} 下载中… 可后台进行，进度会保留`;
        progWrap.style.display = '';
        actionsEl.style.display = 'flex';
        btnLater.style.display = '';
        btnLater.textContent = '后台下载';
        btnMain.textContent = '取消下载';
        btnMain.dataset.action = 'cancel-download';
        progFill.style.width = '0%';
        progText.textContent = '准备下载… 0%';
      } else if (opts.mode === 'downloaded') {
        iconEl.textContent = '✅';
        titleEl.textContent = '更新就绪';
        subEl.textContent = `v${opts.version} 已下载完成，重启后生效`;
        progWrap.style.display = 'none';
        actionsEl.style.display = 'flex';
        btnLater.style.display = '';
        btnLater.textContent = '稍后重启';
        btnMain.textContent = '立即重启 ⟳';
        btnMain.dataset.action = 'restart';
      } else if (opts.mode === 'done') {
        iconEl.textContent = '🎉';
        titleEl.textContent = '更新完成 ✓';
        subEl.textContent = `已更新到 v${opts.version}`;
        progWrap.style.display = 'none';
        actionsEl.style.display = 'flex';
        btnLater.style.display = 'none';
        btnMain.textContent = '好';
        btnMain.dataset.action = 'close';
      } else if (opts.mode === 'latest') {
        // 用户主动检查、但已是最新版：给一个明确弹窗，而不是一闪而过的 toast
        iconEl.textContent = '✅';
        titleEl.textContent = '已是最新版本';
        subEl.textContent = `v${opts.version || currentAppVersion} 就是最新版，无需更新`;
        notesEl.textContent = '当前已是最新，可以安心继续专注。';
        progWrap.style.display = 'none';
        actionsEl.style.display = 'flex';
        btnLater.style.display = 'none';
        btnMain.textContent = '好';
        btnMain.dataset.action = 'close';
      } else if (opts.mode === 'failed') {
        // 检查请求超时 / 网络失败：不能静默收场，否则看起来像按钮坏了
        iconEl.textContent = '⚠️';
        titleEl.textContent = '检查更新失败';
        subEl.textContent = '连不上更新服务器，请检查网络后重试';
        notesEl.textContent = '你的数据不受影响，仍可离线使用。稍后可从设置里重新检查。';
        progWrap.style.display = 'none';
        actionsEl.style.display = 'flex';
        btnLater.style.display = 'none';
        btnMain.textContent = '知道了';
        btnMain.dataset.action = 'close';
      }
      openModal('modal-update');
    }

    // 供托盘 / 侧栏 / 设置页复用：把「已下载待安装」的弹窗重新唤出来
    openUpdateModalForPending = () => {
      if (!updatePending) {
        if (window.electronAPI && window.electronAPI.checkUpdate) window.electronAPI.checkUpdate();
        return;
      }
      renderModal({ mode: 'downloaded', version: updatePending.version, notes: updatePending.notes });
    };

    // 主按钮：根据当前动作执行
    btnMain.addEventListener('click', () => {
      const action = btnMain.dataset.action;
      if (action === 'download') {
        renderModal({ mode: 'downloading', version: updateCtx.version });
        if (window.electronAPI && window.electronAPI.startUpdateDownload) {
          window.electronAPI.startUpdateDownload();
        }
      } else if (action === 'restart') {
        if (window.electronAPI && window.electronAPI.restartToUpdate) {
          window.electronAPI.restartToUpdate().then(r => {
            // 进程重启过、内部下载状态丢失时，主进程会先重新准备再自动安装
            if (r && r.status === 'preparing') showToast('正在准备更新，稍后会自动重启…', 'info');
            else if (r && r.status === 'no-update') showToast('没有待安装的更新，请重新检查更新', 'warning');
          }).catch(() => {});
        }
      } else if (action === 'cancel-download') {
        if (window.electronAPI && window.electronAPI.cancelUpdateDownload) window.electronAPI.cancelUpdateDownload();
        showToast('已取消下载，下次检查可继续（已下载部分会保留）', 'info');
        closeModal('modal-update');
      } else if (action === 'close') {
        closeModal('modal-update');
      }
    });
    btnLater.addEventListener('click', () => {
      if (btnMain.dataset.action === 'restart') {
        showToast('更新已就绪，可从侧栏版本号或托盘随时安装', 'info');
      } else if (btnMain.dataset.action === 'cancel-download') {
        showToast('正在后台下载，点侧栏版本号可查看进度', 'info');
      }
      closeModal('modal-update');
    });

    // 统一分发来自主进程的更新事件
    function handleUpdateEvent(type, d) {
      if (type === 'update-available') {
        clearManualCheck();
        updateCtx.version = d.version;
        updateFound = true;
        refreshUpdateIndicators();
        renderModal({ mode: 'available', version: d.version, currentVersion: d.currentVersion, notes: d.notes });
      } else if (type === 'update-progress') {
        downloadActive = true;
        if (progWrap.style.display !== 'none') {
          const pct = d.percent || 0;
          progFill.style.width = pct + '%';
          const speed = d.speed || 0;
          const speedText = speed >= 1024 ? (Math.round(speed / 1024 * 10) / 10) + ' MB/s' : speed + ' KB/s';
          progText.textContent = `下载中… ${pct}%  ·  ${d.transferred || 0}/${d.total || 0} MB  ·  ${speedText}`;
        }
        // 后台下载时更新侧栏角标提示
        const badge = $('#sidebar-version');
        if (badge) badge.title = '更新下载中 ' + (d.percent || 0) + '% · 点击查看';
      } else if (type === 'update-downloaded') {
        clearManualCheck();
        downloadActive = false;
        updateCtx.version = d.version;
        updatePending = { version: d.version, notes: d.notes || '' };
        updateFound = false;
        refreshUpdateIndicators();
        renderModal({ mode: 'downloaded', version: d.version, notes: d.notes });
      } else if (type === 'update-done') {
        clearManualCheck();
        updateCtx.version = d.version;
        updatePending = null;
        updateFound = false;
        refreshUpdateIndicators();
        renderModal({ mode: 'done', version: d.version, notes: d.notes });
      }
    }

      const api = window.electronAPI;
      if (api) {
        // 主动检查：无论结果是「有更新 / 已最新 / 失败」都给明确反馈，不让按钮看起来失灵
        function requestCheck() {
          if (!api.checkUpdate) return;
          if (checkTimeout) clearTimeout(checkTimeout);
          manualCheck = true;
          checkTimeout = setTimeout(() => {
            if (!manualCheck) return;
            manualCheck = false;
            checkTimeout = null;
            renderModal({ mode: 'failed' });
          }, 12000);
          api.checkUpdate().catch(() => {
            clearManualCheck();
            renderModal({ mode: 'failed' });
          });
        }

        if (api.onUpdateAvailable) api.onUpdateAvailable(d => handleUpdateEvent('update-available', d));
      if (api.onUpdateProgress) api.onUpdateProgress(d => handleUpdateEvent('update-progress', d));
      if (api.onUpdateDownloaded) api.onUpdateDownloaded(d => handleUpdateEvent('update-downloaded', d));
      if (api.onUpdateDone) api.onUpdateDone(d => handleUpdateEvent('update-done', d));
      if (api.onUpdateAutoInstalling) api.onUpdateAutoInstalling(d => {
        showToast('已下载好的新版本 ' + (d && d.version ? 'v' + d.version : '') + ' 即将自动安装，稍等片刻 ✨', 'info');
      });
      if (api.onUpdateAutoInstallFailed) api.onUpdateAutoInstallFailed(() => {
        updateFound = true;
        refreshUpdateIndicators();
        showToast('自动安装未完成，请点左下角版本号手动安装', 'warning');
      });
      if (api.onUpdateError) api.onUpdateError(() => {
        downloadActive = false;
        if (!manualCheck) {
          // 启动自动检查失败：不能完全静默，否则看起来像「没有更新 / 弹窗坏了」
          showToast('检查更新失败，可稍后在设置里重试', 'warning');
          return;
        }
        clearManualCheck();
        renderModal({ mode: 'failed' });
      });
      if (api.onUpdateNotAvailable) api.onUpdateNotAvailable(() => {
        const wasManual = manualCheck;
        clearManualCheck();
        updateFound = false;
        updatePending = null;
        refreshUpdateIndicators();
        if (wasManual) {
          renderModal({ mode: 'latest', version: currentAppVersion || updateCtx.version });
        } else {
          // 启动时的自动检查：保持轻量，不弹窗打扰
          showToast('已是最新版本 ✓', 'success');
        }
      });
      // 补拉可能错过的事件（主进程已检查但渲染端尚未就绪）
      // 用队列接口一次拿全，并在启动后再补拉两次，避免「重启后弹窗调不起来」
      const pullMissed = () => {
        if (api.pullUpdateEvents) {
          api.pullUpdateEvents().then(list => {
            (list || []).forEach(ev => { if (ev && ev.type) handleUpdateEvent(ev.type, ev.payload); });
          }).catch(() => {});
        } else if (api.pullUpdateEvent) {
          api.pullUpdateEvent().then(ev => {
            if (ev && ev.type) handleUpdateEvent(ev.type, ev.payload);
          }).catch(() => {});
        }
      };
      pullMissed();
      setTimeout(pullMissed, 2500);
      setTimeout(pullMissed, 6000);
      // 启动时主动读取「当前版本 + 是否有上次下载完没装的更新」
      if (api.getUpdateState) {
        api.getUpdateState().then(st => {
          if (!st) return;
          currentAppVersion = st.version || '';
          if (st.pendingInstall) updatePending = st.pendingInstall;
          else if (st.updateAvailable) updateFound = true;
          refreshUpdateIndicators();
        }).catch(() => {});
      }
      // 设置页「检查更新」按钮
      const btnCheck = $('#btn-check-update');
      if (btnCheck && api.checkUpdate) {
        btnCheck.addEventListener('click', () => {
          if (updatePending) { openUpdateModalForPending(); return; }
          if (btnCheck.disabled) return;
          btnCheck.disabled = true;
          const orig = btnCheck.textContent;
          btnCheck.textContent = '检查中…';
          requestCheck();
          setTimeout(() => { btnCheck.disabled = false; btnCheck.textContent = orig; }, 1500);
        });
      }
      // 侧栏常驻版本号：点击即可回到安装入口 / 主动检查 / 查看下载进度
      const badge = $('#sidebar-version');
      if (badge) badge.addEventListener('click', () => {
        if (updatePending) { openUpdateModalForPending(); return; }
        if (downloadActive) {
          renderModal({ mode: 'downloading', version: updateCtx.version });
          return;
        }
        requestCheck();
      });
      // 设置页「待安装更新」按钮
      const btnInstall = $('#btn-install-pending');
      if (btnInstall) btnInstall.addEventListener('click', () => openUpdateModalForPending());
    }
  }

  /* ==========================================
     启动
     ========================================== */
  function init() {
    if (!app.data.settings) app.data.settings = defaultData().settings;
    if (!app.data.reviews || typeof app.data.reviews !== 'object') app.data.reviews = {};
    if (!app.data.insights || typeof app.data.insights !== 'object') app.data.insights = {};
    if (!app.data.journals || typeof app.data.journals !== 'object') app.data.journals = {};
    if (!app.data.todos) app.data.todos = [];
    if (!app.data.events) app.data.events = [];
    if (!app.data.sessions) app.data.sessions = [];

    bindEvents();
    initTimer();
    renderToday();
    renderFocus();
    updateNotifBtn();
    startReminderCheck();

    // v3 新系统
    applyTheme(getTheme());
    applyTint(getTint());
    initCustomThemeUI();
    initDragSystem();
    initFloatingWidget();
    bindSettingsEvents();
    bindWindowControls();
    initUpdateUI();
    initTrayBridge();
    initShortcutBridge();
    initIntention();
    initReview();
    initFocusQuality();
    initReplan();
    initShield();
    initDistractionSettings();
    initSettingsCollapse();
    initPhaseModal();
    initInsightExports();
    initInsightUI();
    initJournal();
    initCommandPalette();
    initScoreRecalcUI();
    initBackupUI();
    initBackup(); // 内部按检测结果决定是否弹新手引导，避免与恢复弹窗叠加
    initPeakReminder();
    checkAchievements(false);

    // 智能整理：若有过期/遗留任务，轻提示
    const pendingReplan = computeReplanSuggestions();
    if (pendingReplan.length) {
      setTimeout(() => showToast('🧹 有 ' + pendingReplan.length + ' 项遗留任务，可在「日程安排」点「智能整理」', 'info'), 1500);
    }

    // 显示版本号（桌面端取真实版本；侧栏常驻，随时能看出自己跑的是哪一版）
    if (window.electronAPI && window.electronAPI.getVersion) {
      window.electronAPI.getVersion().then(v => {
        const el = $('#app-version');
        if (el && v) el.textContent = 'v' + v;
        if (v) { currentAppVersion = v; refreshUpdateIndicators(); }
      }).catch(() => {});
    } else {
      currentAppVersion = '预览版';
      refreshUpdateIndicators();
    }

    setInterval(() => {
      $('#header-date').textContent = formatDateCN(todayStr(), true);
      if (app.ui.currentView === 'today') renderNextReminder();
    }, 60000);

    // 通知引导（仅浏览器预览需要 HTML5 权限；桌面端用主进程原生通知，不必引导）
    if (!window.electronAPI && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      const banner = document.createElement('div');
      banner.className = 'notif-banner';
      banner.innerHTML = '<span>🔔 开启通知提醒，不再错过重要日程</span><button id="banner-enable-notif">立即开启</button>';
      const todayView = $('#view-today');
      todayView.insertBefore(banner, todayView.firstChild);
      $('#banner-enable-notif').addEventListener('click', () => {
        requestNotifPermission();
        banner.remove();
      });
    }

    console.log('此刻 FocusNow v2 · 粉黑主题 · 已启动 ✓');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();

/* 独立置顶悬浮专注钟 —— 渲染端（由 electron-main 的 floatWindow 加载） */
(function () {
  const api = window.electronAPI;
  const timeEl = document.getElementById('fl-time');
  const phaseEl = document.getElementById('fl-phase');
  const ring = document.getElementById('fl-ring');
  const dot = document.getElementById('fl-dot');
  const icon = document.getElementById('fl-icon');
  const CIRC = 2 * Math.PI * 66;
  ring.style.strokeDasharray = CIRC;

  const RING_COLOR = { work: '#FF2E7E', custom: '#FF2E7E', stopwatch: '#FF2E7E', shortBreak: '#3ECF8E', longBreak: '#4DA3FF' };
  // 主窗口的当前主题色（自定义配色/皮肤都会推过来），专注阶段优先用它
  let themeColor = '';
  // 主窗口的强调色：休息阶段改用它，和主窗口保持一致
  let accentColor = '';

  function phaseColor(phase) {
    if (themeColor && (phase === 'work' || phase === 'custom' || phase === 'stopwatch')) return themeColor;
    if (accentColor && (phase === 'shortBreak' || phase === 'longBreak')) return accentColor;
    return RING_COLOR[phase] || themeColor || '#FF2E7E';
  }

  function render(s) {
    if (!s) return;
    if (s.themeColor) themeColor = s.themeColor;
    if (s.accentColor) accentColor = s.accentColor;
    timeEl.textContent = s.display;
    phaseEl.textContent = s.phaseText;

    if (s.total > 0 && s.mode !== 'stopwatch') {
      const progress = s.remaining / s.total;
      ring.style.strokeDashoffset = CIRC * (1 - progress);
    } else {
      ring.style.strokeDashoffset = CIRC; // 满环
    }
    const col = phaseColor(s.phase);
    ring.style.stroke = col;

    icon.innerHTML = s.running
      ? '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>'
      : '<polygon points="6 3 20 12 6 21 6 3"/>';

    dot.style.background = s.running ? col : 'rgba(255,255,255,0.3)';
    dot.style.boxShadow = s.running ? '0 0 8px ' + col : 'none';
    const play = document.getElementById('fl-toggle');
    if (play) {
      play.style.background = col;
      play.style.boxShadow = '0 6px 18px ' + col + '73';
      play.style.color = isLight(col) ? '#1A1A1A' : '#FFFFFF';
    }
  }

  // 主题色很亮时，按钮上的图标要换成深色才看得清
  function isLight(hex) {
    const m = String(hex || '').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(m)) return false;
    const n = parseInt(m, 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) > 0.45;
  }

  if (api && api.onFloatState) api.onFloatState(render);
  if (api && api.sendFloatRequestState) api.sendFloatRequestState();

  document.getElementById('fl-toggle').addEventListener('click', () => api && api.sendFloatCmd('toggle'));
  document.getElementById('fl-reset').addEventListener('click', () => api && api.sendFloatCmd('reset'));
  document.getElementById('fl-skip').addEventListener('click', () => api && api.sendFloatCmd('skip'));
  document.getElementById('fl-close').addEventListener('click', () => api && api.closeFloat && api.closeFloat());
})();

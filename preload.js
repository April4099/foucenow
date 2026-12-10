const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  checkUpdate: () => ipcRenderer.invoke('check-update'),
  getVersion: () => ipcRenderer.invoke('get-version'),
  // 更新相关事件监听
  onUpdateAvailable: (callback) => ipcRenderer.on('update-available', (event, data) => callback(data)),
  onUpdateProgress: (callback) => ipcRenderer.on('update-progress', (event, data) => callback(data)),
  onUpdateDownloaded: (callback) => ipcRenderer.on('update-downloaded', (event, data) => callback(data)),
  onUpdateDone: (callback) => ipcRenderer.on('update-done', (event, data) => callback(data)),
  onUpdateNotAvailable: (callback) => ipcRenderer.on('update-not-available', () => callback()),
  onUpdateError: (callback) => ipcRenderer.on('update-error', (event, data) => callback(data)),
  // 启动恢复后自动安装的提示（下载好的包重启即装）
  onUpdateAutoInstalling: (callback) => ipcRenderer.on('update-auto-installing', (event, data) => callback(data)),
  onUpdateAutoInstallFailed: (callback) => ipcRenderer.on('update-auto-install-failed', (event, data) => callback(data)),
  // 渲染端主动拉取可能错过的事件
  pullUpdateEvent: () => ipcRenderer.invoke('pull-update-event'),
  pullUpdateEvents: () => ipcRenderer.invoke('pull-update-events'),
  // 渲染端触发下载 / 重启安装
  startUpdateDownload: () => ipcRenderer.invoke('update-start-download'),
  cancelUpdateDownload: () => ipcRenderer.invoke('update-cancel-download'),
  restartToUpdate: () => ipcRenderer.invoke('update-restart'),
  // 当前版本 / 待安装更新状态（侧栏与设置页常驻入口用）
  getUpdateState: () => ipcRenderer.invoke('get-update-state'),
  // 托盘：渲染层上报今日专注与计时状态；接收托盘菜单命令
  setTrayState: (state) => ipcRenderer.invoke('set-tray-state', state),
  onTrayCommand: (callback) => ipcRenderer.on('tray-cmd', (event, type) => callback(type)),
  // 全局快捷键：主进程直接触发的命令 + 启用状态
  onShortcutCommand: (callback) => ipcRenderer.on('shortcut-cmd', (event, type) => callback(type)),
  getShortcuts: () => ipcRenderer.invoke('shortcuts-get'),
  setShortcuts: (enabled) => ipcRenderer.invoke('shortcuts-set', enabled),
  // 窗口控制
  winMin: () => ipcRenderer.invoke('win-min'),
  winMax: () => ipcRenderer.invoke('win-max'),
  winHide: () => ipcRenderer.invoke('win-hide'),
  quitApp: () => ipcRenderer.invoke('app-quit'),
  // 悬浮专注钟（独立置顶窗口）相关
  onFloatState: (callback) => ipcRenderer.on('float-state', (event, state) => callback(state)),
  sendFloatState: (state) => ipcRenderer.send('float-state', state),
  onFloatCmd: (callback) => ipcRenderer.on('float-cmd', (event, type) => callback(type)),
  sendFloatCmd: (type) => ipcRenderer.send('float-cmd', type),
  onFloatRequestState: (callback) => ipcRenderer.on('float-request-state', () => callback()),
  sendFloatRequestState: () => ipcRenderer.send('float-request-state'),
  openFloat: () => ipcRenderer.invoke('open-float'),
  closeFloat: () => ipcRenderer.invoke('close-float'),
  onFloatWindowState: (callback) => ipcRenderer.on('float-window-state', (event, open) => callback(open)),
  // 专注护盾（全屏常驻置顶浮层）
  openShield: () => ipcRenderer.invoke('open-shield'),
  closeShield: () => ipcRenderer.invoke('close-shield'),
  onShieldWindowState: (callback) => ipcRenderer.on('shield-window-state', (event, open) => callback(open)),
  // 前台「分心应用」检测（Windows 专用）：配置 { apps, allow }，按停留时长上报
  startFocusMonitor: (cfg) => ipcRenderer.invoke('focus-monitor-start', cfg),
  stopFocusMonitor: () => ipcRenderer.invoke('focus-monitor-stop'),
  setDistractionApps: (cfg) => ipcRenderer.invoke('focus-monitor-set-apps', cfg),
  onFocusDistractionTime: (callback) => ipcRenderer.on('focus-distraction-time', (event, info) => callback(info)),
  // 离开检测：键鼠无动作按「时长 + 次数」计入分心
  startIdleMonitor: (cfg) => ipcRenderer.invoke('focus-idle-start', cfg),
  stopIdleMonitor: () => ipcRenderer.invoke('focus-idle-stop'),
  onFocusIdleTime: (callback) => ipcRenderer.on('focus-idle-time', (event, info) => callback(info)),
  // 自动本地备份（主进程 userData/backups）
  backupSave: (json) => ipcRenderer.invoke('backup-save', json),
  backupList: () => ipcRenderer.invoke('backup-list'),
  backupRead: (name) => ipcRenderer.invoke('backup-read', name),
  // 原生系统通知（主进程 Electron Notification，无需 HTML5 权限）
  showSystemNotification: (title, body) => ipcRenderer.invoke('show-notification', { title, body })
});

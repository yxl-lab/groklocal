import { app, BrowserWindow, shell, session, Menu, dialog, safeStorage } from 'electron'
import { join, resolve } from 'node:path'
import { start } from '../server/start.mjs'

const mac = process.platform === 'darwin'
app.setName('groklocal')
app.setPath(
  'userData',
  process.env.GROKLOCAL_DATA
    ? resolve(process.env.GROKLOCAL_DATA)
    : join(app.getPath('appData'), 'groklocal')
)
let win,
  service,
  stopping = false
function focus() {
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}
async function launch() {
  await app.whenReady()
  session.defaultSession.setPermissionRequestHandler((_wc, _p, respond) => respond(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
  const canRemember =
    (mac || process.platform === 'win32') &&
    (await safeStorage.isAsyncEncryptionAvailable().catch(() => false))
  service = await start(app.getPath('userData'), {
    storage: canRemember ? safeStorage : undefined,
    desktop: true,
    chooseFolder: async (name) => {
      const choice = await dialog.showOpenDialog(win, {
        title: 'groklocal · ' + name,
        properties: ['openDirectory'],
        message: name + ' · 授权只读访问 / Allow read-only access',
        buttonLabel: '授权 / Allow'
      })
      return choice.canceled ? null : choice.filePaths[0]
    },
    openOutputs: async (path) => {
      if (await shell.openPath(path)) throw Error('IO_ERROR')
    }
  })
  win = new BrowserWindow({
    title: 'groklocal',
    width: 1320,
    height: 862,
    minWidth: 820,
    minHeight: 590,
    show: false,
    backgroundColor: '#ffffff',
    ...(mac
      ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: 19 } }
      : { autoHideMenuBar: true }),
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      devTools: !app.isPackaged
    }
  })
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(mac ? [{ role: 'appMenu' }] : []),
      { role: 'editMenu' },
      {
        role: 'viewMenu',
        submenu: [
          { role: 'resetZoom' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          { role: 'togglefullscreen' }
        ]
      },
      { role: 'windowMenu' }
    ])
  )
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.on('will-attach-webview', (e) => e.preventDefault())
  win.on('close', (e) => {
    if (mac && !stopping) {
      e.preventDefault()
      win.hide()
    }
  })
  win.once('ready-to-show', focus)
  await win.loadURL(service.url)
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('activate', focus)
  app.on('second-instance', focus)
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', (e) => {
    if (stopping || !service) return
    e.preventDefault()
    stopping = true
    service.close().finally(() => app.quit())
  })
  launch().catch((e) => {
    dialog.showErrorBox('groklocal', '无法启动本机服务 / Local server failed to start\n' + e.message)
    app.quit()
  })
}

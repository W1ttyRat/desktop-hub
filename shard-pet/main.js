// Electron main process of the Shard desktop pet: transparent always-on-top window, cursor feed, drag and menu.
const { app, BrowserWindow, ipcMain, screen, Menu } = require('electron')
const path = require('path')

let win
app.whenReady().then(() => {
  const { workArea } = screen.getPrimaryDisplay()
  win = new BrowserWindow({
    width: 340, height: 640,
    x: workArea.x + workArea.width - 380, y: workArea.y + workArea.height - 640,
    transparent: true, frame: false, alwaysOnTop: true, skipTaskbar: true, hasShadow: false, resizable: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false },
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  win.webContents.on('console-message', (_e, _l, msg) => console.log('[page]', msg))
  win.webContents.on('render-process-gone', (_e, d) => console.log('[gone]', d.reason))
  win.loadFile('index.html')

  // tell the page where the cursor is relative to the window, so Shard can look at it
  setInterval(() => {
    if (win.isDestroyed()) return
    const c = screen.getCursorScreenPoint(), b = win.getBounds()
    win.webContents.send('cursor', { x: (c.x - b.x) / b.width, y: (c.y - b.y) / b.height })
  }, 50)
})

ipcMain.on('move-by', (_e, dx, dy) => { const [x, y] = win.getPosition(); win.setPosition(x + dx, y + dy) })
ipcMain.on('menu', () => Menu.buildFromTemplate([{ label: 'Quit Shard', click: () => app.quit() }]).popup({ window: win }))
app.on('window-all-closed', () => app.quit())

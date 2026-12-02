// Pembungkus desktop Laneflow. Aplikasinya sama dengan versi web (hasil `vite build`),
// dimuat dari berkas lokal. Data project tetap di penyimpanan lokal aplikasi (localStorage).
const { app, BrowserWindow, Menu, shell } = require('electron')
const path = require('node:path')

if (!app.requestSingleInstanceLock()) app.quit()

let win

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    title: 'Laneflow',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    backgroundColor: '#14161c',
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  })
  win.once('ready-to-show', () => win.show())
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))

  // Tautan luar dibuka di browser, bukan di jendela aplikasi.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url) }
  })
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Laneflow', submenu: [{ role: 'reload', label: 'Muat ulang' }, { role: 'toggleDevTools', label: 'Developer tools' }, { type: 'separator' }, { role: 'quit', label: 'Keluar' }] },
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'Tampilan', submenu: [{ role: 'resetZoom', label: 'Zoom normal' }, { role: 'zoomIn', label: 'Perbesar' }, { role: 'zoomOut', label: 'Perkecil' }, { type: 'separator' }, { role: 'togglefullscreen', label: 'Layar penuh' }] },
  ]))
  createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })

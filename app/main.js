/* Windows-Programm: Fenster, OBS-Verbindung (nur auf diesem PC erreichbar) und globale Tasten. */
const { app, BrowserWindow, session, ipcMain, globalShortcut, shell, clipboard } = require('electron');
const http = require('http'), fs = require('fs'), path = require('path');
const PORT = +process.env.VTUBER_PORT || 17890, HOST = '127.0.0.1', BASE = `http://${HOST}:${PORT}`;

app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion'); // läuft auch verdeckt weiter
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const FILES = { '/': 'index.html', '/obs': 'obs.html', '/figur.js': 'figur.js', '/rig.js': 'rig.js', '/app.js': 'app.js', '/obs.js': 'obs.js', '/tracking.js': 'tracking.js' };
const viewers = new Set(); let win, last = '';
const server = http.createServer((q, r) => {
  if (q.headers.host !== `${HOST}:${PORT}`) { r.writeHead(403).end(); return; }
  const p = q.url.split('?')[0];
  if (p === '/strom') { // Bewegungsdaten für die OBS-Quelle
    r.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    r.write(last ? `data:${last}\n\n` : ':\n\n'); viewers.add(r); q.on('close', () => viewers.delete(r)); return;
  }
  const f = FILES[p]; if (!f) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
  fs.createReadStream(path.join(__dirname, f)).pipe(r);
});
ipcMain.on('pose', (e, s) => { if (typeof s !== 'string' || s.length > 4000 || /[\r\n]/.test(s)) return; last = s; for (const v of viewers) if (v.writableLength < 65536) v.write(`data:${s}\n\n`); });
ipcMain.on('kopieren', () => clipboard.writeText(BASE + '/obs'));
ipcMain.handle('global', (e, on) => {
  globalShortcut.unregisterAll(); if (!on) return true;
  let ok = true; ['1', '2', '3', '4', '5', '6', '7', 'w', 'e'].forEach((k, i) => { ok = globalShortcut.register('Control+Shift+F' + (i + 1), () => win?.webContents.send('taste', k)) && ok; });
  return ok;
});

function open() {
  const own = u => { try { return new URL(u).origin === BASE; } catch { return false; } };
  session.defaultSession.setPermissionRequestHandler((wc, p, cb, d) => cb(p === 'media' && own(d.requestingUrl || wc.getURL())));
  session.defaultSession.setPermissionCheckHandler((wc, p, origin) => p === 'media' && own(origin));
  win = new BrowserWindow({ width: 1180, height: 860, minWidth: 420, minHeight: 420, title: 'Mein VTuber', backgroundColor: '#1c1530', autoHideMenuBar: true, icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, spellcheck: false, backgroundThrottling: false } });
  win.removeMenu(); win.on('closed', () => { win = null; });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, u) => { if (!own(u)) e.preventDefault(); });
  win.loadURL(BASE + '/');
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    server.once('error', e => { require('electron').dialog.showErrorBox('Mein VTuber', `Port ${PORT} ist schon belegt oder gesperrt (${e.code}). Starte den PC neu und versuche es noch einmal.`); app.quit(); });
    server.listen(PORT, HOST, open);
  });
  app.on('window-all-closed', () => app.quit());
}

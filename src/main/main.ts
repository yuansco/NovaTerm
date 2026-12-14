import { app, BrowserWindow, dialog, ipcMain, Menu, safeStorage, shell } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  AppConfig,
  CreateSessionPayload,
  IPC_CHANNELS,
  PaneNode,
  SerialProfile,
  SshProfile,
  WorkspaceState,
} from '../shared/types';
import { LogRecorder } from './logging/LogRecorder';
import { listAvailableSerialPorts } from './session/SerialSession';
import { SessionManager } from './session/SessionManager';
import { ConfigStore, createElectronSecretCipher } from './store/ConfigStore';
import { checkForUpdates, downloadAndInstallUpdate } from './updater/updateService';

let mainWindow: BrowserWindow | null = null;
let configStore: ConfigStore;
let sessionManager: SessionManager;
let isQuitting = false;

function resolveDefaultLogDir(): string {
  const configured = configStore.getConfig().logQuota.logDirectory?.trim();
  if (configured && fs.existsSync(configured)) {
    return configured;
  }
  return os.homedir();
}

function resolveUniqueLogFilePath(dir: string, date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const baseName = `log_${yyyy}${mm}${dd}`;

  const primary = path.join(dir, `${baseName}.txt`);
  if (!fs.existsSync(primary)) {
    return primary;
  }

  let index = 1;
  while (true) {
    const candidate = path.join(dir, `${baseName}-${index}.txt`);
    if (!fs.existsSync(candidate)) {
      return candidate;
    }
    index++;
  }
}

function refreshWorkspaceCwds(node: PaneNode, manager: SessionManager): PaneNode {
  if (node.kind === 'leaf') {
    if (node.sessionConfig.type === 'local') {
      const liveCwd = manager.getSessionCwd(node.id);
      if (liveCwd) {
        return {
          ...node,
          sessionConfig: {
            ...node.sessionConfig,
            cwd: liveCwd,
          },
        };
      }
    }
    return node;
  }
  return {
    ...node,
    first: refreshWorkspaceCwds(node.first, manager),
    second: refreshWorkspaceCwds(node.second, manager),
  };
}

function createWindow(): void {
  const savedState = configStore.getWorkspaceState();
  const bounds = savedState.windowBounds;

  mainWindow = new BrowserWindow({
    width: bounds?.width ?? 1280,
    height: bounds?.height ?? 800,
    x: bounds?.x,
    y: bounds?.y,
    minWidth: 720,
    minHeight: 480,
    icon: path.join(__dirname, '../../assets/icon.png'),
    frame: false,
    backgroundColor: '#1e2127',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (bounds?.isMaximized) {
    mainWindow.maximize();
  }

  mainWindow.webContents.on('context-menu', (_event, params) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (params.isEditable) {
      const editMenu = Menu.buildFromTemplate([
        { role: 'cut', enabled: params.editFlags.canCut },
        { role: 'copy', enabled: params.editFlags.canCopy },
        { role: 'paste', enabled: params.editFlags.canPaste },
        { type: 'separator' },
        { role: 'selectAll', enabled: params.editFlags.canSelectAll },
      ]);
      editMenu.popup({ window: mainWindow });
    } else if (params.selectionText.trim().length > 0) {
      const copyMenu = Menu.buildFromTemplate([
        { role: 'copy', enabled: params.editFlags.canCopy },
      ]);
      copyMenu.popup({ window: mainWindow });
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        void shell.openExternal(url);
      }
    } catch {
      // Ignore malformed URLs
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const allowedDevOrigin = process.env.VITE_DEV_SERVER_URL
      ? new URL(process.env.VITE_DEV_SERVER_URL).origin
      : 'http://localhost:5173';
    try {
      const parsed = new URL(targetUrl);
      const isAllowedFile = parsed.protocol === 'file:';
      const isAllowedDev = parsed.origin === allowedDevOrigin;
      if (!isAllowedFile && !isAllowedDev) {
        event.preventDefault();
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          void shell.openExternal(targetUrl);
        }
      }
    } catch {
      event.preventDefault();
    }
  });

  const rendererHtml = path.join(__dirname, '../renderer/index.html');
  const devUrl = process.env.VITE_DEV_SERVER_URL;

  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else if (fs.existsSync(rendererHtml)) {
    void mainWindow.loadFile(rendererHtml);
  } else {
    void mainWindow.loadURL('http://localhost:5173');
  }

  let windowBoundsTimer: NodeJS.Timeout | null = null;
  const persistWindowBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (windowBoundsTimer) {
      clearTimeout(windowBoundsTimer);
    }
    windowBoundsTimer = setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      const current = configStore.getWorkspaceState();
      const isMaximized = mainWindow.isMaximized();
      const rect = mainWindow.getNormalBounds();
      configStore.saveWorkspaceState({
        ...current,
        windowBounds: {
          width: rect.width,
          height: rect.height,
          x: rect.x,
          y: rect.y,
          isMaximized,
        },
      });
    }, 400);
  };

  mainWindow.on('resize', persistWindowBounds);
  mainWindow.on('move', persistWindowBounds);
  mainWindow.on('closed', () => {
    if (windowBoundsTimer) {
      clearTimeout(windowBoundsTimer);
      windowBoundsTimer = null;
    }
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle(
    IPC_CHANNELS.SESSION_CREATE,
    (_event, payload: CreateSessionPayload) => {
      return sessionManager.createSession(payload);
    },
  );

  ipcMain.on(IPC_CHANNELS.SESSION_WRITE, (_event, paneId: string, data: string) => {
    sessionManager.writeToSession(paneId, data);
  });

  ipcMain.on(
    IPC_CHANNELS.SESSION_RESIZE,
    (_event, paneId: string, cols: number, rows: number) => {
      sessionManager.resizeSession(paneId, cols, rows);
    },
  );

  ipcMain.handle(IPC_CHANNELS.SESSION_CLOSE, async (_event, paneId: string) => {
    await sessionManager.closeSession(paneId);
  });

  ipcMain.handle(IPC_CHANNELS.SESSION_GET_CWD, (_event, paneId: string) => {
    return sessionManager.getSessionCwd(paneId);
  });

  ipcMain.handle(IPC_CHANNELS.LOG_START, async (_event, paneId: string) => {
    if (!mainWindow) return null;
    const defaultDir = resolveDefaultLogDir();
    const result = await dialog.showSaveDialog(mainWindow, {
      title: '開始持續寫入 Log / Start Continuous Log',
      defaultPath: resolveUniqueLogFilePath(defaultDir),
      filters: [
        { name: 'Text / Log Files', extensions: ['txt', 'log'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (result.canceled || !result.filePath) {
      return null;
    }
    return sessionManager.startContinuousLog(paneId, result.filePath);
  });

  ipcMain.handle(IPC_CHANNELS.LOG_STOP, async (_event, paneId: string) => {
    await sessionManager.stopContinuousLog(paneId);
  });

  ipcMain.handle(
    IPC_CHANNELS.LOG_SAVE_SNAPSHOT,
    async (_event, _paneId: string, content: string) => {
      if (!mainWindow) return null;
      const defaultDir = resolveDefaultLogDir();
      const result = await dialog.showSaveDialog(mainWindow, {
        title: '儲存終端機 Log / Save Terminal Log',
        defaultPath: resolveUniqueLogFilePath(defaultDir),
        filters: [
          { name: 'Text / Log Files', extensions: ['txt', 'log'] },
          { name: 'All Files', extensions: ['*'] },
        ],
      });
      if (result.canceled || !result.filePath) {
        return null;
      }
      await LogRecorder.saveSnapshot(
        result.filePath,
        content,
        configStore.getConfig().logQuota.stripAnsi,
      );
      return { filePath: result.filePath };
    },
  );

  ipcMain.handle(IPC_CHANNELS.LOG_GET_STATUS, (_event, paneId: string) => {
    return sessionManager.isLogging(paneId);
  });

  ipcMain.handle(IPC_CHANNELS.CONFIG_LOAD, () => {
    return configStore.getConfig();
  });

  ipcMain.handle(IPC_CHANNELS.CONFIG_SAVE, (_event, nextConfig: AppConfig) => {
    const saved = configStore.saveConfig(nextConfig);
    sessionManager.updateLogQuota(saved.logQuota);
    return saved;
  });

  ipcMain.handle(IPC_CHANNELS.CONFIG_EXPORT, async () => {
    if (!mainWindow) return null;
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export NovaTerm Configuration',
      defaultPath: path.join(app.getPath('documents'), 'novaterm-config.json'),
      filters: [{ name: 'JSON Files', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) {
      return null;
    }
    const json = configStore.exportConfigJson();
    await fs.promises.writeFile(result.filePath, json, 'utf8');
    return { filePath: result.filePath };
  });

  ipcMain.handle(IPC_CHANNELS.CONFIG_IMPORT, async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Import NovaTerm Configuration',
      properties: ['openFile'],
      filters: [{ name: 'JSON Files', extensions: ['json'] }],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    const raw = await fs.promises.readFile(result.filePaths[0], 'utf8');
    const imported = configStore.importConfigJson(raw);
    sessionManager.updateLogQuota(imported.config.logQuota);
    return imported;
  });

  ipcMain.handle(IPC_CHANNELS.STATE_LOAD, () => {
    return configStore.getWorkspaceState();
  });

  ipcMain.handle(IPC_CHANNELS.STATE_SAVE, (_event, state: WorkspaceState) => {
    const existing = configStore.getWorkspaceState();
    const updatedTabs = state.tabs.map((tab) => ({
      ...tab,
      rootPane: refreshWorkspaceCwds(tab.rootPane, sessionManager),
    }));
    configStore.saveWorkspaceState({
      ...state,
      windowBounds: state.windowBounds ?? existing.windowBounds,
      tabs: updatedTabs,
    });
  });

  ipcMain.handle(IPC_CHANNELS.SSH_LIST, () => {
    return configStore.listSshProfiles();
  });

  ipcMain.handle(IPC_CHANNELS.SSH_UPSERT, (_event, profile: SshProfile) => {
    return configStore.upsertSshProfile(profile);
  });

  ipcMain.handle(IPC_CHANNELS.SSH_DELETE, (_event, profileId: string) => {
    return configStore.deleteSshProfile(profileId);
  });

  ipcMain.handle(IPC_CHANNELS.SERIAL_LIST, () => {
    return configStore.listSerialProfiles();
  });

  ipcMain.handle(IPC_CHANNELS.SERIAL_UPSERT, (_event, profile: SerialProfile) => {
    return configStore.upsertSerialProfile(profile);
  });

  ipcMain.handle(IPC_CHANNELS.SERIAL_DELETE, (_event, profileId: string) => {
    return configStore.deleteSerialProfile(profileId);
  });

  ipcMain.handle(IPC_CHANNELS.SERIAL_LIST_PORTS, async () => {
    return listAvailableSerialPorts();
  });

  ipcMain.handle(IPC_CHANNELS.DIALOG_PICK_KEY_FILE, async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select SSH Private Key',
      properties: ['openFile', 'showHiddenFiles'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  ipcMain.handle(IPC_CHANNELS.UPDATER_CHECK, async () => {
    return checkForUpdates();
  });

  ipcMain.handle(
    IPC_CHANNELS.UPDATER_INSTALL,
    async (_event, downloadUrl: string, fileName: string) => {
      return downloadAndInstallUpdate(downloadUrl, fileName, () => mainWindow);
    },
  );

  ipcMain.on(IPC_CHANNELS.WINDOW_MINIMIZE, () => {
    mainWindow?.minimize();
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_MAXIMIZE, () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_CLOSE, () => {
    mainWindow?.close();
  });
}

function ensureLinuxDesktopEntry(): void {
  if (process.platform !== 'linux') return;
    const iconSrc = path.join(__dirname, '../../assets/icon.png');
    const appsDir = path.join(os.homedir(), '.local/share/applications');
    const iconsDir = path.join(os.homedir(), '.local/share/icons');
    const systemDesktop = '/usr/share/applications/novaterm.desktop';

    if (!fs.existsSync(systemDesktop) && fs.existsSync(iconSrc)) {
      try {
        fs.mkdirSync(appsDir, { recursive: true });
        fs.mkdirSync(iconsDir, { recursive: true });
        const userIconPath = path.join(iconsDir, 'novaterm.png');
        fs.writeFileSync(userIconPath, fs.readFileSync(iconSrc));

        const execPath = process.execPath.endsWith('.bin')
          ? process.execPath.slice(0, -4)
          : process.execPath;
        const desktopEntry = [
          '[Desktop Entry]',
          'Name=NovaTerm',
          'Comment=Modern Ubuntu Desktop Terminal Emulator',
          `Exec="${execPath}" %U`,
          `Icon=${userIconPath}`,
          'Terminal=false',
          'Type=Application',
          'Categories=System;TerminalEmulator;',
          'StartupWMClass=novaterm',
          '',
        ].join('\n');
        fs.writeFileSync(path.join(appsDir, 'novaterm.desktop'), desktopEntry, 'utf8');
      } catch {
        // Ignore desktop entry registration errors
      }
    }
}

if (process.platform === 'linux') {
  app.setName('novaterm');
  const appWithDesktopName = app as unknown as { setDesktopName?: (name: string) => void };
  appWithDesktopName.setDesktopName?.('novaterm.desktop');
}

// Enable GPU hardware acceleration flags only if the user explicitly enabled useWebGL in config
try {
  const configPath = path.join(app.getPath('userData'), 'config.json');
  if (fs.existsSync(configPath)) {
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { useWebGL?: boolean };
    if (parsed.useWebGL) {
      app.commandLine.appendSwitch('enable-gpu-rasterization');
      app.commandLine.appendSwitch('enable-zero-copy');
      app.commandLine.appendSwitch('ignore-gpu-blocklist');
    }
  }
} catch {
  // Ignore startup config inspection errors
}

void app.whenReady().then(() => {
  ensureLinuxDesktopEntry();
  const userDataDir = app.getPath('userData');
  configStore = new ConfigStore(userDataDir, createElectronSecretCipher(safeStorage));

  // Adaptive coalescing buffer to prevent IPC saturation and CPU spikes under rapid log output
  const pendingDataByPane = new Map<string, string>();
  let pendingBytesTotal = 0;
  let dataBatchTimer: NodeJS.Timeout | null = null;
  const BATCH_INTERVAL_MS = 12; // ~80Hz: less than 1 frame budget (16.6ms), zero human-perceptible latency
  const MAX_BATCH_BYTES = 65536; // 64KB: flush immediately on large bursts to prevent memory pressure

  const flushDataBatch = () => {
    if (dataBatchTimer !== null) {
      clearTimeout(dataBatchTimer);
      dataBatchTimer = null;
    }
    pendingBytesTotal = 0;
    if (!mainWindow || mainWindow.isDestroyed()) {
      pendingDataByPane.clear();
      return;
    }
    for (const [paneId, data] of pendingDataByPane.entries()) {
      if (data) {
        mainWindow.webContents.send(IPC_CHANNELS.SESSION_DATA, { paneId, data });
      }
    }
    pendingDataByPane.clear();
  };

  sessionManager = new SessionManager(configStore, {
    onData: (event) => {
      const existing = pendingDataByPane.get(event.paneId) ?? '';
      pendingDataByPane.set(event.paneId, existing + event.data);
      pendingBytesTotal += event.data.length;

      // If accumulated data exceeds threshold, flush immediately to avoid latency and memory buildup
      if (pendingBytesTotal >= MAX_BATCH_BYTES) {
        flushDataBatch();
        return;
      }

      if (!dataBatchTimer) {
        dataBatchTimer = setTimeout(flushDataBatch, BATCH_INTERVAL_MS);
      }
    },
    onStatus: (event) => {
      if (pendingDataByPane.has(event.paneId)) {
        flushDataBatch();
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC_CHANNELS.SESSION_STATUS, event);
      }
    },
    onCwd: (event) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC_CHANNELS.SESSION_CWD, event);
      }
    },
  });

  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', (event) => {
  if (isQuitting) {
    return;
  }
  event.preventDefault();
  isQuitting = true;

  const current = configStore.getWorkspaceState();
  const updatedTabs = current.tabs.map((tab) => ({
    ...tab,
    rootPane: refreshWorkspaceCwds(tab.rootPane, sessionManager),
  }));
  configStore.saveWorkspaceState({
    ...current,
    tabs: updatedTabs,
  });

  void sessionManager.closeAll().finally(() => {
    app.exit(0);
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

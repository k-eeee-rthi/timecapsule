const { app, BrowserWindow, Tray, Menu, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

console.log('--- WIDGET STARTUP LOG ---');
console.log('App starting. __dirname is:', __dirname);

// Set a custom userData path inside the app's directory to avoid permission/cache lock conflicts
const customUserDataPath = path.join(__dirname, '.widget-data');
console.log('Using custom userData path:', customUserDataPath);
if (!fs.existsSync(customUserDataPath)) {
    fs.mkdirSync(customUserDataPath, { recursive: true });
}
app.setPath('userData', customUserDataPath);

let mainWindow;
let tray;
let config;

const configPath = path.join(customUserDataPath, 'widget-config.json');
console.log('Config file path will be:', configPath);

function loadConfig() {
    console.log('Loading config...');
    try {
        if (fs.existsSync(configPath)) {
            const data = fs.readFileSync(configPath, 'utf8');
            console.log('Read config data:', data);
            return JSON.parse(data);
        }
    } catch (e) {
        console.error('Failed to load config:', e);
    }
    console.log('Returning default config');
    return {
        x: 1060,
        y: 480,
        width: 380,
        height: 240,
        locked: false,
        alwaysOnTop: false
    };
}

function saveConfig(cfg) {
    console.log('Saving config:', cfg);
    try {
        fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2), 'utf8');
    } catch (e) {
        console.error('Failed to save config:', e);
    }
}

function createWindow() {
    console.log('createWindow called');
    config = loadConfig();
    console.log('Config applied:', config);

    mainWindow = new BrowserWindow({
        width: config.width,
        height: config.height,
        x: config.x,
        y: config.y,
        frame: false,
        transparent: true,
        alwaysOnTop: config.alwaysOnTop || false,
        resizable: false,
        skipTaskbar: config.locked, // Show in taskbar if unlocked
        show: false,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    });

    console.log('BrowserWindow instance created');

    // Register event listeners BEFORE loading the file
    mainWindow.once('ready-to-show', () => {
        console.log('ready-to-show event fired!');
        mainWindow.show();
        console.log('mainWindow.show() called');
    });

    // Send config on DOM finish load
    mainWindow.webContents.on('did-finish-load', () => {
        console.log('did-finish-load event fired');
        mainWindow.webContents.send('config-updated', config);
    });

    const htmlPath = path.join(__dirname, 'widget.html');
    console.log('Loading file:', htmlPath);
    mainWindow.loadFile(htmlPath);

    let saveTimeout;
    mainWindow.on('move', () => {
        console.log('Window move event detected');
        if (config.locked) return;
        clearTimeout(saveTimeout);
        saveTimeout = setTimeout(() => {
            const bounds = mainWindow.getBounds();
            config.x = bounds.x;
            config.y = bounds.y;
            saveConfig(config);
        }, 500);
    });

    mainWindow.on('close', (event) => {
        console.log('Window close event detected');
        if (!app.isQuiting) {
            event.preventDefault();
            mainWindow.hide();
            console.log('Window hidden instead of closed');
        }
    });

    mainWindow.on('focus', () => {
        console.log('Window gained focus');
        if (config.locked) {
            mainWindow.blur();
            console.log('Window blurred because it is locked');
        }
    });
}

function updateTrayMenu() {
    console.log('updateTrayMenu called');
    if (!tray) {
        console.log('Tray does not exist yet, skipping menu update');
        return;
    }

    try {
        const contextMenu = Menu.buildFromTemplate([
            {
                label: 'Lock Position',
                type: 'checkbox',
                checked: config.locked,
                click: (menuItem) => {
                    config.locked = menuItem.checked;
                    saveConfig(config);
                    mainWindow.setSkipTaskbar(config.locked);
                    mainWindow.webContents.send('config-updated', config);
                    updateTrayMenu();
                }
            },
            {
                label: 'Always on Top',
                type: 'checkbox',
                checked: config.alwaysOnTop,
                click: (menuItem) => {
                    config.alwaysOnTop = menuItem.checked;
                    mainWindow.setAlwaysOnTop(config.alwaysOnTop);
                    saveConfig(config);
                    updateTrayMenu();
                }
            },
            {
                label: 'Reset Position',
                click: () => {
                    config.x = 1060;
                    config.y = 480;
                    mainWindow.setBounds({
                        x: config.x,
                        y: config.y,
                        width: config.width,
                        height: config.height
                    });
                    mainWindow.setSkipTaskbar(config.locked);
                    saveConfig(config);
                    mainWindow.webContents.send('config-updated', config);
                }
            },
            { type: 'separator' },
            {
                label: 'Show Widget',
                click: () => mainWindow.show()
            },
            {
                label: 'Hide Widget',
                click: () => mainWindow.hide()
            },
            {
                label: 'Toggle DevTools',
                click: () => {
                    mainWindow.webContents.toggleDevTools();
                }
            },
            { type: 'separator' },
            {
                label: 'Quit',
                click: () => {
                    app.isQuiting = true;
                    app.quit();
                }
            }
        ]);

        tray.setContextMenu(contextMenu);
        console.log('Tray menu set successfully');
    } catch (e) {
        console.error('Failed to set tray menu:', e);
    }
}

console.log('Registering app.whenReady...');
app.whenReady().then(() => {
    console.log('app.whenReady resolved!');
    createWindow();

    const iconPath = path.join(__dirname, 'icon.ico');
    console.log('Creating tray icon from path:', iconPath);
    if (!fs.existsSync(iconPath)) {
        console.error('CRITICAL: icon.ico does not exist!');
    } else {
        console.log('icon.ico file exists, size:', fs.statSync(iconPath).size, 'bytes');
    }

    try {
        tray = new Tray(iconPath);
        console.log('Tray instance created successfully');
        tray.setToolTip('Desktop Time Widget');
        updateTrayMenu();
    } catch (e) {
        console.error('CRITICAL: Failed to create Tray instance:', e);
    }

    ipcMain.handle('get-config', () => {
        console.log('IPC get-config invoked');
        return config;
    });

    ipcMain.on('save-config', (event, newConfig) => {
        console.log('IPC save-config received:', newConfig);
        config = { ...config, ...newConfig };
        saveConfig(config);
        mainWindow.setSkipTaskbar(config.locked);
        updateTrayMenu();
        mainWindow.webContents.send('config-updated', config);
    });

    tray.on('click', () => {
        console.log('Tray click event detected');
        if (mainWindow.isVisible()) {
            mainWindow.hide();
        } else {
            mainWindow.show();
        }
    });
});

app.on('window-all-closed', (e) => {
    console.log('window-all-closed event fired');
    e.preventDefault();
});


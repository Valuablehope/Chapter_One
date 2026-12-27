const { autoUpdater } = require('electron-updater');
const logger = require('../config/logger');
const { createUpdateSettings } = require('./updateSettings');

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

let mainWindowRef = null;
let lastStatus = { status: 'checking' };
let appDbConfig = null;
let appDesktopPath = null;
let appUploadsDirs = [];

function emitStatus(status, payload = {}) {
  lastStatus = { status, ...payload };
  if (mainWindowRef && !mainWindowRef.isDestroyed()) {
    mainWindowRef.webContents.send('updater:status', lastStatus);
  }
}

function settings() {
  return createUpdateSettings(require('electron').app.getPath('userData'));
}

/** Checks GitHub and downloads a newer version if there is one. Installing always needs a click. */
async function check() {
  const { app } = require('electron');
  if (!app.isPackaged) {
    logger.info('Skipping update check: application is running in development mode.');
    emitStatus('up-to-date', { version: app.getVersion() });
    return;
  }
  // Already downloaded or being installed: a new check would hide the install button.
  if (['ready', 'backing-up', 'backup-done', 'backup-skipped'].includes(lastStatus.status)) return;
  try {
    if (await checkInternetConnection()) {
      emitStatus('checking');
      await autoUpdater.checkForUpdates();
    } else {
      logger.warn('Skipping update check: no active internet connection.');
      emitStatus('offline');
    }
  } catch (err) {
    logger.error('Failed to trigger update check.', { error: err.message });
    emitStatus('error', { error: err.message });
  }
}

async function automaticCheck() {
  if (settings().isAutoUpdateOn()) await check();
  else if (['checking', 'up-to-date'].includes(lastStatus.status)) emitStatus('off');
}

function getAutoUpdate() {
  return settings().isAutoUpdateOn();
}

function setAutoUpdate(on) {
  settings().setAutoUpdate(on);
  logger.info(`Automatic updates turned ${on ? 'on' : 'off'} on this till.`);
  automaticCheck();
  return settings().isAutoUpdateOn();
}

function getLastStatus() {
  return lastStatus;
}

/**
 * @param {Electron.BrowserWindow} mainWindow
 * @param {object} dbConfig  { host, port, user, password, database, connectionString? }
 * @param {string} desktopPath  Absolute path to the user's Desktop directory.
 * @param {string[]} [uploadsDirs]  Upload directories to stash before install, in
 *   preference order (persistent location first, legacy in-install-dir location last).
 */
async function init(mainWindow, dbConfig, desktopPath, uploadsDirs = []) {
  logger.info('Initializing GitHub Update Manager...');
  mainWindowRef = mainWindow;
  appDbConfig = dbConfig;
  appDesktopPath = desktopPath;
  appUploadsDirs = uploadsDirs;

  autoUpdater.logger = logger;
  autoUpdater.autoDownload = true;
  // Disabled so the app never installs silently on quit without first creating a backup.
  autoUpdater.autoInstallOnAppQuit = false;

  autoUpdater.on('checking-for-update', () => {
    logger.info('checking-for-update: Communicating with GitHub Releases...');
    emitStatus('checking');
  });

  autoUpdater.on('update-available', (info) => {
    logger.info(`update-available: Version ${info.version} identified on GitHub.`);
    emitStatus('downloading', { percent: 0, version: info.version });
  });

  autoUpdater.on('update-not-available', (info) => {
    // info.version is the latest release, which can be older than this app.
    const current = require('electron').app.getVersion();
    logger.info(`update-not-available: Nothing newer than ${current} (latest on GitHub: ${info.version}).`);
    emitStatus('up-to-date', { version: current });
  });

  autoUpdater.on('download-progress', (progressObj) => {
    logger.debug(`download-progress: ${Math.round(progressObj.percent)}% (${progressObj.bytesPerSecond} bps)`);
    emitStatus('downloading', { percent: progressObj.percent, speed: progressObj.bytesPerSecond });
  });

  autoUpdater.on('update-downloaded', (info) => {
    logger.info(`update-downloaded: Version ${info.version} cached successfully.`);
    emitStatus('ready', { version: info.version });
  });

  autoUpdater.on('error', (err) => {
    logger.error('Update sequence failed.', { error: err.message, stack: err.stack });
    emitStatus('error', { error: err.message });
  });

  setInterval(automaticCheck, CHECK_EVERY_MS);
  await automaticCheck();
}

/**
 * Creates a database backup on the client's Desktop, then installs the downloaded
 * update. Called by the app:installUpdate IPC handler. Backup failure is non-fatal
 * — the update proceeds regardless to avoid leaving clients on a broken version.
 */
async function backupAndInstall() {
  logger.info('User triggered update install. Starting pre-update backup...');

  if (appDbConfig && appDesktopPath) {
    emitStatus('backing-up');
    const { createBackup, buildTimestamp } = require('./dbBackup');
    const timestamp = buildTimestamp();

    try {
      const result = await createBackup(appDbConfig, appDesktopPath, timestamp);

      if (result.success) {
        logger.info(`Pre-update backup saved to: ${result.backupPath}`);
        emitStatus('backup-done', { backupPath: result.backupPath });
      } else {
        logger.warn(`Backup skipped: ${result.error}`);
        emitStatus('backup-skipped', { error: result.error });
      }
    } catch (err) {
      logger.error('Backup threw an unexpected error.', { error: err.message });
      emitStatus('backup-skipped', { error: err.message });
    }

    if (appUploadsDirs.length > 0) {
      try {
        const { backupUploads } = require('./uploadsBackup');
        const uploadsResult = backupUploads(appUploadsDirs, appDesktopPath, timestamp);
        if (!uploadsResult.success) {
          logger.warn(`Uploads stash skipped: ${uploadsResult.error}`);
        }
      } catch (err) {
        logger.error('Uploads stash threw an unexpected error.', { error: err.message });
      }
    }

    // Brief pause so the UI can render the backup status before the process quits.
    await new Promise(r => setTimeout(r, 1500));
  } else {
    logger.warn('DB config or desktop path not available — backup skipped.');
  }

  logger.info('Proceeding with quitAndInstall.');
  autoUpdater.quitAndInstall();
}

function checkInternetConnection() {
  return new Promise((resolve) => {
    require('dns').resolve('github.com', (err) => resolve(!err));
  });
}

module.exports = { init, backupAndInstall, getLastStatus, check, getAutoUpdate, setAutoUpdate };

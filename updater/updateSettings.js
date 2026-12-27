const fs = require('fs');
const path = require('path');
const logger = require('../config/logger');

// One small file per till in the app's data folder, which updates leave alone.
function createUpdateSettings(userDataPath) {
  const file = path.join(userDataPath, 'update-settings.json');
  return {
    /** On unless an admin turned it off: every till before this setting existed updated itself. */
    isAutoUpdateOn() {
      if (!fs.existsSync(file)) return true;
      try {
        return JSON.parse(fs.readFileSync(file, 'utf8')).autoUpdate !== false;
      } catch (err) {
        logger.error(`Could not read ${file}: ${err.message}`);
        return true;
      }
    },
    setAutoUpdate(on) {
      fs.writeFileSync(file, JSON.stringify({ autoUpdate: on === true }), 'utf8');
    },
  };
}

module.exports = { createUpdateSettings };

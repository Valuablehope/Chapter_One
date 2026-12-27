// The installer for a new PC: the same app plus the PostgreSQL setup file.
// Updates use the normal, much smaller installer, because an existing till
// already has PostgreSQL. Never published as an update (no latest.yml upload).
const { build } = require('./package.json');

module.exports = {
  ...build,
  directories: { ...build.directories, output: 'dist-installer/full' },
  extraResources: [...build.extraResources, { from: 'installers', to: 'installers' }],
  nsis: { ...build.nsis, artifactName: 'Chapter-One-POS-Full-Setup-${version}.${ext}' },
  publish: null,
};

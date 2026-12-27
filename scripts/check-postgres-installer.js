// Git LFS leaves a tiny text placeholder when the real file was not downloaded.
// 4.1.0 shipped that placeholder, so new PCs could not install PostgreSQL.
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '../installers/postgresql-installer.exe');
const problem = !fs.existsSync(file) ? 'is missing'
  : fs.statSync(file).size < 50 * 1024 * 1024 ? 'is only a placeholder (run: git lfs pull)'
  : null;
if (problem) {
  console.error(`installers/postgresql-installer.exe ${problem}`);
  process.exit(1);
}
console.log('PostgreSQL setup file is present.');

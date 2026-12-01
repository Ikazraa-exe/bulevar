/**
 * Helper otomatis untuk memastikan binary Electron terekstrak dengan benar
 * pada Node.js v26+ & npm v11+ (yang memblokir postinstall secara default).
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const electronDir = path.join(__dirname, 'node_modules', 'electron');
const distDir = path.join(electronDir, 'dist');
const pathTxt = path.join(electronDir, 'path.txt');
const exePath = path.join(distDir, 'electron.exe');

async function ensureElectronBinary() {
  if (fs.existsSync(pathTxt) && fs.existsSync(exePath)) {
    return;
  }

  console.log('[Setup] Menyiapkan binary Electron untuk Desktop Floating Overlay...');
  const keepAlive = setInterval(() => {}, 500);

  try {
    const { downloadArtifact } = require('@electron/get');
    const { version } = require('./node_modules/electron/package.json');

    const zipPath = await downloadArtifact({
      version,
      artifactName: 'electron',
      platform: process.platform,
      arch: process.arch
    });

    fs.mkdirSync(distDir, { recursive: true });

    // Gunakan tar.exe bawaan Windows 10/11 (jauh lebih cepat & kompatibel penuh dengan Node v26)
    try {
      execFileSync('tar.exe', ['-xf', zipPath, '-C', distDir], { stdio: 'inherit' });
    } catch {
      const extract = require('extract-zip');
      await extract(zipPath, { dir: distDir });
    }

    fs.writeFileSync(pathTxt, 'electron.exe', 'utf-8');
    console.log('[Setup] Binary Electron siap digunakan!');
  } finally {
    clearInterval(keepAlive);
  }
}

ensureElectronBinary().catch((err) => {
  console.error('[Setup] Gagal menyiapkan binary Electron:', err);
  process.exit(1);
});

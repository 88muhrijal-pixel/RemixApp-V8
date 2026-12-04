#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';
const isProd = process.argv.includes('--prod');
const noBrowser = process.argv.includes('--no-browser');
const port = Number(process.env.PORT) || (isProd ? 8080 : 3000);
const appUrl = `http://localhost:${port}`;

function checkNodeVersion() {
  const [majorStr, minorStr] = process.versions.node.split('.');
  const major = Number(majorStr);
  const minor = Number(minorStr);
  if (major < 20 || (major === 20 && minor < 19)) {
    console.warn(
      `[PERINGATAN] Node.js v${process.versions.node} terdeteksi. Disarankan menggunakan Node.js v20.19+ atau v22 LTS.`,
    );
  }
}

function ensureDependencies() {
  const nodeModulesDir = path.join(rootDir, 'node_modules');
  const viteBin = path.join(
    nodeModulesDir,
    '.bin',
    isWindows ? 'vite.cmd' : 'vite',
  );
  if (!fs.existsSync(nodeModulesDir) || !fs.existsSync(viteBin)) {
    console.log('Menginstal dependensi aplikasi untuk pertama kali...');
    const res = spawnSync(npmCmd, ['install', '--no-audit', '--no-fund'], {
      cwd: rootDir,
      stdio: 'inherit',
      shell: isWindows,
    });
    if (res.status !== 0) {
      console.error('[ERROR] Gagal menginstal dependensi.');
      process.exit(res.status ?? 1);
    }
  }
}

function ensureProductionBuild() {
  if (!isProd) return;
  const distIndex = path.join(rootDir, 'dist', 'index.html');
  if (!fs.existsSync(distIndex)) {
    console.log('Membangun bundle produksi (npm run build)...');
    const res = spawnSync(npmCmd, ['run', 'build'], {
      cwd: rootDir,
      stdio: 'inherit',
      shell: isWindows,
    });
    if (res.status !== 0) {
      console.error('[ERROR] Gagal membangun aplikasi.');
      process.exit(res.status ?? 1);
    }
  }
}

function openBrowser(url) {
  if (noBrowser) return;
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], {
        detached: true,
        stdio: 'ignore',
      }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], {
        detached: true,
        stdio: 'ignore',
      }).unref();
    } else {
      spawn('xdg-open', [url], {
        detached: true,
        stdio: 'ignore',
      }).unref();
    }
  } catch {
    // Abaikan jika browser tidak dapat dibuka otomatis (mis. mode headless)
  }
}

function waitForServerAndOpenBrowser() {
  const start = Date.now();
  const maxWaitMs = 45_000;

  const check = () => {
    const req = http.get(`${appUrl}/api/health`, (res) => {
      res.resume();
      if (res.statusCode && res.statusCode < 500) {
        console.log(`\nInventaApp siap diakses di ${appUrl}\n`);
        openBrowser(appUrl);
        return;
      }
      retry();
    });
    req.on('error', retry);
    req.setTimeout(1500, () => {
      req.destroy();
      retry();
    });
  };

  const retry = () => {
    if (Date.now() - start > maxWaitMs) return;
    setTimeout(check, 600);
  };

  setTimeout(check, 800);
}

checkNodeVersion();
ensureDependencies();
ensureProductionBuild();

console.log(
  `Menjalankan InventaApp (${isProd ? 'Produksi' : 'Pengembangan'}) di ${appUrl} ...`,
);

const scriptName = isProd ? 'start' : 'dev';
const child = spawn(npmCmd, ['run', scriptName], {
  cwd: rootDir,
  stdio: 'inherit',
  shell: isWindows,
  env: {
    ...process.env,
    PORT: String(port),
    ...(isProd ? { NODE_ENV: 'production' } : {}),
  },
});

waitForServerAndOpenBrowser();

const forwardSignal = (signal) => {
  if (!child.killed) {
    child.kill(signal);
  }
};

process.on('SIGINT', () => forwardSignal('SIGINT'));
process.on('SIGTERM', () => forwardSignal('SIGTERM'));

child.on('exit', (code) => {
  process.exit(code ?? 0);
});

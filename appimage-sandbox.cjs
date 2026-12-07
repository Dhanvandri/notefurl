const { execFile } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const { registerHooks } = require('node:module');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { promisify } = require('node:util');

if (module.isPreloading) {
  // Patch the pinned builder's launcher in memory before it creates the AppImage.
  const launcherModule = require.resolve('app-builder-lib/out/targets/appimage/appImageUtil.js');
  const launcherURL = pathToFileURL(launcherModule).href;
  registerHooks({
    load(url, context, nextLoad) {
      const result = nextLoad(url, context);
      if (url !== launcherURL) return result;

      const source = readFileSync(launcherModule, 'utf8').replace(/\r\n/g, '\n');
      const start = source.indexOf('HAVE_NO_SANDBOX=0\n');
      const end = source.indexOf('atexit()\n', start);
      const fallbackArgument = ' "\\${NO_SANDBOX[@]}"';
      const launcher = source.slice(end);
      if (start < 0 || end < start || !source.slice(start, end).includes('NO_SANDBOX=(--no-sandbox)') ||
          launcher.split(fallbackArgument).length !== 3) {
        throw new Error('Electron Builder’s AppImage launcher changed. Review its sandbox handling before packaging.');
      }
      return { ...result, source: source.slice(0, start) + launcher.replaceAll(fallbackArgument, '') };
    },
  });
}

// Check the launcher in the actual artifact before CI can upload it.
module.exports = async function verifyAppImage({ file }) {
  if (process.platform !== 'linux' || !file?.endsWith('.AppImage')) return;

  const directory = await mkdtemp(path.join(tmpdir(), 'notefurl-appimage-'));
  try {
    await promisify(execFile)(path.resolve(file), ['--appimage-extract', 'AppRun'], { cwd: directory });
    const launcher = await readFile(path.join(directory, 'squashfs-root', 'AppRun'), 'utf8');
    if (launcher.includes('--no-sandbox')) {
      throw new Error('The packaged AppImage launcher can disable Electron’s sandbox.');
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
};

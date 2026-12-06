import './build.mjs';
import { build, Platform, Arch } from 'electron-builder';
import { resolve } from 'node:path';

const config = process.platform === 'win32' && process.arch === 'x64'
  ? { electronDist: resolve('node_modules/electron/dist') }
  : {};
await build({
  config,
  targets: Platform.WINDOWS.createTarget([process.argv[2] ?? 'nsis'], Arch.x64),
});

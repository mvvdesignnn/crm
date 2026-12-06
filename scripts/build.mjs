import { spawnSync } from 'node:child_process';
import { build } from 'vite';
const checked = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit'], {
  stdio: 'inherit',
});
if (checked.status !== 0) process.exit(checked.status ?? 1);
await build();
await import('./build-electron.mjs');

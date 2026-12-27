import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const commands = new Map([
  ['up', ['up', '--build', '--wait', '--wait-timeout', '240']],
  ['down', ['down']],
  ['check', ['config', '--quiet']],
  ['status', ['ps']],
]);
const action = process.argv[2] ?? 'up';
if (!commands.has(action)) throw new Error('Use up, down, check or status.');

const folder = join(homedir(), '.recruitflow-demo');
const file = join(folder, 'credentials.json');
mkdirSync(folder, { recursive: true, mode: 0o700 });
try {
  writeFileSync(file, JSON.stringify({
    password: randomBytes(32).toString('hex'),
    session: randomBytes(48).toString('hex'),
  }), { flag: 'wx', mode: 0o600 });
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
}
const { password, session } = JSON.parse(readFileSync(file, 'utf8'));
if (!/^[a-f0-9]{64}$/.test(password) || !/^[a-f0-9]{96}$/.test(session)) {
  throw new Error('Restore your original demo credentials before restarting.');
}
const result = spawnSync('docker', ['compose', '-f', 'compose.yaml', ...commands.get(action)], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, RF_DB_PASSWORD: password, RF_SESSION_SECRET: session },
});
if (result.error?.code === 'ENOENT') console.error('Install Docker with Compose v2 and start Docker Desktop.');
if (result.status === 0 && action === 'up') console.log('RecruitFlow demo ready at http://localhost:3080');
process.exitCode = result.status ?? 1;

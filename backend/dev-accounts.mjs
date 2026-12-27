// Run from backend with node dev-accounts.mjs. Local development only.
import { randomBytes, randomUUID } from 'node:crypto';
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
if (process.env.NODE_ENV === 'production') throw Error('Local development only');
const origin = 'http://localhost:3000';
const port = 3001;
const base = 'http://127.0.0.1:' + port + '/api';
const run = cmd => execSync(cmd, { stdio: 'inherit' });
// Never stop a running server or migrate a database from the caller's environment.
await new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', () => reject(Error('Stop the old NestJS server on port 3001 with Ctrl+C first.')));
    server.listen(port, '127.0.0.1', () => server.close(resolve));
});
process.env.NODE_ENV = 'development';
process.env.HOST = '127.0.0.1';
process.env.PORT = String(port);
process.env.FRONTEND_ORIGIN = origin;
process.env.DATABASE_URL = 'postgres://postgres:postgres@localhost:52414/template1?sslmode=disable';
const packages = ['prisma', '@prisma/client', '@prisma/adapter-pg', 'pg', 'dotenv', 'jose', 'zod'];
if (!packages.every(name => existsSync('node_modules/' + name + '/package.json'))) {
    run('npm install prisma@7 @prisma/client@7 @prisma/adapter-pg@7 pg@8 dotenv@17 jose@6 zod@4');
}
run('npx --no-install prisma dev --name recruitflow-local --port 52413 --db-port 52414 --shadow-db-port 52415 --detach');
run('npx --no-install prisma generate');
run('npx --no-install prisma migrate deploy');
run('npm run build');
const entry = ['./dist/src/main.js', './dist/main.js'].find(file => existsSync(file));
if (!entry) throw Error('NestJS entry point missing after build');
// A fresh signing key on each local restart invalidates earlier sessions.
process.env.JWT_SECRET = randomBytes(48).toString('base64url');
await import(entry);
let ready = false;
for (let i = 0; i < 60; i++) {
    if (await fetch(base + '/health').then(r => r.ok).catch(() => false)) { ready = true; break }
    await pause(250);
}
if (!ready) throw Error('API startup timed out');

async function checkAccounts() {
    const { PrismaClient } = await import('@prisma/client');
    const { PrismaPg } = await import('@prisma/adapter-pg');
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
    const credentials = { email: randomUUID() + '@example.com', password: randomBytes(24).toString('hex') };
    const user = { ...credentials, name: 'RecruitFlow Demo' };
    let id;
    const call = (path, body, cookie = '') => fetch(base + '/auth/' + path, {
        method: body ? 'POST' : 'GET', headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookie },
        body: body ? JSON.stringify(body) : undefined,
    });
    try {
        assert.equal((await call('me')).status, 401);
        assert.equal((await call('register', { ...user, password: 'short' })).status, 400);
        const response = await call('register', user);
        assert.equal(response.status, 201);
        const created = await response.json();
        id = created.id;
        assert.equal(created.email, user.email);
        assert.equal('passwordHash' in created, false);
        assert.equal((await call('register', user)).status, 409);
        assert.equal((await call('login', { ...credentials, password: credentials.password + 'x' })).status, 401);
        const login = await call('login', credentials);
        assert.equal(login.status, 200);
        const raw = login.headers.get('set-cookie');
        assert.ok(raw?.includes('HttpOnly'));
        const cookie = raw.split(';')[0];
        const me = await call('me', undefined, cookie);
        assert.equal((await me.json()).id, id);
        assert.equal((await call('logout', {}, cookie)).status, 204);
        assert.equal((await call('me', undefined, cookie)).status, 401);
    } finally {
        if (id) await db.recruiter.deleteMany({ where: { id, email: user.email } });
        await db.$disconnect();
    }
}
try { await checkAccounts(); console.log('RecruitFlow accounts OK | http://localhost:3000'); }
catch (error) { console.error('Account checks failed', error); process.exit(1) }

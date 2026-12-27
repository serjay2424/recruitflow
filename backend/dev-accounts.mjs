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
const checkOnly = process.argv.includes('--check');
const origin = 'http://localhost:3000';
const port = 3011;
const base = 'http://127.0.0.1:' + port + '/api';
const run = cmd => {
    console.log('RecruitFlow > ' + cmd);
    execSync(cmd, { stdio: 'inherit', windowsHide: true });
};
// Never stop a running server or migrate a database from the caller's environment.
await new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', () => reject(Error('The accounts server port 3011 is already in use.')));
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
run('npx --no-install prisma generate');
// Keep the local server alive for the lifetime of this development process.
const { Client } = await import('pg');
const { spawn } = await import('node:child_process');
const { join } = await import('node:path');
const { mkdirSync } = await import('node:fs');
async function startAccountsDatabase() {
    // Isolate this project's Prisma metadata from the old CLI instance.
    const keys = ['LOCALAPPDATA', 'APPDATA', 'XDG_DATA_HOME'];
    const previous = new Map(keys.map(key => [key, process.env[key]]));
    const folder = join(process.env.LOCALAPPDATA || (await import('node:os')).homedir(), 'RecruitFlow', 'accounts');
    mkdirSync(folder, { recursive: true });
    try {
        for (const key of keys) process.env[key] = folder;
        const { startPrismaDevServer } = await import('@prisma/dev');
        console.log('RecruitFlow > Starting recruitflow-accounts on a separate local database');
        // VS Code can restart Node before the previous database lock expires.
        // Let Prisma recover stale locks. Never remove a lock or change data folders.
        for (let attempt = 0; ; attempt++) {
            try {
                return await startPrismaDevServer({
                    name: checkOnly ? 'recruitflow-ci' : 'recruitflow-accounts',
                    persistenceMode: checkOnly ? 'stateless' : 'stateful',
                    port: 53413, databasePort: 53414, shadowDatabasePort: 53415,
                });
            } catch (error) {
                if (error.name !== 'ServerAlreadyRunningError' || attempt >= 20) throw error;
                if (attempt === 0) console.log('RecruitFlow > Waiting for the previous database process to release its lock...');
                await pause(1500);
            }
        }
    } finally {
        for (const [key, value] of previous) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
    }
}
const localDb = await startAccountsDatabase();
process.env.DATABASE_URL = localDb.database.connectionString;
for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => { await localDb.close(); process.exit(0); });
}
try {
    for (let attempt = 1; attempt <= 20; attempt++) {
        const probe = new Client({
            connectionString: process.env.DATABASE_URL,
            connectionTimeoutMillis: 1500, query_timeout: 2000
        });
        try {
            await probe.connect();
            await probe.query('SELECT 1');
            break;
        } catch (error) {
            if (attempt === 20) throw error;
            await pause(500);
        } finally { await probe.end().catch(() => { }); }
    }
    console.log('RecruitFlow > PostgreSQL ready. Applying migrations');
    // The embedded database needs the Node event loop while Prisma runs.
    await new Promise((resolve, reject) => {
        const migration = spawn(process.execPath,
            ['node_modules/prisma/build/index.js', 'migrate', 'deploy'],
            { stdio: 'inherit', windowsHide: true });
        migration.once('error', reject);
        migration.once('close', code => code === 0 ? resolve() : reject(Error('Migration failed: ' + code)));
    });
} catch (error) {
    await localDb.close();
    throw error;
}
run('npx --no-install tsc -p tsconfig.build.json --outDir dist/accounts-dev --incremental false');
const entry = ['./dist/accounts-dev/src/main.js', './dist/accounts-dev/main.js'].find(file => existsSync(file));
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
        const read = async token => (await call('workspace', undefined, token)).json();
        const write = (revision, data, token = cookie) => call('workspace', { owner: id, revision, jobs: [], rows: [], ...data }, token);
        const record = { name: 'Test Person', email: 'test@example.com', role: 'Engineer', stage: 'Applied' };
        const job = { title: record.role, location: 'Remote', open: true };
        assert.equal((await call('workspace')).status, 401);
        assert.equal((await write(0, { jobs: [job], rows: [record] })).status, 200);
        assert.equal((await write(0, { remove: record.email })).status, 409);
        assert.equal((await write(1, { rows: [{ ...record, previous: record.email, stage: 'Interview', note: 'Test note' }] })).status, 200);
        const workspace = await read(cookie);
        assert.equal(workspace.rows[0].events.length, 2);
        assert.equal(workspace.rows[0].stage, 'Interview');
        assert.ok(workspace.rows[0].events.some(event => event.note === 'Test note'));
        const other = { ...credentials, email: randomUUID() + '@example.com' };
        const second = await call('register', { ...other, name: 'Isolation Test' });
        assert.equal(second.status, 201);
        const secondId = (await second.json()).id;
        try {
            const secondLogin = await call('login', other);
            const token = secondLogin.headers.get('set-cookie').split(';')[0];
            assert.equal((await read(token)).rows.length, 0);
            assert.equal((await read(token)).agenda.length, 0);
            const foreignTask = { id: randomUUID(), kind: 'Task', title: 'Check isolation',
                date: '2027-01-01', time: '', email: record.email, done: false };
            assert.equal((await write(0, { owner: secondId, agenda: [foreignTask] }, token)).status, 400);
            assert.equal((await write(0, { owner: secondId, agenda: [{...foreignTask, email:''}] }, token)).status, 200);
            assert.equal((await read(cookie)).agenda.length, 0);
            assert.equal((await write(2, { remove: record.email }, token)).status, 403);
            assert.equal((await write(1, { owner: secondId, remove: record.email }, token)).status, 409);
            assert.equal((await read(cookie)).rows.length, 1);
            const route = 'workspace/' + workspace.rows[0].id + '/';
            const attach = (kind, name, bytes, session = cookie) => {
                const body = new FormData();
                body.append('file', new Blob([bytes]), name);
                return fetch(base + '/auth/' + route + kind, {
                    method: 'POST', headers: { Origin: origin, Cookie: session }, body,
                });
            };
            const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF');
            const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF9sAAAAASUVORK5CYII=', 'base64');
            for (const [kind, name, bytes] of [['photo', 'test.png', png], ['resume', 'test.pdf', pdf]]) {
                assert.equal((await attach(kind, name, bytes)).status, 200);
                assert.equal((await attach(kind, name, bytes, token)).status, 404);
                assert.equal((await call(route + kind, undefined, token)).status, 404);
                assert.equal((await call(route + kind)).status, 401);
                const downloaded = await call(route + kind, undefined, cookie);
                assert.equal(downloaded.status, 200);
                assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()), bytes);
            }
            assert.equal((await attach('resume', 'invalid.pdf', png)).status, 400);
            assert.equal((await attach('photo', 'invalid.png', pdf)).status, 400);
            const metadata = (await read(cookie)).rows[0].files;
            assert.equal(metadata.length, 2);
            assert.ok(metadata.every(file => !('bytes' in file)));
            console.log('RecruitFlow attachments OK');
            if (checkOnly) {
                const teamPath = 'shared/' + id;
                const grant = role => call('member', {memberId:secondId,role}, cookie);
                const advance = () => call(teamPath, {revision:2,id:workspace.rows[0].id,stage:'Offer'}, token);
                assert.equal((await call(teamPath,undefined,token)).status,403);
                assert.equal((await grant('HiringManager')).status,200);
                const shared = await (await call(teamPath,undefined,token)).json();
                assert.deepEqual(Object.keys(shared.owner.jobs[0].candidates[0]).sort(),['id','name','stage']);
                assert.equal((await advance()).status,403);
                assert.equal((await grant('Recruiter')).status,200);
                assert.equal((await advance()).status,200);
                assert.equal((await advance()).status,409);
                assert.equal((await read(cookie)).rows[0].stage,'Offer');
                assert.equal((await grant('Remove')).status,200);
                assert.equal((await call(teamPath,undefined,token)).status,403);
                const team=await (await call('team',undefined,cookie)).json();
                assert.ok(team.activity.some(e=>e.actorId===secondId && e.action==='Stage: Offer'));
                const key=(await (await call('security',{action:'recovery',password:other.password},token)).json()).key;
                const reset={email:other.email,key,password:randomBytes(24).toString('hex')};
                assert.equal((await call('recover',reset)).status,200);
                assert.equal((await call('me',undefined,token)).status,401);
                assert.equal((await call('recover',reset)).status,401);
                console.log('Team roles, audit, recovery OK');
            }
        } finally {
            await db.recruiter.deleteMany({ where: { id: secondId, email: other.email } });
        }
        const rev=checkOnly?3:2;
        const interview = { id: randomUUID(), kind: 'Interview', title: 'Design review',
            date: '2027-03-10', time: '09:00', email: record.email, done: false };
        const task = { ...interview, id: randomUUID(), kind: 'Task', title: 'Feedback', time: '' };
        assert.equal((await write(rev+0, { agenda: [task, interview] })).status, 200);
        assert.equal((await read(cookie)).agenda.length, 2);
        assert.equal((await write(rev+0, { agenda: [task] })).status, 409);
        assert.equal((await write(rev+1, { agenda: [{ ...interview, date: '2027-02-30' }] })).status, 400);
        assert.equal((await write(rev+1, { agenda: [{ ...interview, id: randomUUID() }] })).status, 409);
        const changedEmail = 'updated@example.com';
        assert.equal((await write(rev+1, { rows: [{ ...record, previous: record.email, email: changedEmail }] })).status, 200);
        assert.ok((await read(cookie)).agenda.every(item => item.email === changedEmail));
        assert.equal((await write(rev+2, { remove: changedEmail })).status, 200);
        const detached = (await read(cookie)).agenda;
        assert.equal(detached.length, 2);
        assert.ok(detached.every(item => item.email === ''));
        assert.equal(detached.find(item => item.kind === 'Interview').done, true);
        console.log('RecruitFlow calendar and tasks OK');
        assert.equal((await read(cookie)).rows.length, 0);
        console.log('RecruitFlow workspace OK');
        if (checkOnly) {
            // The earlier registration and recovery checks consumed the shared IP quota.
            await pause(61000);
            const {generateSync}=await import('otplib');
            const security=(action,otp)=>call('security',{action,password:credentials.password,otp},cookie);
            const {secret}=await (await security('setup')).json();
            if (Date.now()%30000 > 26000) await pause(4100);
            const otp=generateSync({secret});
            assert.equal((await security('enable',otp)).status,200);
            assert.equal((await call('login',credentials)).status,401);
            assert.equal((await call('login',{...credentials,otp})).status,401);
            await pause(30500 - Date.now()%30000);
            const freshLogin=await call('login',{...credentials,otp:generateSync({secret})});
            assert.equal(freshLogin.status,200);
            console.log('Two-factor enrollment and one-time code checks OK');
        }
        assert.equal((await call('logout', {}, cookie)).status, 204);
        assert.equal((await call('me', undefined, cookie)).status, 401);
    } finally {
        if (id) await db.recruiter.deleteMany({ where: { id, email: user.email } });
        await db.$disconnect();
    }
}
try { await checkAccounts(); console.log('RecruitFlow accounts OK | http://localhost:3000'); }
catch (error) { console.error('Account checks failed', error); process.exit(1) }
if (checkOnly) {
    await localDb.close();
    process.exit(0);
}

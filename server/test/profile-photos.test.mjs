import assert from 'node:assert/strict';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import sharp from 'sharp';

test('profile photos are stored, normalized, protected, and replaced atomically', async () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const dir = await mkdtemp(path.join(os.tmpdir(), 'vibematch-photo-test-'));
  let server;
  let sqlite;
  try {
    process.env.NODE_ENV = 'test';
    process.env.VIBEMATCH_DB_PATH = path.join(dir, 'data', 'vibematch.db');
    process.env.SUPABASE_URL = '';
    process.env.SUPABASE_SERVICE_ROLE_KEY = '';
    process.env.SUPABASE_ANON_KEY = '';
    await mkdir(path.join(dir, 'data'));
    await writeFile(path.join(dir, 'package.json'), '{"type":"module"}');
    await cp(path.join(root,'dist'),path.join(dir,'dist'),{recursive:true});
    await symlink(path.join(root,'node_modules'),path.join(dir,'node_modules'),'junction');
    const load = (name) => import(pathToFileURL(path.join(dir, 'dist', name)).href);
    const dbMod = await load('db/store.js');
    const { db } = dbMod;
    ({ sqlite } = await load('db/sqlite.js'));
    const { generateToken } = await load('middleware/auth.js');
    const { default: profile } = await load('routes/profile.routes.js');
    const app = express();
    app.use(express.json());
    app.use('/api/profile', profile);
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;

    for (const id of ['photo-owner','photo-viewer','photo-other']) {
      const now = new Date().toISOString();
      await db.createUser({
        id, name: id, email: `${id}@example.test`, passwordHash: 'local-fixture', phone: null,
        dateOfBirth: '2000-03-02', photos: [], avatar: '', interests: ['Music'], intents: ['Friendship'],
        isVerified: false, phoneVerified: false, twoFactorEnabled: false, accountStatus: 'active',
        createdAt: now, updatedAt: now,
      });
    }

    const alpha = generateToken('photo-owner');
    const beta = generateToken('photo-viewer');
    const gamma = generateToken('photo-other');
    const set = async (token, entries, files, mime='image/png') => {
      const form = new FormData();
      form.append('manifest', JSON.stringify(entries));
      for (const file of files) form.append('images', new Blob([file], { type: mime }), 'photo.png');
      return fetch(origin + '/api/profile/photos',{method:'PUT',headers:{authorization:'Bearer '+token},body:form});
    };
    const png = await sharp({create:{width:24,height:24,channels:3,background:'#ccddee'}}).png().toBuffer();
    const valid = await set(alpha,[{upload:0},{upload:1}],[png,png]);
    assert.equal(valid.status,200);
    const { data: refs } = await valid.json();
    assert.equal(refs.length,2);
    assert.match(refs[0], /^\/api\/profile\/photos\/[a-f0-9-]+\/content$/);

    const get = (ref, token) => fetch(origin + ref, token ? {headers:{authorization:'Bearer '+token}} : undefined);
    assert.equal((await get(refs[0])).status,401);
    const view = await get(refs[0],beta);
    assert.equal(view.status,200);
    assert.match(view.headers.get('cache-control'), /private.*no-store/);
    const output = await sharp(Buffer.from(await view.arrayBuffer())).metadata();
    assert.equal(output.format,'jpeg');
    assert.equal(output.exif,undefined);
    assert.deepEqual(db.findUserById('photo-owner').photos,refs);
    const disk = new DatabaseSync(path.join(dir, 'data', 'vibematch.db'), { readOnly: true });
    try {
      assert.equal(disk.prepare('SELECT COUNT(*) AS total FROM profile_photo_assets').get().total, 2);
    } finally {
      disk.close();
    }

    const visibility = sqlite.prepare('PRAGMA table_info(users)').all().some(({ name }) => name === 'profile_visible');
    if (visibility) {
      sqlite.prepare('UPDATE users SET profile_visible = 0 WHERE id = ?').run('photo-owner');
      assert.equal((await get(refs[0],beta)).status,404);
      assert.equal((await get(refs[0],alpha)).status,200);
      sqlite.prepare('UPDATE users SET profile_visible = 1 WHERE id = ?').run('photo-owner');
    }

    assert.equal((await set(gamma,[{retain:refs[0]}],[])).status,409);
    assert.equal((await set(alpha,[{upload:0}],[Buffer.from('not a decoded photo')])).status,422);
    assert.equal((await set(alpha,[{upload:0}],[Buffer.alloc(5 * 1024 * 1024 + 1)])).status,413);
    const tooManyPixels = await sharp({create:{width:5000,height:5000,channels:3,background:'#ccddee'}}).png().toBuffer();
    assert.equal((await set(alpha,[{upload:0}],[tooManyPixels])).status,422);
    const wrongMime = await set(alpha,[{upload:0}],[png],'image/jpeg');
    assert.equal(wrongMime.status,422);
    assert.deepEqual(db.findUserById('photo-owner').photos,refs);

    db.blockUser('photo-viewer','photo-owner');
    assert.equal((await get(refs[0],beta)).status,404);
    assert.equal((await get(refs[0],alpha)).status,200);

    const profileUpdate = await fetch(origin + '/api/profile', {
      method:'PUT',headers:{authorization:'Bearer '+alpha,'content-type':'application/json'},
      body:JSON.stringify({name:'Fixture',avatar:'file:///old-local.jpg',photos:['https://example.test/not-imported.jpg']}),
    });
    assert.equal(profileUpdate.status,200);
    assert.deepEqual(db.findUserById('photo-owner').photos,refs);

    const replaced = await set(alpha,[{retain:refs[1]},{upload:0}],[png]);
    assert.equal(replaced.status,200);
    assert.equal((await replaced.json()).data[0],refs[1]);
    assert.equal((await get(refs[0],alpha)).status,404);
    assert.equal((await get(refs[1],alpha)).status,200);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS total FROM profile_photo_assets').get().total,2);
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    sqlite?.close();
    await rm(dir, {recursive:true,force:true});
  }
});

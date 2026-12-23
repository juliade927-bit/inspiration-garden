// Isolated synthetic fixtures only; never reads browser user data.
const fs = require('fs');
const vm = require('vm');
const assert = require('assert/strict');
const Babel = require('@babel/standalone');
const root = __dirname;
for (const file of ['app.jsx', 'components.jsx']) {
  const { code } = Babel.transform(fs.readFileSync(`${root}/${file}`, 'utf8'), {
    presets: ['react'],
    filename: file,
  });
  new vm.Script(code);
}
const windowMock = {};
vm.runInNewContext(fs.readFileSync(`${root}/data.js`, 'utf8'), {
  window: windowMock,
});
const legacy = {
  nodes: [
    {
      id: 'm',
      type: '图片',
      images: ['data:image/png;base64,AA=='],
      x: 0,
      y: 0,
    },
    { id: 'i', type: '想法', note: '原备注', custom: '保留', x: 1, y: 1 },
  ],
  edges: [{ id: 'e', from: 'm', to: 'i', note: '原连线' }],
  extra: '保留',
};
const migrated = windowMock.migrateInspirationWorkspace(legacy);
assert.equal(migrated.projects[0].board.ideas, undefined);
assert.equal(migrated.projects[0].board.nodes[0].ideas[0].text, '原备注');
assert.equal(
  migrated.projects[0].board.migrationBackup.v3.edges[0].note,
  '原连线',
);
assert.equal(migrated.projects[0].board.extra, '保留');
assert.throws(() =>
  windowMock.migrateInspirationWorkspace({
    projects: [{ id: 'x', board: {} }],
  }),
);
let downloads = 0;
let delayed;
let failDownload = false;
let created = 0;
let revoked = 0;
const client = {
  storage: {
    from: () => ({
      download: async () => {
        downloads++;
        if (delayed) {
          await delayed;
        }
        return failDownload
          ? { error: new Error('network') }
          : { data: new Blob(['bytes'], { type: 'image/png' }) };
      },
    }),
  },
};
const context = {
  window: windowMock,
  supabase: { createClient: () => client },
  Blob,
  Map,
  URL: {
    createObjectURL: () => `blob:${++created}`,
    revokeObjectURL: () => {
      revoked++;
    },
  },
  FileReader: class {
    readAsDataURL() {
      this.result = 'data:image/png;base64,Ynl0ZXM=';
      this.onload();
    }
  },
};
vm.runInNewContext(fs.readFileSync(`${root}/cloud.js`, 'utf8'), context);
(async () => {
  const cloud = windowMock.IGCloud;
  const ref = 'ig://owner/project/file';
  const both = await Promise.all([cloud.resolve(ref), cloud.resolve(ref)]);
  assert.equal(both[0], both[1]);
  assert.equal(downloads, 1);
  const backup = await cloud.exportBackup({
    projects: [{ images: [ref], history: { images: [ref] } }],
    deletedProjects: [{ images: [ref] }],
  });
  assert.equal(backup.projects[0].images[0], 'data:image/png;base64,Ynl0ZXM=');
  assert.equal(
    backup.deletedProjects[0].images[0],
    backup.projects[0].images[0],
  );
  assert.equal(downloads, 2);
  cloud.clear();
  assert.equal(revoked, 1);
  assert.equal(cloud.cached(ref), '');
  let release;
  delayed = new Promise((resolve) => {
    release = resolve;
  });
  const request = cloud.resolve(ref);
  cloud.clear();
  release();
  await assert.rejects(request);
  assert.equal(cloud.cached(ref), '');
  delayed = null;
  failDownload = true;
  await assert.rejects(cloud.exportBackup({ images: [ref] }));
  await assert.rejects(
    cloud.importProject({ id: 'p', images: ['blob:expired'] }),
  );
  await assert.rejects(cloud.importProject({ id: 'p', images: [ref] }));
  process.stdout.write(
    'PASS: JSX syntax; legacy notes/edges/extensions; invalid backup; private download deduplication; backup image bytes; logout cache/race; failed backup; invalid image references.\n',
  );
})().catch((error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
});

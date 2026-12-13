import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { prepareShots } from '../skills/jira/capture-screen/scripts/prepare-shots.mjs';

const script = fileURLToPath(new URL('../skills/jira/capture-screen/scripts/shoot.mjs', import.meta.url));
const shot = { file: '01-stock.png', clip: { width: 320, height: 100 }, caption: 'ทดสอบ' };
const spec = { baseUrl: 'http://localhost', shots: [shot] };

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'capture-test-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const dir = join(home, '.agents', 'capture-screen', 'TEST-1');
  const raw = join(dir, 'raw');
  mkdirSync(raw, { recursive: true });
  writeFileSync(join(raw, '01-stock.webp'), 'stale');
  writeFileSync(join(raw, shot.file), 'fresh');
  const run = (config, env = {}) => {
    writeFileSync(join(dir, 'shots.json'), JSON.stringify(config));
    return promisify(execFile)(process.execPath, [script, 'TEST-1'], {
      env: { ...process.env, HOME: home, USERPROFILE: home, ...env }, stdio: 'pipe', timeout: 30000,
    });
  };
  return { dir, raw, run };
}

test('exact raw filename wins regardless of output format', t => {
  const { dir, raw } = fixture(t);
  for (const [format, ext] of [[undefined, 'webp'], ['png', 'png'], ['jpeg', 'jpg']]) {
    const result = prepareShots(dir, { ...spec, format });
    const [image] = result.rawShots;
    assert.equal(image.buf.toString(), 'fresh');
    assert.equal(image.mime, 'image/png');
    assert.equal(image.outName, '01-stock.' + ext);
    assert.equal(result.quality, 100);
  }
  rmSync(join(raw, shot.file));
  assert.throws(() => prepareShots(dir, spec), /missing or empty raw image: 01-stock.png/);
});

test('rejects collisions before writing any output', t => {
  const { dir } = fixture(t);
  const second = { ...shot, file: '01-STOCK.webp' };
  assert.throws(() => prepareShots(dir, { ...spec, shots: [shot, second] }), /duplicate output/);
});

for (const [patch, error] of [
  [{ shots: [] }, /non-empty/], [{ format: 'gif' }, /format/],
  [{ quality: 0 }, /quality/], [{ quality: 101 }, /quality/], [{ quality: 1.5 }, /quality/],
  [{ scale: -1 }, /scale/], [{ viewport: { width: 0, height: 100 } }, /viewport/],
  [{ baseUrl: 'invalid' }, /baseUrl/], [{ shots: [{ file: '../stock.png' }] }, /filename/],
  [{ shots: [{ file: 'stock' }] }, /filename/],
  [{ shots: [{ ...shot, clip: { width: 1500, height: 100 } }] }, /exceeds viewport/],
]) {
  test('invalid input ' + JSON.stringify(patch), () => {
    assert.throws(() => prepareShots('', { ...spec, ...patch }), error);
  });
}

test('CLI validates the entire batch before creating a browser profile or output', async t => {
  const { dir, run } = fixture(t);
  for (const [second, error] of [
    [{ ...shot, file: 'missing.png' }, /missing or empty raw image/],
    [{ ...shot, file: '02.png', clip: null }, /clip needs/],
  ]) {
    writeFileSync(join(dir, 'raw', '02.png'), 'second');
    await assert.rejects(run({ ...spec, shots: [shot, second] }, { CHROME: 'unused' }), error);
    assert.equal(existsSync(join(dir, '.chrome-profile')), false);
    assert.equal(existsSync(join(dir, 'out')), false);
  }
});

test('Chrome exports WebP from PNG without changing originals', { skip: !process.env.CHROME }, async t => {
  const { dir, raw, run } = fixture(t);
  const server = createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.end('<!doctype html><body></body>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  writeFileSync(join(raw, shot.file), png);
  await run({ ...spec, baseUrl: 'http://127.0.0.1:' + server.address().port });
  const output = readFileSync(join(dir, 'out', '01-stock.webp'));
  assert.equal(output.toString('ascii', 8, 12), 'WEBP');
  assert.deepEqual(readFileSync(join(raw, shot.file)), png);
  assert.equal(readFileSync(join(raw, '01-stock.webp'), 'utf8'), 'stale');
  assert.equal(existsSync(join(dir, '.chrome-profile')), false);
});

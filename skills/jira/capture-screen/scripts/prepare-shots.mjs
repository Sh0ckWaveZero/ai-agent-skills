import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const mimeTypes = { png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg' };

export function prepareShots(dir, spec) {
  if (!Array.isArray(spec?.shots) || !spec.shots.length) {
    throw new Error('shots.json needs a non-empty shots array');
  }
  const { format = 'webp', quality = 100, viewport: vp = { width: 1440, height: 900 }, scale = 2 } = spec;
  if (!['webp', 'png', 'jpeg'].includes(format)) throw new Error('format must be webp, png or jpeg');
  if (!Number.isInteger(quality) || quality < 1 || quality > 100) throw new Error('quality must be an integer from 1 to 100');
  if (![vp?.width, vp?.height].every(n => Number.isInteger(n) && n > 0)) {
    throw new Error('viewport needs positive integer dimensions');
  }
  if (!Number.isFinite(scale) || scale <= 0) throw new Error('scale must be positive');
  if (typeof spec.baseUrl !== 'string' || !URL.canParse(spec.baseUrl) ||
      !['http:', 'https:'].includes(new URL(spec.baseUrl).protocol)) {
    throw new Error('baseUrl must be an HTTP or HTTPS URL');
  }

  const outputs = new Set();
  const rawShots = spec.shots.map((shot, index) => {
    const file = shot?.file;
    const match = typeof file === 'string' && /^([^/\\:\x00-\x1f]+)\.(png|webp|jpe?g)$/i.exec(file);
    if (!match) throw new Error(`shots[${index}].file needs a raw image filename with extension`);
    const outName = `${match[1]}.${format === 'jpeg' ? 'jpg' : format}`;
    const key = outName.normalize().toLowerCase();
    if (outputs.has(key)) throw new Error(`duplicate output: ${outName}`);
    outputs.add(key);
    if (shot.clip?.width > vp.width) throw new Error(`${file}: clip exceeds viewport width`);
    const path = join(dir, 'raw', file);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (!stat?.isFile() || !stat.size) throw new Error(`missing or empty raw image: ${file}`);
    return { ...shot, outName, buf: readFileSync(path), mime: mimeTypes[match[2].toLowerCase()] };
  });
  return { format, quality, vp, scale, rawShots };
}

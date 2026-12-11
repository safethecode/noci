import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { renderIcon } from 'noci-icons/core';
import { parseMaster, readCatalogue } from '../scripts/catalogue.mjs';

const source = (size, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" fill="none" stroke="currentColor" stroke-width="${size === 16 ? 1.5 : 1.75}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
const filled = (d) => `<path d="${d}" fill="currentColor" stroke="none"/>`;

test('filled lettering preserves transparent counters and currentColor at every export size', () => {
  const icon = {
    name: 'letter-counter',
    directional: false,
    sizes: {
      16: parseMaster(source(16, filled('M3.1 3.1H12.9V12.9H3.1ZM6.1 6.1V9.9H9.9V6.1Z')), 16),
      24: parseMaster(
        source(24, filled('M4.65 4.65H19.35V19.35H4.65ZM9.15 9.15V14.85H14.85V9.15Z')),
        24,
      ),
    },
  };
  for (const size of [16, 24, 48]) {
    for (const color of ['#24292f', '#f0f6fc']) {
      const svg = renderIcon(icon, { size }).replace('<svg ', `<svg color="${color}" `);
      const result = new Resvg(svg, { font: { loadSystemFonts: false } }).render();
      const pixel = (x, y) =>
        Array.from(result.pixels.subarray((y * size + x) * 4, (y * size + x) * 4 + 4));
      const rgb = color
        .slice(1)
        .match(/../g)
        .map((value) => Number.parseInt(value, 16));
      assert.deepEqual(pixel(Math.floor(size / 3), Math.floor(size / 3)), [...rgb, 255]);
      assert.equal(pixel(Math.floor(size / 2), Math.floor(size / 2))[3], 0);
      assert.equal(pixel(0, 0)[3], 0);
    }
  }
});

test('each filled lettering contour must be explicitly closed', () => {
  for (const path of ['M3 3H8V8M5 5H6V6Z', 'M3 3H8V8ZM5 5H6V6', 'M3 3H8V8ZL5 5Z']) {
    assert.throws(() => parseMaster(source(16, filled(path)), 16));
  }
});

test('precision for filled contours does not relax the stroke grid or SVG attribute rules', () => {
  assert.doesNotThrow(() => parseMaster(source(16, filled('M3.1 3.1H8.9V8.9H3.1Z')), 16));
  assert.throws(() => parseMaster(source(16, '<path d="M3.1 3.1H8.9V8.9H3.1Z"/>'), 16));
  for (const attribute of ['fill-rule="evenodd"', 'onclick="run()"', 'transform="scale(2)"']) {
    assert.throws(() =>
      parseMaster(source(16, filled('M3 3H8V8Z').replace('/>', ` ${attribute}/>`)), 16),
    );
  }
});

test('language metadata requires a string identifier and one complete normalized character', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'noci-language-metadata-'));
  const iconDirectory = join(directory, 'languages', 'language-en');
  await mkdir(iconDirectory, { recursive: true });
  const meta = {
    name: 'language-en',
    category: 'languages',
    description: 'An English letter.',
    tags: ['en'],
    directional: false,
    languageCode: 'en',
    nativeCharacter: 'O',
    useCase: 'Identify English beside its name.',
    misuse: 'Keep a visible language name.',
    optical: {
      16: { offset: [0, 0], reason: 'The character is centered.' },
      24: { offset: [0, 0], reason: 'The character is centered.' },
    },
  };
  try {
    await writeFile(
      join(iconDirectory, '16.svg'),
      source(16, filled('M3 3H13V13H3ZM6 6V10H10V6Z')),
    );
    await writeFile(
      join(iconDirectory, '24.svg'),
      source(24, filled('M4.5 4.5H19.5V19.5H4.5ZM9 9V15H15V9Z')),
    );
    const read = async (overrides) => {
      await writeFile(join(iconDirectory, 'meta.json'), JSON.stringify({ ...meta, ...overrides }));
      return readCatalogue(pathToFileURL(`${directory}/`));
    };
    assert.equal((await read({}))[0].meta.languageCode, 'en');
    for (const overrides of [
      { languageCode: ['en'] },
      { languageCode: 'EN' },
      { displayName: [] },
      { displayName: '   ' },
      { nativeCharacter: 'e\u0301' },
      { nativeCharacter: 'AB' },
      { nativeCharacter: '1' },
      { directional: true },
    ]) {
      await assert.rejects(read(overrides));
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { Resvg } from '@resvg/resvg-js';
import { renderIcon } from '../dist/core.js';
import { readCatalogue } from '../scripts/catalogue.mjs';
import { solidMetrics } from '../scripts/solid-metrics.mjs';

const catalogue = await readCatalogue();
const icon = (name) => catalogue.find((item) => item.meta.name === name).definition;

function nativeWhiteRegions(definition, size, dpr) {
  const svg = renderIcon(definition, { size, opticalSize: size });
  const { pixels, width, height } = new Resvg(svg, {
    fitTo: { mode: 'zoom', value: dpr },
    font: { loadSystemFonts: false },
  }).render();
  const count = width * height;
  const seen = new Uint8Array(count);
  const queue = new Int32Array(count);
  const regions = [];
  for (let start = 0; start < count; start++) {
    if (seen[start] || pixels[start * 4 + 3] >= 128) {
      continue;
    }
    let read = 0;
    let written = 1;
    let edge = false;
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    seen[start] = 1;
    queue[0] = start;
    while (read < written) {
      const at = queue[read++];
      const x = at % width;
      const y = Math.floor(at / width);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      edge ||= x === 0 || y === 0 || x === width - 1 || y === height - 1;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) {
            continue;
          }
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || xx >= width || yy < 0 || yy >= height) {
            continue;
          }
          const next = yy * width + xx;
          if (!seen[next] && pixels[next * 4 + 3] < 128) {
            seen[next] = 1;
            queue[written++] = next;
          }
        }
      }
    }
    if (!edge) {
      regions.push({
        area: written / dpr ** 2,
        center: [(minX + maxX + 1) / dpr / 2, (minY + maxY + 1) / dpr / 2],
      });
    }
  }
  return regions;
}

test('recorder windows and tone holes stay visible at native pixel densities', () => {
  for (const size of [16, 24]) {
    for (const dpr of [1, 2]) {
      const marks = solidMetrics(icon('recorder'), size, dpr);
      assert.ok(marks.length >= 3, `recorder/${size}: the window or tone holes are missing.`);
      for (const mark of marks) {
        assert.ok(
          mark.peakAlpha >= 128,
          `recorder/${size}@${dpr}: an essential mark becomes faint.`,
        );
      }
    }
  }
});

test('the lower off-bulb interior stays open at native pixel densities', () => {
  for (const size of [16, 24]) {
    for (const dpr of [1, 2]) {
      const trapped = nativeWhiteRegions(icon('lightbulb-off'), size, dpr).filter(
        (region) => region.area >= 1 && region.center[0] < size / 2 && region.center[1] >= size / 2,
      );
      assert.deepEqual(trapped, [], `lightbulb-off/${size}@${dpr}: the lower white exit closes.`);
    }
  }
});

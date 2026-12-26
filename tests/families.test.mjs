import assert from 'node:assert/strict';
import test from 'node:test';
import svgpath from 'svgpath';
import { readCatalogue } from '../scripts/catalogue.mjs';
import { paintedBounds } from '../scripts/geometry.mjs';

const catalogue = await readCatalogue();
const icon = (name) => catalogue.find((item) => item.meta.name === name).definition;
const body = (name, size) => {
  const master = icon(name).sizes[size];
  return { ...master, nodes: master.nodes.slice(0, 1) };
};

test('book states retain the outer cover dimensions', () => {
  for (const size of [16, 24]) {
    for (const suffix of ['check', 'minus', 'plus', 'question', 'search', 'text', 'warning', 'x']) {
      assert.deepEqual(
        paintedBounds(body(`book-${suffix}`, size)),
        paintedBounds(body('book', size)),
        `book-${suffix}/${size}: the outer cover changes size.`,
      );
    }
  }
});

test('a plain folder shares the body of its ordinary internal states', () => {
  for (const size of [16, 24]) {
    for (const suffix of [
      'check',
      'code',
      'ellipsis',
      'heart',
      'key',
      'lock',
      'minus',
      'plus',
      'search',
      'sync',
      'tree',
      'video',
      'warning',
      'x',
    ]) {
      assert.deepEqual(
        paintedBounds(body(`folder-${suffix}`, size)),
        paintedBounds(body('folder', size)),
        `folder-${suffix}/${size}: the body changes size.`,
      );
    }
  }
});

test('unlocking a padlock preserves its rigid body and keyhole', () => {
  for (const name of ['lock', 'lock-keyhole']) {
    for (const size of [16, 24]) {
      const closed = icon(name).sizes[size].nodes;
      const open = icon(`${name}-open`).sizes[size].nodes;
      assert.deepEqual(open[0], closed[0], `${name}/${size}: the rigid body changes.`);
      if (name === 'lock-keyhole') {
        assert.deepEqual(open.slice(2), closed.slice(2), `${name}/${size}: the keyhole moves.`);
      }
    }
  }
});

test('crosshair tick caps stay out of the circular opening', () => {
  for (const size of [16, 24]) {
    const master = icon('crosshair').sizes[size];
    const [, circle] = master.nodes.find(([tag]) => tag === 'circle');
    const center = [Number(circle.cx), Number(circle.cy)];
    const radius = Number(circle.r);
    let ticks = 0;
    for (const [tag, attrs] of master.nodes) {
      if (tag !== 'path') {
        continue;
      }
      svgpath(attrs.d)
        .abs()
        .iterate((segment, _index, x, y) => {
          const [command, ...values] = segment;
          if (command === 'M') {
            return;
          }
          assert.ok(['L', 'H', 'V'].includes(command));
          const end = command === 'H' ? [values[0], y] : command === 'V' ? [x, values[0]] : values;
          const delta = [end[0] - x, end[1] - y];
          const length = delta[0] ** 2 + delta[1] ** 2;
          const parameter = Math.max(
            0,
            Math.min(1, ((center[0] - x) * delta[0] + (center[1] - y) * delta[1]) / length),
          );
          const distance = Math.hypot(
            x + parameter * delta[0] - center[0],
            y + parameter * delta[1] - center[1],
          );
          assert.ok(
            distance >= radius - 1e-7,
            `crosshair/${size}: a round tick cap enters the counter.`,
          );
          ticks++;
        });
    }
    assert.equal(ticks, 4);
  }
});

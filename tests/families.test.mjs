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

function strokeSubpaths(nodes) {
  const paths = [];
  for (const [tag, attrs] of nodes) {
    if (tag !== 'path') {
      continue;
    }
    let current = [];
    for (const segment of svgpath(attrs.d).abs().unshort().segments) {
      if (segment[0] === 'M' && current.length) {
        paths.push(current);
        current = [];
      }
      current.push(segment);
    }
    if (current.length) {
      paths.push(current);
    }
  }
  return paths;
}

test('laptop states preserve the same screen and keyboard body', () => {
  for (const size of [16, 24]) {
    for (const suffix of ['check', 'minus', 'plus', 'search', 'warning', 'x']) {
      assert.deepEqual(
        icon(`laptop-${suffix}`).sizes[size].nodes[0],
        icon('laptop').sizes[size].nodes[0],
      );
    }
  }
});

test('volume levels and mute states retain one speaker silhouette', () => {
  for (const size of [16, 24]) {
    for (const name of ['volume-low', 'volume-high', 'volume-off', 'volume-x']) {
      assert.deepEqual(
        paintedBounds(body(name, size)),
        paintedBounds(body('volume', size)),
        `${name}/${size}: the speaker changes size or position.`,
      );
    }
  }
});

test('low volume retains only the inner high-volume wave at both optical sizes', () => {
  for (const size of [16, 24]) {
    const low = strokeSubpaths(icon('volume-low').sizes[size].nodes.slice(1));
    const high = strokeSubpaths(icon('volume-high').sizes[size].nodes.slice(1));
    assert.equal(low.length, 1, `volume-low/${size}: expected one wave.`);
    assert.equal(high.length, 2, `volume-high/${size}: expected two waves.`);
    assert.deepEqual(low[0], high[0], `volume-low/${size}: the retained wave moves.`);
  }
});

test('Wi-Fi strength preserves the origin and retains nested broadcast arcs', () => {
  for (const size of [16, 24]) {
    const full = icon('wifi').sizes[size].nodes;
    const origin = full.find(([tag]) => tag === 'circle');
    assert.ok(origin, `wifi/${size}: expected a visible broadcast origin.`);
    const fullArcs = strokeSubpaths(full);
    assert.equal(fullArcs.length, 3);
    for (const [name, expected] of [
      ['wifi-low', 1],
      ['wifi-medium', 2],
      ['wifi', 3],
    ]) {
      const nodes = icon(name).sizes[size].nodes;
      assert.deepEqual(
        nodes.find(([tag]) => tag === 'circle'),
        origin,
        `${name}/${size}: the origin moves.`,
      );
      assert.deepEqual(
        strokeSubpaths(nodes),
        fullArcs.slice(3 - expected),
        `${name}/${size}: retained arcs move or disappear.`,
      );
    }
    assert.deepEqual(
      icon('wifi-off').sizes[size].nodes.find(([tag]) => tag === 'circle'),
      origin,
    );
  }
});

test('card states keep the same unoccluded outer dimensions', () => {
  for (const size of [16, 24]) {
    for (const suffix of ['check', 'minus', 'plus', 'search', 'warning', 'x']) {
      assert.deepEqual(
        paintedBounds(body(`credit-card-${suffix}`, size)),
        paintedBounds(body('credit-card', size)),
        `credit-card-${suffix}/${size}: card dimensions drift.`,
      );
    }
  }
});

test('database states retain the complete base ellipse and its axis', () => {
  for (const size of [16, 24]) {
    const base = strokeSubpaths(icon('database').sizes[size].nodes)[0];
    assert.equal(base.at(-1)[0], 'Z');
    for (const suffix of [
      'check',
      'download',
      'edit',
      'minus',
      'plus',
      'refresh',
      'search',
      'settings',
      'upload',
      'x',
    ]) {
      const top = strokeSubpaths(icon(`database-${suffix}`).sizes[size].nodes)[0];
      assert.deepEqual(
        top,
        base,
        `database-${suffix}/${size}: top ellipse shape or position changes.`,
      );
    }
  }
});

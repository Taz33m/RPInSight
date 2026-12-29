import assert from 'node:assert/strict'
import test from 'node:test'
import paths from '../src/data/paths.json'
import { walkPlaces as places } from '../src/lib/plan'
import { isPoint, isRoute, meters, nearCampus, type Point } from '../src/lib/geo'
import { createWalk, walk } from '../src/lib/walk'

test('a shorter path can have more edges, with separate runs of stairs in either direction', () => {
  const a: Point = [0, 0],
    b: Point = [0.001, 0],
    c: Point = [0.002, 0]
  const d: Point = [0.003, 0],
    e: Point = [0.004, 0],
    detour: Point = [0.002, 0.003]
  const solve = createWalk({
    nodes: [a, b, c, d, e, detour],
    edges: [
      [0, 5, 0, 1],
      [5, 4, 0, 1],
      [0, 1, 1, 2],
      [1, 2, 1, 2],
      [2, 3, 0, 3],
      [3, 4, 1, 4],
    ],
    anchors: { start: 0, end: 4 },
  })
  const start = { ...places[0], id: 'start' }
  const end = { ...places[1], id: 'end' }
  const direct = solve(start, end)
  assert.equal(direct.status, 'ok')
  assert.deepEqual(direct.route.geometry.coordinates, [a, b, c, d, e])
  assert.deepEqual(direct.stairs, [
    [a, b, c],
    [d, e],
  ])
  const reverse = solve(end, start)
  assert.equal(reverse.status, 'ok')
  assert.deepEqual(reverse.stairs, [
    [e, d],
    [c, b, a],
  ])
  const longer = solve(start, end, true)
  assert.equal(longer.status, 'ok')
  assert.deepEqual(longer.route.geometry.coordinates, [a, detour, e])
  assert.deepEqual(longer.stairs, [])
  assert.ok(longer.route.distance > direct.route.distance)
})

test('shared stops, missing anchors and disconnected components never produce partial lines', () => {
  const solve = createWalk({
    nodes: [
      [0, 0],
      [0.001, 0],
      [0.002, 0],
      [0.003, 0],
    ],
    edges: [
      [0, 1, 0, 1],
      [1, 2, 1, 2],
    ],
    anchors: { start: 0, alias: 0, end: 2, island: 3 },
  })
  const start = { ...places[0], id: 'start' }
  assert.deepEqual(solve(start, { ...start, id: 'alias' }), { status: 'same' })
  assert.deepEqual(solve({ ...start, id: 'unknown' }, start), { status: 'unmapped' })
  assert.deepEqual(solve(start, { ...start, id: 'constructor' }), { status: 'unmapped' })
  assert.deepEqual(solve(start, { ...start, id: 'island' }), { status: 'disconnected' })
  assert.deepEqual(solve(start, { ...start, id: 'end' }, true), { status: 'disconnected' })
})

const nodes = paths.nodes as Point[]
const stops = new Map(Object.entries(paths.anchors))
const key = (a: number, b: number) => (a < b ? a + '/' + b : b + '/' + a)

test('the snapshot has unambiguous path segments and a shared anchor for both DCC records', () => {
  assert.ok(paths.edges.some(([, , steps]) => steps === 1))
  assert.deepEqual([...stops.keys()].sort(), places.map((p) => p.id).sort())
  assert.equal(stops.get('dcc'), stops.get('dcc-study'))
  assert.equal(new Set(stops.values()).size, places.length - 1)
  for (const stop of stops.values()) assert.ok(nodes[stop])
  for (const node of nodes) assert.ok(isPoint(node) && nearCampus(node))
  assert.equal(new Set(nodes.map(String)).size, nodes.length)
  const seen = new Set<string>()
  for (const [a, b, steps, way] of paths.edges) {
    assert.ok(nodes[a] && nodes[b] && a !== b)
    assert.ok(steps === 0 || steps === 1)
    assert.ok(Number.isSafeInteger(way) && way > 0)
    assert.ok(!seen.has(key(a, b)))
    seen.add(key(a, b))
  }
})

// Bellman–Ford over the raw edge list, independent of the router's heap and adjacency index.
function referenceDistances(start: number, avoidSteps: boolean) {
  const edges = paths.edges
    .filter(([, , steps]) => !avoidSteps || !steps)
    .map(([a, b]) => ({ a, b, length: meters(nodes[a], nodes[b]) }))
  const distance = nodes.map(() => Infinity)
  distance[start] = 0
  for (let i = 1; i < nodes.length; i++) {
    let changed = false
    for (const { a, b, length } of edges) {
      if (distance[a] + length < distance[b]) {
        distance[b] = distance[a] + length
        changed = true
      } else if (distance[b] + length < distance[a]) {
        distance[a] = distance[b] + length
        changed = true
      }
    }
    if (!changed) break
  }
  return distance
}

for (const avoidSteps of [false, true]) {
  test('every campus pair agrees with the shortest mapped distance, avoidSteps=' + avoidSteps, () => {
    const index = new Map(nodes.map((node, i) => [String(node), i]))
    const flags = new Map(paths.edges.map(([a, b, steps]) => [key(a, b), steps]))
    for (const from of places) {
      const start = stops.get(from.id)!
      const expected = referenceDistances(start, avoidSteps)
      for (const to of places) {
        const end = stops.get(to.id)!
        const pair = from.id + ' → ' + to.id
        const result = walk(from, to, avoidSteps)
        if (!avoidSteps) assert.ok(Number.isFinite(expected[end]), pair)
        if (start === end || !Number.isFinite(expected[end])) {
          assert.deepEqual(result, { status: start === end ? 'same' : 'disconnected' }, pair)
          continue
        }
        assert.equal(result.status, 'ok', pair)
        const { route, stairs, fromGap, toGap } = result
        assert.ok(isRoute(route), pair)
        assert.ok(Math.abs(route.distance - expected[end]) < 1e-6, pair)
        assert.equal(route.duration, route.distance / 1.25, pair)
        assert.equal(fromGap, meters(from.coordinates, nodes[start]), pair)
        assert.equal(toGap, meters(to.coordinates, nodes[end]), pair)
        const line = route.geometry.coordinates
        assert.deepEqual(line[0], nodes[start], pair)
        assert.deepEqual(line.at(-1), nodes[end], pair)
        let length = 0
        const stepped = []
        for (let i = 1; i < line.length; i++) {
          const a = line[i - 1],
            b = line[i]
          const flag = flags.get(key(index.get(String(a))!, index.get(String(b))!))
          assert.ok(flag === 0 || (!avoidSteps && flag === 1), pair)
          if (flag) stepped.push([a, b])
          length += meters(a, b)
        }
        assert.ok(Math.abs(route.distance - length) < 1e-6, pair)
        assert.deepEqual(
          stairs.flatMap((run) => run.slice(1).map((p, i) => [run[i], p])),
          stepped,
          pair,
        )
      }
    }
  })
}

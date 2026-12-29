import paths from '@/data/paths.json'
import type { Place } from './campus'
import { meters, type Point, type Route } from './geo'

export const WALK_METERS_PER_SECOND = 1.25

export type WalkResult =
  | { status: 'ok'; route: Route; stairs: Point[][]; fromGap: number; toGap: number }
  | { status: 'same' | 'unmapped' | 'disconnected' }

type Paths = {
  nodes: Point[]
  edges: [from: number, to: number, steps: 0 | 1, way: number][]
  anchors: Record<string, number>
}
type Edge = { to: number; length: number; steps: boolean }
type Visit = { node: number; distance: number; steps: boolean; previous?: Visit }

// Binary min-heap of candidate paths, ordered by distance from the start.
function enqueue(heap: Visit[], candidate: Visit) {
  let i = heap.length
  while (i > 0) {
    const parent = Math.floor((i - 1) / 2)
    if (heap[parent].distance <= candidate.distance) break
    heap[i] = heap[parent]
    i = parent
  }
  heap[i] = candidate
}

function takeNearest(heap: Visit[]) {
  const nearest = heap[0]
  const last = heap.pop()!
  if (!heap.length) return nearest
  let i = 0
  while (i * 2 + 1 < heap.length) {
    let child = i * 2 + 1
    if (child + 1 < heap.length && heap[child + 1].distance < heap[child].distance) child++
    if (last.distance <= heap[child].distance) break
    heap[i] = heap[child]
    i = child
  }
  heap[i] = last
  return nearest
}

function shortestPath(graph: Edge[][], start: number, end: number, avoidSteps: boolean) {
  const best = new Float64Array(graph.length).fill(Infinity)
  best[start] = 0
  const queue: Visit[] = [{ node: start, distance: 0, steps: false }]
  while (queue.length) {
    const current = takeNearest(queue)
    if (current.distance > best[current.node]) continue
    if (current.node === end) return current
    for (const { to, length, steps } of graph[current.node]) {
      if (avoidSteps && steps) continue
      const distance = current.distance + length
      if (distance >= best[to]) continue
      best[to] = distance
      enqueue(queue, { node: to, distance, steps, previous: current })
    }
  }
}

/** Index the undirected snapshot once, with no inferred links from pins to paths. */
export function createWalk({ nodes, edges, anchors }: Paths) {
  const stops = new Map(Object.entries(anchors))
  const graph: Edge[][] = nodes.map(() => [])
  for (const [a, b, steps] of edges) {
    const length = meters(nodes[a], nodes[b])
    graph[a].push({ to: b, length, steps: !!steps })
    graph[b].push({ to: a, length, steps: !!steps })
  }

  return (from: Place, to: Place, avoidSteps = false): WalkResult => {
    const start = stops.get(from.id)
    const end = stops.get(to.id)
    if (start === undefined || end === undefined) return { status: 'unmapped' }
    if (start === end) return { status: 'same' }
    const finish = shortestPath(graph, start, end, avoidSteps)
    if (!finish) return { status: 'disconnected' }

    const path: Visit[] = []
    for (let v: Visit | undefined = finish; v; v = v.previous) path.push(v)
    path.reverse()
    const coordinates = path.map<Point>(({ node }) => [...nodes[node]])
    const stairs: Point[][] = []
    // Each flag describes the edge arriving at this node. Keep both ends of each run.
    for (let i = 1; i < path.length; i++) {
      if (!path[i].steps) continue
      if (!path[i - 1].steps) stairs.push([coordinates[i - 1]])
      stairs[stairs.length - 1].push(coordinates[i])
    }
    return {
      status: 'ok',
      route: {
        geometry: { type: 'LineString', coordinates },
        distance: finish.distance,
        duration: finish.distance / WALK_METERS_PER_SECOND,
      },
      stairs,
      fromGap: meters(from.coordinates, nodes[start]),
      toGap: meters(to.coordinates, nodes[end]),
    }
  }
}

export const walk = createWalk({
  nodes: paths.nodes as Point[],
  edges: paths.edges as Paths['edges'],
  anchors: paths.anchors,
})

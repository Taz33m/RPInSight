import assert from 'node:assert/strict'
import { test } from 'node:test'
import OpenAI from 'openai'
import { POST as search } from '../src/app/api/search/route'
import { POST as directions } from '../src/app/api/directions/route'

delete process.env.OPENAI_API_KEY
delete process.env.MAPBOX_TOKEN
delete process.env.NEXT_PUBLIC_MAPBOX_TOKEN
const request = (body: unknown) =>
  new Request('http://localhost/', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  })
const route = { origin: [-73.68, 42.73], destination: [-73.679, 42.73], mode: 'walking' }

test('reject malformed JSON, invalid modes, and coordinates outside campus', async () => {
  for (const handler of [search, directions]) {
    assert.equal((await handler(new Request('http://localhost/', { method: 'POST', body: '{' }))).status, 400)
    assert.equal((await handler(request(null))).status, 400)
  }
  for (const body of [{ query: '' }, { query: 'x'.repeat(241) }, { query: 'DCC', userLocation: [0, 0] }]) {
    assert.equal((await search(request(body))).status, 400)
  }
  for (const body of [{ mode: 'constructor' }, { origin: [0, 0] }, { destination: [42.7, -73.68] }]) {
    assert.equal((await directions(request({ ...route, ...body }))).status, 400)
  }
  assert.equal((await directions(request(route))).status, 503)
})

test('local search handles ambiguity, category proximity and unavailable places without guessed pins', async () => {
  for (const query of ['!!!', 'where can i', 'unknown']) {
    assert.equal((await search(request({ query }))).status, 404)
  }
  const options = await (await search(request({ query: 'where can I eat?' }))).json()
  assert.equal(options.coordinates, null)
  assert.equal(options.options.length, 4)
  const nearest = await (
    await search(request({ query: 'nearest visitor parking', userLocation: route.origin }))
  ).json()
  assert.equal(nearest.id, 'academy-lot')
  const result = await (await search(request({ query: 'ECAV' }))).json()
  assert.equal(result.confidence, 'approximate')
})

test('assistant responses cannot supply their own pins or invent a location', async (context) => {
  process.env.OPENAI_API_KEY = 'test-only'
  const reply = { id: 'folsom', coordinates: [0, 0], content: 'model-generated claim' }
  context.mock.method(OpenAI.Chat.Completions.prototype, 'create', async () => ({
    choices: [{ message: { content: JSON.stringify(reply) } }],
  }))
  const query = 'somewhere for a reading break'
  const found = await (await search(request({ query }))).json()
  assert.equal(found.buildingName, 'Folsom Library')
  assert.notDeepEqual(found.coordinates, reply.coordinates)
  assert.notEqual(found.content, reply.content)
  reply.id = 'invented'
  assert.equal((await search(request({ query }))).status, 404)
  delete process.env.OPENAI_API_KEY
})

test('directions return only a validated provider path and never echo upstream errors', async (context) => {
  process.env.MAPBOX_TOKEN = 'test-server-placeholder'
  const geometry = { type: 'LineString', coordinates: [route.origin, route.destination] }
  const path = { geometry, duration: 36, distance: 42 }
  const mock = context.mock.method(globalThis, 'fetch', async () =>
    Response.json({ routes: [path], internal: 'discard' }),
  )
  for (const [mode, profile] of [
    ['walking', 'walking'],
    ['cycling', 'cycling'],
    ['driving', 'driving-traffic'],
  ]) {
    const result = await directions(request({ ...route, mode }))
    assert.deepEqual(await result.json(), { routes: [path] })
    assert.match((mock.mock.calls.at(-1)!.arguments[0] as URL).pathname, new RegExp('/' + profile + '/'))
  }
  mock.mock.mockImplementation(async () =>
    Response.json({ routes: [{ ...path, geometry: { ...geometry, coordinates: [[0, 0]] } }] }),
  )
  assert.equal((await directions(request(route))).status, 502)
  mock.mock.mockImplementation(async () => {
    throw Error('test-server-placeholder')
  })
  const error = await directions(request(route))
  assert.equal(error.status, 502)
  assert.doesNotMatch(await error.text(), /test-server-placeholder/)
  delete process.env.MAPBOX_TOKEN
})

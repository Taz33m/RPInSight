import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { readPlan, planHash } from '../src/lib/plan'

test('walk links retain only known places and allowed settings', () => {
  assert.equal(readPlan('#walker'), undefined)
  assert.equal(readPlan('#walkmore?from=folsom'), undefined)
  const plan = readPlan('#walk?from=unknown&to=union&minutes=-10&avoid=true&gps=1')!
  assert.equal(planHash(plan), '#walk?to=union&minutes=10')
  const full = '#walk?from=academy-lounge&to=cbis&avoid=1&minutes=15'
  assert.equal(planHash(readPlan(full)!), full)
})

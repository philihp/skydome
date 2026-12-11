// Checks skydome.wasm through the loader. Run with: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadSkydome, GROUP_NAMES, DEFAULT_SETTINGS } from './skydome.mjs'

const read = path => readFileSync(new URL(path, import.meta.url))
const faces = JSON.parse(read('../test/fixtures/faces-v2.json')).tiles
const wasm = read('../dist/skydome.wasm')
const model = async settings => {
  const g = await loadSkydome(wasm)
  g.setFaces(faces)
  g.setSettings(settings)
  return g
}
const SOLSTICE = 172
const minutes = hours => hours * 60

test('the core has one name for each LED group', async () => {
  const g = await loadSkydome(wasm)
  assert.equal(g.groups, GROUP_NAMES.length)
})

test('a 2V dome has 40 tiles and a full white near 122 lm', async () => {
  const g = await model({})
  assert.equal(faces.length, 40)
  assert.ok(Math.abs(g.fullLumens() - 122.13) < 0.05)
})

test('every tile is full at summer noon, whatever the gamma', async () => {
  const lit = await Promise.all([1, 2.5].map(async gamma => (await model({ gamma })).sample(SOLSTICE, minutes(12))))
  lit.forEach(s => {
    assert.equal(s.lit, 40)
    assert.ok(s.lm > 0.99 * 40 * 108.46)
  })
})

test('kappa moves light toward the sun but keeps the total', async () => {
  const at = minutes(17.25)
  const plain = (await model({ kappa: 0 })).sample(SOLSTICE, at)
  const sharp = (await model({ kappa: 1 })).sample(SOLSTICE, at)
  assert.ok(sharp.lit < plain.lit)
  assert.ok(Math.abs(sharp.lm - plain.lm) < 0.01 * plain.lm)
})

test('the dome is dark at midnight', async () => {
  const s = (await model({})).sample(SOLSTICE, 0)
  assert.equal(s.lit, 0)
  assert.equal(s.lm, 0)
})

test('the current budget caps the dome current and dims the light with it', async () => {
  const noon = minutes(12)
  const full = (await model({ budgetMilliamps: 20000 })).sample(SOLSTICE, noon)
  const capped = (await model({ budgetMilliamps: 5000 })).sample(SOLSTICE, noon)
  assert.ok(full.mA < 20000)
  assert.ok(capped.mA <= 5000)
  assert.ok(capped.lm < full.lm)
})

test('settings that are not given keep their defaults', async () => {
  const given = (await model(DEFAULT_SETTINGS)).sample(SOLSTICE, minutes(17.25))
  const empty = (await model({})).sample(SOLSTICE, minutes(17.25))
  assert.deepEqual(empty, given)
})

test('each sample has a colour and a level for every LED group of every tile', async () => {
  const s = (await model({})).sample(SOLSTICE, minutes(9))
  assert.equal(s.rgb.length, 3 * faces.length)
  assert.equal(s.levels.length, GROUP_NAMES.length * faces.length)
  assert.ok(Array.from(s.levels).every(v => v >= 0 && v <= 1))
})

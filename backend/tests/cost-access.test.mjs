import assert from 'node:assert/strict'
import { randomBytes, scryptSync } from 'node:crypto'
import { test } from 'node:test'
import { createApiApp } from '../server/api.ts'
import { sumCosts } from '../server/cost-report.ts'

test('cost aggregation distinguishes missing values from zero and rounds in cents', () => {
  assert.deepEqual(sumCosts([{ custo_aih_total: null, custos_aih_considerados: 0 }]), {
    total: null, average: null, considered: 0,
  })
  assert.deepEqual(sumCosts([
    { custo_aih_total: '0.00', custos_aih_considerados: 1 },
    { custo_aih_total: '1250.01', custos_aih_considerados: 1 },
    { custo_aih_total: null, custos_aih_considerados: 0 },
  ]), { total: '1250.01', average: '625.01', considered: 2 })
})

test('local access protects records with role-scoped sessions and invalidates them on logout', async () => {
  const origin = 'http://127.0.0.1:8443'
  const password = 'password-for-test-only'
  const salt = randomBytes(16)
  const passwordHash = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
  const database = {
    clinicas: { count: async () => 0, findMany: async () => [] },
  }
  const app = createApiApp(database, 'service-token-for-local-test-only', {
    origin, localUsers: [{ name: 'consulta', role: 'consulta', passwordHash }],
  })
  try {
    const denied = await app.inject({ url: '/api/clinics' })
    assert.equal(denied.statusCode, 401)
    assert.equal(denied.headers['cache-control'], 'no-store')
    const login = await app.inject({
      method: 'POST', url: '/api/auth/login', headers: { origin }, payload: { name: 'consulta', password },
    })
    assert.equal(login.statusCode, 200)
    assert.deepEqual(login.json(), { user: { name: 'consulta', role: 'consulta' }, requiresLogin: true })
    assert.match(login.headers['set-cookie'], /HttpOnly; SameSite=Strict/)
    const cookie = login.headers['set-cookie'].split(';')[0]
    assert.equal((await app.inject({ url: '/api/clinics', headers: { cookie } })).statusCode, 200)
    assert.equal((await app.inject({ url: '/api/admissions/export', headers: { cookie } })).statusCode, 403)
    assert.equal((await app.inject({
      method: 'POST', url: '/api/clinics', headers: { origin, cookie }, payload: { nome: 'Clínica de teste' },
    })).statusCode, 403)
    assert.equal((await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { origin, cookie } })).statusCode, 204)
    assert.equal((await app.inject({ url: '/api/clinics', headers: { cookie } })).statusCode, 401)
  } finally {
    await app.close()
  }
})

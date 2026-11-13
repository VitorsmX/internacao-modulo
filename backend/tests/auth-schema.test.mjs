import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { test } from "node:test"

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const generatedRoot = path.join(projectRoot, "backend/generated/prisma")
const schema = readFileSync(
  path.join(projectRoot, "backend/prisma/schema.prisma"),
  "utf8",
)

test("schema omits local authentication models and retains clinical models", () => {
  for (const definition of [
    /^\s*enum\s+PerfilUsuario\b/m,
    /^\s*model\s+Usuarios\b/m,
    /^\s*model\s+Sessoes\b/m,
  ]) {
    assert.doesNotMatch(schema, definition)
  }

  for (const model of ["Clinicas", "Pacientes", "Internacoes"]) {
    assert.match(schema, new RegExp(`^model\\s+${model}\\s*\\{`, "m"))
  }
})

test("generated Prisma client omits local authentication exports and metadata", () => {
  const client = readFileSync(path.join(generatedRoot, "client.ts"), "utf8")
  const models = readFileSync(path.join(generatedRoot, "models.ts"), "utf8")
  const enums = readFileSync(path.join(generatedRoot, "enums.ts"), "utf8")
  const namespace = readFileSync(
    path.join(generatedRoot, "internal/prismaNamespace.ts"),
    "utf8",
  )

  assert.doesNotMatch(client, /export type (?:Usuarios|Sessoes)\s*=/)
  assert.doesNotMatch(client, /PerfilUsuario/)
  assert.doesNotMatch(models, /\b(?:Usuarios|Sessoes)\b/)
  assert.doesNotMatch(enums, /\bPerfilUsuario\b/)
  assert.doesNotMatch(namespace, /modelProps:[^\n]*"(?:usuarios|sessoes)"/)
  assert.equal(existsSync(path.join(generatedRoot, "models/Usuarios.ts")), false)
  assert.equal(existsSync(path.join(generatedRoot, "models/Sessoes.ts")), false)
})

test("generated Prisma client retains clinical model exports", () => {
  const client = readFileSync(path.join(generatedRoot, "client.ts"), "utf8")
  const models = readFileSync(path.join(generatedRoot, "models.ts"), "utf8")

  for (const model of ["Clinicas", "Pacientes", "Internacoes"]) {
    assert.match(client, new RegExp(`export type ${model} = Prisma\\.${model}Model`))
    assert.match(models, new RegExp(`export type \\* from './models/${model}\\.ts'`))
  }
})

test("documentation delegates user identity to the host system", () => {
  const docs = readFileSync(path.join(projectRoot, "docs/sistema.md"), "utf8")

  assert.match(docs, /cadastro e (?:a )?identidade dos usuários.*sistema hospedeiro/i)
  assert.match(docs, /não mantém tabelas locais de usuários ou sessões/i)
  assert.match(docs, /integração da autenticação.*fica para uma etapa futura/i)
  assert.match(docs, /API usa.*token Bearer/i)
})

test("existing API retains guard and protected clinical routes", () => {
  const api = readFileSync(path.join(projectRoot, "backend/server/api.ts"), "utf8")
  const guardStart = api.indexOf('app.addHook("onRequest"')
  assert.notEqual(guardStart, -1, "an onRequest authorization hook must be registered")
  const guardEnd = api.indexOf("\n  app.setErrorHandler", guardStart)
  assert.notEqual(guardEnd, -1, "the authorization hook must be complete")
  const authorizationHook = api.slice(guardStart, guardEnd)

  assert.match(authorizationHook, /isAuthorized\(request\.headers\.authorization,\s*tokenBuffer\)/)
  assert.match(authorizationHook, /\.status\(401\)/)
  assert.match(authorizationHook, /request\.routeOptions\.url === "\/health"/)
  assert.match(api, /authorization\?\.startsWith\("Bearer "\)/)
  assert.match(api, /\.header\("WWW-Authenticate", "Bearer"\)/)
  for (const route of ["/api/patients", "/api/clinics", "/api/admissions"]) {
    assert.ok(
      api.indexOf(`"${route}"`) > guardStart,
      `${route} must be declared after the authorization hook`,
    )
  }
})

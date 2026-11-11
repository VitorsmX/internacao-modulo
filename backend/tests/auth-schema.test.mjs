import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { test } from "node:test"

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const schema = readFileSync(
  path.join(projectRoot, "backend/prisma/schema.prisma"),
  "utf8",
)

function schemaBlock(kind, name) {
  const match = schema.match(
    new RegExp(`\\b${kind}\\s+${name}\\s*\\{([\\s\\S]*?)\\n\\}`),
  )

  assert.ok(match, `${kind} ${name} must exist in the Prisma schema`)
  return match[1]
}

test("authentication schema defines the role enum and user fields", () => {
  const roles = schemaBlock("enum", "PerfilUsuario")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("//"))

  assert.deepEqual(roles, ["ADMIN", "OPERADOR"])

  const users = schemaBlock("model", "Usuarios")
  assert.match(users, /^[ \t]*id\s+Int\s+@id\s+@default\(autoincrement\(\)\)/m)
  assert.match(users, /^[ \t]*email\s+String\s+@unique\b/m)
  assert.match(users, /^[ \t]*senha_hash\s+String\b/m)
  assert.match(users, /^[ \t]*perfil\s+PerfilUsuario\s+@default\(OPERADOR\)$/m)
  assert.match(users, /^[ \t]*ativo\s+Boolean\s+@default\(true\)$/m)
  assert.match(users, /^[ \t]*criado_em\s+DateTime\s+@default\(now\(\)\)/m)
  assert.match(users, /^[ \t]*atualizado_em\s+DateTime\s+@updatedAt\b/m)
  assert.match(users, /^[ \t]*sessoes\s+Sessoes\[\]$/m)
})

test("authentication schema defines persisted sessions and lifecycle fields", () => {
  const sessions = schemaBlock("model", "Sessoes")

  assert.match(sessions, /^[ \t]*id\s+Int\s+@id\s+@default\(autoincrement\(\)\)/m)
  assert.match(sessions, /^[ \t]*usuario_id\s+Int$/m)
  assert.match(sessions, /^[ \t]*token_hash\s+String\s+@unique\b/m)
  assert.match(sessions, /^[ \t]*criada_em\s+DateTime\s+@default\(now\(\)\)/m)
  assert.match(sessions, /^[ \t]*expira_em\s+DateTime\b/m)
  assert.match(sessions, /^[ \t]*revogada_em\s+DateTime\?/m)
  assert.match(
    sessions,
    /^[ \t]*usuario\s+Usuarios\s+@relation\(fields: \[usuario_id\], references: \[id\], onDelete: Cascade\)$/m,
  )
  assert.match(sessions, /^[ \t]*@@index\(\[usuario_id\]\)$/m)
  assert.match(sessions, /^[ \t]*@@index\(\[expira_em\]\)$/m)
})

test("Prisma client exposes authentication models and role enum", () => {
  const generatedRoot = path.join(projectRoot, "backend/generated/prisma")
  const client = readFileSync(path.join(generatedRoot, "client.ts"), "utf8")
  const userModel = readFileSync(path.join(generatedRoot, "models/Usuarios.ts"), "utf8")
  const sessionModel = readFileSync(path.join(generatedRoot, "models/Sessoes.ts"), "utf8")
  const enums = readFileSync(path.join(generatedRoot, "enums.ts"), "utf8")
  const namespace = readFileSync(
    path.join(generatedRoot, "internal/prismaNamespace.ts"),
    "utf8",
  )

  assert.match(client, /export type Usuarios = Prisma\.UsuariosModel/)
  assert.match(client, /export type Sessoes = Prisma\.SessoesModel/)
  assert.match(client, /export \* from "\.\/enums\.ts"/)
  assert.match(userModel, /export type UsuariosModel/)
  assert.match(sessionModel, /export type SessoesModel/)
  assert.match(
    enums,
    /export const PerfilUsuario = \{\s+ADMIN: 'ADMIN',\s+OPERADOR: 'OPERADOR'/,
  )
  assert.match(enums, /export type PerfilUsuario =/)
  assert.match(namespace, /modelProps:[^\n]*"usuarios"[^\n]*"sessoes"/)
})

test("existing API keeps Bearer authentication and protected read routes", () => {
  const api = readFileSync(path.join(projectRoot, "backend/server/api.ts"), "utf8")
  const guardStart = api.indexOf('app.addHook("onRequest"')
  assert.notEqual(guardStart, -1, "an onRequest authorization hook must be registered")
  const guardEnd = api.indexOf("\n})", guardStart)
  assert.notEqual(guardEnd, -1, "the authorization hook must be complete")
  const authorizationHook = api.slice(guardStart, guardEnd)

  assert.match(authorizationHook, /isAuthorized\(request\.headers\.authorization\)/)
  assert.match(authorizationHook, /\.status\(401\)/)
  assert.match(authorizationHook, /request\.routeOptions\.url === "\/health"/)

  assert.match(api, /authorization\?\.startsWith\("Bearer "\)/)
  assert.match(api, /\.header\("WWW-Authenticate", "Bearer"\)/)
  for (const route of ["/api/patients", "/api/clinics", "/api/admissions"]) {
    const routeIndex = api.indexOf(`"${route}"`)
    assert.ok(routeIndex > guardStart, `${route} must be declared after the authorization hook`)
  }
})

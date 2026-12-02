import assert from "node:assert/strict"

import { spawnSync } from "node:child_process"

import { existsSync, readFileSync, readdirSync } from "node:fs"

import path from "node:path"

import { fileURLToPath } from "node:url"

import { randomUUID } from "node:crypto"

import { test } from "node:test"

import viteConfiguration from "../vite.config.ts"

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
)

async function configWithToken(token, localAuthFile = "") {
  const previousToken = process.env.API_BEARER_TOKEN
  const previousHost = process.env.FIGMA_DEV_SERVER_HOST
  const previousLocalAuth = process.env.LOCAL_AUTH_FILE
  const previousDirname = globalThis.__dirname
  process.env.API_BEARER_TOKEN = token
  process.env.LOCAL_AUTH_FILE = localAuthFile
  delete process.env.FIGMA_DEV_SERVER_HOST
  globalThis.__dirname = path.join(projectRoot, "frontend")

  try {
    return await viteConfiguration({ mode: "development", command: "serve" })
  } finally {
    if (previousToken === undefined) delete process.env.API_BEARER_TOKEN
    else process.env.API_BEARER_TOKEN = previousToken

    if (previousHost === undefined) delete process.env.FIGMA_DEV_SERVER_HOST
    else process.env.FIGMA_DEV_SERVER_HOST = previousHost
    if (previousLocalAuth === undefined) delete process.env.LOCAL_AUTH_FILE
    else process.env.LOCAL_AUTH_FILE = previousLocalAuth
    if (previousDirname === undefined) delete globalThis.__dirname
    else globalThis.__dirname = previousDirname
  }
}

function proxyRequestHandler(config, headers = {}) {
  const proxy = config.server.proxy["/api"]

  assert.equal(typeof proxy, "object")

  const handlers = new Map()

  proxy.configure({
    on(event, handler) {
      handlers.set(event, handler)
    },
  })

  handlers.get("proxyReq")?.({
    setHeader(name, value) {
      headers[name] = value
    },
    removeHeader(name) {
      delete headers[name]
    },
  })

  return headers
}

test("removes Bearer authorization from browser requests in local login mode", async () => {
  const config = await configWithToken("SERVER_TOKEN", ".env.local-auth.json")
  assert.deepEqual(proxyRequestHandler(config, { Authorization: "Bearer SERVER_TOKEN" }), {})
})

function runBuildWithToken(token) {
  const command =
    process.platform === "win32" ? process.env.ComSpec || "cmd.exe" : "pnpm"

  const commandArgs =
    process.platform === "win32"
      ? ["/d", "/s", "/c", "pnpm run build"]
      : ["run", "build"]

  return spawnSync(command, commandArgs, {
    cwd: projectRoot,

    encoding: "utf8",

    env: { ...process.env, API_BEARER_TOKEN: token },
  })
}

function readAssetFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name)

    return entry.isDirectory()
      ? readAssetFiles(entryPath)
      : [readFileSync(entryPath, "utf8")]
  })
}

test("adds the server-side token only to proxied API requests", async () => {
  const token = "FEAPI_PROXY_MARKER_ONLY_SERVER"

  const config = await configWithToken(token)

  const headers = proxyRequestHandler(config)

  assert.equal(headers.Authorization, `Bearer ${token}`)

  assert.deepEqual(Object.keys(config.server.proxy), ["/api"])
})

test("uses loopback host when credential proxy is enabled", async () => {
  const config = await configWithToken("FEAPI_LOOPBACK_MARKER")

  assert.equal(config.server.host, "127.0.0.1")
})

test("keeps the configured credential out of client definitions", async () => {
  const token = "FEAPI_DEFINE_MARKER"

  const config = await configWithToken(token)

  assert.equal(JSON.stringify(config.define ?? {}).includes(token), false)
})

test(
  "builds production assets without the configured marker",
  { timeout: 30_000 },
  async () => {
    const token = `FEAPI_BUILD_MARKER_${randomUUID().replace(/-/g, "")}`
    const config = await configWithToken(token)
    assert.equal(JSON.stringify(config.define ?? {}).includes(token), false)

    const result = runBuildWithToken(token)

    assert.equal(
      result.status,
      0,
      result.stderr || result.stdout || result.error?.message,
    )

    const assetDirectory = path.join(projectRoot, "frontend/public/dist/assets")

    assert.ok(
      existsSync(assetDirectory),
      "production asset directory must exist",
    )

    assert.ok(
      readAssetFiles(assetDirectory).every((asset) => !asset.includes(token)),

      "configured token marker must not appear in production assets",
    )
  },
)

test("leaves API requests unauthenticated when the token is missing", async () => {
  const config = await configWithToken("")

  const headers = proxyRequestHandler(config)
  assert.equal(config.server.host, "127.0.0.1")
  assert.equal(headers.Authorization, undefined)
})

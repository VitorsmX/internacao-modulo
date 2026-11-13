import assert from "node:assert/strict"
import { spawn, spawnSync } from "node:child_process"
import { createServer } from "node:net"
import { once } from "node:events"
import { existsSync, readFileSync, realpathSync, readdirSync } from "node:fs"
import path from "node:path"
import { setTimeout as delay } from "node:timers/promises"
import { fileURLToPath } from "node:url"
import { test } from "node:test"
import { loadConfigFromFile } from "vite"

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")

function runPnpm(args) {
  const command =
    process.platform === "win32" ? process.env.ComSpec || "cmd.exe" : "pnpm"
  const commandArgs =
    process.platform === "win32" ? ["/d", "/s", "/c", `pnpm ${args.join(" ")}`] : args
  const result = spawnSync(command, commandArgs, {
    cwd: projectRoot,
    encoding: "utf8",
  })

  assert.equal(result.status, 0, result.stderr || result.stdout || result.error?.message)
  return result
}

test("frontend files are grouped under frontend while shared root files remain", () => {
  const expectedFrontendPaths = [
    "frontend/src/main.tsx",
    "frontend/src/App.tsx",
    "frontend/src/index.css",
    "frontend/public/favicon.png",
    "frontend/index.html",
    "frontend/vite.config.ts",
    "frontend/revisao-datas-internacao.txt",
  ]

  for (const relativePath of expectedFrontendPaths) {
    assert.ok(existsSync(path.join(projectRoot, relativePath)), `${relativePath} must exist`)
  }

  for (const relativePath of ["src", "public", "index.html", "vite.config.ts", "revisao-datas-internacao.txt"]) {
    assert.equal(
      existsSync(path.join(projectRoot, relativePath)),
      false,
      `${relativePath} must no longer be at the root`,
    )
  }

  for (const relativePath of [
    ".env",
    ".env.example",
    "package.json",
    "pnpm-lock.yaml",
    "tsconfig.json",
    ".gitignore",
    ".gitattributes",
    ".mise.toml",
    "README.md",
    "node_modules",
    ".github/skills/tlc-spec-driven/SKILL.md",
    ".figma/make/dev.json",
  ]) {
    assert.ok(existsSync(path.join(projectRoot, relativePath)), `${relativePath} must remain at the root`)
  }
})

test("root development command serves frontend sources and preserves the API proxy", { timeout: 20_000 }, async () => {
  const packageJson = JSON.parse(readFileSync(path.join(projectRoot, "package.json"), "utf8"))
  assert.equal(packageJson.scripts.dev, "vite --config frontend/vite.config.ts")

  const loadedConfig = await loadConfigFromFile(
    { command: "serve", mode: "development" },
    path.join(projectRoot, "frontend/vite.config.ts"),
    projectRoot,
  )
  assert.ok(loadedConfig, "the Vite config must load")
  assert.equal(loadedConfig.config.server?.host, "127.0.0.1")
  const apiProxy = loadedConfig.config.server?.proxy?.["/api"]
  assert.equal(typeof apiProxy, "object")
  assert.equal(apiProxy.target, "http://127.0.0.1:3001")

  const portServer = createServer()
  await new Promise((resolve) => portServer.listen(0, "127.0.0.1", resolve))
  const address = portServer.address()
  assert.ok(address && typeof address === "object")
  const port = address.port
  await new Promise((resolve, reject) =>
    portServer.close((error) => (error ? reject(error) : resolve())),
  )

  const viteCli = path.join(projectRoot, "node_modules/vite/bin/vite.js")
  const server = spawn(
    process.execPath,
    [
      viteCli,
      "--config",
      "frontend/vite.config.ts",
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    {
      cwd: projectRoot,
      env: {
        ...process.env,
        FIGMA_DEV_SERVER_HOST: "127.0.0.1",
        PORT: String(port),
      },
      stdio: ["ignore", "ignore", "pipe"],
    },
  )

  let serverError = ""
  server.stderr.setEncoding("utf8")
  server.stderr.on("data", (chunk) => {
    serverError += chunk
  })

  try {
    let response
    for (let attempt = 0; attempt < 40; attempt += 1) {
      if (server.exitCode !== null) {
        throw new Error(`Vite exited before serving the app: ${serverError}`)
      }

      try {
        response = await fetch(`http://127.0.0.1:${port}/`)
        if (response.ok) break
      } catch {
        await delay(250)
      }
    }

    assert.ok(response?.ok, `Vite did not serve the app: ${serverError}`)
    const html = await response.text()
    assert.match(html, /id="root"/)
    assert.match(html, /src="\/src\/main\.tsx"/)

    const moduleResponse = await fetch(`http://127.0.0.1:${port}/src/main.tsx`)
    assert.equal(moduleResponse.status, 200)
    assert.match(await moduleResponse.text(), /createRoot/)
  } finally {
    server.kill()
    await Promise.race([once(server, "exit"), delay(3_000)])
  }
})

test("build emits application assets and favicon under frontend/public/dist", () => {
  const outputDirectory = path.join(projectRoot, "frontend/public/dist")
  assert.ok(existsSync(path.join(outputDirectory, "index.html")))
  assert.ok(existsSync(path.join(outputDirectory, "favicon.png")))
  assert.ok(existsSync(path.join(outputDirectory, "assets")))
  assert.equal(existsSync(path.join(outputDirectory, "dist")), false)
  assert.equal(existsSync(path.join(projectRoot, "dist")), false)

  const generatedAssets = readdirSync(path.join(outputDirectory, "assets"))
  const generatedHtml = readFileSync(path.join(outputDirectory, "index.html"), "utf8")
  const javascriptAsset = generatedAssets.find((file) => file.endsWith(".js"))
  const stylesheetAsset = generatedAssets.find((file) => file.endsWith(".css"))
  assert.ok(javascriptAsset, "a JavaScript bundle must be generated")
  assert.ok(stylesheetAsset, "a CSS bundle must be generated")
  assert.ok(generatedHtml.includes(`/assets/${javascriptAsset}`))
  assert.ok(generatedHtml.includes(`/assets/${stylesheetAsset}`))
})

test("Figma deploy scripts target frontend/public/dist", () => {
  const deploy = readFileSync(path.join(projectRoot, ".figma/make/deploy"), "utf8")
  const deployPreview = readFileSync(
    path.join(projectRoot, ".figma/make/deploy-preview"),
    "utf8",
  )

  assert.ok(deploy.split(/\r?\n/).includes("figma make deploy --build-dir frontend/public/dist"))
  assert.ok(
    deployPreview
      .split(/\r?\n/)
      .includes("figma make deploy-preview --build-dir frontend/public/dist"),
  )
})

test("Prisma commands use the backend configuration and generate the client under backend/generated/prisma", () => {
  const packageJson = JSON.parse(readFileSync(path.join(projectRoot, "package.json"), "utf8"))
  assert.match(packageJson.scripts["db:generate"], /--config backend\/prisma\.config\.ts/)
  assert.match(packageJson.scripts["db:migrate"], /--config backend\/prisma\.config\.ts/)
  assert.match(packageJson.scripts["db:seed"], /--config backend\/prisma\.config\.ts/)

  const configPath = path.join(projectRoot, "backend/prisma.config.ts")
  assert.ok(existsSync(configPath))
  assert.equal(existsSync(path.join(projectRoot, "prisma.config.ts")), false)

  const config = readFileSync(configPath, "utf8")
  assert.match(config, /schema: ['"]prisma\/schema\.prisma['"]/)
  assert.match(config, /path: ['"]prisma\/migrations['"]/)
  assert.match(config, /tsx backend\/prisma\/seed\.ts/)
  const generation = runPnpm(["db:generate"])
  assert.match(generation.stdout, /Generated Prisma Client[\s\S]*backend[\\/]generated[\\/]prisma/i)
  assert.ok(existsSync(path.join(projectRoot, "backend/generated/prisma/client.ts")))
})

test("project documentation and specifications are physically under docs", () => {
  for (const relativePath of [
    "docs/sistema.md",
    "docs/api-pacientes.md",
    "docs/figma-make.md",
    "docs/AGENTS.md",
    "docs/specs/features/frontend-directory-layout/spec.md",
    "docs/specs/features/frontend-backend-layout/spec.md",
    "docs/specs/features/api-read-tests/spec.md",
    "docs/specs/features/system-documentation/spec.md",
  ]) {
    assert.ok(existsSync(path.join(projectRoot, relativePath)), `${relativePath} must exist`)
  }

  assert.equal(existsSync(path.join(projectRoot, ".figma/README.md")), false)
  assert.ok(existsSync(path.join(projectRoot, "README.md")))

  const allowedRootMarkdown = new Set(["README.md", "AGENTS.md", "CLAUDE.md"])
  function assertMarkdownLocation(directory, relativeDirectory = "") {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isSymbolicLink() || entry.name === "node_modules") continue

      const relativePath = path.posix.join(
        relativeDirectory.replaceAll("\\", "/"),
        entry.name,
      )
      const entryPath = path.join(directory, entry.name)
      if (entry.isDirectory()) {
        assertMarkdownLocation(entryPath, relativePath)
      } else if (entry.name.endsWith(".md")) {
        assert.ok(
          relativePath.startsWith("docs/") ||
            relativePath.startsWith(".github/skills/tlc-spec-driven/") ||
            allowedRootMarkdown.has(relativePath),
          `${relativePath} must be stored under docs or an approved exception`,
        )
      }
    }
  }

  assertMarkdownLocation(projectRoot)
})

test("TLC specifications resolve and validate through the root compatibility path", () => {
  const docsSpecs = realpathSync(path.join(projectRoot, "docs/specs"))
  const compatibilitySpecs = realpathSync(path.join(projectRoot, ".specs"))
  assert.equal(compatibilitySpecs, docsSpecs)
  assert.ok(
    existsSync(path.join(projectRoot, ".specs/features/frontend-directory-layout/spec.md")),
  )

  const validation = spawnSync(
    "python",
    [".github/skills/tlc-spec-driven/scripts/validate_spec.py", "frontend-directory-layout"],
    { cwd: projectRoot, encoding: "utf8" },
  )
  assert.equal(validation.status, 0, validation.stderr || validation.stdout)
  assert.match(validation.stdout, /0 error\(s\), 0 warning\(s\)/)
})

test("root agent discovery forwards to instructions under docs", () => {
  const rootAgents = readFileSync(path.join(projectRoot, "AGENTS.md"), "utf8").trim()
  const rootClaude = readFileSync(path.join(projectRoot, "CLAUDE.md"), "utf8").trim()
  const instructions = readFileSync(path.join(projectRoot, "docs/AGENTS.md"), "utf8")
  assert.equal(rootAgents, "@docs/AGENTS.md")
  assert.equal(rootClaude, "@AGENTS.md")
  assert.ok(instructions.length > 1_000)
  for (const section of ["## Project Structure", "## Dependencies", "## Styling"]) {
    assert.ok(instructions.includes(section), `${section} must remain in the agent instructions`)
  }
  for (const path of [
    "frontend/src/App.tsx",
    "frontend/src/index.css",
    "frontend/index.html",
    "frontend/vite.config.ts",
  ]) {
    assert.ok(instructions.includes(path), `${path} must be documented`)
  }
})

test("root README links to the moved guides under docs", () => {
  const readme = readFileSync(path.join(projectRoot, "README.md"), "utf8")
  assert.match(readme, /\]\(docs\/sistema\.md\)/)
  assert.match(readme, /\]\(docs\/api-pacientes\.md\)/)
  assert.ok(existsSync(path.join(projectRoot, "docs/sistema.md")))
  assert.ok(existsSync(path.join(projectRoot, "docs/api-pacientes.md")))

  for (const command of [
    "pnpm dev",
    "pnpm dev:api",
    "pnpm db:generate",
    "pnpm db:migrate",
    "pnpm db:seed",
    "pnpm run build",
  ]) {
    assert.ok(readme.includes(`\`${command}\``), `${command} must be documented in the root README`)
  }
})

test("connected screens use the shared same-origin API client", () => {
  const sourceRoot = path.join(projectRoot, "frontend/src")
  const sourceFiles = []
  const apiClientPath = path.join(sourceRoot, "lib/api.ts")
  const apiClient = readFileSync(apiClientPath, "utf8")

  function collectSourceFiles(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const entryPath = path.join(directory, entry.name)
      if (entry.isDirectory()) {
        collectSourceFiles(entryPath)
      } else if (/\.[jt]sx?$/.test(entry.name)) {
        sourceFiles.push(entryPath)
      }
    }
  }

  collectSourceFiles(sourceRoot)
  assert.ok(sourceFiles.length > 0)

  for (const sourceFile of sourceFiles) {
    if (sourceFile === apiClientPath) continue

    const source = readFileSync(sourceFile, "utf8")
    assert.doesNotMatch(
      source,
      /\bfetch\s*\(|\baxios\b|\bXMLHttpRequest\b|\bWebSocket\b|\b(?:ky|got|superagent)\s*\(|["'`]\/api(?:\/|["'`])/,
      sourceFile,
    )
  }

  for (const screen of ["Dashboard.tsx", "Pacientes.tsx", "Cadastro.tsx"]) {
    const source = readFileSync(path.join(sourceRoot, "components", screen), "utf8")
    assert.match(source, /from ['"]\.\.\/lib\/api['"]/, `${screen} must use the shared API client`)
  }

  assert.match(apiClient, /return fetch\(path,/)
  assert.match(apiClient, /["'`]\/api\/admissions/)
  assert.doesNotMatch(apiClient, /Authorization\s*:/i)
})

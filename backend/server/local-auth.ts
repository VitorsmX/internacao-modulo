import { readFileSync } from 'node:fs'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

export type Role = 'consulta' | 'operador' | 'administrador'
export type Actor = { name: string; role: Role }
export type LocalUser = Actor & { passwordHash: string }

const roles: Role[] = ['consulta', 'operador', 'administrador']
const hashFormat = /^[a-f0-9]{32}:[a-f0-9]{128}$/
const cookieName = 'internacao_sessao'
const sessionSeconds = 8 * 60 * 60
const attemptWindow = 10 * 60_000

export function loadLocalUsers(file: string): LocalUser[] {
  const users = JSON.parse(readFileSync(file, 'utf8')) as LocalUser[]
  if (!Array.isArray(users) || !users.length || users.some((user) =>
    !user || typeof user.name !== 'string' || !/^[a-zA-Z0-9._-]{1,80}$/.test(user.name) ||
    !roles.includes(user.role) || !hashFormat.test(user.passwordHash),
  ) || new Set(users.map(({ name }) => name)).size !== users.length) {
    throw new Error('Configuração de usuários locais inválida.')
  }
  return users
}

function cookieValue(header?: string) {
  return header?.match(/(?:^|;\s*)internacao_sessao=([a-f0-9]{64})(?:;|$)/)?.[1]
}

function passwordMatches(password: string, storedHash: string) {
  const [salt, hash] = storedHash.split(':')
  return new Promise<boolean>((resolve, reject) => {
    scrypt(password, Buffer.from(salt, 'hex'), 64, (error, key) => {
      if (error) reject(error)
      else resolve(timingSafeEqual(key, Buffer.from(hash, 'hex')))
    })
  })
}

export function createLocalAccess(users: LocalUser[], origin: string) {
  const sessions = new Map<string, { actor: Actor; expires: number }>()
  const attempts = new Map<string, { count: number; expires: number }>()
  const byName = new Map(users.map((user) => [user.name, user]))
  const fallbackHash = randomBytes(16).toString('hex') + ':' + randomBytes(64).toString('hex')
  const flags = origin.startsWith('https://') ? '; Secure' : ''

  function cookie(value: string, age: number) {
    return cookieName + '=' + value + '; Path=/api; HttpOnly; SameSite=Strict; Max-Age=' + age + flags
  }

  return {
    origin,
    current(header?: string) {
      const token = cookieValue(header)
      const session = token && sessions.get(token)
      if (!session) return undefined
      if (session.expires <= Date.now()) {
        sessions.delete(token)
        return undefined
      }
      return session.actor
    },
    async login(name: string, password: string, address: string, previousCookie?: string) {
      const now = Date.now()
      for (const [key, entry] of attempts) if (entry.expires <= now) attempts.delete(key)
      for (const [key, entry] of sessions) if (entry.expires <= now) sessions.delete(key)
      const attempt = attempts.get(address) ?? { count: 0, expires: now + attemptWindow }
      if (attempt.count >= 10) return { status: 429 as const }
      attempt.count += 1
      attempts.set(address, attempt)

      const user = byName.get(name)
      const matches = await passwordMatches(password, user?.passwordHash ?? fallbackHash)
      if (!user || !matches) return { status: 401 as const }
      attempts.delete(address)
      const previous = cookieValue(previousCookie)
      if (previous) sessions.delete(previous)
      const token = randomBytes(32).toString('hex')
      const actor = { name: user.name, role: user.role }
      sessions.set(token, { actor, expires: now + sessionSeconds * 1000 })
      return { status: 200 as const, actor, cookie: cookie(token, sessionSeconds) }
    },
    logout(header?: string) {
      const token = cookieValue(header)
      if (token) sessions.delete(token)
      return cookie('', 0)
    },
  }
}

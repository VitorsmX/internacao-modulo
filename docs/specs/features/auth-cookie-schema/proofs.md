# auth-cookie-schema proofs

**HEAD**: fe41a02
**Tree**: clean
**Shell**: C:/Program Files/Git\bin\bash.exe
**Result**: 5 pass, 0 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run schema / ok 1 - authentication schema defines the role enum and user fields` | pass |
| C2 | `run schema / ok 2 - authentication schema defines persisted sessions and lifecycle fields` | pass |
| C3 | `run schema / ok 3 - Prisma client exposes authentication models and role enum` | pass |
| C4 | `run schema / ok 4 - existing API keeps Bearer authentication and protected read routes` | pass |
| Build | `pnpm exec prisma validate --config backend/prisma.config.ts && pnpm db:generate` | pass |

## Output

`Run schema` - exit 0

```
# tests 4
# suites 0
# pass 4
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 133.1806
Loaded Prisma config from backend\prisma.config.ts.

Prisma schema loaded from backend\prisma\schema.prisma.
$ prisma generate --config backend/prisma.config.ts
Loaded Prisma config from backend\prisma.config.ts.

Prisma schema loaded from backend\prisma\schema.prisma.
```

# RigPoint Array

Read the ground rules in `docs/development.md` before changing code, tests, interface text or documentation. They cover wording, units, what the engine may work out, and what must stay out of this public repo. `CONTRIBUTING.md` covers adding support for a new kind of report line.

## Skills

Use Skills For Real Engineers (the `mattpocock-skills` plugin) for engineering work here. Where another skill covers the same job, the one in the middle column replaces it, even if the other skill says it is mandatory or must run first.

| Job | Use | In place of |
|---|---|---|
| Settle what to build | `grilling`, with `domain-modeling` for terms and decisions | `superpowers:brainstorming`, `product-management:brainstorm`, `product-management:product-brainstorming` |
| Write the spec and split it up | `/to-spec`, then `/to-tickets` | `superpowers:writing-plans`, `product-management:write-spec` |
| Build from a spec or tickets | `/implement` | `superpowers:executing-plans`, `superpowers:subagent-driven-development`, `superpowers:finishing-a-development-branch` |
| Write tests and code | `tdd` | `superpowers:test-driven-development`, `engineering:testing-strategy` |
| Find the cause of a bug | `diagnosing-bugs` | `superpowers:systematic-debugging`, `engineering:debug` |
| Review a change | `code-review` from `mattpocock-skills` | `superpowers:requesting-code-review`, `engineering:code-review`, the built-in `code-review` |
| Design a module or record a decision | `codebase-design`, `domain-modeling` | `engineering:architecture`, `engineering:system-design` |
| Find code worth restructuring | `/improve-codebase-architecture` | `engineering:tech-debt` |
| Write a skill or this file | `writing-for-agents` | `superpowers:writing-skills`, `claude-md-management` |

Only the owner can start the skills written with a slash. When one fits, name it and carry on with the skills you can start yourself.

`superpowers:using-superpowers` loads itself at the start of a session. Follow this table where it sends you to a replaced skill.

Skills that do a job not listed here, such as `superpowers:verification-before-completion`, `claude-security` and `frontend-design`, still apply.

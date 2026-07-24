# GMS Documentation Package

| Attribute | Value |
| --- | --- |
| **Version** | 1.0 |
| **As of** | 2026-07-23 |
| **Purpose** | Map of living vs baseline docs for the implemented V1 slice |

## How to use this set

| Need | Start here |
| --- | --- |
| Run locally | [Getting-Started.md](./Getting-Started.md) |
| Understand system shape | [Architecture-Summary.md](./Architecture-Summary.md) |
| Call / extend APIs | [GMS-API-Catalog-v1.0.md](./GMS-API-Catalog-v1.0.md) |
| Operate / CI / env | [Ops-Runbook.md](./Ops-Runbook.md) |
| Write tests | [GMS-Testing-Strategy-v1.0.md](./GMS-Testing-Strategy-v1.0.md) |
| Product requirements | [GMS-SRS-v1.0.md](./GMS-SRS-v1.0.md) (baseline) |

Root entry: [../README.md](../README.md)

## Document classes

### Living (match the code)

| Doc | Topic |
| --- | --- |
| [README.md](./README.md) | Index / phase status |
| [Getting-Started.md](./Getting-Started.md) | Local setup |
| [Architecture-Summary.md](./Architecture-Summary.md) | Short architecture |
| [Ops-Runbook.md](./Ops-Runbook.md) | Env, CI, ops |
| [GMS-API-Catalog-v1.0.md](./GMS-API-Catalog-v1.0.md) | Endpoint status ✅/🔲 |
| [GMS-Workflow-Engine-v1.0.md](./GMS-Workflow-Engine-v1.0.md) | Floor pipeline |
| [GMS-Reports-Dashboards-v1.0.md](./GMS-Reports-Dashboards-v1.0.md) | KPIs & reports |
| [GMS-Mobile-Client-Guide-v0.1.md](./GMS-Mobile-Client-Guide-v0.1.md) | Mobile API readiness |
| [GMS-Testing-Strategy-v1.0.md](./GMS-Testing-Strategy-v1.0.md) | Test pyramid & CI |

### Baseline (historical / requirements — do not rewrite for every feature)

| Doc | Topic |
| --- | --- |
| [GMS-Product-Discovery-v1.0.md](./GMS-Product-Discovery-v1.0.md) | Why / who / scope |
| [GMS-SRS-v1.0.md](./GMS-SRS-v1.0.md) | FR / NFR / SEC / PERF |
| [GMS-Enterprise-Architecture-v1.0.md](./GMS-Enterprise-Architecture-v1.0.md) | Full ADRs |
| [GMS-Module-Planning-v1.0.md](./GMS-Module-Planning-v1.0.md) | Waves & MoSCoW (some items pulled forward) |
| [GMS-Database-Design-v1.0.md](./GMS-Database-Design-v1.0.md) | Schema design |

> Baseline docs may still say “pending approval / deferred implementation.” Treat **API Catalog + feature guides + code** as source of truth for what is shipped.

## Still deferred (honest backlog)

- Formal estimate send / customer estimate approve APIs
- Stock transfers between branches
- Credit notes
- Online customer payments
- Native apps + live push delivery
- OpenAPI export
- Portal unit/E2E automation (beyond CI build)

## Maintenance rule

When you ship a module:

1. Mark endpoints ✅ in the API Catalog  
2. Add or update a short feature guide if behavior is non-obvious  
3. Link it from [README.md](./README.md)  
4. Add/adjust Feature tests per Testing Strategy  

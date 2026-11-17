# Dashboard Charts Context

**Gathered:** 2026-11-17
**Spec:** `docs/specs/features/dashboard-charts/spec.md`
**Status:** Decisions recorded

## Feature Boundary

Restore the previous admission-per-day charts per clinic using real,
server-filtered admission data rather than the old synthetic series.

## Implementation Decisions

- When date filters are blank, chart period: last 30 days through today.
  User: `periodo=30dias`.
- Days without admissions: show zero. User: `dias_sem_internacao=zero`.
- When only one date is supplied, complete a 30-day window from that date.
  User: `parcial=completar-30`.
- When the chart period exceeds 366 days, request a shorter range for charts
  only and retain the other indicators. User: `limite=informar`.

## Specific References

The pre-integration dashboard had daily charts for each clinic, backed by
fixed example values. Unsupported cost and other example metrics stay out of
scope.

## Deferred Ideas

None.

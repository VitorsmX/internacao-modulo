# Dashboard Charts Specification

**Approved**: 2026-11-17 - user: "Aprovo a especificação"

## Problem Statement

The original dashboard displayed daily admissions per clinic using fixed
example data. The API integration replaced that dashboard with real summary
counts, but removed the daily charts.

## Goals

- Restore daily admission charts by clinic using persisted admissions.
- Preserve the current summary, filters, CSV and explicit error states.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Synthetic costs, provider statistics and other unsupported metrics | They were example data and have no existing source. |
| Changes to patient records or database schema | Charts require read-only aggregation only. |

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Chart data | Count admissions by admission date and clinic, regardless of current status | Original chart shows admissions per day | Yes - existing chart |
| No dates | Today and previous 29 calendar days, using the browser's local date | User selected a 30-day window | Yes - user: `periodo=30dias` |
| One date | Starting date through 29 days later, or ending date and previous 29 days, inclusive | User selected completion to 30 days | Yes - user: `parcial=completar-30` |
| Missing days | Show zero for every day in the chart period | User selected zero | Yes - user: `dias_sem_internacao=zero` |
| Period over 366 days | Show a request to choose at most 366 days for charts; retain other indicators | User selected this limit | Yes - user: `limite=informar` |
| Clinic filter | Show only the selected clinic; otherwise show available clinics | Existing dashboard filter semantics | Yes - repository |
| Error and authorization | Reuse existing authenticated API and display chart errors explicitly | Existing application contract | Yes - repository |
| Remaining dimensions | No writes, new authorization or lifecycle behavior | Read-only charts | Yes - repository |

**Open questions:** none.

## User Stories

### P1: View daily admissions per clinic

**User Story**: As a user, I want to see daily admissions by clinic so I can
understand their evolution using real records.

**Why P1**: The prior chart disappeared during integration.

**Acceptance Criteria**:

1. WHEN the dashboard loads successfully THEN the system SHALL display a daily admission chart for each available clinic.
2. WHEN an admission is counted THEN the system SHALL count it on its admission date for its clinic regardless of current status.
3. WHEN both dates are supplied THEN the system SHALL use the inclusive date range for the charts.
4. WHEN neither date is supplied THEN the system SHALL use today and the previous 29 calendar days for the charts.
5. WHEN only the initial date is supplied THEN the system SHALL use that date and the next 29 calendar days for the charts.
6. WHEN only the final date is supplied THEN the system SHALL use that date and the previous 29 calendar days for the charts.
7. WHEN a day has no admissions for a clinic THEN the system SHALL show its count as zero.
8. WHEN the clinic filter is selected THEN the system SHALL show the chart only for that clinic.
9. IF the date range exceeds 366 inclusive days THEN the system SHALL ask the user to select at most 366 days for charts.
10. IF the chart date range exceeds 366 days THEN the system SHALL retain the existing summary, filters and CSV behavior.
11. IF the initial date is later than the final date THEN the system SHALL display a date validation error instead of chart data.
12. WHILE chart data is loading the system SHALL display a loading state instead of prior chart data.
13. IF the chart request fails THEN the system SHALL show an explicit error and SHALL NOT show synthetic or stale chart data.
14. WHEN no clinics exist THEN the system SHALL show an explicit empty-chart state.
15. The system SHALL retain the existing dashboard summary, filters and CSV export.
16. The system SHALL preserve the existing server authentication requirement for chart data.

**Independent Test**: With isolated API fixtures, inspect daily charts, date
and clinic filters, zero days, both partial-date cases, long and invalid ranges,
loading, empty and error states without modifying real records.

## Edge Cases

- Date arithmetic uses calendar days, including leap days and year changes.
- A clinic with no admissions in the period has a zero-valued series.
- The chart limit does not silently alter the existing summary's date filters.
- Date-only values must not shift due to time-zone conversion.

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| DCHART-01 | P1: View daily admissions per clinic | Specify | Pending |
| DCHART-02 | P1: View daily admissions per clinic | Specify | Pending |
| DCHART-03 | P1: View daily admissions per clinic | Specify | Pending |
| DCHART-04 | P1: View daily admissions per clinic | Specify | Pending |
| DCHART-05 | P1: View daily admissions per clinic | Specify | Pending |
| DCHART-06 | P1: View daily admissions per clinic | Specify | Pending |
| DCHART-07 | P1: View daily admissions per clinic | Specify | Pending |
| DCHART-08 | P1: View daily admissions per clinic | Specify | Pending |
| DCHART-09 | P1: View daily admissions per clinic | Specify | Pending |
| DCHART-10 | P1: View daily admissions per clinic | Specify | Pending |
| DCHART-11 | P1: View daily admissions per clinic | Specify | Pending |
| DCHART-12 | P1: View daily admissions per clinic | Specify | Pending |
| DCHART-13 | P1: View daily admissions per clinic | Specify | Pending |
| DCHART-14 | P1: View daily admissions per clinic | Specify | Pending |
| DCHART-15 | P1: View daily admissions per clinic | Specify | Pending |
| DCHART-16 | P1: View daily admissions per clinic | Specify | Pending |

**Coverage:** 16 total, tasks not yet defined.

## Differences from the source

Not applicable; no design capture was supplied.

## Sources

- User request and decisions in `context.md`.
- `frontend/src/components/Dashboard.tsx` at commit `28cde1e^` - original
  daily chart and fixed example data.
- `frontend/src/components/Dashboard.tsx` - current real summary and filters.
- `backend/server/api.ts` - existing authenticated admission summary.

## Success Criteria

- [ ] Daily charts show actual filtered admission counts and zero days.
- [ ] Existing summary and CSV continue to work independently of chart limits.
- [ ] Loading, empty, invalid-range and failure states are explicit.

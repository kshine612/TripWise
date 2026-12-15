# Test cases

| Area | Covered in |
|---|---|
| Fare, fuel, hotel, budget, scoring, distance, time windows, quality, expense split | `tests/unit.test.ts` |
| Knapsack DP vs exhaustive enumeration (60 random sets) | `tests/unit.test.ts` |
| Optimiser vs exhaustive enumeration of ordered combinations (small dataset, 3 budgets) | `tests/engines.test.ts` |
| Automatic, manual, group, what-if, surprise, replanning, multimodal and intercity | `tests/engines.test.ts` |
| REST endpoints end to end against PostgreSQL | `tests/api.test.ts` |

| Edge case | Expected |
|---|---|
| Budget too low / deadline impossible | No plan; reason given |
| No transport of the chosen type | Infeasible; suggests "any" |
| Activity closes before arrival | Schedule rejected |
| Premium exceeds budget | Never selected |
| Member cannot afford | Individual conflict shown |
| Disruption makes plan impossible | Fallback home with explanation |
| No matching activities | Other categories, with notice |

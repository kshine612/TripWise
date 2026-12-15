# Optimisation design

## Constraints
Hard: budget ceiling, return deadline, required accommodation, food type, wheelchair access, avoided categories, maximum intensity and distance, opening hours and showtimes. Everything else is soft.

## Scores
- Experience: `E = Σ wᵢsᵢ` with preference 30, quality 20, uniqueness 15, group 15, duration 10, convenience 10. Convenience falls with distance, crowding and bad weather outdoors.
- Combination: mean of item scores + 3 per extra item, capped at 100.
- Value: `E / C`, shown per ₹100.
- Upgrade: `(E_new − E_old) / (C_new − C_old)`. Worthwhile if points per ₹100 ≥ `1 + 4 × (1 − premium willingness)`.
- Objective: `Z = 0.55E + 0.2·f·V + 0.1D + 0.15R − 0.1F`, where `V = 0.6·(normalised score per rupee) + 0.4·(share of budget unspent)` and `f` depends on spending style and willingness to pay.
- Quality: `Q = 0.30E + 0.20B + 0.15T + 0.15X + 0.10D + 0.10R`.

## Pipeline
1. Filter by hard constraints. 2. Score. 3. Shortlist, then generate all combinations (beam search above 3 items). 4. Route: nearest neighbour + 2-opt, per transport option. 5. Simulate the timeline with meals, rest breaks, crowd waits and overnight stays. 6. Check budget and deadline. 7. Rank. 8. Explain.

- **Cheapest:** lowest total. **Best experience:** highest combination score. **Balanced:** highest Z on the Pareto front (cost, experience, travel time), different from the other two and no dearer than best experience.
- Cheapest may leave out meals, only when they are what breaks the budget or deadline, and says so.
- If fewer than three distinct feasible plans exist, fewer are returned.

## Group
Plans are scored per member; "fairest" maximises `min(S₁…Sₙ)`.

## Replanning
Finished stops and money spent are fixed. All subsets of the remaining stops, with up to one replacement, are re-timed; keeping planned stops is preferred. If none is feasible, the fastest way home is returned.

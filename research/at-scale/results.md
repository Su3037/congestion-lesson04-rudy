# RUDY vs a router: results

8 synthetic placements, 32 × 24 tiles, about 2400 nets each. Mean (min to max) over placements.

| estimator | Spearman ρ, all tiles | ρ, busiest half | top-10 % hotspot precision |
| --- | --- | --- | --- |
| P | 0.937 (0.925 to 0.948) | 0.855 (0.734 to 0.928) | 0.80 (0.66 to 0.92) |
| A | 0.926 (0.916 to 0.942) | 0.837 (0.711 to 0.907) | 0.77 (0.64 to 0.82) |
| A+RISA | 0.926 (0.917 to 0.942) | 0.838 (0.710 to 0.908) | 0.77 (0.65 to 0.82) |
| pinDensity | 0.775 (0.680 to 0.823) | 0.705 (0.525 to 0.778) | 0.69 (0.58 to 0.78) |

Ablation, model P against three versions of the router (mean over placements):

| router | ρ, busiest half | top-10 % hotspot precision |
| --- | --- | --- |
| no congestion, each connection takes its first L | 0.843 | 0.79 |
| negotiated, paths stay inside the box | 0.909 | 0.80 |
| negotiated, detours up to 3 tiles allowed | 0.855 | 0.80 |

Directional (A+RISA horizontal map vs routed horizontal usage): ρ = 0.853; vertical: ρ = 0.876.

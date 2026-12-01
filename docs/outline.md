# Outline

1. Terms: pin, net, bbox, HPWL, GCell, demand, capacity, ratio, overflow, hotspot.
2. Why total HPWL misses location (spread fixture, HPWL 34).
3. The grid and `demand[x][y]`.
4. One net: box, HPWL, endpoint-bin tile selection, equal share (A–B: 7/3 in three tiles).
5. Deposit and compare with capacity; overflow.
6. Boundary rule and degenerate cases (x = 3; coincident pins).
7. Accumulation, partial vs full; conservation Σ demand = Σ HPWL = 34.
8. Capacity 2 vs 1: demand unchanged; metrics change.
9. Cluster vs spread: max vs total disagree; why total overflow tracks wirelength here.
10. Model P vs model A: the max-overflow ranking flips.
11. Limits: not a router, directions and layers, RISA, units, validation against a router.
Five films follow this order at different depths: 科普 (15 cues, 3:10, music), 精讲 (9 cues, narrated), 进阶 (9 cues, reading), 算法 (12 cues, reading, the router walkthrough of part 03.8), 实验演示 (9 cues, narrated walkthrough). Slides: 15 pages. Challenges: 7. Concept quiz: 6 items. Python practice: 5 tasks.

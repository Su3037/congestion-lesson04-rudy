# Algorithm · From estimate to negotiated routing

Caption transcript of the silent film. Times match site/data/films/algo.clock.en.json.

## I · The RUDY estimate

### The algorithm: from the RUDY estimate to negotiated routing `g00` (00:00:00.000)

- RUDY guesses where it will be crowded before routing. How does a real router lay the wires?
- Step by step: estimate, split, pick paths, and negotiate round after round.

### A tiny example: 6 × 4 tiles, capacity 1 `g01` (00:00:15.444)

- 5 nets and 11 pins on 6 × 4 routing tiles (each pin drawn at the centre of its tile).
- The edge between two neighbouring tiles carries at most 1 wire: that is the capacity.

### RUDY: the estimate before routing `g02` (00:00:30.400)

- Before routing, RUDY estimates: each net's HPWL is shared equally over the tiles of its box (this lesson's model P, in tile units).
- The busiest are the 4 tiles (2, 1), (2, 2), (3, 1), (3, 2), 1.79 each.
- One pass, and not a single wire drawn.

## II · Connections and patterns

### Split into two-pin connections `g03` (00:00:52.489)

- The router first splits multi-pin nets into two-pin connections: N1's three pins become (0, 0)–(2, 2) and (2, 2)–(4, 2) by a Manhattan minimum spanning tree.
- 6 connections in all, each needing a path.

### A few shapes, priced edge by edge `g04` (00:01:09.000)

- Each connection chooses among a few patterns: two Ls, Zs inside the box, and Us that leave the box by up to 2 tiles.
- A tile edge costs (1 + history) × (1 + pf × the excess if used).
- Round 1, pf = 0.5: N41's 8 patterns cost L₁ 8.5, L₂ 8.5, Z x=1 8.5, Z x=2 10, Z x=3 8.5, Z x=4 8, Z y=1 9, U y=3 10.5; it takes Z x=4.

## III · Negotiation

### End of round 1 `g05` (00:01:37.311)

- Round 1: each of the 6 connections picks once, in order.
- Each sees only the wires already laid, so early ones take the good spots.
- 3 tile edges end over capacity (red), total overflow 3.
- Each of them gets history + 1, so it costs more next round.

### Round 2: rip up and reroute `g06` (00:01:58.756)

- Round 2, pf doubles to 1.
- N12's turn: rip up its old L₁ and compare again.
- The old path now costs 5 (edges with history, already taken); U y=3 costs 4, so it moves to U y=3.
- That is the negotiation: crowded edges keep getting dearer until some connection gives way.

### End of round 2 `g07` (00:02:22.867)

- End of round 2: rerouted N11 → L₂, N12 → U y=3, N51 → L₁.
- 2 tile edges still over capacity, overflow 2: next round.

### Round 3: rip up and reroute `g08` (00:02:34.489)

- Round 3, pf doubles to 2.
- N31's turn: rip up its old L₁ and compare again.
- The old path now costs 14 (edges with history, already taken); U y=3 costs 6, so it moves to U y=3.
- That is the negotiation: crowded edges keep getting dearer until some connection gives way.

### End of round 3 `g09` (00:02:58.711)

- End of round 3: rerouted N12 → L₁, N31 → U y=3. overflow 0, every connection fits: stop.

## IV · Side by side

### Estimate and routed result side by side `g10` (00:03:07.867)

- Left is RUDY's estimate, right is each tile's routed usage (every tile edge's usage split between its two tiles).
- The wires total 24 tiles, 2 more than the HPWL sum 22: that is the splitting and the detours.
- The busiest routed tile is (3, 2), usage 2, right inside the hotspot block RUDY marked; the other tiles of that block do not all end up as crowded.
- RUDY points at the crowded region before any routing, but which tile ends up busiest depends on how the router negotiates.

### Summary `g99` (00:03:44.867)

- RUDY takes one pass, cheap enough for every placement step; the router negotiated for 3 rounds, overflow 3 → 2 → 0, using 24 tiles of wire, more than the HPWL sum 22.
- Step through it again in part 03.8 of the lesson page.

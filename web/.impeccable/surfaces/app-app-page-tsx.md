---
version: 1
slug: "app-app-page-tsx"
primary_target: "app/app/page.tsx"
related_targets: ["app/page.tsx","app/app/pool/page.tsx"]
---

# Surface brief: QMS Pulse app (Operate), landing inherits the same world (Persuade)

Scope: /app (dashboard + buy cover + my tickets), /app/pool (liquidity), and the / landing that leads to them.
Audience: QMS Builder Program reviewers running a one-wallet demo on QMS testnet. Job: grasp it in a minute, then buy cover and claim a payout.
Constraints: English copy, no em dashes, standard web controls, prerequisites first (connect, network, approve), no fake data in the live views.

## Direction contract

THESIS: The chain's heartbeat read like a printed railway timetable: stalls are the only thing that bends the straight line, and every policy is a numbered ticket. Refuses the dark neon Web3 dashboard with glowing gradients and rounded cards.
OWN-WORLD: Buttermilk paper, warm black ink, one Fahrplan-yellow band for the top bar, 1px ink rules, delay red reserved only for stalls and failures, ink-filled buttons. Barlow for UI and Barlow Condensed for large numerals and headings, tabular figures, no mono costume. Raise (from the orienteering map): one reserved color owns the live state, so red means a stall and nothing else. Raise (from the jet-age ticket wallet): every policy is a numbered ticket whose state is stamped on it: VALID, PAID, EXPIRED. Raise (from the doujin catalog): dense, aligned cells over decoration.
STORY: Reviewer sees how long ago the last block arrived, reads the time-distance graph, notices the rare flat runs, buys a cover beside the graph, sees the ticket, and claims when a stall falls in its window.
FIRST VIEWPORT: Yellow top bar: wordmark, network status, tabs (Timetable, Pool), wallet. Left column: big condensed "last block N s ago" with a status word (On time, Late, Stalled), then the time-distance graph (x time, y block number; steep line = healthy, flat run = stall labelled +1:09), a window switch (1h, 6h, 26h), and the stall list as timetable rows. Right column: the cover desk with one timetable row per market (threshold, window, premium, payout, Buy), then My tickets below.
FORM: Swiss railway timetable (Fahrplan), position 5 of 7 on my grounded list. seed:8fb6546ca26152ec
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

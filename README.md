# royaleapi
Created via CodexPro Cloud Server

Deck Meta search combines the site's current Top 10 with a dated
[RoyaleTrack deck snapshot](https://royaletrack.com/en/decks), including
Lava Hound and Balloon variants. Search metrics reflect the snapshot date.

Autocomplete suggests up to three cards from the complete base-card roster,
including Tower Troops. Evolution and Hero forms are grouped by their base card.
To update card names, run `node scripts/refresh-card-catalog.cjs`, replace
`card-catalog.js` with its output, and bump its script version in `index.html`.

To refresh the search snapshot, run
`node scripts/refresh-deck-search.cjs`, update `deck-search-data.json` with
its output, and bump the snapshot URL version in `deck-search.js`.
Run `node --test` to verify.

## Prior-clan War review

The dashboard checks newcomers (`Mới vào`) who have no verified personal Fame in
WinterTime. An audit matches their own battle records to the previously observed
clan, and uses that clan's two consecutive completed WarStats River Race Log
records. Only two explicit, verified 0-Deck records before the transfer create a
priority warning. This does not change Fame averages, set `kick` automatically,
or infer zero participation from a missing participant.

The **Refresh prior-clan War audit** GitHub workflow runs every hour and
can be run manually. It tests the collector, preserves previously verified
prior-clan records before a newcomer's 30-battle log rolls over, checks
WarStats with ClanSnitch as fallback, then publishes only the public audit
JSON on the `war-audit-data` branch without changing the Pages deployment source.
To inspect the same data locally, run `node scripts/audit-prior-clan-war.cjs --previous prior-clan-war-data.json`.
An optional silent local Windows job (`scripts/local-prior-clan-sync.cjs` launched via `scripts/run-hidden.vbs`) can also run hourly: it never launches Chrome, only queries an already-running Chrome profile via the local CodexPro bridge when a newcomer's 30-battle log rolled over, verifies the former clan's official WarStats `riverRaceLog`, and publishes only when data changes.

The dashboard falls back to the bundled `prior-clan-war-data.json` when the
published audit cannot be read. A provider can also supply a newer
`priorClanWarAudit` in the clan payload. Missing or stale evidence and an offline
roster do not create a priority warning. The member's War detail lists the
evidence and source.

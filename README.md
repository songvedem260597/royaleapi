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

Run `node scripts/audit-prior-clan-war.cjs` to refresh the audit, then update
`prior-clan-war-data.json` with the output. This read-only collector uses the live
WinterTime roster and public WarStats pages. A provider can also send a
`priorClanWarAudit` object of the same shape in the clan payload. If the sources
are incomplete, cannot establish the previous clan, or the audit is stale, no
priority warning is shown. The member's War detail lists the evidence and source.

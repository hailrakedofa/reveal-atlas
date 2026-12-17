# Reveal Atlas

An **offline NFT metadata diff** for artists, collection maintainers, and QA teams checking a reveal or IPFS migration. Compare two JSON snapshots, find changed traits or media URIs by token ID, and export a change report. No servers, wallets, contract calls, uploads, or media fetches.

![Reveal Atlas demo: the metadata drift matrix shows ten changed Light traits and filters the ledger to their token IDs.](docs/reveal-atlas.webp)

## Try it in 30 seconds

1. Open [Reveal-Atlas.html](Reveal-Atlas.html), choose **Download raw file**, and open the saved file in a modern browser. The fictional Orbital Herbarium example is already loaded.
2. Select **Light → Change (10)** in the Drift matrix. Select **Iris 103** in the filtered ledger. Its Light value changed from **Lilac** to **Ultraviolet**; its image URI also changed.
3. Use **Export JSON** to save the whole change report, regardless of your current filters. If you plan to share it, review the file first: it can contain your token names, before/after values, and metadata warnings.

To check your collection, open **Load snapshots**, select a UTF‑8 JSON file for each side or paste the JSON, and choose **Compare snapshots**. Compare snapshots from the same collection; this tool cannot identify a collection on your behalf. Text and files stay in the open tab until it is closed. Nothing is persisted or sent automatically. A tiny pair of [before](docs/example-before.json) and [after](docs/example-after.json) files is also included for testing file import.

## Inputs

Use a token array, a `{"tokens":[…]}` wrapper, or an object keyed by ID. The array accepts a nested `metadata` object or flat fields beside `id` / `tokenId`.

```json
{
  "tokens": [
    {
      "id": "103",
      "metadata": {
        "name": "Iris 103",
        "image": "ipfs://example-cid/iris.png",
        "attributes": [{"trait_type": "Light", "value": "Lilac"}]
      }
    }
  ]
}
```

- Token IDs are unsigned uint256 integers in decimal or `0x`-prefixed hexadecimal. The parser keeps even unquoted integer IDs and decimal values exact. Quoted IDs are recommended for interchange with tools that use normal floating-point JSON parsing. Duplicated JSON keys, duplicate canonical IDs, and conflicting ID aliases are rejected rather than silently overwritten.
- Each snapshot supports up to 2,000 tokens and 4 MiB of UTF‑8 JSON. Input also has finite nesting, numeric-literal, and parser-node limits.
- Add/remove is relative to the supplied snapshots, not a claim about minting or burning. String values and URI paths are literal. Numbers compare by exact decimal value. Object order and named-trait order do not matter; other array order does.
- The matrix counts tokens per dimension and status. A single token can affect several dimensions. A trait's value, any extra attributes, and repeated entries are compared as an unordered group. An absent or empty attribute list has no named traits to compare. Malformed and repeated entries get contextual warnings.
- The signature uses token outcomes to draw its points and follows the current token filter. Above 96 tokens that decorative signature is sampled and labeled; the matrix, ledger counts, and report use all tokens.

### NFT metadata standards and limits

The optional [ERC‑721 metadata extension](https://eips.ethereum.org/EIPS/eip-721#specification) defines a token URI and describes `name`, `description`, and `image` in its example schema. [ERC‑1155](https://eips.ethereum.org/EIPS/eip-1155#metadata) has its own metadata schema and permits the `{id}` substitution as 64-character lowercase hex without `0x`. This app takes already collected snapshots; it does not fetch URI templates, apply their substitution, resolve IPFS, load media, or certify compliance. It treats `attributes` as a marketplace convention, not an ERC requirement. It cannot verify chain state, media bytes or IPFS availability.

## Build and verify

```sh
npm test                          # Node 20+; no dependencies for core tests
npm run build                     # deterministic, single-file HTML build
npm ci                            # browser QA dependencies only
npx playwright install chromium   # or set CHROMIUM_BIN to an existing compatible Chromium
npm run test:browser
```

Use `ATLAS_HTML=/path/to/downloaded/Reveal-Atlas.html npm run test:browser` to run the browser checks on a downloaded release. Browser QA exercises import, duplicate rejection, exact number/ID comparison, token matrix drills, exports, modal keyboard controls, emulated touch, narrow layouts, accessibility scans, and zero outbound requests. Chromium was tested; physical devices, Firefox and Safari were not.

**Share:** “Reveal Atlas catches NFT trait and URI drift before you publish a reveal. Open one HTML file, compare two JSON snapshots, and trace any change to its token, completely offline.”

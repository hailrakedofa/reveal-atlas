# Release verification

The local release build and the GitHub download are compared byte-for-byte before the release is reported. Expected results:

- 21 passing Node tests, including 2,500 generated exact decimal pairs and a full 2,000-token mixed-decimal/hex join.
- 141 Chromium assertions against the portable HTML: 26 layout checks from 320 to 1,920 pixels, seven automated accessibility scans with no findings, keyboard navigation, modal focus restoration, emulated touch, and input and export behavior.
- The sample has 18 changed, two added, two removed, and 12 unchanged tokens. Light → Change narrows it to 10; Iris 103 is one of them.
- The 256-bit maximum ID matches its hex representation across imports. Values differing only above the JavaScript safe-integer range stay distinct. An HTML-like token name renders as text; neither it nor an image URL initiates requests.
- Outbound HTTP requests and page errors: zero for the tested workflow. Physical hardware, Firefox, and Safari were not tested.

The SHA-256 of the 1.0 HTML can be obtained with `sha256sum Reveal-Atlas.html` or `Get-FileHash .\Reveal-Atlas.html`.

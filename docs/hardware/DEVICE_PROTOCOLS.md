# Device protocols

## Serial and TCP framing

- Input is split into lines on `\r\n`, `\n` or `\r`. Partial frames are buffered.
- Each line is matched against a number pattern: an optional sign, digits with an optional decimal part, an optional unit (`kg`, `mg`, `g`, `ct`, `lb`, `oz`), not followed by letters. The pattern is not anchored to line start, so status prefixes are accepted.
- Stability tokens: `ST` / `S` stable, `US` / `U` unstable. Overload tokens: `OL`, `+OL`, `-OL`.
- Units are converted to grams with exact decimals (1 kg = 1000 g, 1 ct = 0.2 g, 1 mg = 0.001 g).
- The on-demand profile sends `P\r\n` when a test or capture is requested.

Brand-specific profiles must be written and verified against the device's manual and real output. The generic profiles only cover the common ASCII pattern.

## Label programs

- **ZPL**: `^XA … ^XZ`, with `^PW` / `^LL` sized from the device label dimensions, text fields, a Code 128 barcode and a QR code.
- **TSPL**: `SIZE`, `GAP`, `CLS`, `TEXT`, `BARCODE`, `QRCODE`, `PRINT`.
- Text is limited to printable ASCII and `^ ~ \ "` are removed.
- The desktop printer refuses anything that is not a complete ZPL or TSPL program, and refuses payloads over 16 KB.

## Signed reading

The desktop app signs the canonical string:

```
v1|deviceId|grossG|unit|stable(1/0)|measuredAt|nonce|sha256(raw)
```

- The HMAC-SHA256 key is a 32-byte secret created when the desktop app starts and passed to the web server only through its environment.
- `raw` is the exact device line that produced the stable state.
- The server recomputes the string with the same function (`electron/hardware/signing.cjs` and `src/lib/hardware/signing.ts` must stay identical) and compares with a constant-time check.
- Readings older than 120 seconds are rejected as stale. Each nonce may be stored once.

# Third-party data and attribution notice

ValueGrid's MIT license applies to the project's original software code and documentation unless a file states otherwise. It does **not** grant rights to third-party datasets, classification standards, company names, exchange/security records, or source material. These materials are included for local identification and educational research; upstream terms and applicable law remain controlling. Verify the source's current terms before extracting, redistributing, or using any dataset commercially.

| Component | Recorded origin / snapshot | License and reuse status |
| --- | --- | --- |
| GICS classification snapshot | MSCI/S&P Global GICS methodology, February 2025; snapshot provenance recorded in `data/metadata-codex.json` | Proprietary classification standard. No redistribution license is granted by ValueGrid. Use subject to the owners' terms. |
| Shenwan industry names and mappings | 2021 Shenwan classification name skeleton; ValueGrid internal mapping codes and valuation associations | Name skeleton is source-derived; internal codes and valuation mappings are original project organization. No license to the underlying standard is granted. |
| A-share security universe | Snapshot dated 2026-08-01; manifest records local master workbook and its public Sina quote-list lineage in `data/a-share-universe-manifest-codex.json` | Source-derived directory. No blanket reuse or redistribution permission is asserted. |
| Hong Kong listed securities | HKEX equity directory/API snapshot dated 2026-08-11, listed in `data/global-company-universe-manifest-codex.json` | Source-derived directory; consult HKEX terms before reuse or redistribution. |
| US listed securities | Nasdaq Trader symbol directories and SEC company ticker/exchange file, snapshot dated 2026-08-11 | Source-derived directory; consult each source's terms and attribution requirements. SEC data remains subject to SEC access policies. |
| Valuation archetypes, diagnostic rules, playbooks, and models | Original ValueGrid educational materials; model examples are fictional placeholders | Covered by the project MIT license unless a component carries a separate notice. Not investment advice. |
| Industry and archetype card artwork | Generated SVG geometry in `src/app.js` | Original generated project artwork; no third-party photograph files are distributed. |

## Data quality and use limits

Company records are a directory and teaching aid, not current investment research. Automatic classifications are screening candidates and may be incomplete or wrong. The application does not bundle live prices, financial statements, consensus estimates, or exchange-certified data. Confirm facts against current issuer filings and official sources before relying on them. The recorded dates are historical snapshots and should not be interpreted as current coverage counts.

## Contact

For attribution corrections or rights questions, open a repository issue without attaching confidential or personal data. For potential security vulnerabilities, follow [SECURITY.md](SECURITY.md).

# Draft Implementation

The draft is generated into `data/i18n-en-codex.json` from all Chinese strings in the six canonical data files. A local Chinese-to-English translation model creates the initial wording. Forty archetype names and high-risk financial terms are supplied through a controlled glossary before automatic translation.

Runtime localization is implemented in `i18n.js`. It translates both initial markup and dynamically rendered content, persists the selected language locally, and performs no network request other than loading the bundled static language pack from the same local server.

# Security model

Imported notebooks contain data for trusted engines. Arbitrary notebook code, executable source media, scripts and provider credentials are rejected or excluded at serialization boundaries. Untrusted source text is never an instruction to a tool.

The companion binds loopback by default, checks Host/Origin, restricts website imports to public destinations, rejects unsafe archive paths and excessive expansion, limits request sizes and guards room capabilities. Native renderers use context isolation, sandboxing and a limited main-frame-only bridge.

Portable offline scores are self-reported. Signatures or possession of a room capability cannot prove honest play in a locally editable client. Do not use friendly rankings as certification evidence.

Keep originals and notebook/progress backups. Browser storage can be cleared by the browser or user. Native saved state uses an isolated application data directory; game exports carry no creator state or credentials.

Report vulnerabilities through the [central private report form](https://github.com/nimeshbuilds/.github/security/advisories/new) and name the affected repository (nimeshbuilds/asterloom). If the affected Nimesh Builds repository offers **Security → Report a vulnerability**, that private reporting channel may also be used.

Please do not open a public issue for a suspected credential leak, authorization bypass, or exploitable vulnerability. Do not include exploit details, credentials, or private cluster data in a public issue or discussion. Only investigate systems you own or have permission to test.

Include the affected commit or version, a sanitized reproduction, the potential impact, and any mitigation you have identified. Remove credentials, tokens, learner materials, and other private data before sending a report.

Security fixes target the current default branch. Older snapshots and published releases do not have a separate maintenance commitment. No fixed response or resolution time is promised.

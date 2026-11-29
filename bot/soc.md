# Asterloom SOC runbook

Asterloom turns a learner’s files, web sources and recordings into editable notebooks and portable games. A creator can use a provider to author a game. A recipient can play a prepared game offline. Identify which copy a report concerns: the creator’s studio, an exported game, or a development checkout. Each can have its own storage and version. Follow the [organization SOC playbook](https://github.com/nimeshbuilds/.github/blob/main/bot/soc.md) for case ownership and handoff. The [repository security policy](../SECURITY.md) directs reporters to contact the owner privately.

## What the team protects

| Boundary | Control and evidence to review |
| --- | --- |
| Imported documents, recordings and websites → notebook | Text and metadata are untrusted learner material. The local service handles format decoding, size limits, public-address checks and redirect validation. The web extractor should return inert text. Record the input format and error code with a synthetic sample. [Service](../server/index.mjs) · [Web extraction contract](../server/URL-IMPORT.md) |
| Game renderer → desktop host | The preload bridge exposes named operations for export, source saves, cache cleanup and Tor controls. Main-process handlers validate callers. Review both sides when a change adds an IPC capability, affects exports, or touches the filesystem. [Preload](../desktop/preload.cjs) · [Main process](../desktop/main.mjs) |
| Creator → AI provider or room audience | Selected source material can leave the device during AI authoring. A room invite and an individual player token grant different access. The optional onion relay is intended for multiplayer rooms only. Escalate evidence of unintended disclosure across those boundaries. [Service](../server/index.mjs) · [Provider tests](../server/provider-connections.test.mjs) |
| Creator profile → exported notebook or native game | An export can intentionally carry selected materials. Credentials, unrelated games and creator-only state must stay behind. Track exact output identity during cleanup. [Package handling](../src/lib/package.ts) · [Deletion contract](../desktop/DATA-DELETION.md) |

## Triage and containment

The intake bot records the build or commit, operating system, product mode, input category, UTC time and affected boundary. Ask whether game data was actually shared and whether export, AI authoring or a room was enabled. Keep learner documents, media, room invites, provider tokens and full browser traces out of public tickets. Use the least sensitive evidence available, such as an error code, sanitized screenshot or artifact checksum.

The desktop responder handles IPC, storage and export questions. The service responder handles parsing, provider calls and room authorization. Route a changed download digest or an unexpected native binary to the release maintainer. An origin rejection or a failed download check shows a control fired. Look for evidence that an operation succeeded or an affected artifact was distributed before assigning impact.

For a suspected distribution issue, ask the release maintainer to hold the specific build and record its digest and workflow run. For a suspected provider exposure, ask the affected account owner to disconnect and rotate the affected credential when appropriate. Preserve originals and backups. Game deletion changes local state and cannot recall copies already shared.

## Verify and close

Use Node 24, the committed lockfile and a disposable profile. After dependencies are available, run the relevant fixture checks from the repository root:

```sh
node --test server/web-extraction.test.mjs desktop/credential-store.test.mjs
npm run test:desktop
```

Use `npm run test:server` for service changes. Check the matching OS job for native fixes. CI may keep a Windows package for diagnostics even if its smoke test failed. Link the successful job and exact artifact digest before clearing a build. Record whether existing exported copies require replacement and who owns that follow-up. [Verification workflow](../.github/workflows/ci.yml) · [Native build and distribution](../desktop/README.md)

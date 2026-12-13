# BLOCKERS — things that could not be done as specified (with workaround)

None yet.

## B-P2N-01 (2026-12-12) `@nx/maven` inferred phase targets install into the default local repository — worked around, not fixed
- **What:** with `@nx/maven` 24.0.5 (experimental) every inferred phase target (`mvn-validate` … `mvn-test` … `mvn-package`) has `dependsOn: [{ target: "mvn-install", dependencies: true }]`. `npx nx run dev.ledger:ledger-app:mvn-test` ran 81 tasks and created `~/.m2/repository/dev/ledger/{ledger-api,ledger-contract,ledger-core}/0.1.0-SNAPSHOT`.
- **Tried:** forwarding `-- -Dmaven.repo.local=<scratch> -Dmaven.repo.local.tail=$HOME/.m2/repository` — ignored for the install steps (scratch repo stayed empty). Not tried: a `.mvn/maven.config` at the workspace root (would need `-Dmaven.repo.local` with a relative path and a full re-download of all dependencies; `${user.home}` is not interpolated in `maven.config` on Maven 3.9), overriding `mvn-install` through `targetDefaults`.
- **Workaround in the course:** L36 teaches the plugin by inspection only (`nx show project`), keeps `targetNamePrefix: "mvn-"` so no course command can select an inferred target by accident, and its check fails if `~/.m2/repository/dev/ledger` exists. The installed artefacts from the trial run were deleted.
- **Residual risk:** a learner who runs `nx mvn-test …` anyway pollutes `~/.m2`; the L36 check and lesson text tell them how to clean up.

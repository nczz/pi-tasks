# pi-tasks 0.3.2

`pi-tasks` 0.3.2 hardens compatibility across the supported Oh My Pi range, from 18.14.1 through 19.7.1.

## Compatibility fixes

- Replays task state and restores the task widget on OMP `session_switch`, including `/new` and explicit session changes.
- Reconciles active task tools against the target branch before publishing the refreshed state event.
- Awaits asynchronous `setActiveTools()` implementations while retaining compatibility with hosts that return synchronously.
- Publishes the versioned `pi-tasks:state` event with reason `session_switch` after the default UI refresh.

## Compatibility assessment

The OMP APIs used by `pi-tasks` remain available at both ends of the supported range. The material compatibility changes between 18.14.1 and 19.7.1 were conversation-scoped widgets and asynchronous tool-head updates; this release handles both explicitly. Pi hosts that do not emit `session_switch` continue to use the existing `session_start` and `session_tree` paths.

## Verification

- 114 unit tests, including branch replacement and delayed tool-activation regressions.
- 7 native extension tests against Pi SDK 1.10.0.
- Source and compiled import smoke checks.
- Package dry-run and clean tarball install/import.
- Focused real OMP 18.14.1 and 19.7.1 task creation/update checks.
- Real Pi 1.5.2 semantic diagnostics, task creation/update, same-session resume, `/tasks`, fork replay, and clean `/quit`.
- Real OMP 19.7.1 target-session and `/new` state restoration checks.

npm publication remains a manual maintainer action.

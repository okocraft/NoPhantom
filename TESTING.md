# Game Test Guidelines

## Scope

These tests provide the in-game coverage needed before releasing NoPhantom. A PASS means that the plugin's behavior works on the current Paper runtime:

- A holder of `nophantom.denyspawn` gets no natural (insomnia) phantom spawns; players without the node, operators without the node and players with an explicit `false` still do.
- A holder of `nophantom.denyspawn.multi` is protected too, and so is every player inside the holder's +-50 block box in the same world (also when the holder is a spectator); the plain `denyspawn` node of a neighbour protects nobody else.
- A phantom that targets a player near a `nophantom.denyspawn.multi` holder is removed; otherwise it is untouched.
- Permissions are evaluated live through LuckPerms; operators do not get the nodes by default.

The scenarios are automated in [`e2e/`](e2e), one scenario file per plan item (`OP-000`, `BT-001` to `BT-003`). They run on a real Paper server with bot players: build the plugin with `./gradlew build`, then run `paper-e2e run` in `e2e/` (the version of `paper-e2e` is pinned in `e2e/e2e.config.json`; see its [README](https://github.com/okocraft/public-ops/tree/main/paper-e2e)), or start the `E2E` workflow before a release.

The vanilla spawner needs a player who has not slept for 72000 ticks and tries every 60-119 s, and Paper lets phantoms attack only such players (`phantoms-only-attack-insomniacs`). The scenarios therefore write a Paper world config (`phantoms-spawn-attempt-min/max-seconds: 1`, `player-insomnia-start-ticks: 20`, `phantoms-do-not-spawn-on-creative-players: true`) before the server starts. The default timing of the spawner is not verified. The event log of the helper plugin (`e2elisten`) does not name the player, so every spawn-event phase has exactly one survival subject and needs events from at least two distinct spawn attempts (Paper fires one event per phantom, and one attempt can fire up to four); creative and spectator bots (which never get spawn attempts) are used as holders.

## Core Behaviors

### CB-001: `nophantom.denyspawn` cancels natural phantom spawns

Description:
The `PhantomPreSpawnEvent` of a player who has `nophantom.denyspawn` is cancelled, so no phantom appears for them.

Importance:
This is the plugin's primary documented behavior.

Related code:
- `src/main/java/net/okocraft/nophantom/Main.java`

### CB-002: `nophantom.denyspawn.multi` protects the holder and nearby players

Description:
The `PhantomPreSpawnEvent` is also cancelled when a player with `nophantom.denyspawn.multi` is within the +-50 block box (`World#getNearbyPlayers`) of the spawning player in the same world. This includes the holder, and a holder in spectator mode.

Importance:
Servers use it to keep a group of players phantom free.

Related code:
- `src/main/java/net/okocraft/nophantom/Main.java`

### CB-003: Phantoms that target players near a multi holder are removed

Description:
When a phantom targets a player and a `nophantom.denyspawn.multi` holder is near that player, the phantom is removed.

Importance:
Without it, phantoms that exist already (for example spawned for a player outside the protected box) still attack protected players.

Related code:
- `src/main/java/net/okocraft/nophantom/Main.java`

### CB-004: Unprotected players are untouched

Description:
Without either node, with only a neighbour's plain `nophantom.denyspawn`, with a multi holder out of range or in another world, or after the node is revoked, phantoms spawn and keep targeting normally. Operators do not get the nodes (default false).

Importance:
Wrongly denying phantoms or removing them violates the permission contract.

Related code:
- `src/main/java/net/okocraft/nophantom/Main.java`
- `src/main/resources/plugin.yml`

### CB-005: Plugin loads

Description:
The plugin enables on Paper with its permission declarations.

Importance:
Nothing else works otherwise.

Related code:
- `src/main/resources/plugin.yml`

## Platform Dependency Points

### DP-001: `PhantomPreSpawnEvent`

Platform:
Paper

Usage:
The spawn handler listens to the event and cancels it when the spawning player is protected.

Affected behaviors:
- CB-001
- CB-002
- CB-004

Regression risks:
- The event is renamed, no longer fired, or no longer carries the player as the spawning entity.

Relevant APIs / concepts:
- `PhantomPreSpawnEvent#getSpawningEntity()`

Related code:
- `src/main/java/net/okocraft/nophantom/Main.java`

### DP-002: Vanilla phantom spawner and Paper spawner configuration

Platform:
Minecraft | Paper

Usage:
The spawner decides when the event fires (night, sky, insomnia, timers). The scenarios shorten the timers and the insomnia threshold through the Paper world config.

Affected behaviors:
- CB-001
- CB-002

Regression risks:
- Spawner conditions or Paper config keys change, so the event no longer fires in the scenarios (the checks then fail on "several spawn events were logged" instead of passing).

Related code:
- `e2e/support.ts`

### DP-003: Phantom target event and entity removal

Platform:
Paper | Bukkit API

Usage:
`EntityTargetLivingEntityEvent` for a phantom targeting a player; the handler removes the phantom inside the event.

Affected behaviors:
- CB-003
- CB-004

Regression risks:
- The target event is not fired for phantoms or `remove()` inside the event no longer removes the entity.

Related code:
- `src/main/java/net/okocraft/nophantom/Main.java`

### DP-004: Nearby player lookup and permissions

Platform:
Bukkit API | LuckPerms

Usage:
`World#getNearbyPlayers(Location, 50, Predicate)` (a +-50 box, same world, any game mode) with `Player#hasPermission` evaluated through the installed permission plugin at event time.

Affected behaviors:
- CB-001
- CB-002
- CB-003
- CB-004

Regression risks:
- The lookup shape, world scoping or game mode filtering changes; the permission is cached or defaults change.

Related code:
- `src/main/java/net/okocraft/nophantom/Main.java`

### DP-005: Folia region threading

Platform:
Folia

Usage:
The plugin declares `folia-supported: true`. The proximity lookup may cross region borders. This cannot be tested on Paper and is not automated.

Affected behaviors:
- CB-002
- CB-003

Regression risks:
- A holder just across a region border is not seen, or a thread-check failure.

Related code:
- `src/main/java/net/okocraft/nophantom/Main.java`

### DP-006: Plugin metadata and permission defaults

Platform:
Paper

Usage:
Legacy `plugin.yml` with two permission nodes whose default is false.

Affected behaviors:
- CB-004
- CB-005

Related code:
- `src/main/resources/plugin.yml`

## Baseline Smoke Tests

### OP-000: NoPhantom enables

Purpose:
Verify that the plugin enables on the current Paper runtime.

Pass criteria:
- The server log shows NoPhantom enabled once.
- No error is logged while the plugin enables (the implicit `server-errors` check covers the log from the start of the server; Paper logs a failing `onEnable` as an `ERROR` line).

Covers:
- CB-005

### BT-001: `nophantom.denyspawn`

Purpose:
Verify that the node cancels natural spawns for its holder, that the permission is read live, and that nothing else denies spawns (explicit false, operator).

Setup:
1. Log in Alice (survival, resistance) in the night, hard flat world with the Paper world config above; listen to `PhantomPreSpawnEvent`.

Operation:
1. Without nodes, collect spawn events (control).
2. Grant `nophantom.denyspawn` through LuckPerms and collect events; watch for phantoms.
3. Unset the node and collect events.
4. Set the node to false explicitly and collect events.
5. Make Alice an operator without the node and collect events.

Pass criteria:
- Step 1: at least 3 events, none cancelled, and a phantom exists.
- Step 2: at least 3 events, all cancelled, and no phantom exists after a window of four spawn attempts.
- Steps 3 to 5: at least 3 events each, none cancelled.
- No NoPhantom-related exception appears in the server log.

Covers:
- CB-001
- CB-004
- DP-001
- DP-004
- DP-006

Typical duration:
About 2 minutes

### BT-002: `nophantom.denyspawn.multi` proximity

Purpose:
Verify the protection of the holder and of players in range, and that range, world, node and the plain node limit it.

Setup:
1. Log in Alice (survival, no nodes) and Mike (holder of `nophantom.denyspawn.multi`, creative so that he gets no spawn attempts of his own).

Operation (Mike moves, Alice stays at the origin):
1. Mike 80 blocks away on x (control).
2. Mike 30 blocks away.
3. Mike 45 blocks away on both x and z (about 64 blocks).
4. Alice on a stone platform at y=40 (the Nether only has blocks from y=0): Mike creative 30 blocks away in the same world (control), then Mike in the Nether at the same x/z, 20 blocks higher.
5. Mike as spectator 30 blocks away.
6. Mike creative 30 blocks away with `multi` revoked.
7. Mike with only `nophantom.denyspawn`, 30 blocks away.
8. Alice creative, Mike (multi) survival alone.

Pass criteria:
- Steps 1, 4, 6, 7: at least 3 events from two attempts, none cancelled, and a phantom exists.
- Steps 2, 3, 5, 8: at least 3 events, all cancelled; after steps 2 and 8 no phantom exists after a window of four spawn attempts.
- Steps 3 and 5 pin the current implementation (+-50 box, no game mode filter) and step 7 pins that only the multi node protects neighbours; they are not README claims (see held case H-1).
- Step 4: the same-world holder cancels every event, the Nether holder (same x/z, inside the box vertically) cancels none and a phantom spawns.
- No NoPhantom-related exception appears in the server log.

Covers:
- CB-002
- CB-004
- DP-004

Typical duration:
About 4 minutes

### BT-003: Phantoms that target players near a multi holder

Purpose:
Verify that a targeting phantom is removed only when a multi holder is near the target.

Setup:
1. Natural mob and phantom spawning off, `phantoms-only-attack-insomniacs: false`, night, hard. Alice (survival, resistance) and Mike (`multi`, creative); every mob is killed before each step and one phantom is summoned beside the target.

Operation:
1. Mike 80 blocks away: summon a phantom beside Alice (control).
2. Mike 30 blocks away.
3. Mike (survival, multi) is the target; Alice is creative.
4. Mike holds only `nophantom.denyspawn`, 30 blocks away.
5. Alice holds only `nophantom.denyspawn`, Mike unset.

Pass criteria:
- Every step logs a target event.
- Steps 1, 4, 5: the phantom exists after the event and five seconds later.
- Steps 2, 3: the phantom is gone right after the target event.
- No NoPhantom-related exception appears in the server log.

Covers:
- CB-003
- CB-004
- DP-003
- DP-004

Typical duration:
About 2 minutes

## Conditional Test Areas

### CT-001: Phantom spawner / event changes

Trigger:
A Minecraft or Paper update changes `PhantomSpawner`, `PhantomPreSpawnEvent` or the Paper `phantoms-*` world config keys.

Related dependency points:
- DP-001
- DP-002

Recommended verification:
Run BT-001 and BT-002; a failing "several spawn events were logged" shows the event stopped firing under the test config. Check the default spawner timing by hand.

### CT-002: Targeting and entity removal

Trigger:
A Paper update changes phantom target goals or event semantics.

Related dependency points:
- DP-003

Recommended verification:
Run BT-003.

### CT-003: Folia

Trigger:
A release that targets Folia.

Related dependency points:
- DP-005

Recommended verification:
Manual: protect two players on either side of a region border with a multi holder.

## Held cases (suspected bugs)

### H-1: README says "within 50 blocks", the code checks a +-50 box

`Main.java:36-40` calls `World#getNearbyPlayers(location, 50, ...)`, an axis-aligned box of +-50 on every axis (about 86.6 blocks on the diagonal and 50 vertically). The README (`nophantom.denyspawn.multi`) says phantoms cannot spawn or target within 50 blocks. A holder 45 blocks away on both x and z (about 64 blocks) protects (BT-002 step 3). Expected if a sphere was intended: not protected. Not asserted as correct; BT-002 step 3 only records the current implementation.

## Test Design Notes

- The plugin has no config file, commands or persistent data; the scenarios write a Paper world config (see Scope).
- The event log of `e2elisten` does not name the player: keep one survival subject per phase.
- Not automated: Folia (DP-005), distances exactly at 50, phantoms from eggs or `/summon` (by design not prevented), real insomnia build-up.
- A suspicion that a multi holder arriving after a phantom has locked on does not remove it was checked once by hand: the phantom was removed within ten seconds (the target goal selects the target again), so it is not held.

## Maintenance Rules

Update this file when:

- A Core Behavior is added, removed, or changed.
- The plugin's dependency on Minecraft or Paper changes.
- A new regression is found.
- A baseline test proves unstable or redundant.

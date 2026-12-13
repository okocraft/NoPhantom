import type { E2eEnv } from "@okocraft/paper-e2e";

/**
 * Paper world config written before the server starts. Vanilla spawns a phantom attempt only every 60-119 s for
 * players who have not slept for 72000 ticks; here an attempt happens every second for a player who has been
 * online for 20 ticks, so a scenario can observe `PhantomPreSpawnEvent` within seconds.
 */
export function worldConfig(onlyInsomniacs: boolean): string {
    return [
        "_version: 31",
        "entities:",
        "  behavior:",
        "    phantoms-spawn-attempt-min-seconds: 1",
        "    phantoms-spawn-attempt-max-seconds: 1",
        "    player-insomnia-start-ticks: 20",
        `    phantoms-only-attack-insomniacs: ${onlyInsomniacs}`,
        // Creative players get no spawn attempts, so a creative holder adds no events of its own: pinned here instead of relying on the default.
        "    phantoms-do-not-spawn-on-creative-players: true",
        "",
    ].join("\n");
}

export const WORLD_CONFIG_PATH = "config/paper-world-defaults.yml";

/** Phantoms spawn at night on a hard difficulty; the time never advances so it stays night. */
export const NIGHT_SETUP = [
    "minecraft:difficulty hard",
    "minecraft:time set midnight",
    "minecraft:gamerule advance_time false",
];

export const SPAWN_EVENT = "com.destroystokyo.paper.event.entity.PhantomPreSpawnEvent";
export const TARGET_EVENT = "org.bukkit.event.entity.EntityTargetLivingEntityEvent";

/** Spawn attempts come every second (see {@link worldConfig}); a change must have applied for more than two attempts before we count. */
const SETTLE_MS = 3_000;
/** Events needed per phase to call the observed state stable. */
const EVENTS_PER_PHASE = 3;
/** Distinct spawn attempts needed per phase: one attempt can fire up to four events, so events alone do not show a stable state. */
const ATTEMPTS_PER_PHASE = 2;
/** Upper bound for collecting {@link EVENTS_PER_PHASE} events: each attempt rolls a difficulty chance, so there are gaps. */
const EVENTS_TIMEOUT_MS = 40_000;
/** A "no phantom appears" window: four spawn attempts at one per second. */
export const NO_SPAWN_WINDOW_MS = 4_000;
/** The phantom target scan runs about every 3 s; a "phantom stays" window covers more than one scan after the target event. */
export const STAY_WINDOW_MS = 5_000;
/** Upper bound for the first target event of a summoned phantom. */
const TARGET_TIMEOUT_MS = 20_000;

/** Upper bound for the console to answer the forceload command. */
const FORCELOAD_TIMEOUT_MS = 3_000;

/** Positions in the flat test world (the surface is at y=-60), on forceloaded chunks. */
export const ORIGIN = { x: 0, y: -60, z: 0 } as const;

/**
 * `attempts` counts distinct seconds of the log: Paper fires one event per phantom, and one spawn attempt can fire several.
 * The calls come from `env.events`; only the log timestamp, which a call does not carry, is read from the raw lines.
 */
type Events = { total: number; cancelled: number; attempts: number };

function tally(env: E2eEnv, mark: number): Events {
    const calls = env.events(mark, "PhantomPreSpawnEvent");
    const seconds = env.server
        .since(mark)
        .filter((l) => l.includes("E2E EVENT name=PhantomPreSpawnEvent"))
        .map((l) => l.match(/^\[(\d\d:\d\d:\d\d)/)?.[1] ?? l);
    return {
        total: calls.length,
        cancelled: calls.filter((c) => c.cancelled === true).length,
        attempts: new Set(seconds).size,
    };
}

/** Number of phantoms in any world, from the vanilla command's own answer. */
export async function phantoms(env: E2eEnv): Promise<number> {
    return await env.matches("minecraft:execute if entity @e[type=minecraft:phantom]");
}

/**
 * Moves `name` to a game mode and a position (the overworld unless `world` is given). A creative or spectator
 * player gets no spawn attempts of its own, so such a mover adds no events.
 */
export async function place(
    env: E2eEnv,
    name: string,
    mode: string,
    x: number,
    at: { y?: number; z?: number; world?: string } = {},
): Promise<void> {
    env.server.command(`minecraft:gamemode ${mode} ${name}`);
    await env.teleport(
        name,
        x,
        at.y ?? ORIGIN.y,
        at.z ?? ORIGIN.z,
        at.world ? { world: at.world } : {},
    );
}

/**
 * Starts a spawn-event phase: removes leftover phantoms, lets the previous change settle (events of the old
 * state are dropped), then collects events until there are {@link EVENTS_PER_PHASE} of them.
 */
export async function eventPhase(
    env: E2eEnv,
    t: { pause(ms: number, reason: string): Promise<void> },
): Promise<{ mark: number; events: Events }> {
    env.server.command("minecraft:kill @e[type=minecraft:phantom]");
    await t.pause(
        SETTLE_MS,
        "the permission, game mode or position change must apply for more than two spawn attempts",
    );
    const mark = env.server.mark();
    await env.waitUntil(() => {
        const e = tally(env, mark);
        return e.total >= EVENTS_PER_PHASE && e.attempts >= ATTEMPTS_PER_PHASE;
    }, EVENTS_TIMEOUT_MS);
    return { mark, events: tally(env, mark) };
}

/** Survival bots must survive the phantoms and mobs of a hard night. */
export function protect(env: E2eEnv, ...names: string[]): void {
    for (const n of names)
        env.server.command(`minecraft:effect give ${n} minecraft:resistance infinite 4 true`);
}

export async function prepareWorld(env: E2eEnv): Promise<void> {
    // env.forceload throws for an area of several chunks: it waits for "Marked chunk(s) ", but the server answers "Marked 169 chunks ".
    await env.server.runUntil(
        "minecraft:forceload add -64 -64 128 128",
        /Marked \d+ chunks/,
        FORCELOAD_TIMEOUT_MS,
    );
}

/** A phantom is summoned this far above and aside the target player: inside the phantom's target scan box (+-16 horizontally) with a clear line of sight. */
const PHANTOM_OFFSET = "~8 ~6 ~";

/**
 * Removes every mob, summons one phantom beside `player` and waits for the target event of the vanilla target
 * goal (it scans about every 3 s). Returns how many target events the server logged and the phantoms left right after.
 */
export async function targetPhase(
    env: E2eEnv,
    t: { pause(ms: number, reason: string): Promise<void> },
    player: string,
): Promise<{ targetEvents: number; phantomsAfter: number }> {
    env.server.command("minecraft:kill @e[type=!minecraft:player]");
    await t.pause(
        SETTLE_MS,
        "the permission, game mode or position change must apply before the phantom is summoned",
    );
    const mark = env.server.mark();
    env.server.command(
        `minecraft:execute at ${player} run minecraft:summon minecraft:phantom ${PHANTOM_OFFSET}`,
    );
    await env.waitUntil(
        () => env.events(mark, "EntityTargetLivingEntityEvent").length >= 1,
        TARGET_TIMEOUT_MS,
    );
    return {
        targetEvents: env.events(mark, "EntityTargetLivingEntityEvent").length,
        phantomsAfter: await phantoms(env),
    };
}

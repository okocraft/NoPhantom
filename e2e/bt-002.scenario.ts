import { scenario } from "@okocraft/paper-e2e";
import {
    NIGHT_SETUP,
    NO_SPAWN_WINDOW_MS,
    ORIGIN,
    SPAWN_EVENT,
    WORLD_CONFIG_PATH,
    eventPhase,
    phantoms,
    prepareWorld,
    protect,
    worldConfig,
} from "./support.ts";

const MULTI = "nophantom.denyspawn.multi";
const SINGLE = "nophantom.denyspawn";
/** Well outside the +-50 box of the plugin's proximity check. */
const FAR = 80;
/** Well inside it. */
const NEAR = 30;
/** 45 blocks on both axes is about 64 blocks away, outside a 50 block sphere but inside the +-50 box. */
const DIAGONAL = 45;
/** Alice's platform for the other-world phase: 100 blocks above the flat surface, within 50 blocks of the Nether's y range. */
const PLATFORM_Y = 40;
/** Far enough along z that the platform does not cover the open sky above the ground phases. */
const PLATFORM_Z = 100;

export default scenario({
    id: "BT-002",
    title: "nophantom.denyspawn.multi protects the holder and the players near them",
    bots: ["Alice", "Mike"],
    files: { [WORLD_CONFIG_PATH]: worldConfig(true) },
    setupCommands: NIGHT_SETUP,
    async run(env, t) {
        prepareWorld(env);
        await env.teleport("Alice", ORIGIN.x, ORIGIN.y, ORIGIN.z);
        protect(env, "Alice", "Mike");
        await env.helper(`e2elisten ${SPAWN_EVENT}`);
        // A creative or spectator player gets no spawn attempts of its own but still counts as a holder, so every event line belongs to Alice.
        const mike = async (
            x: number,
            z: number,
            mode: string,
            world?: string,
            y: number = ORIGIN.y,
        ) => {
            env.server.command(`gamemode ${mode} Mike`);
            await env.teleport("Mike", x, y, z, world ? { world } : {});
        };
        const observe = async () => {
            const { events } = await eventPhase(env, t);
            return { events, spawned: await phantoms(env) };
        };

        await env.permission("Mike", MULTI, "true");

        await t.step("Mike holds multi but is 80 blocks away on x", async () => {
            await mike(ORIGIN.x + FAR, ORIGIN.z, "creative");
            const { events, spawned } = await observe();
            t.check({
                key: "far",
                title: "A holder 80 blocks away does not protect Alice (control)",
                observed: { events, phantoms: spawned },
                expect: {
                    "several spawn events were logged": events.total >= 3,
                    "from at least two spawn attempts": events.attempts >= 2,
                    "none was cancelled": events.cancelled === 0,
                    "a phantom spawned": spawned >= 1,
                },
            });
        });
        await t.step("Mike is 30 blocks away", async () => {
            await mike(ORIGIN.x + NEAR, ORIGIN.z, "creative");
            const { events, spawned } = await observe();
            t.check({
                key: "near",
                title: "A holder 30 blocks away cancels every spawn event for Alice",
                observed: { events, phantoms: spawned },
                expect: {
                    "several spawn events were logged": events.total >= 3,
                    "from at least two spawn attempts": events.attempts >= 2,
                    "every one was cancelled": events.cancelled === events.total,
                },
            });
            await t.checkAbsent({
                key: "near-no-phantom",
                title: "No phantom appears near Alice while she is protected",
                control: "far",
                window: { ms: NO_SPAWN_WINDOW_MS, reason: "four spawn attempts at one per second" },
                observe: async () => ({ phantoms: await phantoms(env) }),
                expect: (o) => ({ "there are no phantoms": o.phantoms === 0 }),
            });
        });
        await t.step("Mike is 45 blocks away on both x and z", async () => {
            await mike(ORIGIN.x + DIAGONAL, ORIGIN.z + DIAGONAL, "creative");
            // Regression pin of the current implementation (a +-50 box), not a README claim: see TESTING.md, held case H-1.
            const { events, spawned } = await observe();
            t.check({
                key: "diagonal",
                title: "A holder 45 blocks away on both axes (about 64 blocks) still cancels Alice's spawns",
                observed: { events, phantoms: spawned },
                expect: {
                    "several spawn events were logged": events.total >= 3,
                    "from at least two spawn attempts": events.attempts >= 2,
                    "every one was cancelled": events.cancelled === events.total,
                },
            });
        });
        await t.step("Alice and Mike stand on a platform 100 blocks above the ground", async () => {
            // The Nether only has blocks from y=0 up, so the world check needs Alice within 50 blocks of that range.
            await env.fill(
                [-2, PLATFORM_Y - 1, PLATFORM_Z - 2],
                [NEAR + 2, PLATFORM_Y - 1, PLATFORM_Z + 2],
                "minecraft:stone",
            );
            await env.teleport("Alice", ORIGIN.x, PLATFORM_Y, PLATFORM_Z);
            await mike(ORIGIN.x + NEAR, PLATFORM_Z, "creative", undefined, PLATFORM_Y);
            const { events, spawned } = await observe();
            t.check({
                key: "platform-same-world",
                title: "On the platform a holder 30 blocks away in the same world cancels every spawn event for Alice",
                observed: { events, phantoms: spawned },
                expect: {
                    "several spawn events were logged": events.total >= 3,
                    "from at least two spawn attempts": events.attempts >= 2,
                    "every one was cancelled": events.cancelled === events.total,
                },
            });
        });
        await t.step("Mike is in the Nether at the same x/z, 20 blocks higher", async () => {
            await mike(
                ORIGIN.x + NEAR,
                PLATFORM_Z,
                "creative",
                "minecraft:the_nether",
                PLATFORM_Y + 20,
            );
            const { events, spawned } = await observe();
            t.check({
                key: "other-world",
                title: "A holder in another world, well inside the box, does not protect Alice",
                observed: { events, phantoms: spawned },
                expect: {
                    "several spawn events were logged": events.total >= 3,
                    "from at least two spawn attempts": events.attempts >= 2,
                    "none was cancelled": events.cancelled === 0,
                    "a phantom spawned": spawned >= 1,
                },
            });
            await env.teleport("Alice", ORIGIN.x, ORIGIN.y, ORIGIN.z);
        });
        await t.step("Mike is a spectator 30 blocks away", async () => {
            await mike(ORIGIN.x + NEAR, ORIGIN.z, "spectator");
            // Current behavior of the proximity check (no game mode filter), not stated by the README.
            const { events, spawned } = await observe();
            t.check({
                key: "spectator",
                title: "A spectator holder 30 blocks away cancels Alice's spawns",
                observed: { events, phantoms: spawned },
                expect: {
                    "several spawn events were logged": events.total >= 3,
                    "from at least two spawn attempts": events.attempts >= 2,
                    "every one was cancelled": events.cancelled === events.total,
                },
            });
        });
        await t.step("Mike is 30 blocks away without the multi node", async () => {
            await mike(ORIGIN.x + NEAR, ORIGIN.z, "creative");
            await env.permission("Mike", MULTI, "unset");
            const { events, spawned } = await observe();
            t.check({
                key: "revoked",
                title: "After the multi node is revoked a neighbour no longer protects Alice",
                observed: { events, phantoms: spawned },
                expect: {
                    "several spawn events were logged": events.total >= 3,
                    "from at least two spawn attempts": events.attempts >= 2,
                    "none was cancelled": events.cancelled === 0,
                    "a phantom spawned": spawned >= 1,
                },
            });
        });
        await t.step("Mike holds only nophantom.denyspawn, 30 blocks away", async () => {
            // Current behavior: only the multi node protects neighbours (the README says "around" the holder for the plain node).
            await env.permission("Mike", SINGLE, "true");
            const { events, spawned } = await observe();
            t.check({
                key: "single-node",
                title: "The plain denyspawn node of a neighbour does not protect Alice",
                observed: { events, phantoms: spawned },
                expect: {
                    "several spawn events were logged": events.total >= 3,
                    "from at least two spawn attempts": events.attempts >= 2,
                    "none was cancelled": events.cancelled === 0,
                    "a phantom spawned": spawned >= 1,
                },
            });
            await env.permission("Mike", SINGLE, "unset");
        });
        await t.step("Mike holds multi and is the only survival player", async () => {
            await env.permission("Mike", MULTI, "true");
            env.server.command("gamemode creative Alice");
            await mike(ORIGIN.x + FAR, ORIGIN.z, "survival");
            const { events, spawned } = await observe();
            t.check({
                key: "self",
                title: "A multi holder is protected himself: every spawn event for Mike is cancelled",
                observed: { events, phantoms: spawned },
                expect: {
                    "several spawn events were logged": events.total >= 3,
                    "from at least two spawn attempts": events.attempts >= 2,
                    "every one was cancelled": events.cancelled === events.total,
                },
            });
            await t.checkAbsent({
                key: "self-no-phantom",
                title: "No phantom appears near Mike while he is protected",
                control: "far",
                window: { ms: NO_SPAWN_WINDOW_MS, reason: "four spawn attempts at one per second" },
                observe: async () => ({ phantoms: await phantoms(env) }),
                expect: (o) => ({ "there are no phantoms": o.phantoms === 0 }),
            });
        });
    },
});

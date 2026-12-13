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

const NODE = "nophantom.denyspawn";

export default scenario({
    id: "BT-001",
    title: "nophantom.denyspawn cancels natural phantom spawns for its holder only",
    bots: ["Alice"],
    files: { [WORLD_CONFIG_PATH]: worldConfig(true) },
    setupCommands: NIGHT_SETUP,
    async run(env, t) {
        await prepareWorld(env);
        await env.teleport("Alice", ORIGIN.x, ORIGIN.y, ORIGIN.z);
        protect(env, "Alice");
        await env.listen(SPAWN_EVENT);

        await t.step("Alice has no node (control)", async () => {
            const { events } = await eventPhase(env, t);
            const spawned = await phantoms(env);
            t.check({
                key: "baseline",
                title: "Without the node the spawner works for Alice: events are not cancelled and phantoms appear",
                observed: { events, phantoms: spawned },
                expect: {
                    "several spawn events were logged": events.total >= 3,
                    "from at least two spawn attempts": events.attempts >= 2,
                    "none was cancelled": events.cancelled === 0,
                    "a phantom spawned": spawned >= 1,
                },
            });
        });

        await t.step("Alice is granted nophantom.denyspawn", async () => {
            await env.permission("Alice", NODE, "true");
            const { events } = await eventPhase(env, t);
            t.check({
                key: "denied",
                title: "With the node every spawn event for Alice is cancelled",
                observed: { events },
                expect: {
                    "several spawn events were logged": events.total >= 3,
                    "from at least two spawn attempts": events.attempts >= 2,
                    "every one was cancelled": events.cancelled === events.total,
                },
            });
            await t.checkAbsent({
                key: "no-phantom",
                title: "With the node no phantom appears near Alice",
                control: "baseline",
                window: { ms: NO_SPAWN_WINDOW_MS, reason: "four spawn attempts at one per second" },
                observe: async () => ({ phantoms: await phantoms(env) }),
                expect: (o) => ({ "there are no phantoms": o.phantoms === 0 }),
            });
        });

        await t.step("the node is removed again", async () => {
            await env.permission("Alice", NODE, "unset");
            const { events } = await eventPhase(env, t);
            t.check({
                key: "unset",
                title: "After the node is removed the spawn events are not cancelled again",
                observed: { events },
                expect: {
                    "several spawn events were logged": events.total >= 3,
                    "from at least two spawn attempts": events.attempts >= 2,
                    "none was cancelled": events.cancelled === 0,
                },
            });
        });

        await t.step("the node is set to false explicitly", async () => {
            await env.permission("Alice", NODE, "false");
            const { events } = await eventPhase(env, t);
            t.check({
                key: "explicit-false",
                title: "An explicit false does not deny spawns",
                observed: { events },
                expect: {
                    "several spawn events were logged": events.total >= 3,
                    "from at least two spawn attempts": events.attempts >= 2,
                    "none was cancelled": events.cancelled === 0,
                },
            });
            await env.permission("Alice", NODE, "unset");
        });

        await t.step("Alice is an operator without the node", async () => {
            // Operator status is the condition under test (the node defaults to false), not a way to grant the permission.
            env.server.command("minecraft:op Alice");
            const { events } = await eventPhase(env, t);
            t.check({
                key: "op",
                title: "Being an operator does not deny spawns: the node defaults to false",
                observed: { events },
                expect: {
                    "several spawn events were logged": events.total >= 3,
                    "from at least two spawn attempts": events.attempts >= 2,
                    "none was cancelled": events.cancelled === 0,
                },
            });
        });
    },
});

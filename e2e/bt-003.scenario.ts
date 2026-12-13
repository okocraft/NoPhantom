import { scenario } from "@okocraft/paper-e2e";
import {
    NIGHT_SETUP,
    ORIGIN,
    STAY_WINDOW_MS,
    TARGET_EVENT,
    WORLD_CONFIG_PATH,
    phantoms,
    prepareWorld,
    protect,
    targetPhase,
    worldConfig,
} from "./support.ts";

const MULTI = "nophantom.denyspawn.multi";
const SINGLE = "nophantom.denyspawn";
const FAR = 80;
const NEAR = 30;

export default scenario({
    id: "BT-003",
    title: "A phantom that targets a player near a multi holder is removed",
    bots: ["Alice", "Mike"],
    files: { [WORLD_CONFIG_PATH]: worldConfig(false) },
    // Natural spawns are off so that the only mob, and the only target event, is the summoned phantom.
    setupCommands: [...NIGHT_SETUP, "gamerule spawn_phantoms false", "gamerule spawn_mobs false"],
    async run(env, t) {
        prepareWorld(env);
        await env.teleport("Alice", ORIGIN.x, ORIGIN.y, ORIGIN.z);
        protect(env, "Alice", "Mike");
        await env.helper(`e2elisten ${TARGET_EVENT}`);
        const mike = async (x: number, mode: string) => {
            env.server.command(`gamemode ${mode} Mike`);
            await env.teleport("Mike", x, ORIGIN.y, ORIGIN.z);
        };
        env.server.command("gamemode survival Alice");
        await env.permission("Mike", MULTI, "true");

        await t.step("no holder near Alice (Mike is 80 blocks away)", async () => {
            await mike(FAR, "creative");
            const { targetEvents, phantomsAfter } = await targetPhase(env, t, "Alice");
            t.check({
                key: "control-targeted",
                title: "A summoned phantom targets Alice when no holder is near and stays alive",
                observed: { targetEvents, phantomsAfter },
                expect: {
                    "a target event was logged": targetEvents >= 1,
                    "the phantom is still there": phantomsAfter === 1,
                },
            });
            await t.checkAbsent({
                key: "control-kept",
                title: "The phantom is not removed afterwards",
                control: "control-targeted",
                window: {
                    ms: STAY_WINDOW_MS,
                    reason: "more than one target scan (about every 3 s) after the first target event",
                },
                observe: async () => ({ phantoms: await phantoms(env) }),
                expect: (o) => ({ "the phantom is still there": o.phantoms === 1 }),
            });
        });

        await t.step("Mike (multi) is 30 blocks from Alice", async () => {
            await mike(NEAR, "creative");
            const { targetEvents, phantomsAfter } = await targetPhase(env, t, "Alice");
            t.check({
                key: "removed-near",
                title: "The phantom that targets Alice is removed when a multi holder is 30 blocks away",
                observed: { targetEvents, phantomsAfter },
                expect: {
                    "a target event was logged": targetEvents >= 1,
                    "the phantom is gone": phantomsAfter === 0,
                },
            });
        });

        await t.step("Mike is the target himself", async () => {
            env.server.command("gamemode creative Alice");
            await mike(FAR, "survival");
            const { targetEvents, phantomsAfter } = await targetPhase(env, t, "Mike");
            t.check({
                key: "removed-self",
                title: "The phantom that targets a multi holder is removed",
                observed: { targetEvents, phantomsAfter },
                expect: {
                    "a target event was logged": targetEvents >= 1,
                    "the phantom is gone": phantomsAfter === 0,
                },
            });
            env.server.command("gamemode survival Alice");
        });

        await t.step("a neighbour holds only nophantom.denyspawn", async () => {
            await env.permission("Mike", MULTI, "unset");
            await env.permission("Mike", SINGLE, "true");
            await mike(NEAR, "creative");
            const { targetEvents, phantomsAfter } = await targetPhase(env, t, "Alice");
            t.check({
                key: "single-targeted",
                title: "A neighbour with only denyspawn does not remove the phantom that targets Alice",
                observed: { targetEvents, phantomsAfter },
                expect: {
                    "a target event was logged": targetEvents >= 1,
                    "the phantom is still there": phantomsAfter === 1,
                },
            });
            await t.checkAbsent({
                key: "single-kept",
                title: "The phantom is not removed afterwards",
                control: "removed-near",
                window: {
                    ms: STAY_WINDOW_MS,
                    reason: "more than one target scan (about every 3 s) after the first target event",
                },
                observe: async () => ({ phantoms: await phantoms(env) }),
                expect: (o) => ({ "the phantom is still there": o.phantoms === 1 }),
            });
        });

        await t.step("Alice herself holds only nophantom.denyspawn", async () => {
            await env.permission("Mike", SINGLE, "unset");
            await env.permission("Alice", SINGLE, "true");
            const { targetEvents, phantomsAfter } = await targetPhase(env, t, "Alice");
            t.check({
                key: "own-single",
                title: "A phantom still targets a plain denyspawn holder",
                observed: { targetEvents, phantomsAfter },
                expect: {
                    "a target event was logged": targetEvents >= 1,
                    "the phantom is still there": phantomsAfter === 1,
                },
            });
            await t.checkAbsent({
                key: "own-single-kept",
                title: "The phantom is not removed afterwards",
                control: "removed-near",
                window: {
                    ms: STAY_WINDOW_MS,
                    reason: "more than one target scan (about every 3 s) after the first target event",
                },
                observe: async () => ({ phantoms: await phantoms(env) }),
                expect: (o) => ({ "the phantom is still there": o.phantoms === 1 }),
            });
        });
    },
});

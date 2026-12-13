import { scenario } from "@okocraft/paper-e2e";

export default scenario({
    id: "OP-000",
    title: "NoPhantom enables",
    async run(env, t) {
        const enabled = env.server.lines.filter((line) => line.includes("Enabling NoPhantom"));
        t.check({
            key: "enabled",
            title: "NoPhantom is enabled",
            observed: { enableLines: enabled },
            expect: { "the plugin was enabled once": enabled.length === 1 },
        });
        // Paper logs "Enabling" before it calls onEnable, so a failing onEnable still leaves that line.
        const failures = env.server.lines.filter((line) =>
            /Error occurred while enabling NoPhantom|Could not load .*NoPhantom/.test(line),
        );
        t.check({
            key: "no-enable-error",
            title: "NoPhantom's enabling did not fail",
            observed: { failures },
            expect: { "no enabling error was logged": failures.length === 0 },
        });
    },
});

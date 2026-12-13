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
        // An enabling failure is an ERROR line from the start of the server, which the implicit server-errors check covers.
    },
});

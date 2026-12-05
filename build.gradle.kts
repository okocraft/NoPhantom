plugins {
    alias(libs.plugins.jcommon)
    alias(libs.plugins.bundler)
    alias(libs.plugins.run.paper)
}

jcommon {
    javaVersion = JavaVersion.VERSION_25

    setupPaperRepository()

    commonDependencies {
        compileOnly(libs.platform.paper)
    }
}

bundler {
    replacePluginVersionForBukkit(version)
    copyToRootBuildDirectory("NoPhantom-${project.version}.jar")
}

tasks {
    runServer {
        minecraftVersion(libs.versions.paper.get().replaceAfter(".build", "").removeSuffix(".build"))
    }
}

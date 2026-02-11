import type { Command } from "commander";
import { startPlatformServer } from "../../commands/platform.js";

/**
 * Register the platform command for managed ClawdBot deployment
 */
export function registerPlatformCommand(program: Command) {
  const platform = program
    .command("platform")
    .description("Managed platform for non-technical ClawdBot deployment");

  platform
    .command("start")
    .description("Start the platform server")
    .option("-p, --port <port>", "Port to listen on (default: 3000)")
    .option("-c, --config <path>", "Path to platform configuration file")
    .action(async (options) => {
      await startPlatformServer({
        port: options.port ? Number.parseInt(options.port) : undefined,
        configPath: options.config,
      });
    });
}

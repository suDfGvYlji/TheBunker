import pino from "pino";
import { loadConfig } from "./config";
import { loadContent } from "./content";
import { createGameServer } from "./transport";

const logger = pino();

try {
  const config = loadConfig();
  const content = loadContent(config.BUNKER_DATA_DIR);
  const gameServer = createGameServer(config, content, logger);
  let closing = false;

  async function stop() {
    if (closing) return;
    closing = true;
    logger.info("Остановка игрового сервера");
    const deadline = setTimeout(() => {
      logger.error("Истекло время штатной остановки");
      process.exit(1);
    }, 10_000);
    deadline.unref();
    try {
      await gameServer.close();
    } catch (error) {
      logger.error({ err: error }, "Ошибка при остановке игрового сервера");
      process.exitCode = 1;
    } finally {
      clearTimeout(deadline);
    }
  }

  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  gameServer.server.on("error", (error) => {
    logger.fatal({ err: error }, "Ошибка игрового сервера");
    process.exitCode = 1;
    void stop();
  });
  gameServer.server.listen(config.PORT, "0.0.0.0", () => {
    logger.info({ port: config.PORT }, "Игровой сервер запущен");
  });
} catch (error) {
  logger.fatal({ err: error }, "Игровой сервер не запустился");
  process.exitCode = 1;
}

// Проверка версии Node перед dev/build: на Node 20 Tailwind 4 падает с непонятной ошибкой
// «require() of ES Module … magic-string» в globals.css. Лучше сразу сказать, в чём дело.
// Node version check before dev/build: on Node 20 Tailwind 4 fails with a cryptic
// "require() of ES Module … magic-string" error in globals.css. Better to say what's wrong right away.
const major = Number(process.versions.node.split(".")[0]);
if (major < 22) {
  console.error(
    `\nNode ${process.version} is too old — this project needs Node 22+ (see .nvmrc).\n` +
      "Run `nvm use` in this terminal, then start the command again.\n",
  );
  process.exit(1);
}

import { spawnSync } from "node:child_process";

const FAILED_MIGRATION = "20261217220000_add_support_chat";

function runPrisma(args) {
  const executable = process.platform === "win32" ? "npx.cmd" : "npx";
  const result = spawnSync(executable, ["prisma", ...args], {
    encoding: "utf8",
    stdio: ["inherit", "pipe", "pipe"]
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  return result;
}

function deploy() {
  return runPrisma(["migrate", "deploy"]);
}

let result = deploy();

if (
  result.status !== 0 &&
  `${result.stdout ?? ""}\n${result.stderr ?? ""}`.includes("P3009") &&
  `${result.stdout ?? ""}\n${result.stderr ?? ""}`.includes(FAILED_MIGRATION)
) {
  console.log(`Repairing failed migration ${FAILED_MIGRATION}...`);
  const repair = runPrisma([
    "migrate",
    "resolve",
    "--rolled-back",
    FAILED_MIGRATION
  ]);

  if (repair.status !== 0) {
    process.exit(repair.status ?? 1);
  }

  result = deploy();
}

process.exit(result.status ?? 1);

// Fails when the Drizzle migrations are inconsistent, or when src/db/schema.ts
// has changes that no migration covers. Two branches that each add a migration
// (both "0003_...") show up here after the second one rebases on main.
import { spawnSync } from "node:child_process";

function run(args) {
  const result = spawnSync("npx", ["drizzle-kit", ...args], {
    stdio: ["ignore", "inherit", "inherit"],
    timeout: 120_000,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    console.error(`drizzle-kit ${args.join(" ")} failed (exit ${result.status ?? result.signal})`);
    process.exit(1);
  }
}

run(["check"]);
run(["generate"]);

const status = spawnSync("git", ["status", "--porcelain", "--", "drizzle"], { encoding: "utf8" });
if (status.status !== 0) {
  console.error(status.stderr);
  process.exit(1);
}
if (status.stdout.trim() !== "") {
  console.error(
    "src/db/schema.ts has changes without a migration. drizzle-kit generate wrote:\n" +
      status.stdout +
      "Commit the generated migration (npm run db:generate) with the schema change.",
  );
  process.exit(1);
}
console.log("migrations: consistent with src/db/schema.ts");

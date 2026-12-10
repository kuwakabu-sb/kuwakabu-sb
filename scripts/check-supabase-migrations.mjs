import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const migrationsDir = fileURLToPath(new URL("../supabase/migrations/", import.meta.url));
const files = readdirSync(migrationsDir).filter((name) => name.endsWith(".sql"));
const pattern = /^(\d{14})_([a-z0-9_]+)\.sql$/;
const versions = [];

for (const file of files) {
  const match = file.match(pattern);
  if (!match) {
    console.error(`Invalid migration filename: ${file}`);
    process.exitCode = 1;
    continue;
  }
  versions.push({ version: match[1], file });
}

versions.sort((a, b) => a.version.localeCompare(b.version));

for (let i = 1; i < versions.length; i += 1) {
  if (versions[i - 1].version === versions[i].version) {
    console.error(`Duplicate migration version: ${versions[i].version}`);
    process.exitCode = 1;
  }
}

if (files.length === 0) {
  console.error("No Supabase migrations found.");
  process.exitCode = 1;
}

if (process.exitCode !== 1) {
  console.log(`Supabase migration filenames OK: ${versions.length} unique, ordered versions.`);
}

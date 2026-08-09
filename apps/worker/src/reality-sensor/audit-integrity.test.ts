import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

// Independent-audit integrity (reality-sensor spec: "No self-referential update
// path"): no code path in the sensor may write a run's measured aggregates back
// into the reference file. Enforced structurally — the only file allowed to use
// a filesystem write API is capture.ts (which writes the RAW fixture at
// authoring time), and nothing may combine a write API with the reference file.

const HERE = dirname(fileURLToPath(import.meta.url));
const WRITE_APIS =
  /writeFile|appendFile|createWriteStream|writeFileSync|truncate\(/;

async function sensorSources(): Promise<Map<string, string>> {
  const files = (await readdir(HERE)).filter(
    (f) => f.endsWith(".ts") && !f.endsWith(".test.ts"),
  );
  const map = new Map<string, string>();
  for (const f of files) map.set(f, await readFile(join(HERE, f), "utf8"));
  return map;
}

describe("reality-sensor audit integrity", () => {
  it("only the authoring-time capture script uses filesystem write APIs", async () => {
    for (const [file, src] of await sensorSources()) {
      if (file === "capture.ts") continue;
      expect(WRITE_APIS.test(src), `${file} must not write files`).toBe(false);
    }
  });

  it("no sensor source writes the reference file", async () => {
    for (const [file, src] of await sensorSources()) {
      // The reference path may be read (loadReference) but never written; the
      // capture script writes FIXTURE_PATH only.
      expect(
        /writeFile[^;]*REFERENCE_PATH|REFERENCE_PATH[^;]*writeFile/.test(src),
        `${file} must not write REFERENCE_PATH`,
      ).toBe(false);
      expect(
        /writeFile[^;]*reference\.json|reference\.json[^;]*writeFile/.test(src),
        `${file} must not write reference.json`,
      ).toBe(false);
    }
  });

  it("the capture script writes only the fixture path", async () => {
    const src = (await sensorSources()).get("capture.ts")!;
    const writes = [...src.matchAll(/writeFile\(\s*([A-Za-z_.]+)/g)].map(
      (m) => m[1],
    );
    expect(writes).toEqual(["FIXTURE_PATH"]);
  });
});

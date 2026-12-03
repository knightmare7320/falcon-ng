import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

// Real pictures from the repo are copied into a temp dir, so tests never touch
// the data folder, plus one deliberately corrupt file.
const REPO_SITE = fileURLToPath(new URL("../../pictures/CH03XC254", import.meta.url));

describe("pictures service", () => {
  let root: string;
  let base: string;
  let close: () => Promise<void>;

  before(async () => {
    root = mkdtempSync(join(tmpdir(), "pictures-test-"));
    cpSync(REPO_SITE, join(root, "CH03XC254"), { recursive: true });
    mkdirSync(join(root, "CH00TEST"));
    writeFileSync(join(root, "CH00TEST", "CH00TEST.000.jpg"), "this is not a jpeg ".repeat(200));

    process.env.PICTURES_PATH = root; // read once when app.ts loads
    const { default: app } = await import("../app.ts");
    const server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", () => resolve()));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    close = () => new Promise<void>((resolve) => server.close(() => resolve()));
  });

  after(async () => {
    await close();
    rmSync(root, { recursive: true, force: true });
  });

  const get = (path: string) => fetch(`${base}/${path}`, { signal: AbortSignal.timeout(8000) });
  const image = async (path: string) => {
    const res = await get(path);
    return { res, meta: await sharp(Buffer.from(await res.arrayBuffer())).metadata() };
  };

  describe("GET /list/:code", () => {
    it("lists the available selections for a site", async () => {
      const res = await get("list/CH03XC254");
      assert.equal(res.status, 200);
      const list = (await res.json()) as string[];
      assert.ok(list.includes("000") && list.includes("N"), `got ${JSON.stringify(list)}`);
    });

    it("returns an empty list for an unknown site", async () => {
      assert.deepEqual(await (await get("list/NOPE")).json(), []);
    });

    it("rejects an invalid cascade code with 400", async () => {
      assert.equal((await get("list/CH03XC254%21")).status, 400);
    });
  });

  describe("GET /image/:code/:selection", () => {
    it("serves webp by default at the original size", async () => {
      const { res, meta } = await image("image/CH03XC254/000");
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("content-type"), "image/webp");
      assert.equal(meta.format, "webp");
    });

    it("resizes to the requested width, keeping the aspect ratio", async () => {
      const { res, meta } = await image("image/CH03XC254/000?width=100");
      assert.equal(res.status, 200);
      assert.equal(meta.width, 100);
    });

    it("fits inside the box when both dimensions are given", async () => {
      const { meta } = await image("image/CH03XC254/000?width=800&height=800");
      assert.ok(meta.width! <= 800 && meta.height! <= 800);
    });

    it("crops to the exact box with crop=cover", async () => {
      const { meta } = await image("image/CH03XC254/000?width=200&height=100&crop=cover");
      assert.deepEqual([meta.width, meta.height], [200, 100]);
    });

    for (const [format, type] of [["png", "image/png"], ["jpeg", "image/jpeg"], ["webp", "image/webp"]]) {
      it(`serves ${format} when asked`, async () => {
        const { res, meta } = await image(`image/CH03XC254/000?width=100&format=${format}`);
        assert.equal(res.headers.get("content-type"), type);
        assert.equal(meta.format, format);
      });
    }

    it("accepts lower-case codes and selections", async () => {
      assert.equal((await get("image/ch03xc254/n?width=100")).status, 200);
    });

    it("returns 204 for a site or selection that does not exist", async () => {
      assert.equal((await get("image/NOPE/000")).status, 204);
      assert.equal((await get("image/CH03XC254/ZZZ")).status, 204);
    });

    // These used to crash the whole service, or hang the request.
    it("answers 500 for a corrupt file instead of crashing", async () => {
      assert.equal((await get("image/CH00TEST/000?width=100")).status, 500);
      assert.equal((await get("image/CH03XC254/000?width=50")).status, 200, "service must still be alive");
    });

    it("rejects huge dimensions instead of attempting them", async () => {
      assert.equal((await get("image/CH03XC254/000?width=100000&height=100000")).status, 400);
      assert.equal((await get("image/CH03XC254/000?width=4001")).status, 400);
      assert.equal((await get("image/CH03XC254/000?width=4000&height=4000")).status, 200);
    });

    for (const bad of ["width=abc", "width=-5", "width=0", "width=", "width=1.5", "width=1&width=2", "height=abc"]) {
      it(`rejects ${bad} with 400`, async () => {
        assert.equal((await get(`image/CH03XC254/000?${bad}`)).status, 400);
      });
    }

    it("rejects an unsupported format or crop with 400", async () => {
      assert.equal((await get("image/CH03XC254/000?format=nonsense")).status, 400);
      assert.equal((await get("image/CH03XC254/000?format=gif")).status, 400);
      assert.equal((await get("image/CH03XC254/000?crop=nonsense")).status, 400);
    });

    it("rejects header-injection attempts in format", async () => {
      assert.equal((await get("image/CH03XC254/000?format=webp%0d%0aX-Evil:1")).status, 400);
    });

    it("rejects path traversal in the selection and the code", async () => {
      assert.equal((await get("image/CH03XC254/..%2F..%2FETC%2FPASSWD")).status, 400);
      assert.equal((await get("image/..%2F..%2FETC/000")).status, 400);
    });
  });

  describe("GET /text/:code/:selection", () => {
    it("returns the caption as plain text", async () => {
      const res = await get("text/CH03XC254/000");
      assert.equal(res.status, 200);
      assert.match(res.headers.get("content-type") ?? "", /^text\/plain/);
      assert.ok((await res.text()).length > 0);
    });

    it("returns an empty 200 when there is no caption", async () => {
      const res = await get("text/CH03XC254/ZZZ");
      assert.equal(res.status, 200);
      assert.equal(await res.text(), "");
    });

    it("rejects path traversal in the selection", async () => {
      assert.equal((await get("text/CH03XC254/..%2F..%2FETC%2FPASSWD")).status, 400);
    });
  });

  it("answers unknown paths with a JSON 404", async () => {
    const res = await get("nope");
    assert.equal(res.status, 404);
    assert.match(res.headers.get("content-type") ?? "", /json/);
  });
});

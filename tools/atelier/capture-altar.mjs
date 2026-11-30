/**
 * Captures the real local reference altar and encodes the loops consumed by /boucles-autel.
 * Requires Chromium, playwright-core and ffmpeg. Pass clip IDs to recapture individual loops.
 * Use --compare for close-ups of the reference, or --vaal for the same shots on the study.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rename, rm, rmdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { altarAnimationGroups, altarOutcomeClips, vaalSealComparisons } from "../../utils/altarAnimationCases.js";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ALTAR_STUDY_PLAYWRIGHT || "playwright-core");
const vaalStudy = process.argv.includes("--vaal");
const comparison = vaalStudy || process.argv.includes("--compare");
const localReference = "http://127.0.0.1:43196/atelier-animations-autel" + (vaalStudy ? "?etude=sceau-vaal" : "");
const cache = resolve("node_modules", ".cache", "altar-reference-loops");
const closeUps = vaalStudy ? [...vaalSealComparisons, ...altarOutcomeClips] : vaalSealComparisons;
const cases = [...new Set((comparison ? closeUps : altarAnimationGroups.flatMap(group => group.clips)).map(clip => clip.id))];
const requested = process.argv.slice(2).filter(arg => !["--vaal", "--compare"].includes(arg));
const ids = requested.length ? requested : cases;
assert(ids.every(id => cases.includes(id)), "Unknown clip ID");

const outcomes = {
  rien: ["nothing", false, 1700, "Starting nothing outcome"],
  foil: ["foil", false, 2900, "Foil outcome completed"],
  transformation: ["transform", false, 2300, "Transform completed"],
  duplication: ["duplicate", false, 4600, "Duplicate outcome completed"],
  destruction: ["destroyed", false, 4800, "Destruction complete"],
  "destruction-foil": ["destroyed", true, 4800, "Destruction complete"],
  synthese: ["synthesised", true, 4800, "Synthesised outcome completed"],
  "retour-synthese": ["synthesised", true, 4800, "Synthesised outcome completed"],
  ternissement: ["lose_foil", true, 2100, "Lose foil outcome completed"],
};
const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const center = ({ x, y, width, height }) => [x + width / 2, y + height / 2];

await mkdir(cache, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.ALTAR_STUDY_CHROMIUM || undefined, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 940 }, reducedMotion: "no-preference" });
try {
  for (const id of ids) {
    const page = await context.newPage();
    const logs = [];
    const writes = [];
    page.setDefaultTimeout(10000);
    page.on("console", msg => logs.push(msg.text()));
    page.on("request", req => { if (req.method() !== "GET" && req.method() !== "HEAD") writes.push(req.method()); });
    try {
      await page.goto(localReference, { waitUntil: "domcontentloaded" });
      await page.getByText(/cartes et orbes de démonstration/).waitFor();
      await page.locator(".vaal-orb--physics").first().waitFor();
      const workbench = page.locator(".altar-workbench");
      await workbench.evaluate(el => window.scrollTo({
        top: Math.max(0, el.getBoundingClientRect().top + scrollY - 112), behavior: "instant",
      }));
      const outcome = outcomes[id];
      const cardChoice = page.locator(".selector-field--card [role=combobox]");
      const option = name => page.getByRole("option", { name });
      const altar = page.locator(".altar-platform");
      const wasEmpty = id === "apparition" || id === "gravures";

      if (!wasEmpty) {
        await cardChoice.click();
        await option(/Headhunter/).click();
        await altar.locator(".altar-card:not(.altar-card--animating)").waitFor();
        if ((outcome && !outcome[1]) || id === "absorption" || id === "changement-variante") {
          await page.locator(".selector-field--variant [role=combobox]").click();
          await option(/Standard/).click();
          await altar.locator(".altar-card:not(.altar-card--animating) .game-card:not(.game-card--foil)").waitFor();
        } else if (outcome?.[1]) {
          await altar.locator(".altar-card:not(.altar-card--animating) .game-card--foil").waitFor();
        }
      }

      if (outcome || id === "absorption") {
        await page.locator(".vaal-header__settings").click();
        await page.getByRole("combobox", { name: /Forcer l.issue/ }).selectOption(outcome?.[0] ?? "nothing");
        await page.locator(".prefs-modal__close").click();
        await page.locator(".prefs-modal").waitFor({ state: "hidden" });
      }

      let trigger;
      if (id === "apparition" || id === "changement-carte") {
        await cardChoice.click();
        trigger = option(id === "apparition" ? /Headhunter/ : /Brass Dome/);
      } else if (id === "changement-variante") {
        await page.locator(".selector-field--variant [role=combobox]").click();
        trigger = option(/Foil/);
      } else if (id === "retrait") {
        trigger = page.locator(".selector-field--action button");
      }
      if (trigger) await trigger.click({ trial: true });

      const fullScreen = vaalStudy && id === "synthese";
      const crop = await page.evaluate(({ closeUp, includeVerdict, fullScreen }) => {
        if (fullScreen) return { x: 0, y: 0, width: innerWidth, height: innerHeight };
        if (closeUp) {
          const plate = document.querySelector(".altar-platform").getBoundingClientRect();
          const center = plate.left + plate.width / 2;
          const x = Math.max(0, Math.floor(center - 290));
          const y = Math.max(85, Math.floor(plate.top - 44));
          return {
            x, y,
            width: Math.min(innerWidth, Math.ceil(center + 310)) - x,
            height: Math.min(innerHeight, Math.ceil(plate.bottom + (includeVerdict ? 148 : 56))) - y,
          };
        }
        const a = document.querySelector(".altar-area").getBoundingClientRect();
        const b = document.querySelector(".vaal-orbs-section").getBoundingClientRect();
        const x = Math.max(0, Math.floor(a.left - 12));
        const y = Math.max(85, Math.floor(Math.min(a.top, b.top) - 12));
        const width = Math.min(innerWidth, Math.ceil(b.right + 12)) - x;
        const height = Math.min(innerHeight, Math.ceil(Math.max(a.bottom, b.bottom) + 20)) - y;
        return { x, y, width, height };
      }, { closeUp: comparison, includeVerdict: vaalStudy && Boolean(outcome), fullScreen });
      assert(crop.width >= 590 && crop.height > 280, "Reference altar must be fully visible");
      const orbs = page.locator(".vaal-orb--physics");
      const slot = altar.locator(".altar-card-slot");

      async function reachCard() {
        let picked = false;
        for (let n = 0; n < 5 && !picked; n++) {
          const point = center(await orbs.first().boundingBox());
          await page.mouse.move(...point);
          await page.mouse.down();
          picked = await page.locator(".vaal-orb--floating").count() > 0;
          if (!picked) await page.mouse.up();
        }
        assert(picked, "The original orb must be picked up");
        const target = center(await slot.boundingBox());
        // Move at a visible pace even on fast computers.
        const from = center(await page.locator(".vaal-orb--floating").boundingBox());
        for (let i = 1; i <= 18; i++) {
          const part = i / 18;
          await page.mouse.move(from[0] + (target[0] - from[0]) * part, from[1] + (target[1] - from[1]) * part);
          await delay(19);
        }
        await altar.locator(".altar-card-slot--highlight").waitFor();
      }

      const clipDirectory = await mkdtemp(join(tmpdir(), "collecteur-altar-"));
      const cdp = await context.newCDPSession(page);
      const frames = [];
      cdp.on("Page.screencastFrame", frame => {
        frames.push({ jpeg: Buffer.from(frame.data, "base64"), timestamp: frame.metadata.timestamp ?? Date.now() / 1000 });
        void cdp.send("Page.screencastFrameAck", { sessionId: frame.sessionId }).catch(() => {});
      });
      try {
        if (id === "retour-synthese") {
          await reachCard();
          await page.mouse.up();
          if (vaalStudy) await page.locator('.altar-verdict [data-outcome="synthesised"]').waitFor();
          await altar.locator(".game-card--synthesised").waitFor();
          await delay(1100);
        } else if (id === "annulation" || id === "absorption" || outcome) {
          await reachCard();
          await delay(120);
        }
        await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, everyNthFrame: 1 });
        await delay(230);

        if (id === "gravures") {
          await delay(1450);
        } else if (id === "apparition" || id === "changement-carte" || id === "changement-variante") {
          await trigger.evaluate(element => element.click());
          await altar.locator(".altar-card:not(.altar-card--animating)").waitFor();
          await delay(id === "changement-variante" ? 1450 : 420);
        } else if (id === "retrait") {
          await trigger.evaluate(element => element.click());
          await altar.locator(".altar-card").waitFor({ state: "hidden" });
          await delay(430);
        } else if (id === "approche") {
          await reachCard();
          await delay(900);
          await page.mouse.move(crop.x + crop.width - 28, crop.y + crop.height - 24, { steps: 10 });
          await page.mouse.up();
          await delay(300);
        } else if (id === "annulation") {
          const basin = await page.locator(".vaal-orbs-physics-container").boundingBox();
          const start = center(await slot.boundingBox()), to = center(basin);
          for (let i = 1; i <= 18; i++) {
            await page.mouse.move(start[0] + (to[0] - start[0]) * i / 18, start[1] + (to[1] - start[1]) * i / 18);
            await delay(17);
          }
          await page.mouse.up();
          await page.locator(".vaal-orb--floating").waitFor({ state: "hidden" });
          await delay(550);
        } else if (id === "retour-synthese") {
          await cardChoice.click();
          await option(/Brass Dome/).click();
          await altar.locator(".altar-card:not(.altar-card--animating) .game-card:not(.game-card--synthesised)").waitFor();
          if (vaalStudy) await altar.locator("svg[data-synthesis]").waitFor({ state: "detached" });
          await delay(680);
        } else {
          await page.mouse.up();
          if (vaalStudy && outcome) {
            await page.locator(`.altar-verdict [data-outcome="${outcome[0]}"]`).waitFor();
            await delay(outcome[0] === "synthesised" ? 1800 : 1100);
          } else {
            await delay(outcome?.[2] ?? 500);
          }
          if (outcome?.[0] === "destroyed") {
            assert.equal(await altar.locator(".altar-card").count(), 0, "Destruction must finish");
          } else if (outcome) {
            assert(logs.some(line => line.includes(outcome[3])), id + ": the selected outcome must actually run. " + logs.slice(-8).join(" | "));
          }
        }

        await cdp.send("Page.stopScreencast");
        assert.deepEqual(writes, [], "The reference altar should stay read-only");
        assert(frames.length > 6, "No usable frames captured");

        const fileFor = index => join(clipDirectory, String(index).padStart(4, "0") + ".jpg");
        const lines = ["ffconcat version 1.0"];
        for (let i = 0; i < frames.length; i++) {
          const file = fileFor(i);
          await writeFile(file, frames[i].jpeg);
          lines.push("file '" + file.replaceAll("\\", "/") + "'");
          const next = frames[i + 1]?.timestamp ?? frames[i].timestamp + .28;
          lines.push("duration " + Math.max(.008, Math.min(.4, next - frames[i].timestamp)).toFixed(5));
        }
        lines.push("file '" + fileFor(frames.length - 1).replaceAll("\\", "/") + "'");
        const concat = join(clipDirectory, "frames.txt");
        await writeFile(concat, lines.join("\n"));
        const prefix = vaalStudy ? "vaal-" : comparison ? "reference-" : "";
        const name = prefix + id;
        const temporary = join(cache, name + ".encoding.mp4");
        const size = fullScreen ? "1080:720" : comparison ? "720:600" : "940:570";
        const vf = `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}:exact=1,scale=${size}:force_original_aspect_ratio=decrease,pad=${size}:(ow-iw)/2:(oh-ih)/2:color=0x0a090a,setsar=1,fps=30,format=yuv420p`;
        const ffmpeg = spawnSync("ffmpeg", [
          "-hide_banner", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", concat,
          "-vf", vf, "-c:v", "libx264", "-crf", "21", "-movflags", "+faststart", temporary,
        ], { encoding: "utf8", windowsHide: true });
        if (ffmpeg.error || ffmpeg.status !== 0) throw new Error(ffmpeg.error?.message || ffmpeg.stderr);
        const target = join(cache, name + ".mp4");
        await rename(temporary, target);
        console.log(name + " · " + frames.length + " images");
      } finally {
        await cdp.detach().catch(() => {});
        for (let i = 0; i < frames.length; i++) await rm(join(clipDirectory, String(i).padStart(4, "0") + ".jpg"), { force: true });
        await rm(join(clipDirectory, "frames.txt"), { force: true });
        await rmdir(clipDirectory).catch(() => {});
      }
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}

import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { ANNOUNCER_CLIPS, announcerFor } from "../src/arcade/announcer.js";

test("announcerFor maps 3, 4, 5, and 6+ factors to compressed MP3 clips", () => {
  assert.equal(announcerFor(1), null);
  assert.equal(announcerFor(2), null);
  assert.equal(announcerFor(3).filename, "triple-factor.mp3");
  assert.equal(announcerFor(4).filename, "mega-factor.mp3");
  assert.equal(announcerFor(5).filename, "ultra-factor.mp3");
  assert.equal(announcerFor(6).filename, "monster-factor.mp3");
  assert.equal(announcerFor(8).filename, "monster-factor.mp3");
});

test("all announcer MP3 sound assets exist in public/sounds and are compact", () => {
  for (const clip of ANNOUNCER_CLIPS) {
    const file = resolve("public/sounds", clip.filename);
    const stats = statSync(file);
    assert.ok(stats.size > 5_000, `${clip.filename} should be non-empty`);
    assert.ok(stats.size < 100_000, `${clip.filename} should stay compact for fast loading`);
  }
});

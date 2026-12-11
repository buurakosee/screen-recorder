const assert = require("assert");
const { formatDuration, pickSupportedMime, calcPipRect } = require("../utils.js");

assert.strictEqual(formatDuration(0), "00:00");
assert.strictEqual(formatDuration(65), "01:05");
assert.strictEqual(formatDuration(3661), "01:01:01");

assert.strictEqual(pickSupportedMime((m) => m === "video/webm;codecs=vp8,opus"), "video/webm;codecs=vp8,opus");
assert.strictEqual(pickSupportedMime(() => false), "");

assert.deepStrictEqual(calcPipRect(1920, 1080, 1280, 720, 0.2, 20), {
  x: 1920 - 384 - 20,
  y: 1080 - 216 - 20,
  w: 384,
  h: 216,
});

console.log("Screen recorder utils testleri geçti ✓");

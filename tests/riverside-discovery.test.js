"use strict";

// Riverside track discovery suite for Podcast Design Canvas (#225).
// Guards link recognition, deterministic track preview, bucket mapping, and the
// invalid-link path. Run with: `node tests/riverside-discovery.test.js`.

const assert = require("assert");
const setup = require("../app/episode-setup.js");

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ok ${name}`);
}

test("isRiversideLink accepts riverside.fm links incl. the sandbox demo", () => {
  assert.strictEqual(setup.isRiversideLink("https://riverside.fm/studio/my-episode"), true);
  assert.strictEqual(setup.isRiversideLink("https://www.riverside.fm/x"), true);
  assert.strictEqual(setup.isRiversideLink(setup.sandboxDemoRiversideLink()), true);
});

test("isRiversideLink rejects non-Riverside and malformed URLs", () => {
  assert.strictEqual(setup.isRiversideLink("https://zoom.us/rec/abc"), false);
  assert.strictEqual(setup.isRiversideLink("riverside.fm/no-scheme"), false);
  assert.strictEqual(setup.isRiversideLink("not a url"), false);
  assert.strictEqual(setup.isRiversideLink(""), false);
  // Guard against a sneaky lookalike host.
  assert.strictEqual(setup.isRiversideLink("https://riverside.fm.evil.com/x"), false);
});

test("discoverRiversideTracks returns labelled tracks with durations and sync status", () => {
  const result = setup.discoverRiversideTracks("https://riverside.fm/studio/founders-ep12");
  assert.strictEqual(result.ok, true);
  assert.ok(result.tracks.length >= 2, "surfaces at least Host + one guest");
  assert.strictEqual(result.tracks.length, result.trackCount);
  assert.strictEqual(result.tracks[0].role, "Host");
  result.tracks.forEach((track) => {
    assert.ok(track.speakerLabel, "each track names a speaker");
    assert.ok(/\d+:\d{2}/.test(track.durationLabel), "each track shows a duration");
    assert.ok(track.syncStatus, "each track reports sync status");
  });
});

test("discoverRiversideTracks is deterministic for the same link", () => {
  const a = setup.discoverRiversideTracks("https://riverside.fm/studio/repeatable");
  const b = setup.discoverRiversideTracks("https://riverside.fm/studio/repeatable");
  assert.deepStrictEqual(a.tracks, b.tracks);
  assert.strictEqual(a.sessionLabel, b.sessionLabel);
});

test("discoverRiversideTracks fails clearly for blank and non-Riverside links", () => {
  const blank = setup.discoverRiversideTracks("");
  assert.strictEqual(blank.ok, false);
  assert.ok(blank.error);
  const wrong = setup.discoverRiversideTracks("https://example.com/whatever");
  assert.strictEqual(wrong.ok, false);
  assert.ok(/Riverside/.test(wrong.error));
});

test("applyDiscoveredTracks maps tracks onto Host / Guest 1 / Guest 2 in order", () => {
  const draft = setup.createDraft();
  draft.sourceMode = "riverside";
  draft.riversideLink = "https://riverside.fm/studio/mapping";
  const discovery = setup.discoverRiversideTracks(draft.riversideLink);
  const updated = setup.applyDiscoveredTracks(draft, discovery);

  assert.strictEqual(updated.speakers.length, discovery.tracks.length);
  updated.speakers.forEach((speaker, index) => {
    assert.strictEqual(speaker.role, setup.defaultSpeakerRoleForIndex(index));
    assert.strictEqual(speaker.name, discovery.tracks[index].speakerLabel);
    assert.ok(speaker.trackLabel, "each speaker carries the discovered channel label");
  });
});

test("applyDiscoveredTracks preserves a name the creator already typed and keeps social links", () => {
  const draft = setup.createDraft();
  draft.sourceMode = "riverside";
  draft.speakers[0].name = "My Real Host";
  draft.speakers[0].social.website = "https://host.example.com";
  const discovery = setup.discoverRiversideTracks("https://riverside.fm/studio/keep-names");
  const updated = setup.applyDiscoveredTracks(draft, discovery);

  assert.strictEqual(updated.speakers[0].name, "My Real Host");
  assert.strictEqual(updated.speakers[0].social.website, "https://host.example.com");
});

test("ACCEPTANCE: discover → apply → summarize a valid draft; invalid link leaves draft intact", () => {
  const draft = setup.createDraft();
  draft.episodeName = "Indie Makers Ep 3";
  draft.sourceMode = "riverside";
  draft.riversideLink = setup.sandboxDemoRiversideLink();

  // A non-Riverside URL must not break the draft.
  const bad = setup.discoverRiversideTracks("https://youtube.com/watch?v=1");
  assert.strictEqual(bad.ok, false);
  assert.strictEqual(draft.speakers.length, 3, "draft is untouched by a failed discovery");

  const discovery = setup.discoverRiversideTracks(draft.riversideLink);
  assert.strictEqual(discovery.ok, true);
  const applied = setup.applyDiscoveredTracks(draft, discovery);

  const validation = setup.validateDraft(applied);
  assert.strictEqual(validation.ok, true, "mapped speakers produce a valid draft");

  const summary = setup.summarize(applied);
  assert.strictEqual(summary.speakerCount, discovery.tracks.length);
  assert.strictEqual(summary.speakers[0].role, "Host");
  assert.ok(summary.speakers.every((sp) => sp.name), "every mapped bucket has a name in the recap");
});

console.log(`\nriverside discovery: ${passed} assertions passed`);

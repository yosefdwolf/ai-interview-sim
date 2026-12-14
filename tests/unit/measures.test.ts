import assert from "node:assert/strict";
import { test } from "node:test";
import { findFillers, locate, measure, textOf, type Word } from "../../lib/measures";
import { exampleReport, exampleTurns } from "../../lib/example";

/** One word every half second, unless a number gives a silence in seconds. */
function say(text: string, start = 1) {
  let at = start;
  const words: Word[] = [];
  for (const t of text.split(" ")) {
    if (/^\d+s$/.test(t)) at += parseInt(t);
    else (words.push({ t, s: at, e: at + 0.4 }), (at += 0.5));
  }
  return words;
}

test("five ums count as five", () => {
  const w = say("Um, I was um, working on um the um project and um finished it");
  assert.equal(findFillers(w).filter((f) => f.certain).length, 5);
});

test("stretched ums and uhs still count", () => {
  assert.equal(findFillers(say("Ummm so uhh yes")).filter((f) => f.certain).length, 2);
});

test("like, kind of and friends are left for the analyzer", () => {
  const f = findFillers(say("I like the kind of work you know"));
  assert.deepEqual(f.map((x) => [x.range, x.certain]), [[[1, 1], false], [[3, 4], false], [[6, 7], false]]);
});

test("quotes are found despite case and punctuation, and rejected when never said", () => {
  const w = say("We rebuilt it in two weeks, and it shipped. Full-time work.");
  assert.equal(textOf(w, locate(w, "IN TWO WEEKS and it shipped")!), "in two weeks, and it shipped.");
  assert.ok(locate(w, "full time work"));
  assert.equal(locate(w, "we rebuilt it in three weeks"), null);
  assert.equal(locate(w, ""), null);
});

test("time to start, length and pauses come from timestamps", () => {
  const w = say("I waited 15s then carried on", 11);
  const m = measure(w, 60_000, []);
  assert.equal(m.timeToStartMs, 11_000);
  assert.equal(m.startFlagged, true);
  assert.equal(m.answerMs, 49_000);
  assert.equal(m.lengthFlag, null);
  assert.equal(m.pauses.length, 1);
  assert.equal(measure(say("one two 15s three four", 0), 20_000, []).wordsPerMinute, 133, "pace ignores long silences");
  assert.ok(Math.abs(m.pauses[0][1] - m.pauses[0][0] - 15.1) < 0.01);
});

test("length limits", () => {
  const w = say("short answer", 0);
  assert.equal(measure(w, 29_000, []).lengthFlag, "short");
  assert.equal(measure(w, 120_000, []).lengthFlag, null);
  assert.equal(measure(w, 121_000, []).lengthFlag, "long");
});

test("a single filler in a short answer is not flagged; a run of them is", () => {
  const w = say("um yes it did um um", 0);
  assert.equal(measure(w, 9000, [[0, 0]]).fillersFlagged, false);
  assert.equal(measure(w, 9000, [[0, 0], [4, 4], [5, 5]]).fillersFlagged, true);
});

test("the public sample is consistent with itself", () => {
  exampleReport.answers.forEach((a, i) => {
    assert.ok(a.quoteRange, `quote ${i + 1} is in its transcript`);
    assert.ok(!a.rambling.flagged || a.rambling.range);
    for (const [from, to] of a.fillers) {
      const text = textOf(exampleTurns[i].words, [from, to]).toLowerCase().replace(/[,.]/g, "");
      assert.ok(["um", "uh", "so", "like", "you know", "kind of", "sort of", "basically"].includes(text), text);
    }
  });
  assert.ok(exampleReport.answers[2].measures.startFlagged);
});

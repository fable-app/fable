import {
  calculateBookProgress,
  nextProgress,
  type Progress,
} from "@fable/core";


const at = (sentenceIndex: number, totalSentences = 200, previous?: Progress) =>
  nextProgress(previous, { storyId: "s", sentenceIndex, totalSentences }, "t1");

test("the last sentence gives 100% and completes the story", () => {
  expect(at(199)).toMatchObject({ percentage: 100, completedAt: "t1" });
});

test("rounding does not complete a story early", () => {
  const progress = at(198);
  expect(progress.percentage).toBe(99);
  expect(progress.completedAt).toBeUndefined();
});

test("a story without sentences is never complete", () => {
  expect(at(0, 0)).toMatchObject({ percentage: 0, completedAt: undefined });
});

test("scrolling back keeps the percentage and the completion date", () => {
  const done = { ...at(199), completedAt: "t0" };
  expect(at(10, 200, done)).toMatchObject({
    lastSentenceIndex: 10,
    percentage: 100,
    completedAt: "t0",
  });
});

test("a book is 100% only when every chapter is", () => {
  const map = { a: at(199), b: at(198) };
  expect(calculateBookProgress(["a", "b"], map)).toBe(99);
  expect(calculateBookProgress(["a"], map)).toBe(100);
  expect(calculateBookProgress(["a", "missing"], map)).toBe(50);
});

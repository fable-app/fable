import { subscribeToProgress } from "@fable/core/src/services/progress.logic";
import {
  getAllProgress,
  saveProgress,
} from "@fable/core/src/services/progress.service.web";
import AsyncStorage from "@react-native-async-storage/async-storage";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

beforeEach(() => AsyncStorage.clear());

test("two saves at the same time are both kept, and listeners hear of them", async () => {
  const listener = jest.fn();
  const unsubscribe = subscribeToProgress(listener);
  await Promise.all([
    saveProgress({ storyId: "a", sentenceIndex: 4, totalSentences: 10 }),
    saveProgress({ storyId: "b", sentenceIndex: 9, totalSentences: 10 }),
  ]);
  unsubscribe();

  const all = await getAllProgress();
  expect(all.a.percentage).toBe(50);
  expect(all.b.percentage).toBe(100);
  expect(listener).toHaveBeenCalledTimes(2);
});

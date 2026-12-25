import { useNarration } from "@fable/core";
import { act, create } from "react-test-renderer";

const mockSpeak = jest.fn();
jest.mock("expo-speech", () => ({
  speak: (...args: unknown[]) => mockSpeak(...args),
  stop: jest.fn(),
}));

const sentences = ["Eins.", "Zwei.", "Drei."].map((german, id) => ({
  id,
  german,
  english: "",
}));

let narration: ReturnType<typeof useNarration>;
function Host({ speed }: { speed: number }) {
  narration = useNarration({ sentences, speed, onSentence: () => {} });
  return null;
}

const lastCall = () => mockSpeak.mock.calls[mockSpeak.mock.calls.length - 1];
const finishSentence = () =>
  act(() => {
    lastCall()[1].onDone();
    jest.advanceTimersByTime(500);
  });

function mount() {
  let root!: ReturnType<typeof create>;
  act(() => {
    root = create(<Host speed={0.7} />);
  });
  return root;
}

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
  mockSpeak.mockClear();
});

test("a new speed applies from the next sentence", () => {
  const root = mount();
  act(() => narration.play(0));
  act(() => root.update(<Host speed={1.2} />));
  finishSentence();
  expect(lastCall()[0]).toBe("Zwei.");
  expect(lastCall()[1].rate).toBe(1.2);
});

test("leaving between two sentences does not start the next one", () => {
  const root = mount();
  act(() => narration.play(0));
  act(() => lastCall()[1].onDone());
  act(() => root.unmount());
  jest.advanceTimersByTime(1000);
  expect(mockSpeak).toHaveBeenCalledTimes(1);
});

test("the engine's late stop event does not end playback after a skip", () => {
  mount();
  act(() => narration.play(0));
  const first = lastCall()[1];
  act(() => narration.skipTo(2));
  act(() => {
    first.onStopped();
    jest.advanceTimersByTime(150);
  });
  expect(lastCall()[0]).toBe("Drei.");
  expect(narration.playingSentence).toBe(2);
  finishSentence();
  expect(narration.isPlaying).toBe(false);
});

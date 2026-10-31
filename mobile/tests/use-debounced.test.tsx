import { act, renderHook } from "@testing-library/react-native";
import { useDebounced } from "@/hooks/use-debounced";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it("passes on only the value typing paused on", async () => {
  const { result, rerender } = await renderHook(({ value }: { value: string }) => useDebounced(value, 200), { initialProps: { value: "a" } });
  expect(result.current).toBe("a");
  await rerender({ value: "aa" });
  await act(async () => jest.advanceTimersByTime(100));
  await rerender({ value: "aat" });
  await act(async () => jest.advanceTimersByTime(150));
  expect(result.current).toBe("a");
  await act(async () => jest.advanceTimersByTime(50));
  expect(result.current).toBe("aat");
});

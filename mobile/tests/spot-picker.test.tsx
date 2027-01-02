import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SpotPicker } from "@/components/map/spot-picker";
import { ShopMapButton } from "@/components/shop/shop-map-button";

let mockMap: undefined | { onReady: (read: () => Promise<{ lat: number; lng: number }>) => void; onFail: () => void; center: { lat: number; lng: number } };
jest.mock("@/components/map/load-map-canvas", () => ({
  loadMapCanvas: async () => ({
    default: (props: typeof mockMap) => {
      mockMap = props;
      return null;
    },
  }),
}));
jest.mock("lucide-react-native", () => ({ Map: () => null, MapPin: () => null, Navigation: () => null, X: () => null }));
jest.mock("@/components/ui/press-scale", () => ({ PressScale: jest.requireActual("react-native").Pressable }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

/** The map loads lazily, so it appears a moment after its screen. */
async function loadedMap() {
  await waitFor(() => expect(mockMap).toBeDefined());
  return mockMap!;
}
beforeEach(() => {
  mockMap = undefined;
});

const RATH = { lat: 25.5937, lng: 79.5665 };

it("returns where the map was moved to, not where it opened", async () => {
  const onConfirm = jest.fn();
  await render(<SpotPicker start={RATH} onConfirm={onConfirm} onClose={jest.fn()} />);
  expect(screen.getByRole("button", { name: "Confirm this spot" })).toBeDisabled();
  const map = await loadedMap();
  await act(async () => map.onReady(async () => ({ lat: 25.60000049, lng: 79.57 })));
  await fireEvent.press(screen.getByRole("button", { name: "Confirm this spot" }));
  expect(onConfirm).toHaveBeenCalledWith({ lat: 25.6, lng: 79.57 });
});

it("says what to do instead when the map fails, and confirms nothing", async () => {
  await render(<SpotPicker start={RATH} onConfirm={jest.fn()} onClose={jest.fn()} />);
  const map = await loadedMap();
  await act(async () => map.onFail());
  expect(screen.getByText(/The map could not load/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Confirm this spot" })).toBeDisabled();
});

it("offers a shop map only for a shop with a location", async () => {
  await render(<ShopMapButton point={{ lat: 0, lng: 0 }} name="Lost shop" />);
  expect(screen.queryByRole("button", { name: /Show map/ })).toBeNull();
  await render(<ShopMapButton point={RATH} name="Rath" />);
  await fireEvent.press(screen.getByRole("button", { name: "Show map of Rath" }));
  expect((await loadedMap()).center).toEqual(RATH);
  expect(screen.getByRole("button", { name: "Directions to Rath" })).toBeTruthy();
});

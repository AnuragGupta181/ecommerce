import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { FloatingBasket } from "@/components/navigation/floating-basket";

jest.mock("expo-router", () => ({ router: { navigate: jest.fn() } }));
jest.mock("@/hooks/use-cart", () => ({ useCartCount: () => ({ data: 0 }) }));
jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: {
    View: jest.requireActual("react-native").View,
    createAnimatedComponent: jest.fn((component) => component),
  },
  useAnimatedStyle: jest.fn(() => ({})),
  useReducedMotion: jest.fn(() => true),
  useSharedValue: jest.fn(),
}));

it("keeps the full basket tap area transparent and free of a rectangular shadow", async () => {
  await render(<FloatingBasket bottom={80} />);

  const button = screen.getByRole("button", { name: "Basket, 0 items" });
  const style = StyleSheet.flatten(button.props.style);

  expect(style).toMatchObject({ minWidth: 72, minHeight: 68 });
  expect(style.backgroundColor).toBeUndefined();
  expect(style.shadowColor).toBeUndefined();
  expect(style.boxShadow).toBeUndefined();
  expect(style.elevation).toBeUndefined();
});

import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { UpdateGate } from "@/components/ui/update-gate";
import { isOlderVersion } from "@/lib/app-version";

let mockMinimum: string | null | undefined;
jest.mock("@/hooks/use-catalog", () => ({ useSettings: () => ({ data: { minAppVersion: mockMinimum } }) }));
jest.mock("lucide-react-native", () => ({ Download: () => null }));
// The real screen and state view load Reanimated's native module, which Jest does not have.
jest.mock("@/components/ui/screen", () => ({ Screen: ({ children }: { children: unknown }) => children }));
jest.mock("@/components/ui/state-view", () => {
  const { Text: MockText } = jest.requireActual("react-native");
  return { EmptyState: ({ title }: { title: string }) => <MockText>{title}</MockText> };
});
jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { version: "1.2.0" } } }));

const gate = (
  <UpdateGate>
    <Text>store</Text>
  </UpdateGate>
);

describe("isOlderVersion", () => {
  it("compares numbers, not text", () => {
    expect(isOlderVersion("1.9.0", "1.10.0")).toBe(true);
    expect(isOlderVersion("1.10.0", "1.9.0")).toBe(false);
    expect(isOlderVersion("1.2.0", "1.2.0")).toBe(false);
  });

  it("never locks out an unreadable version", () => {
    expect(isOlderVersion("dev", "9.0.0")).toBe(false);
  });
});

describe("UpdateGate", () => {
  it("asks an outdated app to update", async () => {
    mockMinimum = "1.3.0";
    await render(gate);
    expect(screen.getByText("Please update the app")).toBeTruthy();
    expect(screen.queryByText("store")).toBeNull();
  });

  it("shows the store when the version is supported or no minimum is set", async () => {
    mockMinimum = null;
    await render(gate);
    expect(screen.getByText("store")).toBeTruthy();
  });
});

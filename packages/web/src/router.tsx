import { Show } from "@clerk/react";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from "@tanstack/react-router";
import { ThemeTestScreen } from "./screens/ThemeTestScreen.tsx";
import { SignedOutScreen } from "./screens/SignedOutScreen.tsx";

const RootLayout = () => (
  <>
    <Show when="signed-out">
      <SignedOutScreen />
    </Show>
    <Show when="signed-in">
      <Outlet />
    </Show>
  </>
);

const rootRoute = createRootRoute({ component: RootLayout });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: ThemeTestScreen,
});

const routeTree = rootRoute.addChildren([indexRoute]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

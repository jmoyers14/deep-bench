import { Show } from "@clerk/react";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from "@tanstack/react-router";
import { AddScheduleScreen } from "./screens/AddScheduleScreen.tsx";
import { AddTeamScreen } from "./screens/AddTeamScreen.tsx";
import { HomeScreen } from "./screens/HomeScreen.tsx";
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
  component: HomeScreen,
});

const teamRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/team",
  component: AddTeamScreen,
});

const scheduleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/schedule",
  component: AddScheduleScreen,
});

const routeTree = rootRoute.addChildren([indexRoute, teamRoute, scheduleRoute]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

import { createFileRoute } from "@tanstack/react-router";
import { UpcomingPage } from "../../features/recurring/UpcomingPage";

export const Route = createFileRoute("/harcamalar/gelecek")({
  component: UpcomingPage,
});

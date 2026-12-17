import { createFileRoute } from "@tanstack/react-router";
import { PageStub } from "../ui/PageStub";

export const Route = createFileRoute("/")({
  component: () => <PageStub title="Ana ekran" step={7} />,
});

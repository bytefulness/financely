import { createFileRoute } from "@tanstack/react-router";
import { PageStub } from "../../ui/PageStub";

export const Route = createFileRoute("/harcamalar/kategoriler")({
  component: () => <PageStub title="Kategoriler" step={4} />,
});

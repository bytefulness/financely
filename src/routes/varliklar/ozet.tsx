import { createFileRoute } from "@tanstack/react-router";
import { PageStub } from "../../ui/PageStub";

export const Route = createFileRoute("/varliklar/ozet")({
  component: () => <PageStub title="Varlık detayı" step={5} />,
});

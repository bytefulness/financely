import { createFileRoute } from "@tanstack/react-router";
import { PageStub } from "../../ui/PageStub";

export const Route = createFileRoute("/varliklar/hesap")({
  component: () => <PageStub title="Hesap hareketleri" step={5} />,
});

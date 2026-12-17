import { createFileRoute } from "@tanstack/react-router";
import { SummaryPage } from "../../features/assets/SummaryPage";

export const Route = createFileRoute("/varliklar/ozet")({ component: SummaryPage });

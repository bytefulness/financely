import { createFileRoute } from "@tanstack/react-router";
import { AccountPage } from "../../features/assets/AccountPage";

export const Route = createFileRoute("/varliklar/hesap")({ component: AccountPage });

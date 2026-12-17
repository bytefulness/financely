import { createFileRoute } from "@tanstack/react-router";
import { CategoriesPage } from "../../features/categories/CategoriesPage";

export const Route = createFileRoute("/harcamalar/kategoriler")({
  component: CategoriesPage,
});

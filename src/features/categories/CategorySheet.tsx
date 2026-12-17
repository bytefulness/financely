import { useState } from "react";
import { ZodError } from "zod";
import { CATEGORY_ICONS, RepoError, repo } from "../../db";
import { formatTL, parseTL } from "../../domain/money";
import type { Category } from "../../domain/schemas";
import { CATEGORY_ICON_LABELS, CategoryIcon } from "../../ui/categoryIcons";
import { ErrorText, FieldLabel, PrimaryButton, cx } from "../../ui/primitives";
import { Sheet } from "../../ui/Sheet";
import { undoable } from "../../ui/undoable";

export function CategorySheet({ open, category, onClose }: { open: boolean; category: Category | null; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={category ? "Kategoriyi düzenle" : "Yeni kategori"}>
      <CategoryForm key={category?.id ?? "new"} category={category} onDone={onClose} />
    </Sheet>
  );
}

function CategoryForm({ category, onDone }: { category: Category | null; onDone: () => void }) {
  const [name, setName] = useState(category?.name ?? "");
  const [icon, setIcon] = useState(category?.icon ?? "tag");
  const [budget, setBudget] = useState(category?.monthlyBudget ? formatTL(category.monthlyBudget).slice(1) : "");
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) return setError("Kategori adı boş olamaz.");
    let monthlyBudget: number | null = null;
    if (budget.trim()) {
      const k = parseTL(budget);
      if (k === null || k < 0) return setError("Bütçeyi ₺35.000 ya da 35000 gibi yaz.");
      monthlyBudget = k === 0 ? null : k;
    }
    try {
      await undoable(
        () => (category ? repo.updateCategory(category.id, { name: trimmed, icon, monthlyBudget }) : repo.addCategory({ name: trimmed, icon, monthlyBudget })),
        category ? "Kategori güncellendi" : "Kategori eklendi",
        "success",
      );
      onDone();
    } catch (e) {
      setError(e instanceof RepoError ? e.message : e instanceof ZodError ? "Ad en fazla 32 karakter olabilir." : "Kaydedilemedi.");
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor="cat-name">Ad</FieldLabel>
        <input
          id="cat-name"
          value={name}
          maxLength={32}
          autoFocus={!category}
          onChange={(e) => setName(e.target.value)}
          className="h-12 rounded-[16px] border border-line px-4 text-[16px] font-semibold outline-none focus:border-accent"
        />
      </div>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-label font-semibold text-muted">İkon</legend>
        <div className="grid grid-cols-6 gap-2">
          {CATEGORY_ICONS.map((k) => (
            <label
              key={k}
              className={cx(
                "flex h-11 cursor-pointer items-center justify-center rounded-[14px] has-focus-visible:outline-2 has-focus-visible:outline-accent",
                icon === k ? "bg-accent text-white" : "bg-accent-soft text-accent",
              )}
            >
              <input type="radio" name="icon" value={k} checked={icon === k} onChange={() => setIcon(k)} className="sr-only" aria-label={CATEGORY_ICON_LABELS[k]} />
              <CategoryIcon icon={k} />
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor="cat-budget">Aylık bütçe (isteğe bağlı)</FieldLabel>
        <span className="flex h-12 items-center gap-1.5 rounded-[16px] border border-line px-4 focus-within:border-accent">
          <span className="text-[17px] font-bold text-[#9A97AE]">₺</span>
          <input
            id="cat-budget"
            inputMode="decimal"
            placeholder="Bütçe yok"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-[16px] font-semibold outline-none"
          />
        </span>
      </div>

      <ErrorText>{error}</ErrorText>
      <PrimaryButton type="submit">Kaydet</PrimaryButton>
    </form>
  );
}

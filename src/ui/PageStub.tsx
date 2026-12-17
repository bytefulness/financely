import type { ReactNode } from "react";

/** Henüz yapılmamış ekranlar için yer tutucu. İlgili adımda kaldırılacak. */
export function PageStub({ title, step, children }: { title: string; step: number; children?: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-title">{title}</h1>
      <div className="rounded-card bg-surface p-5 shadow-soft">
        <p className="text-body text-muted">Bu ekran {step}. adımda yapılacak.</p>
        {children}
      </div>
    </section>
  );
}

import { db } from "./db";
import { createRepo } from "./repo";
import { createUndo } from "./undo";

export { db } from "./db";
export { RepoError, type Repo, type WithdrawalPreview } from "./repo";
export { CASH_ACCOUNT_ID, GOLD_ACCOUNT_ID, OTHER_CATEGORY_ID, PROFIT_ACCOUNT_ID, CATEGORY_ICONS, type CategoryIcon } from "./seed";

/** Uygulamanın yazma arayüzü. */
export const repo = createRepo(db);

/** Geri alma; uygulamada `ui/undoable.ts` üzerinden kullanılır. */
export const undoLog = createUndo(db);
export { UndoConflictError, type UndoToken } from "./undo";

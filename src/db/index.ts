import { db } from "./db";
import { createRepo } from "./repo";

export { db } from "./db";
export { RepoError, type Repo, type WithdrawalPreview } from "./repo";
export { GOLD_ACCOUNT_ID, OTHER_CATEGORY_ID, PROFIT_ACCOUNT_ID, CATEGORY_ICONS, type CategoryIcon } from "./seed";

/** Uygulamanın yazma arayüzü. */
export const repo = createRepo(db);

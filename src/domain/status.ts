/** Project lifecycle, in the order the list filter shows it. */
export const PROJECT_STATUSES = ["draft", "sent", "chosen", "scheduled"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

const FILTERING_COLUMN_MESSAGES: ReadonlySet<string> = new Set(["Update", "UpdateMultiple"]);

export const takesFilteringColumns = (message: string): boolean => FILTERING_COLUMN_MESSAGES.has(message);

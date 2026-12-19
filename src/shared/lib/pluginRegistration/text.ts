const collator = new Intl.Collator(undefined, { sensitivity: "base" });

export const compareText = (left: string, right: string): number => collator.compare(left, right);

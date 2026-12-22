import { type RegistrationGrouping } from "@/shared/types";

export const DEFAULT_GROUPING: RegistrationGrouping = "assembly";

export const GROUPINGS: readonly RegistrationGrouping[] = ["assembly", "table", "message"];

export const GROUPING_LABELS: Record<RegistrationGrouping, string> = {
	assembly: "By Assembly",
	table: "By Table",
	message: "By message",
};

export const toGrouping = (value: unknown): RegistrationGrouping => GROUPINGS.find((grouping) => grouping === value) ?? DEFAULT_GROUPING;

import { type WorkspaceId } from "@/shared/types";

export const WORKSPACE_PAGES: Record<WorkspaceId, string> = {
	"data-transporter": "/data-transporter.html",
	"plugin-traces": "/plugin-traces.html",
	"results-viewer": "/results-viewer.html",
	"security-tools": "/security-tools.html",
	"schema-tools": "/schema-tools.html",
	"query-builder": "/query-builder.html",
	"plugin-registration": "/plugin-registration.html",
};

export const WORKSPACE_LABELS: Record<WorkspaceId, string> = {
	"data-transporter": "Data Transporter",
	"plugin-traces": "Trace Viewer",
	"results-viewer": "Results Viewer",
	"security-tools": "Security Tools",
	"schema-tools": "Schema Tools",
	"query-builder": "Query Builder",
	"plugin-registration": "Plug-in Registration",
};

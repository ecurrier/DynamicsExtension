import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createContext, runInContext } from "node:vm";

import { type CommandArgs, type CommandEnvelope, type CommandName, type CommandResult } from "@/messaging/contract";

interface ShimWindow {
	fetch: typeof fetch;
	chrome?: {
		scripting: {
			executeScript: (injection: { args: [string, unknown] }) => Promise<{ result?: CommandEnvelope<unknown> }[]>;
		};
	};
}

export interface HarnessShim {
	fetch: typeof fetch;
	logs: string[];
	invoke: <N extends CommandName>(name: N, args: CommandArgs<N>) => Promise<CommandResult<N>>;
}

const SHIM_PATH = resolve(process.cwd(), "dev", "harness", "chrome-shim.js");

const quiet = (): void => undefined;

export const loadHarnessShim = ({ search = "" }: { search?: string } = {}): HarnessShim => {
	const logs: string[] = [];
	const window: ShimWindow = { fetch: () => Promise.reject(new Error("harness: the request is not a Web API request")) };
	const context = createContext({
		window,
		location: { search, href: `http://localhost/harness.html${search}` },
		console: { log: (...parts: unknown[]) => void logs.push(parts.map(String).join(" ")), info: quiet, warn: quiet, error: quiet },
		URL,
		URLSearchParams,
		Response,
		setTimeout,
	});
	runInContext(readFileSync(SHIM_PATH, "utf8"), context, { filename: SHIM_PATH });
	const scripting = window.chrome?.scripting;
	if (!scripting) {
		throw new Error("harness: the shim did not install chrome.scripting");
	}
	return {
		fetch: window.fetch,
		logs,
		invoke: async <N extends CommandName>(name: N, args: CommandArgs<N>): Promise<CommandResult<N>> => {
			const results = await scripting.executeScript({ args: [name, args ?? null] });
			const envelope = results[0]?.result;
			if (!envelope) {
				throw new Error(`harness: no answer for ${name}`);
			}
			if (!envelope.ok) {
				throw new Error(envelope.error.message);
			}
			return (envelope.value === undefined ? undefined : JSON.parse(JSON.stringify(envelope.value))) as CommandResult<N>;
		},
	};
};

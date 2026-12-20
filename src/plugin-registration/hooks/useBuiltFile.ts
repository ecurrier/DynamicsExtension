import { useState } from "react";

import { describeError, droppedFile, type FileHandleOwner, pickFile, type PickedFile, readFileFromHandle } from "@/shared/lib";
import { builtFileExtension, builtFileProblem } from "@/shared/lib/pluginRegistration";

const PICKERS: Record<FileHandleOwner, { id: string; description: string }> = {
	package: { id: "plugin-packages", description: "NuGet package" },
	assembly: { id: "plugin-assemblies", description: ".NET assembly" },
};

export interface BuiltFile {
	kind: FileHandleOwner;
	picked: PickedFile | null;
	problem: string | null;
	choose: () => void;
	drop: (transfer: DataTransfer) => void;
	reuse: (handle: FileSystemFileHandle) => void;
}

interface BuiltFileOptions {
	initial?: PickedFile | null;
	onPicked?: () => void;
}

const reusedFile = async (handle: FileSystemFileHandle): Promise<PickedFile> => {
	const file = await readFileFromHandle(handle);
	if (!file) {
		throw new Error(`Permission to read ${handle.name} was not granted.`);
	}
	return { file, handle };
};

export const useBuiltFile = (kind: FileHandleOwner, { initial = null, onPicked }: BuiltFileOptions = {}): BuiltFile => {
	const [picked, setPicked] = useState(initial);
	const [problem, setProblem] = useState<string | null>(null);

	const accept = async (pending: Promise<PickedFile | null>, failure?: string) => {
		try {
			const candidate = await pending;
			if (!candidate) {
				return;
			}
			const refused = builtFileProblem(kind, candidate.file.name);
			setProblem(refused);
			if (refused === null) {
				setPicked(candidate);
				onPicked?.();
			}
		} catch (error) {
			setProblem([failure, describeError(error)].filter((part) => part !== undefined).join(" "));
		}
	};

	return {
		kind,
		picked,
		problem,
		choose: () => void accept(pickFile({ ...PICKERS[kind], extensions: [builtFileExtension(kind)] })),
		drop: (transfer) => void accept(droppedFile(transfer)),
		reuse: (handle) => void accept(reusedFile(handle), `${handle.name} could not be read. Choose the file again.`),
	};
};

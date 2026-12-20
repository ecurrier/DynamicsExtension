import { queryOptions, skipToken, useQuery } from "@tanstack/react-query";

import { readPackageIdentity } from "@/shared/lib/nupkg";

const fileNumbers = new WeakMap<File, number>();

let filesSeen = 0;

const fileNumber = (file: File): number => {
	const known = fileNumbers.get(file);
	if (known !== undefined) {
		return known;
	}
	filesSeen += 1;
	fileNumbers.set(file, filesSeen);
	return filesSeen;
};

export const packageIdentityQuery = (file: File | null) =>
	queryOptions({
		queryKey: ["packageIdentity", file ? fileNumber(file) : null],
		queryFn: file ? async () => readPackageIdentity(new Uint8Array(await file.arrayBuffer())) : skipToken,
		networkMode: "always",
		staleTime: Infinity,
		gcTime: 0,
		retry: false,
	});

export const usePackageIdentity = (file: File | null) => useQuery(packageIdentityQuery(file));

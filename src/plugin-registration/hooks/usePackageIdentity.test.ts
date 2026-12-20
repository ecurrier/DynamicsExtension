import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { nuspecOf, zipFile } from "@/test/zipFile";

import { packageIdentityQuery } from "./usePackageIdentity";

const packageFile = async (id: string): Promise<File> => {
	const { bytes } = await zipFile([{ name: `${id}.nuspec`, content: nuspecOf({ id, version: "1.0.0" }) }]);
	return new File([bytes.slice()], "Same.1.0.0.nupkg", { lastModified: 1 });
};

describe("packageIdentityQuery", () => {
	it("keeps two files apart that have the same name, size and time", async () => {
		const [first, second] = await Promise.all([packageFile("Contoso.A"), packageFile("Contoso.B")]);
		expect(packageIdentityQuery(first).queryKey).toEqual(packageIdentityQuery(first).queryKey);
		expect(packageIdentityQuery(first).queryKey).not.toEqual(packageIdentityQuery(second).queryKey);
	});

	it("never shows the facts of the first file when a second one is chosen at once", async () => {
		const [quick, fast] = await Promise.all([packageFile("Contoso.A"), packageFile("Contoso.B")]);
		let finishFirst = (): void => undefined;
		const held = new Promise<void>((resolve) => {
			finishFirst = resolve;
		});
		const bytes = await quick.arrayBuffer();
		Object.defineProperty(quick, "arrayBuffer", { value: () => held.then(() => bytes) });
		const client = new QueryClient();
		const observer = new QueryObserver(client, packageIdentityQuery(quick));
		const ids: string[] = [];
		const settled = new Promise<void>((resolve) => {
			observer.subscribe(({ data }) => {
				if (data) {
					ids.push(data.id);
					resolve();
				}
			});
		});
		observer.setOptions(packageIdentityQuery(fast));
		expect(observer.getCurrentResult().data).toBeUndefined();
		await settled;
		finishFirst();
		await held;
		await new Promise((resolve) => setImmediate(resolve));
		expect(new Set(ids)).toEqual(new Set(["Contoso.B"]));
		expect(observer.getCurrentResult().data?.id).toBe("Contoso.B");
	});

	it("fails with the sentence of the reader", async () => {
		const text = new File(["not a package"], "text.nupkg");
		await expect(new QueryClient().fetchQuery(packageIdentityQuery(text))).rejects.toThrow("The file is not a ZIP archive");
	});
});

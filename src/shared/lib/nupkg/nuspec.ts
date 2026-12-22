import { type SyntaxNode, type Tree } from "@lezer/common";
import { parser } from "@lezer/xml";

import { decodeXmlReference } from "../xmlReferences";
import { PackageFileError } from "./errors";

export interface NuspecIdentity {
	id: string;
	version: string;
}

const badNuspec = (problem: string): PackageFileError => new PackageFileError("badNuspec", `The .nuspec file in the Package ${problem}.`);

const localName = (source: string, element: SyntaxNode): string => {
	const tagName = element.firstChild?.getChild("TagName");
	const name = tagName ? source.slice(tagName.from, tagName.to) : "";
	return name.slice(name.indexOf(":") + 1);
};

const childElement = (source: string, parent: SyntaxNode, name: string): SyntaxNode | undefined =>
	parent.getChildren("Element").find((element) => localName(source, element) === name);

const textOf = (source: string, element: SyntaxNode): string => {
	let text = "";
	for (let node = element.firstChild; node; node = node.nextSibling) {
		const raw = source.slice(node.from, node.to);
		if (node.name === "Text") {
			text += raw;
		} else if (node.name === "Cdata") {
			text += raw.slice("<![CDATA[".length, -"]]>".length);
		} else if (node.name === "EntityReference" || node.name === "CharacterReference") {
			const value = decodeXmlReference(raw.slice(1, -1));
			if (value === undefined) {
				throw badNuspec(`has an unknown reference, ${raw}`);
			}
			text += value;
		}
	}
	return text.trim();
};

const isWellFormed = (tree: Tree): boolean => {
	let wellFormed = true;
	tree.iterate({
		enter: ({ type, name }) => {
			if (type.isError || name === "MismatchedCloseTag") {
				wellFormed = false;
			}
			return wellFormed;
		},
	});
	return wellFormed;
};

export const parseNuspec = (source: string): NuspecIdentity => {
	const tree = parser.parse(source);
	const root = tree.topNode.getChild("Element");
	if (!root || !isWellFormed(tree)) {
		throw badNuspec("is not valid XML");
	}
	const metadata = childElement(source, root, "metadata");
	const valueOf = (name: string): string => {
		const element = metadata ? childElement(source, metadata, name) : undefined;
		return element ? textOf(source, element) : "";
	};
	const identity = { id: valueOf("id"), version: valueOf("version") };
	if (identity.id === "") {
		throw badNuspec("has no id");
	}
	if (identity.version === "") {
		throw badNuspec("has no version");
	}
	return identity;
};

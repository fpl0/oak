import { expect, test } from "bun:test";
import { parseMdx } from "./mdx.ts";

test("prose tables keep the header and code values in reading order without Markdown separators", () => {
  const { text } = parseMdx(`<Step id="S3">
Compare these.

| Half steps | Name | In code |
|---|---|---|
| 4 | major 3rd | \`"3M"\` |

Leave a \`~\` rest.
</Step>`);
  expect(text.S3).toBe('Compare these. Half steps Name In code 4 major 3rd "3M" Leave a ~ rest.');
});

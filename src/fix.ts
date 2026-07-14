import { appendFile, readFile } from "node:fs/promises";

function lineEnding(content: string): "\n" | "\r\n" {
  return content.includes("\r\n") ? "\r\n" : "\n";
}

export async function fixMissingVariables(filePath: string, names: string[]): Promise<string[]> {
  const variables = [...new Set(names)].sort((a, b) => a.localeCompare(b));
  if (variables.length === 0) {
    return [];
  }

  const content = await readFile(filePath, "utf8");
  const eol = lineEnding(content);
  let prefix = "";
  if (content.length > 0 && !content.endsWith(eol)) {
    prefix = `${eol}${eol}`;
  } else if (content.length > 0 && !content.endsWith(`${eol}${eol}`)) {
    prefix = eol;
  }

  const entries = variables.map((name) => `${name}=`).join(eol);
  await appendFile(filePath, `${prefix}# Added by envdript${eol}${entries}${eol}`, "utf8");
  return variables;
}

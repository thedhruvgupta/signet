import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const web = new URL("../web/", import.meta.url);
const requireFromWeb = createRequire(new URL("package.json", web));
const ts = requireFromWeb("typescript");
const expectedGuideCount = 26;

function* nodes(root) {
  if (!root) return;
  yield root;
  for (const child of root.getChildren()) yield* nodes(child);
}

function source(file) {
  return ts.createSourceFile(file, readFileSync(new URL(`src/${file}`, web), "utf8"), ts.ScriptTarget.Latest, true);
}

function declaration(scope, name) {
  return [...nodes(scope)].find((node) => ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name);
}

function returned(fn) {
  const body = fn?.body;
  return body && ts.isBlock(body) ? body.statements.find(ts.isReturnStatement)?.expression : body;
}

function mappedCallback(scope, name) {
  return [...nodes(scope)].find((node) => ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
    && node.expression.name.text === "map" && node.expression.expression.getText() === name)?.arguments[0];
}

function element(scope, name) {
  return [...nodes(scope)].find((node) => ts.isJsxElement(node) && node.openingElement.tagName.getText() === name);
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

function verifyGuide() {
  const app = source("main.tsx");
  const nav = element(app, "nav");
  expect([...nodes(nav)].some((node) => ts.isJsxAttribute(node) && node.name.getText() === "href"
    && node.initializer?.text === "#/docs"), "main navigation is missing the Docs link");
  const route = declaration(app, "docs")?.initializer;
  const main = element(app, "main");
  expect(route && ts.isBinaryExpression(route) && route.left.getText() === "route"
    && route.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken && route.right.text === "docs"
    && [...nodes(main)].some((node) => ts.isBinaryExpression(node) && node.left.getText() === "docs"
      && node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
      && ts.isJsxSelfClosingElement(node.right) && node.right.tagName.getText() === "DocsScreen"),
    "the Docs route must render DocsScreen");

  const catalog = source("catalog.ts");
  const groups = declaration(catalog, "groups")?.initializer;
  const catalogGroups = groups && ts.isAsExpression(groups) ? groups.expression : groups;
  expect(catalogGroups && ts.isArrayLiteralExpression(catalogGroups), "catalog groups must list the checks");
  const catalogIds = catalogGroups.elements.flatMap((group) => {
    const jobs = group.properties?.find((property) => property.name?.getText() === "jobs")?.initializer;
    expect(jobs && ts.isArrayLiteralExpression(jobs), "catalog group must list its checks");
    return jobs.elements.map((job) => {
      const id = job.elements?.[0];
      expect(id && ts.isStringLiteral(id) && id.text, "catalog check is missing its ID");
      return id.text;
    });
  });
  const uniqueCatalogIds = new Set(catalogIds);
  expect(catalogIds.length === expectedGuideCount && uniqueCatalogIds.size === expectedGuideCount,
    `expected ${expectedGuideCount} distinct catalog checks, found ${uniqueCatalogIds.size} across ${catalogIds.length} rows`);

  const docs = source("DocsScreen.tsx");
  const guide = declaration(docs, "checkGuide")?.initializer;
  expect(guide && ts.isObjectLiteralExpression(guide), "Docs is missing the check guide");
  const guideIds = new Set();
  const entryText = [new Set(), new Set()];
  for (const entry of guide.properties) {
    expect(ts.isPropertyAssignment(entry), "each guide entry needs a check ID and two pieces of copy");
    const id = entry.name.text;
    expect(uniqueCatalogIds.has(id), `Docs has a guide for an unknown check: ${id}`);
    expect(!guideIds.has(id), `Docs has duplicate guides for ${id}`);
    guideIds.add(id);

    const { initializer } = entry;
    expect(ts.isArrayLiteralExpression(initializer) && initializer.elements.length === 2,
      `${id}: guide must give an instruction and an example result`);
    const copy = initializer.elements.map((part) => ts.isStringLiteralLike(part) ? part.text.trim() : "");
    for (const [index, label] of ["instruction", "example result"].entries()) {
      const normalized = copy[index].toLowerCase().replace(/\s+/g, " ");
      expect(/\p{L}/u.test(normalized) && !/^(?:todo|tbd|placeholder|coming soon|lorem ipsum)\b/.test(normalized),
        `${id}: guide is missing a usable ${label}`);
      expect(!entryText[index].has(normalized), `${id}: guide repeats another check's ${label}`);
      entryText[index].add(normalized);
    }
    expect(copy[0] !== copy[1], `${id}: guide instruction and example result must differ`);
  }
  const missing = catalogIds.filter((id) => !guideIds.has(id));
  expect(missing.length === 0, `Docs is missing guides for ${missing.join(", ")}`);

  const screen = docs.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "DocsScreen");
  const article = element(returned(screen), "article");
  expect(element(article, "h1")?.getText().includes("How to use Signet"), "Docs is missing its guide heading");
  const jobRows = mappedCallback(returned(mappedCallback(article, "groups")), "jobs");
  const details = element(returned(jobRows), "details");
  expect(element(details, "summary")?.children.some((child) => ts.isJsxExpression(child) && child.expression?.getText() === "name"),
    "each catalog check must render an expandable guide with its name");

  const guideCopy = [...nodes(jobRows?.body)].find((node) => ts.isVariableDeclaration(node)
    && node.initializer && ts.isElementAccessExpression(node.initializer)
    && node.initializer.expression.getText() === "checkGuide" && node.initializer.argumentExpression.getText() === "id");
  expect(guideCopy && ts.isArrayBindingPattern(guideCopy.name) && guideCopy.name.elements.length === 2,
    "expandable guides must use the matching check's instruction and result");
  const paragraphs = [...nodes(details)].filter((node) => ts.isJsxElement(node) && node.openingElement.tagName.getText() === "p");
  for (const [index, part] of guideCopy.name.elements.entries()) {
    expect(ts.isBindingElement(part) && paragraphs.some((paragraph) => paragraph.children.some((child) =>
      ts.isJsxExpression(child) && child.expression?.getText() === part.name.getText())),
      `expandable guides must display the ${index === 0 ? "instruction" : "example result"}`);
  }
  const jobLink = [...nodes(details)].find((node) => ts.isJsxAttribute(node) && node.name.getText() === "href");
  const href = jobLink?.initializer?.expression;
  const jobId = href?.templateSpans?.[0]?.expression;
  expect(href?.head?.text === "#/jobs/" && href.templateSpans.length === 1 && href.templateSpans[0].literal.text === ""
    && jobId && ts.isCallExpression(jobId) && jobId.expression.getText() === "encodeURIComponent"
    && jobId.arguments[0]?.getText() === "id", "each expandable guide must link to its check");
  expect([...nodes(article)].some((node) => ts.isJsxAttribute(node) && node.name.getText() === "href"
    && node.initializer?.text === "#/marks") && article.getText().includes("already allowed to hear"),
    "Docs must explain Copy marks and link to the tool");
}

try {
  verifyGuide();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const typecheck = spawnSync(process.execPath, [requireFromWeb.resolve("typescript/bin/tsc"), "--noEmit"], {
  cwd: fileURLToPath(web),
  encoding: "utf8",
});
if (typecheck.status !== 0) {
  console.error(typecheck.error?.message ?? `${typecheck.stdout}${typecheck.stderr}`);
  process.exit(typecheck.status ?? 1);
}

console.log("docs tab verification passed");

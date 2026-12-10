import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const requireFromWeb = createRequire(new URL("../web/package.json", import.meta.url));
const ts = requireFromWeb("typescript");
const ids = process.argv.slice(2);
if (!ids.length) {
  console.error("pass feature ids");
  process.exit(1);
}

function source(file) {
  const path = new URL(`../web/src/${file}`, import.meta.url);
  const tree = ts.createSourceFile(file, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true);
  if (tree.parseDiagnostics.length) {
    throw new Error(`${file}: ${ts.flattenDiagnosticMessageText(tree.parseDiagnostics[0].messageText, " ")}`);
  }
  return tree;
}

function* nodes(root) {
  if (!root) return;
  yield root;
  for (const child of root.getChildren()) yield* nodes(child);
}

function imports(tree, module) {
  return new Map(tree.statements.flatMap((statement) => {
    if (!ts.isImportDeclaration(statement) || statement.moduleSpecifier.text !== module) return [];
    const bindings = statement.importClause?.namedBindings;
    if (statement.importClause?.isTypeOnly || !bindings || !ts.isNamedImports(bindings)) return [];
    return bindings.elements.filter((item) => !item.isTypeOnly)
      .map(({ propertyName, name }) => [(propertyName ?? name).text, name.text]);
  }));
}

function tag(node) {
  if (ts.isJsxElement(node)) return node.openingElement.tagName.getText();
  if (ts.isJsxSelfClosingElement(node)) return node.tagName.getText();
}

function prop(element, name) {
  const attributes = (element?.openingElement ?? element)?.attributes?.properties ?? [];
  const value = attributes.find((item) => ts.isJsxAttribute(item) && item.name.getText() === name)?.initializer;
  return value && ts.isJsxExpression(value) ? value.expression : value;
}

function namedFunction(statements, name) {
  return statements.find((statement) => ts.isFunctionDeclaration(statement) && statement.name?.text === name);
}

function returnedElements(fn) {
  return fn?.body?.statements.filter(ts.isReturnStatement).flatMap((statement) => [...nodes(statement.expression)]) ?? [];
}

function calls(root, name) {
  if (!name) return [];
  return [...nodes(root)].filter((node) => ts.isCallExpression(node) && node.expression.getText() === name);
}

function displays(element, name) {
  return [...nodes(element)].some((node) => ts.isJsxExpression(node) && node.expression?.getText() === name);
}

function isExported(node) {
  return node?.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);
}

function isDiagram(node) {
  return tag(node) === "svg" && node.children?.some((child) => Boolean(tag(child)) || ts.isJsxExpression(child));
}

function verifySharedLayout() {
  const tree = source("ui/CheckLayout.tsx");
  const returned = returnedElements(namedFunction(tree.statements, "CheckLayout"));
  const form = returned.find((node) => tag(node) === "form");
  const buttonName = imports(tree, "@heroui/react").get("Button");
  const submit = buttonName && [...nodes(form)].find((node) => tag(node) === buttonName && prop(node, "type")?.text === "submit");
  if (prop(form, "onSubmit")?.getText() !== "onSubmit" || !displays(form, "children") || !displays(submit, "action")) {
    throw new Error("CheckLayout: form must render the controls and labeled HeroUI button and forward onSubmit");
  }
  const resultName = imports(tree, "../ResultPanel").get("ResultPanel");
  const panel = resultName && returned.find((node) => tag(node) === resultName);
  const attributes = (panel?.openingElement ?? panel)?.attributes.properties ?? [];
  if (!attributes.some((item) => ts.isJsxSpreadAttribute(item) && item.expression.getText() === "result")) {
    throw new Error("CheckLayout: result props must reach ResultPanel");
  }
}

function verifyFeature(id) {
  const tree = source(`features/${id}.tsx`);
  const problems = [];
  const hasId = tree.statements.filter(ts.isVariableStatement).filter(isExported).some((statement) =>
    statement.declarationList.declarations.some(({ name, initializer }) =>
      name.getText() === "featureId" && initializer && ts.isStringLiteral(initializer) && initializer.text === id));
  if (!hasId) problems.push("export the matching featureId");

  const screen = namedFunction(tree.statements, "FeatureScreen");
  if (!isExported(screen)) problems.push("export FeatureScreen");
  const layoutName = imports(tree, "../ui/CheckLayout").get("CheckLayout");
  const layout = layoutName && returnedElements(screen).find((node) => tag(node) === layoutName);
  if (!layout) problems.push("return CheckLayout");

  const controls = [...imports(tree, "@heroui/react"), ...imports(tree, "../ui/CheckControls")];
  const controlNames = new Set(controls.map(([, name]) => name));
  if (!layout?.children?.some((child) => [...nodes(child)].some((node) => controlNames.has(tag(node)) && prop(node, "onChange")))) {
    problems.push("render a HeroUI input or shared check control with a change handler");
  }

  const hookName = imports(tree, "../useRequest").get("useRequest");
  const request = calls(screen, hookName).find((call) => ts.isVariableDeclaration(call.parent));
  const binding = request?.parent.name;
  const requestNames = new Map(binding && ts.isObjectBindingPattern(binding)
    ? binding.elements.map(({ propertyName, name }) => [(propertyName ?? name).getText(), name.getText()])
    : []);
  const submit = prop(layout, "onSubmit");
  const localFunctions = screen?.body?.statements ?? [];
  const handler = submit && (ts.isIdentifier(submit) ? namedFunction(localFunctions, submit.text) : submit);
  const handlers = [handler, ...localFunctions.filter(ts.isFunctionDeclaration)
    .filter((fn) => calls(handler, fn.name?.text).length > 0)];
  const runJob = imports(tree, "../api").get("runJob");
  const submitsJob = handlers.some((fn) => calls(fn, requestNames.get("run")).some(({ arguments: [callback] }) => {
    const signal = callback?.parameters?.[0]?.name.getText();
    return signal && calls(callback, runJob).some((call) => call.arguments[2]?.getText() === signal);
  }));
  if (!submitsJob) problems.push("connect form submit to runJob with a request signal");

  if (!requestNames.has("load") || prop(layout, "load")?.getText() !== requestNames.get("load")) {
    problems.push("pass request state to the result panel");
  }
  const answer = prop(layout, "answer");
  if (!answer || ts.isLiteralExpression(answer) || /^(?:null|undefined|true|false)$/.test(answer.getText())) {
    problems.push("pass a dynamic answer to the result panel");
  }
  const chart = [...nodes(prop(layout, "chart"))];
  if (!chart.some((node) => {
    const name = tag(node);
    return isDiagram(node) || (name && returnedElements(namedFunction(tree.statements, name)).some(isDiagram));
  })) problems.push("pass an SVG diagram to the result panel");

  if (problems.length) throw new Error(`${id}: ${problems.join(", ")}`);
}

try {
  verifySharedLayout();
  for (const id of ids) verifyFeature(id);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

console.log("feature verification passed");

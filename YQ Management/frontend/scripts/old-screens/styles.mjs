/**
 * After the build: writes a flattened copy (`name.old.css`) of every
 * stylesheet for browsers without cascade layers. `browser.js` adds them.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform } from 'lightningcss';
import postcss from 'postcss';

const TARGETS = { chrome: 66 << 16, safari: 13 << 16 };

/** Sides named by reading direction (2020 and later). Every language we offer reads left to right. */
const SIDES = {
  inset: ['top', 'right', 'bottom', 'left'],
  'inset-inline': ['left', 'right'],
  'inset-block': ['top', 'bottom'],
  'inset-inline-start': ['left'],
  'inset-inline-end': ['right'],
};
for (const box of ['margin', 'padding']) {
  SIDES[`${box}-inline`] = [`${box}-left`, `${box}-right`];
  SIDES[`${box}-block`] = [`${box}-top`, `${box}-bottom`];
  SIDES[`${box}-inline-start`] = [`${box}-left`];
  SIDES[`${box}-inline-end`] = [`${box}-right`];
}

/** `:where(x)` came in 2021. Without it the rule only gets a bit stronger. */
export function withoutWhere(selector) {
  let out = selector;
  for (let at = out.indexOf(':where('); at !== -1; at = out.indexOf(':where(', at)) {
    let depth = 1;
    let end = at + 7;
    while (depth > 0 && end < out.length) {
      if (out[end] === '(') depth += 1;
      else if (out[end] === ')') depth -= 1;
      end += 1;
    }
    const inner = out.slice(at + 7, end - 1);
    const many = /,(?![^([]*[)\]])/.test(inner);
    out = out.slice(0, at) + (many ? `:-webkit-any(${inner})` : inner) + out.slice(end);
  }
  return out;
}

export function flatten(css) {
  const root = postcss.parse(css);

  // Without layers the later rule wins, so what stood outside goes last.
  const outside = [];
  root.each((node) => {
    const layered = node.type === 'atrule' && node.name === 'layer';
    if (!layered && !(node.type === 'atrule' && ['charset', 'import', 'property'].includes(node.name))) {
      outside.push(node);
    }
  });
  outside.forEach((node) => root.append(node));

  root.walkAtRules('layer', (rule) => {
    if (rule.nodes) rule.replaceWith(rule.nodes);
    else rule.remove();
  });
  // Tailwind's starting values for browsers without @property hide behind a test for others.
  root.walkAtRules('supports', (rule) => {
    if (rule.params.includes('-webkit-hyphens')) rule.replaceWith(rule.nodes);
  });
  root.walkRules((rule) => {
    if (rule.selector.includes(':where(')) rule.selector = withoutWhere(rule.selector);
  });
  root.walkDecls((decl) => {
    const sides = SIDES[decl.prop];
    if (sides) {
      const values = postcss.list.space(decl.value);
      sides.forEach((prop, i) => {
        const value = values[i] ?? values[i - 2] ?? values[0];
        decl.cloneBefore({ prop, value });
      });
      decl.remove();
      return;
    }
    if (/\d[ds]vh\b/.test(decl.value)) {
      decl.cloneBefore({ value: decl.value.replace(/(\d)[ds]vh\b/g, '$1vh') });
    }
    // Moving and scaling have their own properties since 2022.
    if (decl.prop === 'translate' && decl.value !== 'none') {
      const [x, y = '0'] = postcss.list.space(decl.value);
      decl.cloneBefore({ prop: 'transform', value: `translate(${x}, ${y})` });
    }
    if (decl.prop === 'scale' && decl.value !== 'none') {
      decl.cloneBefore({ prop: 'transform', value: `scale(${postcss.list.space(decl.value).join(', ')})` });
    }
    if (decl.prop === 'rotate' && decl.value !== 'none') {
      decl.cloneBefore({ prop: 'transform', value: `rotate(${decl.value})` });
    }
  });

  return transform({
    filename: 'old.css',
    code: Buffer.from(root.toString()),
    targets: TARGETS,
    minify: true,
    errorRecovery: true,
  }).code.toString();
}

function cssFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return name.endsWith('.css') && !name.endsWith('.old.css') ? [path] : [];
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = cssFiles(join(process.cwd(), '.next/static/css'));
  for (const file of files) writeFileSync(file.replace(/\.css$/, '.old.css'), flatten(readFileSync(file, 'utf8')));
  if (files.length === 0) throw new Error('No stylesheets found: older screens would be unstyled.');
  console.log(`Wrote ${files.length} stylesheets for older screens`);
}

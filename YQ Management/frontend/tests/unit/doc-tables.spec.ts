import { test, expect } from '@playwright/test';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { MDXRemote } from 'next-mdx-remote';
import { docPaths, getDocBySlug } from '../../src/lib/docs';
import { serializeDoc } from '../../src/lib/mdx';

const PLAIN = Object.fromEntries(
  ['Callout', 'Mermaid', 'VersionHistory', 'RelatedDocs', 'ContactEmail', 'SiteAddress'].map((n) => [n, () => null]),
);

test('every published document renders, with its tables as tables', async () => {
  for (const slug of docPaths()) {
    const doc = getDocBySlug(slug)!;
    const html = renderToStaticMarkup(createElement(MDXRemote, { ...(await serializeDoc(doc.content)), components: PLAIN }));
    const written = doc.content.replace(/```[\s\S]*?```/g, '').match(/^\|[\s:|-]+\|\s*$/gm)?.length ?? 0;
    expect([slug.join('/'), html.match(/<table>/g)?.length ?? 0]).toEqual([slug.join('/'), written]);
  }
});

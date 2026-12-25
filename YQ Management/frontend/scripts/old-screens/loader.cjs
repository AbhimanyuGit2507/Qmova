/**
 * Rewrites browser code in the JavaScript that smart TVs and older tablets
 * understand. Next only does this for our own files, and one modern line in a
 * package is enough to stop the whole page there.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- webpack loads this file itself
const esbuild = require('esbuild');

const TARGET = ['chrome66', 'safari13'];

module.exports = function oldScreensLoader(source, map) {
  const done = this.async();
  esbuild
    .transform(source, {
      target: TARGET,
      // Safari 13 only has a rare fault in it, which esbuild cannot work around.
      supported: { destructuring: true },
      loader: 'js',
      sourcemap: this.sourceMap ? 'external' : false,
      sourcefile: this.resourcePath,
      legalComments: 'inline',
      logLevel: 'silent',
    })
    .then((out) => done(null, out.code, out.map ? JSON.parse(out.map) : map))
    .catch(done);
};

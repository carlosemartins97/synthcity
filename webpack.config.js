const fs = require('fs');
const path = require('path');

// Zero-dependency DX plugin: automatically updates dist/main.<hash>.js in index.html on every build
class UpdateIndexHtmlPlugin {
  apply(compiler) {
    compiler.hooks.done.tap('UpdateIndexHtmlPlugin', (stats) => {
      const assets = stats.toJson({ all: false, assets: true }).assets || [];
      const mainAsset = assets.find((a) => /^main\.[a-f0-9]+\.js$/.test(a.name));
      if (!mainAsset) return;

      const indexPath = path.resolve(__dirname, 'index.html');
      const html = fs.readFileSync(indexPath, 'utf8');
      const updated = html.replace(/dist\/main\.[a-f0-9]+\.js/, `dist/${mainAsset.name}`);
      if (updated !== html) {
        fs.writeFileSync(indexPath, updated, 'utf8');
        console.log(`[UpdateIndexHtmlPlugin] Updated index.html -> dist/${mainAsset.name}`);
      }
    });
  }
}

module.exports = {
  entry: './src/index.js',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'main.[contenthash].js',
    clean: true
  },
  plugins: [
    new UpdateIndexHtmlPlugin()
  ]
};

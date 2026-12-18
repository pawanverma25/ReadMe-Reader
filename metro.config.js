const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Allow local PDF.js static assets (.asset, .css) to be bundled by Metro without transpilation
config.resolver.assetExts = [...(config.resolver.assetExts || []), 'asset', 'css'];

// Configure Terser to strip console logs and optimize production bundles
config.transformer.minifierConfig = {
  ...config.transformer.minifierConfig,
  compress: {
    ...config.transformer.minifierConfig?.compress,
    drop_console: true,
  },
};

module.exports = config;

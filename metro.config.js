const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Allow local PDF.js static assets (.asset, .css) to be bundled by Metro without transpilation
config.resolver.assetExts = [...(config.resolver.assetExts || []), 'asset', 'css'];

// Configure Terser to strip verbose console logs while preserving errors/warnings for in-app diagnostics
config.transformer.minifierConfig = {
  ...config.transformer.minifierConfig,
  compress: {
    ...config.transformer.minifierConfig?.compress,
    pure_funcs: ['console.log', 'console.debug', 'console.info'],
  },
};

module.exports = config;

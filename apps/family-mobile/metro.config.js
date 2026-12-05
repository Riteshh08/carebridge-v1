const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');
const rootOrigin = path.join(monorepoRoot, 'package.json');

const config = getDefaultConfig(projectRoot);
config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const isReactPackage =
    moduleName === 'react' ||
    moduleName.startsWith('react/') ||
    moduleName === 'react-dom' ||
    moduleName.startsWith('react-dom/');

  const effectiveContext = isReactPackage
    ? { ...context, originModulePath: rootOrigin }
    : context;

  if (defaultResolveRequest) {
    return defaultResolveRequest(effectiveContext, moduleName, platform);
  }
  return effectiveContext.resolveRequest(effectiveContext, moduleName, platform);
};

module.exports = config;

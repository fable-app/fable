const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Configure monorepo
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

// React Navigation keeps its state in a React context, so the demo and the SDK
// must share one copy. npm installs one for each workspace.
const demoEntry = path.join(projectRoot, 'index.js');
config.resolver.resolveRequest = (context, moduleName, platform) =>
  context.resolveRequest(
    /^@react-navigation\/(native|stack)$/.test(moduleName)
      ? { ...context, originModulePath: demoEntry }
      : context,
    moduleName,
    platform
  );

module.exports = config;

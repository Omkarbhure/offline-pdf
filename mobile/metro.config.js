const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const exclusionList = require('metro-config/src/defaults/exclusionList');

const defaultConfig = getDefaultConfig(__dirname);

const config = {
  resolver: {
    blockList: exclusionList([
      /.*\/@react-native\/gradle-plugin\/.*\/build(\/.*)?/,
      /.*\/android\/app\/build(\/.*)?/,
      /.*\/android\/build(\/.*)?/,
    ]),
  },
};

module.exports = mergeConfig(defaultConfig, config);

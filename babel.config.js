module.exports = function babelConfig(api) {
  api.cache(true);

  return {
    presets: [
      // `jsxImportSource: 'nativewind'` is what lets `className` work on RN
      // primitives without wrapping every component.
      ['babel-preset-expo', { jsxImportSource: 'nativewind' }],
      'nativewind/babel',
    ],
    plugins: [
      // Reanimated 4 moved its worklet transform into react-native-worklets.
      // babel-preset-expo does not add it, and it must stay last.
      'react-native-worklets/plugin',
    ],
  };
};

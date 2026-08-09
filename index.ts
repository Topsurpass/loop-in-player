import { registerRootComponent } from 'expo';
import { Platform } from 'react-native';

/**
 * Entry point.
 *
 * On native this is the usual one-liner. On web there is an ordering
 * constraint: `@shopify/react-native-skia` binds its API to `global.CanvasKit`
 * the first time its module is evaluated, and importing `App` pulls Skia in
 * through the player screen. If CanvasKit is not there yet, every Skia call
 * binds to undefined and the player screen renders blank.
 *
 * So `App` is imported dynamically, after CanvasKit is up. A static
 * `import App from './App'` would be hoisted above this and reintroduce the bug.
 */
if (Platform.OS === 'web') {
  void (async () => {
    const { prepareSkia } = await import('./src/lib/skia/prepareSkia');
    await prepareSkia();
    const { default: App } = await import('./App');
    registerRootComponent(App);
  })();
} else {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const App = require('./App').default;
  registerRootComponent(App);
}

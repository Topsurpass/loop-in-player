/**
 * Gate tests only: pure TypeScript, node environment, no React Native runtime.
 *
 * Every module under test here is deliberately free of RN imports, which is
 * what keeps this suite deterministic and fast enough to run on every commit.
 * Anything that needs a device belongs in an E2E suite, not this one.
 */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  // The store cascade tests exercise real Zustand stores, which reach for
  // AsyncStorage through the persist middleware. The package ships an in-memory
  // mock for exactly this.
  moduleNameMapper: {
    '^@react-native-async-storage/async-storage$':
      '<rootDir>/node_modules/@react-native-async-storage/async-storage/jest/async-storage-mock.js',
  },
  testMatch: ['**/__tests__/**/*.test.ts'],
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      {
        tsconfig: {
          module: 'commonjs',
          target: 'es2021',
          lib: ['es2021'],
          strict: true,
          esModuleInterop: true,
          resolveJsonModule: true,
          skipLibCheck: true,
          types: ['jest', 'node'],
        },
      },
    ],
  },
  collectCoverageFrom: ['src/services/loop-engine/**/*.ts', 'src/lib/utils/**/*.ts'],
};

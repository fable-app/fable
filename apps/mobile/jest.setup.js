/* eslint-env jest */
// Tests run without a database
jest.mock("expo-sqlite", () => ({
  openDatabaseSync: () => ({
    execSync: () => {},
    runSync: () => {},
    getFirstSync: () => null,
    getAllSync: () => [],
  }),
}));

import * as migration_20261201_105107_initial from './20261201_105107_initial';

export const migrations = [
  {
    up: migration_20261201_105107_initial.up,
    down: migration_20261201_105107_initial.down,
    name: '20261201_105107_initial'
  },
];

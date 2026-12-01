import * as migration_20261201_105107_initial from './20261201_105107_initial';
import * as migration_20261201_112900_two_step_login from './20261201_112900_two_step_login';

export const migrations = [
  {
    up: migration_20261201_105107_initial.up,
    down: migration_20261201_105107_initial.down,
    name: '20261201_105107_initial',
  },
  {
    up: migration_20261201_112900_two_step_login.up,
    down: migration_20261201_112900_two_step_login.down,
    name: '20261201_112900_two_step_login'
  },
];

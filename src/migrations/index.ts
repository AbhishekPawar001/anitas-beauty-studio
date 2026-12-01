import * as migration_20261201_105107_initial from './20261201_105107_initial';
import * as migration_20261201_112900_two_step_login from './20261201_112900_two_step_login';
import * as migration_20261201_150549_logo_icons_and_photo_folders from './20261201_150549_logo_icons_and_photo_folders';

export const migrations = [
  {
    up: migration_20261201_105107_initial.up,
    down: migration_20261201_105107_initial.down,
    name: '20261201_105107_initial',
  },
  {
    up: migration_20261201_112900_two_step_login.up,
    down: migration_20261201_112900_two_step_login.down,
    name: '20261201_112900_two_step_login',
  },
  {
    up: migration_20261201_150549_logo_icons_and_photo_folders.up,
    down: migration_20261201_150549_logo_icons_and_photo_folders.down,
    name: '20261201_150549_logo_icons_and_photo_folders'
  },
];

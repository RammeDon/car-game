-- Players, what they have saved, and every lap they have finished.

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username      text NOT NULL,
  -- Lower case: "Ramme" and "ramme" are the same player.
  username_key  text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);

-- Only a hash of the token is kept: whoever reads this table cannot log in with it.
CREATE TABLE sessions (
  token_hash bytea PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);
CREATE INDEX sessions_expiry ON sessions (expires_at);

-- One row for each part of the browser's save. `rev` goes up with every write, so that two devices cannot overwrite each other unseen.
CREATE TABLE saves (
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  slot       text NOT NULL CHECK (slot IN ('settings', 'times', 'setups', 'career', 'music')),
  rev        integer NOT NULL DEFAULT 1,
  data       jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, slot)
);

-- Every finished run, from single stages and from the championship.
CREATE TABLE laps (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  stage      text NOT NULL,
  dir        text NOT NULL CHECK (dir IN ('forward', 'back')),
  car        text NOT NULL,
  night      boolean NOT NULL,
  -- 'default': one of the setups that come with the car. 'own': anything the player has changed.
  tune       text NOT NULL CHECK (tune IN ('default', 'own')),
  setup_name text,
  tyres      text NOT NULL CHECK (tyres IN ('rally', 'street')),
  mode       text NOT NULL CHECK (mode IN ('single', 'career')),
  -- Penalties included.
  total_ms   integer NOT NULL CHECK (total_ms > 0),
  penalty_ms integer NOT NULL CHECK (penalty_ms >= 0),
  sectors_ms integer[] NOT NULL,
  driven_at  timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- A run that is sent twice, because the first answer got lost, counts once.
  UNIQUE (user_id, driven_at)
);
CREATE INDEX laps_board_car ON laps (stage, dir, car, user_id, total_ms, driven_at);
CREATE INDEX laps_board_all ON laps (stage, dir, user_id, total_ms, driven_at);

-- The recording of a player's best run for each stage, direction and car: the ghost.
CREATE TABLE ghosts (
  user_id  uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  key      text NOT NULL,
  total_ms integer NOT NULL,
  bytes    bytea NOT NULL,
  PRIMARY KEY (user_id, key)
);
-- Recordings are compressed already.
ALTER TABLE ghosts ALTER COLUMN bytes SET STORAGE EXTERNAL;

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE,
  preferred_timezone VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS appointments (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  creator_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_utc TIMESTAMPTZ NOT NULL,
  end_utc TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS appointment_participants (
  appointment_id INT NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (appointment_id, user_id)
);

INSERT INTO users (name, username, preferred_timezone) VALUES
('Amanda', 'amanda', 'Asia/Jakarta'),
('John', 'john', 'Pacific/Auckland'),
('Siti', 'siti', 'Asia/Singapore')
ON CONFLICT (username) DO NOTHING;


CREATE INDEX idx_ap_user_id
  ON appointment_participants(user_id);

CREATE INDEX idx_appointments_end_utc
  ON appointments(end_utc);

CREATE INDEX idx_appointments_start_utc
  ON appointments(start_utc);

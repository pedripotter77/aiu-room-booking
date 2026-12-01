CREATE TABLE floors (
   id SERIAL PRIMARY KEY,
   floor_number INT NOT NULL UNIQUE
);

CREATE TABLE rooms (
   id SERIAL PRIMARY KEY,
   floor_id INT REFERENCES floors(id) ON DELETE CASCADE,
   room_number VARCHAR(20) NOT NULL,
   room_type VARCHAR(60),
   capacity INT DEFAULT 30,
   equipment TEXT,
   status VARCHAR(20) DEFAULT 'free',
   schedule JSONB NOT NULL DEFAULT '[]'::jsonb,
   CONSTRAINT rooms_room_number_unique UNIQUE (room_number)
);

CREATE TABLE users (
   id SERIAL PRIMARY KEY,
   name VARCHAR(100) NOT NULL,
   role VARCHAR(50) NOT NULL,
   username VARCHAR(80),
   password_hash TEXT
);

CREATE UNIQUE INDEX users_username_unique
   ON users (username)
   WHERE username IS NOT NULL;

CREATE TABLE bookings (
   id SERIAL PRIMARY KEY,
   room_id INT REFERENCES rooms(id) ON DELETE CASCADE,
   user_id INT REFERENCES users(id) ON DELETE CASCADE,
   discipline VARCHAR(150),
   status VARCHAR(30) DEFAULT 'pending',
   rejection_reason TEXT,
   start_time TIMESTAMP NOT NULL,
   end_time TIMESTAMP NOT NULL,  
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

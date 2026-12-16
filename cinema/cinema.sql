-- A fictional independent cinema. A booking covers one or more seats.
CREATE TABLE movies (
  movie_id int PRIMARY KEY,
  title text NOT NULL,
  genre text NOT NULL,
  minutes int NOT NULL,
  released int NOT NULL
);
CREATE TABLE members (
  member_id int PRIMARY KEY,
  member_name text NOT NULL,
  city text,
  joined_on date NOT NULL
);
CREATE TABLE screenings (
  screening_id int PRIMARY KEY,
  movie_id int NOT NULL REFERENCES movies,
  room text NOT NULL,
  starts_at timestamp NOT NULL,
  capacity int NOT NULL,
  price numeric(6,2) NOT NULL
);
CREATE TABLE bookings (
  booking_id int PRIMARY KEY,
  screening_id int NOT NULL REFERENCES screenings,
  member_id int NOT NULL REFERENCES members,
  seats int NOT NULL,
  status text NOT NULL CHECK (status IN ('paid','pending','cancelled'))
);
CREATE TABLE reviews (
  movie_id int REFERENCES movies,
  member_id int REFERENCES members,
  stars int NOT NULL CHECK (stars BETWEEN 1 AND 5),
  PRIMARY KEY (movie_id, member_id)
);

INSERT INTO movies VALUES
(1,'Paper Moon','Drama',112,2022),
(2,'Orbit Nine','Sci-Fi',135,2024),
(3,'Night Bus','Comedy',90,2023),
(4,'The Last Tram','Drama',105,2025),
(5,'Quiet Tide','Drama',112,2024),
(6,'Cloud City','Sci-Fi',95,2022),
(7,'Popcorn Club','Comedy',88,2025),
(8,'Blue Hour','Documentary',90,2021),
(9,'Open Water','Documentary',105,2023),
(10,'Signal Hill','Sci-Fi',120,2025);

INSERT INTO members VALUES
(1,'Alex','Sydney','2025-10-10'), (2,'Bea','Melbourne','2025-12-03'),
(3,'Chen',NULL,'2026-01-01'), (4,'Alex','Perth','2025-11-30'),
(5,'Dev','Sydney','2026-01-31'), (6,'Emi','Melbourne','2026-02-01'),
(7,'Finn','Perth','2026-02-02'), (8,'Gia',NULL,'2025-10-20'),
(9,'Hai','Sydney','2026-02-05'), (10,'Iman','Brisbane','2025-12-20');

INSERT INTO screenings VALUES
(101,1,'Red','2026-01-30 18:00',10,12),
(102,2,'Blue','2026-01-31 20:00',8,15),
(103,3,'Red','2026-02-01 14:00',10,10),
(104,1,'Gold','2026-02-01 18:00',5,16),
(105,4,'Red','2026-02-02 18:00',10,12),
(106,2,'Blue','2026-02-03 16:00',8,12),
(107,5,'Gold','2026-02-03 20:00',5,18),
(108,6,'Blue','2026-02-04 18:00',8,15),
(109,7,'Red','2026-02-05 14:00',10,10),
(110,8,'Gold','2026-02-06 18:00',5,14),
(111,4,'Blue','2026-02-07 20:00',8,15),
(112,3,'Gold','2026-02-07 14:00',5,14),
(113,2,'Red','2026-02-08 18:00',10,12),
(114,6,'Red','2026-03-01 14:00',10,10),
(115,1,'Blue','2026-02-28 21:00',8,16);

INSERT INTO bookings VALUES
(1,101,1,2,'paid'),(2,101,2,3,'paid'),(3,101,3,1,'cancelled'),
(4,102,1,2,'paid'),(5,102,4,3,'paid'),(6,102,2,3,'paid'),
(7,103,3,3,'paid'),(8,103,1,1,'paid'),(9,103,5,2,'pending'),
(10,104,2,2,'paid'),(11,104,3,2,'paid'),(12,104,5,1,'paid'),
(13,105,1,2,'paid'),(14,105,5,2,'paid'),(15,105,4,2,'cancelled'),
(16,106,6,2,'paid'),(17,106,2,1,'paid'),(18,106,7,1,'cancelled'),
(19,107,5,2,'paid'),(20,107,1,1,'paid'),(21,108,4,3,'paid'),
(22,108,6,1,'paid'),(23,109,7,3,'pending'),(24,110,8,2,'cancelled'),
(25,111,2,2,'paid'),(26,111,3,2,'paid'),(27,112,1,1,'paid'),
(28,112,2,2,'paid'),(29,113,1,2,'paid'),(30,113,6,1,'paid'),
(31,113,8,2,'pending'),(32,101,1,1,'paid'),(33,105,5,2,'paid');

INSERT INTO reviews VALUES
(1,1,5),(1,2,4),(1,3,5),(2,1,4),(2,2,4),(2,4,2),(2,6,5),
(3,1,5),(3,3,3),(4,2,5),(4,5,4),(5,5,5),(6,4,3),(6,6,3),
(7,7,5),(9,8,4),(9,1,5);

-- Dataset B changes prices and ties, adds a month boundary and repeats a name.
UPDATE screenings SET price=13.50 WHERE screening_id=101;
UPDATE screenings SET price=15 WHERE screening_id=107;
UPDATE bookings SET status='paid' WHERE booking_id=9;
UPDATE bookings SET status='cancelled' WHERE booking_id=6;
UPDATE reviews SET stars=3 WHERE movie_id=1 AND member_id=1;
INSERT INTO movies VALUES
(11,'Pocket Planet','Sci-Fi',135,2026),(12,'Night Shift','Comedy',90,2024);
INSERT INTO members VALUES
(11,'Bea','Melbourne','2026-01-01'),(12,'Kai',NULL,'2026-02-28'),
(13,'Linh','Adelaide','2025-12-30');
INSERT INTO screenings VALUES
(96,11,'Gold','2026-02-28 22:00',5,18),
(116,9,'Red','2026-02-28 14:00',10,10),
(117,2,'Gold','2026-03-01 16:00',5,16),
(118,6,'Blue','2026-02-01 14:00',8,12);
INSERT INTO bookings VALUES
(34,96,11,2,'paid'),(35,96,1,3,'paid'),(36,116,12,2,'paid'),
(37,116,7,1,'paid'),(38,116,8,3,'cancelled'),(39,117,6,1,'pending'),
(40,118,5,2,'paid'),(41,118,6,2,'paid'),(42,102,11,1,'paid');
INSERT INTO reviews VALUES
(11,11,4),(11,1,5),(2,11,5),(6,5,4),(4,1,5),(9,12,4);

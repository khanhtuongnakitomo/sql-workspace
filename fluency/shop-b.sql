INSERT INTO customers VALUES (7,'Ava','Perth'), (8,'Ivy',NULL), (9,'Kai','Sydney');
INSERT INTO products VALUES (9,'Tent','Travel',40),(10,'Tray','Home',12),(11,'Pear','Food',4);
INSERT INTO orders VALUES
(110,7,'2026-01-15','paid'),(111,7,'2026-02-12','paid'),(112,7,'2026-02-12','paid'),
(113,8,'2026-03-01','cancelled'),(114,5,'2026-03-02','paid'),(115,2,'2025-12-31','paid'),
(116,9,'2026-03-03','pending'),(117,3,'2026-03-04','paid');
INSERT INTO lines VALUES
(110,4,2,20),(110,1,3,2),(111,9,1,40),(112,3,1,12),(112,6,2,6),
(113,11,2,4),(114,2,3,6),(115,3,2,12),(116,4,1,25),(117,3,1,12);
UPDATE lines SET qty=3 WHERE order_id=101 AND product_id=1;
UPDATE products SET list_price=8 WHERE product_id=2;
UPDATE orders SET status='paid' WHERE order_id=104;
INSERT INTO orders VALUES (118,7,'2026-01-15','paid'),(119,2,'2026-03-06','paid');
INSERT INTO lines VALUES (118,5,1,25),(119,2,1,8),(119,1,2,3);
-- Two Sydney customers tie on spending. Two products tie on paid units.
UPDATE orders SET status='paid' WHERE order_id=116;
INSERT INTO lines VALUES (116,3,7,12);

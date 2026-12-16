CREATE TABLE customers(customer_id int PRIMARY KEY, customer_name text NOT NULL, city text);
CREATE TABLE products(product_id int PRIMARY KEY, product_name text NOT NULL, department text NOT NULL, list_price numeric(8,2) NOT NULL);
CREATE TABLE orders(order_id int PRIMARY KEY, customer_id int NOT NULL REFERENCES customers, ordered_on date NOT NULL, status text NOT NULL);
CREATE TABLE lines(order_id int REFERENCES orders, product_id int REFERENCES products, qty int NOT NULL, unit_price numeric(8,2) NOT NULL, PRIMARY KEY(order_id, product_id));
INSERT INTO customers VALUES
(1,'Ava','Sydney'),(2,'Ben','Melbourne'),(3,'Chloe','Sydney'),(4,'Dan',NULL),(5,'Eli','Perth'),(6,'Fay','Sydney');
INSERT INTO products VALUES
(1,'Pen','Office',3),(2,'Pad','Office',6),(3,'Mug','Home',12),(4,'Lamp','Home',25),
(5,'Bag','Travel',25),(6,'Map','Travel',6),(7,'Clip','Office',3),(8,'Vase','Home',25);
INSERT INTO orders VALUES
(101,1,'2026-01-01','paid'),(102,2,'2026-01-10','paid'),(103,1,'2026-01-31','paid'),
(104,3,'2026-02-01','cancelled'),(105,4,'2026-02-01','paid'),(106,2,'2026-02-02','paid'),
(107,5,'2026-02-08','pending'),(108,1,'2026-02-09','cancelled'),(109,3,'2026-02-10','paid');
INSERT INTO lines VALUES
(101,1,2,3),(101,2,1,6),(101,7,1,3),(102,3,1,10),(102,2,1,5),
(103,4,1,25),(103,1,1,3),(104,8,3,25),(105,5,1,25),(105,6,1,5),
(106,1,5,2),(106,2,2,6),(107,7,10,3),(108,4,9,25),(109,3,2,11);
INSERT INTO products VALUES (12,'Notebook','Office',12);
INSERT INTO lines VALUES (103,12,1,12),(103,2,1,7);
-- Receipt IDs are not guaranteed to follow the checkout date.
INSERT INTO orders VALUES (100,4,'2026-02-16','paid');
INSERT INTO lines VALUES (100,5,1,22);

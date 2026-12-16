CREATE TABLE drinks(drink_name text PRIMARY KEY, price numeric(6,2) NOT NULL, country text NOT NULL, category text NOT NULL);
CREATE TABLE ingredients(ingredient text PRIMARY KEY,type text NOT NULL);
CREATE TABLE formula(drink_name text REFERENCES drinks,ingredient text REFERENCES ingredients,amount int NOT NULL,PRIMARY KEY(drink_name,ingredient));
INSERT INTO drinks VALUES
 ('mocha',7,'Italy','coffee'),('latte',5,'Italy','coffee'),('flat white',6,'Australia','coffee'),
 ('black',6,'Australia','coffee'),('matcha',4,'Japan','tea'),('mint',3,'Italy','tea'),
 ('cortado',8,'Spain','coffee'),('short',3,'Spain','coffee'),('iced',6,'Australia','tea');
INSERT INTO ingredients VALUES ('milk','dairy'),('cream','dairy'),('beans','plant'),('leaves','plant'),('sugar','sweet');
INSERT INTO formula VALUES
 ('mocha','milk',80),('mocha','cream',10),('mocha','beans',20),('latte','milk',80),
 ('latte','beans',10),('flat white','milk',60),('black','beans',20),('matcha','milk',100),
 ('matcha','leaves',5),('mint','leaves',4),('cortado','cream',5);
CREATE TABLE offers(drink_name text PRIMARY KEY REFERENCES drinks, discount int NOT NULL);
CREATE TABLE ratings(drink_name text PRIMARY KEY REFERENCES drinks, stars int NOT NULL);
CREATE TABLE blocklist(drink_name text REFERENCES drinks);
INSERT INTO offers VALUES ('mocha',10),('latte',5);
INSERT INTO ratings VALUES ('latte',4),('mint',5);
INSERT INTO blocklist VALUES ('black'),(NULL);

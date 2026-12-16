# SQL Workspace

Practise SQL in a browser with **180 graded exercises**, two hints per question and worked solutions. A local PostgreSQL engine (PGlite) runs the queries. You can inspect the tables, see the target rows and compare results without setting up a database or signing in.

## Start on Windows

1. Install [Node.js](https://nodejs.org/) with npm. We recommend Node.js 22 or newer.
2. [Download the ZIP](https://github.com/khanhtuongnakitomo/sql-workspace/archive/refs/heads/main.zip) and extract it into a folder where you can save files.
3. Double-click **Start SQL Workspace.cmd** in that folder. The first launch installs dependencies and opens [localhost:4319](http://localhost:4319). Leave the terminal window open while you practise.

### Start from a terminal on any platform

```sh
git clone https://github.com/khanhtuongnakitomo/sql-workspace.git
cd sql-workspace
npm ci
npm start
```

Open [Cinema SQL](http://localhost:4319/?set=cinema) after the server starts. Use **Lessons** or click the current set name to change sets. After installation, the app works offline. Press Ctrl+C in the terminal to stop it.

## What to practise

| Set | Questions | Topics |
| --- | ---: | --- |
| Cinema SQL | 60 | Movie listings, bookings, reviews and ticket sales. Four levels of 15 questions each, from filters to window functions and common table expressions. |
| Mixed SQL | 40 | Café and shop exercises across four difficulty levels |
| Lectures 7–10 | 80 | Four sets of 20 on simple queries, joins, subqueries and correlated subqueries |

Try **Cinema SQL → 01 Movie catalogue** first. List just the movie ID and title, then sort by ID. As you progress, you’ll work out which screenings sold out and when the last seats were booked.

Each set has an ungraded playground. Cinema SQL and Mixed SQL each include three optional 75-minute rounds. Return to **Free practice** to see hints and solutions again.

## Work through a question

1. Inspect **Source tables**, **Schema** and **Expected output**. Switch between datasets A and B to see what changes.
2. Write one read-only query. **Run** (Ctrl+Enter) executes the selection or the full editor on the current dataset.
3. Use **Show hint** for a starting point and **Show next hint** for a specific SQL technique.
4. **Mark** (Ctrl+Shift+Enter) checks your whole answer on dataset A, then B. It stops at the first mismatch. Check column names, duplicate rows and the requested sorting. Grading compares results, so different queries can pass.
5. **Show solution** explains one approach. **Run solution** previews the rows while keeping your own draft and grade intact.

## Keep your work

The first start creates blank numbered `.sql` files. The editor autosaves to those files, so you can also open them in a code editor. Keep the same folder to resume later. The server creates missing drafts and preserves existing ones.

Your answers and `workspace/progress.json` stay on your computer and are ignored by Git. A checkmark records a previous pass. Mark again if you edit the query. **Submissions** keeps the last ten nonblank attempts for a question in the current browser tab.

## Command line and tests

Run these commands from the repository root after setup.

```sh
node cinema/lab.mjs list
node cinema/lab.mjs hint 12
node cinema/lab.mjs grade 12
npm test
```

The tests run every reference solution on both datasets and check hints, file handling, read-only execution and grading. All exercises are for independent practice.

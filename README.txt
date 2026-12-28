BGU Empty Classroom Finder (PWA)
================================

Files
- bgu_rooms.db  <- the real timetable of one semester (table "meta" says which one, and when it was scraped).
- index.html, app.js, finder.js, manifest.webmanifest, sw.js, icons/, vendor/  (the app; no build step)
- tools/  <- semester dates, rooms left out by hand, and finish_db.py, which the scraper uses.

Each semester (when the new timetable is in the course catalog)
1. Check the dates of the semester in tools/semesters.json (add it if it is missing).
2. In the folder above this one run the scraper:  python bgu_scraper.py --year 2027 --semester 2
   Only courses of that semester are used. Rooms removed by hand, tags, positions and dates are added by itself.
   To scrape the same semester again, rename scrape_cache.jsonl first, or the old courses are kept.
3. Look at the number of rooms and lessons it prints. New rooms that are not classrooms: add them to
   tools/room_overrides.json and run the same command with --db-only.
4. Copy the new bgu_rooms.db into this folder.
5. In sw.js raise VERSION ("v8" -> "v9"), so phones download the new data.
6. Commit and push to main (GitHub Pages publishes main).
The app shows the semester in the footer, and a banner on dates outside it.

Hosting (a PWA must be served over HTTPS; opening index.html from the phone's files will NOT work)
Any free static host works: GitHub Pages, Netlify Drop (drag the folder), Cloudflare Pages.
The data is only the public class schedule, nothing personal.

Install on the S22 Ultra
Open the site in Chrome -> menu -> "Install app" / "Add to Home screen".
After the first load it works offline.

Building positions (for "closest" sorting)
building_positions.sql has pixel spots on the campus map (no GPS). The scraper adds them to every new database.
Buildings without a position are listed after the ones that have one.

Test locally
  python -m http.server 8000      (run inside this folder), then open http://localhost:8000

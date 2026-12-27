#!/usr/bin/env python3
"""
Finishing steps for bgu_rooms.db. The scraper calls finish(); by hand, only the
semester dates can be (re)written:

    python tools/finish_db.py bgu_rooms.db --semester 2027.1 --scraped-at 2026-11-08

- tools/semesters.json: label and dates of each semester (from the BGU calendar)
- tools/room_overrides.json: rooms and buildings to leave out, and room tags
- building_positions.sql: building positions on the campus map
"""
import argparse
import json
import sqlite3
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent


def semester_info(key):
    """Dates of a semester such as '2027.1'. Stops with a clear message if they are missing."""
    path = HERE / "semesters.json"
    info = json.loads(path.read_text(encoding="utf-8")).get(key)
    if not info:
        raise SystemExit(f"No dates for semester {key}. Add them to {path} first.")
    days = [date.fromisoformat(info[k]) for k in ("valid_from", "valid_to", "exams_to")]
    if days != sorted(days):
        raise SystemExit(f"The dates of semester {key} in {path} are not in order.")
    return info


def write_meta(con, key, scraped_at):
    """One row that tells the app which semester the data is for, and how old it is."""
    info = semester_info(key)
    date.fromisoformat(scraped_at)
    con.execute("DROP TABLE IF EXISTS meta")
    con.execute(
        "CREATE TABLE meta (semester TEXT NOT NULL, valid_from TEXT NOT NULL,"
        " valid_to TEXT NOT NULL, exams_to TEXT NOT NULL, scraped_at TEXT NOT NULL)"
    )
    con.execute(
        "INSERT INTO meta VALUES (?,?,?,?,?)",
        (info["label"], info["valid_from"], info["valid_to"], info["exams_to"], scraped_at),
    )


def apply_overrides(con):
    """Leave out the rooms that were removed by hand, and set the room tags."""
    o = json.loads((HERE / "room_overrides.json").read_text(encoding="utf-8"))
    for b in o["remove_buildings"]:
        con.execute("DELETE FROM rooms WHERE building=?", (b,))
    for b, room in o["remove_rooms"]:
        con.execute("DELETE FROM rooms WHERE building=? AND room=?", (b, room))
    con.execute("DELETE FROM lessons WHERE room_id NOT IN (SELECT room_id FROM rooms)")
    for b, room, tag in o["tags"]:
        con.execute("UPDATE rooms SET tag=? WHERE building=? AND room=?", (tag, b, room))


def finish(con, key, scraped_at):
    apply_overrides(con)
    con.executescript((HERE.parent / "building_positions.sql").read_text(encoding="utf-8"))
    write_meta(con, key, scraped_at)
    con.commit()


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Write the semester dates into a finished database.")
    ap.add_argument("db")
    ap.add_argument("--semester", required=True, help="year.semester, e.g. 2027.1")
    ap.add_argument("--scraped-at", required=True, help="YYYY-MM-DD")
    args = ap.parse_args()
    if not Path(args.db).is_file():
        raise SystemExit(f"{args.db} not found")
    con = sqlite3.connect(args.db)
    write_meta(con, args.semester, args.scraped_at)
    con.commit()
    con.close()
    print(f"{args.db}: dates of semester {args.semester} written")

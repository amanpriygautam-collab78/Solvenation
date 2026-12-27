"""Find the area (locality) of a job from its location text.

AREAS is a FIRST DRAFT. Aman must check the names and pincodes (local knowledge) and add missing areas.
Format: (city, locality, side, pincodes, extra aliases)
  - side is "West"/"East"/None. The area shown is "Bhandup West"; filtering by locality "Bhandup" finds both sides.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

AREAS: list[tuple[str, str, str | None, list[str], list[str]]] = [
    # ---------------- Mumbai ----------------
    ("Mumbai", "Bhandup", "West", ["400078"], []),
    ("Mumbai", "Bhandup", "East", ["400042"], []),
    ("Mumbai", "Mulund", "West", ["400080"], []),
    ("Mumbai", "Mulund", "East", ["400081"], []),
    ("Mumbai", "Vikhroli", "West", ["400079"], []),
    ("Mumbai", "Vikhroli", "East", ["400083"], []),
    ("Mumbai", "Ghatkopar", "East", ["400077"], []),
    ("Mumbai", "Ghatkopar", "West", ["400086"], []),
    ("Mumbai", "Kurla", "West", ["400070"], []),
    ("Mumbai", "Kurla", "East", ["400024"], []),
    ("Mumbai", "Powai", None, ["400076"], ["hiranandani gardens"]),
    ("Mumbai", "Chandivali", None, ["400072"], ["saki naka", "sakinaka"]),
    ("Mumbai", "Chembur", None, ["400071"], []),
    ("Mumbai", "Sion", None, ["400022"], []),
    ("Mumbai", "Andheri", "East", ["400069", "400093", "400059"], ["marol", "midc andheri", "seepz"]),
    ("Mumbai", "Andheri", "West", ["400058", "400053"], ["lokhandwala", "versova"]),
    ("Mumbai", "Jogeshwari", "East", ["400060"], []),
    ("Mumbai", "Jogeshwari", "West", ["400102"], []),
    ("Mumbai", "Goregaon", "East", ["400063"], []),
    ("Mumbai", "Goregaon", "West", ["400062", "400104"], []),
    ("Mumbai", "Malad", "West", ["400064"], []),
    ("Mumbai", "Malad", "East", ["400097"], []),
    ("Mumbai", "Kandivali", "West", ["400067"], ["kandivli west"]),
    ("Mumbai", "Kandivali", "East", ["400101"], ["kandivli east"]),
    ("Mumbai", "Borivali", "West", ["400092"], []),
    ("Mumbai", "Borivali", "East", ["400066"], []),
    ("Mumbai", "Dahisar", None, ["400068"], []),
    ("Mumbai", "Vile Parle", "East", ["400057"], []),
    ("Mumbai", "Vile Parle", "West", ["400056"], []),
    ("Mumbai", "Santacruz", "East", ["400055"], ["santa cruz east", "kalina"]),
    ("Mumbai", "Santacruz", "West", ["400054"], ["santa cruz west"]),
    ("Mumbai", "Bandra", "West", ["400050"], []),
    ("Mumbai", "Bandra", "East", ["400051"], []),
    ("Mumbai", "Bandra Kurla Complex", None, ["400098"], ["bkc", "bandra kurla"]),
    ("Mumbai", "Mahim", None, ["400016"], []),
    ("Mumbai", "Dadar", "East", ["400014"], []),
    ("Mumbai", "Dadar", "West", ["400028"], []),
    ("Mumbai", "Matunga", None, ["400019"], []),
    ("Mumbai", "Wadala", None, ["400031", "400037"], []),
    ("Mumbai", "Worli", None, ["400018", "400030"], []),
    ("Mumbai", "Lower Parel", None, ["400013"], ["parel"]),
    ("Mumbai", "Fort", None, ["400001"], ["cst", "ballard estate"]),
    ("Mumbai", "Nariman Point", None, ["400021"], ["cuffe parade"]),
    ("Mumbai", "Colaba", None, ["400005"], []),
    # ---------------- Thane ----------------
    ("Thane", "Thane", "West", ["400601", "400602", "400606"], ["naupada", "majiwada", "vartak nagar", "panchpakhadi"]),
    ("Thane", "Thane", "East", ["400603"], ["kopri"]),
    ("Thane", "Wagle Estate", None, ["400604"], ["wagle"]),
    ("Thane", "Ghodbunder Road", None, ["400615", "400607"],
     ["ghodbunder", "kasarvadavali", "hiranandani estate", "kolshet", "manpada"]),
    ("Thane", "Kalwa", None, ["400605"], []),
    ("Thane", "Mumbra", None, ["400612"], []),
    ("Thane", "Balkum", None, ["400608"], []),
    # ---------------- Navi Mumbai ----------------
    ("Navi Mumbai", "Vashi", None, ["400703"], []),
    ("Navi Mumbai", "Airoli", None, ["400708"], []),
    ("Navi Mumbai", "Ghansoli", None, ["400701"], ["rabale"]),
    ("Navi Mumbai", "Kopar Khairane", None, ["400709"], ["koparkhairane"]),
    ("Navi Mumbai", "Mahape", None, ["400710"], ["ttc industrial area"]),
    ("Navi Mumbai", "Turbhe", None, ["400705"], ["sanpada"]),
    ("Navi Mumbai", "Nerul", None, ["400706"], ["seawoods", "juinagar"]),
    ("Navi Mumbai", "Belapur", None, ["400614"], ["cbd belapur", "cbd"]),
    ("Navi Mumbai", "Kharghar", None, ["410210"], []),
    ("Navi Mumbai", "Kamothe", None, ["410209"], []),
    ("Navi Mumbai", "Panvel", None, ["410206"], ["ulwe"]),
]

CITY_WORDS = [("Navi Mumbai", ["navi mumbai", "new mumbai"]), ("Thane", ["thane"]),
              ("Mumbai", ["mumbai", "bombay"])]
PINCODE_RE = re.compile(r"\b(4[01]\d{4})\b")


@dataclass
class AreaMatch:
    city: str | None
    locality: str | None
    area: str | None
    pincode: str | None
    method: str  # "pincode", "text", "city_only", "none"


def _clean(text: str) -> str:
    t = text.lower()
    t = re.sub(r"\(\s*e\s*\)|\be\.?(?=\s*[,)]|\s*$)", " east ", t)
    t = re.sub(r"\(\s*w\s*\)|\bw\.?(?=\s*[,)]|\s*$)", " west ", t)
    t = re.sub(r"[^a-z0-9 ]+", " ", t)
    return " " + re.sub(r"\s+", " ", t).strip() + " "


def _area_name(locality: str, side: str | None) -> str:
    return f"{locality} {side}" if side else locality


# Build lookup tables: alias text -> (city, locality, side); pincode -> same.
_ALIASES: list[tuple[str, tuple[str, str, str | None]]] = []
_PINCODES: dict[str, tuple[str, str, str | None]] = {}
for _city, _loc, _side, _pins, _extra in AREAS:
    key = (_city, _loc, _side)
    names = {_area_name(_loc, _side).lower()}
    if _side:
        names.add(f"{_loc} {_side[0]}".lower())
    names.update(a.lower() for a in _extra)
    for name in names:
        _ALIASES.append((f" {_clean(name).strip()} ", key))
    for pin in _pins:
        _PINCODES.setdefault(pin, key)
    # Plain locality name (no side) maps to the locality with side unknown.
    # Skip it when the locality has the same name as the city (e.g. "Thane"): plain "Thane" means city-wide.
    if _loc.lower() != _city.lower():
        _ALIASES.append((f" {_clean(_loc).strip()} ", (_city, _loc, None)))
# Longest alias first, so "bhandup west" wins over "bhandup".
_ALIASES.sort(key=lambda item: len(item[0]), reverse=True)

LOCALITIES: dict[str, list[str]] = {}
for _city, _loc, *_ in AREAS:
    LOCALITIES.setdefault(_city, [])
    if _loc not in LOCALITIES[_city]:
        LOCALITIES[_city].append(_loc)


def detect_city(text: str) -> str | None:
    cleaned = _clean(text)
    for city, words in CITY_WORDS:
        if any(f" {w} " in cleaned for w in words):
            return city
    return None


def find_area(location_text: str, area_parts: list[str] | None = None,
              searched_city: str | None = None) -> AreaMatch:
    """Return the best area match for a job location."""
    parts = [location_text or ""] + list(area_parts or [])
    full = ", ".join(p for p in parts if p)
    cleaned = _clean(full)

    pin_match = PINCODE_RE.search(full)
    pincode = pin_match.group(1) if pin_match else None

    for alias, (city, loc, side) in _ALIASES:
        if alias in cleaned:
            # Text gave the locality but not the side: let the pincode decide the side if it agrees.
            if side is None and pincode in _PINCODES and _PINCODES[pincode][:2] == (city, loc):
                side = _PINCODES[pincode][2]
            return AreaMatch(city, loc, _area_name(loc, side), pincode, "text")

    if pincode and pincode in _PINCODES:
        city, loc, side = _PINCODES[pincode]
        return AreaMatch(city, loc, _area_name(loc, side), pincode, "pincode")

    city = detect_city(full)
    if city:
        return AreaMatch(city, None, None, pincode, "city_only")
    return AreaMatch(None, None, None, pincode, "none")

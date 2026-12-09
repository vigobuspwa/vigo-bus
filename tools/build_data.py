#!/usr/bin/env python3
"""Descarga el GTFS de Vitrasa (datos abiertos de Vigo) y genera JSON compactos
para la PWA en app/data/.

Uso:  python3 tools/build_data.py            (descarga el GTFS)
      python3 tools/build_data.py ruta.zip   (usa un zip local)
"""
import csv, io, json, math, os, sys, urllib.request, zipfile
from collections import Counter, defaultdict
from datetime import date

# GTFS semanal. Hay una versión «para Google» (gtfs_vigo_google.zip) con meses de calendario,
# pero es esta misma semana repetida y no se usa: ver docs/03-datos.md y docs/08-decisiones.md.
GTFS_URL = "https://datos.vigo.org/data/transporte/gtfs_vigo.zip"
CALLES_URL = "https://datos.vigo.org/data/transporte/calles.csv"
HOLIDAYS_URL = "https://date.nager.at/api/v3/PublicHolidays/{year}/ES"
# Festivos oficiales en Vigo por año (MM-DD), copiados del DOG. Cada año hay que añadir dos cosas:
#  - "galicia": los 12 festivos del calendario laboral de Galicia (decreto de la Xunta, junio-julio).
#  - "vigo": los 2 festivos locales de Vigo (resolución de festas locais, octubre). Cambian cada
#    año: p. ej. la Reconquista (28 de marzo) pasa al lunes si cae en domingo.
# Los años que no estén aquí usan Nager.Date, que tiene errores en los festivos gallegos
# (en 2026 le faltaban el 19 de marzo y el 24 de junio).
FESTIVOS = {
    2026: {  # Decreto 46/2025 (DOG 20-06-2025) · Resolución 22-10-2025 (DOG 30-10-2025)
        "galicia": ["01-01", "01-06", "03-19", "04-02", "04-03", "05-01",
                    "06-24", "07-25", "08-15", "10-12", "12-08", "12-25"],
        "vigo": ["03-28", "08-17"],
    },
    2027: {  # Decreto 68/2026 (DOG 02-07-2026) · Resolución 15-10-2026 (DOG 26-10-2026)
        "galicia": ["01-01", "01-06", "03-19", "03-25", "03-26", "05-01",
                    "05-17", "10-12", "11-01", "12-06", "12-08", "12-25"],
        "vigo": ["03-29", "08-16"],
    },
}
NUMERACION_URL = "https://datos.vigo.org/data/transporte/calles-numeracion.csv"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "app", "data")


def load_zip():
    if len(sys.argv) > 1:
        return zipfile.ZipFile(sys.argv[1])
    req = urllib.request.Request(GTFS_URL, headers={"User-Agent": "vigobus-builder"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return zipfile.ZipFile(io.BytesIO(r.read()))


def read(z, name):
    with z.open(name) as f:
        text = io.TextIOWrapper(f, encoding="utf-8-sig")
        rows = csv.DictReader(text)
        for row in rows:
            yield {k.strip(): (v or "").strip() for k, v in row.items() if k}


def public_code(stop):
    """stop_code 'P006930' -> 6930 (el número que usa Vitrasa en las marquesinas)."""
    c = stop.get("stop_code", "")
    digits = "".join(ch for ch in c if ch.isdigit())
    return int(digits) if digits else None


def to_min(t):
    h, m, *_ = t.split(":")
    return int(h) * 60 + int(m)


# --- Simplificación Douglas-Peucker y codificación polyline ---------------
def _perp(p, a, b):
    kx = math.cos(math.radians(a[0]))
    ax, ay, bx, by, px, py = a[1] * kx, a[0], b[1] * kx, b[0], p[1] * kx, p[0]
    dx, dy = bx - ax, by - ay
    if dx == 0 and dy == 0:
        return math.hypot(px - ax, py - ay)
    t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def simplify(pts, tol=0.00004):  # ~4 m
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        dmax, idx = 0, None
        for k in range(i + 1, j):
            d = _perp(pts[k], pts[i], pts[j])
            if d > dmax:
                dmax, idx = d, k
        if idx is not None and dmax > tol:
            keep[idx] = True
            stack += [(i, idx), (idx, j)]
    return [p for p, k in zip(pts, keep) if k]


# --- Trazados que no pasan por sus paradas -----------------------------------
# El GTFS de Vitrasa asigna a algunos viajes el trazado de otro recorrido (empieza y acaba a kilómetros de sus
# paradas). Se comprueba cada trazado con las paradas del viaje y, si no encaja, se busca entre todos los
# trazados del GTFS el que sí pasa por ellas y se recorta entre la primera y la última parada. Si ninguno
# encaja, se deja sin trazado (la app une las paradas). Ver docs/03-datos.md.
SHAPE_LEJOS = 100      # m: una parada más lejos que esto del trazado «no está en él»
SHAPE_MAL = 0.2        # el trazado no encaja si más de esta fracción de paradas está lejos
SHAPE_BIEN = 0.1       # un trazado alternativo vale si, como mucho, esta fracción está lejos


def _seg_dist(p, a, b):
    kx = 111320 * math.cos(math.radians(p[0]))
    ax, ay = (a[1] - p[1]) * kx, (a[0] - p[0]) * 110540
    bx, by = (b[1] - p[1]) * kx, (b[0] - p[0]) * 110540
    dx, dy = bx - ax, by - ay
    l2 = dx * dx + dy * dy
    t = max(0.0, min(1.0, -(ax * dx + ay * dy) / l2)) if l2 else 0.0
    return math.hypot(ax + t * dx, ay + t * dy), t


def _poly_dist(p, P):
    if len(P) == 1:
        return _seg_dist(p, P[0], P[0])[0]
    return min(_seg_dist(p, P[i], P[i + 1])[0] for i in range(len(P) - 1))


def _lejos(stops_ll, P, tope):
    """Paradas a más de SHAPE_LEJOS del trazado (deja de contar al pasar de `tope`)."""
    n = 0
    for q in stops_ll:
        if _poly_dist(q, P) > SHAPE_LEJOS:
            n += 1
            if n > tope:
                break
    return n


def _recortar(stops_ll, P):
    """Tramo del trazado entre la primera y la última parada, emparejando las paradas en orden (sin volver
    atrás, para no confundir la ida con la vuelta en líneas que empiezan y acaban en el mismo sitio)."""
    m = len(P) - 1
    if m < 1:
        return P
    prev = None
    back = []
    for q in stops_ll:
        cost = [_seg_dist(q, P[i], P[i + 1]) for i in range(m)]
        if prev is None:
            cur = [c[0] for c in cost]
            arg = list(range(m))
        else:
            cur, arg, best, bi = [], [], float("inf"), 0
            for i in range(m):
                if prev[i] < best:
                    best, bi = prev[i], i
                cur.append(best + cost[i][0])
                arg.append(bi)
        back.append((arg, cost))
        prev = cur
    i_end = min(range(m), key=lambda i: prev[i])
    idx = [i_end]
    for arg, _ in reversed(back[1:]):
        idx.append(arg[idx[-1]])
    idx.reverse()
    i0, i1 = idx[0], idx[-1]
    proj = lambda i, t: (P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t)
    t0, t1 = back[0][1][i0][1], back[-1][1][i1][1]
    if i0 == i1:
        return [proj(i0, t0), proj(i1, max(t0, t1))]
    return [proj(i0, t0)] + P[i0 + 1:i1 + 1] + [proj(i1, t1)]


def fix_shape(stops_ll, shape_id, shapes, cache, log):
    """Puntos del trazado para un viaje: el suyo si encaja con sus paradas; si no, el que encaje mejor de
    todo el GTFS, recortado; si ninguno, []."""
    key = (shape_id, tuple(stops_ll))
    if key in cache:
        return cache[key]
    P = shapes.get(shape_id, [])
    n = len(stops_ll)
    out = P
    if P and n >= 2 and _lejos(stops_ll, P, n) > SHAPE_MAL * n:
        tope = int(SHAPE_BIEN * n)
        lat = [q[0] for q in stops_ll]
        lon = [q[1] for q in stops_ll]
        best, best_id, best_pts = None, None, []
        for sid, Q in shapes.items():
            if not Q or sid == shape_id:
                continue
            # descarte rápido: el trazado tiene que llegar a la zona de las paradas
            if min(x[0] for x in Q) > min(lat) + 0.002 or max(x[0] for x in Q) < max(lat) - 0.002:
                continue
            if min(x[1] for x in Q) > min(lon) + 0.003 or max(x[1] for x in Q) < max(lon) - 0.003:
                continue
            lim = tope if best is None else min(tope, best - 1)
            if _lejos(stops_ll, Q, lim) > lim:
                continue
            # recortado con las paradas en orden: así se descarta el trazado del sentido contrario por la misma calle
            C = _recortar(stops_ll, Q)
            k = _lejos(stops_ll, C, lim)
            if k <= lim:
                best, best_id, best_pts = k, sid, C
                if k == 0:
                    break
        out = best_pts if best_id else []
        log.append(f"{shape_id} → {best_id or 'sin trazado'}")
    cache[key] = out
    return out


def encode(pts):
    out, plat, plon = [], 0, 0
    for lat, lon in pts:
        ilat, ilon = round(lat * 1e5), round(lon * 1e5)
        for v in (ilat - plat, ilon - plon):
            v = ~(v << 1) if v < 0 else v << 1
            while v >= 0x20:
                out.append(chr((0x20 | (v & 0x1F)) + 63))
                v >>= 5
            out.append(chr(v + 63))
        plat, plon = ilat, ilon
    return "".join(out)


def main():
    z = load_zip()
    os.makedirs(OUT, exist_ok=True)

    # Paradas
    stops = {}
    for s in read(z, "stops.txt"):
        code = public_code(s)
        if code is None:
            continue
        stops[s["stop_id"]] = {
            "code": code,
            "name": " ".join(s["stop_name"].split()),
            "lat": round(float(s["stop_lat"]), 6),
            "lon": round(float(s["stop_lon"]), 6),
        }

    # Líneas
    routes = []
    route_idx = {}
    for r in read(z, "routes.txt"):
        route_idx[r["route_id"]] = len(routes)
        routes.append({
            "s": r["route_short_name"].strip(),
            "l": " ".join(r["route_long_name"].split()),
            "c": "#" + (r.get("route_color") or "1565C0"),
            "d": [],
        })

    # Días de servicio. El GTFS «para Google» trae calendar.txt con rangos de meses y
    # calendar_dates.txt con excepciones (1 = añade el día, 2 = lo quita); el semanal solo trae
    # fechas sueltas. Guardamos para cada servicio una máscara de días de la semana (lun=bit0),
    # que la app usa fuera del calendario, y sus fechas exactas, que usa dentro.
    holidays = fetch_holidays()
    names = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
    to_date = lambda s: date(int(s[:4]), int(s[4:6]), int(s[6:]))
    svc_days = defaultdict(int)       # máscara según calendar.txt
    svc_days_cd = defaultdict(int)    # máscara según fechas añadidas (si no hay calendar.txt)
    svc_dates = defaultdict(set)
    svc_range = {}                    # servicio -> (primera, última fecha) de calendar.txt
    dates = set()
    marked = set()                    # fechas con alguna excepción publicada
    cdates = list(read(z, "calendar_dates.txt"))
    try:
        for c in read(z, "calendar.txt"):
            sid = c.get("service_id")
            if not sid:
                continue
            for i, n in enumerate(names):
                if c.get(n) == "1":
                    svc_days[sid] |= 1 << i
            try:
                d0, d1 = to_date(c["start_date"]), to_date(c["end_date"])
            except (KeyError, ValueError):
                continue
            svc_range[sid] = (int(c["start_date"]), int(c["end_date"]))
            for k in range((d1 - d0).days + 1):
                d = date.fromordinal(d0.toordinal() + k)
                if c.get(names[d.weekday()]) == "1":
                    di = int(d.strftime("%Y%m%d"))
                    svc_dates[sid].add(di)
                    dates.add(di)
    except KeyError:
        pass
    for cd in cdates:
        di = int(cd["date"])
        marked.add(di)
        if cd["exception_type"] == "1":
            svc_dates[cd["service_id"]].add(di)
            dates.add(di)
            if di not in holidays:  # un festivo con horario de domingo no es «un martes»
                svc_days_cd[cd["service_id"]] |= 1 << to_date(cd["date"]).weekday()
        elif cd["exception_type"] == "2":
            svc_dates[cd["service_id"]].discard(di)
    for sid, m in svc_days_cd.items():
        if not svc_days.get(sid):
            svc_days[sid] = m

    # Si un día de laborable solo aparece en la semana publicada como festivo (p. ej., el martes
    # es 8 de diciembre), no sabemos cómo es ese día normalmente: se copia el laborable más
    # cercano de la misma semana (martes ← miércoles ← lunes…).
    for b in range(5):
        if any(m & (1 << b) for m in svc_days.values()):
            continue
        for o in sorted((o for o in range(5) if o != b), key=lambda o: (abs(o - b), -o)):
            if any(m & (1 << o) for m in svc_days.values()):
                for sid in svc_days:
                    if svc_days[sid] & (1 << o):
                        svc_days[sid] |= 1 << b
                dias = ["lunes", "martes", "miércoles", "jueves", "viernes"]
                print(f"aviso: el {dias[b]} solo aparece como festivo; se usa el horario del {dias[o]}")
                break

    # Festivos de la tabla FESTIVOS dentro del calendario publicado: van con el horario de
    # domingo. Solo se corrige el día si el GTFS no lo trae ya así: no lo marca (el calendario
    # largo es una proyección) o le pone servicios de laborable (el semanal mezcló los dos el
    # 2026-12-08). Un festivo publicado solo con servicios de domingo se respeta tal cual.
    if dates:
        lo, hi = min(dates), max(dates)
        sunday = lambda sid: svc_days.get(sid, 0) & (1 << 6)
        for h in holidays:
            if not (lo <= h <= hi):
                continue
            active = [sid for sid, ds in svc_dates.items() if h in ds]
            if h in marked and active and all(sunday(sid) for sid in active):
                continue
            for sid, ds in svc_dates.items():
                r0, r1 = svc_range.get(sid, (lo, hi))
                ds.discard(h)
                if sunday(sid) and r0 <= h <= r1:
                    ds.add(h)
            print(f"festivo {h}: horario de domingo")

    services, svc_idx = [], {}

    trips = {}
    for t in read(z, "trips.txt"):
        if t["route_id"] not in route_idx:
            continue
        trips[t["trip_id"]] = t

    # Horarios
    trip_stops = defaultdict(list)
    for st in read(z, "stop_times.txt"):
        if st["trip_id"] in trips and st["stop_id"] in stops:
            trip_stops[st["trip_id"]].append((int(st["stop_sequence"]), st["stop_id"], to_min(st["departure_time"] or st["arrival_time"])))

    headsigns, hs_idx = [], {}
    trip_list = []  # [route, headsign, daysMask]
    per_stop = defaultdict(list)
    stop_routes = defaultdict(set)
    variants = defaultdict(Counter)  # (route, dir) -> Counter(shape_id)
    variant_trip = {}
    patterns, pat_idx = [], {}
    for tid, seq in trip_stops.items():
        t = trips[tid]
        mask = svc_days.get(t["service_id"], 0)
        if not mask:
            continue
        seq.sort()
        hs = " ".join(t["trip_headsign"].split()) or routes[route_idx[t["route_id"]]]["l"]
        if hs not in hs_idx:
            hs_idx[hs] = len(headsigns)
            headsigns.append(hs)
        ti = len(trip_list)
        ri = route_idx[t["route_id"]]
        sid = t["service_id"]
        if sid not in svc_idx:
            svc_idx[sid] = len(services)
            services.append([mask, sorted(svc_dates[sid])])
        trip_list.append([ri, hs_idx[hs], svc_idx[sid]])
        for i, (_, stop_id, m) in enumerate(seq):
            stop_routes[stops[stop_id]["code"]].add(ri)
            if i == len(seq) - 1:
                continue  # en la última parada no se sale
            per_stop[stops[stop_id]["code"]].append((m, ti))
        # Planificador: viajes agrupados por patrón (línea + secuencia de paradas).
        codes = []
        times = []
        for _, stop_id, m in seq:
            c = stops[stop_id]["code"]
            if codes and codes[-1] == c:
                continue  # parada repetida seguida
            codes.append(c)
            times.append(max(m, times[-1]) if times else m)
        if len(codes) >= 2:
            pkey = (ri, tuple(codes))
            if pkey not in pat_idx:
                pat_idx[pkey] = len(patterns)
                patterns.append({"r": ri, "h": hs_idx[hs], "shape": t.get("shape_id", ""), "s": codes, "t": []})
            patterns[pat_idx[pkey]]["t"].append([svc_idx[sid]] + [times[0]] + [b - a for a, b in zip(times, times[1:])])
        key = (ri, t.get("direction_id") or "0", hs)
        variants[key][t.get("shape_id", "")] += 1
        prev = variant_trip.get((key, t.get("shape_id", "")))
        if prev is None or len(trip_stops[prev]) < len(seq):
            variant_trip[(key, t.get("shape_id", ""))] = tid

    # Trazados
    shapes = defaultdict(list)
    for p in read(z, "shapes.txt"):  # todos: un trazado que no encaja se cambia por otro del GTFS
        shapes[p["shape_id"]].append((int(p["shape_pt_sequence"]), float(p["shape_pt_lat"]), float(p["shape_pt_lon"])))
    shapes = {k: simplify([(la, lo) for _, la, lo in sorted(v)]) for k, v in shapes.items()}
    code_ll = {s["code"]: (s["lat"], s["lon"]) for s in stops.values()}
    fix_cache, fix_log = {}, []

    for key in sorted(variants, key=lambda k: (k[0], k[1], -sum(variants[k].values()))):
        ri, _, hs = key
        shape_id = variants[key].most_common(1)[0][0]
        tid = variant_trip[(key, shape_id)]
        st_codes = [stops[sid]["code"] for _, sid, _ in trip_stops[tid]]
        pts = fix_shape([code_ll[c] for c in st_codes], shape_id, shapes, fix_cache, fix_log)
        routes[ri]["d"].append({
            "h": hs,
            "n": sum(variants[key].values()),
            "st": st_codes,
            "p": encode(pts) if pts else "",
        })

    stop_out = []
    seen = set()
    for s in stops.values():
        if s["code"] in seen or s["code"] not in stop_routes:
            continue
        seen.add(s["code"])
        stop_out.append([s["code"], s["name"], s["lat"], s["lon"], sorted(stop_routes[s["code"]], key=lambda r: routes[r]["s"])])
    stop_out.sort(key=lambda s: s[0])

    sched = {}
    for code, lst in per_stop.items():
        lst.sort()
        flat = []
        for m, ti in lst:
            flat += [m, ti]
        sched[code] = flat

    meta = {"first_date": min(dates), "last_date": max(dates), "holidays": holidays}

    def dump(name, obj):
        with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
        print(f"{name}: {os.path.getsize(os.path.join(OUT, name)) // 1024} KB")

    dump("stops.json", stop_out)
    dump("routes.json", routes)
    dump("schedule.json", {"meta": meta, "services": services, "headsigns": headsigns, "trips": trip_list, "stops": sched})

    # Planificador: [línea, destino, trazado, [paradas], [[servicio, hora0, Δ1, Δ2…], …]]
    shape_out, shape_idx = [], {}
    pat_out = []
    for p in patterns:
        enc = encode(fix_shape([code_ll[c] for c in p["s"]], p["shape"], shapes, fix_cache, fix_log))
        if enc not in shape_idx:
            shape_idx[enc] = len(shape_out)
            shape_out.append(enc)
        p["t"].sort(key=lambda x: x[1])
        pat_out.append([p["r"], p["h"], shape_idx[enc], p["s"], p["t"]])
    dump("planner.json", {"patterns": pat_out, "shapes": shape_out})
    print(f"Trazados que no pasaban por sus paradas: {len(fix_log)} ({len([x for x in fix_log if 'sin' in x])} sin alternativa)")
    for x in sorted(set(fix_log)):
        print("  ", x)


def fetch_holidays():
    """Festivos en Vigo para este año y el siguiente, como enteros AAAAMMDD. Usa la tabla
    FESTIVOS (del DOG); si falta un año, Nager.Date (España + Galicia) y avisa."""
    years = [date.today().year, date.today().year + 1]
    out = set()
    for y in years:
        if y in FESTIVOS:
            for md in FESTIVOS[y]["galicia"] + FESTIVOS[y]["vigo"]:
                out.add(int(f"{y}{md.replace('-', '')}"))
            continue
        msg = (f"Faltan los festivos de {y} en FESTIVOS (tools/build_data.py): se usan los de "
               "Nager.Date, sin los locales de Vigo. Añádelos desde el DOG (docs/03-datos.md).")
        # Aviso visible en GitHub (anotación «::warning::») si es este año, o el siguiente
        # a partir de noviembre (los locales salen en el DOG en octubre). Si no, solo en el registro.
        urgent = y == date.today().year or date.today().month >= 11
        print(("::warning title=Festivos::" if urgent else "Aviso: ") + msg)
        # En GitHub Actions, el siguiente paso abre una incidencia (llega por correo).
        if urgent and os.environ.get("GITHUB_OUTPUT"):
            with open(os.environ["GITHUB_OUTPUT"], "a") as f:
                f.write(f"festivos_faltan={y}\n")
        try:
            req = urllib.request.Request(HOLIDAYS_URL.format(year=y), headers={"User-Agent": "vigobus-builder"})
            with urllib.request.urlopen(req, timeout=30) as r:
                for h in json.load(r):
                    if h.get("global") or "ES-GA" in (h.get("counties") or []):
                        out.add(int(h["date"].replace("-", "")))
        except Exception as e:
            print(f"Aviso: no se pudieron descargar los festivos de {y} ({e}).")
    print(f"festivos: {len(out)}")
    return sorted(out)


def fetch_csv(url):
    req = urllib.request.Request(url, headers={"User-Agent": "vigobus-builder"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return list(csv.DictReader(io.StringIO(r.read().decode("utf-8-sig"))))


def build_addresses():
    """Callejero de Vigo -> app/data/addresses.json
    {"base": [lat0, lon0], "streets": [[nombre completo, [num, dlat, dlon, ...]], ...]}
    con dlat/dlon en cienmilésimas de grado respecto a base (num 0 = punto sin número)."""
    calles = {c["codvia"]: " ".join(c["nombre_completo"].split()) for c in fetch_csv(CALLES_URL)}
    pts = defaultdict(list)
    for r in fetch_csv(NUMERACION_URL):
        try:
            lat, lon = float(r["lat"]), float(r["lon"])
        except (TypeError, ValueError):
            continue
        num = int(r["num"]) if (r.get("num") or "").isdigit() else 0
        pts[r["codvia"]].append((num, round(lat * 1e5), round(lon * 1e5)))
    lat0 = min(p[1] for v in pts.values() for p in v)
    lon0 = min(p[2] for v in pts.values() for p in v)
    streets = []
    for cod, lst in pts.items():
        name = calles.get(cod)
        if not name:
            continue
        flat = []
        for num, la, lo in sorted(set(lst)):
            flat += [num, la - lat0, lo - lon0]
        streets.append([name, flat])
    streets.sort(key=lambda x: x[0])
    path = os.path.join(OUT, "addresses.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"base": [lat0, lon0], "streets": streets}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"addresses.json: {os.path.getsize(path) // 1024} KB ({len(streets)} calles)")


if __name__ == "__main__":
    main()
    try:
        build_addresses()
    except Exception as e:  # el callejero no debe impedir actualizar los horarios
        print(f"Aviso: no se pudo actualizar el callejero ({e}); se mantiene el anterior.")

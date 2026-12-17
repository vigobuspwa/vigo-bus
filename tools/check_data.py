#!/usr/bin/env python3
"""Comprueba que los JSON de app/data/ están completos y son coherentes antes de publicarlos.

Uso:  python3 tools/check_data.py

Sale con código 1 si encuentra un error: en GitHub Actions eso detiene la publicación y la app
sigue con los datos anteriores. Los avisos (horario caducado, cifras que bajan algo) no la detienen.
Si hay una versión anterior en git (HEAD), compara las cifras con ella para detectar un GTFS a medias.
"""
import json, os, re, subprocess, sys
from datetime import date, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "app", "data")
FILES = ["stops", "routes", "schedule", "planner", "addresses"]

# Zona amplia alrededor de Vigo (área de Vitrasa con margen)
LAT = (42.05, 42.35)
LON = (-8.95, -8.55)
# Mínimos absolutos: muy por debajo de lo normal (dic. 2026: 1154 paradas, 44 líneas con
# servicio, 3812 viajes, 607 patrones, 1686 calles)
MIN = {"paradas": 800, "líneas con servicio": 35, "viajes": 2000, "patrones": 100, "calles": 1000}
# Bajada respecto a la versión anterior a partir de la cual se considera un error
MAX_BAJADA = 0.20
# Cifras que no se comparan con la versión anterior (solo el mínimo): el número de patrones depende de
# cuántas variantes de recorrido trae cada semana (el 2026-12-11 bajó de 607 a 329 con todos los viajes).
SIN_COMPARAR = {"patrones"}

errores, avisos = [], []


def error(msg):
    errores.append(msg)


def aviso(msg):
    avisos.append(msg)


def decode_polyline(s):
    """Polyline codificada (precisión 5) → lista de (lat, lon). Lanza ValueError si está corrupta."""
    pts, i, lat, lon = [], 0, 0, 0
    while i < len(s):
        vals = []
        for _ in range(2):
            shift = result = 0
            while True:
                if i >= len(s):
                    raise ValueError("polyline cortada")
                b = ord(s[i]) - 63
                i += 1
                result |= (b & 0x1F) << shift
                shift += 5
                if b < 0x20:
                    break
            vals.append(~(result >> 1) if result & 1 else result >> 1)
        lat += vals[0]
        lon += vals[1]
        pts.append((lat / 1e5, lon / 1e5))
    return pts


def en_vigo(lat, lon):
    return LAT[0] <= lat <= LAT[1] and LON[0] <= lon <= LON[1]


def cargar(nombre, texto=None):
    try:
        if texto is None:
            with open(os.path.join(DATA, nombre + ".json"), encoding="utf-8") as f:
                return json.load(f)
        return json.loads(texto)
    except (OSError, ValueError) as e:
        error(f"{nombre}.json no se puede leer: {e}")
        return None


def anterior(nombre):
    """El mismo archivo en el último commit, o None si no hay git o no existía."""
    try:
        out = subprocess.run(["git", "-C", ROOT, "show", f"HEAD:app/data/{nombre}.json"],
                             capture_output=True, check=True)
        return json.loads(out.stdout)
    except (OSError, subprocess.CalledProcessError, ValueError):
        return None


def cifras(d):
    """Cifras que se comparan con la versión anterior y con los mínimos."""
    c = {}
    if isinstance(d.get("stops"), list):
        c["paradas"] = len(d["stops"])
    if isinstance(d.get("routes"), list):
        c["líneas con servicio"] = sum(1 for r in d["routes"] if r.get("d"))
    if isinstance(d.get("schedule"), dict):
        c["viajes"] = len(d["schedule"].get("trips", []))
    if isinstance(d.get("planner"), dict):
        c["patrones"] = len(d["planner"].get("patterns", []))
    if isinstance(d.get("addresses"), dict):
        c["calles"] = len(d["addresses"].get("streets", []))
    return c


def check_stops(stops, routes):
    nrutas = len(routes)
    codigos = set()
    for i, s in enumerate(stops):
        if not (isinstance(s, list) and len(s) == 5):
            error(f"stops[{i}]: formato inesperado")
            continue
        code, name, lat, lon, rutas = s
        if not isinstance(code, int) or code in codigos:
            error(f"stops[{i}]: código {code!r} no válido o repetido")
        codigos.add(code)
        if not isinstance(name, str) or not name.strip():
            error(f"parada {code}: sin nombre")
        if not (isinstance(lat, (int, float)) and isinstance(lon, (int, float)) and en_vigo(lat, lon)):
            error(f"parada {code}: coordenadas fuera de Vigo ({lat}, {lon})")
        if not rutas:
            error(f"parada {code}: sin líneas (solo deben ir las paradas con servicio)")
        for r in rutas:
            if not (isinstance(r, int) and 0 <= r < nrutas):
                error(f"parada {code}: índice de línea {r!r} fuera de routes.json")
            elif not routes[r].get("d"):
                error(f"parada {code}: apunta a la línea {routes[r].get('s')}, que no tiene viajes")
    return codigos


def check_routes(routes, codigos):
    for i, r in enumerate(routes):
        nombre = r.get("s") or f"routes[{i}]"
        if not r.get("s"):
            error(f"routes[{i}]: sin nombre corto")
        if not re.fullmatch(r"#[0-9A-Fa-f]{6}", r.get("c", "")):
            error(f"línea {nombre}: color {r.get('c')!r} no es #rrggbb")
        # El GTFS trae líneas sin ningún viaje (p. ej. «4A.», «LZD. PSA»): van sin variantes y la app
        # las oculta. Basta con que ninguna parada apunte a ellas (se comprueba en check_stops).
        for v in r.get("d", []):
            st = v.get("st", [])
            if len(st) < 2:
                error(f"línea {nombre} → {v.get('h')}: menos de 2 paradas")
            falta = [c for c in st if c not in codigos]
            if falta:
                error(f"línea {nombre} → {v.get('h')}: paradas que no están en stops.json: {falta[:5]}")
            if not (isinstance(v.get("n"), int) and v["n"] > 0):
                error(f"línea {nombre} → {v.get('h')}: número de viajes {v.get('n')!r}")
            check_polyline(v.get("p", ""), f"línea {nombre} → {v.get('h')}")


def check_polyline(p, donde):
    if not p:
        return  # vacío = la app une las paradas (trazado sin alternativa, ver doc 03)
    try:
        pts = decode_polyline(p)
    except ValueError as e:
        error(f"{donde}: trazado corrupto ({e})")
        return
    fuera = [x for x in pts if not en_vigo(*x)]
    if fuera:
        error(f"{donde}: {len(fuera)} puntos del trazado fuera de Vigo")


def check_schedule(sch, codigos, nrutas):
    meta = sch.get("meta", {})
    try:
        d1 = datetime.strptime(str(meta.get("first_date")), "%Y%m%d").date()
        d2 = datetime.strptime(str(meta.get("last_date")), "%Y%m%d").date()
        if d2 < d1:
            error(f"schedule: last_date {d2} anterior a first_date {d1}")
        elif d2 < date.today():
            # La app ya muestra «Horario estimado» en este caso: no se detiene la publicación.
            aviso(f"schedule: el calendario del GTFS acabó el {d2} (la app usa el horario estimado)")
    except ValueError:
        error(f"schedule: fechas no válidas ({meta.get('first_date')!r}, {meta.get('last_date')!r})")
    services = sch.get("services", [])
    for i, s in enumerate(services):
        if not (isinstance(s, list) and len(s) == 2 and isinstance(s[0], int) and 0 <= s[0] <= 127):
            error(f"schedule.services[{i}]: formato inesperado")
    nhead = len(sch.get("headsigns", []))
    trips = sch.get("trips", [])
    for i, t in enumerate(trips):
        if not (isinstance(t, list) and len(t) == 3):
            error(f"schedule.trips[{i}]: formato inesperado")
            continue
        r, h, s = t
        if not (0 <= r < nrutas and 0 <= h < nhead and 0 <= s < len(services)):
            error(f"schedule.trips[{i}]: índices fuera de rango {t}")
    stops = sch.get("stops", {})
    if not stops:
        error("schedule: sin paradas")
    for code, lst in stops.items():
        if not code.isdigit() or int(code) not in codigos:
            error(f"schedule: parada {code} no está en stops.json")
        if len(lst) % 2:
            error(f"schedule: parada {code} con la lista [min, viaje…] impar")
            continue
        for k in range(0, len(lst), 2):
            m, t = lst[k], lst[k + 1]
            # El GTFS cuenta las horas de madrugada como 24:xx, 25:xx…: se admite hasta las 36:00
            if not (0 <= m < 36 * 60 and 0 <= t < len(trips)):
                error(f"schedule: parada {code}: salida ({m}, {t}) fuera de rango")
                break
    sin_horario = [c for c in codigos if str(c) not in stops]
    if len(sin_horario) > len(codigos) * 0.05:
        error(f"schedule: {len(sin_horario)} paradas de stops.json sin horario")
    return len(services)


def check_planner(pl, codigos, nrutas, nservicios, ntrips):
    shapes = pl.get("shapes", [])
    # Cada viaje del horario debe estar en algún patrón del calculador
    en_patrones = sum(len(p[4]) for p in pl.get("patterns", []) if isinstance(p, list) and len(p) == 5)
    if en_patrones < ntrips * 0.95:
        error(f"planner: solo {en_patrones} de {ntrips} viajes del horario están en los patrones")
    for i, p in enumerate(shapes):
        check_polyline(p, f"planner.shapes[{i}]")
    for i, pat in enumerate(pl.get("patterns", [])):
        if not (isinstance(pat, list) and len(pat) == 5):
            error(f"planner.patterns[{i}]: formato inesperado")
            continue
        r, _h, sh, st, viajes = pat
        if not 0 <= r < nrutas:
            error(f"planner.patterns[{i}]: línea {r} fuera de routes.json")
        if not (sh is None or sh == -1 or 0 <= sh < len(shapes)):
            error(f"planner.patterns[{i}]: trazado {sh} fuera de shapes")
        falta = [c for c in st if c not in codigos]
        if falta:
            error(f"planner.patterns[{i}]: paradas que no están en stops.json: {falta[:5]}")
        if not viajes:
            error(f"planner.patterns[{i}]: sin viajes")
        for v in viajes:
            if len(v) != len(st) + 1 or not 0 <= v[0] < nservicios:
                error(f"planner.patterns[{i}]: viaje con {len(v)} valores para {len(st)} paradas")
                break
            if any(x < 0 for x in v[2:]):
                error(f"planner.patterns[{i}]: incremento de tiempo negativo")
                break


def check_addresses(ad):
    base = ad.get("base", [])  # en cienmilésimas de grado
    if not (len(base) == 2 and en_vigo(base[0] / 1e5, base[1] / 1e5)):
        error(f"addresses: base {base!r} fuera de Vigo")
    for name, nums in ad.get("streets", []):
        if not name or len(nums) % 3:
            error(f"addresses: calle {name!r} con formato inesperado")
            break


def main():
    d = {n: cargar(n) for n in FILES}
    if None in d.values():
        return fin()
    nrutas = len(d["routes"])
    codigos = check_stops(d["stops"], d["routes"])
    check_routes(d["routes"], codigos)
    nserv = check_schedule(d["schedule"], codigos, nrutas)
    check_planner(d["planner"], codigos, nrutas, nserv, len(d["schedule"].get("trips", [])))
    check_addresses(d["addresses"])

    ahora = cifras(d)
    for k, minimo in MIN.items():
        if ahora.get(k, 0) < minimo:
            error(f"solo {ahora.get(k, 0)} {k} (mínimo esperado {minimo}): ¿GTFS incompleto?")
    antes = cifras({n: anterior(n) for n in FILES})
    for k, n in antes.items():
        if n and k in ahora and k not in SIN_COMPARAR and ahora[k] < n:
            bajada = 1 - ahora[k] / n
            msg = f"{k}: {n} → {ahora[k]} (−{bajada:.0%} respecto al último commit)"
            (error if bajada > MAX_BAJADA else aviso)(msg)
    print("Datos: " + ", ".join(f"{v} {k}" for k, v in ahora.items()))
    return fin()


def fin():
    gh = bool(os.environ.get("GITHUB_ACTIONS"))
    for a in avisos:
        print(("::warning title=Datos::" if gh else "Aviso: ") + a)
    for e in errores[:50]:
        print(("::error title=Datos::" if gh else "ERROR: ") + e)
    if len(errores) > 50:
        print(f"… y {len(errores) - 50} errores más")
    if errores:
        print(f"{len(errores)} errores en app/data: no se publican estos datos.")
        return 1
    print("Datos correctos.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

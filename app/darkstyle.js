/* Vigo Bus — modo oscuro con más contraste.
 * Parte del estilo "dark" de OpenFreeMap y cambia los colores: el original es casi todo
 * negro (agua, suelo y calles entre el 5 % y el 12 % de brillo) y apenas se distingue nada.
 * Las capas que no aparecen aquí se quedan como están. */
'use strict';

const DARK_PALETTE = {
  land: '#1c232d',
  residential: '#222b37',
  park: '#24472f',
  wood: '#21402c',
  water: '#123a5a',
  waterway: '#1f5f8b',
  building: '#2c3644',
  buildingOutline: '#3a4656',
  path: '#465264',
  minor: '#4a5668',
  majorCasing: '#141a22',
  major: '#6f7c8f',
  motorwayCasing: '#141a22',
  motorway: '#b08a4a',
  rail: '#5b6575',
  airport: '#28313d',
  runway: '#465264',
  boundary: '#5d6878',
  label: '#e8edf3',
  labelMinor: '#b4bfcc',
  roadLabel: '#cfd7e1',
  waterLabel: '#8cc2ec',
  halo: 'rgba(12,16,22,0.9)',
};

/* id de capa -> cambios de pintura */
function darkOverrides(P) {
  return {
    background: { 'background-color': P.land },
    water: { 'fill-color': P.water },
    waterway: { 'line-color': P.waterway },
    landcover_ice_shelf: { 'fill-color': P.land },
    landcover_glacier: { 'fill-color': P.land },
    landuse_residential: { 'fill-color': P.residential, 'fill-opacity': 1 },
    landcover_wood: { 'fill-color': P.wood },
    landuse_park: { 'fill-color': P.park },
    building: { 'fill-color': P.building, 'fill-outline-color': P.buildingOutline },
    'aeroway-taxiway': { 'line-color': P.runway },
    'aeroway-runway-casing': { 'line-color': P.majorCasing },
    'aeroway-area': { 'fill-color': P.airport },
    'aeroway-runway': { 'line-color': P.runway },
    road_area_pier: { 'fill-color': P.residential },
    road_pier: { 'line-color': P.residential },
    highway_path: { 'line-color': P.path },
    highway_minor: { 'line-color': P.minor, 'line-opacity': 1 },
    highway_major_casing: { 'line-color': P.majorCasing },
    highway_major_inner: { 'line-color': P.major },
    highway_major_subtle: { 'line-color': P.major },
    highway_motorway_casing: { 'line-color': P.motorwayCasing },
    highway_motorway_inner: { 'line-color': P.motorway },
    highway_motorway_subtle: { 'line-color': P.motorway },
    railway_transit: { 'line-color': P.rail },
    railway_transit_dashline: { 'line-color': P.land },
    railway_minor: { 'line-color': P.rail },
    railway_minor_dashline: { 'line-color': P.land },
    railway: { 'line-color': P.rail },
    railway_dashline: { 'line-color': P.land },
    water_name: { 'text-color': P.waterLabel, 'text-halo-color': P.water },
    highway_name_other: { 'text-color': P.roadLabel, 'text-halo-color': P.halo },
    highway_name_motorway: { 'text-color': P.roadLabel, 'text-halo-color': P.halo },
    boundary_state: { 'line-color': P.boundary },
    'boundary_country_z0-4': { 'line-color': P.boundary },
    'boundary_country_z5-': { 'line-color': P.boundary },
    place_other: { 'text-color': P.labelMinor, 'text-halo-color': P.halo },
    place_suburb: { 'text-color': P.labelMinor, 'text-halo-color': P.halo },
    place_village: { 'text-color': P.label, 'text-halo-color': P.halo },
    place_town: { 'text-color': P.label, 'text-halo-color': P.halo },
    place_city: { 'text-color': P.label, 'text-halo-color': P.halo },
    place_city_large: { 'text-color': P.label, 'text-halo-color': P.halo },
    place_state: { 'text-color': P.labelMinor, 'text-halo-color': P.halo },
    place_country_other: { 'text-color': P.labelMinor, 'text-halo-color': P.halo },
    place_country_minor: { 'text-color': P.labelMinor, 'text-halo-color': P.halo },
    place_country_major: { 'text-color': P.label, 'text-halo-color': P.halo },
  };
}

/* Devuelve una copia del estilo con los colores nuevos. */
function darkStyleFrom(style, palette = DARK_PALETTE) {
  const s = JSON.parse(JSON.stringify(style));
  const over = darkOverrides(palette);
  for (const layer of s.layers || []) {
    const o = over[layer.id];
    if (o) layer.paint = { ...(layer.paint || {}), ...o };
    // Los textos, con halo algo más ancho para que se lean sobre cualquier fondo.
    if (layer.type === 'symbol' && layer.paint && 'text-halo-color' in layer.paint) {
      layer.paint['text-halo-width'] = Math.max(1.2, +layer.paint['text-halo-width'] || 0);
    }
  }
  return s;
}

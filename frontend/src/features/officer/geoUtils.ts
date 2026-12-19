export interface GeoFeature {
  type: string
  properties: {
    district?: string
    dtname?: string
    sdtname?: string
    censusDistrictCode?: string
    sdtcode11?: string
    [key: string]: unknown
  }
  geometry: {
    type: 'Polygon' | 'MultiPolygon'
    coordinates: number[][][] | number[][][][]
  }
}

export interface GeoFeatureCollection {
  type: 'FeatureCollection'
  features: GeoFeature[]
}

export interface TalukaMatch {
  taluka: string
  district: string
}

function pointInRing(lng: number, lat: number, ring: number[][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0]
    const yi = ring[i][1]
    const xj = ring[j][0]
    const yj = ring[j][1]

    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi
    if (intersect) inside = !inside
  }
  return inside
}

function pointInPolygonCoords(lng: number, lat: number, rings: number[][][]): boolean {
  if (!rings.length || !pointInRing(lng, lat, rings[0])) return false
  for (let i = 1; i < rings.length; i += 1) {
    if (pointInRing(lng, lat, rings[i])) return false
  }
  return true
}

function containsPoint(feature: GeoFeature, lng: number, lat: number): boolean {
  const geom = feature.geometry
  if (!geom) return false
  if (geom.type === 'Polygon') {
    return pointInPolygonCoords(lng, lat, geom.coordinates as number[][][])
  }
  if (geom.type === 'MultiPolygon') {
    const polys = geom.coordinates as number[][][][]
    for (const poly of polys) {
      if (pointInPolygonCoords(lng, lat, poly)) return true
    }
  }
  return false
}

/**
 * Finds the Maharashtra Taluka and District containing (lat, lng) using maharashtra-talukas.geojson.
 */
export function findTalukaForCoordinates(
  lat: number | null | undefined,
  lng: number | null | undefined,
  collection: GeoFeatureCollection | null | undefined,
): TalukaMatch | null {
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    !collection?.features?.length
  ) {
    return null
  }

  for (const feature of collection.features) {
    if (containsPoint(feature, lng, lat)) {
      const taluka = String(feature.properties?.sdtname || feature.properties?.district || '').trim()
      const district = String(feature.properties?.dtname || feature.properties?.district || 'Maharashtra').trim()
      if (taluka) {
        return { taluka, district }
      }
    }
  }
  return null
}

export function findDistrictForCoordinates(
  lat: number | null | undefined,
  lng: number | null | undefined,
  collection: GeoFeatureCollection | null | undefined,
): string | null {
  const match = findTalukaForCoordinates(lat, lng, collection)
  return match ? match.district : null
}

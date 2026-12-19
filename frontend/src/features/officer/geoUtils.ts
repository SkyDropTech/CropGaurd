export interface DistrictFeature {
  type: string
  properties: {
    district: string
    censusDistrictCode?: string
    [key: string]: unknown
  }
  geometry: {
    type: 'Polygon' | 'MultiPolygon'
    coordinates: number[][][] | number[][][][]
  }
}

export interface DistrictFeatureCollection {
  type: 'FeatureCollection'
  features: DistrictFeature[]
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

/**
 * Finds the Maharashtra district name containing (lat, lng) using the loaded 2011 Census GeoJSON.
 */
export function findDistrictForCoordinates(
  lat: number | null | undefined,
  lng: number | null | undefined,
  collection: DistrictFeatureCollection | null | undefined,
): string | null {
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    !collection?.features?.length
  ) {
    return null
  }

  for (const feature of collection.features) {
    const geom = feature.geometry
    if (!geom) continue
    if (geom.type === 'Polygon') {
      if (pointInPolygonCoords(lng, lat, geom.coordinates as number[][][])) {
        return feature.properties?.district || null
      }
    } else if (geom.type === 'MultiPolygon') {
      const polys = geom.coordinates as number[][][][]
      for (const poly of polys) {
        if (pointInPolygonCoords(lng, lat, poly)) {
          return feature.properties?.district || null
        }
      }
    }
  }
  return null
}

declare module '*.geojson' {
  const value: {
    type: 'FeatureCollection'
    features: {
      type: 'Feature'
      geometry: { type: 'Point'; coordinates: [number, number] }
      properties: {
        id: string
        short: string
        name: string
        location: string
        notes: string
        departments?: string[]
        special_facilities?: string[]
        features?: string[]
        payment_methods?: string[]
        hours?: Record<string, string | Record<string, string>>
        permit_required?: boolean
        overnight_parking_allowed?: boolean
        visitor_parking?: boolean
        enforcement_hours?: string
        menu_link?: string
        additional_info_link?: string
        website?: string
      }
    }[]
  }
  export default value
}

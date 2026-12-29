import { ChevronDown, ExternalLink, ShieldCheck } from 'lucide-react'
import { places } from '@/lib/campus'
import { walkPlaces } from '@/lib/plan'
import atlas from '@/data/atlas.json'

export default function DataMethodologyPanel() {
  return (
    <details className="map-data">
      <summary>
        <ShieldCheck size={16} /> Campus Data QA <ChevronDown size={16} />
      </summary>
      <p>
        The directory covers {places.length} places. The walk planner also includes{' '}
        {walkPlaces.length - places.length} classroom buildings. Pins mark buildings or lots. Check entrances,
        hours and parking signs on arrival.
      </p>
      <p>Map and paths from OpenStreetMap · {atlas.snapshot.slice(0, 10)}</p>
      <a href="https://github.com/Taz33m/qgis-ai-geospatial-assets" target="_blank" rel="noopener noreferrer">
        QGIS QA portfolio <ExternalLink size={14} />
      </a>
    </details>
  )
}

import type { Map } from 'leaflet'
import { useEffect, useRef } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { MAPBOX_ACCESS_TOKEN, MAPBOX_STYLE_URL } from '@/lib/mapbox-config'

/** Leaflet owns all gestures. Its 256px tile zoom is one above GL's 512px zoom. */
export default function MapboxLayer({ map, fail }: { map: Map; fail: () => void }) {
  const node = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!node.current) return
    let gl: mapboxgl.Map
    function camera() {
      const { lng, lat } = map.getCenter()
      return { center: [lng, lat] as [number, number], zoom: map.getZoom() - 1 }
    }
    try {
      gl = new mapboxgl.Map({
        container: node.current,
        accessToken: MAPBOX_ACCESS_TOKEN,
        style: MAPBOX_STYLE_URL || 'mapbox://styles/mapbox/streets-v12',
        interactive: false,
        projection: 'mercator',
        ...camera(),
      })
    } catch {
      fail()
      return
    }
    const sync = () => {
      gl.jumpTo(camera())
    }
    const resize = () => {
      gl.resize()
      sync()
    }
    gl.once('error', fail)
    map.on('move', sync).on('resize', resize)
    return () => {
      map.off('move', sync).off('resize', resize)
      gl.off('error', fail)
      gl.remove()
    }
  }, [map, fail])
  return <div className="gl-layer" ref={node} />
}

import 'leaflet/dist/leaflet.css'
import '@fontsource-variable/inter'
import './globals.css'
import { asset } from '@/lib/assets'

export const metadata = {
  title: 'RPInSight',
  description:
    'Find study spaces, dining halls, classrooms and parking at Rensselaer Polytechnic Institute in Troy, NY.',
  icons: { icon: asset('/favicon.ico') },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}

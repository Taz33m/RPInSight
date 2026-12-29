import 'leaflet/dist/leaflet.css'
import '@fontsource-variable/inter'
import './globals.css'

export const metadata = {
  title: 'RPInSight',
  description:
    'Find study spaces, dining halls, classrooms and parking at Rensselaer Polytechnic Institute in Troy, NY.',
  icons: { icon: '/favicon.ico' },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}

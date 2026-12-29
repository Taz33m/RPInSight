import 'leaflet/dist/leaflet.css'
import './globals.css'
import localFont from 'next/font/local'

const geist = localFont({ src: './fonts/GeistVF.woff', weight: '100 900', display: 'swap' })

export const metadata = {
  title: 'RPInSight · RPI campus map',
  description:
    'Find study spaces, dining halls, classrooms and parking at Rensselaer Polytechnic Institute in Troy, NY.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={geist.className}>{children}</body>
    </html>
  )
}

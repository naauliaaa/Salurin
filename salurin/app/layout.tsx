import type { Metadata } from 'next'
import './globals.css'
import Nav from './nav'

export const metadata: Metadata = {
  title: 'Salurin',
  description: 'Sistem informasi penghimpunan dan penyaluran ZIS',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <Nav />
        {children}
      </body>
    </html>
  )
}
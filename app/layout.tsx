import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'CBC School Portal',
  description: 'Competency-Based Curriculum school management and grading portal',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}

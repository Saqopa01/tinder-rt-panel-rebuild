import './globals.css';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Tinder RT Control Panel', description: 'RT inventory and marketplace operations dashboard' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }

import './globals.css';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Vaaree PeopleOps', description: 'Employee lifecycle management portal', robots: { index: false, follow: false } };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en"><head><link rel="preconnect" href="https://fonts.googleapis.com" /><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Lora:ital,wght@0,500;0,600;0,700;1,500&display=swap" rel="stylesheet" /></head><body><div className="topbar" aria-hidden />{children}</body></html>;
}

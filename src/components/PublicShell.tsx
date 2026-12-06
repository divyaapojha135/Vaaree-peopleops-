import { Logo } from './ui';
export function PublicShell({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-ivory-100 to-ivory-50">
      <header className="border-b border-sage-100 bg-white/70 px-4 py-3 backdrop-blur"><div className="mx-auto flex max-w-3xl items-center justify-between"><Logo /><span className="chip tone-blue">🔒 Secure personal link</span></div></header>
      <main className="mx-auto max-w-3xl space-y-4 p-4 py-6">{title && <h1 className="text-2xl">{title}</h1>}{children}</main>
      <footer className="pb-8 text-center text-xs text-sage-400">Vaaree PeopleOps · Your data is encrypted and visible only to authorised People/Payroll team members.</footer>
    </div>
  );
}
export function InvalidLink({ msg }: { msg: string }) {
  return <PublicShell><div className="card text-center"><h1>Link unavailable</h1><p className="mt-2 text-sage-600">{msg}</p></div></PublicShell>;
}

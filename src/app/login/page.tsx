import { loginAction } from '../actions';
import { Logo, Flash } from '@/components/ui';

export default function Login({ searchParams }: { searchParams: Record<string, string> }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-ivory-100 via-ivory-50 to-sage-100 p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center"><Logo /></div>
        <form action={loginAction} className="card space-y-4 p-6">
          <div><h1>Sign in</h1><p className="mt-1 text-sm text-sage-500">Vaaree People Team, Payroll, IT and Managers</p></div>
          <Flash sp={searchParams} />
          <div><label htmlFor="email">Work email</label><input id="email" name="email" type="email" required autoFocus autoComplete="username" /></div>
          <div><label htmlFor="password">Password</label><input id="password" name="password" type="password" required autoComplete="current-password" /></div>
          <button className="btn w-full">Sign in</button>
          <p className="text-center text-xs text-sage-500">Candidates and new joiners use the secure link sent to their email.</p>
        </form>
      </div>
    </main>
  );
}

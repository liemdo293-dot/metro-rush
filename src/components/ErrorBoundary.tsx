import { Component, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('[METRO RUSH] Unerwarteter Fehler:', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return <FatalScreen message={this.state.error.message} />;
  }
}

export function FatalScreen({ message }: { message: string }) {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center text-white bg-gradient-to-b from-[#ff7a18] via-[#ff2d78] to-[#2b1055]">
      <div className="text-5xl font-bold text-outline">METRO RUSH</div>
      <p className="max-w-md text-lg">Hoppla – da ist etwas schiefgelaufen.</p>
      <p className="max-w-md text-sm opacity-80">{message}</p>
      <button
        type="button"
        className="btn-3d px-6 py-3 text-xl bg-gradient-to-b from-[#ffe45c] to-[#ffb800] text-[#5a2d00]"
        onClick={() => window.location.reload()}
      >
        Neu laden
      </button>
      <p className="text-xs opacity-70">Dein Spielstand ist sicher gespeichert.</p>
    </div>
  );
}

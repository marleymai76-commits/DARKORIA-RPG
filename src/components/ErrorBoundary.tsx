import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { trackTelemetryError } from '../services/telemetry';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erro inesperado na aplicação.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Darkoria ErrorBoundary:', error, info.componentStack);
    // Crash reporting mínimo (sem dados pessoais; desligado sem configuração).
    trackTelemetryError(error, 'error_boundary');
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      let friendlyMsg = 'Ocorreu uma falha inesperada durante a sessão.';
      try {
        const parsed = JSON.parse(this.state.errorMessage) as {
          error?: string;
          operationType?: string;
        };
        if (parsed && typeof parsed.error === 'string') {
          friendlyMsg = `Falha na operação de dados (${parsed.operationType ?? 'sync'}): ${parsed.error}`;
        }
      } catch {
        if (this.state.errorMessage) {
          friendlyMsg = this.state.errorMessage.slice(0, 220);
        }
      }

      return (
        <div className="min-h-dvh w-full bg-[#06050A] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-red-500/40 bg-[#120E1E] p-6 text-center space-y-4 shadow-2xl">
            <div className="w-12 h-12 mx-auto rounded-xl bg-red-500/15 border border-red-500/40 flex items-center justify-center text-red-400">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="font-display text-xl font-bold text-amber-100">
              Conexão Interrompida
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">{friendlyMsg}</p>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 text-[#0B0812] font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Recarregar Darkoria</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

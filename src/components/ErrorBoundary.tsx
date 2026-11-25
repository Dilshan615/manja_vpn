import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw, Copy, Check } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTab?: () => void;
  onErrorLog?: (msg: string) => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  copied: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    copied: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, copied: false };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[Manja ErrorBoundary caught error]:', error, errorInfo);
    if (this.props.onErrorLog) {
      this.props.onErrorLog(`[CRITICAL UI EXCEPTION] ${error.name}: ${error.message}`);
    }
  }

  private handleRecover = () => {
    this.setState({ hasError: false, error: null });
    if (this.props.fallbackTab) {
      this.props.fallbackTab();
    }
  };

  private handleCopy = () => {
    if (this.state.error) {
      navigator.clipboard.writeText(
        `${this.state.error.name}: ${this.state.error.message}\n${this.state.error.stack || ''}`
      );
      this.setState({ copied: true });
      setTimeout(() => this.setState({ copied: false }), 2000);
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-8 bg-[#07090E]/90 text-center select-none space-y-5 max-w-lg mx-auto h-full">
          <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/40 text-rose-400 shadow-[0_0_25px_rgba(244,63,94,0.25)]">
            <AlertTriangle className="w-10 h-10 animate-bounce" />
          </div>

          <div className="space-y-1">
            <h2 className="text-sm font-mono font-bold tracking-widest text-rose-300 uppercase">
              UI ANOMALY ISOLATED // CRASH PREVENTED
            </h2>
            <p className="text-xs text-slate-400">
              The application prevented a fatal termination. Your VPN core and connection remain stable.
            </p>
          </div>

          <div className="w-full p-3 rounded-xl bg-black/60 border border-white/10 text-left font-mono text-[11px] text-rose-200 overflow-x-auto max-h-32">
            <code>{this.state.error?.message || 'Unknown render exception occurred.'}</code>
          </div>

          <div className="flex items-center space-x-3 w-full">
            <button
              onClick={this.handleRecover}
              className="flex-1 flex items-center justify-center space-x-2 py-2.5 px-4 rounded-xl bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-400 text-cyan-200 font-mono text-xs font-bold transition-all shadow-[0_0_15px_rgba(0,240,255,0.2)]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>RETURN TO DASHBOARD</span>
            </button>

            <button
              onClick={this.handleCopy}
              className="flex items-center space-x-1.5 py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-mono text-xs transition-all"
              title="Copy error trace"
            >
              {this.state.copied ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>{this.state.copied ? 'COPIED' : 'TRACE'}</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

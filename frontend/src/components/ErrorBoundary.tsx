import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface Props {
  children: React.ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || "Unexpected rendering error." };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-md border border-red-900/50 bg-terminal-surface p-6 text-left">
          <div className="flex items-center gap-2 text-red-400">
            <AlertTriangle className="h-5 w-5" />
            <h2 className="text-sm font-semibold uppercase tracking-wider">
              {this.props.fallbackTitle || "Module Render Failure"}
            </h2>
          </div>
          <p className="mt-2 text-sm text-terminal-muted">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: "" })}
            className="mt-4 inline-flex items-center gap-1.5 rounded border border-terminal-border bg-terminal-elevated px-3 py-1.5 text-xs font-medium text-gray-200 hover:border-gray-500"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Retry Component
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

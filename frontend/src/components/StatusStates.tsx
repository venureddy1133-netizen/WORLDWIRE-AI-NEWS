import React from "react";
import { AlertCircle, Database, RefreshCw } from "lucide-react";
import { motion } from "framer-motion";

export function LoadingPanel({ label = "Loading intelligence feed..." }: { label?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex flex-col items-center justify-center rounded-md border border-terminal-border bg-terminal-surface px-6 py-12 text-center"
    >
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-terminal-border border-t-white" />
      <p className="mt-3 font-mono text-xs uppercase tracking-wider text-terminal-muted">{label}</p>
    </motion.div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-terminal-border bg-terminal-surface/60 px-6 py-12 text-center">
      <Database className="h-6 w-6 text-terminal-subtle" />
      <h3 className="mt-3 text-sm font-semibold text-gray-200">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-terminal-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorPanel({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-md border border-red-900/60 bg-red-950/20 px-4 py-3 text-sm text-red-200"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1.5 rounded border border-red-800/70 bg-red-950/40 px-3 py-1 text-xs font-medium text-red-100 hover:bg-red-900/50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}

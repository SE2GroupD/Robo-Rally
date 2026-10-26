interface JoinAlertProps {
  id: string;
  title?: string;
  message: string;
}

/** A warning panel for joins that did not go through, styled like the game's hazard signs. */
export function JoinAlert({ id, title, message }: JoinAlertProps) {
  return (
    <div
      id={id}
      role="alert"
      className="flex items-start gap-3 rounded border-2 border-hazard/70 bg-hazard/10 p-3 shadow-[0_0_18px_rgba(246,201,69,0.18)]"
    >
      <svg viewBox="0 0 24 24" className="mt-0.5 h-6 w-6 shrink-0 text-hazard" aria-hidden="true">
        <path fill="currentColor" d="M12 2 1 21h22L12 2Zm1 15h-2v-2h2v2Zm0-4h-2V9h2v4Z" />
      </svg>
      <div className="min-w-0">
        {title && <p className="m-0 font-black uppercase tracking-wide text-hazard">{title}</p>}
        <p className={title ? 'mb-0 mt-1 text-sm text-text-light' : 'm-0 text-sm text-text-light'}>{message}</p>
      </div>
    </div>
  );
}
